'use strict';
// Interface: screens, modals, and the arena overlay.

const ui = { tab: 'ludus', sel: null, picks: {}, wagers: {}, cpicks: {}, cterms: {}, dtab: 'stats' };
// In a fight the player fights as one of his men with his own hands, unless he has said he would sooner watch (ui.watch).
// That takes a keyboard: on a thing with only a finger to point with, watching is how it begins.
ui.watch = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
try { { const w = localStorage.getItem('ludus-magnus-watch'); if (w !== null) ui.watch = w === '1'; } ui.handsTold = localStorage.getItem('ludus-magnus-hands-told') === '1'; ui.fspeed = +localStorage.getItem('ludus-magnus-fspeed') || 1; ui.noCut = localStorage.getItem('ludus-magnus-cutins') === '0'; shadeRead(); } catch (e) { /* storage unavailable */ }
const $ = s => document.querySelector(s);
// What somebody answered to the last thing asked of him this week (kind: mktMsg, the dealer to a haggle or a trial;
// petMsg, a patron to a petition; dealMsg, a rival house to an offer; tavMsg, the tavern to a night in it): kept for
// the screen until the week is out. It is written and read through these two, so that the week it was said in is
// spelt one way. (It was once written as one word and looked for as another, and three of the four were never shown.)
const weekSaid = (kind, o) => { ui[kind] = Object.assign({ week: G.day }, o); };
const saidThisWeek = kind => (ui[kind] && ui[kind].week === G.day ? ui[kind] : null);
// The campaign is kept, unless a fight is under way: what a fight has taken (the stake laid on it) is not written
// down until it has given its result back, or a game closed in the middle of it would open again with the stake gone
// and the bout still to fight. Whatever is said or settled during a fight uses this, and is kept when the fight is.
const keepGame = () => { if (!(fight && !fight.finished)) save(); };
const pct = (v, m) => Math.round(clamp(v / m, 0, 1) * 100);
const BAR_NAMES = { hp: 'Health', fat: 'Fatigue', mor: 'Morale', prog: 'Progress' };
const bar = (cls, v, m) => `<div class="bar ${cls}" role="img" aria-label="${BAR_NAMES[cls] || 'Gauge'} ${pct(v, m)}%"><i style="width:${pct(v, m)}%"></i></div>`;

// ---------- tooltips ----------

const TIPS = {
  day: 'Each week every fighter trains or rests, and you pay for food and wages.\nThe season only changes how the town looks. Each season lasts thirteen weeks, and the year starts in spring.',
  denarii: 'Your money. The smaller figure is what a normal week earns or costs you after food, wages and the Guild stipend.\nIf you stay in debt too long the creditors take the ludus, and an heir starts again.',
  fame: 'Fame comes from winning bouts, and exciting bouts earn more. Fame unlocks bigger arenas, with richer purses and stronger opponents. Each time it does, the arena is shut for 30 weeks while the greater one is built.',
  games: 'You can only fight bouts on a games week. There are games every thirteenth week, once a season. When your fame reaches a greater arena, the arena is shut for 30 weeks while it is built, and there are no games until it opens.\nEvery fifth week is also market week, whether the arena is open or shut: the slave dealer, the smith, the hiring hall and the contract board all get new stock.',
  skip: 'Runs the weeks forward to the next games, or to the next market week if that comes first. It stops early if an event needs a decision or men come home. Key: G',
  steward: 'Restarts the first-week tutorial from the beginning. The steward will also explain each new thing the first time it happens.',
  endday: 'Ends the week: every fighter trains or rests, you pay for food and wages, and the next week begins. Key: E',
  saves: 'Save slots, backups, export and import.',
  health: 'He enters the arena with the health he has now. A week of rest restores far more health than a week of training.',
  fatigue: 'Rises with training and with every bout. A tired man\'s charge fills more slowly, so he uses abilities less often. Above 75 he is exhausted, and may be injured if he trains.',
  morale: 'Men with high morale train faster and hit harder; men with low morale yield sooner. Better rations, a cook, the Temple and victories raise it. Defeats and the deaths of comrades lower it.',
  autorest: 'When ticked, an exhausted fighter rests for the week instead of risking an injury by training. He goes back to his assignment afterwards.',
  str: 'Strength: how hard he hits. A fighter whose highest skill is Strength has the edge over an Agility fighter, and is at a disadvantage against a Skill fighter. Teaches an ability at 5, 10 and 16.',
  agi: 'Agility: faster attacks, faster movement and more dodges. A fighter whose highest skill is Agility has the edge over a Skill fighter, and is at a disadvantage against a Strength fighter. Teaches an ability at 5, 10 and 16.',
  rating: 'Power is his three skills added together: how good he is now. Potential is his three talents added together: how fast he learns. A man with low power and high potential is worth the wait.',
  style: 'His style is his highest skill. Strength beats Agility, Agility beats Skill, Skill beats Strength. Against the style his own beats, he deals 10% more damage and takes 10% less. If his two highest skills are equal he has no style: no advantage and no weakness.',
  charge: 'The gold bar under his health in a fight. It fills slowly over time, and faster with every blow he lands or takes. When it is full he uses an ability. The man you fight as holds his until you say which (keys 1 to 5); every other man chooses for himself.',
  abilities: 'Each skill teaches an ability at 5, 10, 16, 22 and 28. Which abilities he learns depends on his type of fighter. He takes five into the arena. Once he knows more than five, click an ability to add it to his five or take it out.\nSome abilities set a man up and others make him pay: a blow marked "+50% if reeling" hits that much harder on a foe who is in that state (in the net, reeling from a stun or a hard throw, bleeding, hamstrung, weakened). If he carries both, the first brings the second sooner.\nAn ability aimed at a man is seen coming, and he can spend charge on an answer: brace (half the damage, and he keeps his feet), slip it (a chance by his Agility to avoid all of it), or, if he is holding a full charge, strike first and break it off. For the man you fight as, the moment is drawn out and the answer is yours: guard to brace, step aside to slip it, strike to strike first.',
  hands: 'Fighting: you fight as one of your men with your own hands. You move him, strike, answer the blows that come at him, step aside and say when he uses an ability; the others fight for themselves. Watching: every man of yours fights for himself, and the fight can be run faster or skipped.',
  practice: 'A bout with blunted swords, in your own yard, with you fighting as him. Both men go out rested and whole, whatever state they are in. Nobody is hurt, no fatigue is taken, and nothing is won, lost or counted: it is for learning his keys and his abilities.',
  skl: 'Skill: more of his blows land, more are critical hits, and he blocks more if he carries a shield. A fighter whose highest skill is Skill has the edge over a Strength fighter, and is at a disadvantage against an Agility fighter. Teaches an ability at 5, 10 and 16.',
  talent: 'Talent: how quickly this skill improves with training. One star is slow, five is exceptional.',
  hidden: 'A recruit\'s talent is hidden. Hire a scout to see it before you buy.',
  rank: 'Fighters earn rank from bouts, wins and kills. Each new rank lets you choose a perk for him.',
  weapon: 'Weapon: adds damage to every blow. Each weapon can only be used by the type of fighter it was made for.',
  head: 'Helm: some protection, shorter stuns, and fewer critical hits against him.',
  chest: 'Cuirass: by far the most protection of any piece.',
  legs: 'Greaves: some protection, faster movement, and a chance to shrug off a hamstring.',
  arms: 'Arm guard: some protection, better blocking with a shield, and a chance to shrug off an arm wound.',
  shoulders: 'Pauldrons: some protection, and a chance to shrug off a bleeding wound.',
  rarity: 'Grades run F, E, D, C, B, A, S, from worst to best. Each step up is stronger and costs more.',
  armoury: 'Gear you own that nobody is wearing. A fighter\'s gear comes back here when he dies, is sold or is freed.',
  smithlevel: 'A better smith offers more pieces each market week, and higher grades. A journeyman or better can add fittings. A master armourer can reforge two pieces between games instead of one. The better the forge, the more often a commission or a reforging comes out master-wrought.',
  orders: 'Standing orders he follows in every bout.',
  plan: 'Orders for when the fight changes. Where a line names a way of fighting he goes over to it while the line holds, and back to his standing order afterwards. Being badly hurt counts before having his man failing, and that before the start. The last line only matters when he faces more than one. Left as they are, he fights exactly as his standing order says.',
  sell: 'Sells him to the dealer for half his market value, or 60% once the dealer counts you as an old friend. Proven fighters are worth far more than raw recruits.',
  free: 'A veteran given his freedom leaves for good. The school gains fame, and every man left in the yard gains morale.',
  injured: 'He cannot train or fight until he has healed. A medicus and a better infirmary shorten the wait.',
  exhausted: 'Fatigue above three quarters. Rest him.',
  fought: 'He has fought this week, and enters no other bout until next week.',
  perk: 'He has earned a new rank. Open his dossier to choose a perk.',
  veteran: 'Eight victories or more. You may free him by granting him the wooden sword.',
  bout: 'Favoured, Even and Underdog say how strong the opposition is for this arena. Favoured means weaker opponents and a smaller purse; Underdog means stronger opponents and a bigger one. Compare the might numbers with your own fighters.',
  power: 'Might: how dangerous he is right now, counting skills, gear, traits, morale and current health. The bookmakers set their odds from the same number, and from which style beats which.',
  purse: 'The full purse is paid only if you win. A loser gets a small share, or nothing in a bout to the death. The more excited the crowd, the more fame the bout earns.',
  wager: 'A bet on your own side, at the bookmakers\' odds. If you lose the bout you lose the stake.',
  favour: 'Rises with gifts and with the things each patron cares about. Falls a little every market week (every fifth week).',
  feud: 'Grows when you kill their fighters or they kill yours. At 40 their champion challenges you, and refusing costs you.',
  rations: 'Paid per fighter per week. Better food means higher morale.',
  dynasty: 'If debt takes the ludus, or every man is lost and you cannot afford another, an heir starts again with what the family has kept. The Chronicle shows the history of the house.',
  friend: 'Friends hit harder when they fight on the same side. If one dies, the other grieves, and may swear to kill the man who did it.',
  rivalbond: 'Rivals inside your own ludus train harder to outdo each other, but fight worse on the same side.',
  vow: 'He has sworn to face this rival. When that man is on the week\'s list of bouts he fights him with extra fury, and winning lifts him greatly.',
  contract: 'Paid work for a patron. The men you send are away for the weeks shown: they do not train, and they miss any games held while they are gone. Success pays money and favour; failure costs favour.',
  asked: 'This patron has asked for your house by name. Doing it earns extra favour. If the offer is still on the board at the next market week, you lose favour.',
  odds: 'The chance that the men you have chosen succeed. It depends on the skills the work calls for, and on their fighting style, traits, homeland, morale, fatigue, and whether they are friends or rivals.',
  danger: 'How likely a man is to come home wounded. If deadly work goes badly, he may not come home at all.',
  away: 'Away from the ludus. He does not train, costs you no food, and cannot fight until he is back.',
  flight: 'A man with very low morale, or one you broke a promise to, may desert while he is away. If he runs, his gear goes with him.',
  quest: 'A personal matter you promised to help him with. It ends at a place out in the province: take the whole school there. See it through and he comes back changed, and will never desert you.',
  awaygames: 'While the arena is open, games are held there every thirteenth week whether you are there or not. If you are not back at its door that week you miss them: no purse, no fame, and an unanswered challenge still costs you.',
  bigmap: 'Shows the whole province at once: everywhere you have walked and every marked place. Click anywhere on it to set out for that spot. Key: M',
  minimap: 'The whole province. Click for the full map. Clear where you have walked, and faint, as the old maps have it, where you have not. White is the town, purple is you, gold is a place a clue points to, and red is a place you have found but not yet dealt with.',
  makecamp: 'Ends the week where you are. The men rest: fatigue falls and wounds heal, though more slowly than at home. Scout also ends the week, but reveals more of the map and gives less rest. Key: E',
  fieldrules: 'Marching takes time. A week\'s march covers more ground by road, and less through forest, hill and marsh. Every step into a place takes a week, and so does making camp. Nobody trains out here: marching tires the men and camp rests them. In a fight, every fit man takes part. To go home, walk back into the town.',
  eagle: 'The hunt for the lost eagle of the Seventeenth Legion. Each clue marks the next place on the map.',
  sound: 'Volume of the whole game, music included. All the way down is silent.',
  music: 'Volume of the music compared with the other sounds. All the way down turns the music off and leaves the other sounds alone. The yard has a slow tune for lyre and pipe; the arena has a faster one that grows with the crowd.',
  promise: 'You promised him his freedom. Once he has won the victories you agreed on he will come to claim it, and the whole yard will see whether you keep your word.',
};
// The weekly assignments, as buttons on each fighter's card: [activity, label, tooltip].
const ACT_BUTTONS = [
  ['rest', 'Rest', 'Rest: restores health and lowers fatigue. Trains nothing.'],
  ['str', 'Strength', 'Train strength: harder blows. Beats Agility.'],
  ['agi', 'Agility', 'Train agility: faster attacks, faster movement and more dodges. Beats Skill.'],
  ['skl', 'Skill', 'Train skill: more blows land, more are blocked, more are critical hits. Beats Strength.'],
  ['spar', 'All (spar)', 'Spar: raises all three skills a little, and tires him less than training one. Worth 15% more if a stronger man is sparring too, and 15% less if he spars alone.'],
  ['teach', 'Teach', 'T for Teach: he trains nothing himself and barely tires. Every man training a skill in which the teacher is at least 2 points better learns it faster: 30% for a Veteranus, 35% for a Primus Palus, 40% for a Champion, 45% for an Invictus, 50% for a Legend. Only the best teacher counts.'],
];
// What the small button says for each assignment.
const actLabel = k => STAT_NAMES[k] ? ic(k) : k === 'rest' ? 'Rest' : k === 'teach' ? 'T' : 'All';
const actBlock = (g, k) => g.injury > 0 ? 'He is injured and can only rest until he heals.' : k === 'spar' && !staffLvl('doctore') ? 'Sparring needs a doctore. Hire one at the Ludus (press The school there).'
  : k === 'teach' && !canTeach(g) ? `Only a ${RANKS[TEACH_RANK].name} or better has anything to teach.` : '';
const esc = t => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const tip = k => ` data-tip="${esc(TIPS[k] || k)}"`;

let tipTarget = null;
// Most tooltips are a line or two of words. A thing marked data-cmp="item" or "item:fighter" gets a card instead:
// the piece's picture and what it does, and beside it what that man wears in the slot now (see cmpCard).
function fillTip(box, el) {
  const card = el.dataset.cmp ? cmpCard(...el.dataset.cmp.split(':')) : '';
  box.classList.toggle('rich', !!card);
  if (card) box.innerHTML = card; else box.textContent = el.dataset.tip || '';
  box.hidden = !card && !el.dataset.tip;
  if (card) box.querySelectorAll('[data-item]').forEach(paintItem);      // (once the card is on the page: a piece is fitted to the place it has there)
}
// An explanation is set down once, beside where the mouse came onto the thing it explains, and stays there: so the
// mouse can be moved onto it, to read it under a magnifier or to keep it up. Over something big (the picture of the
// yard) it is set under the thing, not in the middle of it. The explanation of a button is set clear of the button:
// under it, over it or to one side, in the first of those places that is on the screen and covers no other button, tick box or slider.
const TIP_BTN = 'button, [role=button], [data-act], label, input, select';
const tipHits = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
function tipSpot(e, btn, w, h, pad) {
  const b = btn.getBoundingClientRect(), fit = (v, size, room) => Math.max(6, Math.min(v, room - 6 - size));
  const cx = fit(e.clientX + pad, w, innerWidth), cy = fit(e.clientY - h / 2, h, innerHeight);
  const spots = [[cx, b.bottom + 6], [cx, b.top - h - 6], [b.right + 6, cy], [b.left - w - 6, cy]]
    .filter(([x, y]) => x >= 6 && y >= 6 && x + w <= innerWidth - 6 && y + h <= innerHeight - 6)
    .map(([x, y]) => ({ left: x, top: y, right: x + w, bottom: y + h }));
  if (spots.length < 2) return spots[0];
  // a button counts only if it can be seen and pressed where it is: not one behind a veil
  const seen = o => { const r = o.getBoundingClientRect(); if (!r.width || !r.height) return null; const top = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find(x => !onTip(x)); return top && (o.contains(top) || top.contains(o)) ? r : null; };
  const others = [...document.querySelectorAll(TIP_BTN)].filter(o => o !== btn && !o.contains(btn) && !btn.contains(o)).map(seen).filter(Boolean);
  return spots.find(sp => !others.some(o => tipHits(sp, o))) || spots[0];
}
function placeTip(e, of, btn) {
  // the tooltip is scaled with the rest of the interface, so its position is set in scaled units
  const el = $('#tip'), pad = 14, r = el.getBoundingClientRect(), z = ui.z || 1;
  let x = e.clientX + pad, y = e.clientY + pad;
  const spot = btn ? tipSpot(e, btn, r.width, r.height, pad) : null;
  if (spot) { el.style.left = spot.left / z + 'px'; el.style.top = spot.top / z + 'px'; return; }
  const big = of && of.getBoundingClientRect ? of.getBoundingClientRect() : null;
  if (big && big.width > 260 && big.height > 110) { y = big.bottom + 4; if (y + r.height > innerHeight - 6) y = big.top - r.height - 4; x = e.clientX - r.width / 2; if (x + r.width > innerWidth - 6) x = innerWidth - 6 - r.width; }
  else {
  if (x + r.width > innerWidth - 6) x = e.clientX - r.width - pad;
  if (y + r.height > innerHeight - 6) y = e.clientY - r.height - pad;
  }
  el.style.left = Math.max(6, x) / z + 'px'; el.style.top = Math.max(6, y) / z + 'px';
}

// The interface is drawn for a window of about 1366 by 768 and enlarged as a whole to fill anything bigger,
// so a 1440p or 4K screen shows the same layout at a readable size, not a small one in a sea of empty space.
function fitScreen() {
  const z = Math.round(Math.max(1, Math.min(innerWidth / 1366, innerHeight / 768)) * 100) / 100, st = document.documentElement.style;
  ui.z = z;
  st.setProperty('--z', z); st.setProperty('--vw', innerWidth / z + 'px'); st.setProperty('--vh', innerHeight / z + 'px');
}
// The picture of a fight takes what height its heading and its controls leave. Those are measured, not assumed: the
// controls run to two or three rows depending on the window, and a picture sized for one row pushed the heading off
// the top of the screen and the last row of buttons off the bottom. Everything is measured the same way and only
// the proportion used, so it does not matter how the browser counts a zoomed box.
function fitArena() {
  const a = document.getElementById('arena'), head = document.getElementById('arenaHead'), bar = document.getElementById('arenaBar');
  if (!a || a.hidden || !head || !bar) return;
  const ah = a.getBoundingClientRect().height;
  if (!ah) return;
  // The sand has the whole window and the controls lie over it (style.css). The man fought as stands clear of the crowd's
  // meter, which is drawn in the picture; and what is laid over the picture above the controls (the plans, the log)
  // begins above the highest of them that is showing.
  const handH = 0, ar = a.getBoundingClientRect(), cv = document.getElementById('arenaCanvas').getBoundingClientRect();
  const k = (innerHeight / (ui.z || 1)) / ah, st = document.documentElement.style;
  st.setProperty('--arena-low', Math.ceil((ar.bottom - cv.bottom + cv.height * 0.068) * k) + 'px');
  let top = ar.bottom;
  for (const el of bar.children) { if (el.hidden || el.classList.contains('idle')) continue; const r = el.getBoundingClientRect(); if (r.height) top = Math.min(top, r.top); }
  const barH = (ar.bottom - top) * k;
  // What lies over the picture is placed by the same measure: the choice of abilities sits on top of the controls and
  // not across them, and the log of the fight stops short of the choice while there is one to make.
  const pick = document.getElementById('arenaPick'), ph = pick && !pick.hidden ? pick.getBoundingClientRect().height * k : 0;
  st.setProperty('--arena-bar', Math.ceil(barH) + 'px');
  st.setProperty('--arena-hand', Math.ceil(handH * k) + 'px');      // (the plan before a fight lies over that strip: style.css)
  st.setProperty('--arena-pick', ph ? Math.ceil(ph + 8) + 'px' : '0px');
}
addEventListener('resize', () => { fitScreen(); fitArena(); if (typeof sceneOutPlace === 'function') sceneOutPlace(); });
addEventListener('resize', () => ['#view', '#man', '#codexList'].forEach(q => pageFit($(q))));      // a list cut into pages is cut again for the room it has now
// The faces, the figures and the pieces of kit are fitted to the screen as they are painted (dotFit in art.js): in a
// window made bigger or smaller, or moved to another screen, they are painted again once it has come to rest. (One
// painted while it was put away has no place to be fitted to: the rows of a list are painted again as a page is
// turned to them, pgTurn.)
let smallAgain = 0;
addEventListener('resize', () => { clearTimeout(smallAgain); smallAgain = setTimeout(() => { if (G) { paintPortraits(); paintEventArt(); paintResultFaces(); } if ($('#codexPage')) codexPics(); }, 120); });
fitScreen();
if (typeof ResizeObserver !== 'undefined') {
  const watch = new ResizeObserver(fitArena);
  for (const id of ['arenaHead', 'arenaBar', 'arenaPick', 'arenaHand']) { const el = document.getElementById(id); if (el) watch.observe(el); }
}

// Each scene is drawn at a whole number of canvas pixels to one of its own units: the smallest whole number that is
// at least what the screen really shows, and never fewer than `min`. The browser then only ever shrinks the picture
// a little, smoothly, so every pixel of the art comes out the same size on any screen, and big screens get more of them.
// (Before, the canvases had one fixed size and were stretched by an uneven amount: pixels of two sizes at 1440p and 4K.)
const SCENES = { yard: [590, 190, 2], village: [590, 190, 2], landCanvas: [590, 190, 2], wildCanvas: [480, 360, 2], arenaCanvas: [1280, 720, 1] };
function fitScene(cv, devW) {
  const spec = SCENES[cv.id];
  if (!spec || !(devW > 8)) return;                        // hidden: leave it as it is
  const k = Math.max(spec[2], Math.min(6, Math.ceil(devW / spec[0] - 0.04)));
  if (cv.width === spec[0] * k) return;
  cv.width = spec[0] * k; cv.height = spec[1] * k;         // this clears it; the scene redraws on its next frame
  if (cv.id === 'arenaCanvas' && typeof fight !== 'undefined' && fight && fight.B) drawBattle(cv.getContext('2d'), fight.B);
  if (cv.id === 'yard' && G) { try { drawScene(cv, performance.now() / 1000); } catch (e) { console.error(e); } }      // (the place is not left bare where nothing is painting it: under the main menu)
}
function fitScenes() {
  if (typeof ResizeObserver !== 'function') return;
  const ro = new ResizeObserver(list => {
    for (const e of list) {
      const box = e.devicePixelContentBoxSize && e.devicePixelContentBoxSize[0];
      fitScene(e.target, box ? box.inlineSize : e.target.getBoundingClientRect().width * (devicePixelRatio || 1));
    }
  });
  for (const id in SCENES) {
    const cv = document.getElementById(id);
    if (!cv) continue;
    try { ro.observe(cv, { box: 'device-pixel-content-box' }); } catch (err) { ro.observe(cv); }
  }
}
fitScenes();
let tipGo = 0;                    // the moment's grace between leaving a thing and its explanation going: time to reach the explanation
function hideTip() { clearTimeout(tipGo); tipGo = 0; tipTarget = null; clsTip = null; const el = $('#tip'); if (el) { el.hidden = true; delete el.dataset.by; } }
const tipSoon = () => { clearTimeout(tipGo); tipGo = setTimeout(hideTip, 220); };
const onTip = t => !!(t && t.closest && t.closest('#tip'));
// What the mouse has come onto. A button is never left under an explanation: one lying over the button goes at once,
// one open for something else goes when the button has none of its own, and the button's own is set clear of it.
function tipOver(t, e) {
  const el = t.closest ? t.closest('[data-tip], [data-cmp]') : null, btn = t.closest ? t.closest(TIP_BTN) : null;
  const box = $('#tip'), own = btn && el && btn.contains(el) ? btn : null;
  if (el === tipTarget) { if (el) { clearTimeout(tipGo); tipGo = 0; } else if (!tipGo && !clsTip && !box.hidden && box.dataset.by !== 'key') tipSoon(); }      // come off the explanation onto nothing: it goes
  else if (!el) { tipTarget = null; if (!clsTip && !box.hidden && box.dataset.by !== 'key') tipSoon(); }
  else {
    clearTimeout(tipGo); tipGo = 0;
    tipTarget = el;
    if (!clsTip) { delete box.dataset.by; fillTip(box, el); placeTip(e, el, own); }      // (a type's name under the mouse is being explained instead)
  }
  if (!btn || box.hidden || clsTip) return;
  if (!el) hideTip();
  else if (tipHits(box.getBoundingClientRect(), btn.getBoundingClientRect())) { if (own && box.dataset.by === 'key') { delete box.dataset.by; placeTip(e, el, own); } else if (!own) hideTip(); }
}
document.addEventListener('mouseover', e => {
  if (onTip(e.target)) { clearTimeout(tipGo); tipGo = 0; return; }      // the mouse is on the explanation itself: it stays
  tipOver(e.target, e);
});
// A click on an explanation puts it away and goes through to whatever is under it, so that an explanation which has
// stayed where it was put is never in the way of the next thing to be pressed.
document.addEventListener('click', e => {
  if (!onTip(e.target)) return;
  e.stopPropagation(); hideTip();
  const under = document.elementFromPoint(e.clientX, e.clientY);
  if (under && !onTip(under)) under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: e.clientX, clientY: e.clientY }));
}, true);
// The name of a gladiator's type explains itself wherever it is written: in a list, on a card, in the middle of a sentence.
// The word under the mouse is read from the page, so nothing that prints a type's name has to say so.
const CLASS_WORDS = (() => { const o = {}; for (const k in CLASSES) { const n = CLASSES[k].name.toLowerCase(); o[n] = k; o[n + 's'] = k; } return Object.assign(o, { murmillones: 'murmillo', thraeces: 'thraex', retiarii: 'retiarius', hoplomachi: 'hoplomachus', dimachaeri: 'dimachaerus' }); })();
function classTip(k) {
  const c = CLASSES[k], pc = v => Math.round(v * 100) + '%', lean = Object.keys(c.bias).sort((a, b) => c.bias[b] - c.bias[a])[0];
  return `${c.name}\n${c.desc}\n${c.shield ? 'Blocks ' + pc(c.block) : 'No shield'}, dodges ${pc(c.dodge)}, armour ${c.armor}, reach ${c.reach}. Leans to ${STAT_NAMES[lean].toLowerCase()}.`;
}
function classAt(e) {
  const t = e.target;
  if (!t || !t.closest || t.tagName === 'CANVAS' || t.closest('input, textarea, #tip')) return null;
  let node = null, off = 0;
  if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(e.clientX, e.clientY); if (r) { node = r.startContainer; off = r.startOffset; } }
  else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(e.clientX, e.clientY); if (p) { node = p.offsetNode; off = p.offset; } }
  if (!node || node.nodeType !== 3) return null;
  const s = node.data, letter = ch => /[A-Za-z]/.test(ch || '');
  let a = Math.min(off, s.length), b = a;
  while (a > 0 && letter(s[a - 1])) a--;
  while (b < s.length && letter(s[b])) b++;
  const k = CLASS_WORDS[s.slice(a, b).toLowerCase()];
  if (!k) return null;
  // the caret snaps to the nearest letter even from the empty end of a line: the mouse must really be on the word
  const rg = document.createRange(); rg.setStart(node, a); rg.setEnd(node, b);
  const z = ui.z || 1, on = (r, m) => e.clientX >= r.left * m - 1 && e.clientX <= r.right * m + 1 && e.clientY >= r.top * m - 1 && e.clientY <= r.bottom * m + 1;
  return [...rg.getClientRects()].some(r => on(r, 1) || on(r, z)) ? { k, el: node.parentElement } : null;
}
let clsTip = null, tipMove = null;
document.addEventListener('mousemove', e => {
  const waiting = !!tipMove;                 // looked at once a frame, however fast the mouse is moving
  tipMove = e;
  if (waiting) return;
  requestAnimationFrame(() => {
    const ev = tipMove, box = $('#tip'), hit = classAt(ev);
    tipMove = null;
    if (onTip(ev.target)) {                               // reading the explanation: nothing changes, unless it lies over a button
      const under = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => !onTip(x)), b = under && under.closest(TIP_BTN);
      if (b && b !== tipTarget && !b.contains(tipTarget)) tipOver(under, ev);
      return;
    }
    if (hit && hit.el !== tipTarget) {                    // unless the word is itself a thing with a tooltip of its own
      if (clsTip !== hit.k) { clsTip = hit.k; clearTimeout(tipGo); tipGo = 0; delete box.dataset.by; box.classList.remove('rich'); box.textContent = classTip(hit.k); box.hidden = false; placeTip(ev); }
    } else if (clsTip) {
      clsTip = null;
      if (tipTarget && tipTarget.isConnected) { fillTip(box, tipTarget); placeTip(ev, tipTarget); } else tipSoon();
    }
  });
});

// ---------- the steward: a first-week tutorial ----------
// A step with "until" completes itself when the player does the thing; the others wait for Next.

const TAB_NAMES = { ludus: 'Ludus', arena: 'Arena', contracts: 'Contracts', market: 'Market', facilities: 'Household', smith: 'Blacksmith', patrons: 'Patrons', rivals: 'Rivals', chronicle: 'Chronicle' };

// ---------- the steward ----------
// He teaches in two ways. First a walk through the first week. He comes out of the Household and walks up to you in
// the town, and from then on goes ahead of you to each door (stewardTo, in village.js). What he says is a line or two
// in a bubble, with its tail to the thing he is speaking of (or at his own head, when that is nothing on the page),
// and that thing is lit while the rest of the page is put a little in the dark (tutorPlace). Mostly he has you do
// each thing once: a step with `until` moves on by itself when you have done it.
// After that he keeps quiet until something happens for the first time, and then says what it means, once, from a
// panel in the corner.
// A step is what he says, which must be short enough for a bubble, and: `tab`, the place whose screen it is about (he
// waits at its door); `go`, a place he leads you to; `target`, what on the page he is speaking of (all of them, where
// there are several); `side`, which side of that the bubble is to stand on, if not under it; `town`, that it is the
// town itself he is speaking of (with a `target` besides, that is what is lit while the map of the town is not on the
// screen: the way out to it).

const TUTORIAL = [
  { text: 'Welcome, dominus. I am your steward. Walk with me, and I will show you the school and the town.' },
  { target: '#side', side: 'lefts',
    text: 'This bar shows the week, your money and your fame, and holds the <b>End week</b> button. Rest the mouse on anything, here or anywhere, and I will say what it is.' },
  { target: '#yard',
    text: 'This picture is the place you are in: for now, your school. When you go into another building, it shows the inside of that one.' },
  { town: true, target: '#yardOut .leave',
    text: 'The town is outside: <b>Leave</b> walks you out into the street, and the map of it. On the map you are the man with the gold mark over his head, and you walk about it to reach each building.' },
  { tab: 'ludus', target: '.lrow .acts', until: () => G.roster.some(g => g.activity !== 'rest'),
    text: 'These are your fighters. Each trains one skill a week, or rests. <b>Set one of them to train</b> with these small buttons on his row: strength, agility or skill.' },
  { tab: 'ludus', target: '.schoolbar',
    text: 'This strip sums up the school: who is fit, hurt or idle, and what a week costs. Its <b>Everyone</b> buttons give one order to all your men.' },
  { tab: 'ludus', target: '.statrow',
    text: 'Click a fighter and his dossier opens here. Each of these skills beats one of the others: <b>Strength beats Agility, Agility beats Skill, Skill beats Strength</b>. His highest is his style.' },
  { tab: 'ludus', target: '.statrow .stars',
    text: 'These stars are his talent for each skill: more stars, faster gains. The <b>This week</b> line above them says what this week\'s work will do for him.' },
  { tab: 'ludus', target: '[data-act=dtab][data-v=abil]', until: () => ui.tab === 'ludus' && ui.dtab === 'abil',
    text: 'A dossier has five pages. <b>Open Abilities</b>, here.' },
  { tab: 'ludus', target: '.abcols',
    text: 'He learns an ability when a skill reaches 5, 10 and 16, and two more past 20. In a fight his gold bar fills as blows land. When it is full he uses one, and you choose which.' },
  { tab: 'ludus', target: '[data-act=dtab][data-v=gear]', until: () => ui.tab === 'ludus' && ui.dtab === 'gear',
    text: 'Now <b>open Gear</b>.' },
  { tab: 'ludus', target: '.dollbox',
    text: 'This is what he wears, slot by slot: click a slot to change it. For now your men have practice weapons and no armour. The <b>Blacksmith</b> sells better.' },
  { target: '[data-act=endday]', side: 'lefts', until: () => G.day >= 2,
    text: 'Nothing happens until the week ends. Press <b>End week</b> here, or the E key.' },
  { tab: 'ludus', target: '.lrow .gauges',
    text: 'These three gauges are a man\'s health, fatigue and morale. Training tires him, and a tired man fights badly and can be hurt. Rest him before the games.' },
  { go: 'contracts', until: () => ui.tab === 'contracts',
    text: 'There is paid work in town. <b>Follow me to Contracts</b>: press <b>Leave</b>, and on the map walk with <b>W A S D</b> or click the building. Step onto its doorstep and it opens.' },
  { tab: 'contracts', target: '#view .panel.list:not(.oneline)',
    text: 'Patrons hire fighters by the week. Each offer in this list shows who is asking, how many men, and for how long. Click one to read what it pays and what it risks.' },
  { tab: 'contracts', target: '[data-act=cbest]',
    text: '<b>Pick the best</b> chooses who should go. But a man you send is <b>away</b>: he does not train, and he misses any games held meanwhile. With only two fighters, I would keep them home.' },
  { go: 'market', until: () => ui.tab === 'market',
    text: 'Now the <b>Market</b>. This way, dominus.' },
  { tab: 'market', target: '#view .panel.list:not(.sellmen)',
    text: 'New men arrive here every fifth week. Each shows his power and his three skills. Every man must be fed every week, so buy only when you can afford to keep him.' },
  { go: 'facilities', until: () => ui.tab === 'facilities',
    text: 'Now your own house, the <b>Household</b>, at the top left.' },
  { tab: 'facilities', target: '#view .htiles:not(.solo)',
    text: 'These are the posts of your household, and whoever is looking for work. Each says what it gives: the fee is paid once, the wage every week. The school\'s own buildings are improved at the <b>Ludus</b>.' },
  { tab: 'facilities', target: '#view .ledger',
    text: 'This ledger shows what a week costs you, and the <b>rations</b> above it are most of that. Do not spend everything: stay in debt too long and the creditors take the house.' },
  { target: '[data-act=skipdays]', side: 'lefts', until: () => isGamesDay(),
    text: 'Games are held every thirteenth week. Set your men to train, then press this button (the <b>G</b> key) until they come: it runs the weeks forward to the next market or games.' },
  { go: 'arena', until: () => ui.tab === 'arena' || !isGamesDay(),
    text: 'It is a games week, and the arena stands outside the walls. <b>Follow me to the east gate</b>, go out at it, and on the map beyond click the <b>Arena</b>. It costs no time.' },
  { tab: 'arena', target: '#view .panel.list',
    text: 'Each of these rows is a bout: click one and it opens beside them. <b>Might</b>, the number beside each name, says how dangerous that man is this week. <b>&#9650;</b> means your man\'s style beats his opponent\'s, and <b>&#9660;</b> the reverse.' },
  { tab: 'arena', target: '.bout:not(.done)', until: () => !G.bouts || G.bouts.some(b => b.done),
    text: 'Start with a bout marked <b>Favoured</b>. Here, click a fighter\'s name to enter him, or press <b>Pick the best</b> (B). Then <b>To the sand</b> (Enter). I will advise you once it begins.' },
  { text: 'A win pays a purse and fame, and fame opens bigger arenas. A beaten man may be spared or killed, and wounds keep him out for weeks.' },
  { text: 'Fighters earn rank from their bouts, and each new rank lets you choose a perk in his dossier.' },
  { text: 'Three more places stand outside the east gate: the temple, for your <b>Patrons</b>; the tavern, for your <b>Rivals</b>; and the record house, which keeps the <b>Chronicle</b>. The <b>Blacksmith</b> has his forge by the square.' },
  { text: 'That is the trade. Press <b>H</b> at any time for help, even in the middle of a fight. I will go home now, and speak only when something new happens.' },
];
// Where a tour begun before he walked the town (21 longer steps, read from a panel) is taken up in this one.
const TUT_WAS = [0, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 22, 23, 24, 26, 28];

// Things he explains the first time they happen. `when` returns whatever the text needs, or nothing.
const shutNew = () => !Object.keys(tutorState().seen).some(k => /^shut\d/.test(k));      // has he never yet spoken of a shut month?
const HINTS = [
  { id: 'debt', when: () => G.denarii < 0,
    text: () => `We are in debt, dominus. If we stay in debt for ${graceDays()} weeks in a row, the creditors take the house, and morale falls every week we owe money. Sell a man, cut the rations, dismiss staff, or win a purse.` },
  { id: 'thin', when: () => { const net = stipend() - upkeep(); return net < 0 && G.denarii >= 0 && Math.floor(G.denarii / -net) < daysToGames(); },
    text: () => 'At this rate we run out of money before the next games, dominus. <b>Household</b> shows where it goes. Cheaper rations, one wage less, or a contract that pays before then would see us through.' },
  // The month the arena is shut for building is where a school is ruined. He speaks of the first when it happens; of a
  // later one only if the purse will not last it. Each has an id of its own, so that he can speak again at the next.
  { id: () => 'shut' + (G.shuts || []).length, when: () => { const s = shutAhead(); return s && !G.field && (shutNew() || G.denarii < s.cost) && s; },
    text: s => {
      const have = Math.max(0, G.denarii), lack = s.cost - G.denarii, when = `The arena is shut for the building for <b>${s.left} ${s.left === 1 ? 'week' : 'weeks'}</b> more, dominus`;
      if (!shutNew()) return `${when}. At this week's rate the wait until the games on week ${s.back} will cost about <b>${s.cost} denarii</b>, and we have ${have}: <b>${lack} short</b>. Spend nothing we need not, and find work for the wait.`;
      const money = !s.cost ? 'The Guild\'s stipend covers our food and wages, so the wait costs us nothing.'
        : lack > 0 ? `At this week's rate the wait will cost about <b>${s.cost} denarii</b>, and we have ${have}: <b>${lack} short</b>. Spend nothing we need not.`
        : `At this week's rate the wait will cost about <b>${s.cost} denarii</b>. We have ${have}, which is enough if it is not spent first.`;
      return `Our name has outgrown the arena, dominus, and they are building a greater one. ${when}: there are no games and no purses until week ${s.back}, but food and wages go on. ${money} While it is shut, <b>Contracts</b> and the country beyond the <b>east gate</b> still pay. It will be so each time our fame reaches a greater arena.`;
    } },
  { id: 'field1', when: () => G.field && G.field.far,
    text: () => 'This is the province, dominus, and the whole school is with you. Move the column with <b>W A S D</b> or by clicking. The map is uncovered as you walk. <b>Marching takes time</b>: the bar at the top left shows how much of this week\'s march is left, and when it runs out the column makes camp and the week ends. Point at any spot to see how many weeks away it is. Once you set out, the weeks left are counted at the bottom of the map. Every step into a place takes a week, and so does making camp (<b>E</b>). <b>M</b> shows the whole map. To go home, walk back in at the town gate.' },
  { id: 'field2', when: () => G.field && tutorState().seen.field1 && wildSites().find(st => siteKnown(st) && !siteDone(st)),
    text: st => `A place has come into view: <b>${st.name}</b>. Hover over a place to see what it is. The red skulls show how hard it will be. Click a name under <b>Places known</b>, on the right, to walk there. If there is a fight, every fit man takes part, up to nine.` },
  { id: 'fieldgames', when: () => G.field && G.field.far && daysToGames() <= 1,
    text: () => `The games are ${daysToGames() === 0 ? 'this week' : 'next week'}. If we are not back at the arena's door that week they are held without us: no purses, and the Magistrate notices. <b>Go home</b> (R) takes us to the town gate, and the arena is a step from it.` },
  { id: 'fieldworn', when: () => G.field && G.roster.some(g => !g.away) && fieldParty().length * 2 <= G.roster.filter(g => !g.away).length,
    text: () => 'Half the school or more is unfit to fight. <b>Make camp</b> rests them, though more slowly than at home. Or turn for home before something finds us in this state.' },
  { id: 'fieldfar', when: () => G.field && G.field.far && wildTier(G.field.x, G.field.y) >= 3,
    text: () => 'We are a long way from town now. The skulls beside the region\'s name, at the top left, show how dangerous it is. Enemies out here are stronger than anything near the town, and the rewards are bigger.' },
  { id: 'hurt', when: () => G.roster.find(g => g.injury > 0 && !g.away),
    text: g => `<b>${g.name}</b> is wounded. He cannot train or fight until he heals; his row shows the weeks left. A medicus and a better infirmary shorten the wait.` },
  { id: 'perk', when: () => G.roster.find(g => g.perkPending > 0),
    text: g => `<b>${g.name}</b> has earned a new rank. Open his dossier and press <b>Choose a perk</b>. You pick one of three, and the choice is permanent.` },
  { id: 'spent', when: () => G.roster.find(g => g.fatigue > 75 && g.injury <= 0 && !g.away),
    text: g => `<b>${g.name}</b> is exhausted. His charge fills slowly in a fight, and if he trains like this he may be injured. A week or two of rest fixes it${G.autoRest ? '. He will rest without being told while the box above the roster is ticked' : ''}.` },
  { id: 'choose', when: () => G.roster.find(g => abilitiesKnown(g).length > ABILITY_CARRY),
    text: g => `<b>${g.name}</b> now knows more than five abilities, and only five go with him into the arena. On the <b>Abilities</b> page of his dossier, click an ability to take it out, and another to put it in.` },
  { id: 'idle', when: () => G.day >= 3 && !isGamesDay() && G.roster.find(g => !g.away && g.injury <= 0 && g.activity === 'rest' && g.hp >= maxHp(g) && g.fatigue <= 0),
    text: g => `<b>${g.name}</b> is resting although he is healthy and not tired: a week of training wasted. Set him to train a skill with the buttons on his row, or with keys 1 to 5.` },
  { id: 'full', when: () => G.roster.length >= capacity() && G.day >= 2,
    text: () => 'Every cell is full. To buy another man, improve the <b>Barracks</b> at the <b>Ludus</b> (press <b>The school</b> there), or sell a man: the dealer at the <b>Market</b> shows what he would pay.' },
  { id: 'request', when: () => G.request && !G.request.done && !G.field && (G.request.type === 'tithe' || G.request.day === G.day) && G.request,
    text: r => `${PATRONS[r.patron].name} ask${r.patron === 'guild' ? '' : 's'} something of us, dominus: ${requestText(r)}. If we do it we gain ${r.favor} favour${r.pay ? ` and ${r.pay} denarii` : ''}; if we do not, we lose four. It is listed under <b>Patrons</b>. Once they know us better, you can also <b>ask</b> them for things there.` },
  { id: 'called', when: () => (G.bouts || []).find(b => b.called && !b.done),
    text: b => `Your challenge to <b>${b.house}</b> is on this week's list of bouts at the <b>Arena</b>: their champion, for a double purse. You made the challenge, dominus. If we send nobody, the town will not let us forget it.` },
  { id: 'grudge', when: () => (G.bouts || []).find(b => b.grudge && !b.done),
    text: b => `<b>${b.house}</b> has challenged you: there is a grudge match on this week\'s list of bouts at the <b>Arena</b>. Fight it, win or lose, and the feud cools. Ignore it and the Magistrate and your own men will think less of you.` },
  { id: 'gear', when: () => G.armoury.length > 0,
    text: () => 'There is a spare piece of gear in the armoury. To give it to a man, select it at the <b>Blacksmith</b> and press <b>Give him</b> beside his name, or open his dossier and go to <b>Gear</b>. A weapon can only be used by the type of fighter it was made for.' },
  { id: 'away', when: () => G.jobs.length > 0,
    text: () => 'Some of our men are away. The <b>Contracts</b> screen shows who, and when they will be back. Sometimes a message will come asking what they should do; I will bring it to you.' },
  { id: 'quest', when: () => G.roster.find(g => g.quest && QUESTS[g.quest.id] && !g.away),
    text: g => `You gave <b>${g.name}</b> your word. The place is ${questWhere(g)}, out through the east gate, and it is marked on the province map. Take the whole school there, and do not keep him waiting for weeks.` },
  { id: 'gate', when: () => gateOpen() && !G.field,
    text: () => 'The gate-captain will let you past the arena now. Out at the <b>east gate</b>, beyond the arena and the tavern, is the province: lairs, outlaws, old tombs, and stranger things. The whole school marches out together. Weeks pass as you march, and each place you go into takes a week. Watch the date of the games: they are held without you if you are away.' },
  { id: 'asked', when: () => G.contracts.find(c => c.asked),
    text: c => `${PATRONS[c.patron].name} has asked for your house by name: see <b>Contracts</b>. It earns more favour than ordinary work, and you lose favour if it is still on the board at the next market week.` },
  { id: 'festival', when: () => G.festival && G.festival.day - G.day <= 5 && G.festival.day > G.day,
    text: () => `A festival is coming: <b>${FESTIVALS[G.festival.type].name}</b>. ${FESTIVALS[G.festival.type].blurb} It is held on a games week, alongside the ordinary bouts. Have your best men rested for it.` },
  { id: 'tourney', when: () => G.tourney && G.tourney.state === 'open',
    text: () => 'The tournament is open for entries at the <b>Arena</b>. You enter one champion. He fights up to three bouts in one day with little rest between them, and the last man standing wins the laurel. He takes no part in the ordinary games that week.' },
  { id: 'feud', when: () => G.houses.find(H => H.grudge >= 40),
    text: H => `The feud with <b>${houseDef(H.id).name}</b> is now so bad that their champion will challenge you at the next games. Refuse him and the town, and your own men, will think less of you. See <b>Rivals</b>.` },
  { id: 'bond', when: () => G.bonds.length > 0,
    text: () => 'Two of your men have formed a bond. Friends hit harder when they fight side by side, and grieve if one dies. Rivals train harder, but fight worse on the same side. It is on the <b>Story</b> page of each man.' },
  { id: 'morale', when: () => G.roster.find(g => g.morale < 30 && !g.away),
    text: g => `<b>${g.name}</b> has low morale. Men like this train slowly and yield early, and may desert if sent away on a contract. Better rations, a cook, the baths and victories all help.` },
  { id: 'tier', when: () => tier() >= 1,
    text: () => `The house has made its name: we now fight at the <b>${TIERS[tier()].name}</b>. The purses are richer and the opponents harder. Some bouts are now <b>to the death</b>, marked in red. Think twice before you enter one.` },
  { id: 'veteran', when: () => G.roster.find(canFree),
    text: g => `<b>${g.name}</b> has eight victories. You may free him by granting him the wooden sword, on the <b>Orders</b> page of his dossier. He leaves for good, the school gains fame, and every man left in the yard gains morale.` },
];

// What he says the first time each thing happens in a fight: shown over the arena, one at a time. `when` says it is the
// moment for it, `gone` that the moment has passed and it should be taken down unanswered (to be said another time).
const FIGHT_HINTS = [
  { id: 'f_card', when: B => B.intro > 0.6 && B.introDur - B.intro > 0.9, gone: B => B.intro <= 0.3,
    text: () => 'This card shows the two sides: who they are, their power and their style. Below that is how they compare, and whose style has the edge. Click the sand to put it away.' },
  { id: 'f_keys', when: B => B.hands && B.me && B.intro <= 0 && !B.planning && !B.over && !B.take, gone: B => B.over || !B.hands || !B.me, hold: () => true, top: () => true,
    text: B => `You fight as <b>${B.me.g.name}</b> with your own hands: he is the man under the gold mark. <b>W A S D</b> move him. The <b>left mouse button</b> strikes at the man he faces: a touch of it is a quick blow, and held down he gathers each blow into a <b>heavy</b> one, slower, harder, past any shield, and throwing the man back. Draw the mouse a little way while the button is down and the blow is sent that way: towards his man a thrust, down an overhead blow, up a rising cut, away from him a low cut at the leg, and any way between them a blow between the two (the book, <b>H</b>, says what each may do). When a man begins a blow at him, a <b>ring</b> shows over that man's head and fills as the blow comes. As it is about to fall the fight stops for a moment, and the way he swept the blow is drawn in red. Hold the <b>right button</b> and flick the mouse <b>against</b> it, whichever way it comes: up at a blow coming down, towards him at a thrust, aslant at one that comes aslant. A <b>dome</b> opens on that side, wider the sooner you answer, and a blow that comes in through it is turned and the striker thrown off it. Your own blows are shown the same way, in gold, and the other man answers them. <b>E</b> shoves the man in front of him back, onto the wall if it is near, and leaves him off his balance. <b>Space</b> steps him aside, the way he is going: the blow misses outright, and nobody is thrown off. Then it is a few seconds before he has another step in him, fewer for an agile man (the ring at his feet fills as it comes back). His skills and his kit still decide how hard and how surely he hits. The keys are written under the sand, and <b>P</b> pauses.${planners(B).length > 1 ? ' Your other men fight for themselves. For the first few seconds, until he has struck or been hurt, you may <b>fight as another</b> of them instead: click that man on the sand, or his name under the sand.' : ''}` },
  { id: 'f_ring', when: B => B.hands && B.me && !B.over && B.intro <= 0 && !B.planning && !B.take && !B.answer && !B.cut && !!toldSoonest(B) && toldSoonest(B).t <= (toldSoonest(B).t0 || 1) * 0.65, gone: B => B.over || !B.me || !toldSoonest(B), hold: () => true, top: () => true,
    at: B => toldSoonest(B),
    text: B => { const o = toldSoonest(B); return `<b>${o.g.beast ? 'The ' + o.c.name.toLowerCase() : o.g.name}</b> has begun a blow at your man. The <b>ring</b> over his head fills as it comes. ${o.g.beast ? 'A beast\'s blow lands when it is full: <b>step aside</b> (Space) before then.' : 'When it is full the fight stops for a moment and his swipe is drawn in red: hold the <b>right button</b> and flick the mouse against it, or <b>step aside</b> (Space).'} A <b>white point</b> in the ring says which blow he means: pointing <b>down</b>, an overhead blow, slower to come, but it may daze; pointing <b>up</b>, a rising cut, which gets under a shield and may cut the arm; pointing <b>at your man</b>, a thrust, which may open a vein; pointing <b>away</b> from him, a low cut, which may lame him. Pointing <b>aslant</b>, it is a blow between two of them, and comes in from there.`; } },
  { id: 'f_moment', when: B => B.hands && B.me && !B.over && !!B.moment && B.moment.mine && !B.moment.said && B.moment.age > 0.15, gone: B => !B.moment || !B.moment.mine || !!B.moment.said, hold: () => true, top: () => true,
    text: () => 'His blow is about to fall, and the fight is held for your answer. The <b>red line</b> is the way he swept it; the ring round your man is the time you have. Hold the <b>right button</b> and flick the mouse <b>against</b> the red line: <b>up</b> at a blow coming down, <b>down</b> at one coming up, <b>towards him</b> at a thrust, <b>away</b> from him at a low cut, which comes in behind the leg, and <b>aslant</b> at one that comes aslant: the dome goes up wherever you flick it. A <b>dome</b> opens on that side. The sooner you answer, the further round it reaches and the longer he is thrown off when his blow is turned on it; a narrow one must be raised nearly square against the blow. A blow that gets past the dome is left to your man\'s own feet and shield. <b>Space</b> steps him clear instead, when he has a step in him.' },
  { id: 'f_hud', when: B => !B.hands && B.intro <= 0 && !B.over && !B.answer && !B.planning && B.time > 1.2, gone: B => B.over || B.hands || B.time > 16,
    text: () => 'Your men are red; theirs are blue. Each corner shows a man\'s health as a number and, in gold, his <b>charge</b>. Hover over any fighter to see everything about him. <b>P</b> pauses, and <b>L</b> opens the log of everything that has happened. <b>You: watching</b>, on the bar below, puts your own hands into the fight.' },
  { id: 'f_charge', when: B => B.hands && B.me && !B.over && B.intro <= 0 && !B.planning && !B.take && !B.answer && !B.cut && B.me.charge >= 100 && B.me.stun <= 0, gone: B => B.over || !B.me || B.me.charge < 100, hold: () => true, top: () => true,
    text: B => `<b>${B.me.g.name}</b>'s <b>charge</b> is full: the gold bar under his health. It buys one <b>ability</b>, and the fight has stopped for you to choose it. Each card says what the ability does, the reasons for and against using it right now, and roughly what it would do to the man he faces. Press its number (<b>1</b>${B.me.abl.length > 1 ? ' to <b>' + B.me.abl.length + '</b>' : ''}) or click the card.${liveFoes(B, B.me).length > 1 ? ' <b>Tab</b>, or a click on one of theirs, changes whom he faces.' : ''} <b>Hold it</b> (Q) if the moment is wrong: he fights on with it full, and you are asked again in a few seconds.` },
  { id: 'f_answer', when: B => B.answer && B.answer.t === B.me, gone: B => !B.answer, hold: () => true, top: () => true,
    text: B => `<b>${B.answer.f.g.beast ? 'The ' + B.answer.f.c.name.toLowerCase() : B.answer.f.g.name}</b> is about to use <b>${B.answer.ab.name}</b> on your man, and he has seen it coming. For a moment everything all but stops, and he may answer it as he fights. <b>Guard</b> (the right button) braces against it: half the hurt, and he keeps his feet. <b>Step aside</b> (Space) tries to slip it altogether: his Agility against the other man's Skill. Either costs 40 of his charge. If he is holding a <b>full</b> charge, <b>Strike</b> (the left button) gets his blow in first and breaks the ability off. Press nothing and he takes it. The plate at the foot of the sand shows what each would cost him, and how long he has.` },
  { id: 'f_take', when: B => !!B.take && !B.over && !!B.fell, gone: B => !B.take, top: () => true,
    text: () => 'Your man is out of it, and the fight waits for you. You take up another of yours and fight on as him: click him, here or on the sand, or press his number. Or let them fight it out for themselves, and watch.' },
  { id: 'f_low', when: B => !B.over && B.intro <= 0 && canOrder(B, 'yield') && B.fighters.some(f => f.team === 0 && !out(f) && f.hp < f.maxHp * 0.3), gone: B => B.over || B.towel, hold: B => !!(B.hands && B.me && !B.planning), top: B => !!(B.hands && B.me),
    text: () => 'One of your men is close to going down: his row is flashing red. <b>Throw in the cloth</b> (press C twice) makes your worst-hurt man yield at once. A man who yields is spared far more often than one who is struck down. You can do it once per bout.' },
  { id: 'f_end', when: B => B.over && B.outro > 0.9 && !B.wild && !B.hunt, gone: () => false,
    text: () => 'The fight is over. Now the crowd judges each fallen man: watch the stands, and the editor\'s thumb above his box. A good show means more of them are spared. Then the summary appears, and a click takes you to the result.' },
];
const toldSoonest = B => tolds(B).reduce((a, o) => !a || o.t < a.t ? o : a, null);      // of the blows on their way to his man, the one that lands first
function paintFightTip() {
  const el = $('#arenaTip'); if (!el) return;
  const t = G && tutorState(), B = fight && !fight.finished ? fight.B : null;
  if (!B || !t || (!t.on && !t.hints)) { el.hidden = true; if (fight) fight.tipHold = false; fightTipPlace(el, null); return; }
  let h = FIGHT_HINTS.find(x => x.id === fight.tipId);
  if (h && (t.seen[h.id] || h.gone(B))) { h = null; fight.tipId = null; }
  if (!h) { h = FIGHT_HINTS.find(x => !t.seen[x.id] && x.when(B)) || null; fight.tipId = h ? h.id : null; if (h) SFX.ui('hint'); }
  // Some of what he says cannot be read by a man with a fight on his hands: for those the fight waits (fightLoop)
  // until he has been answered. Said while it is waiting already (the plans, a man to be chosen), nothing more is held.
  const hold = !!(h && h.hold && h.hold(B)), top = !!(h && h.top && h.top(B));
  fight.tipHold = hold;
  // What he says of a thing on the sand (at) is a bubble beside that thing, as on his tour; in a narrow window it is the panel.
  const o = h && h.at && !tutNarrow.matches ? h.at(B) : null;
  const sig = h ? h.id + (hold ? '!' : '') + (top ? '^' : '') + (o ? '@' : '') : '';
  if (sig !== fight.tipSig) {
    fight.tipSig = sig; fight.tipSide = null;
    el.hidden = !h;
    if (h) {
      el.className = o ? 'bubble' : top ? 'top' : '';
      el.innerHTML = `<div class="who">Your steward</div><p>${h.text(B)}</p>${hold ? '<div class="wait">The fight waits while you read.</div>' : ''}<div class="row"><button class="primary" data-act="fhintok" data-v="${h.id}">Understood${hold ? ' <span class="k">Enter</span>' : ''}</button><button data-act="tutoff" style="margin-left:auto">No more advice</button></div>`;
    }
  }
  fightTipPlace(el, o, B);
}
// What he says about a ring on the sand is put where his words on the tour are (tutorPlace): a bubble over the ring
// with its tail to it, or beside it or under it where that fits better, and the rest of the fight dimmed (#arenaSpot)
// with a hole over the ring. o: the man the ring is over, or nobody, when what he says is the panel it otherwise is.
// Called at every frame of the fight, since the picture may still be moving under it.
function fightTipPlace(el, o, B) {
  const spot = $('#arenaSpot'), cv = $('#arenaCanvas');
  if (!o || !spot || !cv) { if (spot) spot.hidden = true; if (el.style.left) el.style.left = el.style.top = ''; return; }
  const z = ui.z || 1, vw = innerWidth, vh = innerHeight, n1 = v => Math.round(v * 10) / 10;
  const cr = cv.getBoundingClientRect(), k = cr.width / 1280, p = toldAt(B, o), cx = cr.left + p.x * k, cy = cr.top + p.y * k, r = p.r * k * 1.7;
  const d = `M0 0H${n1(vw / z)}V${n1(vh / z)}H0ZM${n1((cx - r) / z)} ${n1(cy / z)}a${n1(r / z)} ${n1(r / z)} 0 1 0 ${n1(2 * r / z)} 0a${n1(r / z)} ${n1(r / z)} 0 1 0 ${n1(-2 * r / z)} 0Z`;
  if (spot._d !== d) { spot._d = d; spot.style.clipPath = `path(evenodd, "${d}")`; }
  spot.hidden = false;
  const b = el.getBoundingClientRect(), W = b.width, H = b.height, gap = 11 * z, A = [cx - r, cy - r, 2 * r, 2 * r];
  const bx = clamp(cx - W / 2, 6, vw - W - 6), by = clamp(cy - H / 2, 4, vh - H - 4), far = B.me && B.me.x > o.x ? 'lefts' : 'rights';      // beside it, on the side away from his own man
  const spots = { above: [bx, A[1] - H - gap], under: [bx, A[1] + A[3] + gap], lefts: [A[0] - W - gap, by], rights: [A[0] + A[2] + gap, by] };
  const fits = ([x, y]) => x >= 4 && y >= 4 && x + W <= vw - 4 && y + H <= vh - 4;
  const side = fight.tipSide && fits(spots[fight.tipSide]) ? fight.tipSide : ['above', far, far === 'lefts' ? 'rights' : 'lefts', 'under'].find(n => fits(spots[n])) || 'under';
  fight.tipSide = side;      // (and it stays on the side it was first put, while it fits there: the picture is still settling under it)
  const x = clamp(spots[side][0], 4, Math.max(4, vw - W - 4)), y = clamp(spots[side][1], 4, Math.max(4, vh - H - 4));
  el.style.left = n1(x / z) + 'px'; el.style.top = n1(y / z) + 'px';
  el.style.setProperty('--tail', n1((side === 'lefts' || side === 'rights' ? clamp(cy - y, 18, H - 18) : clamp(cx - x, 18, W - 18)) / z) + 'px');
  el.classList.toggle('under', side === 'under'); el.classList.toggle('lefts', side === 'lefts'); el.classList.toggle('rights', side === 'rights');
}

// The steward's notes on this save. Older saves have none: they get advice only if they ask for it.
function tutorState() {
  const t = G.tut || (G.tut = { step: 0, on: false });
  if (t.hints === undefined) t.hints = !!t.on;
  if (!t.seen) t.seen = {};
  if (t.v !== 3) { if (t.on) t.step = t.v === 2 ? t.step + (t.step > 2 ? 1 : 0) : TUT_WAS[t.step] || 0; t.v = 3; }      // a tour begun before he walked the town is taken up where it was (and one from his first day of walking: it had no step for the town)
  return t;
}
// The tour is begun. The master is stood on the step of his school, out in the street, where the steward can walk up to him.
function tourBegin() { G.tut = { step: 0, on: true, hints: true, seen: {}, v: 3 }; ui.tab = 'ludus'; ui.dtab = 'stats'; villagePlace('ludus'); vil.inside = null; vil.stew = null; ui.stewNew = true; }
const stewardSays = (head, text, buttons, done) => `<div class="who">${head}</div>${done === undefined ? '' : `<div class="bar prog"><i style="width:${Math.round(done * 100)}%"></i></div>`}<p>${text}</p><div class="row">${buttons}</div>`;

function renderTutor() {
  const el = $('#tutor');
  document.querySelectorAll('.tut-glow').forEach(x => x.classList.remove('tut-glow'));
  const t = G && tutorState();
  ui.wayTo = null; ui.tutAim = null;
  el.classList.toggle('field', !!(G && G.field));
  if (t && t.on && !G.ruin) {
    while (t.step < TUTORIAL.length && TUTORIAL[t.step].until && TUTORIAL[t.step].until()) t.step++;
    if (t.step >= TUTORIAL.length) { t.on = false; save(); }
  }
  if (!t || !t.on || G.ruin) stewardHome();      // no tour: he has no business in the street
  if (!t || G.ruin || (!t.on && !t.hints)) { el.hidden = true; tutorPlace(); return; }
  if (t.on) {
    const s = TUTORIAL[t.step], away = !!s.tab && s.tab !== ui.tab, last = t.step === TUTORIAL.length - 1, fresh = ui.stewardSaid !== 'step' + t.step;
    const door = away ? s.tab : s.go || null;      // the place he wants you in, when you are not in it
    // He goes ahead to that door, or to the gate for a place outside the walls. With nowhere to take you he waits at
    // the door of the screen he is speaking of, or stays where he is.
    stewardTo(door ? (isOut(door) ? 'gate' : door) : s.tab && !isOut(s.tab) ? s.tab : vil.stew ? vil.stew.key : isOut(ui.tab) ? 'gate' : ui.tab, !ui.stewNew);
    ui.stewNew = false;
    if (fresh) { if (ui.stewardSaid) SFX.ui('hint'); ui.stewardSaid = 'step' + t.step; }
    el.innerHTML = stewardSays(`Your steward &middot; ${t.step + 1} of ${TUTORIAL.length}`,
      s.text + (away ? ` <span class="dim">Walk to ${TAB_NAMES[s.tab]}.</span>` : s.until ? ' <span class="dim">Do it, and I will go on.</span>' : ''),
      `<button class="${s.until ? '' : 'primary'}" data-act="tutnext"${s.until ? tip('Goes on to the next thing without doing this one.') : ''}>${s.until ? 'Skip' : last ? 'Thank you' : 'Next'}</button>
       ${TUTORIAL.slice(0, t.step).some(x => !x.until) ? '<button data-act="tutback">Back</button>' : ''}
       <button data-act="tutoff" style="margin-left:auto">Dismiss him</button>`, t.step / TUTORIAL.length);
    el.hidden = false;
    const targets = s.target && !away ? [...document.querySelectorAll(s.target)] : [];
    targets.forEach(x => x.classList.add('tut-glow'));
    if (fresh && targets[0] && targets[0].scrollIntoView) targets[0].scrollIntoView({ block: 'nearest' });
    ui.tutAim = { sel: door ? '#yardOut .leave' : s.target || null, town: !!door || !!s.town, side: s.side };      // what is lit, and what the bubble's tail is to: the thing itself, or the town (and himself in it) when he speaks of that or is taking you somewhere in it
    ui.wayTo = door;                                                                                  // a gold frame round that door, and an arrow over it
    tutorPlace();
    return;
  }
  for (const h of HINTS) {
    const id = typeof h.id === 'function' ? h.id() : h.id;      // most are said once; one that can be said again names itself by when
    if (t.seen[id]) continue;
    const about = h.when();
    if (!about) continue;
    if (ui.stewardSaid !== 'hint' + id) { SFX.ui('hint'); ui.stewardSaid = 'hint' + id; }
    el.innerHTML = stewardSays('Your steward', h.text(about), `<button class="primary" data-act="hintok" data-v="${id}">Understood</button><button data-act="tutoff" style="margin-left:auto">No more advice</button>`);
    el.hidden = false;
    tutorPlace();
    return;
  }
  el.hidden = true;
  tutorPlace();
}

// Where the steward's words are put, and what is lit. His words are a bubble with its tail to whatever he is speaking
// of: beside that thing when it is something on the page (under it where there is room, or on the side the step asks
// for, or wherever else it fits), and at his own head when it is not: when he greets you, when he speaks of the town
// he stands in, and while he walks ahead of you. With nothing on the page to point at and himself not to be seen (in
// a place outside the walls, out in the province, in a fight), or in a window too narrow for a bubble, they are the
// panel in the corner that his later advice is. The light (#spot) is a veil over the whole page with holes in it: one
// over what he is speaking of, and one over himself. Called whenever he says something new, and at every frame of
// the town (villageFrame), since he walks.
const tutNarrow = matchMedia('(max-width: 720px)');
function tutorPlace() {
  const el = $('#tutor'), spot = $('#spot'), cv = $('#village'); if (!el || !spot || !cv) return;
  const t = G && G.tut, s = vil.stew, z = ui.z || 1, aim = ui.tutAim, vw = innerWidth, vh = innerHeight;
  const tour = !!(t && t.on && !el.hidden && !G.field && $('#arena').hidden), town = tour && cv.offsetWidth > 0, seen = town && !!s && !s.home;
  const cr = town ? cv.getBoundingClientRect() : null, k = cr ? cr.width / VILLAGE.W : 1, at = (x, y) => [cr.left + x * k, cr.top + y * k];
  // What he is speaking of: the whole town, or a thing on the page. Several things of a kind (the buttons of every row) are lit as one.
  let lit = tour && aim && aim.town && cr ? [cr.left, cr.top, cr.width, cr.height] : null;
  if (tour && aim && aim.sel && !lit) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of document.querySelectorAll(aim.sel)) { if (!q.offsetWidth) continue; const r = q.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
    if (x1 > x0) lit = [x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10];
  }
  const thing = lit && !(aim.town && cr) ? lit : null, holes = lit ? [lit] : [];      // (the town, when its map is on the screen; from inside a place, the way out to it)
  if (thing && seen) { const [x, y] = at(s.x, s.y - 9); holes.push([x - 12 * k, y - 14 * k, 24 * k, 28 * k]); }
  const n1 = v => Math.round(v * 10) / 10;
  const d = holes.length ? `M0 0H${vw}V${vh}H0Z` + holes.map(([x, y, w, h]) => { const r = Math.min(8, w / 2, h / 2); return `M${n1(x + r)} ${n1(y)}h${n1(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n1(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n1(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n1(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}Z`; }).join('') : '';
  if (spot._d !== d) { spot._d = d; spot.hidden = !d; if (d) spot.style.clipPath = `path(evenodd, "${d}")`; }
  // the bubble
  const on = tour && !tutNarrow.matches && (!!thing || seen);
  el.classList.toggle('bubble', on);
  if (!on) { if (el.style.left) el.style.left = el.style.top = ''; el.classList.remove('under', 'lefts', 'rights', 'coming'); return; }
  el.classList.toggle('coming', !thing && t.step === 0 && !!s.path);      // not a word until he has walked up to you
  // What its tail is to (A): the thing, or himself from his head to his feet. And what it must not lie over (keep):
  // the building he is taking you to.
  const b = el.getBoundingClientRect(), W = b.width, H = b.height, gap = 11 * z, f = thing ? 0.5 : 0.35;
  const A = thing || (([x, y]) => [x - 6 * k, y, 12 * k, 24 * k])(at(s.x, s.y - 20)), cx = A[0] + A[2] / 2, cy = A[1] + A[3] / 2;
  const p = !thing && ui.wayTo && !isOut(ui.wayTo) ? placeOf(ui.wayTo) : null, keep = p ? [...at(p.x, p.y - 8), p.w * k, (p.h + 14) * k] : null;
  const bx = clamp(cx - W * f, 6, vw - W - 6), by = clamp(cy - H * f, 4, vh - H - 4);
  const spots = { above: [bx, A[1] - H - gap], under: [bx, A[1] + A[3] + gap], lefts: [A[0] - W - gap, by], rights: [A[0] + A[2] + gap, by] };
  const fits = ([x, y]) => x >= 4 && y >= 4 && x + W <= vw - 4 && y + H <= vh - 4, clear = ([x, y]) => !keep || !(x < keep[0] + keep[2] && keep[0] < x + W && y < keep[1] + keep[3] && keep[1] < y + H);
  const order = thing ? [aim.side, 'under', 'above', 'lefts', 'rights'].filter(Boolean) : ['above', 'under'];
  const side = order.find(n => fits(spots[n]) && clear(spots[n])) || order.find(n => fits(spots[n])) || 'under';
  const x = clamp(spots[side][0], 4, Math.max(4, vw - W - 4)), y = clamp(spots[side][1], 4, Math.max(4, vh - H - 4));
  el.style.left = n1(x / z) + 'px'; el.style.top = n1(y / z) + 'px';
  el.style.setProperty('--tail', n1((side === 'lefts' || side === 'rights' ? clamp(cy - y, 18, H - 18) : clamp(cx - x, 18, W - 18)) / z) + 'px');
  el.classList.toggle('under', side === 'under'); el.classList.toggle('lefts', side === 'lefts'); el.classList.toggle('rights', side === 'rights');
}

// What has just happened is shown: the reports of it, then whatever now wants an answer, and the end of the campaign
// if it has come. (After a week ends, a fight is left, a campaign is opened: wherever the game has moved on.)
function showWhatCame() { showReports(); if (G.pendingEvent) showEvent(); checkEnd(); }
// A day has passed out in the province: show what it brought.
function fieldDayDone() { render(); showWhatCame(); }

// ---------- help: the keys and the rules of the trade, in one place ----------
// ---- choosing a perk ----
// Which perks sit well with which style of fighting: no more than a word of advice.
const PERK_SUITS = { str: ['brute', 'bloodthirsty', 'lionheart', 'ironhide', 'thickskin', 'killer', 'finisher', 'shieldmate', 'testudo', 'longreach'], agi: ['quick', 'guarded', 'ironlungs', 'tireless', 'showy', 'fleet', 'duelist', 'opener', 'twinfury', 'longnet'], skl: ['keen', 'killer', 'guarded', 'disciplined', 'steady', 'duelist', 'quickstudy', 'undershield', 'ironwill'] };
const PERK_KIND = { brute: 'Attack', quick: 'Attack', keen: 'Attack', bloodthirsty: 'Attack', lionheart: 'Attack', killer: 'Attack', ironhide: 'Defence', guarded: 'Defence', thickskin: 'Defence', steady: 'Spirit', showy: 'The crowd', disciplined: 'Training', tireless: 'Training', ironlungs: 'Abilities',
  duelist: 'Attack', shieldmate: 'Attack', finisher: 'Attack', opener: 'Abilities', quickstudy: 'Abilities', fleet: 'Defence', ironwill: 'Defence', mender: 'Training', teacher: 'Training', darling: 'The crowd',
  testudo: 'His craft', undershield: 'His craft', longnet: 'His craft', longreach: 'His craft', twinfury: 'His craft' };
// What a perk would change for this man, in his own figures: he is weighed as he would walk onto the sand with and without it.
function perkEffect(g, t) {
  const rows = [];
  try {
    // he is weighed as he is, then with the perk put on him for a moment, so that everything else about him is the same
    const a = makeFighter(g, 0, 0, 1), a3 = makeFighter(g, 0, 0, 3), r0 = trainRate(g), t0 = trainTire(g, false), h0 = restGain(g)[0];
    g.traits.push(t);
    let b, b3, r1, t1, h1;
    try { b = makeFighter(g, 0, 0, 1); b3 = makeFighter(g, 0, 0, 3); r1 = trainRate(g); t1 = trainTire(g, false); h1 = restGain(g)[0]; } finally { g.traits.pop(); }
    const add = (lab, x, y, fmt, lowGood) => { if (Math.abs(y - x) > 1e-6) rows.push(`<div><span>${lab}</span><b>${fmt(x)}</b><i>&rarr;</i><b class="${(y > x) !== !!lowGood ? 'good' : 'bad'}">${fmt(y)}</b></div>`); };
    const pc = v => Math.round(v * 100) + '%', f1 = v => v.toFixed(1);
    add('Damage per blow', a.dmg, b.dmg, f1);
    add('Seconds between blows', a.atkTime, b.atkTime, v => v.toFixed(2), true);
    add('Health', a.maxHp, b.maxHp, v => Math.round(v));
    add('Armour', a.armor, b.armor, f1);
    add('Dodge', a.dodge, b.dodge, pc); add('Block', a.block, b.block, pc);
    add('Accuracy', a.acc, b.acc, pc); add('Critical hit chance', a.crit, b.crit, pc);
    add('Critical hit damage', a.critMult, b.critMult, v => '&times;' + v.toFixed(1));
    add('Crowd appeal', a.show, b.show, pc);
    add('Charge fills at', a.chargeRate, b.chargeRate, pc);
    add('Training speed', r0, r1, pc);
    add('Fatigue from a week of training', t0, t1, f1, true);
    add('Health from a week of rest', h0, h1, v => Math.round(v));
    add('Speed on the sand', a.speed, b.speed, f1); add('Reach', a.reach, b.reach, v => Math.round(v));
    add('Stuns shortened by', a.stunRes, b.stunRes, pc); add('Charge at the start', a.charge, b.charge, v => Math.round(v) + '%');
    if (Math.abs(b.dmg - a.dmg) < 1e-6) add('Damage when fighting beside others', a3.dmg, b3.dmg, f1);
    add('Damage taken when fighting beside others', 1 - a3.resist, 1 - b3.resist, pc, true);
  } catch (e) { /* the description alone will have to do */ }
  return rows.join('');
}
function perkModal(g) {
  const offer = perkOffer(g), st = styleOf(g), c = CLASSES[g.cls];
  const cards = offer.map((t, i) => {
    const T = TRAITS[t], armed = ui.perkArm === g.id + ':' + t, suits = st && PERK_SUITS[st].includes(t), fx = perkEffect(g, t);
    return `<button class="perkcard ${armed ? 'armed' : ''} ${T.cls ? 'craft' : ''}" data-act="pickperk" data-v="${g.id}" data-w="${t}">
      <span class="k">${i + 1}</span><span class="kind">${PERK_KIND[t] || 'Perk'}</span>
      <b>${T.name}</b>
      <span class="desc">${T.desc}</span>
      ${fx ? `<span class="fx"><em>For ${g.name}</em>${fx}</span>` : '<span class="fx none">Its effect depends on the situation, so there are no figures to show.</span>'}
      ${suits ? `<span class="suits">${ic(st)} Suits his ${STAT_NAMES[st].toLowerCase()} style</span>` : ''}
      <span class="take">${armed ? 'Sure? This is permanent. Press again.' : 'Choose'}</span></button>`;
  }).join('');
  return `<div class="perkbox"><div class="perkhead"><canvas class="portrait" width="192" height="224" data-portrait="${g.id}"></canvas>
      <div><div class="rise">Rises to ${RANKS[g.rank].name}</div><h2>${g.name}</h2>
        <div class="dline">${c.name} of ${g.origin} &middot; ${ratingLine(g)} &middot; ${styleMark(g)} &middot; ${g.wins}W ${g.losses}L</div>
        <div class="has">${g.traits.length ? g.traits.map(t => TRAITS[t] ? `<span class="chip ${TRAITS[t].good ? '' : 'red'}"${tip(TRAITS[t].desc)}>${TRAITS[t].name}</span>` : '').join('') : '<span class="dim">No traits yet.</span>'}</div></div></div>
    <p class="perklead">Choose what the arena has taught him: one perk of these three, and the choice is permanent.${g.perkPending > 1 ? ` <b>He has ${g.perkPending} to choose</b>: another three follow this.` : ''}</p>
    <div class="perkcards">${cards}</div>
    <div class="row"><button data-act="close">Decide later</button>
      ${(why => `<button data-act="perkreroll" data-v="${g.id}" ${why ? 'disabled' : ''}${tip(`Pay to be offered three different perks in place of these. You can do this once for each choice.${why ? '\n' + why : ''}`)}>Another three &mdash; ${perkRerollCost(g)}</button>`)(perkRerollBlock(g))}
      <span class="dim" style="font-size:12px;margin-left:auto">Keys 1&ndash;${offer.length}, twice to confirm</span></div></div>`;
}

// The book of the trade: a page to each part of it, opened at the page for wherever you are standing.
const HELP_TABS = [['basics', 'The week'], ['fighters', 'Fighters'], ['fights', 'The sand'], ['hands', 'Your hands'], ['town', 'The town'], ['province', 'The province'], ['legend', 'Marks'], ['keys', 'Keys'], ['fkeys', 'Fight keys']];
function helpModal() {
  if (!HELP_TABS.some(t => t[0] === ui.helpTab)) ui.helpTab = 'basics';
  const sec = (h, body) => `<div class="hsec"><h3>${h}</h3><p>${body}</p></div>`;
  const keys = (title, rows) => `<div class="hsec"><h3>${title}</h3><table class="keys">${rows.map(([k, t]) => `<tr><td><b>${k}</b></td><td>${t}</td></tr>`).join('')}</table></div>`;
  const pages = {
    basics: () => sec('Time', 'Nothing happens until you <b>end the week</b>. Each week every man trains one skill, spars or rests, and you pay for food and wages. Every fifth week is <b>market week</b>: the market, the smith, the hiring hall and the contract board all get new stock. Every thirteenth week, once a season, there are <b>games</b> at the arena.')
      + sec('The arena\'s year', 'Each time your fame reaches a greater arena, the arena is <b>shut for thirty weeks</b> from the next week while it is built: no bouts, no purses and no festivals, though the town carries on as usual. Use that time for training, contracts, and trips out of the east gate. Then the new arena opens, and the games go on as before. The side bar always shows how long it is until the next games.')
      + sec('The aim', `Win bouts for purses and <b>fame</b>. Fame opens bigger arenas, and at ${FINAL_FAME} the Emperor sends for you. If you lose every man, or stay in debt beyond the weeks of grace, the house falls.`)
      + sec('Money', 'Purses, wagers, contracts and the Guild\'s stipend bring money in. Food, wages, men and gear take it out. The ledger under <b>Household</b> shows each week\'s balance.')
      + sec('Debt and heirs', 'When your money falls below zero the creditors allow a few weeks of grace, and then take the ludus. That is not the end: an heir starts again with whatever the family managed to keep, and legacy points buy a better start. The same happens if you lose every man and cannot afford another.')
      + sec('Where to look', 'Hover over anything to see what it means, or move to it with Tab. <b>Settings</b>, in the menu, can stop the pictures moving, turn off the single-key shortcuts, and make Tab stop at every explanation. The steward can take you through the first week again: use the button at the bottom of this page. The <b>Encyclopedia</b>, in the menu, has a page for every style, ability, trait, piece of gear, building and beast.')
      + sec('Saving', 'The game saves itself after everything you do, and keeps a backup from the morning of the last market week. <b>Saves</b>, at the bottom of the side bar, holds five campaigns.'),
    fighters: () => sec('Three skills', '<b>Strength</b> hits harder and gives more health. <b>Agility</b> attacks faster and dodges. <b>Skill</b> lands more blows, scores more critical hits and blocks. <b>Power</b> is the three added together.')
      + sec('Style', 'A man\'s highest skill is his style. <b>Strength beats Agility, Agility beats Skill, Skill beats Strength</b>: the style with the edge hits 10% harder. If his two highest skills are equal he has no style: no edge and no weakness.')
      + sec('Training', 'Train a skill and its bar fills. When the bar is full, the skill goes up by one. <b>Potential</b> (the stars) is how fast he learns it. Training tires him. A tired man trains worse and fights worse, and an exhausted one must rest.')
      + sec('Abilities', 'Each skill teaches an ability at 5, 10, 16, 22 and 28, different for each type of fighter. He takes five into a fight. Once he knows more than five, choose which on his Abilities page.')
      + sec('Rank and perks', 'Fights give experience, experience raises his rank, and each new rank lets you choose a perk. The traits he arrived with, good and bad, are permanent.')
      + sec('Morale, wounds, bonds', 'Low morale makes a man worse at everything. Wounds keep him out for weeks: an infirmary and a medicus shorten that. Men make friends and rivals. A man grieves when a friend dies, and may swear revenge.')
      + sec('Freedom', 'After eight victories you may free a man by granting him the wooden sword. He leaves, the school gains fame, and every man left in the yard gains morale. If you promise a man his freedom, keep the promise.'),
    fights: () => sec('Before the bout', 'Pick your men, place a bet if you like, and start the fight. <b>Might</b> is how dangerous a man is this week, counting gear, wounds and fatigue. The odds are worked out from it.')
      + sec('How it ends', 'A man is beaten when he goes down or yields. The crowd then judges him: a good show, or yielding, makes mercy far more likely. In a bout <b>to the death</b> nobody can yield or be spared.')
      + sec('Two shouts', '<b>All on him</b> (F) sets every man of yours on the man you face until he is down; the same again lets them choose for themselves. <b>Throw in the cloth</b> makes your worst-hurt man yield at once. Once per bout, and you press it twice to confirm.')
      + sec('The crowd', 'Critical hits, abilities and a close fight excite the crowd. An excited crowd means more fame and more men spared. A dull fight gets cabbage stalks thrown at it.')
      + sec('Watching', '<b>You: fighting</b>, under the sand (and in Settings), takes your hands out of it: every man of yours fights for himself, and the fight can be skipped to its result. Fighting or watching, <b>P</b> pauses; paused, hover over any fighter to see who he is and what condition he is in. <b>L</b> lists everything that has happened. Cut-ins and the moving camera can be turned off.')
      + sec('Practice', 'On a man\'s <b>Orders</b> page you can take him out with blunted swords against another of your own, and fight as him. Nobody is hurt and nothing is won or lost: it is for learning his keys and his abilities.')
      + sec('Festivals', 'Some games weeks are festivals: a beast hunt; a melee of four or five a side; funeral games, to the death for richer purses; a triumph, with armed captives and a cheap market; Saturnalia, with no deaths and generous bookmakers; the Games of Mars, a duel for each fighting style; or the eight-man Laurel Tournament, where you may bet on any man before the first round, tend your own man between rounds, or enter nobody and watch. The arena screen shows the next three. <b>Sponsor</b> a festival in its last five weeks and its bouts earn more fame. Win enough of its bouts and the house keeps its <b>crown</b>, which adds fame to every later bout.'),
    hands: () => sec('Your own man', 'On the sand you fight as <b>one of your men</b>, with your own hands. He is the man you fought as last, if he is in this fight, and otherwise the first of yours; for the first ten seconds, until he has struck or been hurt, a click on another of your men (or on his name under the sand) makes you that man instead. You move him, strike, answer the blows that come at him and step aside; every other man, friend and foe, fights for himself. His skills and his kit still decide how hard, how fast and how surely he hits: your hands choose the moment and the place. If he goes down, you take up another of yours and fight on as him.')
      + sec('The dome and the step', 'A man who begins a blow at yours has a <b>ring</b> over his head, which fills as the blow comes. As it is about to fall the fight stops, and the way he swept it is drawn: it comes in from above for an overhead blow, from his side for a thrust, from below for a rising cut, from behind for a low cut, and from anywhere between for a blow made between two of them. Your man has about four fifths of a second to answer, more the more Skill he has over the striker and less the less. The right button held and the mouse flicked against the swipe raises a <b>dome</b> on that side of him, any way round: narrow if he answers late, most of half way round if at once, and wider behind a good shield. A blow that comes in through it is turned for certain and the striker thrown off it, twice as long coming back from a narrow dome and three or four times from a wide one. A man turns his blow off the square, a green man a little and a skilled man as far as halfway to the next, so that it may come in from anywhere: a narrow dome must be raised nearly square against it, and a wide one may be a good way off. A blow that comes in past the dome, or is not answered, is left to the dice as any man\'s is. A <b>step aside</b> in that moment takes him clear instead, and throws nobody off; one taken sooner than the last fifth of a second of the blow\'s making is followed. Your own blows are held the same way for a third of a second, and the other man raises his dome by his Skill: quicker men raise wider ones and read the way oftener, a man off his balance raises none, and a swipe hooked at the last gets round a green man\'s. Then it is some seconds before he has another step: about three and a half for a slow man, fewer by a tenth of a second for each point of Agility. He gives ground slower than he comes on, and a blow begun within reach of him follows him, so a fight cannot be walked out of.')
      + sec('The charge', 'Each fighter\'s gold bar fills over time, and with every blow he lands or takes. Full, it buys one ability. Your own man holds his until you press its number, and uses it on <b>the man he faces</b>: the nearest, unless you have set him on another with Tab or a click. Everyone else chooses for himself.')
      + sec('Answers', 'An ability aimed at your man is seen coming: everything all but stops for a moment, and he may answer as he fights. <b>Guard</b> braces: half the hurt, and he keeps his feet. <b>Step aside</b> slips it, by his Agility against the other\'s Skill. Each costs 40 charge. Holding a full charge, <b>strike</b> gets his blow in first and breaks it off. Press nothing and he takes it.'),
    town: () => sec('Inside the walls, and outside', 'The Household, the Ludus, the Market, the Blacksmith and Contracts are in the town. The <b>Arena</b>, the temple (<b>Patrons</b>), the record house (<b>Chronicle</b>) and the tavern (<b>Rivals</b>) stand outside its <b>east gate</b>, on the map of the province: go out at the gate and click one, and you walk to its door and go in. Going to them costs no time.')
      + sec('The slave market', 'Buy men here, or sell your own for half their value. A scout shows a recruit\'s potential before you pay. New men arrive every market week.')
      + sec('The blacksmith', 'Each man wears a weapon and five pieces of armour, graded F (rusted) to S (imperial). A weapon adds damage. Armour takes damage off every blow, but its weight costs a little dodge. Improve the forge for better stock.')
      + sec('Training', 'Each man rests, trains one skill, or spars (all three at once). Sparring is worth more with a stronger partner. A Veteranus or better can <b>Teach</b>: men training a skill he is clearly better at learn it faster. <b>Auto</b> lets the doctore choose: rest when a man needs it, otherwise the skill he learns fastest. With high morale a man sometimes has a great week and learns far more.')
      + sec('The school', 'At the <b>Ludus</b>, press <b>The school</b> to see its buildings. Barracks hold more men. The training ground speeds up training. The infirmary heals men and the baths rest them. The stables let the column march further each week in the province, and house the eagle that scouts ahead. The <b>doctore</b> is hired there, and the regimen is set there.')
      + sec('Household', 'Staff are paid by the week. Better rations cost more and raise morale, and the granary makes them cheaper. Some things are found elsewhere: the shrine is with the <b>Patrons</b>, the stables and the doctore are at the <b>Ludus</b>, and the armourer is hired at the <b>Blacksmith</b>.')
      + sec('Patrons', 'The <b>Magistrate</b> makes purses bigger, and at 60 favour adds a bout to every games. The <b>Grain Guild</b> pays a weekly stipend. The <b>Temple</b> makes the crowd more merciful. Gifts, and the right choices in events, win favour.')
      + sec('Rival houses', 'A feud grows when you kill a house\'s men or they kill yours. When it is bad enough the house challenges you to a grudge match. Fight it and the feud cools; refuse and it costs you.')
      + sec('Contracts', 'Paid work away from the ludus, for money and favour: guard duty, caravans, hunts. A man you send is away until the work is over, and some come home changed.')
      + sec('Things that happen', 'Now and then an event asks you to make a choice. Every choice has a cost. After you choose, the window shows exactly what changed.'),
    province: () => sec('Getting out', 'The east gate is always open as far as the arena, the temple, the record house and the tavern, which stand under the walls. The country beyond them is yours once you have fought your first games. Every fit man marches with you.')
      + sec('Time on the road', 'Weeks pass as you march. Every step into a place takes a week, and so does making camp. Before you set out, the map shows how many weeks away any spot is. The column makes camp when the week\'s march is spent.')
      + sec('Places', 'Lairs, camps, shrines, ruins and villages. The skulls beside a place show how hard it is. The farther from town, the harder and the richer. Each place can only be done once. A lair, a camp or a ruin is several rooms deep: you go on through its openings to its heart, or turn back. An old hunter at the tavern sells word of what is inside one that is on your map.')
      + sec('Fights in the wild', 'There is no crowd and no mercy. Whether a man who goes down lives or dies depends on luck and your medicus. Beasts never spare anyone.')
      + sec('Home', 'While the arena is open, games are still held there every thirteenth week, and you miss them if you are not back at its door that week. <b>Go home</b> sends the column back to the gate by the shortest road; the arena is a step from it.')
      + sec('The eagle', 'There is an old story in the province about a lost legion\'s eagle. Men who have a journey to make will tell you where they need to go.'),
    legend: () => `<div class="hsec wide"><h3>Styles</h3><div class="tri">${ic('str')} <b>Strength</b> <i>beats</i> ${ic('agi')} <b>Agility</b> <i>beats</i> ${ic('skl')} <b>Skill</b> <i>beats</i> ${ic('str')} <b>Strength</b></div></div>
      <div class="hsec wide"><h3>Grades of steel</h3><div class="grades">${RARITY.map((r, i) => `<span><span class="rar r${i}">${r}</span> ${MATERIAL[i]}</span>`).join('')}</div></div>
      <div class="hsec"><h3>Bars</h3><div class="legbars"><span>${bar('hp', 7, 10)} health</span><span>${bar('fat', 6, 10)} fatigue: lower is better</span><span>${bar('mor', 7, 10)} morale</span><span>${bar('prog', 5, 10)} progress, and in a fight the charge</span></div></div>
      <div class="hsec"><h3>In a fight</h3><div class="marks">${[['bleed', 'Bleeding: loses health as he fights'], ['ham', 'Hamstrung: slowed, dodges half as well'], ['arm', 'Arm wounded: hits softer'], ['net', 'Netted: cannot dodge or block'], ['stun', 'Stunned: cannot act'], ['weak', 'Weakened: hits softer for a time'], ['open', 'Exposed: every blow on him lands harder'], ['buff', 'Roused: guarding, hasty or in a fury']].map(([k, t]) => `<span><canvas width="14" height="14" data-hmark="${k}"></canvas>${t}</span>`).join('')}</div></div>
      <div class="hsec"><h3>On a fighter\'s card</h3><p><span class="chip red">Injured 2d</span> out until healed &nbsp; <span class="chip red">Exhausted</span> must rest &nbsp; <span class="chip gold">Perk to choose</span> a rank gained &nbsp; <span class="chip gold">Away</span> on a contract</p></div>
      <div class="hsec"><h3>On the province map</h3><p>Skulls beside a place: how dangerous it is, one to five. A gold name: a place you have marked, or one that somebody has asked you to go to.</p></div>`,
    keys: () => keys('Everywhere', [['Tab', 'moves to the next button; Enter or Space presses it'], ['H', 'this help'], [typeof escFree === 'function' && !escFree() ? 'Esc' : 'Esc', typeof escFree === 'function' && !escFree() ? 'leave full screen (the browser keeps this key)' : 'close a window'], ['Enter', 'close a notice'], ['1 to 3', 'choose an answer in an event']])
      + keys('At the ludus and in town', [['W A S D', 'walk around the town; in a place, walk out of it'], ['Click the picture', 'inside a building, walk to that spot in it'], ['E', 'end the week'], ['G', 'skip ahead to the next games (or to market week, while the arena is shut)'], ['Up, Down', 'move through the list on screen'], ['PageUp, PageDown', 'turn the pages of a long list'], ['Left, Right', 'turn the pages of a dossier'], ['1 to 5', 'set the selected fighter\'s work: rest, strength, agility, skill, spar'], ['B', 'buy at the market or the smith; pick the best men for a bout or a contract'], ['Enter', 'start the fight']])
      + keys('In the province', [['W A S D', 'march the column'], ['click', 'march to that place; on the arena, the temple, the record house or the tavern, go in'], ['E', 'make camp'], ['M', 'the whole map'], ['R', 'set out for home'], ['F', 'use the landmark the column stands at'], ['V', 'go up to a landmark that has a picture; Esc comes away again'], ['W A S D', 'at such a landmark, walk about it: the men follow; or click the ground'], ['1 2 3', 'answer whoever is met there']]),
    fkeys: () => keys('In a fight, as your man', [['W A S D', 'move him (the arrow keys too)'], ['Left click', 'a quick blow at the man he faces; held, he gathers a heavy blow, and keeps striking so'], ['Left button held, and the mouse drawn', 'towards his man a thrust (may bleed him), down an overhead blow (may daze), up a rising cut (under a shield; may cut his arm), away a low cut (may hamstring), any way between a blow between the two; the rose where you pressed shows which'], ['Right button held, and the mouse flicked', 'when a blow is held over him: a dome on that side, any way round; flick against his swipe'], ['E', 'shove the man in front of him back'], ['Space', 'step aside, the way he is going'], ['1 to 5', 'choose an ability, when his charge is full and the fight has stopped for it'], ['Q', 'hold the charge instead, and be asked again in a few seconds'], ['Tab, or click a foe', 'face the next foe (Shift: the one before), or that one'], ['F', 'all on him: the whole side set on the man he faces'], ['Right click, Space, left click', 'when an ability comes at him: brace, slip it, strike first']])
      + keys('In any fight', [['P', 'pause (Space too, while you are only watching)'], ['.', 'step a tenth of a second'], ['[ and ]', 'slower and faster'], ['L', 'the log of the fight'], ['C, twice', 'throw in the cloth'], ['1 to 9', 'when your man is down, the man to fight on as'], ['Enter', 'begin the fight, once the plans are made'], ['H or F1', 'this help'], ['Esc', 'the menu'], ['click the sand', 'skip an entrance, an announcement, a death scene or the ending']])
  };
  return `<div class="help"><h2>How to run a ludus</h2>
    <div class="subtabs helptabs">${HELP_TABS.map(([k, n]) => `<button class="${ui.helpTab === k ? 'on' : ''}" data-act="helptab" data-v="${k}">${n}</button>`).join('')}</div>
    <div class="hpage ${ui.helpTab}">${pages[ui.helpTab]()}</div>
    <div class="row"><button class="primary" data-act="close">Close</button><button data-act="helptut"${fight && !fight.finished ? ' disabled' : ''}${tip('steward')}>Restart the tutorial</button><span class="dim" style="font-size:12px;margin-left:auto">Left and Right turn the pages</span></div></div>`;
}
function paintHelpMarks() {
  document.querySelectorAll('[data-hmark]').forEach(cv => { const c = cv.getContext('2d'); c.clearRect(0, 0, 14, 14); try { drawMark(c, cv.dataset.hmark, 2, 2, 2); } catch (e) { /* the fight's code is not loaded */ } });
}

// ---------- modal queue ----------

const modalQueue = [];
function showModal(html) { modalQueue.push(html); if (modalQueue.length === 1) paintModal(); }
function paintModal() {
  const m = $('#modal');
  if (!modalQueue.length) { m.hidden = true; return; }
  $('#modalBox').innerHTML = modalQueue[0];
  $('#modalBox').classList.toggle('wide', modalQueue[0].startsWith('<div class="res">'));
  $('#modalBox').classList.toggle('evbox', modalQueue[0].startsWith('<div class="ev">'));
  $('#modalBox').classList.toggle('helpbox', modalQueue[0].startsWith('<div class="help">') || modalQueue[0].startsWith('<div class="told">'));
  $('#modalBox').classList.toggle('perkwide', modalQueue[0].startsWith('<div class="perkbox">'));
  $('#modalBox').classList.toggle('savebox', modalQueue[0].startsWith('<div class="saves">'));
  $('#modalBox').classList.toggle('menubox', modalQueue[0].startsWith('<div class="menu">'));
  $('#modalBox').classList.toggle('codexbox', modalQueue[0].startsWith('<div class="codex">'));
  $('#modalBox').classList.toggle('questbox', modalQueue[0].startsWith('<div class="quests">'));
  paintHelpMarks();
  m.hidden = false;
  resultFit();
  // (its pictures are painted once the window is on the page and a result has been fitted into it: a face is fitted to the place it has there)
  if (typeof paintEventArt === 'function') paintEventArt();
  if (typeof paintResultFaces === 'function') paintResultFaces();
}
// A fight's result that is taller than the window (a whole column's worth of men, and much that followed) puts those
// they fought and what followed side by side.
function resultFit() {
  const box = $('#modalBox'), r = box.querySelector(':scope > .res');
  if (!r) return;
  r.classList.remove('side');
  if (box.scrollHeight > box.clientHeight && r.querySelector(':scope > .resfoes') && r.querySelector(':scope > .resthen')) r.classList.add('side');
}
function closeModal() { modalQueue.shift(); paintModal(); if (!modalQueue.length && titleScreen) { titleScreen.el.inert = false; titleWrite(true); } }      // (a window shut over the main menu: the menu can be reached again, says what is so now, and has the keyboard)
const okBtn = (label) => `<div class="row"><button class="primary" data-act="close">${label || 'Continue'}</button></div>`;

// ---------- rendering ----------

function render() {
  hideTip();
  if (G && !G.field) tabHome();
  { const y = $('#yard'); if (y) { if (!y.dataset.home) y.dataset.home = y.dataset.tip; y.dataset.tip = ui.tab !== 'ludus' && PLACE_TIPS[ui.tab] ? PLACE_TIPS[ui.tab] : y.dataset.home; } }      // the picture's tooltip follows the picture
  if (G) SFX.mood({ tense: G.denarii < 0, festive: isGamesDay() });       // the yard's tune darkens in debt, and gains a drum on games weeks
  if (G && typeof arenaHold === 'function') arenaHold();      // fame has reached a greater arena: it is shut from next week (sim.js)
  renderTop(); renderTabs(); renderView(); renderMan(); paintPortraits();
  try { sidePaint(); } catch (e) { console.error(e); }      // the pictures of the bar, now and from now on (and whatever befalls one of them, the screen is written)
  if (!SIDE.raf) SIDE.raf = requestAnimationFrame(sideFrame);
  // a browser may briefly pair a cached page with newer scripts; never let a missing yard stop the game
  if (typeof startYard === 'function') startYard();
  if (typeof startVillage === 'function') startVillage();
  if (typeof renderWilds === 'function') renderWilds();          // the map of the province, when the school is outside the walls
  renderTutor();
  if (ui.dev) renderDev();
  if (typeof cineFirst === 'function') cineFirst();      // the first time he stands at the arena, he is shown it (intro.js)
}

// The bar down the right-hand side: the day's figures and the two buttons that move time on,
// then (from renderTabs) the screens, and at the foot the saves and the small switches.
// The purse and the fame in the bar at the side are seen to move: when either changes, the figure runs from what it was to
// what it is over most of a second, and what was gained or lost rises beside it and fades. (Not when the pictures are held
// still; and not when another campaign has been opened, or an heir has taken over, when the figures are simply different.)
const TICK = { den: null, fame: null, key: '', week: 0, raf: 0 };
const tickAt = (t, now) => { const p = clamp((now - t.t0) / 700, 0, 1), e = 1 - Math.pow(1 - p, 3); return Math.round(t.from + (t.to - t.from) * e); };
function tickNum(k, v) {
  const now = performance.now(), key = slot + ':' + (G.dynasty ? G.dynasty.gen : 0), other = TICK.key !== key || G.day < TICK.day, t = TICK[k];
  if (other || !t) { TICK[k] = { from: v, to: v, t0: 0 }; return v; }
  if (t.to !== v) { const d = v - t.to; TICK[k] = { from: tickAt(t, now), to: v, t0: now }; tickFloat(k, d); if (!TICK.raf) TICK.raf = requestAnimationFrame(tickRun); setTimeout(tickRun, 760); }      // (and once more when it should be done, in case no frame came)
  return tickAt(TICK[k], now);
}
function tickRun() {
  const now = performance.now(); let going = false;
  for (const [k, id] of [['den', 'tkDen'], ['fame', 'tkFame']]) { const t = TICK[k], el = document.getElementById(id); if (!t) continue; const v = tickAt(t, now); if (el && el.textContent !== String(v)) el.textContent = v; if (now - t.t0 < 700) going = true; }
  TICK.raf = going ? requestAnimationFrame(tickRun) : 0;
}
// What was gained or lost, rising beside the figure. Kept outside the bar, which is written afresh after every action.
function tickFloat(k, d) {
  const at = document.getElementById(k === 'den' ? 'tkDen' : 'tkFame'); if (!at || !d) return;
  const r = at.getBoundingClientRect(); if (!r.width) return;
  const el = document.createElement('i'); el.className = 'tkf ' + (d > 0 ? 'up' : 'down') + (k === 'fame' ? ' fame' : ''); el.setAttribute('aria-hidden', 'true');
  el.textContent = (d > 0 ? '+' : '\u2212') + Math.abs(d); el.style.left = Math.round(r.right + 4) + 'px'; el.style.top = Math.round(r.top + (document.querySelectorAll('.tkf').length % 3) * 9) + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1500);
}
// Over each of the four figures of the bar there is a small picture of what it counts (sidePic, in art.js), where the
// bar has the height for one: the styles put it away where it has not. What each is to show is read off the campaign
// here: the season and the sky; the purse and the fame, as the figures under them stand while they run; the arena the
// house fights in, how long it is to the games and whether it is shut for the building. With the Emperor's summons
// (the fame of the final) the laurels are gold round his eagle, and until the final is won the arena is his.
const sidePicAt = k => `<div class="statpic"><canvas data-side="${k}" aria-hidden="true"></canvas></div>`;
function sideState(T) {
  const now = performance.now(), t = tier(), from = TIERS[t].fame, next = TIERS[t + 1] ? TIERS[t + 1].fame : FINAL_FAME, sent = G.fame >= FINAL_FAME;
  const wx = yardWeather(T), air = { sky: skyDull(yardSky(T), wx), wx }, fame = TICK.fame ? tickAt(TICK.fame, now) : G.fame;
  return { day: { season: seasonNo(G.day), air }, purse: { purse: TICK.den ? tickAt(TICK.den, now) : G.denarii, air },
    fame: { tier: sent ? 4 : t, part: sent ? 1 : (fame - from) / (next - from) }, games: { tier: sent && !G.won ? 4 : t, dg: daysToGames(), shut: arenaShut(), air } };
}
// They are painted when the bar is written, and then some ten times a second for as long as they are on the page and
// can be seen: not in a bar too low to have them, nor under a fight, the map of the province, the main menu or a
// story told in pictures. Each is two pixels of the page to the dot, as many dots as cover the room it has, set from
// the foot of the picture up, on a canvas with a whole number of its own pixels to the dot for this screen (dotPx in
// art.js). On a machine that has been asked for less movement they hold still, and only their light goes on with the
// hour, once a second.
const SIDE = { raf: 0, last: 0, still: null };
function sidePaint() {
  if (SIDE.still === null) SIDE.still = typeof matchMedia === 'function' && !!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = sceneClock(); let s = null;
  for (const cv of document.querySelectorAll('#topbar canvas[data-side]')) {
    const w = cv.parentNode.clientWidth, h = cv.parentNode.clientHeight; if (w < 40 || h < 40) continue;      // (put away, or no room for it)
    const W = Math.ceil(w / 2), H = Math.ceil(h / 2), [S, soft] = dotPx(2 * (ui.z || 1) * (window.devicePixelRatio || 1)), look = soft ? 'auto' : 'pixelated';
    if (cv.width !== W * S || cv.height !== H * S || !cv.style.width) { cv.width = W * S; cv.height = H * S; cv.style.width = W * 2 + 'px'; cv.style.height = H * 2 + 'px'; }
    if (cv.style.imageRendering !== look) cv.style.imageRendering = look;
    const ctx = cv.getContext('2d'); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false;
    s = s || sideState(T); sidePic(ctx, cv.dataset.side, W, H, SIDE.still ? 0.5 : T, s[cv.dataset.side]);
  }
}
function sideFrame(ts) {
  SIDE.raf = 0;
  if (!G || !document.querySelector('#topbar canvas[data-side]')) return;
  const arena = document.getElementById('arena'), wilds = document.getElementById('wilds');
  const under = (arena && !arena.hidden) || (wilds && !wilds.hidden) || (typeof titleOn === 'function' && titleOn()) || (typeof cineOn === 'function' && cineOn());
  if (!under && ts - SIDE.last > (SIDE.still ? 1000 : 95)) { SIDE.last = ts; try { sidePaint(); } catch (e) { console.error(e); return; } }
  SIDE.raf = requestAnimationFrame(sideFrame);
}
function renderTop() {
  const t = tier();
  const next = TIERS[t + 1] ? TIERS[t + 1].fame : FINAL_FAME;
  const shown = { den: tickNum('den', G.denarii), fame: tickNum('fame', G.fame) }; TICK.key = slot + ':' + (G.dynasty ? G.dynasty.gen : 0); TICK.day = G.day;      // the figures as they stand this instant, on their way to what they are
  const dg = daysToGames(), net = stipend() - upkeep(), shut = arenaShut(), far = dg > (daysToMarket() || MARKET_EVERY);      // far: the next games are past the next market week, so the days are run to that
  $('#topbar').innerHTML = `
    <h1 class="title">LUDUS MAGNUS${G.dynasty.gen > 1 ? ` <small${tip('dynasty')}>${ordinal(G.dynasty.gen)} generation</small>` : ''}</h1>
    <div class="stat"${tip('day')}>${sidePicAt('day')}<b>${ic('day')}${G.day}</b><span>Week<span class="season"> &middot; ${SEASONS[seasonNo(G.day)]}</span></span></div>
    <div class="stat"${tip('denarii')}>${sidePicAt('purse')}<b class="${G.denarii < 0 ? 'bad' : 'gold'}">${ic('coin')}<span id="tkDen">${shown.den}</span><span class="sr"> denarii</span></b><span>${net >= 0 ? '+' : ''}${net} a week</span></div>
    <div class="stat"${tip('fame')}>${sidePicAt('fame')}<b>${ic('fame')}<span id="tkFame">${shown.fame}</span><small>/${next}</small><span class="sr"> fame</span></b><span>${TIERS[t].name}</span></div>
    <div class="stat games${shut ? ' shut' : ''}${dg === 0 || dg > 9 ? ' long' : ''}"${tip('games')}>${sidePicAt('games')}<b>${ic('games')}${dg === 0 ? 'THIS WEEK' : dg + (dg === 1 ? ' week' : ' weeks')}</b><span>${shut ? 'Arena shut &middot; next games' : 'Next games'}</span></div>
    <button class="primary" data-act="endday"${tip('endday')}>End week<span class="key">E</span></button>
    <button data-act="skipdays"${tip('skip')} ${Math.min(dg, far ? daysToMarket() || MARKET_EVERY : dg) > 1 ? '' : 'disabled'}>${far ? 'To market week' : 'To the games'}<span class="key">G</span></button>`;

  $('#sidefoot').innerHTML = `<button class="wide" data-act="menu"${tip('Settings, saves, the encyclopedia, statistics of your house, and quitting.')}>Menu${typeof escFree === 'function' && !escFree() ? '' : ' <span class="key">Esc</span>'}</button>${canFull() ? `<button class="wide" data-act="fullscreen"${tip('Turns full screen on or off. Esc also leaves full screen.')}>${isFull() ? 'Leave full screen' : 'Full screen'}</button>` : ''}<button class="wide half" data-act="help"${tip('Help: how the game works, and the keys. Key: H')}>Help</button><button class="wide half" data-act="saves"${tip('saves')}>Saves</button>${volSlider('sound')}${volSlider('music')}`;
}
// A slider for how loud: the sound of the whole game, or the music within it. (See the 'input' listener, and SFX in sfx.js.)
const volWord = v => v > 0 ? String(v) : 'off';
function volSlider(kind) {
  const v = kind === 'music' ? SFX.musicVolume : SFX.volume, name = kind === 'music' ? 'Music' : 'Sound';
  return `<label class="vol${v ? '' : ' off'}"${tip(kind)}><span>${name}</span><input type="range" min="0" max="100" step="5" value="${v}" data-vol="${kind}" aria-label="${name}: how loud" aria-valuetext="${v ? v + ' in 100' : 'off'}"><b class="num">${volWord(v)}</b></label>`;
}
function setVol(kind, v, from) {
  if (kind === 'music') SFX.setMusicVolume(v); else SFX.setVolume(v);
  const now = kind === 'music' ? SFX.musicVolume : SFX.volume;
  for (const el of document.querySelectorAll(`input[data-vol="${kind}"]`)) {      // every slider for it on the screen says the same: the side bar's, and the one under Settings
    if (el !== from) el.value = now;
    el.setAttribute('aria-valuetext', now ? now + ' in 100' : 'off');
    const lab = el.closest('.vol'); if (lab) { lab.classList.toggle('off', !now); const b = lab.querySelector('b.num'); if (b) b.textContent = volWord(now); }
  }
  if (kind !== 'music' && $('#muteBtn')) paintSpeed();
}

// The screens are reached on foot (see village.js), and one picture at a time stands over the screen, as wide as the
// window, the way the picture of a place of the province does: the map of the town while he is in the street, and the
// picture of the place once he has gone in at its door (the 'street' class: see style.css). Leave, in the bottom right
// corner of the picture (#yardOut: see sceneOutSet), is the way out of it, since there is no map of the town beside it to click: into the street from a
// place in the town, and from one outside the walls down out of the foot of the picture (GUEST_OFF, in places.js)
// onto the map of the province before it. (W A S D walks out too.)
// sceneFit is asked at every frame of the map (villageFrame), since he comes out into the street without the page
// being written again.
function sceneFit() {
  const app = $('#app'); if (!app || !G || typeof vil === 'undefined') return;
  if (app.classList.contains('street') !== (!G.field && !vil.inside && !vil.out)) renderTabs();
}
function renderTabs() {
  const app = $('#app');
  const street = !!(G && !G.field && typeof vil !== 'undefined' && !vil.inside && !vil.out), out = !street && typeof vil !== 'undefined' && !!vil.out;
  app.classList.toggle('street', street);
  const h = street || (G && G.field) ? '' : `<button class="leave" data-act="goto" data-v="${out ? 'gate' : 'street'}"${tip(out ? `Walks out of ${outPlace(vil.out).what} by the foot of the picture, onto the map of the province: the other places outside the walls and the town gate are a click away from there. W A S D does the same.` : 'Walks out into the street, where the map of the town is: every other place is a click away from there. W A S D does the same.')}>Leave</button>`;
  sceneOutSet('yardOut', h);
}
// The way out of a scene is a button in the bottom right corner of its picture, and it is the same in every one of
// them: over the yard's canvas for a place of the town, the school and what is outside the walls (#yardOut, which
// renderTabs fills), and over the land's for a landmark or the inside of a lair, a camp or a ruin (#landOut, which
// landPaintPanel fills). The pictures are laid out differently in a wide window and in a narrow one, so the button
// is put there by measuring the picture (sceneOutPlace): whenever it is filled, and whenever a picture changes its size.
function sceneOutSet(id, h) {
  const b = document.getElementById(id); if (!b) return;
  if (b.dataset.h !== h) { b.innerHTML = h; b.dataset.h = h; }
  b.hidden = !h; sceneOutPlace();
}
function sceneOutPlace() {
  for (const [id, of] of [['yardOut', 'yard'], ['landOut', 'landCanvas']]) {
    const b = document.getElementById(id), cv = document.getElementById(of); if (!b || !cv || b.hidden) continue;
    if (typeof ResizeObserver === 'function' && !cv._outSeen) { cv._outSeen = true; new ResizeObserver(sceneOutPlace).observe(cv); }
    const r = cv.getBoundingClientRect(), p = b.offsetParent;
    if (!p || r.width < 40) { b.style.visibility = 'hidden'; continue; }      // (no picture on the screen: no button over it)
    const free = p === document.body && getComputedStyle(p).position === 'static', q = p.getBoundingClientRect();
    // (What is measured is in the pixels of the window, and where the button is put is in those of the interface, which
    // is enlarged as a whole in a window bigger than it was drawn for: fitScreen. So the one is divided by the other.)
    const z = free ? 1 : ui.z || 1, ox = free ? -window.scrollX : q.left, oy = free ? -window.scrollY : q.top, ix = free ? 0 : p.clientLeft - p.scrollLeft, iy = free ? 0 : p.clientTop - p.scrollTop, gap = r.width / z < 500 ? 3 : 7;
    b.style.left = Math.round((r.right - ox) / z - ix - b.offsetWidth - gap) + 'px'; b.style.top = Math.round((r.bottom - oy) / z - iy - b.offsetHeight - gap) + 'px'; b.style.visibility = '';
  }
}
// Called by the village when the lanista steps onto a doorstep.
function villageEnter(key) { if (ui.tab === key) return; ui.tab = key; SFX.ui('door'); render(); }
// The screens of the arena, the temple, the record house and the tavern are to be had only in them. Wherever else he
// is (in the street, at the gate, home from the province), the screen shown is the school's. And if the screen has
// been changed under him while he was in one of them (another campaign opened, the steward's tour begun), he is
// wherever that screen is.
function tabHome() {
  if (typeof isOut !== 'function') return;
  if (vil.out && ui.tab !== vil.out) villagePlace(ui.tab);
  else if (isOut(ui.tab) && vil.out !== ui.tab) ui.tab = 'ludus';
}
// What waits inside a building, shown as a number by its name on the map.
// A number is something that wants you: bouts to fight, a contract that asks for you by name, a perk to choose, a man
// asking for the doctore's post. A '!' is only news: stock, offers or faces that have changed since you were last in.
function villageMarks() {
  const seen = G.seenAt || (G.seenAt = {}), last = G.day - G.day % MARKET_EVERY, here = typeof vil !== 'undefined' ? vil.inside : ui.tab;
  if (here) seen[here] = G.day;                                         // where you are, you have seen
  const fresh = k => last > 0 && (seen[k] || 0) < last, asking = k => !G.staff[k] && G.hires.some(h => h.role === k);
  const m = { arena: G.bouts ? G.bouts.filter(b => !b.done).length : 0, contracts: G.contracts.filter(c => c.asked).length };
  m.ludus = G.roster.filter(g => g.perkPending > 0).length + (asking('doctore') ? 1 : 0);
  if (!m.contracts && fresh('contracts') && G.contracts.length) m.contracts = '!';
  if (fresh('market') && G.market.length) m.market = '!';
  if (asking('faber')) m.smith = 1; else if (fresh('smith') && G.smith.stock.length) m.smith = '!';
  if (fresh('facilities') && G.hires.some(h => !AWAY_POSTS.includes(h.role) && !G.staff[h.role])) m.facilities = '!';
  return m;
}

// The view is rebuilt after every action, so each scrolling pane is put back where the player left it.
function renderView() {
  const v = { ludus: viewLudus, arena: viewArena, contracts: viewContracts, market: viewMarket, smith: viewSmith, rivals: viewRivals, facilities: viewFacilities, patrons: viewPatrons, chronicle: viewChronicle }[ui.tab];
  const el = $('#view'), keep = {};
  if (ui.shown !== ui.tab) { ui.sellArm = ui.fireArm = null; ui.school = ui.tab === 'ludus' && !!ui.schoolNext; ui.schoolNext = false; }       // a sale half-agreed is forgotten when you walk away
  if (ui.shown === ui.tab) el.querySelectorAll('[data-pane]').forEach(p => { keep[p.dataset.pane] = p.scrollTop; });
  el.innerHTML = v();
  if (ui.tab === 'chronicle') logFit(el, v);
  pageFit(el);
  el.querySelectorAll('[data-pane]').forEach(p => { if (keep[p.dataset.pane]) p.scrollTop = keep[p.dataset.pane]; });
  ui.shown = ui.tab;
}

// The chronicle's pages are cut to the room its pane has in this window: reckoned from the pane's height, and cut again,
// smaller, while a page still runs over the bottom of it (the letters to a line are only a guess).
function logFit(el, v) {
  const pane = () => el.querySelector('[data-pane^="log-"]');
  let p = pane(); if (!p || !p.clientHeight) return;
  if (ui.logH !== p.clientHeight) { ui.logH = p.clientHeight; ui.logRoom = p.clientHeight - 6; el.innerHTML = v(); }      // (the window has changed)
  for (let n = 0; n < 3 && (p = pane()) && p.scrollHeight > p.clientHeight; n++) { ui.logRoom = Math.max(80, ui.logRoom - (p.scrollHeight - p.clientHeight) - 4); el.innerHTML = v(); }
}

// ---------- lists and what is chosen in them ----------

// One line of a list. Clicking it makes it the chosen one for that list (ui[key]).
const lrow = (key, id, inner, cls) => `<div class="lrow ${ui[key] === id ? 'sel' : ''} ${cls || ''}" data-act="rowsel" data-v="${key}" data-w="${id}">${inner}</div>`;
const prow = inner => `<div class="lrow" style="cursor:default">${inner}</div>`;
// The chosen item of a list: what the player picked if it is still there, otherwise the first.
function keepSel(key, items) {
  if (!items.some(x => x.id === ui[key])) ui[key] = items.length ? items[0].id : null;
  return items.find(x => x.id === ui[key]) || null;
}

// The tabs over a pane that holds more than one list (the market, the smith): each list has the whole pane, and its pages.
// tabs: [key, name, how many (0: not said), tooltip].
function paneTabs(k, tabs) {
  const on = tabs.some(t => t[0] === ui[k]) ? ui[k] : tabs[0][0];
  return `<div class="subtabs panetabs">${tabs.map(([v, n, c, t]) => `<button class="${v === on ? 'on' : ''}" data-act="panetab" data-v="${k}" data-w="${v}"${t ? tip(t) : ''}>${n}${c ? ` <small class="num">${c}</small>` : ''}</button>`).join('')}</div>`;
}

// ---------- lists cut into pages ----------
// A list that grows with the campaign is never scrolled. It says so (data-pg="its name"), and once the screen is written
// as many of its rows as its pane has room for are shown, the rest on further pages turned by the buttons under it or by
// PageUp and PageDown. A pane that holds two such lists cuts the later one first, down to a few rows (data-pg-min),
// before it cuts the earlier. The rows are the list's children, or what data-pg-items names in it; with data-pg-across the
// rows of columns that stand side by side are taken a row of each at a time, so that the columns turn their pages
// together; a heading (data-pg-heads) is shown while a row under it is; and data-pg-inline puts the buttons at the end of
// the list itself, for a list of chips that flow along a line, and data-pg-at in the line its pane names (its heading). The pages are reckoned from the heights the
// rows really have. When the chosen row changes, the page that holds it is shown, so that Up and Down turn a page
// (data-pg-follow, for a list whose chosen rows are marked otherwise).
const PG_MIN = 3;
const pgPane = l => l.closest('[data-pane]') || l;
const pgFits = p => p.scrollHeight <= p.clientHeight;
function pageFit(root) {
  if (!root) return;
  const lists = [...root.querySelectorAll('[data-pg]')];
  if (root.matches('[data-pg]')) lists.unshift(root);
  new Set(lists.map(pgPane)).forEach(pagePane);
}
function pgItems(l) {
  const items = l.dataset.pgItems ? [...l.querySelectorAll(l.dataset.pgItems)] : [...l.children].filter(x => !x.classList.contains('pgbar'));
  if (l.hasAttribute('data-pg-across')) {
    const at = x => [...x.parentElement.children].indexOf(x), cols = [...new Set(items.map(x => x.parentElement))];
    items.sort((a, b) => at(a) - at(b) || cols.indexOf(a.parentElement) - cols.indexOf(b.parentElement));
  }
  return items;
}
// Rows a to b of the list are shown, and the headings that have one of them under them.
function pgShow(l, items, a, b) {
  items.forEach((x, i) => x.classList.toggle('pgoff', i < a || i >= b));
  const hs = l.dataset.pgHeads;
  if (hs) for (const h of l.querySelectorAll(hs)) {
    let n = h.nextElementSibling, on = false;
    for (; n && !n.matches(hs) && !on; n = n.nextElementSibling) on = items.includes(n) && !n.classList.contains('pgoff');
    h.classList.toggle('pgoff', !on);
  }
}
// The most rows from the start-th that the pane has room for (at least least of them, whether they fit or not); they are left shown.
function pgMost(p, l, items, start, least) {
  let lo = Math.min(least, items.length - start), hi = items.length - start;
  pgShow(l, items, start, start + hi);
  if (pgFits(p)) return hi;
  while (lo < hi) { const m = Math.ceil((lo + hi) / 2); pgShow(l, items, start, start + m); if (pgFits(p)) lo = m; else hi = m - 1; }
  pgShow(l, items, start, start + lo);
  return lo;
}
function pgBar(l, pg, n) {
  if (l._pgbar) l._pgbar.remove();
  const k = l.dataset.pg, b = document.createElement('div');
  b.className = 'pager pgbar'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', 'Pages of ' + (l.dataset.pgName || 'the list'));
  b.innerHTML = `<button class="mini" data-act="pgturn" data-v="${k}" data-w="-1" ${pg > 0 ? '' : 'disabled'}${tip('The page before. Key: PageUp')} aria-label="The page before">&lsaquo;</button><span>${pg + 1} / ${n}</span><button class="mini" data-act="pgturn" data-v="${k}" data-w="1" ${pg < n - 1 ? '' : 'disabled'}${tip('The next page. Key: PageDown')} aria-label="The next page">&rsaquo;</button>`;
  const at = l.dataset.pgAt && pgPane(l).querySelector(l.dataset.pgAt);
  if (at) at.append(b); else if (pgPane(l) === l || l.hasAttribute('data-pg-inline')) l.append(b); else l.after(b);
  l._pgbar = b;
}
function pagePane(p) {
  if (!p.clientHeight) return;
  const pg = ui.pg || (ui.pg = {}), was = ui.pgSel || (ui.pgSel = {});
  const lists = [...p.querySelectorAll('[data-pg]')].concat(p.matches('[data-pg]') ? [p] : []).filter(l => pgPane(l) === p);
  for (const l of lists) { if (l._pgbar) { l._pgbar.remove(); l._pgbar = null; } l._items = pgItems(l); l._pages = null; pgShow(l, l._items, 0, l._items.length); }
  if (pgFits(p)) return;
  // the first page of each, the later lists cut first
  for (const l of lists.slice().reverse()) {
    const it = l._items, least = Math.min(it.length, +l.dataset.pgMin || PG_MIN);
    if (it.length <= least) continue;
    pgBar(l, 0, 2);
    const n = pgMost(p, l, it, 0, least);
    if (n >= it.length) { l._pgbar.remove(); l._pgbar = null; continue; }
    l._pages = [[0, n]];
    if (pgFits(p)) break;
  }
  // then the pages after it, with the others as they stand
  for (const l of lists) {
    if (!l._pages) continue;
    const it = l._items;
    const first = l._pages[0][1], tight = (pgShow(l, it, 0, first), !pgFits(p));      // (a pane with no room even for the fewest rows keeps that many to a page)
    for (let s = first; s < it.length;) { const n = pgMost(p, l, it, s, tight ? first : 1); l._pages.push([s, s + n]); s += n; }
    const on = it.findIndex(x => x.matches(l.dataset.pgFollow || '.sel, [aria-current="true"]')), id = on < 0 ? null : it[on].dataset.w || it[on].dataset.v || on, k = l.dataset.pg;
    if (on >= 0 && was[k] !== id) pg[k] = l._pages.findIndex(([a, b]) => on >= a && on < b);
    was[k] = id;
    pg[k] = clamp(pg[k] || 0, 0, l._pages.length - 1);
    pgShow(l, it, ...l._pages[pg[k]]);
    pgBar(l, pg[k], l._pages.length);
  }
}
// The list a page is turned in by a key: the one the keyboard is in, or else the one with the chosen row, or else the first.
function pgTurn(d, l) {
  const top = !$('#modal').hidden ? $('#modalBox') : manOpen() ? $('#man') : $('#view');
  const paged = top ? [...top.querySelectorAll('[data-pg]')].filter(x => x._pages) : [];
  l = l || paged.find(x => x.contains(document.activeElement) || (x._pgbar && x._pgbar.contains(document.activeElement))) || paged.find(x => x.querySelector('.sel, [aria-current="true"]')) || paged[0];
  if (!l || !l._pages) return false;
  const k = l.dataset.pg, to = clamp((ui.pg[k] || 0) + d, 0, l._pages.length - 1);
  if (to === ui.pg[k]) return true;
  const byKey = l._pgbar && l._pgbar.contains(document.activeElement) ? document.activeElement.dataset.w : null;
  ui.pg[k] = to;
  pagePane(pgPane(l));
  paintPortraits(pgPane(l));      // (the rows turned to were put away when the screen was painted, and a face or a piece is fitted to the place it has: dotFit in art.js)
  if (byKey && l._pgbar) { const b = l._pgbar.querySelector(`[data-w="${byKey}"]`); const to = b && !b.disabled ? b : l._pgbar.querySelector('button:not(:disabled)'); if (to) to.focus(); }
  return true;
}

// His style as a small mark: the icon of his highest skill, with what it beats and loses to in the tooltip.
const STYLE_LOSES = { str: 'skl', agi: 'str', skl: 'agi' };
function styleMark(g) {
  const st = styleOf(g);
  return st ? `<span class="stylemark"${tip(`${STAT_NAMES[st]} style: beats ${STAT_NAMES[STYLE_BEATS[st]]}, loses to ${STAT_NAMES[STYLE_LOSES[st]]}.`)}>${ic(st)}</span>`
    : `<span class="stylemark none"${tip('No style: his two highest skills are equal, so he has no edge and no weakness.')}>&ndash;</span>`;
}
// How his style stands against one opponent's: up, down, or nothing.
function edgeMark(g, foe) {
  const e = styleEdge(styleOf(g), styleOf(foe));
  return e > 1 ? ' <b class="good" role="img" aria-label="His style beats this man" title="His style beats this man">&#9650;</b>' : e < 1 ? ' <b class="bad" role="img" aria-label="This man\'s style beats his" title="This man\'s style beats his">&#9660;</b>' : '';
}
const ratingLine = (g, hide) => `<span${tip('rating')}>Power <b class="num">${rating(g)}</b> &middot; Potential <b class="num">${hide ? '?' : potential(g)}</b></span>`;

// What is to be known of a man at a glance, as small plates. (short: for his row in the list, which has room for
// a word after his three skills: each plate is the one word there, and says the rest when it is pointed at.)
function statusChips(g, short) {
  let s = '';
  if (g.away) s += `<span class="chip gold"${tip('away')}>Away ${daysLeft(jobOf(g))}d</span>`;
  if (g.quest && QUESTS[g.quest.id]) s += short ? `<span class="chip gold"${tip('quest')}>Journey</span>${journeyGo(g)}` : `<span class="chip gold"${tip('quest')}>Journey promised</span>${journeyGo(g)}`;
  if (g.wish) s += `<span class="chip red"${tip('vow')}>Vow</span>`;
  if (g.perkPending > 0) s += `<span class="chip gold"${tip('perk')}>${short ? 'Perk' : 'Perk to choose'}</span>`;
  if (g.injury > 0) s += `<span class="chip red"${tip('injured')}>${short ? 'Hurt' : 'Injured'} ${g.injury}d</span>`;
  if (g.fatigue > 75) s += `<span class="chip red"${tip('exhausted')}>${short ? 'Spent' : 'Exhausted'}</span>`;
  if (g.foughtDay === G.day) s += `<span class="chip"${tip('fought')}>${short ? 'Fought' : 'Fought this week'}</span>`;
  if (canFree(g)) s += `<span class="chip gold"${tip('veteran')}>Veteran</span>`;
  return s;
}

// This week's work for one man, as five small buttons and the doctore's. (keys: said of the row in the list, where 1 to 5 press them.)
function workButtons(g, keys) {
  // a button that cannot be used stays hoverable so its tooltip can say why
  const actBtn = ([k, label, what], i) => {
    const why = actBlock(g, k);
    return `<button class="${g.activity === k && g.injury <= 0 ? 'on' : ''} ${why ? 'off' : ''} ${g.auto && g.activity === k ? 'byauto' : ''}" data-act="activity" data-v="${g.id}" data-w="${k}"${tip(why || `${what}${keys ? `\nKey: ${i + 1}, for whoever is chosen.` : ''}`)}>${actLabel(k)}</button>`;
  };
  const noDoc = !staffLvl('doctore');
  const autoBtn = `<button class="${g.auto ? 'on' : ''} ${noDoc ? 'off' : ''}" data-act="actauto" data-v="${g.id}"${tip(noDoc ? 'Auto needs a doctore. Hire one at the Ludus (press The school there).' : `A for Auto: the doctore sets his work each morning. He rests when he needs it and before the games, and otherwise trains the skill he learns fastest.${g.auto ? `\nToday the doctore has him ${g.activity === 'rest' ? 'resting' : g.activity === 'spar' ? 'sparring' : g.activity === 'teach' ? 'teaching' : 'at ' + STAT_NAMES[g.activity].toLowerCase()}. Choose any other work to take him off Auto.` : ''}`)}>A</button>`;
  return `<div class="acts mini">${ACT_BUTTONS.map(actBtn).join('')}${autoBtn}</div>`;
}
// One fighter on one row: face, name and standing, his three skills, the three gauges, and this week's work as five small buttons.
function gladCard(g) {
  const J = jobOf(g);
  const work = J ? `<div class="awaynote">Away: <b>${jobTitle(J)}</b><br>back ${backWhen(J)}</div>` : workButtons(g, true);
  const skills = STATS.map(s => `<span class="sk ${trains(g, s) ? 'up' : ''}"${tip(`${STAT_NAMES[s]} ${g.stats[s]}${trains(g, s) ? ', in training' : ''}`)}>${ic(s)}<b class="num">${g.stats[s]}</b></span>`).join('');
  return `<div class="lrow grow-row lud ${ui.sel === g.id ? 'sel' : ''} ${J ? 'away' : ''}" data-act="sel" data-v="${g.id}">
    <canvas width="48" height="56" style="width:34px;height:40px" data-portrait="${g.id}"></canvas>
    <div class="grow"><span class="t">${g.name} ${styleMark(g)} <small class="inl">${RANKS[g.rank].name} &middot; ${CLASSES[g.cls].name} &middot; ${g.wins}W ${g.losses}L</small></span>
      <div class="l2"><span class="sks"${tip('rating')}><b class="num pw"><span class="sr">power </span>${rating(g)}</b>${skills}</span>${statusChips(g, true)}</div></div>
    <div class="gauges"><div${tip(`Health ${Math.round(g.hp)} of ${maxHp(g)}.\n${TIPS.health}`)}>${bar('hp', g.hp, maxHp(g))}</div><div${tip(`Fatigue ${Math.round(g.fatigue)} of 100.\n${TIPS.fatigue}`)}>${bar('fat', g.fatigue, 100)}</div><div${tip(`Morale ${Math.round(g.morale)} of 100.\n${TIPS.morale}`)}>${bar('mor', g.morale, 100)}</div></div>
    ${work}
  </div>`;
}

// What this week holds for him, in a sentence or two: what his work will do and when it will pay.
function todayNote(g) {
  const J = jobOf(g);
  if (J) return `Away: ${jobTitle(J).toLowerCase()}, back ${backWhen(J)}.`;
  const [heal, shed] = restGain(g), need = Math.max(Math.ceil((maxHp(g) - g.hp) / heal), Math.ceil(g.fatigue / shed));
  const mend = need <= 0 ? 'He is whole and fresh.' : `Whole and fresh in ${need} week${need === 1 ? '' : 's'}.`;
  if (g.injury > 0) return `<b class="bad">Injured.</b> He can only rest: ${g.injury} more week${g.injury === 1 ? '' : 's'} before he trains or fights.`;
  const tired = G.autoRest && g.fatigue > 75;
  if (g.activity === 'rest' || tired) {
    return `<b>${tired ? 'Too tired to train, so he rests.' : 'Resting.'}</b> Each week gives back ${Math.round(heal)} health and sheds ${shed} fatigue. ${need <= 0 && !tired ? '<span class="bad">Rest is wasted on him this week.</span>' : mend}`;
  }
  const byDoc = g.auto ? ' <span class="dim">(the doctore\'s choice)</span>' : '';
  if (g.activity === 'teach') {
    const pupils = G.roster.filter(o => o !== g && !o.away && o.injury <= 0 && STATS.includes(o.activity) && g.stats[o.activity] >= o.stats[o.activity] + 2);
    return `<b>Teaching.</b>${byDoc} ${pupils.length ? `${namesOf(pupils)} ${pupils.length === 1 ? 'learns' : 'learn'} ${Math.round((0.2 + 0.05 * g.rank) * 100)}% faster for it.` : '<span class="bad">Nobody is training a skill he is clearly better at, so his week is wasted.</span>'} He barely tires.`;
  }
  const spar = g.activity === 'spar', sb = spar ? sparBonus(g) : 1, rate = trainRate(g) * sb, tire = trainTire(g, spar);
  const days = s => g.stats[s] >= STAT_CAP ? 0 : Math.max(1, Math.ceil((needProg(g.stats[s]) - g.prog[s]) / (rate * g.pot[s] * (spar ? 0.32 : 1) * (1 + teachBonus(g, s)))));
  const gains = (spar ? STATS : [g.activity]).map(s => { const d = days(s); return d ? `${STAT_NAMES[s]} ${g.stats[s] + 1} in ${d} week${d === 1 ? '' : 's'}` : `${STAT_NAMES[s]} can go no higher`; }).join(', ');
  const left = Math.max(0, Math.ceil((75 - g.fatigue) / tire));
  const warn = g.fatigue > 75 ? '<span class="bad">He is exhausted and may be injured.</span>' : left <= 1 ? '<span class="bad">Exhausted after this week.</span>' : `Exhausted in ${left} weeks at this pace.`;
  const tb = spar ? 0 : teachBonus(g, g.activity), bc = Math.round(breakChance(g) * 100);
  const extra = (tb ? ` <span class="good">Taught: +${Math.round(tb * 100)}%.</span>` : '') + (spar ? (sb > 1 ? ' <span class="good">A stronger partner: +15%.</span>' : sb < 1 ? ' <span class="bad">Nobody to spar with: 15% less.</span>' : '') : '')
    + (bc ? ` <span class="dim"${tip('A man with good morale sometimes has a great week, and learns two and a half times as much. The higher his morale, the more likely it is.')}>${bc}% chance of a great week.</span>` : '');
  return `<b>${spar ? 'Sparring.' : 'Drilling ' + STAT_NAMES[g.activity].toLowerCase() + '.'}</b>${byDoc} ${gains}. ${warn}${extra}`;
}

// The school at a glance, and one order for everybody.
const RSORTS = [['cells', 'by arrival'], ['power', 'by power'], ['ready', 'by readiness']];
function rosterSorted() {
  const r = [...G.roster], fit = g => (canFight(g) ? 2 : g.away ? 0 : 1) + g.hp / maxHp(g) - g.fatigue / 200;
  if (ui.rsort === 'power') r.sort((a, b) => rating(b) - rating(a));
  else if (ui.rsort === 'ready') r.sort((a, b) => fit(b) - fit(a));
  return r;
}
function schoolBar() {
  const here = G.roster.filter(g => !g.away), fit = G.roster.filter(canFight).length, hurt = G.roster.filter(g => g.injury > 0).length, away = G.roster.length - here.length;
  const spent = here.filter(g => g.injury <= 0 && g.fatigue > 75).length, idle = here.filter(g => g.injury <= 0 && g.activity === 'rest' && g.hp >= maxHp(g) && g.fatigue <= 0).length;
  const bit = (n, word, cls, t) => n ? `<span class="${cls}"${tip(t)}><b class="num">${n}</b> ${word}</span>` : '';
  const all = ACT_BUTTONS.filter(([k]) => k !== 'teach').map(([k, label]) => {
    const off = k === 'spar' && !staffLvl('doctore');
    return `<button class="${off ? 'off' : ''}" data-act="actall" data-w="${k}"${tip(off ? 'Sparring needs a doctore. Hire one at the Ludus (press The school there).' : `Set every man who is here and uninjured to: ${label.toLowerCase()}.`)}>${actLabel(k)}</button>`;
  }).join('') + `<button class="${staffLvl('doctore') ? '' : 'off'}" data-act="actall" data-w="auto"${tip(staffLvl('doctore') ? 'A for Auto: the doctore sets the work of every man who is here. He rests them when they need it and before the games, and otherwise trains each man in the skill he learns fastest.' : 'Auto needs a doctore. Hire one at the Ludus (press The school there).')}>A</button>`;
  return `<div class="panel schoolbar">
    <div class="tally">${bit(fit, 'fit to fight', 'good', 'Uninjured, here, and not yet fought this week.') || '<span class="bad">No one fit to fight</span>'}${bit(hurt, 'injured', 'bad', 'Resting until they heal. An infirmary and a medicus shorten it.')}${bit(spent, 'exhausted', 'bad', TIPS.exhausted)}${bit(away, 'away', 'gold', TIPS.away)}${bit(idle, 'idle', 'bad', 'Resting although healthy and not tired: a week of training wasted.')}
      <span${tip('Food for every man here, and the wages of your household, each week.')}>upkeep <b class="num">${upkeep()}</b> a week</span></div>
    <button class="mini" data-act="rsort"${tip('Change the order of the list: by arrival, strongest first, or readiest to fight first.')}>${RSORTS.find(s => s[0] === (ui.rsort || 'cells'))[1]}</button>
    <div class="acts mini"><span class="lbl">Everyone</span>${all}</div>
  </div>`;
}

// Is this one of your fighters, currently set to train this stat?
function trains(g, s) { return G.roster.includes(g) && g.injury <= 0 && !g.away && (g.activity === s || g.activity === 'spar'); }

function statRows(g, hide) {
  return STATS.map(s => `<div class="statrow"${tip(s)}>
      <span class="statname ${trains(g, s) ? 'gold' : ''}">${ic(s)} ${STAT_NAMES[s]}${trains(g, s) ? '<small class="gold">&#9650; training</small>' : ''}</span><b class="num">${g.stats[s]}</b>
      <div class="progcell">${bar('prog', g.prog[s], needProg(g.stats[s]))}${(a => g.beast || !ABILITIES[g.cls] ? '' : a ? `<small>${a.name} at ${a.at}</small>` : '<small>nothing more to learn</small>')(g.beast || !ABILITIES[g.cls] ? null : abilityNext(g, s))}</div>
      <span class="stars" role="img" aria-label="${hide ? 'Talent unknown' : 'Talent ' + stars(g.pot[s]) + ' of 5'}"${tip(hide ? 'hidden' : 'talent')}>${hide ? '? ? ?' : '★'.repeat(stars(g.pot[s])) + '☆'.repeat(5 - stars(g.pot[s]))}</span>
    </div>`).join('');
}
function traitList(g) {
  const mine = G.roster.includes(g);
  return g.traits.length
    ? g.traits.map(t => {
      const can = mine && perkLearnable(t), why = can ? forgetBlock(g, t) : '', armed = ui.forgetArm === g.id + ':' + t;
      return `<div class="trait"><b class="${TRAITS[t].good ? 'good' : 'bad'}">${TRAITS[t].name}</b> <span class="dim">${TRAITS[t].desc}</span>${can ? `<button class="mini unlearn ${armed ? 'primary' : ''}" data-act="forget" data-v="${g.id}" data-w="${t}" ${why ? 'disabled' : ''}${tip(`Pay ${forgetCost(g)} denarii to remove this perk. He then chooses again from three. Only one man can do this between one games and the next.${why ? '\n' + why : ''}`)}>${armed ? `Sure? ${forgetCost(g)}` : 'Unlearn'}</button>` : ''}</div>`; }).join('')
    : '<div class="dim">No notable traits.</div>';
}

// What the portrait is showing, in words: his mood and the marks he carries.
function faceTip(g) {
  const mood = { hurt: 'Bandaged and in pain.', angry: 'There is anger in his face.', weary: 'He is worn out.', low: 'His spirits are low.', proud: 'He holds his head high.', grim: 'He gives nothing away.' }[moodOf(g)];
  const n = scarsOf(g).length;
  return mood + (n ? ` He carries ${n} scar${n === 1 ? '' : 's'} from the arena.` : ' No blade has marked him yet.');
}

// The dossier of a man for sale, in tabs as a man's of the school is.
const RTABS = [['stats', 'Stats'], ['traits', 'Past and traits'], ['abil', 'Abilities']];
const DTABS = [['stats', 'Stats'], ['abil', 'Abilities'], ['gear', 'Gear'], ['story', 'Story'], ['orders', 'Orders']];
// Everything his fighting style can learn, skill by skill: what he carries, what he knows, what is still locked.
function abilityBlock(g) {
  const known = abilitiesKnown(g), carried = abilitiesOf(g), choose = known.length > ABILITY_CARRY, sigA = signatureOf(g);
  const pace = Math.round((g.traits.includes('ironlungs') ? 1.25 : 1) * (1 - g.fatigue / 250) * 100);
  const rows = STATS.map(k => `<div class="abgroup"><div class="abhead">${ic(k)} ${STAT_NAMES[k]} <b class="num">${g.stats[k]}</b>${(a => a ? `<small>${a.at - g.stats[k]} to go</small>` : '<small>all learned</small>')(abilityNext(g, k))}</div>${ABILITIES[g.cls][k].map(a => {
    const has = known.includes(a), on = carried.includes(a), mr = masteryRank(g, a.id), uses = masteryUses(g, a.id), sig = sigA === a;
    const mast = has ? `<span class="mast r${mr}"${tip(`${mr ? MAST_NAMES[mr] + '. ' : ''}Used ${uses} time${uses === 1 ? '' : 's'}, in fights and at sparring.${mr < 3 ? ` ${MAST_NAMES[mr + 1]} at ${MAST_AT[mr]}.` : ''}\nPractised at ${MAST_AT[0]}, Honed at ${MAST_AT[1]}, Mastered at ${MAST_AT[2]}: each makes it ${Math.round(MAST_STEP * 100)}% stronger, in damage or in how long it lasts.${mr ? `\nNow: ${abilityTags(a, g).join(', ')}.` : ''}`)}>${'●'.repeat(mr)}${'○'.repeat(3 - mr)}</span>` : '';
    const star = has && on ? `<span class="sig ${sig ? 'on' : ''}" data-act="absig" data-v="${g.id}" data-w="${a.id}"${tip(sig ? 'His signature. After he uses it, his charge starts again at 30% instead of empty. Click to remove the mark.' : 'Make this his signature: after he uses it, his charge starts again at 30% instead of empty. One signature per man.')}>&#9733;</span>` : '';
    return `<div class="ab ${has ? (on ? 'on' : 'known') : 'locked'} ${sig ? 'sigd' : ''}" ${has && choose ? `data-act="abil" data-v="${g.id}" data-w="${a.id}"` : ''}>
      <b>${a.name}</b> ${mast}<small>${has ? (on ? 'carried' : 'known') : `at ${STAT_NAMES[k]} ${a.at}`}</small>${star}<div class="dim"${tip(a.desc)}>${a.desc}</div></div>`;
  }).join('')}</div>`).join('');
  return `<div${tip('abilities')} style="font-size:13px;margin-bottom:6px">${known.length ? `He knows <b>${known.length}</b> and carries <b>${carried.length}</b>.${choose ? ' Click an ability to add it to his five or take it out.' : ''} ${sigA ? `His signature is <b class="gold">${sigA.name}</b>.` : 'Star one he carries to make it his signature.'} Abilities grow stronger with use.` : 'He has no abilities yet: the first comes when a skill reaches 5. Until then a full charge is spent on one heavy blow.'} <span${tip('How fast his gold bar fills in a fight. Fatigue slows it; rest restores it.')} class="${pace < 85 ? 'bad' : 'dim'}">His charge fills at ${pace}% of full pace${pace < 85 ? ': he is tired' : ''}.</span></div><div class="abcols" data-pg="abil" data-pg-items=".ab" data-pg-across data-pg-min="3" data-pg-name="his abilities">${rows}</div>`;
}

// A bout with blunted swords, to learn his keys and his abilities by: against another man of the yard, or (when he is the
// only one) his own likeness. This is the choice of the other man, nearest his own worth first.
function practiceFoe(g) {
  const others = G.roster.filter(o => o !== g && !o.away && !o.beast).sort((a, b) => Math.abs(power(a) - power(g)) - Math.abs(power(b) - power(g))), cur = (ui.pfoe || {})[g.id];
  return others.length ? `<label>Against <select data-chg="practicefoe" data-v="${g.id}" aria-label="The man he practises against">${others.map(o => `<option value="${o.id}" ${o.id === cur ? 'selected' : ''}>${o.name}, ${CLASSES[o.cls].name.toLowerCase()} (${Math.round(statSum(o))})</option>`).join('')}</select></label>` : '';
}

function gladDetail(g) {
  const c = CLASSES[g.cls];
  if (!DTABS.some(t => t[0] === ui.dtab)) ui.dtab = 'stats';
  const pages = {
    stats: () => `<div class="today"><span class="lbl">This week</span><div>${todayNote(g)}</div></div>
      ${statRows(g)}<hr class="sep">${traitList(g)}<hr class="sep">
      <div class="dim" style="font-size:13px">${c.desc}</div>
      <div class="dim" style="font-size:13px;margin-top:4px">Worth about <b class="num">${value(g)}</b> denarii.</div>`,
    abil: () => abilityBlock(g),
    gear: () => gearBlock(g),
    story: () => storyBlock(g) + questBlock(g),
    orders: () => `<div class="sendhead"${tip('orders')}><span>How he fights in every bout, until you change it</span></div>
      <div class="tactics brief">${Object.entries(TACTICS).map(([k, t]) => `<button class="${g.tactic === k ? 'primary' : ''}" data-act="tactic" data-v="${g.id}" data-w="${k}" aria-pressed="${g.tactic === k}"${tip(t.desc)}><b>${t.name}</b></button>`).join('')}</div>
      ${TACTICS[g.tactic] ? `<div class="tacsays"><b>${TACTICS[g.tactic].name}.</b> ${TACTICS[g.tactic].desc}</div>` : ''}
      <hr class="sep">
      ${g.away ? `<small>He is away from the ludus: ${jobTitle(jobOf(g)).toLowerCase()}, back ${backWhen(jobOf(g))}. He cannot be sold or freed until he returns.</small>` : `
      ${(foe => `<div class="partings practice"><div><b${tip(`You fight as him with your own hands, with blunted swords, ${foe ? 'against another of your men' : 'against a partner of his own worth'}. Both go out rested and whole. Nobody is hurt, and nothing is won, lost or learned but by you.`)}>Practice on the sand <small>nobody is hurt</small></b>
          <div class="prac">${foe}<button data-act="practice" data-v="${g.id}"${tip('practice')}>Practise as ${g.name}</button></div></div></div><hr class="sep">`)(practiceFoe(g))}
      <div class="partings">
        <div><b${tip(`He is worth about ${value(g)} denarii; the dealer pays half. His kit comes back to your racks.`)}>Sell him <small>worth about ${value(g)}</small></b>
          <button class="${ui.sellArm === g.id ? 'primary' : ''}" data-act="msell" data-v="${g.id}"${tip('sell')}>${ui.sellArm === g.id ? `Sure? Sell ${g.name}` : `Sell for ${sellPrice(g)}`}</button></div>
        <div><b${tip(canFree(g) ? `He leaves for good. Fame +${freeFame(g)}, and every man left in the yard gains morale.` : `Freedom may be granted after ${FREE_WINS} victories. He has ${g.wins}.`)}>Grant the wooden sword <small>${canFree(g) ? `fame +${freeFame(g)}` : `${g.wins} of ${FREE_WINS} wins`}</small></b>
          ${canFree(g) ? `<button data-act="free" data-v="${g.id}"${tip('free')}>Free ${g.name}</button>` : bar('prog', g.wins, FREE_WINS)}</div>
      </div>`}`,
  };
  const mark = { story: g.quest && QUESTS[g.quest.id] ? '!' : '' };
  return `<div class="panel dossier">
    <div class="dhead">
      <canvas class="portrait" width="192" height="224" data-portrait="${g.id}"${tip(faceTip(g))}></canvas>
      <canvas class="portrait figure" width="192" height="224" data-figure="${g.id}"${tip('His figures in a fight, with the gear he wears now. Change his gear and they change too.')}></canvas>
      <div class="dinfo">
        <div class="dname"><h2>${g.name}</h2>${epithetOf(g) ? `<i class="ep"${tip('A nickname the yard has given him for what he has done. It changes as his record does.')}>${epithetOf(g)}</i>` : ''}<span class="num dim">${g.wins} wins &middot; ${g.losses} losses &middot; ${g.kills} kills</span></div>
        <div class="dline">${RANKS[g.rank].name} &middot; ${c.name} of ${g.origin} &middot; ${ratingLine(g)} &middot; ${styleMark(g)}</div>
        <div class="dchips">${statusChips(g)}${g.perkPending > 0 ? `<button class="primary mini" data-act="perk" data-v="${g.id}">Choose a perk</button>` : ''}</div>
        <div class="vitals four">
          <div${tip('health')}><span>Health <b class="num">${Math.round(g.hp)}/${maxHp(g)}</b></span>${bar('hp', g.hp, maxHp(g))}</div>
          <div${tip('fatigue')}><span>Fatigue <b class="num ${g.fatigue > 75 ? 'bad' : ''}">${Math.round(g.fatigue)}</b></span>${bar('fat', g.fatigue, 100)}</div>
          <div${tip('morale')}><span>Morale <b class="num ${g.morale < 30 ? 'bad' : ''}">${Math.round(g.morale)}</b></span>${bar('mor', g.morale, 100)}</div>
          ${g.rank < RANKS.length - 1 ? `<div${tip('rank')}><span>To ${RANKS[g.rank + 1].name}</span>${bar('prog', g.xp - RANKS[g.rank].xp, RANKS[g.rank + 1].xp - RANKS[g.rank].xp)}</div>` : '<div><span>Highest rank</span></div>'}
        </div>
      </div>
    </div>
    <div class="subtabs">${DTABS.map(([k, n]) => `<button class="${ui.dtab === k ? 'on' : ''}" data-act="dtab" data-v="${k}">${n}${mark[k] ? `<span class="badge">${mark[k]}</span>` : ''}</button>`).join('')}${G.roster.includes(g) ? `<button class="mini whole" data-act="manopen" data-v="${g.id}"${tip('Everything about him on one screen, with nothing behind a tab: his skills, traits, abilities, gear, story and orders together.\nKey: F')}>Whole page</button>` : ''}</div>
    <div class="dbody" data-pane="dossier-${g.id}-${ui.dtab}">${pages[ui.dtab]()}</div>
  </div>`;
}

// ---------- a man's page ----------
// The whole of one man on one screen, opened from his dossier at the school or from the camp out in the province: who he
// is and how he stands, with the work and the orders he is under; his skills, his traits and his abilities; what he
// wears; and his story. Nothing of it is behind a tab. It lies over the town or the province and under a fight or a
// notice, and while it is up nothing behind it moves or hears a key.
const manOpen = () => !!(G && ui.man && byId(ui.man));
const manMen = () => G.field ? G.roster.filter(g => !g.away || g.id === ui.man) : rosterSorted();      // the men who can be turned to: those with the column, or at home the whole list in the order it is shown in
function manPage(g) {
  const c = CLASSES[g.cls], men = manMen(), ep = epithetOf(g), next = g.rank < RANKS.length - 1 ? RANKS[g.rank + 1] : null;
  const tile = (n, label, k) => `<div class="mtile"${k ? tip(k) : ''}><b class="num">${n}</b><span>${label}</span></div>`;
  const face = o => `<button class="mface ${o === g ? 'on' : ''}" data-act="manopen" data-v="${o.id}" aria-pressed="${o === g}"${tip(`${o.name}, ${CLASSES[o.cls].name}, power ${rating(o)}.${o.injury > 0 ? ' Wounded.' : o.fatigue > 75 ? ' Exhausted.' : ''}${o.perkPending > 0 ? ' Has a perk to choose.' : ''}`)}><canvas width="48" height="56" data-portrait="${o.id}"></canvas><span>${o.name}</span>${o.injury > 0 || o.fatigue > 75 ? '<i class="bad">&#9679;</i>' : o.perkPending > 0 ? '<i class="gold">&#9679;</i>' : ''}</button>`;
  const turn = (d, sign) => `<button class="mini" data-act="manturn" data-v="${d}" ${men.length > 1 ? '' : 'disabled'}${tip(`The ${d < 0 ? 'man before him' : 'next man'}. Key: ${d < 0 ? 'left' : 'right'} arrow`)} aria-label="${d < 0 ? 'The man before him' : 'The next man'}">${sign}</button>`;
  const foe = g.away ? '' : practiceFoe(g);
  return `<div class="mbar">
      <button data-act="manback"${tip(G.field ? 'Back to the map and the camp.' : 'Back to the school and its list of men.')}>&laquo; Back to the ${G.field ? 'province' : 'school'}${escFree() ? '<span class="key">Esc</span>' : ''}</button>
      <div class="mfaces">${men.map(face).join('')}</div>
      <span class="mturn">${turn(-1, '&lsaquo;')}<small class="num">${men.indexOf(g) + 1} / ${men.length}</small>${turn(1, '&rsaquo;')}</span>
    </div>
    <div class="mgrid" data-pane="man">
      <section class="mcol who" data-pane="man-who" aria-label="Who he is">
        <div class="mhero">
          <canvas class="portrait" width="192" height="224" data-portrait="${g.id}"${tip(faceTip(g))}></canvas>
          <div class="mtiles">${tile(rating(g), 'Power', 'rating')}${tile(potential(g), 'Potential', 'rating')}${tile(g.wins, g.wins === 1 ? 'Win' : 'Wins')}${tile(g.losses, g.losses === 1 ? 'Loss' : 'Losses')}${tile(g.kills, g.kills === 1 ? 'Kill' : 'Kills')}${tile(value(g), 'Denarii', 'What he would fetch at market, more or less. The dealer pays half of it.')}</div>
        </div>
        <div class="dname"><h2>${g.name}</h2>${ep ? `<i class="ep"${tip('A nickname the yard has given him for what he has done. It changes as his record does.')}>${ep}</i>` : ''}</div>
        <div class="dline">${RANKS[g.rank].name} &middot; <span${tip(c.desc)}>${c.name}</span> of ${g.origin} &middot; ${styleMark(g)}</div>
        <div class="dchips">${statusChips(g)}${g.perkPending > 0 ? `<button class="primary mini" data-act="perk" data-v="${g.id}">Choose a perk</button>` : ''}</div>
        <div class="vitals">
          <div${tip('health')}><span>Health</span>${bar('hp', g.hp, maxHp(g))}<b class="num">${Math.round(g.hp)}/${maxHp(g)}</b></div>
          <div${tip('fatigue')}><span>Fatigue</span>${bar('fat', g.fatigue, 100)}<b class="num ${g.fatigue > 75 ? 'bad' : ''}">${Math.round(g.fatigue)}</b></div>
          <div${tip('morale')}><span>Morale</span>${bar('mor', g.morale, 100)}<b class="num ${g.morale < 30 ? 'bad' : ''}">${Math.round(g.morale)}</b></div>
          ${next ? `<div${tip('rank')}><span>To ${next.name}</span>${bar('prog', g.xp - RANKS[g.rank].xp, next.xp - RANKS[g.rank].xp)}<b class="num">${Math.max(0, Math.round(next.xp - g.xp))}</b></div>` : `<div><span>Rank</span><i></i><b>highest</b></div>`}
        </div>
        <div class="today"><span class="lbl">This week</span><div>${G.field && !g.away && g.injury <= 0 ? 'With the column. Nobody trains out here: marching tires him, and making camp rests him.' : todayNote(g)}</div></div>
        ${G.field || g.away ? '' : `<div class="mwork"><span>His work</span>${workButtons(g)}</div>`}
        <div class="subhead"${tip('orders')}><span>Orders</span><small>how he fights, until you change it</small></div>
        <div class="tactics">${Object.entries(TACTICS).map(([k, t]) => `<button class="${g.tactic === k ? 'primary' : ''}" data-act="tactic" data-v="${g.id}" data-w="${k}" aria-pressed="${g.tactic === k}"${tip(t.desc)}><b>${t.name}</b></button>`).join('')}</div>
        ${g.away ? `<div class="mnote">He is away from the ludus: ${jobTitle(jobOf(g)).toLowerCase()}, back ${backWhen(jobOf(g))}. He cannot be sold or freed until he returns.</div>` : `<div class="mdo">
          <div class="prac">${foe}<button class="mini" data-act="practice" data-v="${g.id}"${tip('practice')}>Practise as him</button></div>
          <div class="prac"><button class="mini ${ui.sellArm === g.id ? 'primary' : ''}" data-act="msell" data-v="${g.id}"${tip(`${TIPS.sell}\nHe is worth about ${value(g)} denarii. His kit comes back to your racks.`)}>${ui.sellArm === g.id ? `Sure? Sell ${g.name}` : `Sell for ${sellPrice(g)}`}</button>
            ${canFree(g) ? `<button class="mini" data-act="free" data-v="${g.id}"${tip(`${TIPS.free}\nFame +${freeFame(g)}.`)}>Grant the wooden sword</button>` : `<span class="mfree"${tip(`Freedom may be granted after ${FREE_WINS} victories. He has ${g.wins}.\n${TIPS.free}`)}><small>The wooden sword <b class="num">${g.wins}/${FREE_WINS}</b></small>${bar('prog', g.wins, FREE_WINS)}</span>`}</div>
        </div>`}
      </section>
      <section class="mcol can" data-pane="man-can" aria-label="What he can do">
        <div class="subhead first"><span>Skills</span><small>the bar is his progress to the next point, the stars his talent</small></div>
        ${statRows(g)}
        <div class="subhead"><span>Traits</span><small>${g.traits.length ? `${g.traits.filter(t => TRAITS[t].good).length} for him, ${g.traits.filter(t => !TRAITS[t].good).length} against` : ''}</small></div>
        <div class="mtraits">${traitList(g)}</div>
        ${ABILITIES[g.cls] ? `<div class="subhead"><span>Abilities</span><small>the five he carries are marked in gold</small></div>${abilityBlock(g)}` : ''}
      </section>
      <section class="mcol has" data-pane="man-has" aria-label="What he wears, and his story">
        ${g.gear ? `<div class="subhead first"><span>Equipment</span><small>click a slot to change it</small></div>${gearBlock(g)}` : ''}
        <div class="subhead ${g.gear ? '' : 'first'}"><span>Story</span>${g.quest && QUESTS[g.quest.id] ? '<small class="gold">a journey is promised him</small>' : ''}</div>
        ${storyBlock(g)}${questBlock(g)}
      </section>
    </div>`;
}
// It is written again with everything else, and each column stays where it was scrolled to while it is the same man's.
function renderMan() {
  const el = $('#man');
  if (!el) return;
  const g = G && ui.man ? byId(ui.man) : null;
  if (!g) { ui.man = null; if (!el.hidden) { el.hidden = true; el.innerHTML = ''; } return; }
  const keep = {};
  if (+el.dataset.man === g.id) el.querySelectorAll('[data-pane]').forEach(p => { keep[p.dataset.pane] = p.scrollTop; });
  el.hidden = false; el.dataset.man = g.id; el.setAttribute('aria-label', `${g.name}, ${CLASSES[g.cls].name}`);
  el.innerHTML = manPage(g);
  pageFit(el);
  el.querySelectorAll('[data-pane]').forEach(p => { if (keep[p.dataset.pane]) p.scrollTop = keep[p.dataset.pane]; });
}

// How things stand behind each door, in a line, for the map of the town.
function villageStatus(key) {
  const dg = daysToGames(), when = n => n === 0 ? 'THIS WEEK' : n === 1 ? 'NEXT WEEK' : `IN ${n} WEEKS`, net = stipend() - upkeep();
  const here = G.roster.filter(g => !g.away), hurt = G.roster.filter(g => g.injury > 0).length, away = G.roster.length - here.length;
  if (key === 'ludus') return `${G.roster.filter(canFight).length} FIT TO FIGHT${hurt ? `, ${hurt} HURT` : ''}${away ? `, ${away} AWAY` : ''}${G.roster.some(g => g.perkPending > 0) ? ', A PERK TO CHOOSE' : ''}`;
  if (key === 'facilities') return `PURSE ${G.denarii}, ${net >= 0 ? '+' : ''}${net} A WEEK${G.denarii < 0 ? ' - THE CREDITORS ARE AT THE DOOR' : ''}`;
  if (key === 'arena') { const open = (G.bouts || []).filter(b => !b.done).length; return isGamesDay() ? (open ? `${open} BOUT${open === 1 ? '' : 'S'} WAITING THIS WEEK` : 'THE WEEK\'S BOUTS ARE DONE') : arenaShut() ? `SHUT FOR BUILDING, GAMES ${when(dg)}` : `GAMES ${when(dg)}`; }
  if (key === 'market') return `${G.market.length} FOR SALE, ${Math.max(0, capacity() - G.roster.length)} CELL${capacity() - G.roster.length === 1 ? '' : 'S'} FREE, FRESH STOCK ${when(daysToMarket())}`;
  if (key === 'smith') return `${G.smith.stock.length} PIECE${G.smith.stock.length === 1 ? '' : 'S'} FOR SALE${G.armoury.length ? `, ${G.armoury.length} SPARE ON YOUR RACKS` : ''}`;
  if (key === 'contracts') return `${G.contracts.length} OFFER${G.contracts.length === 1 ? '' : 'S'} OF WORK${G.contracts.some(c => c.asked) ? ', ONE ASKS FOR YOU BY NAME' : ''}${G.jobs.length ? `, ${G.jobs.length} OUTING${G.jobs.length === 1 ? '' : 'S'} UNDER WAY` : ''}`;
  if (key === 'patrons') return `MAGISTRATE ${Math.round(G.patrons.magistrate)}, GUILD ${Math.round(G.patrons.guild)}, TEMPLE ${Math.round(G.patrons.temple)}`;
  if (key === 'rivals') { const hot = G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0]; return `YOU STAND ${ordinal(G.houses.filter(H => H.prestige > G.fame).length + 1).toUpperCase()} OF ${G.houses.length + 1}${hot && hot.grudge >= 25 ? `, ${feudWord(hot.grudge).toUpperCase()} WITH ${houseDef(hot.id).name.toUpperCase()}` : ''}`; }
  return `WEEK ${G.day}, ${G.tally.wins} WON AND ${G.tally.losses} LOST${G.fallen.length ? `, ${G.fallen.length} FALLEN` : ''}`;
}

function viewLudus() {
  const flip = `<button class="mini h2btn ${ui.school ? 'primary' : ''}" data-act="school"${tip(ui.school ? 'Back to the men.' : 'The school\'s own buildings: barracks, training ground, infirmary and baths, and the training regimen.')}>${ui.school ? 'The men' : 'The school'}</button>`;
  if (!G.roster.length && !ui.school) return `<div class="fill"><div><h2>Gladiators ${flip}</h2><div class="pane"><div class="panel">Your cells are empty. Visit the market.</div></div></div><div></div></div>`;
  if (G.roster.length && !byId(ui.sel)) ui.sel = G.roster[0].id;
  const left = ui.school
    ? `<div><h2>The school <small>${G.roster.length} / ${capacity()}</small>${flip}</h2>${schoolPanel()}</div>`
    : `<div><h2>Gladiators <small>${G.roster.length} / ${capacity()}</small>${flip}
        <label class="h2opt"${tip('autorest')}><input type="checkbox" data-chg="autorest" ${G.autoRest ? 'checked' : ''}> the exhausted rest on their own</label></h2>
      ${schoolBar()}
      <div class="pane" data-pane="roster"><div class="panel list" data-pg="roster" data-pg-name="the men">${rosterSorted().map(gladCard).join('')}${capacity() > G.roster.length ? `<div class="lrow emptycell"><span class="dim">${capacity() - G.roster.length} empty cell${capacity() - G.roster.length === 1 ? '' : 's'}. The slave market in the village has men for sale.</span></div>` : ''}</div></div></div>`;
  return `<div class="fill">
    ${left}
    <div class="mancol">${G.roster.length ? gladDetail(byId(ui.sel)) : ''}</div>
  </div>`;
}

// ---------- contracts and journeys ----------

const daysLeft = J => J ? Math.max(1, J.end - G.day) : 0;
const backWhen = J => { const n = daysLeft(J); return n === 1 ? 'next week' : `in ${n} weeks (week ${J.end})`; };
const asPct = p => Math.round(p * 100) + '%';
function suitTip(g, D, need, land) {
  const a = aptitude(g, D, land), p = jobOdds(D, need, [g], 0, land);
  return `${g.name}: ${oddsWord(p).toLowerCase()} (${asPct(p)} alone).${a.why.length ? '\n' + cap1(a.why.join(', ')) + '.' : ''}${flightRisk(g) ? '\nHe may not come back.' : ''}`;
}
const pickChip = (act, v, g, on, D, need, land) =>
  `<span class="chip pick ${on ? 'on' : ''} ${flightRisk(g) ? 'red' : ''}" data-act="${act}" data-v="${v}" data-w="${g.id}"${tip(suitTip(g, D, need, land))}>${g.name} <span class="num">${asPct(jobOdds(D, need, [g], 0, land))}</span></span>`;

// The men who would do this work best together, from those free to go: every team is tried, bonds and all.
function bestTeam(c) {
  const avail = G.roster.filter(canSend);
  if (avail.length < c.size) return null;
  let best = null, bp = -1;
  const go = (from, team) => {
    if (team.length === c.size) { const p = contractOdds(c, team); if (p > bp) { bp = p; best = team.slice(); } return; }
    for (let k = from; k < avail.length; k++) { team.push(avail[k]); go(k + 1, team); team.pop(); }
  };
  go(0, []);
  return { men: best, p: bp };
}
// What the road is likely to cost each man sent: [chance of a wound, chance of death], given the chance of success.
function roadRisk(D, p) {
  const wound = D.danger * (p * 0.18 + (1 - p) * 0.55);
  const death = D.danger >= 0.5 ? (1 - p) * D.danger * 0.55 * clamp(D.danger * 0.25 - mercyBonus(), 0.02, 0.3) : 0;
  return [wound, death];
}
const oddsBar = p => `<div class="bar odds"><i class="${p >= 0.75 ? 'hi' : p >= 0.5 ? 'mid' : 'lo'}" style="width:${Math.round(p * 100)}%"></i><u style="left:50%"></u></div>`;

function contractCard(c) {
  const D = CONTRACTS[c.type];
  const picks = ui.cpicks[c.id] = (ui.cpicks[c.id] || []).filter(id => canSend(byId(id)));
  const avail = G.roster.filter(canSend).sort((a, b) => aptitude(b, D, c.land).score - aptitude(a, D, c.land).score), men = picks.map(byId), ready = men.length === c.size;
  const chips = avail.length ? avail.map(g => pickChip('cpick', c.id, g, picks.includes(g.id), D, c.need, c.land)).join('') : '<span class="dim">Nobody is free to send.</span>';
  if (!TERMS[ui.cterms[c.id]] || (ui.cterms[c.id] === 'hazard' && D.danger < 0.5)) ui.cterms[c.id] = 'standard';
  const terms = ui.cterms[c.id], T = contractTerms(c, terms);
  const best = bestTeam(c), p0 = ready ? contractOdds(c, men) : 0, p = ready ? Math.min(0.99, p0 + T.edge) : 0, isBest = ready && best && Math.abs(best.p - p0) < 0.001;
  const termChips = Object.keys(TERMS).filter(k => k !== 'hazard' || D.danger >= 0.5).map(k => `<span class="chip pick ${terms === k ? 'on' : ''}" data-act="cterms" data-v="${c.id}" data-w="${k}"${tip(TERMS[k].what)}>${TERMS[k].name}</span>`).join('');
  const termLine = terms === 'advance' ? `<b class="gold num">${T.now}</b> now and <b class="gold num">${T.pay}</b> on success, of ${c.pay}.` : terms === 'provision' ? `Costs <b class="num ${T.cost > G.denarii ? 'bad' : ''}">${T.cost}</b> now; the chance is 8 points better.` : terms === 'hazard' ? `<b class="gold num">${T.pay}</b> on success, favour +${T.favor} only, and one point lost for asking.` : `<b class="gold num">${c.pay}</b> on success.`;
  const suits = D.cls.map(k => CLASSES[k].name).concat(D.likes.slice(0, 3).map(t => TRAITS[t].name.toLowerCase())).join(', ');
  const stat = STATS.filter(k => D.w[k] >= 0.3).sort((a, b) => D.w[b] - D.w[a]).map(k => `${ic(k)} ${STAT_NAMES[k]}`).join(' &nbsp; ');
  const runners = men.filter(flightRisk), lose = c.asked ? 6 : 4;
  const [wound, death] = roadRisk(D, ready ? p : best ? best.p : 0.5);
  const gamesDay = (() => { for (let d = G.day; d < G.day + c.days; d++) if (gamesOn(d)) return d; return 0; })();
  const pct1 = x => x < 0.005 ? 'none' : x < 0.01 ? 'under 1%' : asPct(x);
  return `<div class="panel offer">
    <h3>${D.name} <small>${PATRONS[c.patron].name}</small>${c.asked ? ` <span class="chip gold"${tip('asked')} style="vertical-align:2px;margin:0 0 0 6px">Asked of you by name</span>` : ''}</h3>
    <p class="otext"${tip(D.text(c).replace(/<[^>]+>/g, ''))}>${D.text(c)}</p>
    <div class="kvs">
      <div${tip('contract')}><span>Pay</span><b class="num gold">${c.pay}</b><small>${Math.round(c.pay / c.size / c.days)} a man a week</small></div>
      <div><span>Away</span><b class="num">${c.days} week${c.days === 1 ? '' : 's'}</b><small class="${gamesDay ? 'bad' : 'good'}">${gamesDay ? `misses the games on week ${gamesDay}` : 'back before the games'}</small></div>
      <div${tip('danger')}><span>Risk</span><b class="${D.danger >= 0.65 ? 'bad' : ''}">${DANGER_WORD(D.danger)}</b><small>wound ${pct1(wound)}${death >= 0.005 ? `, death ${pct1(death)}` : ''} a man</small></div>
      <div${tip('Suits: ' + suits + '.')}><span>Calls for</span><b class="calls">${stat}</b><small>${suits}</small></div>
    </div>
    <div class="outcomes"${tip('Either way they learn on the road as if they had trained, and come home tired.')}>
      <div><b class="good">If it goes well</b> ${c.pay} denarii, ${PATRONS[c.patron].name.replace(/^The /, 'the ')} favour +${c.favor}${D.fame ? `, fame +${contractFame(D)}` : ''}.${D.trait ? ` A man may come home <u class="trt"${tip(`${TRAITS[D.trait].name}: ${TRAITS[D.trait].desc}`)}>${TRAITS[D.trait].name.toLowerCase()}</u>.` : ''}${D.feud ? ' It will make an enemy among the rival houses.' : ''}</div>
      <div${D.danger >= 0.5 ? tip('On work this dangerous a man may not come home: the chance of it is under Risk.') : ''}><b class="bad">If it goes badly</b> No pay, and favour -${lose}.${D.danger >= 0.5 ? ' <span class="bad">A man may die.</span>' : ''}</div>
    </div>
    <div class="termrow"><span class="lbl"${tip('The terms of the contract. Choose before you send the men.')}>Terms</span>${termChips}<small>${termLine}</small></div>
    <div class="cpicks" data-pg="cpick" data-pg-items=".chip" data-pg-inline data-pg-min="1" data-pg-follow=".on" data-pg-name="the men who could go"><span class="lbl"${tip('The men free to go, those best suited to the work first.')}>Send ${c.size === 1 ? 'one man' : c.size + ' men'}</span>${chips}</div>
    <div class="sendrow">
      <button class="primary" data-act="csend" data-v="${c.id}" ${ready && T.cost <= G.denarii ? '' : 'disabled'}>Send ${ready ? namesOf(men) : ''}</button>
      ${best ? `<button class="mini" data-act="cbest" data-v="${c.id}" ${isBest ? 'disabled' : ''}${tip('Picks the available men who together give the best chance. Key: B')}>${isBest ? 'Best chosen' : `Pick the best &middot; ${asPct(best.p)}`}</button>` : ''}
      ${ready ? `<div class="oddsbox"${tip(`${TIPS.odds}\nChance of success ${asPct(p)}: ${oddsWord(p).toLowerCase()}. Worth about ${Math.round(T.now - T.cost + T.pay * p)} on average.`)}><div>Chance of success <b class="num ${p >= 0.5 ? 'good' : 'bad'}">${asPct(p)}</b> <span class="dim">${oddsWord(p).toLowerCase()} &middot; worth about ${Math.round(T.now - T.cost + T.pay * p)} on average</span></div>${oddsBar(p)}</div>`
        : `<span class="dim">${avail.length < c.size ? `It needs ${c.size}, and only ${avail.length} ${avail.length === 1 ? 'is' : 'are'} free.` : `Choose ${c.size - men.length} more.`}</span>`}
    </div>
    ${runners.length ? `<div class="bad" style="font-size:13px;margin-top:4px"${tip('flight')}>${namesOf(runners)} may not come back.</div>` : ''}
  </div>`;
}

// The quests taken from people at the fountain, and who is waiting there now.
function questsHtml() {
  if (typeof errands !== 'function') return '';
  const mine = errands().map(q => { const T = ERRANDS[q.tpl], second = T.type === 'rescue' && q.step === 1, left = Math.max(0, q.until - G.day);
    return prow(`<div class="grow"><span class="t">${T.title(second ? q.mark2 : q.mark)}</span><small>for ${q.giver.name} &middot; ${second ? q.mark2 : q.mark}, ${wildRegion(second ? q.x2 : q.x, second ? q.y2 : q.y)} &middot; danger ${q.tier} of 5 &middot; <span class="${left <= 3 ? 'bad' : ''}">${left} week${left === 1 ? '' : 's'} left</span>${goalHint(T) ? ` &middot; <span class="gold">${goalHint(T)}</span>` : ''}</small></div>
      <span class="end">${q.relic ? `<span class="chip gold"${tip(RELICS[q.relic].note)}>${RELICS[q.relic].name}</span> ` : ''}<b class="gold num">${q.pay}</b></span>`); }).join('');
  const waiting = asksNow().map(q => prow(`<div class="grow"><span class="t">${q.giver.name}</span><small>${GIVERS[q.giver.kind].what}, waiting by the fountain in the square &middot; ${Math.max(1, q.leaves - G.day + 1)} more week${q.leaves - G.day + 1 === 1 ? '' : 's'}</small></div><span class="end"><span class="chip gold">walk to the fountain</span></span>`)).join('');
  const paying = owed().map(q => prow(`<div class="grow"><span class="t good">${q.giver.name} is waiting to pay you</span><small>${ERRANDS[q.tpl].title(q.mark)}: done &middot; at the fountain in the square${ERRANDS[q.tpl].next ? ' &middot; and has more to say' : ''}</small></div><span class="end"><b class="gold num">${q.owedPay}</b></span>`)).join('');
  if (!mine && !waiting && !paying) return '';
  return `<div class="subhead"${tip('Townspeople with work of their own wait at the fountain in the square. Click one of them on the town map to hear what they want. A quest you accept is marked on the province map, out through the east gate. You can have three quests at a time.')}><span>Quests</span><small>${errands().length} of 3 taken on${G.questsDone ? ` &middot; ${G.questsDone} done` : ''}</small><button class="mini" data-act="quests">Open the quests window</button></div><div class="panel list oneline">${paying}${mine}${waiting}</div>`;
}
function viewContracts() {
  const c = keepSel('csel', G.contracts), dm = daysToMarket(), free = G.roster.filter(canSend).length, gone = G.roster.filter(g => g.away).length, asked = G.contracts.find(x => x.asked);
  const rows = G.contracts.map(x => {
    const D = CONTRACTS[x.type], b = bestTeam(x);
    return lrow('csel', x.id,
    `<div class="grow"><span class="t">${D.name}${x.asked ? ` <span class="chip gold"${tip('asked')}>Asked by name</span>` : ''}</span>
      <small>${PATRONS[x.patron].name} &middot; ${x.size === 1 ? 'one man' : x.size + ' men'} &middot; ${x.days} week${x.days === 1 ? '' : 's'}${missesGames(x.days) ? ' <span class="bad">over the games</span>' : ''} &middot; <span class="${D.danger >= 0.65 ? 'bad' : ''}">${DANGER_WORD(D.danger).toLowerCase()}</span></small></div>
     <div class="bestodds"${tip(b ? `The best you could send this week: ${namesOf(b.men)}.` : 'You have too few men free for this.')}>${b ? `${oddsBar(b.p)}<small>at best ${asPct(b.p)}</small>` : '<small class="bad">too few free</small>'}</div>
     <span class="end"><b class="gold num">${x.pay}</b></span>`); }).join('')
    || '<div class="listnote">Nobody in town has work for your men this week. New offers come with each market week.</div>';
  const away = G.jobs.map(J => { const len = Math.max(1, J.end - J.start); return prow(`<div class="grow"${tip(`${jobTitle(J)}: ${PATRONS[J.patron].name}, ${J.pay} denarii if it goes well. Week ${Math.min(len, G.day - J.start)} of ${len}.`)}><span class="t">${jobTitle(J)}</span><small>${PATRONS[J.patron].name} &middot; ${J.pay} denarii if it goes well &middot; back ${backWhen(J)}</small></div>
      <div class="bestodds"${tip(`Week ${Math.min(len, G.day - J.start)} of ${len}.`)}>${bar('prog', G.day - J.start, len)}</div>
      <span class="end">${jobMen(J).map(g => `<span class="chip pick" data-act="dossier" data-v="${g.id}">${g.name}</span>`).join('')}</span>`); }).join('')
    || '<div class="listnote">Every man is in the yard.</div>';
  const waiting = G.roster.filter(g => g.quest && QUESTS[g.quest.id]).map(g => prow(`<div class="grow"><span class="t">${QUESTS[g.quest.id].name}</span><small>${questWhere(g)} &middot; take the school there</small></div>
      <span class="end"><span class="chip pick" data-act="dossier" data-v="${g.id}">${g.name}</span></span>`)).join('');
  // The board is read whole in the room under its picture. An offer keeps its two lines while there is room for them
  // (dense, when there is not); the men away and the journeys promised are a line each, two abreast past two.
  const nq = typeof errands === 'function' ? errands().length + asksNow().length + owed().length : 0, nw = G.roster.filter(g => g.quest && QUESTS[g.quest.id]).length;
  const below = 34 + Math.max(1, G.jobs.length > 2 ? Math.ceil(G.jobs.length / 2) : G.jobs.length) * 26 + (nw ? 34 + (nw > 2 ? Math.ceil(nw / 2) : nw) * 26 : 0) + (nq ? 34 + nq * 26 : 0);
  const dense = G.contracts.length * 46 + 8 + below > 478;
  return `<div class="fill even">
    <div><h2>Work on offer <small>until the next market week</small>${(why => `<button class="mini h2btn" data-act="caround" ${why ? 'disabled' : ''}${tip(`Pay to find one more offer of work. Once between games.${why ? '\n' + why : ''}`)}>Ask around &mdash; ${askAroundCost()}</button>`)(askAroundBlock())}</h2>
      <div class="daymore mkt">
        <span class="${free ? '' : 'bad'}"><b class="num">${free}</b> free to send</span>
        ${gone ? `<span class="gold"><b class="num">${gone}</b> away</span>` : ''}
        <span${tip('The board is cleared and filled again every market week, which is every fifth week.')}>new offers ${dm === 0 ? '<b>this week</b>' : `in <b class="num">${dm}</b> week${dm === 1 ? '' : 's'}`}</span>
        ${asked ? `<span class="gold"${tip('asked')}>${PATRONS[asked.patron].name} asks for you by name</span>` : ''}
        ${bountyLive() ? `<span class="gold"${tip(`The Magistrate pays ${G.bounty.pay} denarii for ${G.bounty.name}, last seen in ${G.bounty.region}, out through the east gate. It is marked on the map of the province, danger ${G.bounty.tier} of 5, and stands for ${G.bounty.until - G.day} more week${G.bounty.until - G.day === 1 ? '' : 's'}. Take the school there.`)}>bounty: <b class="num">${G.bounty.pay}</b> for ${G.bounty.name}</span>` : ''}
        <span${tip(`How the town rates your house's contract work: ${Math.round(workRep())} of 100. Good service raises it; failures and men called home lower it. It adds ${Math.round((workPay(workRep()) - 1) * 100)}% to what every contract pays. At Reliable (35) the board carries one more offer, and at First choice (85) another.`)}>name for work <b class="${workRep() >= 35 ? 'gold' : ''}">${workWord(workRep())}</b>${workRep() >= 1 ? ` <small class="num">+${Math.round((workPay(workRep()) - 1) * 100)}% pay</small>` : ''}</span></div>
      <div class="pane" data-pane="offers"><div class="panel list ${dense ? 'oneline' : ''}">${rows}</div>
        <div class="subhead"><span>Away from the ludus</span></div><div class="panel list oneline ${G.jobs.length > 2 ? 'twoup' : ''}">${away}</div>
        ${waiting ? `<div class="subhead"><span>Journeys promised</span></div><div class="panel list oneline ${nw > 2 ? 'twoup' : ''}">${waiting}</div>` : ''}
        ${questsHtml()}
        ${!dense && G.contracts.length * 46 + below < 400 ? '<div class="listnote">Contracts pay less than a quarter of what the same men would win at the games. They teach a man almost nothing, tire him, and earn almost no fame. Men who are away miss any games held while they are gone.</div>' : ''}</div></div>
    <div><h2>${c ? 'The offer' : 'Contracts'}</h2><div class="pane" data-pane="offer">${c ? contractCard(c) : ''}</div></div>
  </div>`;
}

// A fighter's own journey, in his dossier: what you promised him, and where it is.
// Out in the province, a man's promised journey can be set out for from wherever it is named: the way is laid to the
// place, by the roads. (Nothing in the town: there is no column to send.)
function journeyGo(g, label) {
  if (!G.field || !g.quest || !QUESTS[g.quest.id] || g.away || typeof questMarkId !== 'function') return '';
  const id = questMarkId(g), st = siteById(id); if (!st) return '';
  return `<button class="mini primary jgo" data-act="questgo" data-v="${id}"${tip(`Sends the column to ${questWhere(g)}: ${wayTo(st.x, st.y)}. You can still steer away, or click somewhere else, to change course.`)}>${label || 'Set out'}</button>`;
}
function questBlock(g) {
  if (!g.quest || !QUESTS[g.quest.id]) return '';
  const Q = QUESTS[g.quest.id], waited = G.day - g.quest.since;
  return `<hr class="sep"><div${tip('quest')}><b class="gold">${Q.name}</b></div>
    <div style="font-size:13px">You gave him your word. The place is ${questWhere(g)}, out through the east gate; it is marked on the map of the province. Take the whole school there, and him with it.${g.quest.heard ? ' He has told you what is waiting there, so you know what it will take.' : ''}${waited >= 10 ? ` <span class="bad">He has waited ${waited} weeks.</span>` : ''}</div>${journeyGo(g, 'Set out for it') ? `<div class="row" style="margin-top:6px">${journeyGo(g, 'Set out for it')}</div>` : ''}`;
}

// What came of the outings that ended this morning.
function showReports() {
  if (!G.reports || !G.reports.length) return;
  G.reports.splice(0).forEach(r => showModal(`<h2>${r.title}</h2>${r.html}${okBtn()}`));
  SFX.ui('gate');
  save();
}

const bestBoutTeam = b => bestTeamOf(b);
// A line on how a bout went.
function boutResLine(r) {
  return `<b class="${r.win ? 'good' : 'bad'}">${r.win ? 'Won' : 'Lost'}</b>${r.purse ? ` &middot; <span class="gold num">+${r.purse}</span>` : ''}${r.fame ? ` &middot; <span class="num">+${r.fame} fame</span>` : ''}${r.bet ? ` &middot; <span class="num ${r.bet > 0 ? 'gold' : 'bad'}">wager ${r.bet > 0 ? '+' : '&minus;'}${Math.abs(r.bet)}</span>` : ''}`;
}
// What a card came to, in a few words.
function cardLine(s) {
  return `<b class="num">${s.w}</b> won, <b class="num">${s.l}</b> lost &middot; <span class="gold num">${s.purse + s.bet >= 0 ? '+' : '&minus;'}${Math.abs(s.purse + s.bet)}</span> denarii &middot; <span class="num">+${s.fame}</span> fame${s.dead ? ` &middot; <span class="bad">${s.dead} dead</span>` : ''}`;
}
// The last games, a line to a bout, and the ones before in a line each: as many as the room under the arena's picture
// holds without scrolling (seven lines; past seven bouts they stand two abreast). Who fought, who died and how the
// crowd took it are told when the mouse rests on a bout.
function lastGames() {
  const L = G.cardLog || []; if (!L.length) return '';
  const C = L[0], s = cardSum(C.rows), two = C.rows.length > 7, lines = two ? Math.ceil(C.rows.length / 2) : C.rows.length;
  const rows = C.rows.map(r => `<div class="lrow gres" style="cursor:default"${tip(`${r.t}, against ${r.house}.\n${r.men.join(', ')} fought it${r.dead.length ? `; ${r.dead.join(' and ')} died` : ''}${r.kills ? `; ${r.kills} slain` : ''}. The crowd ${r.exc > 55 ? 'roared' : r.exc > 30 ? 'was pleased' : 'was restless'}.`)}><div class="grow"><span class="t">${r.t}${r.death ? ' <span class="chip red">To the death</span>' : ''} <small class="inl">${two ? '' : `vs ${swatch(r.houseId)}${r.house} &middot; `}${r.men.join(', ')}${r.dead.length ? ` &middot; <span class="bad">${r.dead.join(' and ')} died</span>` : ''}</small></span></div><span class="end">${boutResLine(r)}</span></div>`).join('');
  const older = L.slice(1, 1 + clamp(7 - Math.max(1, lines), 0, 3)).map(c => `<div class="lrow gres old" style="cursor:default"><div class="grow"><span class="t">Week ${c.day} <small class="inl">${c.arena}</small></span></div><span class="end">${c.rows.length ? cardLine(cardSum(c.rows)) : '<span class="dim">' + (c.away ? 'the school was away' : 'no bout fought') + '</span>'}</span></div>`).join('');
  return `<div class="subhead"><span>The last games</span><small>week ${C.day} &middot; ${C.arena}${C.rows.length ? ` &middot; ${cardLine(s)}${C.passed ? ` &middot; ${C.passed} let pass` : ''}` : ''}</small></div><div class="panel list tight lastgames">
    ${C.rows.length ? `<div class="gresrows ${two ? 'two' : ''}">${rows}</div>` : `<div class="listnote">${C.away ? 'The school was on the road, and the games went on without it.' : 'You sent no one to the sand.'}</div>`}
    ${older}</div>`;
}
const might = g => Math.round(power(g));

function boutCard(b) {
  const them = boutEnemies(b).slice().sort((x, y) => power(y) - power(x)), one = them.length === 1 && !them[0].beast ? them[0] : null;
  const foes = them.map(e => e.beast
    ? `<div class="lrow foe" style="cursor:default"><div class="grow"><span class="t">${e.name}</span><small>a beast: it never yields, and never spares a man</small></div><span class="end num"${tip('power')}>${might(e)}</span></div>`
    : `<div class="lrow lud foe" style="cursor:default"${tip(`${e.name} carries ${abilitiesOf(e).map(a => a.name).join(', ') || 'no abilities'}.${e.traits.length ? '\n' + e.traits.map(t => TRAITS[t].name + ': ' + TRAITS[t].desc).join('\n') : ''}`)}>
        ${b.houseId || b.visitId ? `<canvas width="48" height="56" style="width:30px;height:35px" data-rportrait="${b.houseId || b.visitId}:${e.id}"></canvas>` : ''}
        <div class="grow"><span class="t">${e.name} ${styleMark(e)} <small class="inl">${RANKS[e.rank] ? RANKS[e.rank].name + ' &middot; ' : ''}${CLASSES[e.cls].name}${e.wins !== undefined ? ` &middot; ${e.wins}W ${e.losses}L` : ''}</small></span>
          <div class="l2"><span class="sks">${STATS.map(k => `<span class="sk">${ic(k)}<b class="num">${e.stats[k]}</b></span>`).join('')}</span><small class="notes">${rivalNote(e)}${vowNote(e)}</small></div></div>
        <span class="end num"${tip('power')}>${might(e)}</span></div>`).join('');
  let body;
  if (b.done) body = b.res ? `<div class="oddsbox foughtbox"><div>${boutResLine(b.res)}</div><small class="dim">${b.res.men.join(', ')} fought it${b.res.dead.length ? `; <span class="bad">${b.res.dead.join(' and ')} did not come back</span>` : ''}.</small></div>` : '<div class="dim">This bout has been fought.</div>';
  else {
    const picks = (ui.picks[b.id] || []).filter(id => byId(id) && boutFit(b, byId(id)));
    ui.picks[b.id] = picks;
    const avail = G.roster.filter(g => boutFit(b, g)).sort((x, y) => power(y) - power(x));
    const elsewhere = id => Object.keys(ui.picks).some(k => +k !== b.id && (ui.picks[k] || []).includes(id));
    const chips = avail.length
      ? avail.map(g => {
        const worn = g.hp < maxHp(g) * 0.7 || g.fatigue > 60;
        return `<span class="chip pick ${picks.includes(g.id) ? 'on' : ''} ${worn ? 'red' : ''}" data-act="pick" data-v="${b.id}" data-w="${g.id}"${tip(`${g.name}: might ${might(g)}. Health ${Math.round(g.hp)} of ${maxHp(g)}, fatigue ${Math.round(g.fatigue)}, morale ${Math.round(g.morale)}.${worn ? '\nHe is not at his best this week.' : ''}${elsewhere(g.id) ? '\nHe is already entered in another bout: choosing him here takes him out of that one.' : ''}`)}>${g.name} <span class="num">${might(g)}</span>${one ? edgeMark(g, one) : ''}${elsewhere(g.id) ? ' <small>busy</small>' : ''}</span>`;
      }).join('')
      : `<span class="dim">${b.defence ? `${G.title.name} cannot fight this week. If he does not fight, he loses the title.` : b.novice ? 'You have no Tiro or Gregarius fit to fight.' : b.style ? `You have no one fit who fights in the ${STAT_NAMES[b.style].toLowerCase()} style.` : 'No one is fit to fight.'}</span>`;
    const mine = picks.map(byId);
    const odds = winOdds(mine, boutEnemies(b));
    const ready = picks.length === b.size, best = bestBoutTeam(b), isBest = ready && best && Math.abs(best.p - odds.p) < 0.001;
    const wager = Math.min(ui.wagers[b.id] || 0, Math.max(0, G.denarii));
    const wopts = [0, 25, 50, 100, 250, 500].filter(w => w <= Math.max(0, G.denarii))
      .map(w => `<button class="mini ${w === wager ? 'on' : ''}" data-act="wagerset" data-v="${b.id}" data-w="${w}">${w || 'None'}</button>`).join('');
    const sums = `${mine.reduce((n, g) => n + might(g), 0)} against ${them.reduce((n, e) => n + might(e), 0)}`;
    const wk = (ui.wkind = ui.wkind || {})[b.id] || 'win', W = WAGER_KINDS[wk], wpay = Math.round(odds.pay * W.mult * 10) / 10;
    const kinds = Object.keys(WAGER_KINDS).map(k => `<button class="mini ${k === wk ? 'on' : ''}" data-act="wkind" data-v="${b.id}" data-w="${k}"${tip(WAGER_KINDS[k].what)}>${WAGER_KINDS[k].name}</button>`).join('');
    const sb = stakesBlock(b), armed = ui.stakeArm === b.id;
    // Whom to send, the men to choose from and 'Pick the best' are one run of chips; the chance is one line under it.
    const sendTip = b.defence ? 'Only the champion may answer.' : b.novice ? 'Send a Tiro or a Gregarius.' : b.style ? `Send a man who fights in the ${STAT_NAMES[b.style].toLowerCase()} style.` : `Send ${b.size === 1 ? 'one fighter' : b.size + ' fighters'}. The strongest are named first.`;
    body = `<div class="sendmen ${avail.length > 8 ? 'lots' : ''}"><span class="lbl"${tip(sendTip)}>Send ${b.size === 1 ? 'one' : b.size}</span>${chips}
        ${best ? `<button class="mini" data-act="bbest" data-v="${b.id}" ${isBest ? 'disabled' : ''}${tip('Picks the fit men who give the best chance in this bout. Key: B')}>${isBest ? 'Best chosen' : `Pick the best &middot; ${asPct(best.p)}`}</button>` : ''}</div>
      ${ready ? `<div class="oddsline"${tip('The bookmakers\' estimate, from each side\'s might and whose style beats whose. It does not decide the fight.')}><span>Chance of victory <b class="num ${odds.p >= 0.5 ? 'good' : 'bad'}">${asPct(odds.p)}</b> <span class="dim">might ${sums}</span></span>${oddsBar(odds.p)}</div>`
        : `<div class="oddsline dim">${avail.length < b.size ? `It needs ${b.size}, and only ${avail.length} ${avail.length === 1 ? 'is' : 'are'} fit to fight.` : `Choose ${b.size - picks.length} more.`}</div>`}
      <div class="wagerrow"><span class="lbl"${tip('wager')}>Wager</span><div class="acts mini">${wopts}</div><div class="acts mini kinds"${tip('What you are betting will happen. The harder it is, the more it pays.')}>${kinds}</div></div>
      <div class="row fightrow"><button class="primary" data-act="fight" data-v="${b.id}" ${ready ? '' : 'disabled'}${tip('Key: Enter')}>To the sand</button>
        ${sb ? '' : `<button class="mini ${armed ? 'primary' : ''}" data-act="stakes" data-v="${b.id}"${tip('Offer to fight it sine missione, to the death: the purse rises by 30% and the fame by 40%, and a man who falls will not be spared, yours or theirs. It cannot be taken back, and the other house will remember it.')}>${armed ? 'Sure? To the death' : 'Raise the stakes'}</button>`}
        <small class="wagernote dim">${ready ? (wager ? `pays <b class="gold num">${Math.round(wager * wpay)}</b> at x${wpay} ${wk === 'win' ? 'if you win' : wk === 'clean' ? 'if you win barely touched' : `if you win inside ${SWIFT_TIME} seconds`}` : `the bookmakers pay x${wpay} on you${wk === 'win' ? '' : ', ' + W.name.toLowerCase()}`) : ''}</small></div>`;
  }
  const H = b.houseId && houseOf(b.houseId), above = H && H.prestige > G.fame;
  // What is particular to this bout, if anything is: said once, on the line with the warnings.
  const cond = b.style ? `${STAT_NAMES[b.style].toLowerCase()} fighters only` : b.captive ? 'they have nothing left to lose' : b.defence ? `${G.title ? G.title.name : 'your man'}'s title is staked` : b.title ? 'beat him and the title is yours' : b.novice ? 'a Tiro or a Gregarius only' : b.grudge ? 'win or lose, the feud cools' : b.called ? 'you challenged them: be sure to send a man' : H && H.grudge >= 25 ? feudWord(H.grudge).toLowerCase() + ' between you' : '';
  const warns = [b.death ? `<span>${b.funeral ? 'Funeral games: ' : b.captive ? 'The triumph: ' : b.raised ? 'At your asking: ' : ''}Sine missione &mdash; to the death</span>` : '', b.hunt ? '<span>Beasts give no quarter</span>' : '',
    b.final ? `<span${tip(`Win, and you win the campaign. Lose, and you lose ${FINAL_LOSS} fame and cannot try again for ${FINAL_WAIT} weeks. Do not try it before the school is ready.`)}>Lose before the Emperor: ${FINAL_LOSS} fame gone, no summons for ${FINAL_WAIT} weeks</span>` : ''].filter(Boolean).join('');
  // The card is read whole in the room under the arena's picture: the purse and the fame stand in its heading, and
  // nothing in it takes two lines that can be said in one.
  return `<div class="panel bout ${b.done ? 'done' : ''} ${them.length > 2 || (b.death && them.length > 1) ? 'many' : ''}">
    <h3><span class="bt"${tip('bout')}>${boutTitle(b)} <small>vs ${swatch(b.houseId || b.visitId)}${b.house}</small></span>
      <span class="stakes"><span${tip('purse')}>purse <b class="num gold">${b.purse}</b></span><span${tip(`Fame if you win. The more excited the crowd, the more it is${above ? ', and this house stands above yours: beating it earns more' : ''}.`)}>fame <b class="num">+${b.fame}</b>${above ? '<i class="gold">&#9650;</i>' : ''}</span></span></h3>
    ${warns || cond ? `<div class="death boutnote">${warns}${cond ? `<small>${cond}</small>` : ''}</div>` : ''}
    <div class="list foelist ${them.length > 2 ? 'tight3' : ''} ${them.length > 1 ? 'grid2' : ''}">${foes}</div>
    ${body}
  </div>`;
}


function viewArena() {
  const t = tier(), dg = daysToGames();
  const road = `<div class="strip"${tip('fame')}>${TIERS.map((x, i) => `<span class="${i === t ? 'cur' : i < t ? 'past' : ''}">${x.name} <b class="num">${x.fame}</b></span>`).join('&rsaquo;')}</div>`;      // (the Emperor's Games, the last step, are named in the heading over it: with them the strip ran to a second line)
  if (!G.bouts) {
    // between games: who will be ready when they come, each man a chip that says what is wrong with him if anything is
    let fitN = 0;
    const ready = G.roster.map(g => {
      const J = jobOf(g), back = J ? J.end - G.day : 0;
      const [word, cls, short] = J ? (back <= dg ? [`away, back in ${back} week${back === 1 ? '' : 's'}`, 'gold', `back in ${back}`] : ['away over the games', 'bad', 'away'])
        : g.injury > dg ? [`injured: ${g.injury} weeks, he will miss them`, 'bad', `injured ${g.injury}d`] : g.injury > 0 ? [`injured: ${g.injury} week${g.injury === 1 ? '' : 's'}, healed in time`, 'gold', `mending ${g.injury}d`]
        : g.fatigue > 60 ? ['tired: rest him before the games', 'bad', 'tired'] : g.hp < maxHp(g) * 0.7 ? ['hurt: rest will mend him', 'gold', 'hurt'] : ['ready', 'good', ''];
      if (cls !== 'bad') fitN++;
      return `<span class="chip rdy ${cls}"${tip(`${g.name}, ${CLASSES[g.cls].name}, might ${might(g)}: ${word}.`)}>${g.name} <span class="num">${might(g)}</span>${short ? ` <small>${short}</small>` : ''}</span>`;
    }).join('');
    const shut = arenaShut(), soon = !shut && !!shutSpan(G.day + 1);
    return `<div class="fill even">
    <div><h2>${shut ? 'The arena is shut' : 'The arena is quiet'} <small>${shut ? `it opens in ${arenaOpens() - G.day} week${arenaOpens() - G.day === 1 ? '' : 's'}` : `the next games are in ${dg} week${dg === 1 ? '' : 's'}`}</small></h2><div class="pane" data-pane="quiet">
      <div class="quietnote">${shut ? `A greater arena is being built, and the first games after the gates open are in <b>${dg}</b> weeks. Until then there are no purses to be won here: train your men, hire them out, or take them out by the east gate.` : `Train, rest and arm your fighters until then.${soon ? ' From next week the arena is shut for thirty weeks, while a greater one is built.' : ''}`}</div>
      <div class="subhead"><span>Who will be ready</span><small>${G.roster.length ? `${fitN} of ${G.roster.length}, as things stand` : ''}</small></div>
      <div class="readymen">${ready || '<span class="dim">You have no fighters.</span>'}</div>${lastGames()}</div></div>
    <div><h2>The road to Rome <small${tip('Fame opens greater arenas, with richer purses and deadlier opponents. The fame of a bout grows with the excitement of the crowd, and beating a house that stands above you earns more.')}>fame <b class="num">${G.fame}</b> &middot; ${G.fame < FINAL_FAME ? `the Emperor summons at ${FINAL_FAME}` : '<span class="gold">the Emperor summons you</span>'}</small></h2><div class="pane" data-pane="road">${road}${festivalNote()}${arenaStandings()}</div></div>
  </div>`;
  }
  const items = (G.tourney ? [{ id: 'lists' }] : []).concat(G.bouts);
  let cur = keepSel('bsel', items);
  if (cur && cur.done && G.bouts.some(b => !b.done)) { cur = G.bouts.find(b => !b.done); ui.bsel = cur.id; }   // move on to the next bout still to fight
  const rows = items.map(b => {
    if (b.id === 'lists') return lrow('bsel', 'lists', `<div class="grow"><span class="t gold">The lists</span><small>${FESTIVALS.tourney.name} &middot; eight fighters, three rounds</small></div>`);
    const bt = b.done ? null : bestBoutTeam(b), chosen = (ui.picks[b.id] || []).map(byId).filter(Boolean);
    return lrow('bsel', b.id, `<div class="grow"><span class="t ${b.title ? 'gold' : ''}">${boutTitle(b)}${b.death || b.hunt ? ' <span class="chip red">To the death</span>' : ''}${b.fest ? ` <span class="chip gold"${tip('One of the festival\'s own bouts: winning it counts towards the festival crown.')}>Festival</span>` : ''}</span>
        <small>vs ${swatch(b.houseId || b.visitId)}${b.house} &middot; might ${boutEnemies(b).map(might).join(' + ')}${chosen.length ? ` &middot; <span class="gold">${namesOf(chosen)}</span>` : ''}</small></div>
        ${b.done ? '' : `<div class="bestodds"${tip(bt ? `The best you could send: ${namesOf(bt.men)}.` : 'You have too few men fit to fight this.')}>${bt ? `${oddsBar(bt.p)}<small>at best ${asPct(bt.p)}</small>` : '<small class="bad">too few fit</small>'}</div>`}
        <span class="end">${b.done ? (b.res ? boutResLine(b.res) : '<span class="dim">fought</span>') : `<b class="gold num">${b.purse}</b> <span class="num dim">+${b.fame}</span>`}</span>`, b.done ? 'done' : '');
  }).join('');
  const left = G.bouts.filter(b => !b.done), fit = G.roster.filter(canFight).length, purse = left.reduce((n, b) => n + b.purse, 0);
  const fought = G.bouts.filter(b => b.res).map(b => b.res), CP = left.length ? cardPlan() : null;
  const planned = CP ? Object.keys(CP.plan) : [], same = CP && left.every(b => (CP.plan[b.id] || []).slice().sort().join() === (ui.picks[b.id] || []).slice().sort().join());
  const anyPick = left.some(b => (ui.picks[b.id] || []).length);
  // What else is true of the day (a run of wins, the title, a bout sold, what it has come to so far): a line under the
  // heading, and only when there is something to put in it.
  const more = `${(G.streak || 0) >= 2 ? `<span class="gold"${tip(`A run of victories draws the crowd: each win in a row adds 2% to the fame of the next, up to 20%. A defeat ends it. Your longest run is ${G.bestStreak || 0}.`)}><b class="num">${G.streak}</b> won running &middot; +${Math.round(streakBonus() * 100)}% fame</span>` : ''}
${titleYours() ? `<span class="gold"${tip('Your man holds the championship. While he does, every victory of the school earns 10% more fame, and a challenger comes for the title each games week. If he does not fight, he loses it.')}>${G.title.name} is champion</span>` : ''}
${G.fix ? '<span class="bad"><b>You have agreed to lose your next bout.</b></span>' : ''}${fought.length ? `<span${tip('This week\'s total so far: money from purses and wagers, and fame won.')}>so far ${cardLine(cardSum(fought))}</span>` : ''}`.trim();
  return `<div class="fill even">
    <div><div class="schoolbar phead"><h2>This week's games</h2><div class="tally">
        <span class="${left.length ? 'gold' : ''}"><b class="num">${left.length}</b> to fight</span>
        <span class="${fit ? '' : 'bad'}"${tip('A man fights once a week. Whoever has fought, is hurt or is away cannot be sent.')}><b class="num">${fit}</b> fit</span>
        ${left.length ? `<span${tip('purse')}>purses <b class="num">${purse}</b></span>` : '<span>the games are done</span>'}</div>
        ${left.length > 1 ? `<div class="acts mini"><button class="mini" data-act="bfill" ${planned.length && !same ? '' : 'disabled'}${tip(planned.length ? `Enters men in ${planned.length === left.length ? 'every bout' : planned.length + ' of the ' + left.length + ' bouts'} at once. The hardest bouts get the best men, and nobody is entered twice.${CP.skipped.length ? '\nA bout your best men would probably lose is left empty for you to decide.' : ''} Key: F` : 'There is no bout here that your men have a fair chance of winning.')}>${same && planned.length ? 'Card filled' : 'Fill the card'}</button>${anyPick ? `<button class="mini" data-act="bclear"${tip('Take every man off the card and start again.')}>Clear</button>` : ''}</div>` : ''}</div>
      ${more ? `<div class="daymore">${more}</div>` : ''}
      <div class="pane" data-pane="bouts"><div class="panel list ${items.length > 6 ? 'longcard oneline' : items.length > 5 ? 'longcard' : ''}">${rows}</div></div></div>
    <div><div class="pane" data-pane="bout">${festivalNote(true)}${cur ? (cur.id === 'lists' ? tourneyPanel() : boutCard(cur)) : ''}</div></div>
  </div>`;
}

// The school's record, who holds the title, and the best in the province.
function arenaStandings() {
  const T = G.title, holder = titleHolder(), W = G.tally.wins, L = G.tally.losses;
  const ranks = arenaRanks(7).map((x, n) => `<div class="rankrow ${x.h === null ? 'yours' : ''}"><b class="num">${n + 1}</b><span class="nm">${x.h === null ? '' : swatch(x.h)}${x.g.name}${holder === x.g ? ` <span class="chip gold"${tip('He holds the championship of the arena.')}>Champion</span>` : ''}</span><small>${x.h === null ? 'yours' : houseDef(x.h).name}</small><small class="num">${x.g.wins || 0}W ${x.g.losses || 0}L</small><b class="num"${tip('power')}>${might(x.g)}</b></div>`).join('');
  return `<div class="panel standings"><div class="kvs three">
      <div><span>Record</span><b class="num">${W}&ndash;${L}</b><small${tip(`Festival crowns held by the house: ${Object.keys(G.trophies || {}).map(k => `${FESTIVALS[k].name} \u00d7${G.trophies[k]}`).join(', ') || 'none yet'}. Each adds 2% to the fame of every bout, up to 20%.`)}>${W + L ? Math.round(W / (W + L) * 100) + '%' + (trophies() ? '' : ' won') : 'no bout fought yet'}${trophies() ? ` &middot; <i class="gold" style="font-style:normal">${trophies()} crown${trophies() === 1 ? '' : 's'}</i>` : ''}</small></div>
      <div${tip('Each win in a row adds 2% to the fame of the next, up to 20%. A defeat ends the run.')}><span>Won running</span><b class="num ${(G.streak || 0) >= 2 ? 'gold' : ''}">${G.streak || 0}</b><small>longest ${G.bestStreak || 0}</small></div>
      <div${tip('From the second arena up there is a champion. Beat him in the title bout and your man holds it: 10% more fame for every victory, and a challenger to face each games week.')}><span>Champion</span><b class="${T && T.house === null ? 'gold' : ''}" style="font-size:15px">${holder ? holder.name : '&mdash;'}</b><small>${!holder ? (tier() < 1 ? 'the pits crown no one' : 'the title stands empty') : T.house === null ? `yours &middot; ${T.defences} defence${T.defences === 1 ? '' : 's'}` : houseDef(T.house).name}</small></div>
    </div>
    <div class="sendhead"><span>The best in the province</span></div><div class="ranks">${ranks}</div></div>`;
}

// What the dealer is asking against what the man is worth: only a scout can tell you.
function dealOf(m) {
  const r = m.price / Math.max(1, value(m) + (m.gear && m.gear.weapon ? itemPrice(m.gear.weapon) * 0.6 : 0));
  return r < 1.07 ? ['good', 'Fair price', 'Your scout says the dealer is asking little more than he is worth.'] : r > 1.17 ? ['bad', 'Dear', 'Your scout says the dealer is asking well over what he is worth.'] : null;
}
// Why he cannot be bought, or nothing.
// How he would sit among the men you have.
function fitNotes(m) {
  const mine = G.roster, out = [], st = styleOf(m);
  if (!mine.length) return ['He would be your first fighter.'];
  const weaker = mine.filter(g => rating(g) < rating(m)).length;
  out.push(weaker === mine.length ? '<b class="good">Stronger than every man you have.</b>' : weaker ? `Stronger than ${weaker} of your ${mine.length}.` : `Weaker than every man you have${mine.length === 1 ? '' : ' this week'}.`);
  const same = mine.filter(g => g.cls === m.cls).length;
  out.push(same ? `You have ${same} ${CLASSES[m.cls].name}${same === 1 ? '' : ' fighters'} already.` : `<b class="good">Your first ${CLASSES[m.cls].name}.</b>`);
  if (st) {
    const n = mine.filter(g => styleOf(g) === st).length, by = mine.filter(g => styleOf(g) === STYLE_LOSES[st]).length;
    out.push(n ? `${n} of your men ${n === 1 ? 'fights' : 'fight'} in the ${STAT_NAMES[st].toLowerCase()} style too.` : `<b class="good">No one of yours fights in the ${STAT_NAMES[st].toLowerCase()} style</b>: he would answer ${STAT_NAMES[STYLE_BEATS[st]].toLowerCase()} fighters${by ? '' : ', whom nobody of yours beats'}.`);
  }
  return out;
}

function viewMarket() {
  const A = G.auction && !G.auction.won ? G.auction : null, lot = A && !A.done ? A.g : null;
  const g = keepSel('msel', (lot ? [lot] : []).concat(G.market)), scout = staffLvl('scout'), dg = daysToMarket(), free = capacity() - G.roster.length;
  const bgChip = m => m.bg && BACKGROUNDS[m.bg] && BACKGROUNDS[m.bg].name ? `<span class="chip"${tip(BACKGROUNDS[m.bg].desc)}>${BACKGROUNDS[m.bg].name}</span>` : '';
  const skills = m => STATS.map(k => `<span class="sk"${tip(`${STAT_NAMES[k]} ${m.stats[k]}`)}>${ic(k)}<b class="num">${m.stats[k]}</b></span>`).join('');
  const rows = G.market.map(m => {
    const deal = scout ? dealOf(m) : null, why = buyBlock(m);
    return lrow('msel', m.id, `<canvas width="48" height="56" style="width:34px;height:40px" data-mportrait="${m.id}"></canvas>
      <div class="grow"><span class="t">${m.name} ${styleMark(m)} <small class="inl">${CLASSES[m.cls].name} of ${m.origin}</small></span>
        <div class="l2"><span class="sks"${tip('rating')}><b class="num pw"><span class="sr">power </span>${rating(m)}</b>${skills(m)}</span>${bgChip(m)}${m.held ? `<span class="chip gold"${tip('You have paid the dealer to keep him for you past the next market week.')}>Held</span>` : m.kept ? `<span class="chip gold"${tip('Kept back for you from the last market. He goes at the next games if you do not buy him.')}>Kept for you</span>` : ''}${m.ordered ? `<span class="chip gold"${tip('The kind of man you sent the dealer for.')}>Sent for</span>` : ''}${m.levy ? `<span class="chip gold"${tip('Taken out of a file of prisoners at a word from the Magistrate, and priced at half. He goes on the next market week.')}>From the Magistrate</span>` : ''}${m.spoils ? `<span class="chip gold"${tip('Brought home in the general\'s train and sold off after his triumph: a fifth under the usual price.')}>Spoils</span>` : ''}${scout ? `<span class="chip gold"${tip('talent')}>Potential ${potential(m)}</span>` : ''}${m.gear && m.gear.weapon ? `<span class="chip"${tip('He comes with his own weapon, and it is in the price.')}>Armed</span>` : ''}${m.traits.map(t => `<span class="chip ${TRAITS[t].good ? '' : 'red'}"${tip(TRAITS[t].desc)}>${TRAITS[t].name}</span>`).join('')}${deal ? `<span class="chip ${deal[0] === 'good' ? 'gold' : 'red'}"${tip(deal[2])}>${deal[1]}</span>` : ''}</div></div>
      <span class="end price"${why ? tip(why) : ''}><b class="num ${why ? 'bad' : 'gold'}"><span class="sr">price </span>${m.price}</b><small>${Math.round(m.price / rating(m))} a point</small></span>`, 'lud');
  }).join('') || '<div class="listnote">The dealer has nothing left until the next market week.</div>';
  const lotRow = lot ? lrow('msel', lot.id, `<canvas width="48" height="56" style="width:34px;height:40px" data-mportrait="${lot.id}"></canvas>
      <div class="grow"><span class="t gold">${lot.name} ${styleMark(lot)} <small class="inl">${CLASSES[lot.cls].name} of ${lot.origin}</small></span>
        <div class="l2"><span class="sks"><b class="num pw"><span class="sr">power </span>${rating(lot)}</b>${skills(lot)}</span><span class="chip gold">The prize lot</span>${bgChip(lot)}</div></div>
      <span class="end price"><b class="num gold">bid</b><small>against ${houseDef(A.h).name}</small></span>`, 'lud lot') : '';
  const lotNote = A && A.done ? `<div class="listnote bad">${A.g.name}, the prize lot, went to ${houseDef(A.h).name} for ${A.cap}. You bid ${A.bid}.</div>` : '';
  const orders = `<div class="orderrow"><span class="lbl"${tip(`Pay the dealer ${orderCost()} denarii and the first man at the next market will be of the kind you name, and a little better than most. The money is spent whether or not you buy him.`)}>Send for a</span>${G.marketOrder ? `<b class="gold">${CLASSES[G.marketOrder].name}</b> <small class="dim">at the next market</small>` : Object.keys(CLASSES).map(k => `<button class="mini" data-act="morder" data-v="${k}" ${G.denarii < orderCost() ? 'disabled' : ''}>${CLASSES[k].name}</button>`).join('') + `<small class="dim num">${orderCost()}</small>`}</div>`;
  const many = G.roster.length > 6;            // a full barracks is listed three abreast (four past twelve men), by name, with the rest on the tip
  // The stall is read whole: when two lines a man would not fit the room left over the men you might sell, each takes one
  // line of it (his marks are on his card beside it).
  const sellRows = Math.ceil(G.roster.length / (G.roster.length > 12 ? 4 : many ? 3 : 2)), dense = (G.market.length + (lot ? 1 : 0)) * 40 > 445 - (sellRows ? 34 + sellRows * 24 : 0);
  const mine = G.roster.map(r => {
    const armed = ui.sellArm === r.id, what = `${CLASSES[r.cls].name}, power ${rating(r)}, ${r.wins}W ${r.losses}L. Worth about ${value(r)}; the dealer pays ${dealer() >= 15 ? '60% of that' : 'half'}.`;
    return many
      ? `<div class="lrow" style="cursor:default"${tip(what)}><div class="grow"><span class="t">${r.name} ${styleMark(r)}</span></div>
          ${r.away ? '<span class="end dim">away</span>' : `<button class="mini ${armed ? 'primary' : ''}" data-act="msell" data-v="${r.id}">${armed ? 'Sure?' : 'Sell'} ${sellPrice(r)}</button>`}</div>`
      : prow(`<div class="grow"><span class="t">${r.name} ${styleMark(r)} <small class="inl">${CLASSES[r.cls].name} &middot; power ${rating(r)} &middot; ${r.wins}W ${r.losses}L</small></span></div>
      ${r.away ? '<span class="end dim">away</span>' : `<button class="mini ${armed ? 'primary' : ''}" data-act="msell" data-v="${r.id}"${tip('sell')}>${armed ? 'Sure? Sell' : 'Sell'} &mdash; ${sellPrice(r)}</button>`}`);
  }).join('');
  const rtab = RTABS.some(t => t[0] === ui.rtab) ? ui.rtab : 'stats';
  const why = g ? buyBlock(g) : '', side = mine && ui.mside === 'sell' ? 'sell' : 'buy';
  const card = g ? `<div class="panel dossier">
      <div class="dhead">
        <canvas class="portrait" width="96" height="112" data-mportrait="${g.id}"></canvas>
        <div style="flex:1"><h2>${g.name}</h2>
          <div>${CLASSES[g.cls].name} of ${g.origin}</div>
          <div>${ratingLine(g, !scout && !g.tried)} &middot; ${styleMark(g)}</div>
          <div class="num dim" style="font-size:13px">health ${maxHp(g)}${g.gear && g.gear.weapon ? ' &middot; comes with ' + itemTag(g.gear.weapon) : ''}</div>
          ${g === lot ? `<div class="bidrow"><span class="lbl"${tip(`An auction, against ${houseDef(A.h).lanista} of ${houseDef(A.h).name}. You make one bid. If it is higher than their limit, he is yours at your price. If it is lower, he goes to them, and you will meet him in the arena. Nobody knows their limit: somewhere between his value and one and a half times it.`)}>One bid</span>${auctionBids(A).map((b, n) => { const no = auctionBlock(b), armed = ui.bidArm === b; return `<button class="${armed ? 'primary' : ''}" data-act="mbid" data-v="${b}" ${no ? 'disabled' : ''}${tip(no || ['About his value: rarely enough.', 'A quarter over his value: enough more often than not.', 'One and a half times his value: nobody will bid higher.'][n])}>${armed ? 'Sure? ' : ''}${b}</button>`; }).join('')}</div>
            <small class="dim">Worth about ${A.worth}. ${houseDef(A.h).name} wants him too.${dealer() >= 15 ? ` <span class="gold">The dealer, behind his hand: they will not go much past ${Math.round(A.cap / 25) * 25}.</span>` : ''}</small>`
          : `<div class="buyrow"><button class="primary" data-act="buy" data-v="${g.id}" ${why ? 'disabled' : ''}${tip('Buy him and put him in a cell. Key: B')}>Buy &mdash; ${g.price} denarii</button>
            <button class="mini" data-act="mhaggle" data-v="${g.id}" ${g.haggled ? 'disabled' : ''}${tip(g.haggled ? 'You have already haggled over his price.' : `One try per man. There is about a ${Math.round(haggleChance() * 100)}% chance the price drops by 15%; otherwise it rises by 5%. A scout and the Guild's favour improve the chance.`)}>Haggle</button>
            <button class="mini" data-act="mhold" data-v="${g.id}" ${g.held || g.kept || G.denarii < holdCost(g) ? 'disabled' : ''}${tip(g.held ? 'He is being held for you.' : g.kept ? 'He has been kept back once already.' : `Pay ${holdCost(g)} now, taken off his price, and the dealer keeps him for you through the next market. The deposit is lost if you never buy him.`)}>${g.held ? 'Held' : `Hold &mdash; ${holdCost(g)}`}</button>
            ${scout ? '' : `<button class="mini" data-act="mtry" data-v="${g.id}" ${g.tried || G.denarii < tryCost() ? 'disabled' : ''}${tip(g.tried ? 'He has been tried: his stars are shown below.' : `Pay ${tryCost()} for a trial bout against the dealer's man while your doctore watches. It shows how fast he will learn each skill, which you cannot otherwise see without a scout.`)}>${g.tried ? 'Tried' : `Try him &mdash; ${tryCost()}`}</button>`}
            <small class="${why ? 'bad' : 'dim'}">${why || `Leaves you ${G.denarii - g.price}.`}</small></div>`}
          ${(m => (m && m.id === g.id ? `<div class="dealmsg ${m.ok ? '' : 'bad'}">${m.text}</div>` : ''))(saidThisWeek('mktMsg'))}
        </div>
      </div>
      <div class="subtabs">${RTABS.map(([k, n]) => `<button class="${rtab === k ? 'on' : ''}" data-act="rtab" data-v="${k}">${n}</button>`).join('')}</div>
      <div class="dbody" data-pane="recruit-${rtab}">
        ${rtab === 'traits' ? `${g.bg && BACKGROUNDS[g.bg] && BACKGROUNDS[g.bg].name ? `<div style="font-size:13px;margin-bottom:4px"><b>${BACKGROUNDS[g.bg].name}.</b> ${BACKGROUNDS[g.bg].desc}</div>` : ''}${traitList(g)}<hr class="sep"><div class="dim" style="font-size:13px">${CLASSES[g.cls].desc}</div>`
          : rtab === 'abil' ? `<div style="font-size:13px">${abilitiesKnown(g).length ? `Knows ${abilitiesKnown(g).map(a => `<b${tip(a.desc)}>${a.name}</b>`).join(', ')}.` : 'Knows no abilities yet: a skill at 5 teaches the first.'}</div>
            <div class="dim" style="font-size:13px;margin-top:4px">${STATS.map(k => (a => a ? `${STAT_NAMES[k]} ${a.at} teaches <b${tip(a.desc)}>${a.name}</b>` : '')(abilityNext(g, k))).filter(Boolean).join(' &middot; ')}</div>`
          : `<div class="today"><span class="lbl">In your school</span><div>${fitNotes(g).join(' ')}${g.wins ? ` He has fought ${g.wins + g.losses} times and won ${g.wins}.` : ''}</div></div>
        ${statRows(g, !scout && !g.tried)}
        ${scout || g.tried ? '' : `<div class="dim" style="font-size:12px;margin-top:2px"${tip('You cannot judge how fast he will learn without a scout, unless you pay to have him tried.')}>The stars are hidden: it takes a scout, or a paid trial, to see how fast he will learn.</div>`}`}
      </div>
    </div>` : '';
  return `<div class="fill even">
    <div><h2>The slave market <small>${G.market.length} for sale</small></h2>
      <div class="daymore mkt">
        <span class="${free > 0 ? '' : 'bad'}"${tip('Each man needs a cell. Each improvement to the barracks adds two: improve them at the Ludus (press The school there).')}><b class="num">${Math.max(0, free)}</b> cell${free === 1 ? '' : 's'} free</span>
        <span${tip('denarii')}>purse <b class="num">${G.denarii}</b></span>
        <span${tip('The dealer brings new men every market week (every fifth week), and takes away whoever was not sold.')}>fresh stock ${dg === 0 ? '<b>this week</b>' : `in <b class="num">${dg}</b> week${dg === 1 ? '' : 's'}`}</span>
        <span class="${dealer() >= 3 ? 'gold' : ''}"${tip(`Your standing with the dealer: ${dealer()}. Each man you buy from him counts 2, and each man you sell him counts 1.\nKnown to him (3): haggling goes your way more often.\nA good customer (8): he brings one more man to every market.\nAn old friend (15): he pays 60% of a man\'s value instead of half, and tells you the other house\'s limit in an auction.${dealerNext(dealer()) ? `\n${dealerNext(dealer())} more to the next.` : ''}`)}>the dealer: <b>${dealerWord(dealer()).toLowerCase()}</b></span>
        <span class="${scout ? 'gold' : ''}"${tip(scout ? 'Your scout shows each man\'s potential and whether the price is fair.' : TIPS.hidden)}>${scout ? 'scout at your side' : 'no scout: talent hidden'}</span></div>
      ${mine ? paneTabs('mside', [['buy', 'For sale', G.market.length + (lot ? 1 : 0)], ['sell', 'Your men', G.roster.length, 'What the dealer would pay for each of your men.']]) : ''}
      <div class="pane" data-pane="market">${side === 'sell' ? `<div data-pg="sellmen" data-pg-name="your men" class="panel list tight sellmen ${G.roster.length > 12 ? 'fourup' : many ? 'threeup' : 'twoup'}">${mine}</div>`
        : `<div class="panel list ${dense ? 'dense' : ''}" data-pg="market" data-pg-name="the men for sale">${lotRow}${rows}</div>${lotNote}${orders}`}</div></div>
    <div class="mancol">${card}</div>
  </div>`;
}

// Where morale settles on these rations, with the cook and the Temple counted in.
const moraleAt = i => Math.min(100, moraleBase(i));
const grade = (n, of) => `<span class="pips" role="img" aria-label="${n} of ${of || 3}">${'●'.repeat(n)}${'○'.repeat(Math.max(0, (of || 3) - n))}</span>`;

// The buildings of the school itself are improved at the school; the rest belong to the house.
const SCHOOL_FACS = ['barracks', 'ground', 'infirmary', 'baths', 'stables', 'eagle'];
// What must stand before a thing can be built: the eagle is kept in a mews at the stables.
function facTile(k) {
  const f = FACILITIES[k], l = G.fac[k] || 0, cost = FAC_COST[l], need = facNeed(k), verb = k === 'eagle' ? (l ? 'Train' : 'Buy') : 'Improve';
  return `<div class="htile"${tip(`${f.desc}\nNow: ${f.effect(l)}.${l < facMax(k) ? `\nNext: ${f.effect(l + 1)}.` : ''}${need ? '\n' + need : ''}`)}><div class="hh"><b>${f.name}</b>${grade(l, facMax(k))}</div>
      <small>${f.effect(l)}.</small>
      ${l < facMax(k) ? `<button class="mini" data-act="build" data-v="${k}" ${G.denarii < cost || need ? 'disabled' : ''}>${verb} &mdash; ${cost}</button>` : `<span class="done">${k === 'eagle' ? 'Fully trained' : 'Fully built'}</span>`}</div>`;
}
// A post in the household: who holds it, with what he may be raised to, or the empty post and how to fill it.
function staffTile(k) {
  const r = STAFF_ROLES[k], st = G.staff[k], armed = ui.fireArm === k, offers = G.hires.filter(h => h.role === k).length;
  const face = `<canvas class="portrait" width="48" height="46" data-folk="post:${k}"></canvas>`;      // whoever holds it, or the wall where he would stand
  return st
    ? `<div class="htile faced"${tip(`${r.desc(st.skill)}\n${st.name}, ${STAFF_GRADES[st.skill].toLowerCase()}, has held the post for ${servedDays(st)} week${servedDays(st) === 1 ? '' : 's'}.`)}>${face}<div class="hh"><b>${r.name}</b></div><div class="hsub"><b>${st.name}</b>${grade(st.skill, staffMax(k))}</div>
        <small class="num">${st.wage ? st.wage + ' a week' : 'no wage'}</small>
        <div class="hbtns">${st.skill < staffMax(k) ? `<button class="mini ${raiseBlock(k) ? '' : 'primary'}" data-act="raise" data-v="${k}" ${raiseBlock(k) ? 'disabled' : ''}${tip(`Raise him to ${STAFF_GRADES[st.skill + 1].toLowerCase()}: ${r.desc(st.skill + 1)}\nIt costs less than hiring a new man of that grade${st.wage ? `, and his wage goes to ${1 + 2 * (st.skill + 1)} a week` : ''}. A man must have served ${raiseDays(st)} weeks first.${raiseBlock(k) ? '\n' + raiseBlock(k) : ''}`)}>Raise &mdash; ${raiseCost(st)}</button>` : ''}<button class="mini ${armed ? 'primary' : ''}" data-act="fire" data-v="${k}"${tip('Dismissing him saves his wage, but the fee you paid is gone and the post stands empty.')}>${armed ? 'Sure?' : 'Dismiss'}</button></div></div>`
    : `<div class="htile vacant faced"${tip(`A journeyman would give: ${r.desc(1)}`)}>${face}<div class="hh"><b>${r.name}</b></div>
        <small>${offers ? `<span class="gold">${LUDUS_POSTS.includes(k) ? 'One is at the gate.' : 'One in the hall.'}</span> ` : ''}${r.desc(1)}</small>
        ${offers ? '' : `<div class="hbtns"><button class="mini" data-act="seek" data-v="${k}" ${seekBlock(k) ? 'disabled' : ''}${tip(`Pay to send for one: a ${r.name.toLowerCase()} will be ${LUDUS_POSTS.includes(k) ? 'at the gate of the school' : 'in the hall'} on the next market week, and he will be as good as this town can offer. The money is spent whether or not you hire him. You can only send for one man at a time.${seekBlock(k) ? '\n' + seekBlock(k) : ''}`)}>${G.hireOrder === k ? 'Sent for' : `Send for one &mdash; ${seekCost()}`}</button></div>`}</div>`;
}
// A man looking for a place: what he would give, against whoever holds the post now.
function hireTile(h) {
  const cur = G.staff[h.role], better = cur && h.skill > cur.skill, worse = cur && h.skill < cur.skill, dw = cur ? h.wage - cur.wage : h.wage;
  const note = cur ? `${better ? 'Better' : worse ? 'Worse' : 'No better'} than ${cur.name}, your ${STAFF_GRADES[cur.skill].toLowerCase()}; wages ${dw > 0 ? 'rise by ' + dw : dw < 0 ? 'fall by ' + -dw : 'stay the same'}.` : 'Fills an empty post.';
  return `<div class="htile hire faced"${tip(`${STAFF_ROLES[h.role].desc(h.skill)}\n${note}`)}><canvas class="portrait" width="48" height="46" data-folk="hire:${h.id}"></canvas><div class="hh"><b>${STAFF_ROLES[h.role].name}</b>${grade(h.skill)}<span class="end num dim">${h.wage} a week</span></div>
    <small><b>${h.name}</b>${h.sought ? ', who came because you sent for him' : ''}. <span class="${cur ? (better ? 'good' : worse ? 'bad' : '') : 'good'}">${note}</span></small>
    <button class="mini ${worse ? '' : 'primary'}" data-act="hire" data-v="${h.id}" ${G.denarii < h.fee ? 'disabled' : ''}>${cur ? 'Replace' : 'Hire'} &mdash; ${h.fee}</button></div>`;
}
// Buildings that stand somewhere else in town, the post that goes with the forge, and the one kept at the school.
const ELSEWHERE_FACS = { shrine: 'Patrons' }, SMITH_POSTS = ['faber'], LUDUS_POSTS = ['doctore'], AWAY_POSTS = SMITH_POSTS.concat(LUDUS_POSTS);
function facButton(k) {
  const f = FACILITIES[k], l = G.fac[k] || 0, cost = FAC_COST[l], top = facMax(k), short = l < top && G.denarii < cost;
  return `<button class="mini facbtn" data-act="build" data-v="${k}" ${l >= top || short ? 'disabled' : ''}${tip(`${f.name}: ${f.desc}\nNow: ${f.effect(l)}.${l < top ? `\nNext, for ${cost} denarii: ${f.effect(l + 1)}.${short ? `\nYou are ${cost - G.denarii} denarii short.` : ''}` : '\nFully built.'}`)}>${f.name.split(' ')[0]} ${grade(l, top)}${l < top ? ` &mdash; ${cost}` : ''}</button>`;
}
// The armourer's post, kept at the forge: who holds it, or who would take it.
function armourerRow() {
  const k = 'faber', r = STAFF_ROLES[k], st = G.staff[k], armed = ui.fireArm === k;
  const offers = G.hires.filter(h => h.role === k).map(h => {
    const better = st && h.skill > st.skill, worse = st && h.skill < st.skill;
    return `<span class="asker"><canvas class="portrait" width="34" height="40" data-folk="hire:${h.id}"></canvas><button class="mini ${worse ? '' : 'primary'}" data-act="hire" data-v="${h.id}" ${G.denarii < h.fee ? 'disabled' : ''}${tip(`${h.name}, ${STAFF_GRADES[h.skill].toLowerCase()}: ${r.desc(h.skill)}\n${h.fee} denarii now and ${h.wage} a week.${st ? `\n${better ? 'Better' : worse ? 'Worse' : 'No better'} than ${st.name}.` : ''}`)}>${st ? 'Replace with' : 'Hire'} ${h.name} ${grade(h.skill)} &mdash; ${h.fee}</button></span>`;
  }).join('');
  return `<div class="workrow" style="margin-top:4px"><span class="lbl"${tip(`A man of your own at the forge. ${r.desc(1)} A better one does more.`)}>Armourer</span><canvas class="portrait" width="48" height="56" data-folk="post:${k}"></canvas>
    ${st ? `<span${tip(r.desc(st.skill))}><b>${st.name}</b> ${grade(st.skill)} <small class="dim num">${st.wage ? st.wage + ' a week' : 'no wage'}</small></span><button class="mini ${armed ? 'primary' : ''}" data-act="fire" data-v="${k}"${tip('Dismissing him saves his wage, but the fee you paid is gone and the post stands empty.')}>${armed ? 'Sure?' : 'Dismiss'}</button>` : ''}
    ${offers || (st ? '' : '<small class="dim">post vacant, and nobody is applying for it: new applicants come every market week</small>')}</div>`;
}
const regimenButtons = () => REGIMENS.map((r, i) => `<button class="ration ${(G.regimen === undefined ? 1 : G.regimen) === i ? 'primary' : ''}" data-act="regimen" data-v="${i}"${tip(`${r.what}\nTraining ${Math.round(r.rate * 100)}% as fast, ${Math.round(r.tire * 100)}% as tiring; morale settles ${r.morale > 0 ? r.morale + ' higher' : r.morale < 0 ? -r.morale + ' lower' : 'where the table puts it'}.`)}><b>${r.name}</b><span>${r.rate === 1 ? 'as usual' : `${r.rate > 1 ? '+' : '&minus;'}${Math.abs(Math.round((r.rate - 1) * 100))}% learning`}</span></button>`).join('');
// The school's own buildings and how hard the men are worked: the other face of the Ludus screen.
function schoolPanel() {
  const free = capacity() - G.roster.length, here = G.roster.filter(g => !g.away), hurt = G.roster.filter(g => g.injury > 0).length;
  const rate = Math.round((1 + 0.2 * G.fac.ground) * (1 + 0.15 * staffLvl('doctore')) * regimen().rate * 100);
  const asking = G.hires.filter(h => LUDUS_POSTS.includes(h.role));
  return `<div class="panel schoolbar"><div class="tally">
      <span${tip('denarii')}>purse <b class="num">${G.denarii}</b></span>
      <span class="${free > 0 ? '' : 'bad'}"${tip('Each man needs a cell. The barracks add two at a time.')}><b class="num">${G.roster.length}</b> of <b class="num">${capacity()}</b> cells taken</span>
      <span${tip('The combined effect of the training ground, the doctore and the regimen, before each man\'s own talent and condition are counted.')}>training at <b class="num">${rate}%</b></span>
      <span class="${hurt ? 'bad' : ''}"><b class="num">${hurt}</b> injured</span>
      <span class="${teachers().length ? 'gold' : ''}"${tip(`A ${RANKS[TEACH_RANK].name} or better can be set to teach: men drilling a skill he is clearly better at learn it faster.${teachers().length ? '\nTeaching this week: ' + namesOf(teachers()) + '.' : ''}`)}><b class="num">${teachers().length}</b> teaching</span>
      <span${tip('Men on Auto: the doctore sets their work each morning.')}><b class="num">${G.roster.filter(g => g.auto).length}</b> left to the doctore</span></div></div>
    <div class="pane" data-pane="school"><div class="htiles">${SCHOOL_FACS.map(facTile).join('')}</div>
      <div class="subhead"${tip('The doctore trains the men. Without one they cannot spar or be set to Auto. He is hired here, at the school.')}><span>The doctore</span><small>${G.staff.doctore ? 'at his post' : asking.length ? asking.length + ' asking at the gate' : 'post vacant'}</small></div>
      <div class="htiles">${LUDUS_POSTS.map(staffTile).join('')}${asking.map(hireTile).join('')}</div>
      <div class="subhead"${tip('How hard the men are worked. It sets how fast they learn, how tired a week of training leaves them, and the level their morale settles at.')}><span>Regimen</span><small>${here.length} in the yard</small></div><div class="rations">${regimenButtons()}</div>
      ${asking.length ? '' : `<div class="quietnote" style="margin-top:8px">These are the school's own walls: cells, the ground the men drill on, where they are mended and rested, and the stables the column marches out from. The house across the way keeps the rest of the staff, the table and the stores; the shrine is with the Patrons, and the armourer at the Blacksmith.</div>`}</div>`;
}

function viewFacilities() {
  const dg = daysToGames(), dm = daysToMarket(), net = stipend() - upkeep(), fed = G.roster.filter(g => !g.away).length;
  // the household: a tile to each post, filled or vacant
  const staff = Object.keys(STAFF_ROLES).filter(k => !AWAY_POSTS.includes(k)).map(staffTile).join('');
  const hallMen = G.hires.filter(h => !AWAY_POSTS.includes(h.role)), askLudus = G.hires.some(h => LUDUS_POSTS.includes(h.role)), askSmith = G.hires.some(h => SMITH_POSTS.includes(h.role));
  const hall = hallMen.map(hireTile).join('') || '<div class="listnote">No one is looking for work.</div>';
  const lack = staffLack();
  // the steward's word is one line, and the whole of it is under the mouse
  const stew = lack ? `We have no ${STAFF_ROLES[lack[0]].name.toLowerCase()}, dominus: ${lack[1]}.${LUDUS_POSTS.includes(lack[0]) ? ' He is hired at the Ludus (press The school there).' : SMITH_POSTS.includes(lack[0]) ? ' He is hired at the Blacksmith.' : ''}${G.hireOrder ? ` Word is out for a ${STAFF_ROLES[G.hireOrder].name.toLowerCase()}.` : ''}` : '';
  const fac = Object.keys(FACILITIES).filter(k => !SCHOOL_FACS.includes(k) && !ELSEWHERE_FACS[k]).map(facTile).join('');
  const avg = fed ? Math.round(G.roster.filter(g => !g.away).reduce((n, g) => n + g.morale, 0) / fed) : 0;
  const rations = RATIONS.map((r, i) => {
    const each = Math.max(1, r.cost - (boon('grain') ? 1 : 0)), on = G.ration === i;
    return `<button class="ration ${on ? 'primary' : ''}" data-act="ration" data-v="${i}"${tip(`${each} denarii a man each week before any savings. Morale drifts towards ${Math.round(moraleAt(i))}, three points a week.`)}><b>${r.name}</b><span>morale to ${Math.round(moraleAt(i))}</span></button>`;
  }).join('');
  const last = net < 0 ? Math.floor(Math.max(0, G.denarii) / -net) : -1;
  return `<div class="fill even">
    <div><h2>Household <small>the fee once, the wage every week</small></h2>
      <div class="daymore mkt">
        <span${tip('denarii')}>purse <b class="num">${G.denarii}</b></span>
        <span class="${net < 0 ? 'bad' : 'good'}"${tip('The Guild stipend minus food and wages, on a week with no games.')}><b class="num">${net > 0 ? '+' : ''}${net}</b> a week</span>
        ${last >= 0 ? `<span class="${last < dg ? 'bad' : ''}"${tip('How long your money lasts at this rate if nothing else comes in. Purses, wagers and contracts are what bring more.')}>purse lasts <b class="num">${last}</b> week${last === 1 ? '' : 's'}</span>` : ''}
        <span${tip('New applicants come to the hiring hall every market week (every fifth week).')}>new applicants ${dm === 0 ? '<b>this week</b>' : `in <b class="num">${dm}</b> week${dm === 1 ? '' : 's'}`}</span></div>
      <div class="pane" data-pane="staff">${stew ? `<div class="listnote stewsays"${tip('Your steward: ' + stew)}><b>Your steward:</b> ${stew}</div>` : ''}<div class="htiles">${staff}</div>
      <div class="subhead"><span>Hiring hall</span><small>${hallMen.length} looking for work${askLudus ? ' &middot; a doctore is asking at the Ludus' : ''}${askSmith ? ' &middot; an armourer is asking at the Blacksmith' : ''}</small></div><div class="htiles hall ${hallMen.length > 2 ? 'brief' : ''}">${hall}</div></div></div>
    <div><h2>The house <small${tip('The barracks, training ground, infirmary and baths are improved at the Ludus, where the regimen is also set. The stables and the doctore are there too. The shrine is with the Patrons, and the armourer is at the Blacksmith.')}>other buildings are at the places that use them</small></h2><div class="pane" data-pane="fac"><div class="htiles solo">${fac}</div>
      <h2${tip('rations')}>Rations <small>${fed} at table &middot; morale ${avg}</small></h2><div class="rations">${rations}</div>
      ${ledger()}</div></div>
  </div>`;
}

function ledger() {
  const fed = G.roster.filter(g => !g.away).length, each = Math.max(1, RATIONS[G.ration].cost - (boon('grain') ? 1 : 0));
  const cell = v => `<b class="num ${v < 0 ? 'bad' : v > 0 ? 'good' : 'dim'}">${v > 0 ? '+' : ''}${v}</b>`;
  const who = Object.entries(G.staff).filter(([, st]) => st.wage).map(([k, st]) => `${STAFF_ROLES[k].name.toLowerCase()} ${st.wage}`).join(', ');
  const rows = [['Food', `${fed} at table, ${each} each${facLvl('stores') ? `, less ${10 * facLvl('stores')}%` : ''}${G.grainUntil > G.day ? ', at the Guild\'s cost' : ''}`, -foodCost()], ['Wages', who || 'no one on wages', -wages()]];
  if (thrift()) rows.push(['Thrift', 'the dispensator\'s books', thrift()]);
  rows.push(['Guild stipend', `favour ${Math.round(G.patrons.guild)}`, stipend()]);
  // the purse over the last days, as bars
  const P = (G.purseLog || []).slice(-24), hi = Math.max(1, ...P.map(Math.abs));
  const spark = P.length > 1 ? `<div class="spark"${tip(`The purse at each week's end, over the last ${P.length} weeks: from ${P[0]} to ${P[P.length - 1]}.`)}>${P.map(v => `<i class="${v < 0 ? 'neg' : ''}" style="height:${Math.max(6, Math.round(Math.abs(v) / hi * 100))}%"></i>`).join('')}</div>` : '';
  return `<h2>Weekly ledger <small>purses, wagers and gifts come on top</small></h2>
    <div class="panel ledger n${rows.length + 1}">${rows.map(([n, why, v]) => `<div><span>${n}</span> ${cell(v)}<small>${why}</small></div>`).join('')}
      <div class="net"><span>Each week</span> ${cell(stipend() - upkeep())}<small>on a week without games</small></div></div>${spark}`;
}

// How a patron stands towards you, in a word.
const STANDING = [[80, 'Devoted'], [60, 'Trusted'], [35, 'Friendly'], [15, 'Known'], [0, 'A stranger']];
// What each patron gives at a given favour, as lines: [what, whether you have it]. No line is longer than a card is
// wide: the whole screen is meant to be read without scrolling, and a line that folds costs every card a line.
const BY_NAME = 'Offers of work that ask for you by name';
const PATRON_GIVES = {
  magistrate: f => [[`Purses <b class="num">+${Math.round(f * 0.3)}%</b>`, f > 0], [BY_NAME, f >= 35], ['You may accuse a rival school before him', f >= 40], ['An extra bout at every games', f >= 60], ['Fame from every bout <b class="num">+10%</b>', f >= 80]],
  guild: f => [[`A stipend of <b class="num">${Math.round(f / 10 * (1 + tier()))}</b> denarii a week`, f >= 5], [BY_NAME, f >= 35], ['Wagers won pay <b class="num">20% more</b>', f >= 80]],
  temple: f => [[`Morale settles <b class="num">${Math.round(f / 10)}</b> higher`, f >= 5], [`The fallen are spared <b class="num">${Math.round(f * 0.1)}%</b> more often`, f >= 5], [BY_NAME, f >= 35], ['Wounds from the arena mend a week sooner', f >= 80]],
};
// The cards stand in the order of the three fires in the picture above them, each under its own.
const PATRON_ORDER = ['magistrate', 'temple', 'guild'];
const PATRON_MARKS = { magistrate: [35, 40, 60, 80], guild: [20, 35, 60, 80], temple: [20, 35, 60, 80] };
// What moves each patron, as the rules have it.
const PATRON_WAYS = {
  magistrate: [['good', 'Every bout won (more if to the death), the Laurel Tournament, his contracts, outlaws and bandits handed over.'], ['bad', 'Ducking a grudge bout, staying away from his dinners, failing his contracts.']],
  guild: [['good', 'A win that had the crowd roaring, their contracts, their name on your walls.'], ['bad', 'Winning a bout you were paid to lose, failing or ignoring their contracts.']],
  temple: [['good', 'Offerings when the priests come, their contracts, a pilgrimage.'], ['bad', 'Sending the priests away, failing their contracts.']],
};
// What the next gift would change, in words: few enough to stand on one line beside the button.
function giftGain(k, f) {
  const to = Math.min(100, f + 10);
  if (k === 'magistrate') return `purses +${Math.round(to * 0.3) - Math.round(f * 0.3)}%${f < 60 && to >= 60 ? ', the extra bout' : f < 40 && to >= 40 ? ', accusing rivals' : ''}`;
  if (k === 'guild') { const d = Math.round(to / 10 * (1 + tier())) - Math.round(f / 10 * (1 + tier())); return d > 0 ? `+${d} a week, repaid in ${Math.ceil(giftCost(k) / d)} weeks` : 'nothing more a week yet'; }
  return `morale +${Math.round(to / 10) - Math.round(f / 10)}, ${Math.round(to * 0.1) - Math.round(f * 0.1)}% more spared`;
}

// What a patron has asked of you, if anything, and how it stands. (This, what is in force and what was last answered
// are the parts of one strip above the cards, run on like a sentence: side by side in boxes they folded, and cost a line each.)
function patronRequest() {
  const r = G.request; if (!r) return '';
  const P = PATRONS[r.patron], reward = `Favour +${r.favor}${r.pay ? ` and ${r.pay} denarii` : ''}; left undone, favour &minus;4.`;
  if (r.done) return `<span class="seg"><span class="lbl">Asked of you</span><b>${P.name}</b> got what they asked for. They will remember it.</span>`;
  const stale = r.type !== 'tithe' && r.day !== G.day;
  const what = r.type === 'wins' ? `win <b>${r.need}</b> bouts at ${stale ? 'the games just gone' : 'this week\'s games'} (<b class="num">${r.got}</b> so far)` : r.type === 'show' ? `win a bout ${stale ? 'at the games just gone' : 'this week'} with the crowd on its feet (a crowd at 45 or better over the whole bout)` : r.type === 'stake' ? `put <b class="num">${r.need}</b> denarii or more on a man of your own ${stale ? 'at the games just gone' : 'this week'}, and win the wager` : `an offering of <b class="num">${r.cost}</b> denarii before the next games`;
  return `<span class="seg"><span class="lbl">Asked of you</span><b>${P.name}</b> ask${r.patron === 'guild' ? '' : 's'}: ${what}. <span class="dim">${stale ? 'The week has passed: it will be held against you at the next games. ' : ''}${reward}</span>
    ${r.type === 'tithe' ? `<button class="mini primary" data-act="tithe" ${G.denarii < r.cost ? 'disabled' : ''} style="margin-left:6px">Make the offering &mdash; ${r.cost}</button>` : ''}</span>`;
}
// What has been granted and is still running.
function patronBoons() {
  const b = [];
  if (G.richCard && G.richCard >= G.day) b.push('a richer card at the next games');
  if (G.grainUntil && G.grainUntil > G.day) b.push(`grain at the Guild's cost for ${G.grainUntil - G.day} more week${G.grainUntil - G.day === 1 ? '' : 's'}`);
  if (G.blessed && G.blessed >= G.day) b.push('the temple\'s blessing on your fallen at the next games');
  if (G.bookUntil && G.bookUntil >= G.day) b.push('the Guild\'s book behind you: wagers won at the next games pay 50% more');
  if (G.rigged && G.rigged >= G.day) b.push('<span class="bad">a bought man at the editor\'s elbow, against you</span>');
  if (G.fix) b.push(`<span class="bad"><b>you have agreed to lose your next bout for ${G.fix.pay} denarii</b>: win it and the Guild will not forgive you</span>`);
  return b.length ? `<span class="seg"><span class="lbl">In force</span>${b.join(' &middot; ')}</span>` : '';
}
function viewPatrons() {
  const dg = daysToMarket();      // favour fades on market week
  const him = k => k === 'guild' ? 'them' : k === 'temple' ? 'her' : 'him', his = k => k === 'guild' ? 'their' : k === 'temple' ? 'her' : 'his';
  const cards = PATRON_ORDER.map(k => {
    const p = PATRONS[k], f = G.patrons[k], cost = giftCost(k), stand = STANDING.find(x => f >= x[0])[1], next = PATRON_MARKS[k].find(m => m > f);
    const work = (G.contracts || []).filter(c => c.patron === k), asked = work.some(c => c.asked), out = (G.jobs || []).filter(J => J.patron === k).length;
    // What is doing with this patron on the contract board is told by the line of the list that is about that work:
    // in gold when he has asked for you by name, which is the part that costs favour to miss; the rest when the mouse rests on it.
    const board = `${work.length ? `On the contract board now: ${work.length} offer${work.length === 1 ? '' : 's'} from ${him(k)}.` : `Nothing on the contract board from ${him(k)} now.`}${out ? ` ${out} of your outings ${out === 1 ? 'is' : 'are'} in ${his(k)} service.` : ''}`;
    const byName = `<li class="${asked ? 'on ask' : f >= 35 ? 'on' : 'off'}"${tip(`${asked ? TIPS.asked : 'From 35 favour, some of the offers on the contract board ask for your house by name. Doing one earns extra favour; leaving it on the board until the next market week costs favour.'}
${board}`)}>${asked ? 'On the board now: work that asks for you by name' : BY_NAME}</li>`;
    const gives = PATRON_GIVES[k](f).map(([t, on]) => t === BY_NAME ? byName : `<li class="${on ? 'on' : 'off'}">${t}</li>`).join('');
    const why = f >= 100 ? 'Favour could go no higher.' : G.denarii < cost ? `You are ${cost - G.denarii} denarii short.` : '';
    const asks = PETITIONS[k].map(P => { const no = petitionBlock(k, P), armed = ui.petArm === k + ':' + P.id, what = typeof P.desc === 'function' ? P.desc() : P.desc;
      return `<button class="${armed ? 'primary' : ''}" data-act="petition" data-v="${k}" data-w="${P.id}" ${no ? 'disabled' : ''}${tip(`${what}\nIt costs ${P.cost} favour, and wants ${P.need}.${no ? '\n' + no : ''}`)}>${armed ? 'Sure?' : P.name} <small>&minus;${P.cost}</small></button>`; }).join('');
    const ways = PATRON_WAYS[k].map(([c, t]) => `${c === 'good' ? 'Pleased by' : 'Angered by'}: ${t}`).join('\n');
    return `<div class="panel patron">
      <h3><span${tip(p.desc)}>${p.name}</span> <small class="${f >= 60 ? 'gold' : f < 15 ? 'dim' : ''}">${stand}</small></h3>
      <div class="pbody"><canvas class="portrait" width="48" height="56" data-folk="patron:${k}"></canvas>
      <div class="favour"${tip('favour')}><span>Favour</span><div class="bar prog"><i style="width:${pct(f, 100)}%"></i>${PATRON_MARKS[k].map(m => `<u class="${f >= m ? 'got' : ''}" style="left:${m}%"></u>`).join('')}</div><b class="num">${Math.round(f)}</b><small>${next ? `${Math.ceil(next - f)} to the next mark` : 'every mark reached'}</small></div>
      <ul class="gives">${gives}<li class="${(G.honoured || {})[k] ? 'on' : 'off'}"${tip('The first time a patron reaches 60 favour, they send a gift. It happens once for each patron.')}>${(G.honoured || {})[k] ? `Given on week ${G.honoured[k]}: ${HONOURS[k]}` : `At 60, once: ${HONOURS[k]}`}</li></ul></div>
      <div class="asks"><div class="askhead"><span class="lbl"${tip('Spend favour to get something now. One request to each patron between one games and the next.')}>Ask of ${him(k)}</span><span class="moves"${tip(ways)}>what moves ${him(k)}?</span></div>${asks}</div>
      <div class="buyrow"><button class="primary" data-act="gift" data-v="${k}" ${why ? 'disabled' : ''}${tip('Favour +10. Each gift to the same patron costs more than the last.')}>Send a gift &mdash; ${cost}</button>
        <small class="${why ? 'bad' : 'dim'}">${why || `+10 favour: ${giftGain(k, f)}`}</small></div>
    </div>`;
  }).join('');
  // what was answered to the last thing asked this week is said across the whole width, where it takes a line and not five
  const pm = saidThisWeek('petMsg'), m = pm && PATRONS[pm.k] ? pm : null;
  const news = [m ? `<span class="seg ${m.ok ? '' : 'no'}"><span class="lbl">${PATRONS[m.k].name}</span>${m.text}</span>` : '', patronRequest(), patronBoons()].filter(Boolean).join(' ');
  return `<div class="fill one"><div><div class="schoolbar phead"><h2>Patrons <small>the three powers of the town</small></h2><div class="tally">
      <span${tip('denarii')}>purse <b class="num">${G.denarii}</b></span>
      <span class="good"${tip('What the Guild pays you every week, set by their favour and your standing.')}>stipend <b class="num">+${stipend()}</b> a week</span>
      <span${tip('favour')}>favour fades by one ${dg === 0 ? '<b>this week</b>' : `in <b class="num">${dg}</b> week${dg === 1 ? '' : 's'}`}</span></div>
      ${facButton('shrine')}</div>
    ${news ? `<div class="today preq">${news}</div>` : ''}
    <div class="pane" data-pane="patrons"><div class="threecol">${cards}</div></div></div></div>`;
}

function swatch(id) {
  const d = id && (houseDef(id) || visitorOf(id));
  return d ? `<span class="swatch" style="background:${d.col}"></span>` : '';
}
function rivalNote(e) {
  if (!e.vs) return '';
  return ` <span class="dim num">${e.wins}W ${e.losses}L</span>`
    + (e.vs.w || e.vs.l ? ` <span class="dim">(${e.vs.w}&ndash;${e.vs.l} against you)</span>` : '')
    + (e.exYours ? ' <span class="gold">once yours</span>' : '')
    + (e.slew.length ? ` <span class="bad">slew ${e.slew.join(', ')}</span>` : '');
}

// What a house's way of fighting means on the sand, as the rules have it.
const HOUSE_WAYS = {
  butchers: 'Every man attacks without pause, and more than a third of their bouts are to the death.',
  quick: 'They field only net-men, twin-blades and Thracians: light, fast classes.',
  savage: () => `Every man is a brute: ${TRAITS.brute.desc.replace(/\.$/, '').toLowerCase()}.`,
  fanatics: () => `Every man is lionhearted: ${TRAITS.lionheart.desc.replace(/\.$/, '').toLowerCase()}.`,
  wealthy: 'Every man carries a weapon one grade better than his standing would buy.',
};
const feudWord = g => g >= 70 ? 'Blood feud' : g >= 40 ? 'Open feud' : g >= 25 ? 'Bad blood' : g > 0 ? 'A grievance' : 'No quarrel';

// ---- the tavern's own business: the book, the dice, a night for the men, and word of a place ----
const DIE_PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const DIE = n => `<span class="die">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<i${DIE_PIPS[n].includes(i) ? ' class="on"' : ''}></i>`).join('')}</span>`;
// What the keeper has to say this week.
function tavernTalk() {
  const t = G.tavern || {}, top = G.houses.slice().sort((a, b) => b.prestige - a.prestige)[0], hot = hottestHouse();
  const up = G.houses.filter(H => H.was != null && H.prestige > H.was).sort((a, b) => (b.prestige - b.was) - (a.prestige - a.was))[0];
  if (t.last && t.last.day === G.day) return t.last.off ? 'The bout you had money on was never fought. The man with the book counts your stake back coin by coin.' : t.last.win ? `${houseDef(t.last.on).name} won. The man with the book pays out your ${t.last.pay} denarii as if each one were a tooth.` : `${houseDef(t.last.on).name} lost, and your ${t.last.stake} denarii with them. The man with the book sends his regards.`;
  const says = [];
  if (t.bet) says.push(`Your ${t.bet.stake} is on ${houseDef(t.bet.on).name}. Half the room has money the other way, and says so.`);
  if (hot && hot.grudge >= 40) says.push(`The men of ${houseDef(hot.id).name} drink at the far table, and stop talking when anyone of yours comes in.`);
  says.push(G.fame > top.prestige ? 'They drink your health here now, and mean about half of it.' : `${houseDef(top.id).name} drink free here: first house in the province, and the keeper says it is good for trade.`);
  if (up) says.push(`All the talk is of ${houseDef(up.id).name}: up ${up.prestige - up.was} since the games before last.`);
  says.push('The keeper fought eleven years in this province and has the wooden sword over his door to show for it. He will tell you about it, if you let him.');
  says.push('The dice in the corner are bone, and old, and the keeper swears nobody has ever proved anything about them.');
  return says[G.day % says.length];
}
function tavernHtml() {
  const t = G.tavern || {}, nwhy = nightBlock(), armed = ui.dealArm === 'night';
  const mapped = Object.keys(wildMap().seen).length + Object.keys(wildMap().marks).length > 0;      // (whether the map has anything on it at all: which of it he can tell of is only worked out when he is asked)
  const tm = saidThisWeek('tavMsg'), said = tm ? `<div class="dealmsg ${tm.ok ? 'good' : 'bad'}">${tm.text}</div>` : '';
  return `<div class="panel tavbar"><div class="deals"><span class="lbl">The Crossed Swords</span>
      <button data-act="tbook"${tip(`A bookmaker by the hearth takes bets on the bouts the rival houses fight against each other at the next games. He pays fair odds, less a 10% cut. One bet per games.${t.bet ? `\nYou have ${t.bet.stake} on ${houseDef(t.bet.on).name}.` : ''}`)}>The book${t.bet ? ` &middot; ${t.bet.stake} down` : ''}</button>
      <button data-act="tdice"${tip(`Three dice each. The higher throw wins the stake, and you lose a tie. ${diceLeft()} of ${DICE_THROWS} throws left this week.`)}>Dice &middot; ${diceLeft()}</button>
      <button class="${armed ? 'primary' : ''}" data-act="tnight" ${nwhy ? 'disabled' : ''}${tip(`Buy every fit man at home a night here, once between one games and the next: morale +10 and fatigue +8 for each. Sometimes two of them come home friends, or learn something from an old fighter. Sometimes there is a brawl with another house's men, and one of yours is hurt for a week.${nwhy ? '\n' + nwhy : ''}`)}>${armed ? 'Sure?' : `A night for the men${nwhy ? '' : ` &mdash; ${nightCost()}`}`}</button>
      <button data-act="tword" ${mapped ? '' : 'disabled'}${tip(`An old hunter drinks by the door. He has walked most of this province, and for a price he tells what is inside one lair, camp or ruin on your map: every room of it, what waits in each, and how strong whoever bars the way is. What he tells holds until the place is next disturbed.${mapped ? '' : '\nThere is nothing on your map yet for him to tell you about.'}`)}>Word of a place</button></div>
    ${said || `<div class="keeper"${tip(tavernTalk())}>${tavernTalk()}</div>`}</div>`;
}
function bookModal(msg) {
  const t = G.tavern || {}, days = daysToGames(), bet = t.bet;
  const side = (H, O, price, p) => { const c = houseChampion(H);
    return `<div class="bside" style="border-left:5px solid ${houseDef(H.id).col}"><div><b>${houseDef(H.id).name}</b> <small>renown ${H.prestige}</small></div>
      <div class="dim">${c ? `${c.name}, ${CLASSES[c.cls].name}, power ${rating(c)}` : 'no champion'}</div>
      <div class="bprice"${tip(`The bookmaker puts this at about a ${Math.round(p * 100)}% chance. A stake of 10 returns ${Math.round(10 * price)}.`)}>pays <b class="num">&times;${price.toFixed(2)}</b></div>
      <div class="bstakes">${bet ? (bet.on === H.id ? `<span class="gold">Your ${bet.stake} is here: returns ${Math.round(bet.stake * bet.price)}</span>` : '') : BOOK_STAKES.map(s => { const st = tavernStake(s), why = bookBlock(st); return `<button class="mini" data-act="bkbet" data-v="${H.id}" data-w="${st}" ${why ? 'disabled' : ''}${tip(why || `${st} on ${houseDef(H.id).name}: ${Math.round(st * price)} back if they win, nothing if they lose.`)}>${st}</button>`; }).join('')}</div></div>`; };
  const pairs = houseCard().map(({ A, B }) => { const q = bookQuote(A, B); return `<div class="bpair">${side(A, B, q.a, q.p)}<span class="bvs">against</span>${side(B, A, q.b, 1 - q.p)}</div>`; }).join('');
  const last = t.last ? `<p class="dim">Last time: ${t.last.off ? `the bout was never fought, and your ${t.last.stake} came back.` : `${t.last.stake} on ${houseDef(t.last.on).name} against ${houseDef(t.last.vs).name}, and they ${t.last.win ? `won. The book paid ${t.last.pay}.` : 'lost.'}`}</p>` : '';
  if (modalQueue.length) closeModal();
  showModal(`<h2>The book <small>${days ? `the games are in ${days} week${days === 1 ? '' : 's'}` : 'for the games after these'}</small></h2>
    <p>At every games the rival houses also fight each other: champion against champion. A bookmaker by the hearth takes bets on those bouts. He pays fair odds less a 10% cut, and he has never been known to forget the cut.</p>
    ${pairs}${msg ? `<p class="${msg.ok ? 'good' : 'bad'}">${msg.text}</p>` : ''}${last}
    <div class="row"><button data-act="close">${bet ? 'Leave it to the sand' : 'Keep your money'}</button></div>`);
}
// Word of a place, bought of the old hunter at the tavern: every place on the family's map that has a way through it,
// with its price; and under each he has told of already, the chart he drew of it.
const WORD_KIND = { lair: 'a lair', camp: 'a camp', ruin: 'a ruin', bounty: 'the Magistrate\'s bounty', chief: 'the outlaws\' fort', barrow: 'a tomb of the old kings' };
function wordModal(msg) {
  const rows = placeWordList().map(({ s, cost, told }) => { const why = G.denarii < cost ? `It costs ${cost} denarii, and you have ${G.denarii}.` : '', t = clamp(s.tier, 1, 5);
    return `<div class="wplace${msg && msg.sid === s.id ? ' new' : ''}"><div class="wname"><b>${esc(s.name)}</b> <span class="skulls" role="img" aria-label="danger ${t} of 5">${'<i></i>'.repeat(t)}</span><small>${WORD_KIND[s.kind]}, ${rumourWay(s.x, s.y)} of the town in ${esc(rumourName(wildRegion(s.x, s.y)))}</small></div>
      ${told ? '<span class="gold">told</span>' : `<button class="mini" data-act="twbuy" data-v="${s.id}" ${why ? 'disabled' : ''}${tip(why || `He tells you every room of it, what waits in each, and how strong whoever bars the way is: ${cost} denarii.`)}>Ask him &middot; ${cost}</button>`}
      ${msg && msg.sid === s.id ? `<p class="wsaid">${msg.text}</p>` : ''}${told ? roomChartHtml(placeChartOf(s), true) : ''}</div>`; }).join('');
  if (modalQueue.length) closeModal();
  showModal(`<h2>Word of a place <small>your purse: ${G.denarii} denarii</small></h2>
    <p>An old hunter drinks by the door. He has walked most of this province, and for a price he will tell you what is inside one place on your map: every room of it, what waits in each, and how strong whoever bars the way is.</p>
    <p class="dim">What he tells holds until the place is next disturbed: go in and come out again, and it has changed behind you.</p>
    ${msg && !msg.sid ? `<p class="bad">${msg.text}</p>` : ''}${rows || '<p>There is no lair, camp or ruin on your map yet. He can only tell you of a place you have found.</p>'}
    <div class="row"><button data-act="close">Leave him to his cup</button></div>`);
  const fresh = $('#modalBox .wplace.new'); if (fresh) fresh.scrollIntoView({ block: 'nearest' });      // (the place just told of, and its chart, are brought into view)
}
function diceModal(res) {
  const left = diceLeft(), sum = a => a[0] + a[1] + a[2], row = (who, a, won) => `<div class="${won ? 'won' : ''}"><span>${who}</span><span class="throw">${a.map(DIE).join('')}</span><b class="num">${sum(a)}</b></div>`;
  const out = res && res.ok ? `<div class="dice">${row('You', res.mine, res.win)}${row('The table', res.theirs, !res.win)}</div>
    <p class="${res.win ? 'good' : 'bad'}">${res.venus ? `Three sixes: the Venus. The whole room groans, and you are paid double: ${res.gain} denarii.` : res.win ? `Yours. ${res.gain} denarii come across the table.` : res.tie ? `A tie, and the table wins a tie. Your ${res.stake} denarii go.` : sum(res.mine) === 3 ? `Three ones: the Dogs. Your ${res.stake} denarii go, and somebody barks.` : `Theirs. Your ${res.stake} denarii go.`}</p>` : res ? `<p class="bad">${res.text}</p>` : '';
  if (modalQueue.length) closeModal();
  showModal(`<h2>Dice <small>${left ? `${left} throw${left === 1 ? '' : 's'} left this week` : 'no more this week'}</small></h2>
    <p>A mule-driver, a cooper and a man who will not say what he does, round a board in the corner. Three dice each. The higher throw wins the stake, the table wins a tie, and three sixes, the Venus, pays double.</p>
    ${out}
    <div class="row">${DICE_STAKES.map(s => { const st = tavernStake(s), why = diceBlock(st); return `<button class="${s === DICE_STAKES[0] ? 'primary' : ''}" data-act="tdice" data-v="${st}" ${why ? 'disabled' : ''}${why ? tip(why) : ''}>Throw for ${st}</button>`; }).join('')}<button data-act="close">${res ? 'Get up from the table' : 'Not this week'}</button></div>`);
}

// ---- visiting houses: another player's school, brought in by a code (the rules are in sim.js) ----
function visitorRows() {
  const today = (G.bouts || []).filter(b => !b.done && b.visitId);
  return (G.visitors || []).map(X => `<span class="chip pick vis ${ui.hsel === X.id ? 'on' : ''}" data-act="rowsel" data-v="hsel" data-w="${X.id}"${tip(`${X.name}: ${X.won + X.lost ? `${X.lost} to you, ${X.won} to them` : 'never met'}. ${X.men.length ? `${X.men.length} ${X.men.length === 1 ? 'man' : 'men'}` : 'No man left'}, as they stood on their week ${X.day}.${today.some(b => b.visitId === X.id) ? '\nOn this week\'s card.' : ''}`)}>${swatch(X.id)}${X.name} <small>${X.won + X.lost ? `${X.lost}&ndash;${X.won}` : X.men.length ? X.men.length + ' men' : 'none left'}${today.some(b => b.visitId === X.id) ? ' &middot; this week' : ''}</small></span>`).join('');
}
function visitorDetail(X) {
  const men = X.men.slice().sort((a, b) => rating(b) - rating(a)), best = G.roster.slice().sort((a, b) => rating(b) - rating(a))[0];
  const styles = STATS.map(k => [k, men.filter(e => styleOf(e) === k).length]).filter(x => x[1]).map(([k, n]) => `<span class="sk">${ic(k)}<b class="num">${n}</b></span>`).join('');
  const card = (G.bouts || []).filter(b => !b.done && b.visitId === X.id), armed = ui.visitArm === X.id;
  let home = 0;
  TIERS.forEach((t, i) => { if (X.fame >= t.fame) home = i; });
  const list = men.map(e => `<div class="lrow lud rivalrow" style="cursor:default"${tip(`${e.name} carries ${abilitiesOf(e).map(a => a.name).join(', ') || 'no abilities'}.${e.traits.length ? '\n' + e.traits.map(t => TRAITS[t].name + ': ' + TRAITS[t].desc).join('\n') : ''}`)}>
      <canvas width="48" height="56" style="width:34px;height:40px" data-rportrait="${X.id}:${e.id}"></canvas>
      <div class="grow"><span class="t">${e.name} ${styleMark(e)} <small class="inl">${RANKS[e.rank].name} &middot; ${CLASSES[e.cls].name} &middot; ${e.wins}W ${e.losses}L</small></span>
        <div class="l2"><span class="sks"><b class="num pw"><span class="sr">power </span>${rating(e)}</b>${STATS.map(k => `<span class="sk">${ic(k)}<b class="num">${e.stats[k]}</b></span>`).join('')}</span>${e.vs.w || e.vs.l ? `<span class="chip">${e.vs.w}&ndash;${e.vs.l} against you</span>` : ''}${e.slew.length ? `<span class="chip red">Slew ${e.slew.join(', ')}</span>` : ''}</div></div>
      ${best ? `<span class="end num ${rating(e) > rating(best) ? 'bad' : 'dim'}"${tip(`Against ${best.name}, your strongest, at power ${rating(best)}.`)}>${rating(e) > rating(best) ? '+' : ''}${rating(e) - rating(best) || '='}</span>` : ''}
    </div>`).join('');
  return `<div class="panel housecard" style="border-left:6px solid ${X.col}">
      <div class="kvs">
        <div><span>Against you</span><b class="num">${X.won}&ndash;${X.lost}</b><small>${X.won + X.lost ? 'bouts they won, then bouts you won' : 'never met'}</small></div>
        <div><span>At home</span><b class="num">${X.fame}</b><small>fame: the ${TIERS[home].name}</small></div>
        <div><span>Slain here</span><b class="num">${X.slain.length}</b><small>${X.slain.length ? X.slain.slice(-3).join(', ') : 'none of them'}</small></div>
        <div><span>Styles</span><b class="sks">${styles || '&ndash;'}</b><small>${men.length} ${men.length === 1 ? 'man' : 'men'} in town</small></div>
      </div>
      <div class="deals"><span class="lbl"${tip(`These are another player's men, as they stood on week ${X.day} of their own game. Nothing done to them here reaches the game they came from.\nA visiting house sends men to one bout at the games. With more than one in town, they take it in turns.`)}>From another province</span>
        <button data-act="visitopen"${tip('A newer code from the same player replaces these men with the house as it stands now. Its record against you is kept.')}>Bring a newer code</button>
        <button class="${armed ? 'primary' : ''}" data-act="visitgo" data-v="${X.id}"${tip('The house leaves town, and its record against you goes with it. A bout against it that has not been fought comes off this week\'s card.')}>${armed ? 'Sure?' : 'Send them home'}</button>
        ${card.length ? `<span class="gold">On this week's card: ${card.map(b => b.size === 1 ? 'a duel' : b.size + ' a side').join('; ')}.</span>` : men.length ? '' : '<span class="bad">No man of theirs is left alive here. A newer code brings the house back.</span>'}</div>
    </div>
    <div class="panel list ${men.length > 4 ? 'twoup' : ''}">${list}</div>`;
}
function visitModal() {
  const code = houseCode(), n = codeMen().length, full = (G.visitors || []).length;
  return `<div class="visits"><h2>Houses from other provinces</h2>
    <p class="savenow">A code carries your house as it stands this week: your ${VISIT.MEN} best men, with their skills, kit, scars and records. Give it to a friend and your men appear at their games. Take theirs, and their men appear at yours, in one bout on every card. Each game keeps its own likeness: nothing that befalls a visiting man reaches the game he came from.</p>
    <div class="slot"><div class="slothead"><span class="lbl">Your house</span>
      <input type="text" maxlength="${VISIT.NAME}" value="${esc(G.dynasty.house || '')}" placeholder="${esc(houseName())}" data-chg="housename" aria-label="The name your house goes by in other games"${tip('The name your house goes by in other players\' games.')}></div>
      ${code ? `<textarea class="code" id="visitOut" readonly rows="5" aria-label="Your house's code">${code}</textarea>
      <div class="slotacts"><button class="primary" data-act="visitcopy">${ui.visitCopied === code ? 'Copied' : 'Copy the code'}</button><span class="dim">${n} ${n === 1 ? 'man' : 'men'}, ${code.length} characters: your house as of this week.</span></div>`
        : '<p class="dim" style="margin:6px 0 0">You have nobody to send.</p>'}
    </div>
    <div class="slot"><div class="slothead"><span class="lbl">A friend's house</span></div>
      <textarea class="code" id="visitIn" rows="5" placeholder="Paste their code here" aria-label="A friend's code" spellcheck="false">${esc(ui.visitIn || '')}</textarea>
      ${ui.visitMsg ? `<p class="${ui.visitErr ? 'bad' : 'good'}" style="margin:4px 0">${ui.visitMsg}</p>` : ''}
      <div class="slotacts"><button class="primary" data-act="visitadmit">Bring them to town</button><span class="dim">${full} of ${VISIT.HOUSES} lodgings taken.</span></div>
    </div>
    <div class="row"><button data-act="close">Done</button></div></div>`;
}
// Draws the dialogue again, keeping whatever has been pasted into it.
function refreshVisit(keep) {
  if (!modalQueue.length || !modalQueue[0].startsWith('<div class="visits">')) return;
  const el = $('#visitIn');
  if (keep !== false && el) ui.visitIn = el.value;
  modalQueue[0] = visitModal(); paintModal();
}
// A bout that has left the card takes with it the men who were entered for it.
function prunePicks() { Object.keys(ui.picks).forEach(k => { if (!(G.bouts || []).some(b => b.id === +k)) delete ui.picks[k]; }); }
// Puts text on the clipboard, by the new way or the old, and says when it is there.
function copyText(text, done) {
  const old = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { /* nothing more to try */ } ta.remove(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
}

function viewRivals() {
  const S = keepSel('hsel', G.houses.concat(G.visitors || [])), X = S && S.men ? S : null, H = X ? null : S, d = H && houseDef(H.id);
  const rows = G.houses.map(X => ({ id: X.id, name: houseDef(X.id).name, p: X.prestige, H: X }))
    .concat([{ name: 'Your ludus', p: G.fame, you: true }]).sort((a, b) => b.p - a.p);
  const top = Math.max(1, rows[0].p), mine = rows.findIndex(r => r.you), above = rows[mine - 1], below = rows[mine + 1];
  const today = (G.bouts || []).filter(b => !b.done && b.houseId);
  const table = rows.map((r, i) => r.you
    ? prow(`<span class="rk gold">${i + 1}</span><div class="grow"><span class="t gold">Your ludus</span><small>${above ? `${above.p - r.p} behind ${above.name}` : 'First in the province'}${below ? ` &middot; ${r.p - below.p} ahead of ${below.name}` : ''}</small></div>
        <div class="ren"${tip('Your renown is your fame.')}>${bar('prog', r.p, top)}</div><span class="end num gold">${r.p}</span>`)
    : lrow('hsel', r.id, `<span class="rk">${i + 1}</span><div class="grow"><span class="t">${swatch(r.id)}${r.name}</span>
        <small>${r.H.won + r.H.lost ? `${r.H.lost}&ndash;${r.H.won} to you` : 'never met'} &middot; <span class="${r.H.grudge >= 40 ? 'bad' : ''}">${feudWord(r.H.grudge).toLowerCase()}</span>${today.some(b => b.houseId === r.id) ? ' &middot; <span class="gold">on this week\'s card</span>' : ''}</small></div>
        <div class="feudbar"${tip(`Feud ${Math.round(r.H.grudge)} of 100.\n${TIPS.feud}`)}><div class="bar hp"><i style="width:${pct(r.H.grudge, 100)}%"></i><u style="left:40%"></u></div></div>
        <div class="ren"${tip(`Renown ${r.p}${r.H.was != null && r.H.was !== r.p ? `, ${r.p > r.H.was ? 'up' : 'down'} ${Math.abs(r.p - r.H.was)} since the games before last` : ''}. A house gains about ${houseDef(r.id).rate} every games, and more for beating you.`)}>${bar('prog', r.p, top)}</div><span class="end num">${r.p}${r.H.was != null && r.H.was !== r.p ? `<small class="trend ${r.p > r.H.was ? 'up' : 'down'}">${r.p > r.H.was ? '&#9650;' : '&#9660;'}${Math.abs(r.p - r.H.was)}</small>` : ''}</span>`)).join('');
  const hot = G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0], call = (G.bouts || []).find(b => b.grudge && !b.done);
  let detail = '';
  if (H) {
    const men = H.roster.slice().sort((a, b) => rating(b) - rating(a)), way = HOUSE_WAYS[d.trait], best = G.roster.slice().sort((a, b) => rating(b) - rating(a))[0];
    const styles = STATS.map(k => [k, men.filter(e => styleOf(e) === k).length]).filter(x => x[1]).map(([k, n]) => `<span class="sk">${ic(k)}<b class="num">${n}</b></span>`).join('');
    const mineBeat = k => G.roster.filter(g => styleOf(g) === STYLE_LOSES[k]).length;
    const lead = men.length ? STATS.map(k => [k, men.filter(e => styleOf(e) === k).length]).sort((a, b) => b[1] - a[1])[0] : null;
    const list = men.map((e, n) => {
      const sworn = G.roster.find(g => g.wish && g.wish.gid === e.id), lost = G.roster.filter(g => g.lostTo && g.lostTo.gid === e.id);
      return `<div class="lrow lud rivalrow" style="cursor:default"${tip(`${e.name} carries ${abilitiesOf(e).map(a => a.name).join(', ') || 'no abilities'}.${e.traits.length ? '\n' + e.traits.map(t => TRAITS[t].name + ': ' + TRAITS[t].desc).join('\n') : ''}`)}>
        <canvas width="48" height="56" style="width:34px;height:40px" data-rportrait="${H.id}:${e.id}"></canvas>
        <div class="grow"><span class="t">${e.name} ${styleMark(e)} <small class="inl">${RANKS[e.rank].name} &middot; ${CLASSES[e.cls].name} &middot; ${e.wins}W ${e.losses}L</small></span>
          <div class="l2"><span class="sks"><b class="num pw"><span class="sr">power </span>${rating(e)}</b>${STATS.map(k => `<span class="sk">${ic(k)}<b class="num">${e.stats[k]}</b></span>`).join('')}</span>${n === 0 ? '<span class="chip gold">Champion</span>' : ''}${e.vs.w || e.vs.l ? `<span class="chip">${e.vs.w}&ndash;${e.vs.l} against you</span>` : ''}${e.exYours ? '<span class="chip gold">Once yours</span>' : ''}${e.slew.length ? `<span class="chip red">Slew ${e.slew.join(', ')}</span>` : ''}${sworn ? `<span class="chip red">${sworn.name} has sworn to face him</span>` : lost.length ? `<span class="chip">Beat ${lost.map(g => g.name).join(', ')}</span>` : ''}</div></div>
        ${best ? `<span class="end num ${rating(e) > rating(best) ? 'bad' : 'dim'}"${tip(`Against ${best.name}, your strongest, at power ${rating(best)}.`)}>${rating(e) > rating(best) ? '+' : ''}${rating(e) - rating(best) || '='}</span>` : ''}
        ${n === 0 ? '' : (why => `<button class="mini ${ui.dealArm === H.id + ':buy:' + e.id ? 'primary' : ''}" data-act="hdeal" data-v="${H.id}" data-w="buy:${e.id}" ${why ? 'disabled' : ''}${tip(why ? `Buy him out of his house.\n${why}` : `Buy him out of ${d.name} for ${dealCost('buy', e)} denarii: well over his worth, and they will resent it (feud +8). He brings his own kit.`)}>${ui.dealArm === H.id + ':buy:' + e.id ? 'Sure?' : 'Buy ' + dealCost('buy', e)}</button>`)(dealBlock(H, 'buy', e))}
      </div>`;
    }).join('');
    const card = today.filter(b => b.houseId === H.id);
    const form = (H.form || []).map(r => `<i class="${r === 'W' ? 'w' : 'l'}">${r}</i>`).join('') || '<span class="dim">no word yet</span>';
    const deal = (kind, label, what) => { const why = dealBlock(H, kind), cost = dealCost(kind), armed = ui.dealArm === H.id + ':' + kind; return `<button class="${armed ? 'primary' : ''}" data-act="hdeal" data-v="${H.id}" data-w="${kind}" ${why ? 'disabled' : ''}${tip(why ? `${what}\n${why}` : what)}>${armed ? 'Sure?' : label}${cost && !armed ? ` &mdash; ${cost}` : ''}</button>`; };
    const dm = saidThisWeek('dealMsg'), said = dm && dm.hid === H.id ? `<div class="dealmsg ${dm.ok ? 'good' : 'bad'}">${dm.text}</div>` : '';
    const deals = `<div class="deals"><span class="lbl"${tip('You may deal with each house once between one games and the next.')}>Dealings</span>
        ${deal('spar', 'Train against them', `A week in their yard for every fit man you have at home: about a week and a half of training in ${STAT_NAMES[sparStat(H)].toLowerCase()}, which is what this house does best, and some fatigue. Only a house you have no real quarrel with (a feud under ${SPAR_FEUD}) will have you.`)}
        ${deal('gift', 'Send a gift', 'Wine and hounds for their lanista: the feud eases by 20.')}
        ${deal('challenge', H.called ? 'Called out' : 'Call them out', 'Their champion against a man of yours at the next games, for a double purse and double fame. The feud deepens by 10; win, and their renown falls. Fail to appear and it costs you fame, favour and your men\'s respect.')}
        ${deal('sabotage', 'Sabotage', 'A two-in-three chance that their best man misses the next games and their renown falls. Otherwise your man is caught: Magistrate favour -10, fame -5, and the feud deepens by 25.')}</div>`;
    // what came of this week's dealing with them is said where their way of fighting is told, for the day
    const head = said || `<div class="today"><span class="lbl">Their way</span><div>${typeof way === 'function' ? way() : way}</div></div>`;
    detail = `<div class="panel housecard" style="border-left:6px solid ${d.col}">
        <div class="faced"><canvas class="portrait" width="96" height="112" data-folk="house:${H.id}"></canvas><div>
        ${head}
        <div class="kvs">
          <div><span>Renown</span><b class="num">${H.prestige}</b><small${H.prestige > G.fame ? tip('Beating a house that stands above you earns extra fame.') : ''}>${H.prestige > G.fame ? `${H.prestige - G.fame} above you` : `${G.fame - H.prestige} below you`}</small></div>
          <div><span>Against you</span><b class="num">${H.won}&ndash;${H.lost}</b><small class="form"${tip('Their last five results against anyone, oldest first: W won, L lost.')}>${form}</small></div>
          <div><span>Feud</span><b class="num ${H.grudge >= 40 ? 'bad' : ''}">${Math.round(H.grudge)}</b><small${tip(`${H.grudge >= 40 ? 'Their champion will call you out at the games.' : `${Math.ceil(40 - H.grudge)} short of the mark at which their champion calls you out.`}\n${TIPS.feud}`)}>${feudWord(H.grudge)}${H.grudge >= 40 ? ': a challenge' : `, ${Math.ceil(40 - H.grudge)} short`}</small></div>
          <div><span>Styles</span><b class="sks">${styles || '&ndash;'}</b><small${lead && lead[1] ? tip(mineBeat(lead[0]) ? `${mineBeat(lead[0])} of your men fight in the style that beats their ${STAT_NAMES[lead[0]].toLowerCase()} men, of whom they have most.` : `None of your men fights in the style that beats ${STAT_NAMES[lead[0]].toLowerCase()}, which most of theirs use: train ${STAT_NAMES[STYLE_LOSES[lead[0]]].toLowerCase()}.`) : ''}>${lead && lead[1] ? (mineBeat(lead[0]) ? `${mineBeat(lead[0])} of yours beat ${STAT_NAMES[lead[0]].toLowerCase()}` : `<span class="bad">none of yours beats ${STAT_NAMES[lead[0]].toLowerCase()}</span>`) : ''}</small></div>
        </div></div></div>
        ${deals}
        ${card.length ? `<div class="gold oncard">On this week's card: ${card.map(b => `${b.grudge ? 'a grudge match' : b.called ? 'your challenge' : b.size === 1 ? 'a duel' : b.size + ' a side'}${b.death ? ', to the death' : ''}`).join('; ')}.</div>` : ''}
      </div>
      <div class="panel list ${men.length > 4 ? 'twoup' : ''}">${list}</div>`;
  } else if (X) detail = visitorDetail(X);
  // The left column is read whole in the room under the tavern's picture: the heading and where you stand share a line,
  // a house takes one line of the table, a visiting house is a chip, and the word from the other schools has what lines
  // are left (four, fewer as the visitors' chips take a row or two, or the tavern has something to say).
  const vis = (G.visitors || []).length, news = (G.rivalMoves || []).map(x => ({ d: x.d + 0.5, x })).concat((G.rivalNews || []).map(x => ({ d: x.d, x }))).sort((a, b) => b.d - a.d)
    .slice(0, Math.max(0, 4 - (vis > 3 ? 3 : vis > 2 ? 2 : vis ? 1 : 0) - (saidThisWeek('tavMsg') ? 2 : 0)));
  return `<div class="fill even">
    <div><div class="schoolbar phead"><h2${tip('Renown, and the feud with each house.\nKilling a house\'s men, or losing yours to them, deepens the feud. At the mark on the red bar (40) their champion calls you out; answer it and the feud cools, whoever wins.')}>Standing</h2><div class="tally">
        <span class="${mine === 0 ? 'gold' : ''}"><b class="num">${ordinal(mine + 1)}</b> of ${rows.length}</span>
        ${above ? `<span${tip('Renown comes from fame: win bouts, and beat houses that stand above you.')}><b class="num">${above.p - G.fame + 1}</b> fame to pass ${above.name}</span>` : '<span class="gold">no one stands above you</span>'}
        ${call ? `<span class="bad"${tip('Leave it unanswered and it costs you.')}><b>${call.house} calls you out this week</b></span>` : hot && hot.grudge >= 25 ? `<span class="${hot.grudge >= 40 ? 'bad' : ''}"${tip('feud')}>${feudWord(hot.grudge).toLowerCase()} with ${houseDef(hot.id).name}</span>` : '<span>no feud worth the name</span>'}</div></div>
      <div class="pane" data-pane="houses">${tavernHtml()}<div class="panel list standing oneline">${table}</div>
      <div class="subhead"><span>Visiting houses</span><small>other players' schools, brought here by a code</small><button class="mini" data-act="visitopen"${tip('A friend who plays can send you their house as a code, and take yours. Their men then turn up at your games.')}>Exchange codes</button></div>
      ${vis ? `<div class="readymen">${visitorRows()}</div>` : ''}
      ${news.length ? `<div class="subhead"><span>Word from the other schools</span></div><div class="rnews">${news.map(({ x }) => x.text ? `<div><span class="d">Week ${x.d}</span><span>${swatch(x.h)}<b>${houseDef(x.h).name}</b> ${x.text}.</span></div>` : `<div><span class="d">Week ${x.d}</span><span>${swatch(x.w)}<b>${houseDef(x.w).name}</b> beat ${swatch(x.l)}${houseDef(x.l).name} <small>${x.by} carried it</small></span></div>`).join('')}</div>` : ''}</div></div>
    <div><h2>${d ? d.name : X ? X.name : 'Rival houses'} <small${d ? tip(d.blurb) : ''}>${H ? `${d.lanista} &middot; ${H.roster.length} fighters` : X ? X.men.length + ' fighters, from another province' : ''}</small></h2><div class="pane" data-pane="house-${S ? S.id : ''}">${detail}</div></div>
  </div>`;
}

function festivalNote(brief) {
  const f = G.festival;
  if (!f) return '';
  const today = f.day === G.day && G.bouts, type = today ? (f.shown || f.type) : f.type, F = FESTIVALS[type], left = f.day - G.day;
  const when = today ? 'this week' : left === 1 ? 'next week' : 'in ' + left + ' weeks';
  const need = today ? crownNeed() : FEST_CROWN[type], won = f.won || 0;
  const crownText = type === 'tourney' ? 'win the tournament' : type === 'melee' ? 'win the great melee' : `win ${need} of the festival's bouts`;
  const crown = f.crowned ? '<span class="gold">crowned victor</span>' : today && type !== 'tourney' ? `crown: ${won} of ${need} won` : `crown: ${crownText}`;
  const crownTip = `Be named victor of the festival: ${crownText} at the festival. It pays ${round5(PURSE[tier()] * 0.8)} denarii (50% more for a sponsor), pleases the Magistrate, and the crown stays with the house: each one adds 2% to the fame of every bout after, up to 20%. You hold ${trophies()}.`;
  const sb = sponsorBlock(), canAsk = !f.sponsor && left <= 5 && left >= 0 && !(today && G.bouts.some(b => b.done));
  const sponsor = f.sponsor ? `<span class="chip gold"${tip('Your name is on the festival: your men earn 25% more fame in its bouts, and the crown pays 50% more.')}>Sponsor</span>`
    : canAsk ? `<button class="mini" data-act="sponsor" ${sb ? 'disabled' : ''}${tip(`Pay ${sponsorCost()} denarii to put your name on the festival. The Magistrate is pleased at once, your men earn 25% more fame in the festival's bouts, and its crown pays 50% more.${sb ? '\n' + sb : ''}`)}>Sponsor it &mdash; ${sponsorCost()}</button>` : '';
  if (brief) return `<div class="panel festline"><b${tip(F.blurb)}>${F.name}</b> <small>${when}</small> <small${tip(crownTip)}>&middot; ${crown}</small>${sponsor}</div>`;
  const Q = G.festQueue || [], then = Q.slice(0, 1).map(x => `<span${tip(`${FESTIVALS[x.type].blurb}${Q.length > 1 ? '\nAfter it: ' +Q.slice(1).map(y => `${FESTIVALS[y.type].name}, week ${y.day}`).join('; ') + '.' : ''}`)}><b>${FESTIVALS[x.type].name}</b> <small>week ${x.day}</small></span>`).join('');      // the one after this; those after that, when the mouse rests on it
  return `<div class="panel festcard"><h3><span${tip(F.blurb)}>${F.name}</span> <small>${when}</small>${sponsor}</h3>
    <div class="festmeta"><span${tip(crownTip)}>${crown}</span>${then ? `<span class="lbl">Then</span>${then}` : ''}</div></div>`;
}

function tourneyPanel() {
  const T = G.tourney;
  if (!T) return '';
  const me = T.entrant ? byId(T.entrant) : null, odds = T.state === 'done' ? {} : tourneyOdds(T), open = T.state === 'open';
  const prizes = [0, 1, 2].map(r => { const pz = tourneyPrize(T, r); return `<span>${ROUND_NAMES[r]} <b class="gold num">${pz.purse}</b> <small class="num">+${pz.fame}</small></span>`; }).join('');
  const canBet = !T.bet && T.round === 0 && T.state !== 'done';
  const cols = T.rounds && T.rounds.length ? T.rounds : [tourneyDraw(T).map(tSnap)];
  if (canBet && ui.tbet && !odds[ui.tbet]) ui.tbet = null;
  // one man on the bracket: struck through once he is out, gold if he is yours, and what the bookmakers pay on him
  const ent = (e, r) => {
    const key = tKey(e), g = e.you ? me : tRival(e), next = cols[r + 1], outNow = next && !next.some(x => tKey(x) === key), o = odds[key];
    const name = e.you ? (me ? me.name : open ? 'your man?' : 'your man') : e.name;
    const what = e.you ? (me ? `${me.name}, yours: ${CLASSES[me.cls].name}, might ${might(me)}.` : 'The place kept for your man, if you enter one.')
      : g ? `${e.name} of ${houseDef(e.hid).name}: ${CLASSES[g.cls].name}, might ${might(g)}, ${g.wins}W ${g.losses}L.${T.state === 'running' && !outNow && tHealth(g) < 0.995 ? `
What the rounds have cost him: he has ${Math.round(tHealth(g) * 100)}% of his health left.` : ''}` : `${e.name} of ${houseDef(e.hid).name}.`;
    const held = !e.you && G.laurels && G.laurels.length && G.laurels[G.laurels.length - 1].gid === e.gid && G.laurels[G.laurels.length - 1].day !== G.day;
    return `<div class="bent ${e.you ? 'you' : ''} ${outNow ? 'out' : ''} ${canBet && ui.tbet === key ? 'sel' : ''}" ${canBet && o ? `data-act="tbetpick" data-v="${key}"` : ''}${tip(what + (held ? '\nHe took the laurel last time.' : '') + (o && r === 0 && T.state !== 'done' ? `\nThe bookmakers give him ${asPct(o.p)} for the laurel, and pay x${o.pay}.${canBet ? ' Click to back him.' : ''}` : ''))}>${e.you ? '' : swatch(e.hid)}<span>${name}</span>${held ? '<i>&#9733;</i>' : ''}${g && r === 0 ? `<b class="num">${might(g)}</b>` : ''}</div>`;
  };
  const heads = ['Quarter-finals', 'Semi-finals', 'Final', 'Laurel'];
  const bracket = `<div class="bracket">${[0, 1, 2, 3].map(r => `<div class="bcol"><div class="bhead">${cols[0].length < 8 && r === 0 ? 'The field' : heads[r]}</div><div class="bents">${(cols[r] || []).map(e => ent(e, r)).join('')}</div></div>`).join('')}</div>`;
  // the bet on the laurel
  let bet = '';
  if (T.bet) bet = `<div class="tbet"><span class="lbl">Your bet</span><span><b class="num">${T.bet.stake}</b> on <b>${T.bet.name}</b> at x${T.bet.pay}${T.bet.settled ? (T.bet.won ? `: <b class="gold">it pays ${T.bet.gain}</b>` : ': <span class="bad">lost</span>') : `, to pay <b class="gold num">${Math.round(T.bet.stake * T.bet.pay)}</b>`}</span></div>`;
  else if (canBet) {
    const o = ui.tbet && odds[ui.tbet];
    bet = `<div class="tbet"${tip('You may place one bet on who wins the tournament, your own man or anyone else, before the first round. Click a man on the bracket, then a stake.')}><span class="lbl">Back a man</span>${o
      ? `<span><b>${o.name}</b> at x${o.pay}</span><div class="acts mini">${[25, 50, 100, 250].map(w => `<button class="mini" data-act="tbet" data-v="${w}" ${G.denarii < w ? 'disabled' : ''}>${w}</button>`).join('')}</div>`
      : '<small class="dim">click a man on the bracket to see what the bookmakers pay on him</small>'}</div>`;
  }
  const past = (G.laurels || []).filter(x => x.day !== G.day).slice(-3).reverse();
  const pastRow = past.length ? `<div class="tpast"><span class="lbl">Past laureates</span>${past.map(x => `<span>${x.hid ? swatch(x.hid) : ''}<b class="${x.hid ? '' : 'gold'}">${x.name}</b> <small>week ${x.day}</small></span>`).join('')}</div>` : '';
  let body;
  if (open) {
    const avail = G.roster.filter(canFight);
    if (!avail.some(g => g.id === ui.tpick)) ui.tpick = null;
    const chips = avail.map(g => `<span class="chip pick ${ui.tpick === g.id ? 'on' : ''}" data-act="tpick" data-v="${g.id}">${g.name} <span class="num">${might(g)}</span></span>`).join('')
      || '<span class="dim">No one is fit to enter.</span>';
    body = `<div class="sendmen ${avail.length > 8 ? 'lots' : ''}"><span class="lbl"${tip('Choose a champion. He may fight up to three bouts this week, and he sits out the ordinary games.')}>Your champion</span>${chips}</div>
      <div class="row fightrow"><button class="primary" data-act="tenter" ${ui.tpick && G.denarii >= T.fee ? '' : 'disabled'}${tip(G.denarii < T.fee ? `The entry fee is ${T.fee} denarii, and you have not got it.` : 'He is entered, and the draw is fixed.')}>Enter the lists &mdash; ${T.fee}</button>
        <button class="mini ${ui.watchArm ? 'primary' : ''}" data-act="twatch"${tip('Enter nobody and watch it fought out now. A bet you have laid still stands.')}>${ui.watchArm ? 'Sure? Watch' : 'Watch from the stands'}</button>${pastRow.replace('class="tpast"', 'class="tpast inrow"')}</div>`;
  } else if (T.state === 'running' && T.bout && me) {
    const o = winOdds([me], boutEnemies(T.bout)), foe = boutEnemies(T.bout)[0], tb = tendBlock();
    const wager = Math.min(ui.wagers[T.bout.id] || 0, Math.max(0, G.denarii));
    const tend = T.round === 0 ? '' : `<div class="tbet"><span class="lbl"${tip('Between rounds he gets a little wine and a bandage anyway. You have time to do one more thing for him.')}>Between rounds</span>${T.tended
      ? `<span class="gold">${TENDS[T.tended].name}</span>`
      : Object.keys(TENDS).map(k => `<button class="mini" data-act="ttend" data-v="${k}" ${tb ? 'disabled' : ''}${tip(TENDS[k].what)}>${TENDS[k].name}</button>`).join('')}</div>`;
    body = `<div class="kvs three">
        <div><span>${ROUND_NAMES[T.round]}</span><b style="font-size:15px">${foe ? foe.name : '&mdash;'}</b><small>${foe ? `${CLASSES[foe.cls].name} &middot; might ${might(foe)}` : ''}</small></div>
        <div><span>${me.name}</span><b class="num ${me.hp < maxHp(me) * 0.5 ? 'bad' : ''}">${Math.round(me.hp)}/${maxHp(me)}</b><small>health &middot; might ${might(me)}${me.whet ? ' &middot; blade whetted' : ''}</small></div>
        <div><span>Chance</span><b class="num ${o.p >= 0.5 ? 'good' : 'bad'}">${asPct(o.p)}</b><small>the bookmakers pay x${o.pay}</small></div></div>
      ${tend}
      <div class="wagerrow"><span class="lbl"${tip('wager')}>Wager</span><div class="acts mini">${[0, 25, 50, 100, 250, 500].filter(w => w <= Math.max(0, G.denarii)).map(w => `<button class="mini ${w === wager ? 'on' : ''}" data-act="wagerset" data-v="${T.bout.id}" data-w="${w}">${w || 'None'}</button>`).join('')}</div>
        <small class="dim" style="margin-left:8px;flex:1">${wager ? `pays ${Math.round(wager * o.pay)} if he wins` : ''}</small>
        <button class="primary" data-act="tfight"${tip('Key: Enter')}>To the sand</button></div>`;
  } else {
    body = T.champion === 'you' ? '<b class="gold">Your man wears the laurel.</b>' : `<span>${T.champion || 'A rival'}${T.championHouse ? ' of ' + houseDef(T.championHouse).name : ''} takes the laurel.</span>`;
  }
  return `<div class="panel bout lists"><h3>The lists <span class="tprizes">${prizes}</span></h3>
    ${bracket}
    ${T.state === 'done' && T.log.length ? `<div class="dim tlog">${T.log.slice(-2).join('<br>')}</div>` : ''}
    ${bet}
    ${body}
    ${open ? '' : pastRow}</div>`;
}

// ---------- save menu ----------

// How long ago a campaign was saved, in words.
function ago(t) {
  if (!t) return 'at an unknown time';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  if (m < 60 * 24) { const h = Math.round(m / 60); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  return 'on ' + new Date(t).toLocaleDateString([], { dateStyle: 'medium' });
}
// (Opened from the main menu before any campaign has been begun, no slot is the one being played, and there is no game to copy.)
function savesModal() {
  const fresh = titleFresh();
  const exact = t => t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const rows = [], empty = [];
  let used = 0;
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const info = slotInfo(n), bak = slotInfo(n, true), cur = n === slot && !!info && !fresh;
    if (!info) { empty.push(n); continue; }
    used += info.size + (bak ? bak.size : 0);
    const state = info.won ? '<span class="chip gold">Victor</span>' : info.over ? '<span class="chip red">Fallen</span>' : '';
    const back = bak && bak.day !== info.day;
    rows.push(`<div class="slot ${cur ? 'cur' : ''}">
      <div class="slothead"><span class="sn">${n}</span>
        <input type="text" maxlength="28" value="${esc(info.label)}" placeholder="${info.gen > 1 ? cap1(ordinal(info.gen)) + ' generation' : 'Name this campaign'}" data-chg="slotname" data-v="${n}" aria-label="Name of the campaign in slot ${n}"${tip('A name of your own for this save.')}>
        ${cur ? '<span class="chip gold">Playing now</span>' : ''}${state}${info.gen > 1 ? `<span class="chip"${tip('An heir\'s campaign: the family has been ruined before and begun again.')}>${cap1(ordinal(info.gen))} generation</span>` : ''}
        <span class="when" title="${exact(info.savedAt)}">saved ${ago(info.savedAt)}</span></div>
      <div class="slotway"${tip(info.won ? 'The Great Arena is won.' : `${info.fame} of the ${FINAL_FAME} fame that brings the final games.`)}><i style="width:${Math.round(clamp(info.fame / FINAL_FAME, 0, 1) * 100)}%"></i>${TIERS.slice(1).map(t => `<u style="left:${Math.round(t.fame / FINAL_FAME * 100)}%"></u>`).join('')}</div>
      <div class="slotfacts">
        <div><span>Week</span><b class="num">${info.day}</b></div>
        <div><span>Arena</span><b>${info.tier}</b></div>
        <div><span>Fame</span><b class="num">${info.fame}</b></div>
        <div><span>Purse</span><b class="num ${info.denarii < 0 ? 'bad' : ''}">${info.denarii}</b></div>
        <div><span>Bouts</span><b class="num">${info.wins}&ndash;${info.losses}</b></div>
        <div><span>Best of ${info.roster}</span><b>${info.best ? `${info.best} <small class="num">${info.bestPower}</small>` : '&ndash;'}</b></div>
      </div>
      <div class="slotacts">
        ${cur ? (titleOn() ? '<button class="primary" data-act="titlego">Continue</button>' : '<span class="dim">It saves itself after everything you do.</span>') : `<button class="primary" data-act="slotload" data-v="${n}">Load</button>${fresh ? '' : `<button data-act="slotcopy" data-v="${n}"${tip('Replaces this save with the game you are playing now. The game you are playing stays in its own slot too.')}>${ui.confirmSlot === 'copy' + n ? 'Overwrite it?' : 'Overwrite with current'}</button>`}`}
        <span class="sp"></span>
        ${back ? `<button class="mini" data-act="slotrestore" data-v="${n}"${tip(`A copy from the morning of the last market week, saved ${exact(bak.savedAt)}. Going back loses everything since.`)}>${ui.confirmSlot === 'restore' + n ? `Go back to week ${bak.day}?` : `Back to week ${bak.day}`}</button>` : ''}
        <button class="mini" data-act="slotexport" data-v="${n}"${tip('Writes this save to a file you can keep, or carry to another computer.')}>Export</button>
        <button class="mini ${ui.confirmSlot === 'del' + n ? 'danger' : ''}" data-act="slotdel" data-v="${n}">${ui.confirmSlot === 'del' + n ? 'Really delete?' : 'Delete'}</button>
      </div></div>`);
  }
  const free = empty.length ? `<div class="slotfree"><div class="lbl">Empty slots</div>${empty.map(n => `<div class="slot empty"><span class="sn">${n}</span>
      <button class="mini" data-act="slotnew" data-v="${n}"${tip('Begin a new ludus here. The game you are playing stays in its own slot.')}>New game</button>
      ${fresh ? '' : `<button class="mini" data-act="slotcopy" data-v="${n}"${tip('Puts a copy of the game you are playing here: a save to come back to.')}>Copy current</button>`}
      <button class="mini" data-act="slotimport" data-v="${n}"${tip('Reads a file written by Export into this slot.')}>Import</button></div>`).join('')}</div>` : '';
  const now = fresh ? null : slotInfo(slot);
  return `<div class="saves"><h2>Saves</h2>
    <p class="savenow">${now ? `You are playing <b>${esc(now.label) || 'slot ' + slot}</b>: week ${now.day}, ${now.tier}, saved ${ago(now.savedAt)}. It saves itself after everything you do, and keeps a copy from the morning of the last market week.` : 'The game saves itself after everything you do.'}</p>
    ${ui.saveMsg ? `<p class="${ui.saveErr ? 'bad' : 'good'}" style="margin:0 0 6px">${ui.saveMsg}</p>` : ''}
    ${rows.join('')}${free}
    <p class="dim" style="font-size:11px;margin:6px 0 0">${rows.length} of ${SLOT_COUNT} slots used${used ? `, about ${Math.max(1, Math.round(used / 1024))} KB` : ''}. Saves live in this ${typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? 'browser, on this computer: clearing the site\'s data removes them' : 'program\'s own folder on this computer'}. Export writes one to a file you can keep or carry elsewhere.</p>
    <div class="row"><button class="primary" data-act="close">Done</button></div></div>`;
}
function refreshSaves(msg, err) {
  ui.saveMsg = msg || ''; ui.saveErr = !!err;
  if (modalQueue.length) { modalQueue[0] = savesModal(); paintModal(); }
  titleWrite();
}
// After the game in memory has been replaced: forget selections and redraw everything.
function afterLoad() {
  titleEnd();
  modalQueue.length = 0; paintModal();
  ui.sel = null; ui.picks = {}; ui.wagers = {}; ui.tpick = null; ui.overShown = false; ui.ruinShown = false; ui.confirmSlot = null; ui.saveMsg = ''; ui.tab = 'ludus';
  render();
  showWhatCame();
}
// A destructive button must be pressed twice; the first press only relabels it.
function confirmSlot(key) {
  if (ui.confirmSlot === key) { ui.confirmSlot = null; return true; }
  ui.confirmSlot = key; refreshSaves(); return false;
}

function vowNote(e) {
  const g = G.roster.find(x => x.wish && x.wish.gid === e.id);
  return g ? ` <span class="gold">${g.name} has sworn to ${g.wish.type === 'avenge' ? 'kill' : 'beat'} him</span>` : '';
}

// Bonds, vows, promises and the last few lines of a fighter's history, for the dossier.
// What the yard calls him, from what he has done.
function epithetOf(g) {
  const fought = g.wins + g.losses, scars = scarsOf(g).length;
  if (g.traits.includes('laureate')) return 'the Laureate';
  if (g.traits.includes('embittered')) return 'the Embittered';
  if (!fought) return 'the Untried';
  if (g.wins >= 5 && !g.losses) return 'the Unbeaten';
  if (g.kills >= 6) return 'the Butcher';
  if ((g.fame || 0) >= 80) return 'Darling of the Crowd';
  if (scars >= 5) return 'the Scarred';
  if (g.wins >= 10) return 'the Old Hand';
  if (g.losses > g.wins && fought >= 4) return 'the Survivor';
  if (g.kills >= 3) return 'the Killer';
  if (g.wins >= 3 && g.losses <= 1) return 'the Rising';
  return '';
}
// What kind of thing a line of his story is, for the mark beside it.
function storyKind(t) {
  if (/^Won|Did good service|Had the man|Stood for a bronze|Was blessed/.test(t)) return 'good';
  if (/^Rose to|^Learned|freedom after|walk free|Laurel/.test(t)) return 'gold';
  if (/^Failed|Mourned|denied|refused|sold away|gone\.|too quiet|beaten for|Fell out|Swore to kill|Vowed/.test(t)) return 'bad';
  return '';
}
function storyBlock(g) {
  const bonds = bondsOf(g), scars = scarsOf(g), fought = g.wins + g.losses, story = g.story || [], first = story[0], days = first ? Math.max(0, G.day - first.d) : G.day;
  const c = CLASSES[g.cls], ep = epithetOf(g), plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
  // who he is, in a few sentences made from what he has done
  const sc = {}; for (const x of scars) sc[x.k] = (sc[x.k] || 0) + 1;
  const scarWords = Object.entries(sc).map(([k, n]) => plural(n, { cut: 'cut', deep: 'deep wound', claw: 'claw mark', arm: 'wound to the arm' }[k] || 'scar'));
  const bio = [`<b>${g.name}</b>${ep ? `, called <b class="gold">${ep}</b>,` : ''} is a ${c.name} from ${g.origin || 'nobody knows where'}, ${RANKS[g.rank].name} of this house for ${plural(days, 'week')}.`,
    fought ? `He has fought ${plural(fought, 'time')} and won ${g.wins}${g.kills ? `, and killed ${plural(g.kills, 'man', 'men')}` : ''}.` : 'He has not yet stood on the sand for you.',
    scarWords.length ? `He carries ${scarWords.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : fought >= 3 ? 'No blade has marked him yet.' : '',
    (g.fame || 0) >= 40 ? 'The city knows his name.' : (g.fame || 0) >= 15 ? 'People in town have begun to know his face.' : ''].filter(Boolean).join(' ');
  // those he is bound to, and what he has sworn or been promised
  const people = bonds.map(b => `<div class="sbond ${b.type}" data-act="dossier" data-v="${b.other.id}"${tip(b.type === 'friend' ? 'friend' : 'rivalbond')}><canvas width="48" height="56" data-portrait="${b.other.id}"></canvas><div><small>${b.type === 'friend' ? 'Friend' : 'Rival'}</small><b>${b.other.name}</b></div></div>`).join('');
  const vows = [];
  if (g.wish) vows.push(`<div class="svow bad"${tip('vow')}><small>${g.wish.type === 'avenge' ? 'Sworn to kill' : 'Wants again'}</small><b>${g.wish.name}</b>${g.wish.for ? `<span>for ${g.wish.for}</span>` : ''}</div>`);
  if (g.promise) { const left = Math.max(0, g.promise.at - g.wins); vows.push(`<div class="svow gold"${tip('promise')}><small>Promised his freedom</small><b>${left ? plural(left, 'more victory', 'more victories') : 'it is owed him now'}</b>${bar('prog', Math.max(0, 3 - left), 3)}</div>`); }
  if (!g.promise && !g.away && canFree(g)) vows.push(`<div class="svow gold"${tip('free')}><small>Has earned</small><b>the wooden sword</b><span>on his Orders page</span></div>`);
  // his history, newest first: the last eight unless more are asked for, or fewer when they are long ones, so that the
  // page is read without scrolling. They stand two abreast, at about thirty-six letters to a line, and a row is as tall
  // as the longer of its two: fifteen lines of rows is what the page holds.
  const all = story.slice().reverse(), open = ui.storyAll === g.id, room = (() => { const L = x => Math.max(1, Math.ceil(String(x.t).replace(/<[^>]+>/g, '').length / 36)); let n = 0, used = 0; while (n < 8 && n < all.length) { const h = Math.max(L(all[n]), all[n + 1] ? L(all[n + 1]) : 0); if (used + h > 15 && n) break; used += h; n += 2; } return Math.max(1, Math.min(n, all.length)); })(), shown = open ? all : all.slice(0, room);
  const lines = shown.map(x => `<div class="sline ${storyKind(x.t)}"><span class="d">Week ${x.d}</span><span>${x.t}</span></div>`).join('');
  return `<p class="sbio">${bio}</p>
    ${people || vows.length ? `<div class="sties">${people}${vows.join('')}</div>` : ''}
    <div class="shead"><span>His story</span>${all.length > room ? `<button class="mini" data-act="storyall" data-v="${g.id}">${open ? 'Latest only' : `All ${all.length}`}</button>` : ''}</div>
    ${lines ? `<div class="slines">${lines}</div>` : '<div class="dim" style="font-size:13px">Nothing worth telling of him yet.</div>'}`;
}

// ---------- equipment ----------

function itemTag(it) { return `<span class="rar r${it.r}"${tip('rarity')}>${RARITY[it.r]}</span> ${itemName(it)}`; }

// The best spare piece for each of his slots, where one on the racks would be a gain.
function bestSpares(g) {
  const out = [];
  for (const slot of SLOTS) {
    const top = G.armoury.filter(x => x.slot === slot && fits(x, g)).map(x => ({ x, d: itemDelta(x, g).d })).sort((a, b) => b.d - a.d)[0];
    if (top && top.d > 0.05) out.push(top.x);
  }
  return out;
}
// A piece's picture, or the empty place where one would go.
const slotPic = (it, slot, size) => it ? itemArt(it, size || 72) : `<span class="itemart none s${size || 72}">${ic('slot-' + slot)}</span>`;
// A piece of yours, or one on the smith's stall.
const anyItem = id => { const f = findItem(id); return f ? f.it : G.smith.stock.find(x => x.id === +id) || null; };
// Pieces that have come to the racks since you last looked at them glint for a few seconds the first time they are shown.
function freshAge(it) {      // milliseconds since it was first shown, or -1 once it is old news
  if (!ui.seenItems) return -1;
  if (!ui.seenItems.has(it.id)) ui.seenItems.set(it.id, Date.now());
  const age = Date.now() - ui.seenItems.get(it.id);
  return age < 6000 ? age : -1;
}
// The class and the style of a tile for a piece: its grade's colour, and the glint if it is new.
const tileLook = (it, cls) => { const a = freshAge(it); return `class="${cls}${a >= 0 ? ' fresh' : ''}" style="--rc:${it.relic ? '#d8a657' : RARITY_COL[it.r]}${a >= 0 ? `;--age:-${a}ms` : ''}"`; };
function noteItems() {      // everything owned when the game is opened is old news
  if (ui.seenItems) return;
  ui.seenItems = new Map();
  for (const x of G.armoury) ui.seenItems.set(x.id, 0);
}

// What a piece does, line by line, and against what a man wears in that slot now: the card under the mouse.
const CMP_ROWS = [
  ['dmg', 'Damage on a blow', v => v.toFixed(1)], ['armor', 'Taken off a blow', v => v.toFixed(2)],
  ['block', 'Block', v => (v * 100).toFixed(1) + '%'], ['dodge', 'Dodge', v => (v * 100).toFixed(1) + '%'], ['speed', 'Speed', v => Math.round(v * 100) + '%'],
  ['stunRes', 'Stuns shorter', v => Math.round(v * 100) + '%'], ['critRes', 'Fewer critical hits taken', v => Math.round(v * 100) + '%'],
  ['bleedRes', 'Shrugs off bleeding', v => Math.round(v * 100) + '%'], ['hamRes', 'Shrugs off a hamstring', v => Math.round(v * 100) + '%'], ['armRes', 'Shrugs off an arm wound', v => Math.round(v * 100) + '%'],
];
function cmpCard(id, gid) {
  const it = anyItem(id);
  if (!it) return '';
  const g = gid ? byId(gid) : null, cur = g && g.gear ? g.gear[it.slot] : null, vs = !!g && cur !== it;
  const a = itemStats(it), b = vs && cur ? itemStats(cur) : null;
  const side = (x, lbl) => `<div class="cmpside">${slotPic(x, it.slot)}<div><small>${lbl}</small><b>${x ? `<span class="rar r${x.r}">${RARITY[x.r]}</span> ${itemName(x)}` : it.slot === 'weapon' ? 'A practice ' + WEAPON_NAMES[g.cls] : 'Nothing'}</b></div></div>`;
  const rows = CMP_ROWS.filter(([k]) => Math.abs(a[k]) > 1e-9 || (b && Math.abs(b[k]) > 1e-9)).map(([k, name, fmt]) => {
    const d = a[k] - (b ? b[k] : 0), flat = Math.abs(d) < 1e-9;
    return `<div class="cmprow"><span>${name}</span><b class="num">${a[k] < -1e-9 ? '&minus;' : ''}${fmt(Math.abs(a[k]))}</b>${vs ? `<i class="num ${flat ? 'dim' : d > 0 ? 'good' : 'bad'}">${flat ? '=' : (d > 0 ? '+' : '&minus;') + fmt(Math.abs(d))}</i>` : ''}</div>`;
  }).join('');
  const notes = [it.relic ? RELICS[it.relic].note : '', it.fit && FITS[it.fit] ? `${FITS[it.fit].name}: ${FITS[it.fit].what}` : '', it.mw ? 'Master-wrought: better than its grade, and for good.' : '', it.slot === 'weapon' ? `Only a ${CLASSES[it.cls].name} can use it.` : ''].filter(Boolean);
  return `<div class="cmp">${side(it, vs ? 'This' : SLOT_INFO[it.slot].name)}${vs ? side(cur, `${g.name} wears`) : ''}</div>
    <div class="cmprows">${vs ? `<div class="cmprow head"><span></span><b>this</b><i>change</i></div>` : ''}${rows}</div>
    ${notes.length ? `<div class="cmpnote">${notes.join('<br>')}</div>` : ''}`;
}

// The six equipment slots on a fighter's dossier, laid out round the man himself as he stands in what he wears.
// Click a slot and everything on the racks that fits it is set out underneath, best gain first.
function gearBlock(g) {
  if (!g.gear) return '';
  noteItems();
  const better = bestSpares(g), open = ui.gearOpen && String(ui.gearOpen).startsWith(g.id + ':') ? ui.gearOpen.split(':')[1] : null;
  const spareOf = slot => G.armoury.filter(x => x.slot === slot && fits(x, g)).map(x => ({ x, dl: itemDelta(x, g) })).sort((a, b) => b.dl.d - a.dl.d);
  const smithOf = slot => G.smith.stock.filter(x => x.slot === slot && fits(x, g) && (!g.gear[slot] || x.r > g.gear[slot].r)).length;
  const slotBox = (slot, side) => {
    const it = g.gear[slot], sp = spareOf(slot), up = sp.length && sp[0].dl.d > 0.05, sm = smithOf(slot);
    return `<div class="dslot ${side} ${open === slot ? 'sel' : ''} ${it ? '' : 'bare'}" data-act="gearmore" data-v="${g.id}" data-w="${slot}" ${it ? `data-cmp="${it.id}"` : tip(`${SLOT_INFO[slot].name}: ${slot === 'weapon' ? 'a practice ' + WEAPON_NAMES[g.cls] : 'nothing'}. Click to see what on the racks would fit.`).trim()}>
      <span class="dpic">${slotPic(it, slot)}${up ? '<u class="up">&#9650;</u>' : ''}${sm ? '<u class="sm">&#9679;</u>' : ''}</span>
      <span class="dtxt"><small>${SLOT_INFO[slot].name}</small><b>${it ? `<span class="rar r${it.r}">${RARITY[it.r]}</span> ${itemName(it)}` : `<span class="dim">${slot === 'weapon' ? 'Practice ' + WEAPON_NAMES[g.cls] : 'Nothing'}</span>`}</b><i>${it ? itemGist(it) : sp.length ? `${sp.length} on the racks` : ''}</i></span></div>`;
  };
  let pick = `<div class="dpick hint"${tip('Click a slot to change what he wears there.\n\u25b2 something better for it is on your racks.\n\u25cf the smith has something better for it this week.')}><span class="dim">Click a slot to change it &middot; <span class="good">&#9650;</span> better on your racks &middot; <span class="gold">&#9679;</span> better at the smith</span></div>`;
  if (open && SLOT_INFO[open]) {
    const it = g.gear[open], sp = spareOf(open), sm = smithOf(open);
    const tiles = sp.map(({ x, dl }) => `<button ${tileLook(x, 'rtile big' + (dl.d > 0.05 ? ' gain' : ''))} data-act="equip" data-v="${g.id}" data-w="${x.id}" data-cmp="${x.id}:${g.id}">${itemArt(x, 72)}<em class="${dl.d > 0.05 ? 'good' : dl.d < -0.05 ? 'bad' : 'dim'}">${dl.short}</em></button>`).join('');
    pick = `<div class="dpick"><div class="dpickhead"><span class="lbl">${SLOT_INFO[open].name}</span>
        <span class="grow">${it ? `${itemName(it)} <small class="dim">${itemGist(it)}</small>` : `<span class="dim">${open === 'weapon' ? 'A practice ' + WEAPON_NAMES[g.cls] : 'Nothing worn'}</span>`}</span>
        ${sm ? `<small class="gold"${tip('The blacksmith has something better for this slot this week. He will fit it straight onto him.')}>smith: ${sm} better</small>` : ''}
        ${it ? `<button class="mini" data-act="unequip" data-v="${g.id}" data-w="${open}"${tip('Take it off him; it goes back to the racks.')}>Take off</button>` : ''}</div>
      <div class="dpicktiles" data-pg="spares" data-pg-min="1" data-pg-inline data-pg-name="the pieces that fit">${tiles || `<span class="dim">Nothing on the racks fits this slot${open === 'weapon' ? ': only a ' + WEAPON_NAMES[g.cls] + ' will do for him' : ''}.</span>`}</div></div>`;
  }
  const gs = gearStats(g), bare = SLOTS.filter(k => !g.gear[k]).length;
  return `<div class="today kitline"><span class="lbl">Kit</span><div><b class="num">+${gs.dmg.toFixed(1)}</b> damage on every blow &middot; <b class="num">${gs.armor.toFixed(1)}</b> taken off every blow against him${gs.dodge < 0 ? ` &middot; <span class="bad">${(gs.dodge * 100).toFixed(1)}%</span> dodge for the weight` : ''}.${bare ? ` ${bare} of 6 slots ${bare === 1 ? 'is' : 'are'} bare.` : ''}${gs.full ? ` <span class="gold"${tip('All five pieces of armour worn: 8% more protection, or 14% if they are all of one grade.')}>${gs.full === 2 ? 'A matched harness: +14%.' : 'A full harness: +8%.'}</span>` : ''}
      ${better.length ? `<button class="mini primary" data-act="wearbest" data-v="${g.id}" style="margin-left:6px"${tip('Puts on the best spare piece from your racks for every slot where one would be a gain.')}>Wear the best from the racks (${better.length})</button>` : ''}</div></div>
    <div class="dollbox ${open && SLOT_INFO[open] ? 'open' : ''}"><div class="doll">
      <div class="dollcol">${['head', 'shoulders', 'chest'].map(s => slotBox(s, 'l')).join('')}</div>
      <canvas class="dollfig" width="192" height="224" data-figure="${g.id}"${tip('As he stands on the sand, in the kit he wears now.')}></canvas>
      <div class="dollcol">${['weapon', 'arms', 'legs'].map(s => slotBox(s, 'r')).join('')}</div>
    </div></div>
    ${pick}`;
}

// A piece in a few words, and what it would change for a man against what he wears now.
const itemGist = it => it.slot === 'weapon' ? `+${itemStats(it).dmg} damage` : `${itemStats(it).armor.toFixed(1)} off a blow`;
function itemDelta(it, g) {
  const cur = g.gear && g.gear[it.slot], a = itemStats(it), b = cur ? itemStats(cur) : null;
  const d = it.slot === 'weapon' ? a.dmg - (b ? b.dmg : 0) : a.armor - (b ? b.armor : 0), unit = it.slot === 'weapon' ? 'damage' : 'off a blow';
  const n = +Math.abs(d).toFixed(1);
  return { d, short: Math.abs(d) < 0.05 ? '=' : `${d > 0 ? '+' : '&minus;'}${n}`, text: Math.abs(d) < 0.05 ? 'no change' : `${d > 0 ? '+' : '&minus;'}${n} ${unit}` };
}

function viewSmith() {
  const S = G.smith, lv = S.level, odds = SMITH_ODDS[lv], dg = daysToMarket();
  const range = RARITY.filter((_, i) => odds[i] > 0);
  const best = it => G.roster.filter(g => fits(it, g) && (!g.gear[it.slot] || g.gear[it.slot].r < it.r)).map(g => g.name);
  const mine = G.armoury.slice().sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || b.r - a.r);
  const wornAll = G.roster.flatMap(g => SLOTS.map(k => g.gear && g.gear[k]).filter(Boolean));
  const it = keepSel('isel', S.stock.concat(mine, wornAll)), own = !!it && G.armoury.includes(it), wearer = it ? G.roster.find(g => SLOTS.some(k => g.gear && g.gear[k] === it)) : null, yours = own || !!wearer;
  noteItems();
  // The forge is read whole in the room under its picture, so the pictures are as big as the room allows: the stall in
  // one row (smaller past five pieces), the racks in one or two, and a line to a man in the table of what they wear.
  const stallSz = S.stock.length > 5 ? 48 : 72, rackSz = mine.length > 10 ? 36 : mine.length > 7 ? 48 : 72, kitSz = G.roster.length > 8 ? 20 : G.roster.length > 4 ? 24 : 36;
  // the stall: a tile to a piece, with its picture, what it is, who it would better, and its price
  const row = x => lrow('isel', x.id, `<span class="dpic" data-cmp="${x.id}">${itemArt(x, stallSz)}${best(x).length ? `<u class="up">&#9650;</u>` : ''}${x.pride ? `<u class="pride">&#9733;</u>` : ''}</span>
      <span class="nm"><span class="rar r${x.r}">${RARITY[x.r]}</span> ${x.slot === 'weapon' ? WEAPON_NAMES[x.cls] : SLOT_INFO[x.slot].piece}</span>
      <small${best(x).length ? tip('Better than what they wear now: ' + best(x).join(', ') + '.') : x.pride ? tip('The smith is proudest of this piece. He sells it 20% cheaper, so that it will be seen in the arena.') : ''}>${best(x).length ? `<span class="good">for ${best(x).length === 1 ? best(x)[0] : best(x).length + ' men'}</span>` : x.slot === 'weapon' && !G.roster.some(g => g.cls === x.cls) ? '<span class="dim">no one can use it</span>' : `<span class="dim">${itemGist(x)}</span>`}</small>
      <b class="num ${G.denarii < buyPrice(x) ? 'bad' : 'gold'}">${buyPrice(x)}</b>`, 'stile');
  const stock = S.stock.map(x => row(x)).join('') || '<div class="listnote">He has sold everything he had. Come back on the next market week.</div>';
  const tile = x => `<button ${tileLook(x, 'rtile big' + (ui.isel === x.id ? ' sel' : ''))} data-act="rowsel" data-v="isel" data-w="${x.id}" data-cmp="${x.id}">${itemArt(x, rackSz)}${best(x).length ? '<u>&#9650;</u>' : ''}</button>`;
  const racks = mine.length ? mine.map(tile).join('') : '<div class="listnote">The racks are empty. A piece you buy without giving it to a man waits here.</div>';
  // every man's kit at a glance: one cell a slot
  const kit = G.roster.map(g => {
    const gs = gearStats(g);
    return `<div class="kitrow"><span class="nm">${g.name}</span>${SLOTS.map(slot => { const x = g.gear && g.gear[slot]; return x ? `<span class="kc ${ui.isel === x.id ? 'sel' : ''}" data-act="rowsel" data-v="isel" data-w="${x.id}" data-cmp="${x.id}">${itemArt(x, kitSz)}</span>` : `<span class="kc"${tip(`${SLOT_INFO[slot].name}: ${slot === 'weapon' ? 'a practice ' + WEAPON_NAMES[g.cls] : 'nothing'}.`)}>${slotPic(null, slot, kitSz)}</span>`; }).join('')}<small class="num ${gs.full ? 'gold' : ''}"${gs.full ? tip(gs.full === 2 ? 'A full harness, all of one grade: 14% more protection.' : 'A full harness: 8% more protection. All five pieces of one grade would make it 14%.') : ''}>+${gs.dmg.toFixed(0)} dmg &middot; ${gs.armor.toFixed(1)} off${gs.full === 2 ? '+' : ''}</small></div>`;
  }).join('');
  const side = ui.sside === 'racks' || ui.sside === 'forge' || (ui.sside === 'kit' && kit) ? ui.sside : 'stock';
  const kitHead = `<div class="kitrow head"><span class="nm"></span>${SLOTS.map(slot => `<span${tip(SLOT_INFO[slot].name)}>${ic('slot-' + slot)}</span>`).join('')}<small></small></div>`;
  let card = '';
  if (it) {
    const price = buyPrice(it), short = !yours && G.denarii < price;
    const wearers = G.roster.filter(g => fits(it, g)).map(g => ({ g, dl: itemDelta(it, g) })).sort((a, b) => b.dl.d - a.dl.d).map(({ g, dl }) => {
      const cur = g.gear[it.slot];
      return `<div class="lrow wearer" style="cursor:default"${tip(`${g.name}, ${CLASSES[g.cls].name}, power ${rating(g)}. Now: ${cur ? RARITY[cur.r] + ' ' + itemName(cur) : 'nothing'}.`)}><div class="grow"><span class="t">${g.name} <small class="inl">${CLASSES[g.cls].name} &middot; power ${rating(g)}</small></span>
          <small>now: ${cur ? `${RARITY[cur.r]} ${itemName(cur)}` : it.slot === 'weapon' ? 'a practice ' + WEAPON_NAMES[g.cls] : 'nothing'}</small></div>
        <span class="end num ${dl.d > 0.05 ? 'good' : dl.d < -0.05 ? 'bad' : 'dim'}">${dl.text}</span>
        ${wearer ? '' : own ? `<button class="mini ${dl.d > 0.05 ? 'primary' : ''}" data-act="equip" data-v="${g.id}" data-w="${it.id}">Give him</button>`
              : `<button class="mini ${dl.d > 0.05 ? 'primary' : ''}" data-act="smithgive" data-v="${it.id}" data-w="${g.id}" ${short ? 'disabled' : ''}>Buy for him</button>`}</div>`;
    }).join('');
    card = `<div class="panel item"><div class="itemhead">${itemArt(it, 72)}<div style="flex:1"><h3>${itemTag(it)}</h3>
      <div class="dim" style="font-size:12px;text-transform:uppercase;letter-spacing:.06em">${SLOT_INFO[it.slot].name}${it.slot === 'weapon' ? ' &middot; ' + CLASSES[it.cls].name : ''}</div>
      <div style="font-size:13px;margin-top:3px">${itemEffect(it)}</div></div></div>
      ${yours ? (() => {
        const rb = reforgeBlock(it), work = Object.keys(FITS).filter(k => FITS[k].weapon === (it.slot === 'weapon'));
        return `<div class="workrow"><span class="lbl"${tip('Work the smith will do on a piece you own, on the racks or on a man.')}>Smith's work</span>
          <button class="mini" data-act="reforge" data-v="${it.id}" ${rb ? 'disabled' : ''}${tip(`Takes it up one grade, to ${it.r < 6 ? RARITY[it.r + 1] : RARITY[6]}, for less than a new piece would cost. ${reforgeLimit() > 1 ? 'Two pieces' : 'One piece'} between games (${reforgesDone()} done). About ${Math.round(masterChance('reforge') * 100)} times in 100 it comes out master-wrought.${rb ? '\n' + rb : ''}`)}>Reforge${it.r < 6 ? ` to ${RARITY[it.r + 1]} &mdash; ${reforgeCost(it)}` : ''}</button>
          ${it.fit ? `<span class="chip gold"${tip(FITS[it.fit].what)}>${FITS[it.fit].name}</span><button class="mini" data-act="strip" data-v="${it.id}" ${stripBlock(it) ? 'disabled' : ''}${tip(`Removes the fitting, so that another can be added.${stripBlock(it) ? '\n' + stripBlock(it) : ''}`)}>Strip it &mdash; ${stripCost(it)}</button>` : work.map(k => { const fb = fitBlock(it, k); return `<button class="mini" data-act="fit" data-v="${it.id}" data-w="${k}" ${fb ? 'disabled' : ''}${tip(`${FITS[k].what}\nOne fitting per piece; it can be removed again for half the cost.${fb ? '\n' + fb : ''}`)}>${FITS[k].name}</button>`; }).join('') + `<small class="dim num">${fitCost(it)}</small>`}</div>`; })() : ''}
      <div class="buyrow" style="margin:0 0 6px">${wearer ? `<small class="dim">Worn by <b>${wearer.name}</b>. Take it off him in his dossier to sell it or hand it on.</small>` : own ? `<button data-act="smithsell" data-v="${it.id}"${tip('He buys back at half the full price.')}>Sell back &mdash; ${Math.round(itemPrice(it) / 2)}</button><small class="dim">It is on your racks. Give it to a man below, or sell it back.</small>`
            : `<button data-act="smithbuy" data-v="${it.id}" ${short ? 'disabled' : ''}${tip('Buy it for the racks, to give out later. Key: B')}>Buy for the racks &mdash; ${price}</button><small class="${short ? 'bad' : 'dim'}">${short ? `You are ${price - G.denarii} denarii short.` : `Leaves you ${G.denarii - price}. Or buy it straight onto a man below.`}</small>`}</div>
      ${wearer ? '' : wearers ? `<div class="sendhead wearhead"><span>Who could wear it, best gain first</span></div><div class="list wearers ${G.roster.filter(g => fits(it, g)).length > 4 ? 'twoup' : ''}" data-pg="wearers" data-pg-at=".wearhead" data-pg-min="2" data-pg-name="the men who could wear it">${wearers}</div>` : `<div class="dim" style="font-size:13px">${it.slot === 'weapon' ? `Only a ${CLASSES[it.cls].name} can use it, and you have none.` : 'You have no one to wear it.'}</div>`}
    </div>`;
  }
  const up = lv < 4 ? SMITH_COST[lv] : 0;
  const forge = `<div class="panel forge"><div class="row">
      <div style="flex:1;min-width:200px"><h3${tip('smithlevel')}>${SMITH_NAMES[lv]} <span class="pips">${'●'.repeat(lv)}${'○'.repeat(4 - lv)}</span></h3>
      <div class="dim forgesays">Offers ${4 + lv} pieces each market week, graded ${range[0]} to ${range[range.length - 1]}.${lv < 4 ? ` <span class="gold">Improved: ${5 + lv} pieces, graded ${RARITY.filter((_, i) => SMITH_ODDS[lv + 1][i] > 0)[0]} to ${RARITY.filter((_, i) => SMITH_ODDS[lv + 1][i] > 0).slice(-1)[0]}.</span>` : ' There is no finer forge in the empire.'}</div></div>
      ${lv < 4 ? `<div style="text-align:right"><button data-act="smithup" ${G.denarii < up ? 'disabled' : ''}>Improve the forge &mdash; ${up}</button>${G.denarii < up ? `<small class="bad" style="display:block;font-size:11px">short by ${up - G.denarii}</small>` : ''}</div>` : ''}
    </div>
    <div class="workrow"><span class="lbl"${tip(`Pay now, 20% over the usual price, and the piece you order is on your racks on the next market week: grade ${RARITY[forgeMax()]}, the best this forge makes. About ${Math.round(masterChance('order') * 100)} times in 100 it comes out master-wrought: permanently better than its grade.`)}>Commission</span>
      ${S.order ? `<b class="gold">${RARITY[S.order.r]} ${S.order.slot === 'weapon' ? WEAPON_NAMES[S.order.cls] : SLOT_INFO[S.order.slot].piece}</b> <small class="dim">ready on the next market week</small>`
        : [...new Set(G.roster.map(g => g.cls))].map(k => `<button class="mini" data-act="smithorder" data-v="weapon" data-w="${k}" ${orderItemBlock('weapon') ? 'disabled' : ''}${tip(`A grade ${RARITY[forgeMax()]} ${WEAPON_NAMES[k]} for ${orderItemCost('weapon')}.`)}>${WEAPON_NAMES[k]}</button>`).join('')
          + ARMOR_SLOTS.map(k => `<button class="mini" data-act="smithorder" data-v="${k}" ${orderItemBlock(k) ? 'disabled' : ''}${tip(`A grade ${RARITY[forgeMax()]} ${SLOT_INFO[k].piece} for ${orderItemCost(k)}.`)}>${SLOT_INFO[k].piece}</button>`).join('')}</div>
    ${outclassed().length ? `<div class="workrow"><span class="lbl">Racks</span><button class="mini ${ui.clearArm ? 'primary' : ''}" data-act="smithclear"${tip(`Sells the ${outclassed().length} spare piece${outclassed().length === 1 ? '' : 's'} that would not improve any of your men and are not the best of their kind on the racks: ${outclassed().map(x => RARITY[x.r] + ' ' + itemName(x)).join(', ')}.`)}>${ui.clearArm ? 'Sure? ' : ''}Sell what no one needs &mdash; ${outclassed().reduce((n, x) => n + Math.round(itemPrice(x) / 2), 0)}</button></div>` : ''}
    ${armourerRow()}
    </div>`;
  return `<div class="fill even">
    <div><h2>For sale <small>${S.stock.length} piece${S.stock.length === 1 ? '' : 's'}</small></h2>
      <div class="daymore mkt">
        <span${tip('denarii')}>purse <b class="num">${G.denarii}</b></span>
        <span${tip('The smith lays out new pieces every market week (every fifth week); what he has not sold is gone.')}>new stock ${dg === 0 ? '<b>this week</b>' : `in <b class="num">${dg}</b> week${dg === 1 ? '' : 's'}`}</span>
        <span${tip('armoury')}><b class="num">${G.armoury.length}</b> spare on your racks</span>
        <span${tip('rarity')}>grades ${RARITY.map((r, k) => `<span class="rar r${k}">${r}</span>`).join('')}</span></div>
      ${paneTabs('sside', [['stock', 'For sale', S.stock.length], ['racks', 'Your armoury', G.armoury.length, TIPS.armoury + ' \u25b2 marks a gain for one of your men.'], ...(kit ? [['kit', 'What your men wear', 0, 'Every man\'s kit, a piece to a slot. Click one to see it.']] : []), ['forge', 'The forge', 0, 'The smith\'s forge and what he makes to order.' + (lv < 4 ? ' It can be improved.' : '')]])}
      <div class="pane" data-pane="smith">${side === 'forge' ? forge : side === 'racks' ? `<div class="panel racks" data-pg="racks" data-pg-name="your racks">${racks}</div>`
        : side === 'kit' ? `<div class="panel kit ${G.roster.length > 4 ? 'two' : ''}" style="--kc:${kitSz}px" data-pg="kit" data-pg-items=".kitrow:not(.head)" data-pg-name="what your men wear">${kitHead}${G.roster.length > 4 ? kitHead : ''}${kit}</div>`
        : `<div class="panel list stall ${S.stock.length > 5 ? 'row8' : ''}" data-pg="stock" data-pg-name="the pieces for sale">${stock}</div>`}</div></div>
    <div><div class="pane" data-pane="piece">${card || '<div class="listnote">Nothing is for sale, on your racks or worn: there is no piece to look at.</div>'}</div></div>
  </div>`;
}

// ---------- the dynasty ----------

const cap1 = t => t[0].toUpperCase() + t.slice(1);

// What the family holds, for the Chronicle.
function dynastyPanel() {
  const D = G.dynasty;
  if (D.gen === 1 && !D.history.length) return '';
  const boons = D.boons.map(b => `<span class="chip gold"${tip(BOONS[b].desc)}>${BOONS[b].name}</span>`).join('') || '<span class="dim">No boons yet.</span>';      // what each gives, when the mouse rests on it
  const tree = Object.keys(D.tree).filter(k => D.tree[k]).map(k => `<div class="dline"${tip(LEGACY_TREE[k].desc(D.tree[k]))}><b>${LEGACY_TREE[k].name}</b> <span class="pips">${'●'.repeat(D.tree[k])}</span> <span class="dim">${LEGACY_TREE[k].desc(D.tree[k])}</span></div>`).join('');
  const past = D.history.slice(-4).reverse().map(h => `<div class="dline"><b>${cap1(ordinal(h.gen))}</b> <span class="dim">${h.days} weeks &middot; the ${h.tier} &middot; ${h.fame} fame &middot; ${h.wins} victories &middot; left ${h.earned} legacy</span></div>`).join('');
  return `<div class="subhead"><span>The dynasty</span><small>${ordinal(D.gen)} generation &middot; ${D.points} legacy unspent</small></div><div class="readymen">${boons}</div>
    ${tree ? `<div class="subhead"><span>What the house has learned</span></div>${tree}` : ''}${past ? `<div class="subhead"><span>Those who came before</span><small>${D.history.length > 4 ? 'the last four' : ''}</small></div>${past}` : ''}`;
}

// The succession, shown when debt has taken the ludus or its cells stand empty. Four steps; it cannot be closed.
function ruinModal() {
  const R = G.ruin, D = G.dynasty;
  const steps = `<div class="dim" style="font-size:11px;text-transform:uppercase;letter-spacing:.1em;margin-bottom:6px">The succession &middot; ${R.step + 1} of 4</div>`;
  if (R.step === 0) {
    const h = D.history[D.history.length - 1];
    const fall = R.why === 'field'
      ? '<h2>Nobody comes home</h2><p>The last of the men you marched out with is dead on the road, a long way from the sand, and there is nobody left to stand between you and whoever killed them. The school waits a week for its lanista, and then another. The gates are chained shut.</p>'
      : R.why === 'empty'
      ? '<h2>The gates are chained</h2><p>Your cells are empty and your purse cannot fill them. A school with no men is no school: the gates are chained shut, and the house is sold for what its walls will fetch.</p>'
      : '<h2>The creditors come</h2><p>The weeks of grace are spent and the purse is still empty. They arrive at dawn with soldiers and a magistrate\'s seal, and take the ludus, the men and the keys.</p>';
    return `${steps}${fall}
      <p>But a house is more than its walls. Your heir will begin again, and the family keeps what this ludus earned.</p>
      <ul><li>Lasted <b class="num">${h.days}</b> weeks</li><li>Reached the <b>${h.tier}</b> with <b class="num">${h.fame}</b> fame</li><li>Won <b class="num">${h.wins}</b> bouts</li></ul>
      <p>The house earns <b class="gold num">${R.earned}</b> legacy${D.points > R.earned ? `, and holds <b class="num">${D.points}</b> in all` : ''}.</p>
      <div class="row"><button class="primary" data-act="ruinstep" data-v="${G.roster.length ? 1 : R.offers.length ? 2 : 3}">Send for your heir</button></div>`;      // with nobody left to smuggle out, that step is passed over
  }
  if (R.step === 1) {
    const men = G.roster.map(g => `<p><button class="${R.fighter === g.id ? 'primary' : ''}" data-act="ruinpick" data-v="${g.id}">${g.name}</button>
      <span class="dim">${RANKS[g.rank].name} ${CLASSES[g.cls].name}, ${g.wins} victories, might ${Math.round(power(g))}</span></p>`).join('');
    return `${steps}<h2>One man goes with him</h2>
      <p>There is time to get one fighter out through the kitchen gate before the seal goes on the doors. He will arrive with nothing but his skill, and less of that than he had: a hard road wears a man down.</p>
      ${men || '<p class="dim">There is nobody left to send.</p>'}
      <p><button class="${R.fighter === null ? 'primary' : ''}" data-act="ruinpick" data-v="0">Send no one</button></p>
      <div class="row"><button class="primary" data-act="ruinstep" data-v="${R.offers.length ? 2 : 3}">Continue</button></div>`;
  }
  if (R.step === 2) {
    const cards = R.offers.map(b => `<div class="panel" style="margin:8px 0;padding:10px;${R.boon === b ? 'border-color:var(--gold)' : ''}">
      <b class="gold">${BOONS[b].name}</b> <span class="chip">${['', 'Common', 'Uncommon', 'Rare'][BOONS[b].tier]}</span>
      <div style="margin:4px 0 8px">${BOONS[b].desc}</div>
      <button class="${R.boon === b ? 'primary' : ''}" data-act="ruinboon" data-v="${b}">${R.boon === b ? 'Chosen' : 'Keep this'}</button></div>`).join('');
    return `${steps}<h2>What the family keeps</h2>
      <p>Not everything can be carried out of a ruin. Choose one of these; it stays with the house for every generation to come.</p>
      ${cards}
      <div class="row"><button class="primary" data-act="ruinstep" data-v="3" ${R.boon ? '' : 'disabled'}>Continue</button></div>`;
  }
  const rows = Object.keys(LEGACY_TREE).map(k => {
    const T = LEGACY_TREE[k], l = D.tree[k] || 0, c = legacyCost(k);
    return `<div class="panel"><div class="row"><div style="flex:1;min-width:200px"><b>${T.name}</b> <span class="pips">${'●'.repeat(l)}${'○'.repeat(T.cost.length - l)}</span>
      <div class="dim" style="font-size:13px">${c === null ? T.desc(l) : (l ? T.desc(l) + ' Next: ' : '') + T.desc(l + 1)}</div></div>
      ${c === null ? '<span class="dim">Complete</span>' : `<button data-act="ruinbuy" data-v="${k}" ${D.points < c ? 'disabled' : ''}>${c} legacy</button>`}</div></div>`;
  }).join('');
  return `${steps}<h2>The family ledger</h2>
    <p>Legacy buys lasting advantages for every heir. What you do not spend now is kept for the next time. <b class="gold num">${D.points}</b> legacy to spend.</p>
    <div class="ledgrid">${rows}</div>
    <div class="row"><button class="primary" data-act="ruinstart">Begin as the heir</button></div>`;
}
function refreshRuin() { modalQueue[0] = ruinModal(); paintModal(); }

function heirIntro() {
  const D = G.dynasty, kept = D.boons.map(b => `<li><b>${BOONS[b].name}.</b> ${BOONS[b].desc}</li>`).join('');
  const tree = Object.keys(D.tree).filter(k => D.tree[k]).map(k => `<li><b>${LEGACY_TREE[k].name}.</b> ${LEGACY_TREE[k].desc(D.tree[k])}</li>`).join('');
  showModal(`<h2>The ${ordinal(D.gen)} generation</h2>
    <p>The old ludus is sealed and sold. You have a rented yard, ${G.roster.length} fighters and ${G.denarii} denarii, and the name of a house that has done this before.</p>
    ${kept || tree ? `<p>What the family kept:</p><ul>${kept}${tree}</ul>` : ''}
    ${okBtn('Open the gates')}`);
}

function provincePanel() {
  const M = wildMap(), relics = M.relics.map(k => RELICS[k].name).join(', '), lead = eagleLead();
  if (!M.cleared && !M.story && wildExplored() < 0.005) return '';
  return `<div class="subhead"><span>The province</span><small>${Math.round(wildExplored() * 100)}% of the country walked &middot; ${M.cleared} places dealt with${relics ? ` &middot; found: ${relics}` : ''}</small></div>
    ${lead ? `<div class="quietnote"><b>The eagle of the Seventeenth.</b> ${lead}</div>` : ''}`;
}

const LOG_FILTERS = [['all', 'Everything'], ['gold', 'Great weeks'], ['good', 'Good news'], ['bad', 'Bad news']];
const LOG_ABOUT = [['all', 'Any matter'], ['sand', 'The sand'], ['road', 'The road'], ['house', 'The house'], ['men', 'The men']];
function viewChronicle() {
  const f = LOG_FILTERS.some(x => x[0] === ui.lfilter) ? ui.lfilter : 'all';
  const topic = LOG_ABOUT.some(x => x[0] === ui.ltopic) ? ui.ltopic : 'all';
  const shown = G.log.filter(e => (f === 'all' || e.k === f) && logTopic(e, topic));
  // the days, newest first, each under its own heading
  // A page holds what the pane can show without scrolling. It is reckoned in pixels: a day's heading, and each entry by
  // the lines it will fold to (about 76 letters to a line of this column), against the room under the record house's picture
  // (as the pane was last measured: logFit).
  const LOG_ROOM = ui.logRoom || 308, pages = [[]]; { let used = 0, d0 = null; for (const e of shown.slice().reverse()) { const cost = (e.d !== d0 ? 22 : 0) + 3 + 17.6 * Math.max(1, Math.ceil(String(e.t).replace(/<[^>]+>/g, '').length / 76)); if (used + cost > LOG_ROOM && pages[pages.length - 1].length) { pages.push([]); used = 0; d0 = null; } used += cost + (e.d !== d0 && !used ? -5 : 0); d0 = e.d; pages[pages.length - 1].push(e); } }
  const pg = clamp(ui.lpage || 0, 0, pages.length - 1); ui.lpage = pg;
  const pager = pages.length > 1 ? `<span class="pager"><button class="mini" data-act="lpage" data-v="-1" ${pg === 0 ? 'disabled' : ''}${tip('The page of newer entries.')} aria-label="Newer">&lsaquo;</button><span${tip(`Page ${pg + 1} of ${pages.length}: ${shown.length} of the last ${G.log.length} entries.`)}>${pg + 1} / ${pages.length}</span><button class="mini" data-act="lpage" data-v="1" ${pg >= pages.length - 1 ? 'disabled' : ''}${tip('The page of older entries.')} aria-label="Older">&rsaquo;</button></span>` : '';
  let rows = '', day = null;
  for (const e of pages[pg]) {
    if (e.d !== day) { day = e.d; const ago = G.day - e.d, P = G.dayPurse || {}, net = P[e.d] !== undefined && P[e.d - 1] !== undefined ? P[e.d] - P[e.d - 1] : null;
      rows += `<div class="dayhead"><b>Week ${e.d}</b><span>${ago === 0 ? 'this week' : ago === 1 ? 'last week' : ago + ' weeks ago'}${gamesOn(e.d) ? ' &middot; a games week' : e.d > 0 && e.d % MARKET_EVERY === 0 ? ' &middot; market week' : ''}${net !== null ? ` &middot; <b class="num ${net < 0 ? 'bad' : net > 0 ? 'good' : 'dim'}"${tip('What the purse gained or lost over that whole week, everything counted.')}>${net > 0 ? '+' : ''}${net}</b> denarii` : ''}</span></div>`; }
    rows += `<div class="entry ${e.k}">${e.t}</div>`;
  }
  const count = k => G.log.filter(e => e.k === k).length;
  const filters = LOG_FILTERS.map(([k, n]) => `<button class="${f === k ? 'on' : ''}" data-act="lfilter" data-v="${k}">${n}${k === 'all' ? '' : ` <span class="num">${count(k)}</span>`}</button>`).join('');
  const abouts = LOG_ABOUT.map(([k, n]) => `<button class="${topic === k ? 'on' : ''}" data-act="ltopic" data-v="${k}"${k === 'all' ? '' : tip(`Only what concerns ${n.toLowerCase()}, picked out by the words in each entry.`)}>${n}${k === 'all' ? '' : ` <span class="num">${G.log.filter(e => (f === 'all' || e.k === f) && logTopic(e, k)).length}</span>`}</button>`).join('');
  // where the house stands
  const t = tier(), nextFame = t < TIERS.length - 1 ? TIERS[t + 1].fame : FINAL_FAME, base = TIERS[t].fame, T = G.tally, fought = T.wins + T.losses;
  const place = G.houses.filter(H => H.prestige > G.fame).length + 1;
  const standing = `<div class="panel housestand">
      <div class="kvs">
        <div><span>Week</span><b class="num">${G.day}</b><small>${G.dynasty.gen > 1 ? ordinal(G.dynasty.gen) + ' generation' : 'of this ludus'}</small></div>
        <div><span>Bouts</span><b class="num">${T.wins}&ndash;${T.losses}</b><small>${fought ? Math.round(T.wins / fought * 100) + '% won' : 'none fought yet'}</small></div>
        <div><span>Standing</span><b class="num">${cap1(ordinal(place))}</b><small>of ${G.houses.length + 1} schools</small></div>
        <div><span>Fallen</span><b class="num ${G.fallen.length ? 'bad' : ''}">${G.fallen.length}</b><small>${G.roster.length} in the cells now</small></div>
      </div>
      <div class="famerow"${tip('fame')}><span>${TIERS[t].name}</span>${bar('prog', G.fame - base, nextFame - base)}<b class="num">${G.fame}</b></div>
      <div class="dim" style="font-size:12px">${G.won ? 'The Great Arena is won. Everything after this is glory.' : t < TIERS.length - 1 ? `${nextFame - G.fame} more fame opens the ${TIERS[t + 1].name}: richer purses, harder men.` : `${Math.max(0, nextFame - G.fame)} more fame brings the final games.`}</div>
    </div>`;
  // the men who have done most for it
  const lead = (label, key, unit) => { const g = G.roster.slice().sort((a, b) => b[key] - a[key])[0]; return g && g[key] > 0 ? `<div><span>${label}</span><b>${g.name}</b><small>${g[key]} ${unit}${g[key] === 1 ? '' : 's'}</small></div>` : ''; };
  const honours = lead('Most victories', 'wins', 'win') + lead('Most kills', 'kills', 'kill') + lead('Most famous', 'fame', 'fame');
  // the years: where the house stood on each games week
  const A = (G.annals || []).slice(-40), top = Math.max(1, ...A.map(x => x.f));
  const years = A.length > 1 ? `<div class="subhead"><span>The years</span><small>fame on each market week</small></div><div class="yearsbox"><div class="spark years"${tip(`Fame at each market week, from week ${A[0].d} to week ${A[A.length - 1].d}: ${A[0].f} to ${A[A.length - 1].f}. The marks are where each greater arena opens.`)}>${A.map(x => `<i style="height:${Math.max(4, Math.round(x.f / top * 100))}%"${tip(`Week ${x.d}: ${x.f} fame, ${x.w} won and ${x.l} lost, ${x.c} denarii.`)}></i>`).join('')}${TIERS.filter(x => x.fame > 0 && x.fame < top).map(x => `<u style="bottom:${Math.round(x.fame / top * 100)}%"></u>`).join('')}</div></div>` : '';
  const dyn = dynastyPanel();
  const tabs = [['house', 'The house'], ['deeds', `Deeds <span class="num">${deedCount()}/${DEEDS.length}</span>`], ['records', 'Records'], ['men', `The men <span class="num">${G.fallen.length + (G.alumni || []).length}</span>`]].concat(dyn ? [['dynasty', 'Dynasty']] : []);
  const ct = tabs.some(x => x[0] === ui.ctab) ? ui.ctab : 'house';
  let right;
  if (ct === 'deeds') {
    const row = D => { const day = (G.deeds || {})[D.id], at = D.at ? D.at() : null;
      return `<div class="deed ${day ? 'done' : ''}"${tip(`${D.name}: ${D.what}${day ? `\nDone on week ${day}.` : at ? `\n${Math.min(at[0], at[1])} of ${at[1]} so far.` : '\nNot yet.'}`)}><b>${D.name}</b><small>${D.what}</small><span class="num">${day ? 'week ' + day : at ? `${Math.min(at[0], at[1])}/${at[1]}` : '&mdash;'}</span></div>`; };
    right = `<div class="deeds"${tip('Each deed can be earned once. If the house falls, every deed is worth one legacy point to the heir.')}>${DEEDS.map(row).join('')}</div>`;
  } else if (ct === 'records') {
    const R = G.records || {}, rec = (label, k, fmt, none) => { const x = R[k]; return `<div${x ? tip(`${x.who}, against ${x.vs || 'the field'}, on week ${x.day}.`) : ''}><span>${label}</span><b class="num ${x ? '' : 'dim'}">${x ? fmt(x.v) : '&mdash;'}</b><small>${x ? `${x.who} &middot; week ${x.day}` : none}</small></div>`; };
    const count = (label, v, sub) => `<div><span>${label}</span><b class="num ${v ? '' : 'dim'}">${v || 0}</b><small>${sub}</small></div>`;
    right = `<div class="subhead"><span>The best of the house</span><small>in a single bout won</small></div><div class="panel recbox"><div class="kvs three recs">
        ${rec('Richest purse', 'purse', v => v, 'no bout won yet')}${rec('Most fame', 'fame', v => '+' + v, 'no bout won yet')}${rec('Biggest wager won', 'wager', v => v, 'no wager won yet')}
        ${rec('Quickest win', 'quick', v => v + 's', 'no bout won yet')}${rec('Longest fight won', 'long', v => v + 's', 'no bout won yet')}${rec('Loudest crowd', 'crowd', v => v + '%', 'no bout won yet')}</div></div>
      <div class="subhead"><span>The tally</span></div><div class="panel recbox"><div class="kvs three recs">
        ${count('Longest run', G.bestStreak, 'victories in a row')}${count('Clean sweeps', G.sweeps, 'whole cards won')}${count('Festival crowns', trophies(), 'held by the house')}
        ${count('Laurels', (G.laurels || []).filter(x => !x.hid).length, 'tournaments won')}${count('Title defences', G.title && G.title.house === null ? G.title.defences : 0, G.title && G.title.house === null ? `${G.title.name} holds it` : 'the title is not yours')}${count('Bounties', wildMap().bounties, 'taken in the province')}
        ${count('Places dealt with', wildMap().cleared, 'out in the country')}${count('Regions safe', safeRegions().length, `of ${Object.keys(regionTally()).length}`)}${count('Deeds', deedCount(), `of ${DEEDS.length}`)}</div></div>`;
  } else if (ct === 'men') {
    const WHY = { freed: 'freed', sold: 'sold', deserted: 'ran' };
    const fallen = G.fallen.slice(-12).reverse().map(x => `<div class="lrow" style="cursor:default"${tip(`${x.name}${CLASSES[x.cls] ? ', ' + CLASSES[x.cls].name : ''}: ${x.wins} ${x.wins === 1 ? 'victory' : 'victories'}. Died on week ${x.day}${x.by ? ', killed by ' + x.by : ''}.`)}><div class="grow"><span class="t">${x.name}</span></div><span class="end dim">${x.wins}W &middot; week ${x.day}</span></div>`).join('');
    const gone = (G.alumni || []).slice(-9).reverse().map(x => `<div class="lrow" style="cursor:default"${tip(`${x.name}${CLASSES[x.cls] ? ', ' + CLASSES[x.cls].name : ''}: ${x.wins} ${x.wins === 1 ? 'victory' : 'victories'}, ${x.kills} kill${x.kills === 1 ? '' : 's'}. ${x.why === 'freed' ? 'Given his freedom' : x.why === 'sold' ? 'Sold' : 'Ran'} on week ${x.day}.`)}><div class="grow"><span class="t">${x.name}</span></div><span class="end ${x.why === 'freed' ? 'gold' : 'dim'}">${WHY[x.why] || x.why} &middot; week ${x.day}</span></div>`).join('');
    right = `${honours ? `<div class="subhead"><span>Honours</span><small>of the men you have now</small></div><div class="panel recbox"><div class="kvs three">${honours}</div></div>` : ''}
      <div class="subhead"><span>The fallen</span><small>${G.fallen.length}${G.fallen.length > 12 ? ', the last twelve shown' : ''}</small></div>${fallen ? `<div class="panel list tight threeup menlist">${fallen}</div>` : '<div class="quietnote">No fighter of this house has died yet.</div>'}
      <div class="subhead"><span>Those who left</span><small>${(G.alumni || []).length}${(G.alumni || []).length > 9 ? ', the last nine shown' : ''}</small></div>${gone ? `<div class="panel list tight threeup menlist">${gone}</div>` : '<div class="quietnote">Nobody has been sold, freed or lost to the road.</div>'}`;
  } else if (ct === 'dynasty') {
    right = dyn;
  } else {
    right = `${standing}${years}${provincePanel()}
      <div class="row annacts"><button class="mini" data-act="tuton"${tip('steward')}>Summon the steward (tutorial)</button><button class="mini" data-act="askreset">Abandon this ludus and start anew</button></div>`;
  }
  // Each column's heading shares a line with its tabs, and the pager stands with the second row of them: the room under
  // the picture goes to the log and the annals.
  return `<div class="fill">
    <div><div class="chead"><h2${tip(`${shown.length} of the last ${G.log.length} entries.`)}>Chronicle</h2><div class="subtabs logtabs">${filters}<button class="copy" data-act="lcopy" ${shown.length ? '' : 'disabled'}${tip('Copies what is listed here, every page of it, as plain text: to keep the story of the house, or to send it to somebody.')}>${ui.lcopied === G.day + ':' + shown.length ? 'Copied' : 'Copy'}</button></div></div>
      <div class="subtabs logtabs about">${abouts}${pager}</div>
      <div class="pane" data-pane="log-${f}-${topic}-${pg}"><div class="panel log">${rows || '<div class="dim">Nothing of that kind has happened yet.</div>'}</div></div></div>
    <div><div class="chead"><h2>Annals</h2><div class="subtabs logtabs">${tabs.map(([k, n]) => `<button class="${ct === k ? 'on' : ''}" data-act="ctab" data-v="${k}"${k === 'deeds' ? tip('Achievements of the house, each earned once. Each is worth one legacy point to the heir if the house falls.') : ''}>${n}</button>`).join('')}</div></div>
      <div class="pane" data-pane="annals-${ct}">${right}</div></div>
  </div>`;
}

// The whole man as the arena draws him, in what he wears now, against the arena's wall and sand. (house: a rival
// school, whose colours he then wears: the encyclopedia shows a man of each, and the beasts, which stand further
// back from their heads than a man does and are given a wider picture.)
function paintFigure(cv, g, house) {
  if (!cv.dots) cv.dots = [cv.width / 4, cv.height / 4];      // (it is written into the page four pixels to the dot, and then fitted to the place it has there: dotFit in art.js)
  const [w, h] = cv.dots, k = dotPlace(cv) ? dotFit(cv, w, h) : cv.width / w, ctx = cv.getContext('2d');
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#54433a'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#483930';
  for (let y = 4, r = 0; y < h - 8; y += 6, r++) { ctx.fillRect(0, y, w, 1); for (let x = r % 2 ? 4 : 10; x < w; x += 12) ctx.fillRect(x, y - 5, 1, 5); }
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, w, 2);
  ctx.fillStyle = '#c9a763'; ctx.fillRect(0, h - 8, w, 8); ctx.fillStyle = '#a88a52'; ctx.fillRect(0, h - 8, w, 1);
  drawSprite(ctx, { x: Math.round(w / 2) + (g.beast ? 4 : -4), y: Math.round(h) - 4, facing: 1, g, team: house ? 1 : 0, col: house ? house.col : TEAM_COL[0], colD: house ? house.colD : TEAM_DARK[0],
    moving: false, walk: 0, clock: 0, atkAnim: 0, flash: 0, down: false, snare: 0, slash: 0,
    hurt: g.hp < maxHp(g) * 0.3 ? 3 : g.hp < maxHp(g) * 0.55 ? 2 : g.hp < maxHp(g) * 0.8 ? 1 : 0 });
}

// (root: only those in it, for the rows of a list that a page has just been turned to)
function paintPortraits(root) {
  const R = root || document;
  R.querySelectorAll('[data-item]').forEach(paintItem);
  R.querySelectorAll('[data-portrait]').forEach(cv => { const g = byId(cv.dataset.portrait); if (g) drawPortrait(cv, g, 0); });
  R.querySelectorAll('[data-figure]').forEach(cv => { const g = byId(cv.dataset.figure); if (g) paintFigure(cv, g); });
  R.querySelectorAll('[data-rportrait]').forEach(cv => {
    const [hid, gid] = cv.dataset.rportrait.split(':');
    const V = visitorOf(hid), g = (V ? V.men : houseOf(hid).roster).find(x => x.id === +gid), d = V || houseDef(hid);
    if (g) drawPortrait(cv, g, 1, d.col, d.colD);
  });
  R.querySelectorAll('[data-mportrait]').forEach(cv => { const g = G.market.find(m => m.id === +cv.dataset.mportrait) || (G.auction && G.auction.g.id === +cv.dataset.mportrait ? G.auction.g : null); if (g) drawPortrait(cv, g, 0); });
  R.querySelectorAll('[data-folk]').forEach(cv => { const who = folkSaid(cv.dataset.folk); if (who) drawPortrait(cv, who[0], 1, who[1], who[2]); });
}
// Whose face a canvas asks for, of those who are no fighters ("house:" and the name of a house, "patron:" and which,
// "post:" and the post, "hire:" and the number of one who asks for a post), as the campaign has him this week → the
// stand-in for him that the portrait painter takes, and the two colours of his house. The lanista of a house in an
// open feud with yours scowls; a patron who trusts you is pleased; and a post that nobody holds is its wall, with the
// tool of the post on it.
function folkSaid(said) {
  const [kind, key] = said.split(':');
  if (kind === 'house') { const d = houseDef(key), H = houseOf(key); return d && FOLK[key] ? [folkMan(FOLK[key], d.lanista, 0, H && H.grudge >= 40 ? 'angry' : ''), d.col, d.colD] : null; }
  if (kind === 'patron') return PATRONS[key] && FOLK[key] ? [folkMan(FOLK[key], PATRONS[key].name, 0, G.patrons[key] >= 60 ? 'proud' : '')] : null;
  if (kind === 'post') { const st = G.staff[key]; return FOLK_POST[key] ? [st ? folkMan(folkFace(st.name, key), st.name, st.skill) : folkMan(folkVacant(key))] : null; }
  if (kind === 'hire') { const h = G.hires.find(x => x.id === +key); return h ? [folkMan(folkFace(h.name, h.role), h.name, h.skill)] : null; }
  return null;
}

// ---------- events and end states ----------

// ---- a matter that wants an answer ----
// Where each kind of thing happens, for the picture over it: the yard unless it is somewhere else.
const EVENT_SCENE = {
  market: ['volunteer', 'merchant', 'fugitive', 'cargo', 'coins', 'hound', 'thief'],
  smith: ['smithCart', 'dig'],
  facilities: ['healer', 'masseur', 'fever', 'meat', 'rats', 'tax'],
  patrons: ['feast', 'dinner', 'vigil', 'omen', 'rites', 'sponsor', 'fix', 'foundersDay', 'noble', 'widow'],
  arena: ['gift', 'graffiti', 'poet', 'sculptor', 'admirers', 'tout'],
  rivals: ['poach', 'poison', 'truce', 'sparring', 'boast', 'spy', 'slander', 'editorsEar', 'defector'],
};
function eventScene(id) {
  const E = EVENTS[id];
  if (E.wild) return '';
  if (E.field) return 'contracts';
  for (const k in EVENT_SCENE) if (EVENT_SCENE[k].includes(id)) return k;
  return 'ludus';
}
let evFaces = [];
// Who speaks to you in an event from outside the school: the lanista of the house it names, or one of the three powers.
const EVENT_SPEAKS = { poach: 'house', truce: 'house', slander: 'house', sparring: 'house', boast: 'house', dinner: 'patron:magistrate', vigil: 'patron:temple', sponsor: 'patron:guild' };
// Whoever it concerns, with his face: whoever speaks in it (as folkSaid has him, with how he stands towards you),
// the men named in it, or the stranger at the gate.
function eventPeople(c, id) {
  evFaces = [];
  const said = EVENT_SPEAKS[id] === 'house' ? (c && c.h && houseDef(c.h) ? 'house:' + c.h : '') : EVENT_SPEAKS[id] || '', who = said && folkSaid(said);
  if (who) { const k = said.split(':')[1], f = G.patrons[k]; evFaces.push({ speaks: who, note: f === undefined ? `${houseDef(k).name} &middot; ${feudWord(houseOf(k).grudge).toLowerCase()}` : `${STANDING.find(([m]) => f >= m)[1]} &middot; favour ${Math.round(f)}` }); }
  for (const k of ['g', 'a', 'b']) { const v = c && c[k], g = typeof v === 'number' ? byId(v) : v && v.stats && v.name ? v : null; if (g && !evFaces.includes(g)) evFaces.push(g); }
  if (c && c.h && c.r) { const H = houseOf(c.h), g = H && H.roster.find(x => x.id === c.r); if (g) evFaces.push(g); }
  if (!evFaces.length) return '';
  return `<div class="evwho">${evFaces.map((g, i) => g.speaks ? `<div><canvas width="96" height="112" data-evface="${i}"></canvas><div><b>${g.speaks[0].name}</b><small>${g.note}</small></div></div>` : `<div><canvas width="96" height="112" data-evface="${i}"></canvas><div><b>${g.name}</b><small>${CLASSES[g.cls] ? CLASSES[g.cls].name : ''} &middot; power ${rating(g)}${G.roster.includes(g) ? ` &middot; ${g.wins}W ${g.losses}L` : ' &middot; a stranger'}</small>
      ${G.roster.includes(g) ? `<div class="evbars"><span${tip('health')}>${bar('hp', g.hp, maxHp(g))}</span><span${tip('fatigue')}>${bar('fat', g.fatigue, 100)}</span><span${tip('morale')}>${bar('mor', g.morale, 100)}</span></div>` : ''}</div></div>`).join('')}</div>`;
}
const eventArt = id => { const sc = eventScene(id), y = $('#yard'); return sc ? `<canvas class="evart" data-evart="${sc}" width="${y && y.width > 100 ? y.width : 1180}" height="${y && y.width > 100 ? y.height : 380}"></canvas>` : ''; };
function paintEventArt() {
  document.querySelectorAll('[data-evface]').forEach(cv => { const g = evFaces[+cv.dataset.evface]; if (g) try { if (g.speaks) drawPortrait(cv, g.speaks[0], 1, g.speaks[1], g.speaks[2]); else drawPortrait(cv, g, 0); } catch (e) { cv.style.display = 'none'; } });
  document.querySelectorAll('[data-evart]').forEach(cv => {
    try { const T = performance.now() / 1000; if (cv.dataset.evart === 'ludus') drawYard(cv, T); else drawPlace(cv, T, cv.dataset.evart); sceneShade(cv, cv.width / 590, true); } catch (e) { cv.style.display = 'none'; }
  });
}
// How things stood before an answer was given, and what the answer changed: shown under the outcome so that nobody has
// to take the telling's word for it.
function eventSnap() {
  const men = {}; for (const g of G.roster) men[g.id] = { name: g.name, morale: g.morale, fatigue: g.fatigue, injury: g.injury, hp: g.hp, str: g.stats.str, agi: g.stats.agi, skl: g.stats.skl, traits: g.traits.slice(), xp: g.xp || 0 };
  const feud = {}; for (const H of G.houses) feud[H.id] = H.grudge;
  return { den: G.denarii, fame: G.fame, pat: Object.assign({}, G.patrons), men, feud, arm: G.armoury.length };
}
function eventDiff(b) {
  const out = [], add = (text, cls) => out.push(`<span class="chip ${cls || ''}">${text}</span>`), sg = n => (n > 0 ? '+' : '&minus;') + Math.abs(Math.round(n));
  if (G.denarii !== b.den) add(`${sg(G.denarii - b.den)} denarii`, G.denarii > b.den ? 'gold' : 'red');
  if (G.fame !== b.fame) add(`Fame ${sg(G.fame - b.fame)}`, G.fame > b.fame ? 'gold' : 'red');
  for (const k in b.pat) if (Math.round(G.patrons[k] - b.pat[k])) add(`${PATRONS[k].name.replace(/^The /, '')} ${sg(G.patrons[k] - b.pat[k])}`, G.patrons[k] > b.pat[k] ? 'good' : 'red');
  for (const H of G.houses) { const d = Math.round(H.grudge - (b.feud[H.id] || 0)); if (d) add(`Feud with ${houseDef(H.id).name} ${sg(d)}`, d > 0 ? 'red' : 'good'); }
  if (G.armoury.length > b.arm) add(`${G.armoury.length - b.arm} piece${G.armoury.length - b.arm === 1 ? '' : 's'} for the racks`, 'gold');
  for (const g of G.roster) if (!b.men[g.id]) add(`${g.name} joins the ludus`, 'gold');
  for (const id in b.men) if (!G.roster.some(g => g.id === +id)) add(`${b.men[id].name} is gone`, 'red');
  // what it did to each man; the same thing done to several is said once
  const per = [];
  for (const g of G.roster) {
    const o = b.men[g.id]; if (!o) continue;
    const bits = [];
    for (const k of STATS) if (g.stats[k] > o[k]) bits.push([`${STAT_NAMES[k]} +${g.stats[k] - o[k]}`, 1]);
    for (const t of g.traits) if (!o.traits.includes(t) && TRAITS[t]) bits.push([`now ${TRAITS[t].name}`, TRAITS[t].good ? 1 : -1]);
    if (g.injury > o.injury) bits.push([`laid up ${g.injury} week${g.injury === 1 ? '' : 's'}`, -1]); else if (g.injury < o.injury) bits.push([g.injury ? `mends sooner (${g.injury}d)` : 'healed', 1]);
    if (Math.round(g.hp - o.hp) > 0 && g.injury >= o.injury) bits.push([`health ${sg(g.hp - o.hp)}`, 1]);
    if (Math.round(g.morale - o.morale)) bits.push([`morale ${sg(g.morale - o.morale)}`, g.morale > o.morale ? 1 : -1]);
    if (Math.round(g.fatigue - o.fatigue)) bits.push([`fatigue ${sg(g.fatigue - o.fatigue)}`, g.fatigue < o.fatigue ? 1 : -1]);
    if ((g.xp || 0) > o.xp) bits.push([`experience +${(g.xp || 0) - o.xp}`, 1]);
    for (const [t, good] of bits) { let e = per.find(x => x.t === t); if (!e) per.push(e = { t, good, who: [] }); e.who.push(g.name); }
  }
  for (const e of per) add(`${e.who.length >= 3 && e.who.length === G.roster.length ? 'Every man' : e.who.length > 3 ? e.who.length + ' men' : e.who.join(', ')}: ${e.t}`, e.good > 0 ? 'good' : 'red');
  return out.length ? `<div class="evfx"><span class="lbl">What changed</span>${out.join('')}</div>` : '';
}
function showEvent() {
  const pe = G.pendingEvent;
  if (pe && pe.c && pe.c.job !== undefined && { thief: 1, omen: 1, brawl: 1 }[pe.id]) pe.id = 'job' + pe.id[0].toUpperCase() + pe.id.slice(1);      // a save from when three events of the road went by the names of three at the school
  if (!pe || !EVENTS[pe.id]) { G.pendingEvent = null; return; }
  const E = EVENTS[pe.id];
  if (typeof landStage === 'function' && landStage(pe)) return;      // the story or the quest of a place that has a picture: told there, beside it, and not in a window (lands.js)
  const btns = E.opts.map((o, i) => { const ok = !o.ok || o.ok(pe.c); return `<button class="evopt" data-act="evopt" data-v="${i}" ${ok ? '' : 'disabled'}><span class="k">${i + 1}</span><span>${o.label(pe.c)}</span>${ok ? '' : '<small>not possible now</small>'}</button>`; }).join('');
  const tt = tutorState(), first = (tt.on || tt.hints) && !tt.seen.event;
  if (first) { tt.seen.event = true; save(); }
  showModal(`<div class="ev">${eventArt(pe.id)}<h2>${E.title}</h2>${eventPeople(pe.c, pe.id)}<p class="evtext">${E.text(pe.c)}</p>${first ? '<p class="evnote"><b>Your steward:</b> events like this come up every few weeks, dominus. Every answer has a cost. After you choose, I will show you what changed. A greyed-out answer is one you cannot afford, or do not qualify for, this week.</p>' : ''}
    <div class="evopts">${btns}</div>
    <div class="evfoot"><span>Your purse: <b class="num ${G.denarii < 0 ? 'bad' : ''}">${G.denarii}</b> denarii</span><span>Keys 1&ndash;${E.opts.length} answer</span></div></div>`);
  SFX.ui('scroll');
}

function checkEnd() {
  if (titleOn()) return;      // (not over the main menu: it is said when the player goes on)
  if (G.ruin && !ui.ruinShown) { ui.ruinShown = true; modalQueue.length = 0; showModal(ruinModal()); return; }
  if (G.over && !ui.overShown) {
    ui.overShown = true;
    const why = 'Your cells are empty and your purse cannot fill them. The gates are chained shut.';
    showModal(`<h2>The ludus falls</h2><p>${why}</p><p class="dim">You lasted ${G.day} weeks and earned ${G.fame} fame.</p>
      <div class="row"><button class="primary" data-act="reset">Begin again</button></div>`);
  }
  if (G.won && !G.wonShown) {
    G.wonShown = true; save(); playtestSaw('games won');
    showModal(`<h2>Ave, lanista</h2><p>Your fighters stand alone on the sand of the Great Arena. The Emperor rises. Fifty thousand voices shout the name of your house.</p>
      <p>You have won the Emperor's Games on week ${G.day}. The ludus is yours to run for as long as you like.</p>${okBtn('Glory')}`);
  }
}

// ---------- arena overlay ----------

let fight = null;

// What a man is told before the first fight he may put his own hands into: how it is fought. It is said once to a
// school that is being taught its trade (the steward's notes), and once to anybody at all who has not heard it on this
// machine (ui.handsTold), since a school that learned to fight by watching would otherwise walk out onto the sand and
// find a sword in its hand. True if it was said: the fight (held: what it is) waits behind it, and "To the sand" goes
// on to it (fightgo).
function fightTold(held) {
  const tut = tutorState();
  if (!((tut.on || tut.hints) && !tut.seen.fight) && ui.handsTold) return false;
  tut.seen.fight = true; ui.handsTold = true;
  try { localStorage.setItem('ludus-magnus-hands-told', '1'); } catch (e) { /* storage unavailable */ }
  save(); ui.heldFight = held;
  ui.toldPage = 0;
  showModal(toldModal());
  return true;
}

// What fightTold says, in three pages that are read whole, two columns to a page; "To the sand" is on every one of them.
const TOLD_PAGES = () => [
  ['His own blows', `<li><b>Move</b> him with W A S D. <b>Strike</b> with the left mouse button: a touch of it is a quick blow at the man he faces.</li>
    <li><b>The dome</b>: as a blow at him is about to fall the fight stops, and the way the striker swept it is drawn in red. Hold the right button and flick the mouse against it: <b>up</b> at a blow coming down, <b>down</b> at one coming up, <b>towards him</b> at a thrust, <b>away</b> at a low cut, and aslant at one that comes aslant. A dome opens on that side, wherever you flick it, wider the sooner you answer (the ring round your man is the time you have) and wider behind a shield. A blow that comes in through it is turned for certain, and the striker is thrown off it, longer by a wide dome: time enough to gather a heavy blow. A blow of his own that your man was making is given up for it. Past the dome, or unanswered, the blow is left to his own feet and shield.</li>
    <li><b>A heavy blow</b>: hold the button down and he gathers the blow before he lets it go (a white arc closes over the ring at his feet). Full, it is half as hard again, no shield turns it, and it throws the man back, onto the wall if the wall is near. But it is slower to come and slower to come back from, a blow that lands on him while he gathers it breaks it, and a man who can still answer may turn it on his dome as he may any blow: it is the blow for a man who has just been thrown off. Held down, he goes on striking so.</li>
    <li><b>Send the blow a way</b>: with the left button down, draw the mouse a little way before the blow goes. A ring opens where you pressed, with the four blows written round it, and the part of it you have drawn into lights up; a flick is enough, and is read as it begins. <b>Towards his man</b> is a thrust: a little lighter, and it may open a vein. <b>Down</b> is an overhead blow: heavier, easier to get out of, and it may daze him. <b>Up</b> is a rising cut: lighter, but it comes up under a shield, and it may cut his sword arm. <b>Away from him</b> is a low cut at the leg: the lightest and hardest to land, and it may hamstring him. Drawn any way between two of them, it is a blow between the two: its weight and its aim lie between theirs, and it may do what either does, each the less often. Not drawn at all, it is his usual blow. A gathered blow may be sent a way too.</li>`],
  ['Their blows, and how he meets them', `<li><b>The other men send their blows too</b>, each school its own two, and the more Skill a man has the oftener he means them. A white point in the ring over a man who has begun a blow at yours says which: down for an <b>overhead blow</b> (longer in the making, and it may daze him), up for a <b>rising cut</b> (it gets under a shield, and may cut his arm), towards your man for a <b>thrust</b> (it may open a vein), away from him for a <b>low cut</b> (it may lame him). No point, and it is a plain blow. The point may lie aslant: a man turns his blow off the square, a green man a little and a skilled man as far as halfway to the next, so that it comes in from anywhere round.</li>
    <li><b>Your own blows are answered too</b>: each is held for a third of a second, the line your mouse really drew is shown in gold, and the man raises a dome against it if he is quick enough and reads it. A swipe hooked at the last gets round a green man, and a man who has just been shoved or thrown off raises none.</li>
    <li><b>Shove</b> with E: it hurts nobody, but the man in front of him is thrown back, further by a strong man with a shield, and is off his balance for a moment, easier to hit. Against the wall it stuns him. Then it is a few seconds before he has another shove in him.</li>
    <li><b>Step aside</b> with Space, the way he is going: timed against a blow that is nearly on him, the blow misses outright (stepped from too soon, it comes on after him). In the moment a blow is held over him it always takes him clear, and throws nobody off. Then it is a few seconds before he has another step in him, fewer for an agile man.</li>
    <li><b>A blow he has begun</b> can still be broken off by a step aside until the stroke itself, and is given up when he raises his dome. And a strike or a step asked for while he is busy is done as soon as he is free.</li>`],
  ['The charge, and the rest', `<li><b>The gold bar</b> is his charge. Full, it buys one <b>ability</b>: the fight stops and shows you his abilities to choose from (keys 1 to 5, or Q to hold the charge for later). It is used on the man he faces; Tab, or a click on a foe, changes whom he faces.</li>
    <li><b>An ability aimed at him</b> slows everything for a moment, and the same keys answer it: guard braces against it, a step slips it, and a strike, with a full charge held, gets in first.</li>
    <li>The fight begins at once. You fight as the man you fought as last, or the first of yours, and may change to another for the first few seconds by clicking him; if he goes down, you take up another and fight on as him.</li>
    <li><b>All on him</b> (F) sets your whole side on the man you face. <b>Throw in the cloth</b> (C, twice) makes your worst-hurt man yield at once: once a bout, and never to the death.</li>
    <li><b>Styles.</b> Strength beats Agility, Agility beats Skill, Skill beats Strength.</li>
    <li><b>Or watch.</b> <b>You: fighting</b>, under the sand, takes your hands out of it: every man fights for himself, and the fight can be run faster or skipped. To learn a man's keys where nobody is hurt, there is <b>Practice</b> on his Orders page.</li>`]
];
function toldModal() {
  const P = TOLD_PAGES(), n = ui.toldPage = clamp(ui.toldPage || 0, 0, P.length - 1), last = n === P.length - 1;
  return `<div class="told"><h2>Before he goes out <small>${n + 1} of ${P.length}: ${P[n][0].toLowerCase()}</small></h2>
    ${n === 0 ? `<p>On the sand <b>you fight as one of your men</b>, with your own hands; every other man, friend and foe, fights for himself. His training and his kit still decide how hard and how surely he hits. Your hands choose the moment and the place.</p>` : ''}
    <ul>${P[n][1]}</ul>
    ${last ? `<p>The keys are always written under the sand, and <b>P</b> pauses.</p>` : ''}
    <div class="row">${last ? '' : `<button class="primary" data-act="toldpage" data-v="1">Next</button>`}${n ? `<button data-act="toldpage" data-v="-1">Back</button>` : ''}<button class="${last ? 'primary' : ''}" data-act="fightgo">To the sand</button></div></div>`;
}

// A practice bout, from a man's Orders page: the player fights as him, with blunted swords, against another man of the
// school (foeId, or whoever is nearest him in worth), or against his own likeness where he has the yard to himself. Both
// go out as copies of themselves, rested and whole, so that nothing done on the sand reaches the men: nobody is hurt,
// and nothing is won, lost or learned but by the player.
function startPractice(id, foeId) {
  const g = byId(id);
  if (!g || g.away || fight || G.over || G.field) return;
  if (fightTold(['practice', id, foeId])) return;
  const others = G.roster.filter(o => o !== g && !o.away && !o.beast);
  const o = others.find(x => x.id === +foeId) || others.slice().sort((a, b) => Math.abs(power(a) - power(g)) - Math.abs(power(b) - power(g)))[0] || null;
  const whole = m => { const c = JSON.parse(JSON.stringify(m)); c.hp = maxHp(c); c.fatigue = 0; c.injury = 0; return c; };
  const a = whole(g), b = whole(o || g);
  if (!o) { b.id = -1; b.name = 'His partner'; b.face = (g.face !== undefined ? g.face : g.id) + 13; }      // (his own likeness, with another man's face)
  const B = createBattle([a], [b], { hands: true, blunt: true, mercy: [0, 0], tier: 0, names: ['Practice', 'Blunted swords'] });
  openArena(B, { practice: g.id, foe: o ? o.id : 0 }, `<span style="color:${TEAM_COL[0]}">${g.name}</span> <span class="dim">against</span> <span style="color:#6fa4e6">${o ? o.name : 'his partner'}</span> &middot; <span class="dim">practice, with blunted swords</span>`);
}
// The arena is opened on a fight that has been made. (more: what the screen keeps of this fight besides the fight
// itself, as whose bout it is and what is staked on it; head: the line over the sand that says who meets whom.)
function openArena(B, more, head) {
  fightBegin(B);
  fight = Object.assign({ bout: null, B, speed: fightSpeed(B), wager: 0, pay: 0, last: 0, raf: 0, keys: {} }, more);
  $('#arenaHead').innerHTML = head;
  $('#arena').hidden = false;
  paintSpeed(); paintOrders(); paintHand(); fitArena();
  drawBattle($('#arenaCanvas').getContext('2d'), B);
  fight.raf = requestAnimationFrame(fightLoop);
}

function startFight(boutId, tourneyBout) {
  const b = tourneyBout || G.bouts.find(x => x.id === +boutId);
  if (!b || b.done) return;
  const picks = tourneyBout ? [byId(G.tourney.entrant)].filter(Boolean) : (ui.picks[b.id] || []).map(byId).filter(g => g && boutFit(b, g));
  if (picks.length !== b.size) return;
  if (fightTold([boutId, tourneyBout])) return;
  const wager = Math.min(ui.wagers[b.id] || 0, Math.max(0, G.denarii));
  const odds = winOdds(picks, boutEnemies(b));
  G.denarii -= wager;
  const side = b.houseId ? houseDef(b.houseId) : b.visitId ? visitorOf(b.visitId) : null;      // whose colours the other side wears
  const B = createBattle(picks, boutEnemies(b), { hands: !ui.watch, death: b.death, mercy: [mercyBonus(), 0], tier: b.final ? 4 : tier(), names: ['Your ludus', b.hunt ? 'The beasts' : b.house], hunt: !!b.hunt,
    foeCol: side && side.col, foeColD: side && side.colD });
  openArena(B, { bout: b, wager, pay: odds.pay, wkind: (ui.wkind || {})[b.id] || 'win' }, `<span style="color:${TEAM_COL[0]}">Your ludus</span> <span class="dim">vs</span> <span style="color:${side ? side.col : '#6fa4e6'}">${b.house}</span>${b.death ? ' &middot; <span class="death">to the death</span>' : ''}`);
}
// A fight out in the province: every fit man you have, against whatever was waiting (wilds.js sets it up). A trial
// (F.trial) is one man's: the one who was named for it (F.solo), with blunted swords, so that nobody dies of it.
function startWildFight() {
  const F = G.field && G.field.fight;
  if (!F) return;
  const all = fieldParty(), picks = F.solo ? [all.find(g => g.id === F.solo) || all[0]].filter(Boolean) : all;
  if (!picks.length) { G.field.fight = null; return; }
  if (fightTold(['wild'])) return;
  for (const e of F.foes) if (!e.name) e.name = e.beast ? 'The great beast' : 'Their leader';      // nobody goes into a fight without a name to be called by
  const B = createBattle(picks, F.foes, { hands: !ui.watch, wild: F.backdrop, hunt: !F.trial, blunt: !!F.trial, mercy: [mercyBonus(), 0], names: ['Your school', F.title] });
  openArena(B, { wild: true }, `<span style="color:${TEAM_COL[0]}">Your school</span> <span class="dim">against</span> <span style="color:#6fa4e6">${F.title}</span>`);
}
// The east gate of the village: the way out to the province.
// Walking up to the fountain when somebody is waiting there: they say what they want.
function villageTalk(i) { if (typeof fountainTalk === 'function' && fountainTalk(i)) { save(); showEvent(); } }
function villageGate() {
  const to = vil.bound; vil.bound = null;
  if (!wildEnter()) return;
  prov.trail = []; prov.path = null; prov.bound = null;
  SFX.ui('gate'); SFX.music('wild');
  if (to) provBound(to.key, to.then);          // sent to a place outside the walls: the column goes on to it
  render();
  outsideTold();
}
// The first time out at the gate, what stands outside it is said; and the first time the school may go further, what
// lies beyond that. (Kept with what the family knows of the country: an heir is not told again.)
function outsideTold() {
  const M = wildMap();
  if (!M.toldOut) {
    M.toldOut = true; save();
    showModal(`<h2>Outside the walls</h2>
      <p>Four of the town's places stand out here, a short walk from the east gate, and each is named on the map:</p>
      <ul><li><b>The arena</b>, north of the east road, where the games are held and your bouts are fought.</li>
      <li><b>The tavern</b>, on the same road just outside the gate, where the <b>rival</b> houses drink, dice and bet.</li>
      <li><b>The temple</b>, to the north of them, where the <b>patrons</b> are met.</li>
      <li><b>The record house</b>, to the south, which keeps the <b>chronicle</b> of your house.</li></ul>
      <p>Click one and the school walks to its door and goes in; or walk there with <b>W A S D</b>. Going to them costs no time: the week only ends when you end it. To go home, walk back in at the gate (<b>R</b>).${gateOpen() ? '' : ' The gate-captain lets you no further than these until you have fought your first games.'}</p>${okBtn('Go on')}`);
  }
  if (!M.told && wildFree()) {
    M.told = true; save();
    showModal(`<h2>Beyond the walls</h2>
      <p>Past the arena and the tavern is the province, and the whole school marches with you: every man, the mules, the baggage. You have no map of what is out there: the map is blank until you have walked the ground.</p>
      <ul><li><b>Marching takes time.</b> A week's march covers more ground by road, and less through forest, hill and marsh. Point at a spot and the map shows how many weeks away it is. Click, and it counts the weeks down as you go.</li>
      <li><b>Every step into a place takes a week</b>, and so does making camp. Nobody trains out here. Marching tires the men; camp rests them.</li>
      <li><b>Every fit man fights</b> when there is a fight, and there is no crowd to spare the fallen: whether a man who goes down lives or dies depends on luck and your medicus.</li>
      <li><b>The skulls</b> beside a place show how hard it is. The country gets more dangerous the farther you go from home.</li>
      <li><b>Games are still held at the arena</b> every thirteenth week, while it is open. If you are not back at its door that week, you miss them.</li>
      <li>Each place out in the country can only be done once. To go home, walk back into the town.</li></ul>${okBtn('March')}`);
  }
}
// Out at the door of a place outside the walls (vil.out), onto the ground before it on the map of the province; and,
// if he was sent somewhere, on towards it (see villageWalkTo, in village.js).
function villageLeft() {
  const from = vil.out, to = vil.bound;
  if (!from) return;
  vil.out = null; vil.inside = null; vil.leaving = null; vil.bound = null; vil.path = null; vil.then = null;
  vil.x = VIL_GATE.x - 16; vil.y = VIL_GATE.y; vil.at = null; vil.face = 'left';      // (where he will stand when he comes home by the gate)
  if (!wildEnter(from)) return;
  prov.trail = []; prov.path = null; prov.bound = null; prov.face = 'down';
  SFX.ui('door'); SFX.music('wild');
  if (to && to.key !== 'gate') provBound(to.key, to.then);
  render();
  if (from === 'arena' && typeof honeyAsk === 'function' && honeyAsk(true)) { save(); showEvent(); }      // the first games fought: the Magistrate is waiting outside (wilds.js)
  outsideTold();
}
// The men of yours a plan can be made for: beasts make none.
const planners = B => B.fighters.filter(f => f.team === 0 && !f.g.beast && !out(f));
// What every fight that is to be shown begins with: how it is to be seen, and, where the player is fighting with his
// own hands, the man he fights as. That is the man he fought as last, if he is one of these (ui.meId), and otherwise
// the first of them. Nothing is asked before the first blow: there are no plans to make, and every man of his fights
// as he usually does (a plan kept from an older fight is dropped here).
function fightBegin(B) {
  B.cutins = !ui.noCut;                       // abilities are announced with a band across the screen
  B.planning = false; B.askAb = true;         // (and when his own man's charge is full the fight stops and asks him which ability: combat.js)
  for (const f of planners(B)) { delete f.g.plan; f.plan = planOf(f.g); f.planned = false; }
  if (B.hands) { const last = myMen(B).find(f => f.g.id === ui.meId); if (last) fightAs(B, last); }
  SFX.init(); SFX.play('horn'); SFX.music('arena');
}
// A fight the player has his hands in is not run faster than it is fought: the speeds above 1 are for watching.
const fightSpeed = B => B.hands ? Math.min(1, ui.fspeed || 1) : ui.fspeed || 1;
// The keys his hands are on, by where they are on the keyboard (so that they stay put whatever alphabet it is set to),
// and what each does. Anything not here is left to the fight's other keys (the handler near the end of this file).
const HAND_CODES = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'step', KeyE: 'shove' };      // (he strikes and answers a blow with the mouse: its two buttons)
// His hands are in it just now: a man of his is up, the fight is running, and nothing is holding it.
const handsLive = () => !!(fight && !fight.finished && !fight.paused && !fight.tipHold && fight.B.me && !fight.B.over && fight.B.intro <= 0 && !fight.B.planning && !fight.B.take && !fight.B.pick && $('#modal').hidden);
// The fight has stopped for him to choose an ability.
const picking = () => !!(fight && !fight.finished && !fight.paused && !fight.tipHold && fight.B.pick && !fight.B.over && $('#modal').hidden);
// Let go of everything: the fight has stopped for something, or the window has lost the keyboard.
function handsOff() { if (fight) { fight.keys = {}; fight.drag = null; fight.ward = null; handUp(fight.B); } }
// The order buttons: greyed while your voice recovers, with the seconds left on them.
function paintOrders() {
  if (!fight) return;
  const B = fight.B;
  // the cloth and the skip cannot be taken back, so each is armed by one press and done by a second within three seconds
  if (fight.armed && performance.now() - fight.armT > 3000) fight.armed = null;
  const can = canOrder(B, 'yield'), worst = can ? B.fighters.filter(x => x.team === 0 && !out(x)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] : null;
  const sig = [can, worst ? worst.g.id : 0, fight.armed || '', B.towel, B.over].join();
  if (sig !== fight.armSig) {
    fight.armSig = sig;
    const y = $('#ordYield'), sk = $('#skipBtn');
    y.textContent = fight.armed === 'yield' ? `Sure? ${worst ? worst.g.name + ' yields' : 'Yield'}` : worst && B.fighters.filter(x => x.team === 0).length > 1 ? `Cloth: ${worst.g.name}` : 'Throw in the cloth';
    y.classList.toggle('armed', fight.armed === 'yield');
    y.dataset.tip = B.death ? 'There is no yielding in a bout to the death.' : B.towel ? 'The cloth has been thrown once already; it cannot be thrown again.' : B.over ? 'It is over.'
      : 'Throw in the cloth: your worst-hurt man yields at once. A man who yields is spared far more often than one struck down. You can do it once per bout. It cannot be undone, so you must press twice to confirm.';
    sk.textContent = fight.armed === 'skip' ? 'Sure? Skip it' : 'Skip to result';
    sk.classList.toggle('armed', fight.armed === 'skip');
  }
  const planning = B.planning && B.intro <= 0 && !B.over ? planners(B) : null;
  if (B.planning && planning && !planning.length) B.planning = false;
  if (planning && planning.length && !planning.includes(B.planSel)) B.planSel = B.me && planning.includes(B.me) ? B.me : planning[0];      // the man the plan is being made for: his own first
  const take = B.take && !B.over && !planning ? myMen(B) : null;      // his man is out of it, and the fight waits to hear whom he fights on as
  const pick = B.pick && !out(B.pick) && !planning && !take ? B.pick : null;      // his charge is full, and the fight waits to hear which ability
  const state = [pick ? 'pick' + B.fighters.indexOf(pick) + '.' + (pick.target ? B.fighters.indexOf(pick.target) : -1) + '.' + (B.marked ? B.fighters.indexOf(B.marked) : -1) : '', planning ? 'plan' + B.fighters.indexOf(B.planSel) + planning.map(f => JSON.stringify(f.plan) + B.fighters.indexOf(f.prey)).join() : '', take ? 'take' + take.map(f => B.fighters.indexOf(f)).join('.') : '', canOrder(B, 'yield'), B.hands, B.me ? B.fighters.indexOf(B.me) : -1, B.over, !!ui.noCut].join();
  if (state === fight.ordState) return;
  fight.ordState = state;
  $('#ordYield').disabled = !canOrder(B, 'yield');
  $('#ordYield').style.display = B.hunt ? 'none' : '';
  $('#handsBtn').textContent = B.hands ? 'You: fighting' : 'You: watching';
  $('#handsBtn').classList.toggle('on', !!B.hands);
  $('#cutBtn').textContent = ui.noCut ? 'Cut-ins: off' : 'Cut-ins: on';
  paintSpeed();
  // what lies across the foot of the picture while the fight waits: the plans before the first blow, or the men he may fight on as
  const el = $('#arenaPick');
  el.hidden = !take && !pick && !(planning && planning.length);
  el.classList.toggle('planning', !!(planning && planning.length));
  const side = (f, foe, word) => {
      const st = [];
      if (f.stun > 0.3) st.push('Stunned'); else if (f.reel > 0) st.push('Reeling'); if (f.snare > 0) st.push('Netted'); if (f.hamstrung) st.push('Hamstrung'); if (f.armWound) st.push('Arm wounded');
      if (f.bleed > 0) st.push('Bleeding'); if (f.target && backToWall(B, f, f.target)) st.push('Back to the wall'); if (f.open > 0) st.push('Exposed'); if (f.weakT > 0) st.push('Weakened'); if (f.buff) st.push('Roused'); if (f.state === 'windup') st.push('Winding up');
      return `<div class="pside${foe ? ' foe' : ''}"><canvas width="96" height="112" data-rface="${B.fighters.indexOf(f)}"></canvas>
        <div><b>${f.g.beast ? 'The ' + f.c.name.toLowerCase() : f.g.name}</b> ${f.g.beast ? '' : styleMark(f.g)}<small>${word || (foe ? 'his mark' : 'is charged')}</small>
        <div class="bar hp"><i style="width:${Math.round(clamp(f.hp / f.maxHp, 0, 1) * 100)}%"></i></div>
        <div class="st"><span class="num">${Math.max(0, Math.round(f.hp))} / ${f.maxHp}</span>${st.map(w => `<span class="chip">${w}</span>`).join('')}</div></div></div>`;
  };
  // Before the first blow: the plan, made a man at a time. He is chosen on the sand or from the row of them; the man he
  // will meet stands opposite him; and each choice says what it comes to against that man, by the figures (planOdds),
  // with the one the figures favour ringed (planAdvice).
  if (planning && planning.length) {
    const f = B.planSel, fi = B.fighters.indexOf(f), foes = B.fighters.filter(q => q.team !== 0 && !out(q)), o = planFoe(B, f), adv = planAdvice(B, f);
    const Nm = q => q.g.beast ? 'The ' + q.c.name.toLowerCase() : q.g.name, nm = q => q.g.beast ? 'the ' + q.c.name.toLowerCase() : q.g.name;
    const pc = v => Math.abs(v) < 0.005 ? 'the same' : (v > 0 ? '+' : '&minus;') + Math.abs(Math.round(v * 100)) + '%';
    const base = o ? planOdds(f, o, f.base) : null, edge = o ? styleEdge(f.style, o.style) : 1;
    const why = { open: 'it gives the most for what it takes in the first exchanges', hurt: B.death || B.hunt || (o && o.g.beast) ? 'no one is spared here, and this trades best' : 'a man who lasts may yield and be spared', ahead: adv.ahead === 'show' ? 'he is much the stronger, and the crowd pays in fame' : 'it ends the fight before it can turn' };
    const card = (k, key, name, desc) => {
      const T = PLAN_STANCE[key], od = o && T ? planOdds(f, o, T) : null, on = f.plan[k] === key, sug = adv[k] === key;
      const tags = !T ? `<i>${TACTICS[f.base] ? TACTICS[f.base].name : 'As he stands'}, as he stands</i>` : !od ? '' : od.same ? '<i>No change: he fights this way already</i>'
        : `<i class="${od.dGive > 0.005 ? 'good' : od.dGive < -0.005 ? 'bad' : ''}">Gives ${pc(od.dGive)}</i><i class="${od.dTake > 0.005 ? 'bad' : od.dTake < -0.005 ? 'good' : ''}">Takes ${pc(od.dTake)}</i>${Math.abs(od.dShow) > 0.005 ? `<i class="${od.dShow > 0 ? 'good' : 'bad'}">Crowd ${pc(od.dShow)}</i>` : ''}`;
      const more = od && !od.same ? ` Against ${nm(o)}, by plain blows, he would give about ${od.give.toFixed(1)} a second and take about ${od.take.toFixed(1)}.` : '';
      return `<button class="${on ? 'primary on' : ''}${sug ? ' sug' : ''}" data-act="fplan" data-v="${fi}" data-w="${k}:${key}" aria-pressed="${on}"${tip(desc + more + (sug ? (T ? ' Suggested: ' + why[k] + '.' : ' Suggested: the figures find nothing better.') : ''))}>
        ${sug ? '<span class="rib" title="Suggested">&#9733;</span>' : ''}<b>${name}</b><span class="tags">${tags}</span></button>`;
    };
    const row = ([k, d]) => `<div class="prow"><span${tip(d.name + ': ' + d.sub + '.')}><b>${d.name}</b>${d.sub}</span>${Object.entries(d.opts).map(([key, [name, desc]]) => card(k, key, name, desc)).join('')}</div>`;
    const foeChip = q => { const e = styleEdge(f.style, q.style), on = f.prey === q;
      return `<button class="tchip${on ? ' on' : ''}" data-act="fprey" data-v="${fi}" data-w="${B.fighters.indexOf(q)}" aria-pressed="${on}"${tip(`${Nm(q)}${q.g.beast ? '' : ', ' + (CLASSES[q.g.cls] ? CLASSES[q.g.cls].name.toLowerCase() : '')}: ${Math.max(0, Math.round(q.hp))} of ${q.maxHp} health. ${e > 1 ? 'His style gives way to ' + f.g.name + '\'s.' : e < 1 ? 'His style beats ' + f.g.name + '\'s.' : 'Neither style has the edge.'} ${on ? 'Press again to take the order back.' : 'Sets ' + f.g.name + ' on him until he is down.'}`)}>${q.g.beast ? '' : styleMark(q.g)}<b>${Nm(q)}</b>${e > 1 ? '<em class="good">&#9650;</em>' : e < 1 ? '<em class="bad">&#9660;</em>' : ''}</button>`; };
    el.innerHTML = `<div class="phead">${side(f, false, `${CLASSES[f.g.cls] ? CLASSES[f.g.cls].name : ''} &middot; ${TACTICS[f.base] ? TACTICS[f.base].name : ''}`)}
        <div class="pmid"><b>Plan the fight</b>${o ? (edge > 1 ? '<span class="good">&#9650; his style gives way to yours</span>' : edge < 1 ? '<span class="bad">&#9660; his style beats yours</span>' : '<span>neither style has the edge</span>') : ''}
          ${base ? `<span class="rate"${tip('What plain blows come to on the average, as the two of them stand: his aim, the other man\'s feet and shield and armour, the edge of style and the telling blow. Abilities, feints and the wall are left out of it.')}>gives <b>${base.give.toFixed(1)}</b> a second &middot; takes <b>${base.take.toFixed(1)}</b></span>` : ''}</div>
        ${o ? side(o, true, f.prey ? 'the man he is set on' : foes.length > 1 ? 'the man he will meet first' : 'the man he meets') : '<div class="pside foe"></div>'}</div>
      ${planning.length > 1 ? `<div class="pmen">${planning.map((m, i) => `<button class="pman${m === f ? ' on' : ''}" data-act="fplansel" data-v="${B.fighters.indexOf(m)}" aria-pressed="${m === f}"><span class="key">${i < 9 ? i + 1 : ''}</span><canvas width="96" height="112" data-rface="${B.fighters.indexOf(m)}"></canvas><span><b>${m.g.name}</b><small>${m.prey && !out(m.prey) ? '&rarr; ' + Nm(m.prey) : ''}${m.prey && planSet(m.g).length ? ' &middot; ' : ''}${(n => n ? n + (n === 1 ? ' order' : ' orders') : m.prey ? '' : 'no orders')(planSet(m.g).filter(k => k !== 'prey' || !m.prey).length)}</small></span></button>`).join('')}</div>` : ''}
      <div class="prow foes me"><span${tip('The man you fight as, with your own hands: you move him, strike, guard and step aside, and say when he uses an ability. His skills and his kit still decide how hard, how fast and how surely. The others fight for themselves, by their plans. If he goes down you take up another.\nHis own plan still counts: it turns his way of fighting (how hard he hits, how much his feet and shield do unasked), though where he goes and when he strikes is yours.')}><b>You fight as</b>with your own hands</span><div class="seg">
        ${planning.map(m => `<button class="tchip${B.me === m ? ' on' : ''}" data-act="fme" data-v="${B.fighters.indexOf(m)}" aria-pressed="${B.me === m}"${tip(B.me === m ? 'You fight as ' + m.g.name + '.' : 'Fight as ' + m.g.name + ' in this fight.')}>${styleMark(m.g)}<b>${m.g.name}</b></button>`).join('')}
        <button class="tchip${B.hands ? '' : ' on'}" data-act="fme" data-v="watch" aria-pressed="${!B.hands}"${tip('Every man of yours fights for himself, and you watch. The fight can then be run faster, or skipped to its result. You can change your mind during the fight, from the bar below the sand.')}><b>No one: I will watch</b></button></div></div>
      ${Object.entries(PLAN).filter(([k]) => k !== 'prey').map(row).join('')}
      ${foes.length > 1 ? `<div class="prow foes"><span${tip('Whom he goes for. Click a man of theirs on the sand, or here, to set him on that man until he is down; a friend being cut down, or a man he hates, may still draw him off.')}><b>Goes for</b>or click a man on the sand</span><div class="seg">
        ${Object.entries(PLAN.prey.opts).map(([key, [name, desc]]) => `<button class="tchip${!f.prey && f.plan.prey === key ? ' on' : ''}" data-act="fplan" data-v="${fi}" data-w="prey:${key}" aria-pressed="${!f.prey && f.plan.prey === key}"${tip(desc)}><b>${name}</b></button>`).join('')}
        ${foes.slice(0, 8).map(foeChip).join('')}${foes.length > 8 ? `<span>and ${foes.length - 8} more on the sand</span>` : ''}</div></div>` : ''}
      <div class="pfoot"><span>${planning.length > 1 ? 'On the sand: click your man to plan for him' + (foes.length > 1 ? ', a foe to set him on that man (Shift: every man)' : '') + '.' : 'Hover over either man on the sand to see what he is.'}</span>
        ${planning.length > 1 ? `<button class="mini" data-act="fplanall"${tip('Gives every man of yours the orders ' + f.g.name + ' has' + (f.prey ? ', and sets them all on ' + nm(f.prey) : '') + '.')}>Same for all</button>` : ''}
        <button class="primary" data-act="fplango">Begin the fight <span class="k">Enter</span></button></div>`;
    paintResultFaces();
  }
  // His charge is full: his abilities, a card each, with what there is to say for and against each right now and
  // roughly what it would do to the man he faces; whom he faces, to change; and the choice of holding it.
  if (pick) {
    const tg = pick.target && !out(pick.target) ? pick.target : null, edge = tg ? styleEdge(pick.style, tg.style) : 1;
    const reads = pick.abl.map(a => abilityRead(B, pick, a)), bestI = reads.reduce((b, r, i) => r.score > reads[b].score ? i : b, 0);
    const foes = liveFoes(B, pick), mates = B.fighters.filter(x => x.team === 0 && !out(x)).length;
    const card = (a, i) => {
      const r = reads[i], n = (pick.used && pick.used[a.name]) || 0, sug = i === bestI && pick.abl.length > 1;
      return `<button data-act="abpick" data-v="${i}" class="${sug ? 'sug' : ''}" style="--sk:${a.skill ? STYLE_COL[a.skill] : '#e0aa3e'}">
        <span class="key">${i + 1}</span>${sug ? '<span class="rib">Suggested</span>' : ''}
        <b>${a.skill ? ic(a.skill) : ''}${a.name}</b>
        <span class="tags">${abilityTags(a, pick.g).map(t => `<i>${t}</i>`).join('')}</span>
        <small>${a.desc}</small>
        ${r.notes.map(([t, good]) => `<span class="note ${good ? 'good' : 'bad'}">${good ? '&#9650;' : '&#9660;'} ${t}</span>`).join('')}
        <span class="foot"><span>${r.dmg ? `about <b>${r.dmg}</b> damage` : '&nbsp;'}</span>${n ? `<em>used ${n === 1 ? 'once' : n + ' times'}</em>` : ''}</span></button>`;
    };
    const chips = foes.length < 2 ? '' : foes.map(o => { const nm = o.g.beast ? 'The ' + o.c.name.toLowerCase() : o.g.name, e = styleEdge(pick.style, o.style);
      return `<button class="tchip ${o === tg ? 'on' : ''} ${B.marked === o ? 'marked' : ''}" data-act="abtarget" data-v="${B.fighters.indexOf(o)}"${tip(`${nm}: ${Math.max(0, Math.round(o.hp))} of ${o.maxHp} health.${o === tg ? '\nThe ability will be used on him.' : '\nClick to face him.'}`)}>${o.g.beast ? '' : styleMark(o.g)}<b>${nm}</b><i class="bar hp"><i style="width:${Math.round(clamp(o.hp / o.maxHp, 0, 1) * 100)}%"></i></i>${e > 1 ? '<em class="good">&#9650;</em>' : e < 1 ? '<em class="bad">&#9660;</em>' : ''}</button>`; }).join('');
    el.innerHTML = `<div class="phead">${side(pick)}<div class="pmid"><b>Choose</b>${tg ? (edge > 1 ? '<span class="good">&#9650; his style gives way to yours</span>' : edge < 1 ? '<span class="bad">&#9660; his style beats yours</span>' : '<span>neither style has the edge</span>') : '<span>no one in front of him</span>'}</div>${tg ? side(tg, true) : '<div class="pside foe"></div>'}</div>
      ${chips || (tg && mates > 1) ? `<div class="ptargets"><span class="lbl">${foes.length > 1 ? 'Use it on' : 'His mark'}</span>${chips}
        ${tg && mates > 1 ? `<button class="mini ${B.marked === tg ? 'primary' : ''}" data-act="abmark"${tip('Makes all your men attack this man until he is down. Press again to cancel.')}>${B.marked === tg ? 'All are on him' : 'All on him'} <span class="k">F</span></button>` : ''}</div>` : ''}
      <div class="abrow">${pick.abl.map(card).join('')}</div>
      <div class="pfoot"><span>The fight waits for you. Keys <b>1</b>&ndash;<b>${pick.abl.length}</b> choose${foes.length > 1 ? ' &middot; <b>Tab</b>, or a click on a foe, changes whom he faces' : ''}.</span>
        <button class="mini" data-act="abhold"${tip('Hold the charge: he fights on with it full, and the fight stops for him again in four seconds. Until then its number uses an ability at once. Use it when the moment is wrong: his man is out of reach, or about to go down anyway.')}>Hold it <span class="k">Q</span></button></div>`;
    paintResultFaces();
  }
  // His man is out of it (or he has only now put his hands in), and more than one of his is still standing: whom he
  // fights as. The fight waits for it. (With one man left it is that man, unasked: stepBattle.)
  if (take) {
    el.innerHTML = `<div class="ptake"><b>${B.fell ? 'Who do you fight on as?' : 'Who do you fight as?'}</b><span>The fight waits for you. Click him here or on the sand, or press his number.</span></div>
      <div class="pmen">${take.map((m, i) => `<button class="pman" data-act="fme" data-v="${B.fighters.indexOf(m)}"${tip('Fight on as ' + m.g.name + ', from where he stands.')}><span class="key">${i < 9 ? i + 1 : ''}</span><canvas width="96" height="112" data-rface="${B.fighters.indexOf(m)}"></canvas><span><b>${m.g.name}</b><small>${CLASSES[m.g.cls] ? CLASSES[m.g.cls].name : ''} &middot; ${Math.max(0, Math.round(m.hp))} of ${m.maxHp} health${m.charge >= 100 ? ' &middot; charged' : ''}</small></span></button>`).join('')}</div>
      <div class="pfoot"><span>He takes it up where he stands, with what he has left.</span>
        <button class="mini" data-act="fme" data-v="watch"${tip('Every man of yours fights for himself from here, and you watch. You can put your hands back in from the bar below the sand.')}>Let them fight for themselves</button></div>`;
    paintResultFaces();
  }
}
// The strip under the sand, for as long as the player's hands are in the fight: whom he faces, and the keys; and a
// word where he has no man to fight as. (His man's name, abilities and charge are not on it: they are in his corner
// of the sand, and he is asked which ability when his charge is full.) Each part is made again only when what it
// says has changed, since a button made again under the mouse loses its click.
function paintHand() {
  const el = $('#arenaHand');
  if (!el || !fight || fight.finished) return;
  const B = fight.B, show = !!B.hands;
  if (el.hidden === show) { el.hidden = !show; fight.handSig = fight.faceSig = ''; fitArena(); }
  if (!show) return;
  el.classList.toggle('idle', !!B.planning);      // (while the plans are made it keeps its room and is not shown: the plan lies over it)
  const f = B.me && !out(B.me) ? B.me : null, nm = q => q.g.beast ? 'the ' + q.c.name.toLowerCase() : q.g.name;
  if (!el.firstChild) el.innerHTML = '<div class="hme"></div><div class="hface"></div><div class="hkeys"></div>';
  const sig = [f ? B.fighters.indexOf(f) : -1, f ? f.abl.map(a => a.id).join('.') : '', !!B.take, B.over].join();
  if (sig !== fight.handSig) {
    fight.handSig = sig;
    el.querySelector('.hme').innerHTML = !f ? `<span class="gl">${B.over ? 'It is over' : B.take ? 'Choose your man' : 'No man of yours to fight as'}</span>`
      : '';
    el.querySelector('.hkeys').innerHTML = `<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span><span><kbd>Click</kbd> strike</span><span><kbd>Hold</kbd> heavy blow</span><span><kbd>Drag</kbd> aim it</span><span><kbd>Right drag</kbd> dome</span><span><kbd>E</kbd> shove</span><span><kbd>Space</kbd> step aside</span><span><kbd>Tab</kbd> next foe</span>`;
  }
  const t = f && f.target && !out(f.target) ? f.target : null, mates = B.fighters.filter(x => x.team === 0 && !out(x)).length, foes = f ? liveFoes(B, f).length : 0;
  const swap = maySwap(B) ? myMen(B).filter(m => m !== f) : [];
  const fsig = [swap.map(m => B.fighters.indexOf(m)).join('.'), f ? 1 : 0, t ? B.fighters.indexOf(t) : -1, !!(f && t && f.lock === t), B.marked ? B.fighters.indexOf(B.marked) : -1, mates > 1, foes > 1, B.over].join();
  if (fsig !== fight.faceSig) {
    fight.faceSig = fsig;
    el.querySelector('.hface').innerHTML = !f || B.over ? '' : `${swap.length ? `<span class="gl">Or fight as</span>${swap.map(m => `<button class="mini" data-act="fme" data-v="${B.fighters.indexOf(m)}"${tip('Fight as ' + m.g.name + ' instead. Only for the first few seconds, and only until your man has struck or been hurt.')}>${m.g.name}</button>`).join('')}` : ''}<span class="gl">${t && f.lock === t ? 'Set on' : 'Faces'}</span><b>${t ? nm(t) : 'no one'}</b>
      ${t && mates > 1 ? `<button class="mini${B.marked === t ? ' on' : ''}" data-act="fmark" data-key="F" aria-pressed="${B.marked === t}"${tip('Sets every man of yours on the man you face, until he is down. Press again to let them choose for themselves.')}>${B.marked === t ? 'All are on him' : 'All on him'}</button>` : ''}`;
  }
}
// The whole telling of a fight, as lines: when, whose, and what.
function fightLogHtml(B) {
  const tm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  return B.log.map(l => `<div class="ll t${l.team} k-${l.kind}"><span class="tm">${tm(l.t)}</span><span>${l.str}</span></div>`).join('') || '<div class="dim">Nothing yet.</div>';
}
function paintFightLog() {
  const el = $('#arenaLog');
  if (!fight || !ui.flog) { el.hidden = true; return; }
  const B = fight.B, sig = B.log.length + '|' + B.log.slice(-3).map(l => l.str).join('|');
  if (!el.hidden && sig === fight.logSig) return;
  fight.logSig = sig;
  const stick = el.hidden || el.scrollTop + el.clientHeight >= el.scrollHeight - 12;       // stay at the foot unless he has scrolled back to read
  el.innerHTML = `<div class="lh">The fight so far <button class="mini" data-act="flog">Close</button></div><div class="lb">${fightLogHtml(B)}</div>`;
  el.hidden = false;
  const lb = el.querySelector('.lb'); if (stick) lb.scrollTop = lb.scrollHeight;
}
function paintSpeed() {
  $('#muteBtn').textContent = SFX.muted ? 'Sound off' : 'Sound on';
  $('#muteBtn').classList.toggle('off', !!SFX.muted);
}
function fightLoop(ts) {
  const f = fight;
  if (!f || f.finished) return;
  const dt = f.last ? Math.min(0.05, (ts - f.last) / 1000) : 0.016;
  f.last = ts;
  f.B.paused = !!f.paused;
  if (f.B.hands && f.speed > 1) { f.speed = 1; paintSpeed(); }
  dragAim(f); wardAim(f);
  // which way his hands are sending the man he fights as: the keys held down, taken together
  { const K = f.keys; handMove(f.B, handsLive() ? (K.right ? 1 : 0) - (K.left ? 1 : 0) : 0, handsLive() ? (K.down ? 1 : 0) - (K.up ? 1 : 0) : 0); }
  if (!f.paused && !f.tipHold) for (let i = 0; i < Math.max(1, f.speed); i++) stepBattle(f.B, f.speed < 1 ? dt * f.speed : dt);      // (tipHold: the steward is telling him a thing he must have before it goes on: paintFightTip)
  // Whoever the mouse is resting on (f.under). He gets a card saying what he is, except while the player's hands are
  // in the fight and it is running: then the mouse is for striking with, and a card would lie across the sand.
  { const V = f.B.view || { z: 1, ox: 0, oy: 0 }; f.hover = f.mouse ? { x: (f.mouse.u * 1280 - V.ox) / (WORLD * V.z), y: (f.mouse.v * 720 - V.oy) / (WORLD * V.z) } : null; }
  f.under = f.hover ? f.B.fighters.filter(q => Math.abs(q.x - f.hover.x) < 9 && f.hover.y > q.y - (out(q) ? 8 : 24) && f.hover.y < q.y + 4).sort((a, b) => (out(a) - out(b)) || Math.abs(a.x - f.hover.x) - Math.abs(b.x - f.hover.x))[0] || null : null;
  f.B.inspect = handsLive() && !f.B.answer ? null : f.under;
  for (const s of f.B.snd) SFX.play(s[0], s[1], s[2], s[3]);
  if (f.B.pick && f.askedOf !== f.B.pick) SFX.play('ready');          // the fight has stopped for his man: a call to say so
  f.askedOf = f.B.pick || null;
  SFX.hold(!!(f.B.answer || f.B.take || f.B.pick || f.paused || f.tipHold || (f.B.planning && f.B.intro <= 0)) && !f.B.over);
  if (f.B.me) ui.meId = f.B.me.g.id;          // (whom he fought as last, to be offered first next time)
  { const full = !!(f.B.me && f.B.me.charge >= 100); if (full && !f.wasFull && handsLive()) SFX.ui('chime'); f.wasFull = full; }      // his own man's charge is full: a note to say so
  if (!!f.B.take !== !!f.tookAt) { f.tookAt = f.B.take; if (f.B.take) { handsOff(); SFX.play('ready'); } }      // his man is out of it, and the fight is waiting to hear whom he fights on as
  {                                           // the band follows the fight: who is failing, what kind of fight it is, and whether it is nearly done
    const B = f.B, live = t => B.fighters.filter(q => q.team === t && !out(q)), frac = t => { const a = B.fighters.filter(q => q.team === t); return live(t).reduce((n, q) => n + Math.max(0, q.hp), 0) / Math.max(1, a.reduce((n, q) => n + q.maxHp, 0)); };
    const mine = live(0), foes = live(1), on = !B.over && B.intro <= 0;
    SFX.mood({ phase: B.intro > 0 ? 'intro' : B.over ? 'over' : 'fight', kind: B.death ? 'death' : B.hunt ? 'hunt' : '', won: B.winner === 0,
      peril: on && frac(0) < 0.35 && frac(0) < frac(1),
      climax: on && (B.time > 120 || (mine.length + foes.length <= 2 && Math.max(frac(0), frac(1)) < 0.45)) });
  }
  f.B.snd.length = 0;
  SFX.crowd(f.B.exc + (f.B.over ? 0.3 : 0));
  paintOrders(); paintHand(); paintFightLog(); paintFightTip();
  drawBattle($('#arenaCanvas').getContext('2d'), f.B);
  if (f.B.over && f.B.outro > f.B.outroEnd) { finishFight(); return; }
  f.raf = requestAnimationFrame(fightLoop);
}
// After a fight: what each man gave, took and used.
// What is shown when a fight is done: the word of it and how it went, what it paid, each of your men with how he came
// out of it and what he did, the other side more briefly, and then whatever followed from it.
function fightReport(B) {
  const top = Math.max(1, ...B.fighters.map(f => f.dmgDealt)), mine = B.fighters.filter(f => f.team === 0);
  const foes = B.fighters.filter(f => f.team === 1).sort((a, b) => b.dmgDealt - a.dmgDealt);
  const best = mine.length > 1 ? mine.slice().sort((a, b) => b.dmgDealt - a.dmgDealt)[0] : null;
  const state = f => {
    const g = f.g;
    if (f.fate === 'dead') return ['Dead', 'red'];
    if (f.team === 1) return out(f) ? [f.yielded ? 'Yielded' : 'Down, spared', ''] : ['Standing', ''];
    const days = g.injury > 0 ? ` &middot; ${g.injury} week${g.injury === 1 ? '' : 's'}` : '';
    if (f.fate) return [(f.yielded || f.hp > 0 ? 'Yielded' : B.blunt ? 'Put down' : 'Carried off') + days, 'red'];
    return g.injury > 0 ? ['Wounded' + days, 'red'] : ['Unhurt', 'ok'];
  };
  const used = f => Object.entries(f.used).map(([n, c]) => `<span class="chip">${n}${c > 1 ? ' &times;' + c : ''}</span>`).join('');
  const face = (f, w, h) => `<canvas width="96" height="112" style="width:${w}px;height:${h}px" data-rface="${B.fighters.indexOf(f)}"></canvas>`;
  const man = f => {
    const [word, cls] = state(f), g = f.g, dead = f.fate === 'dead', hp = dead ? 0 : clamp(g.hp / maxHp(g), 0, 1);
    return `<div class="resman${dead ? ' dead' : ''}">${mine.length >= 3 ? face(f, 36, 42) : face(f, 48, 56)}
      <div class="who"><b>${g.name}</b> <small>${f.c.name}</small>${f === best && f.dmgDealt > 0 ? ' <span class="chip gold">Best of yours</span>' : ''}<span class="chip st ${cls}">${word}</span></div>
      <div class="bar hp"${tip(dead ? 'He did not leave the sand.' : `Health after the fight: ${Math.round(g.hp)} of ${maxHp(g)}.`)}><i style="width:${Math.round(hp * 100)}%"></i></div>
      <div class="nums"><span><b class="num">${Math.round(f.dmgDealt)}</b> dealt</span><span><b class="num">${Math.round(f.dmgTaken)}</b> taken</span><span><b class="num">${f.best ? Math.round(f.best) : '&ndash;'}</b> best blow</span></div>
      <div class="bar dealt"><i style="width:${Math.round(f.dmgDealt / top * 100)}%"></i></div>
      ${used(f) ? `<div class="used">${used(f)}</div>` : ''}</div>`;
  };
  const foe = f => {
    const [word, cls] = state(f);
    return `<div class="resfoe">${face(f, 24, 28)}<span class="nm">${f.g.beast ? f.c.name : f.g.name} <small class="${cls}">${word}</small></span>
      <span class="bar dealt"><i style="width:${Math.round(f.dmgDealt / top * 100)}%"></i></span><span class="num">${Math.round(f.dmgDealt)} dealt</span><span class="num">${Math.round(f.dmgTaken)} taken</span></div>`;
  };
  return `<div class="resmen${mine.length > 1 ? ' two' : ''}${mine.length >= 3 ? ' compact' : ''}${mine.length >= 5 ? ' three' : ''}">${mine.map(man).join('')}</div>
    <div class="resfoes"><div class="lbl">Against</div>${foes.slice(0, mine.length >= 5 ? 3 : 4).map(foe).join('')}${foes.length > (mine.length >= 5 ? 3 : 4) ? `<div class="dim" style="font-size:11px">and ${foes.length - (mine.length >= 5 ? 3 : 4)} more, listed in the full log below</div>` : ''}</div>
    ${B.log && B.log.length ? `<details class="reslog"><summary>The fight, line by line (${B.log.length})</summary><div class="lb">${fightLogHtml(B)}</div></details>` : ''}`;
}
// The head of that screen, and the tiles of what it paid.
function resultHead(B, win, title, tiles) {
  const secs = Math.round(B.time), how = B.endWord ? B.endWord[0] + B.endWord.slice(1).toLowerCase() : '';
  return `<div class="reshead ${win ? 'won' : 'lost'}"><h2 class="${win ? '' : 'bad'}">${title}</h2>
      <p>${[how, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} on the ${B.wild ? 'field' : 'sand'}`].filter(Boolean).join(' &middot; ')}</p></div>
    <div class="kvs restiles">${tiles.map(([k, v, note, cls]) => `<div class="${cls || ''}"><span>${k}</span><b class="num">${v}</b>${note ? `<small>${note}</small>` : ''}</div>`).join('')}</div>`;
}
function paintResultFaces() {
  if (typeof fight === 'undefined' || !fight || !fight.B) return;
  document.querySelectorAll('[data-rface]').forEach(cv => { const f = fight.B.fighters[+cv.dataset.rface]; if (f) drawPortrait(cv, f.g, f.team, fight.B.col[f.team], fight.B.colD[f.team]); });
}

function finishFight() {
  const f = fight;
  if (!f || f.finished) return;
  f.finished = true;
  cancelAnimationFrame(f.raf);
  const hands = !!f.B.hands;
  setHands(f.B, false); f.B.planning = false; f.B.cutins = false;             // nobody's hands are in it, and nothing is announced, while the rest is played out unseen
  $('#arenaPick').hidden = true; $('#arenaLog').hidden = true; $('#arenaHand').hidden = true; if ($('#arenaTip')) { $('#arenaTip').hidden = true; fightTipPlace($('#arenaTip'), null); }
  let guard = 0;
  while ((!f.B.over || f.B.outro <= f.B.outroEnd) && guard++ < 20000) stepBattle(f.B, 1 / 30);
  f.B.snd.length = 0; SFX.quiet();
  drawBattle($('#arenaCanvas').getContext('2d'), f.B);
  const B = f.B, mine = B.fighters.filter(x => x.team === 0), foes = B.fighters.filter(x => x.team === 1), stood = !G.ruin;
  const fought = (kind, won, more) => playtestSaw('fight ended', Object.assign({ kind, won, how: f.skipped ? 'skipped' : hands ? 'fought' : 'watched', men: mine.length, dead: mine.filter(x => x.fate === 'dead').length, types: mine.map(x => x.g.cls || 'beast').join(' ') }, more));
  const standing = [`${mine.filter(x => !out(x)).length} of ${mine.length}`, mine.some(x => x.fate === 'dead') ? `${mine.filter(x => x.fate === 'dead').length} dead` : 'none lost', mine.some(x => x.fate === 'dead') ? 'bad' : ''];
  // What followed is read on the sheet without scrolling, so lines of one kind are told as one: everyone the crowd
  // spared, everyone slain, and every deed entered in the annals. The first of each kind keeps its place in the order.
  const told = lines => { const out = [], at = {}, list = a => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    const kinds = [[/^<span class="dim">The crowd spares (.+)\.<\/span>$/, n => `<span class="dim">The crowd spares ${list(n)}.</span>`], [/^<span class="dim">(.+) is slain\.<\/span>$/, n => `<span class="dim">${list(n.map((x, i) => i ? x.replace(/^The /, 'the ') : x))} ${n.length > 1 ? 'are' : 'is'} slain.</span>`],
      [/^<span class="gold">A deed for the annals: (<b>.+<\/b>)\.<\/span>$/, n => `<span class="gold">${n.length > 1 ? 'Deeds' : 'A deed'} for the annals: ${list(n)}.</span>`]];
    for (const l of lines) { const k = kinds.findIndex(([re]) => re.test(l)); if (k < 0) { out.push(l); continue; } const m = kinds[k][0].exec(l)[1]; if (at[k] === undefined) { at[k] = out.length; out.push([m]); } else out[at[k]].push(m); }
    return out.map((l, i) => Array.isArray(l) ? kinds[Object.keys(at).find(k => at[k] === i)][1](l) : l); };
  const then = raw => { const lines = told(raw || []); return lines.length ? `<div class="resthen${lines.length > 4 ? ' pair' : ''}"><div class="lbl">What followed</div><ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul></div>` : ''; };
  if (f.practice) {                           // blunted swords in his own yard: it comes to nothing, and the sheet says so
    const me = B.meWas, won = B.winner === 0;
    SFX.play(won ? 'victory' : 'defeat'); SFX.music(null); fought('practice', won);
    showModal(`<div class="res">${resultHead(B, won, won ? 'He has the better of it' : 'He is put down', [
        ['Stepped clear of', me ? me.sides || 0 : 0, (me && me.sides) === 1 ? 'blow' : 'blows'],
        ['Turned on his dome', me ? me.turned || 0 : 0, (me && me.turned) === 1 ? 'blow' : 'blows'],
        ['Abilities answered', me ? me.answers || 0 : 0, 'braced, slipped or struck first']])}
      <p class="dim">Blunted swords, in your own yard. Nobody is hurt by it, and nothing is won or lost.</p>
      ${fightReport(B)}
      <div class="row"><button data-act="practice" data-v="${f.practice}">Again</button><button class="primary" data-act="leavearena">Back to the ludus</button></div></div>`);
    return;
  }
  if (f.wild) {
    // Whatever goes wrong in the reckoning, the player is never left looking at the last frame of a fight with no way on.
    let w;
    try { w = applyWildResult(B); }
    catch (err) {
      console.error(err);
      if (G.field) G.field.fight = null;
      w = { win: B.winner === 0, lines: ['<span class="dim">Something went wrong working out the result of this fight, and its rewards were not counted. The game carries on.</span>'] };
      try { save(); } catch (e2) { /* nothing more to be done */ }
    }
    SFX.play(w.win ? 'victory' : 'defeat'); SFX.music(null); fought('province', w.win); if (stood && G.ruin) playtestSaw('school fell', { why: G.ruin.why });
    showModal(`<div class="res">${resultHead(B, w.win, w.win ? 'The field is yours' : 'Driven off', [
        ['Yours standing', standing[0], standing[1], standing[2]],
        ['Foes felled', `${foes.filter(out).length} of ${foes.length}`, `${foes.filter(x => x.fate === 'dead').length} dead`]])}
      ${fightReport(B)}${then(w.lines)}
      <div class="row"><button class="primary" data-act="leavearena">Back to the column</button></div></div>`);
    return;
  }
  const r = applyBoutResult(f.bout, B, f.wager, f.pay, f.wkind);
  fought(f.bout.death ? 'to the death' : f.bout.hunt ? 'hunt' : 'bout', r.win, { purse: r.purse, wager: r.wager, paid: r.wagerGain || 0 });
  SFX.play(r.win ? 'victory' : 'defeat'); SFX.music(null);          // the fanfare has the floor
  const mood = r.avgExc > 0.55 ? ['Roaring', 'on its feet'] : r.avgExc > 0.3 ? ['Pleased', 'a good showing'] : ['Restless', 'it wanted more'];
  const tiles = [['Purse', r.purse ? `+${r.purse}` : '0', r.purse ? 'denarii' : 'you leave with nothing', r.purse ? 'gold' : '']];
  if (r.wager) tiles.push(['Wager', r.wagerGain ? `+${r.wagerGain}` : `&minus;${r.wager}`, r.wagerGain ? 'it pays' : r.win ? `lost: not ${WAGER_KINDS[r.kind].name.toLowerCase()}` : 'lost', r.wagerGain ? 'gold' : 'bad']);
  tiles.push(['Fame', r.fameGain ? `+${r.fameGain}` : '0', r.fameGain ? 'for the school' : 'none for losing']);
  tiles.push(['The crowd', mood[0], `<i class="meter"><i style="width:${Math.round(clamp(r.avgExc, 0, 1) * 100)}%"></i></i>${mood[1]}`]);
  if (mine.length > 1) tiles.push(['Yours standing', standing[0], standing[1], standing[2]]);
  showModal(`<div class="res">${resultHead(B, r.win, r.win ? 'Victory' : 'Defeat', tiles)}
    ${B.decision ? '<p class="dim">The fight dragged on, and the judges decided it.</p>' : ''}
    ${fightReport(B)}${then(r.lines)}
    <div class="row"><button class="primary" data-act="leavearena">Return to the ludus</button></div></div>`);
}

// ---------- actions ----------

const ACTIONS = {
  village(v, w, el, e) { const k = villagePick(el, e); if (k) villageWalkTo(k); },
  yard(v, w, el, e) {                       // click a fighter to open his dossier, a building to go to its screen
    if (ui.tab === 'ludus' && typeof yardKick === 'function') { const p = scenePoint(el, e); if (yardKick(p.x, p.y)) return; }      // a hen of the school's: he goes over and kicks it, and nothing else
    const h = typeof yardPick === 'function' ? yardPick(el, e) : null;
    // nothing there to click, or only the open ground of the yard: you walk to the spot, if you are in the place
    if (!h || h.low) { const p = typeof scenePoint === 'function' ? scenePoint(el, e) : null; if (p && typeof sceneWalk === 'function' && sceneWalk(ui.tab, p.x, p.y)) { SFX.ui('tick'); return; } if (!h) return; }
    if (h.house) { ui.hsel = h.house; ui.dealArm = null; SFX.ui('scroll'); render(); return; }      // a shield on the tavern wall: that house is the one read
    if (h.tavern) { ACTIONS[h.tavern === 'dice' ? 'tdice' : 'tbook'](); return; }                    // the dicers' corner, and the man with the book
    if (h.offer) { ui.csel = h.offer; SFX.ui('scroll'); render(); const row = document.querySelector('#view .lrow.sel'); if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' }); return; }      // a tablet on the board of work: that offer is the one read
    if (h.fighter) { ui.sel = h.fighter; ui.school = false; ui.schoolNext = false; villageWalkTo('ludus'); }
    else if (h.school) { if (ui.tab === 'ludus') ui.school = true; else ui.schoolNext = true; villageWalkTo('ludus'); }      // the school's own walls are seen to at the school
    else villageWalkTo(h.tab);       // he walks there; nothing opens until he arrives
    render();
  },
  activity(v, w, el) {
    const g = byId(v);
    if (!g || el.classList.contains('off')) return;
    g.activity = w; g.auto = false; ui.sel = g.id; save(); render();
  },
  actauto(v, w, el) {                       // leave him to the doctore, or take him back
    const g = byId(v);
    if (!g || el.classList.contains('off')) return;
    g.auto = !g.auto; if (g.auto) g.activity = doctorePick(g);
    ui.sel = g.id; save(); render();
  },
  actall(v, w, el) {
    if (el.classList.contains('off')) return;
    for (const g of G.roster) { if (g.away) continue; if (w === 'auto') { g.auto = true; g.activity = doctorePick(g); } else if (g.injury <= 0) { g.activity = w; g.auto = false; } }
    save(); render();
  },
  rsort() { const i = RSORTS.findIndex(s => s[0] === (ui.rsort || 'cells')); ui.rsort = RSORTS[(i + 1) % RSORTS.length][0]; render(); },
  sel(v, w, el, e) { if (e.target.closest('select')) return; ui.sel = +v; render(); },
  close() { closeModal(); checkEnd(); if (typeof cineFirst === 'function') cineFirst(); },      // (a notice gone: if the school's fame has just brought the Emperor's summons, that is shown now. intro.js)
  endday() {
    if (G.over) { checkEnd(); return; }
    const open = G.bouts ? G.bouts.filter(b => !b.done).length : 0;
    if (open && G.roster.some(canFight) && !ui.confirmSkip) {      // asked every time: to stay is not to have been asked (forceend is the answer that ends it)
      showModal(`<h2>Leave the games?</h2><p>There ${open === 1 ? 'is still a bout' : `are still ${open} bouts`} to be fought this week, and fighters fit to enter.</p>
        <div class="row"><button data-act="close">Stay</button><button class="primary" data-act="forceend">End the week</button></div>`);
      return;
    }
    ui.confirmSkip = false;
    const stood = !G.ruin;
    endDay(); playtestSaw('week ended'); if (stood && G.ruin) playtestSaw('school fell', { why: G.ruin.why });
    ui.turnAt = performance.now(); render();      // (the night goes over the pictures: see dayTurn in yard.js)
    SFX.ui(G.ruin ? 'thud' : isGamesDay() ? 'herald' : 'day');
    showWhatCame();
  },
  forceend() { closeModal(); ui.confirmSkip = true; ACTIONS.endday(); },
  evopt(v) {
    const pe = G.pendingEvent; if (!pe) { closeModal(); return; }
    const E = EVENTS[pe.id];
    if (E.opts[+v].ok && !E.opts[+v].ok(pe.c)) return;
    if (typeof roomWalks === 'function' && roomWalks(+v)) return;      // (in the room of a place he walks over to an opening before he takes it: rooms.js)
    const inLand = typeof landShows === 'function' && landShows(pe);      // answered beside the picture of a place, not in a window
    const before = eventSnap(), art = inLand ? '' : eventArt(pe.id);
    const res = E.opts[+v].run(pe.c);
    if (G.field && G.field.fight) { G.pendingEvent = null; save(); if (!inLand) closeModal(); startWildFight(); return; }       // it has come to blows
    log(`${E.title}: ${res}`);
    const title = E.title;
    G.pendingEvent = null; nextEvent(); save();
    if (inLand) { landTold(title, res, eventDiff(before)); render(); if (G.pendingEvent) showEvent(); return; }
    modalQueue[0] = `<div class="ev">${art}<h2>${title}</h2><p class="evtext">${res}</p>${eventDiff(before)}<div class="row"><button class="primary" data-act="close">Continue<span class="k">Enter</span></button></div></div>`;
    paintModal(); render();
    if (G.pendingEvent) showEvent();          // another matter is waiting behind this one
  },
  dossier(v) { if (manOpen()) return ACTIONS.manopen(v); ui.sel = +v; villageWalkTo('ludus'); render(); },      // (a friend or a rival clicked in a man's story: on his page, the page turns to that man)
  rowsel(v, w) { ui[v] = /^\d+$/.test(w) ? +w : w; render(); },
  dtab(v) { ui.dtab = v; render(); },
  rtab(v) { ui.rtab = v; render(); },
  panetab(v, w) { ui[v] = w; render(); },
  lfilter(v) { ui.lfilter = v; ui.lpage = 0; render(); },
  ltopic(v) { ui.ltopic = v; ui.lpage = 0; render(); },
  lcopy() {
    const f = ui.lfilter || 'all', topic = ui.ltopic || 'all', shown = G.log.filter(e => (f === 'all' || e.k === f) && logTopic(e, topic));
    const text = `Ludus Magnus: the chronicle of the house, week ${G.day}\n\n${logText(shown)}\n`;
    copyText(text, () => { ui.lcopied = G.day + ':' + shown.length; SFX.ui('scroll'); render(); });
  },
  // Visiting houses: the dialogue where codes change hands, and sending a house home (asked twice).
  visitopen() { ui.visitMsg = ''; ui.visitIn = ''; ui.visitArm = null; showModal(visitModal()); },
  visitcopy() { const code = houseCode(); if (code) copyText(code, () => { ui.visitCopied = code; SFX.ui('scroll'); refreshVisit(); }); },
  visitadmit() {
    const el = $('#visitIn'), r = admitHouse(el ? el.value : '');
    ui.visitMsg = r.text; ui.visitErr = !r.ok; ui.visitIn = r.ok || !el ? '' : el.value;
    if (r.ok) { ui.hsel = r.id; prunePicks(); }
    SFX.ui(r.ok ? 'chime' : 'thud');
    refreshVisit(false); render();
  },
  visitgo(v) {
    if (ui.visitArm !== v) { ui.visitArm = v; SFX.ui('warn'); render(); return; }
    ui.visitArm = null;
    if (dismissVisitor(v)) { prunePicks(); SFX.ui('gate'); }
    render();
  },
  ctab(v) { ui.ctab = v; render(); },
  pgturn(v, w) { const l = [...document.querySelectorAll(`[data-pg="${v}"]`)].find(x => x._pages); if (l) pgTurn(+w, l); },
  lpage(v) { ui.lpage = Math.max(0, (ui.lpage || 0) + (+v)); render(); },
  storyall(v) { ui.storyAll = ui.storyAll === +v ? null : +v; render(); },
  // A dealing with a house: those that cannot be taken back are asked twice.
  tbook() { bookModal(); },
  bkbet(v, w) { const r = bookBet(v, +w); SFX.ui(r.ok ? 'coin' : 'thud'); save(); render(); bookModal(r); },
  tword() { wordModal(); },
  twbuy(v) { const s = siteById(v), ok = !!s && placeWord(s); SFX.ui(ok ? 'coin' : 'thud'); save(); render();
    wordModal(ok ? { sid: s.id, text: `He draws it on the table with a wet finger: ${placeShape(s).n} rooms, and what is in each.` } : { text: 'He has nothing to tell you of that.' }); },
  tdice(v) {
    if (!v) { diceModal(); return; }
    const r = tavernDice(+v); SFX.ui(!r.ok ? 'thud' : r.win ? 'coin' : 'warn'); save(); render(); diceModal(r);
  },
  tnight() {
    if (ui.dealArm !== 'night') { ui.dealArm = 'night'; SFX.ui('warn'); render(); return; }
    ui.dealArm = null;
    const r = tavernNight(); weekSaid('tavMsg', { ok: r.ok && r.kind !== 'brawl', text: r.text });
    SFX.ui(r.ok ? 'chime' : 'thud'); save(); render();
  },
  hdeal(v, w) {
    const H = houseOf(v); if (!H) return;
    const [kind, id] = w.split(':'), key = v + ':' + w;
    if (kind !== 'gift' && ui.dealArm !== key) { ui.dealArm = key; SFX.ui('warn'); render(); return; }
    ui.dealArm = null;
    const r = houseDeal(H, kind, id ? +id : 0);
    weekSaid('dealMsg', { hid: v, ok: r.ok, text: r.text });
    SFX.ui(r.ok ? (kind === 'buy' ? 'coin' : 'chime') : 'thud');
    save(); render();
  },
  gearmore(v, w) { const k = v + ':' + w; ui.gearOpen = ui.gearOpen === k ? null : k; render(); },
  cpick(v, w) {
    const c = G.contracts.find(x => x.id === +v); if (!c) return;
    const id = +w;
    let p = ui.cpicks[c.id] || [];
    if (p.includes(id)) p = p.filter(x => x !== id);
    else {
      for (const k in ui.cpicks) ui.cpicks[k] = ui.cpicks[k].filter(x => x !== id);
      p = (ui.cpicks[c.id] || []).concat(id);
      while (p.length > c.size) p.shift();
    }
    ui.cpicks[c.id] = p; render();
  },
  cbest(v) {
    const c = G.contracts.find(x => x.id === +v), b = c && bestTeam(c); if (!b) return;
    const ids = b.men.map(g => g.id);
    for (const k in ui.cpicks) ui.cpicks[k] = ui.cpicks[k].filter(x => !ids.includes(x));
    ui.cpicks[c.id] = ids; render();
  },
  csend(v) { if (sendContract(v, ui.cpicks[v] || [], ui.cterms[v])) { delete ui.cpicks[v]; delete ui.cterms[v]; render(); } },
  cterms(v, w) { ui.cterms[v] = w; render(); },
  caround() { const c = askAround(); if (c) { ui.csel = c.id; SFX.ui('coin'); save(); render(); } },
  smithbuy(v) { if (buyItem(v)) { save(); render(); } },
  smithgive(v, w) { const g = byId(w); if (g && buyItem(v)) { equip(g, v); save(); render(); } },      // bought and straight onto a man
  smithsell(v) { if (sellItem(v)) { save(); render(); } },
  smithup() { if (upgradeSmith()) { (G.works = G.works || {}).smith = G.day; save(); render(); } },
  reforge(v) { if (reforge(v)) { SFX.ui('gear'); save(); render(); } },
  fit(v, w) { if (fitItem(v, w)) { SFX.ui('gear'); save(); render(); } },
  strip(v) { if (stripFit(v)) { SFX.ui('gear'); save(); render(); } },
  smithorder(v, w) { if (orderItem(v, w)) { SFX.ui('coin'); save(); render(); } },
  smithclear() { if (!ui.clearArm) { ui.clearArm = true; render(); return; } ui.clearArm = false; const r = sellOutclassed(); if (r.n) { SFX.ui('coin'); log(`${r.n} spare piece${r.n === 1 ? '' : 's'} sold back to the smith for ${r.sum} denarii.`); } save(); render(); },
  wearbest(v) { const g = byId(v); if (!g) return; for (const it of bestSpares(g)) equip(g, it.id); save(); render(); },
  tactic(v, w) { const g = byId(v); if (g && TACTICS[w]) { g.tactic = w; save(); render(); } },
  // the plan is made on the sand, before the fight: v is the man (or 'all'), w is "line:choice"
  fplan(v, w) {
    const B = fight && !fight.finished ? fight.B : null; if (!B || !B.planning) return;
    const [k, o] = String(w).split(':'); if (!PLAN[k] || !PLAN[k].opts[o]) return;
    for (const f of planners(B)) if (v === 'all' || B.fighters.indexOf(f) === +v) { f.g.plan = Object.assign(planOf(f.g), { [k]: o }); f.plan = planOf(f.g); f.planned = planSet(f.g).length > 0; if (k === 'prey') f.prey = null; }
    SFX.ui('tick'); paintOrders();
  },
  // the man the plan is being made for
  fplansel(v) { const B = fight && !fight.finished ? fight.B : null, f = B && B.planning ? B.fighters[+v] : null; if (f && planners(B).includes(f)) { B.planSel = f; paintOrders(); } },
  // one man (v), or every man ('all'), is set on one of theirs (w); said again of a man already set on him, it is taken back
  fprey(v, w) {
    const B = fight && !fight.finished ? fight.B : null; if (!B || !B.planning) return;
    const o = B.fighters[+w], men = planners(B).filter(f => v === 'all' || B.fighters.indexOf(f) === +v); if (!o || o.team === 0 || out(o) || !men.length) return;
    const off = men.every(f => f.prey === o);
    for (const f of men) if (off || f.prey !== o) setPrey(B, f, o);
    paintOrders();
  },
  // every man is given the orders of the one being planned for
  fplanall() {
    const B = fight && !fight.finished ? fight.B : null, s = B && B.planning ? B.planSel : null; if (!s) return;
    for (const f of planners(B)) if (f !== s) { f.g.plan = planOf(s.g); f.plan = planOf(f.g); f.planned = planSet(f.g).length > 0; if (s.prey) f.prey = s.prey; }
    paintOrders();
  },
  fplango() { const B = fight && !fight.finished ? fight.B : null; if (!B || !B.planning) return; B.planning = false; SFX.play('horn'); paintOrders(); },
  equip(v, w) { const g = byId(v); if (g && equip(g, w)) { save(); render(); } },
  unequip(v, w) { const g = byId(v); if (g && unequip(g, w)) { save(); render(); } },
  // (What each of these does to the school is a rule, and is in sim.js: here are only the sounds and the screen.)
  sell(v) { const g = byId(v); if (!g) return; playtestSaw('man sold', { type: g.cls, price: sellMan(g), wins: g.wins }); save(); render(); },
  free(v) {
    const g = byId(v); if (!g || !canFree(g)) return;
    const gain = freeMan(g);
    playtestSaw('man freed', { type: g.cls, wins: g.wins });
    log(`${g.name} is given the wooden sword and walks free. The city talks of little else. +${gain} fame.`, 'gold');
    save(); render();
    showModal(`<h2>The wooden sword</h2><p><b>${g.name}</b> takes the rudis from your hand and walks out through the gate a free man. Every fighter in the yard watches him go, and trains harder for it.</p><p>Fame <b class="num">+${gain}</b>. Morale rises across the ludus.</p>${okBtn()}`);
  },
  buy(v) { const g = G.market.find(m => m.id === +v), price = g && g.price; if (!buyMan(g)) return; playtestSaw('man bought', { type: g.cls, people: g.origin, price, power: Math.round(power(g)) }); ui.sel = g.id; save(); render(); },
  mhaggle(v) { const m = G.market.find(x => x.id === +v), r = haggle(m); if (r) { weekSaid('mktMsg', { id: +v, ok: r.ok, text: r.text }); SFX.ui(r.ok ? 'coin' : 'thud'); save(); render(); } },
  mhold(v) { if (holdMan(G.market.find(x => x.id === +v))) { SFX.ui('coin'); save(); render(); } },
  mtry(v) { const r = tryMan(G.market.find(x => x.id === +v)); if (r) { weekSaid('mktMsg', { id: +v, ok: r.ok, text: r.text }); SFX.ui('thud'); save(); render(); } },
  morder(v) { if (orderMan(v)) { SFX.ui('coin'); save(); render(); } },
  mbid(v) {                                    // one bid, and it cannot be taken back: asked twice
    if (ui.bidArm !== +v) { ui.bidArm = +v; SFX.ui('warn'); render(); return; }
    ui.bidArm = null;
    const id = G.auction ? G.auction.g.id : 0, r = auctionBid(+v);
    if (!r) return;
    SFX.ui(r.ok ? 'chime' : 'thud');
    if (r.ok) { ui.sel = id; }
    save(); render();
    showModal(`<h2>${r.ok ? 'Sold to you' : 'Outbid'}</h2><p>${r.text}</p>${okBtn()}`);
  },
  msell(v) {                                   // from the market: asked twice, since it cannot be undone
    if (ui.sellArm !== +v) { ui.sellArm = +v; render(); return; }
    ui.sellArm = null; SFX.ui('coin'); ACTIONS.sell(v);
  },
  school() { ui.school = !ui.school; render(); },
  build(v) { if (!buildUp(v)) return; playtestSaw('building raised', { building: v, level: G.fac[v] }); if (v === 'stables') SFX.ui('gate'); else if (v === 'eagle') SFX.ui('discover'); save(); render(); },
  ration(v) { G.ration = +v; save(); render(); },
  regimen(v) { G.regimen = clamp(+v, 0, REGIMENS.length - 1); log(`The men are now worked on a ${REGIMENS[G.regimen].name.toLowerCase()} regimen.`); save(); render(); },
  pick(v, w) {
    const b = G.bouts.find(x => x.id === +v); if (!b) return;
    const id = +w;
    let p = ui.picks[b.id] || [];
    if (p.includes(id)) p = p.filter(x => x !== id);
    else {
      for (const k in ui.picks) ui.picks[k] = ui.picks[k].filter(x => x !== id);
      p = (ui.picks[b.id] || []).concat(id);
      while (p.length > b.size) p.shift();
    }
    ui.picks[b.id] = p; render();
  },
  bbest(v) {
    const b = G.bouts.find(x => x.id === +v), t = b && bestBoutTeam(b); if (!t) return;
    const ids = t.men.map(g => g.id);
    for (const k in ui.picks) ui.picks[k] = ui.picks[k].filter(x => !ids.includes(x));
    ui.picks[b.id] = ids; render();
  },
  bfill() {
    if (!G.bouts) return;
    const P = cardPlan().plan; if (!Object.keys(P).length) return;
    G.bouts.forEach(b => { if (!b.done) ui.picks[b.id] = P[b.id] || []; });
    render();
  },
  bclear() { (G.bouts || []).forEach(b => { if (!b.done) ui.picks[b.id] = []; }); render(); },
  wagerset(v, w) { ui.wagers[v] = +w; render(); },
  sponsor() { if (sponsorFestival()) { SFX.ui('coin'); save(); render(); } },
  wkind(v, w) { (ui.wkind = ui.wkind || {})[v] = w; render(); },
  stakes(v) { if (ui.stakeArm !== +v) { ui.stakeArm = +v; render(); return; } ui.stakeArm = null; if (raiseStakes(v)) { SFX.ui('gate'); save(); } render(); },
  fight(v) { startFight(v); },
  hire(v) { const h = G.hires.find(x => x.id === +v); if (hireStaff(h)) { playtestSaw('staff hired', { post: h.role, fee: h.fee }); save(); render(); } },
  raise(v) { if (raiseStaff(v)) { SFX.ui('coin'); save(); render(); } },
  seek(v) { if (seekStaff(v)) { SFX.ui('coin'); save(); render(); } },
  fire(v) {
    if (!G.staff[v]) return;
    if (ui.fireArm !== v) { ui.fireArm = v; render(); return; }      // asked twice: his fee does not come back
    ui.fireArm = null;
    dismissStaff(v); save(); render();
  },
  // A petition spends favour, so it is asked twice.
  petition(v, w) {
    const key = v + ':' + w;
    if (ui.petArm !== key) { ui.petArm = key; SFX.ui('warn'); render(); return; }
    ui.petArm = null;
    const r = petition(v, w);
    weekSaid('petMsg', { k: v, ok: r.ok, text: r.text });
    SFX.ui(r.ok ? 'chime' : 'thud'); save(); render();
  },
  tithe() { if (payTithe()) { SFX.ui('coin'); save(); render(); } },
  gift(v) { if (sendGift(v)) { save(); render(); } },
  perk(v) {
    const g = byId(v); if (!g || g.perkPending <= 0) return;
    perkOffer(g); save(); ui.perkArm = null;
    showModal(perkModal(g)); paintPortraits();
  },
  // A perk is for good, so the first press on one only asks; the second takes it.
  perkreroll(v) { const g = byId(v); if (g && rerollPerk(g)) { ui.perkArm = null; SFX.ui('coin'); save(); modalQueue[0] = perkModal(g); paintModal(); paintPortraits(); } },
  forget(v, w) {
    const g = byId(v); if (!g) return;
    if (ui.forgetArm !== v + ':' + w) { ui.forgetArm = v + ':' + w; render(); return; }
    ui.forgetArm = null;
    if (forgetPerk(g, w)) { SFX.ui('gear'); save(); }
    render();
  },
  pickperk(v, w) {
    const g = byId(v); if (!g) { closeModal(); return; }
    if (ui.perkArm !== v + ':' + w) { ui.perkArm = v + ':' + w; modalQueue[0] = perkModal(g); paintModal(); paintPortraits(); return; }
    ui.perkArm = null; choosePerk(g, w); save(); SFX.ui('chime');
    if (g.perkPending > 0) { perkOffer(g); save(); modalQueue[0] = perkModal(g); paintModal(); render(); paintPortraits(); }
    else { closeModal(); render(); }
  },
  skipdays() {
    if (G.over) { checkEnd(); return; }
    let n = 0;
    do { endDay(); n++; } while (n < GAMES_EVERY && !isMarketDay() && !isGamesDay() && !G.over && !G.pendingEvent && !G.reports.length);
    ui.turnAt = performance.now();
    render();
    SFX.ui(G.ruin ? 'thud' : isGamesDay() ? 'herald' : 'day');
    showWhatCame();
  },
  tpick(v) { ui.tpick = +v; render(); },
  tenter() { if (enterTourney(ui.tpick)) { ui.tpick = null; render(); } },
  tbetpick(v) { ui.tbet = ui.tbet === v ? null : v; render(); },
  tbet(v) { if (ui.tbet && tourneyBet(ui.tbet, +v)) { ui.tbet = null; SFX.ui('coin'); save(); } render(); },
  ttend(v) { if (tendChampion(v)) { SFX.ui('gear'); save(); } render(); },
  twatch() { if (!ui.watchArm) { ui.watchArm = true; render(); return; } ui.watchArm = false; if (watchTourney()) { SFX.ui('gate'); save(); } render(); },
  tfight() { if (G.tourney && G.tourney.bout) startFight(null, G.tourney.bout); },
  saves() { ui.confirmSlot = null; ui.saveMsg = ''; showModal(savesModal()); },
  help(v) {                                  // opened at the page for where you are, unless one is asked for
    if (modalQueue.length) return;
    ui.helpTab = v && HELP_TABS.some(t => t[0] === v) ? v : fight && !fight.finished ? 'fights' : G.field ? 'province' : ['market', 'smith', 'facilities', 'patrons', 'rivals', 'contracts'].includes(ui.tab) ? 'town' : ui.tab === 'arena' ? 'fights' : ui.helpTab || 'basics';
    if (fight && !fight.finished && !fight.B.over && !fight.paused) { fight.paused = true; paintSpeed(); }
    showModal(helpModal());
  },
  helptab(v) { ui.helpTab = v; if (modalQueue.length) { modalQueue[0] = helpModal(); paintModal(); } },
  toldpage(v) { ui.toldPage = (ui.toldPage || 0) + Number(v); if (modalQueue.length) { modalQueue[0] = toldModal(); paintModal(); } },
  helptut() { if (fight && !fight.finished) return; closeModal(); if (G.field) { tutorState().hints = true; tutorState().seen = {}; save(); render(); } else ACTIONS.tuton(); },
  slotload(v) { if (!titleFresh()) save(); if (loadSlot(+v)) afterLoad(); else refreshSaves('That campaign could not be opened. It has been left as it was.', true); },
  slotcopy(v) {
    if (slotInfo(+v) && !confirmSlot('copy' + v)) return;
    refreshSaves(copyToSlot(+v) ? `Current game copied to slot ${v}.` : 'There is no room left to store another save.', false);
  },
  slotnew(v) { if (!titleFresh()) save(); slot = +v; newGame(); playtestSaw('campaign begun'); afterLoad(); intro(); },
  slotdel(v) {
    if (!confirmSlot('del' + v)) return;
    deleteSlot(+v);
    if (+v === slot) {            // the game being played was deleted: move to another save, or start afresh here
      let n = 0;
      for (let i = 1; i <= SLOT_COUNT && !n; i++) if (slotInfo(i)) n = i;
      if (titleOn()) {            // at the main menu he stays at it, with another campaign behind it, or none
        titleScreen.at = n ? slotInfo(n).savedAt : 0;
        titleScreen.fresh = !(n && loadSlot(n));
        if (titleScreen.fresh) unbegunHouse();
        ui.sel = null; ui.picks = {}; ui.wagers = {}; ui.tpick = null; ui.overShown = false; ui.ruinShown = false; ui.tab = 'ludus';
        render(); titleWrite(); refreshSaves(`Slot ${v} deleted.`);
        return;
      }
      if (n && loadSlot(n)) { afterLoad(); return; }
      newGame(); afterLoad(); intro(); return;
    }
    refreshSaves(`Slot ${v} deleted.`);
  },
  slotrestore(v) {
    if (!confirmSlot('restore' + v)) return;
    if (+v === slot) { if (loadSlot(+v, true)) afterLoad(); return; }
    const d = readSlot(+v, true);
    if (d) localStorage.setItem(slotKey(+v), JSON.stringify(d));
    refreshSaves(`Slot ${v} put back to its backup.`);
  },
  slotexport(v) {
    if (+v === slot) save();
    const d = readSlot(+v); if (!d) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }));
    a.download = `ludus-magnus-slot${v}-week${d.day}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    refreshSaves(`Slot ${v} exported as ${a.download}.`);
  },
  slotimport(v) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(t => { const err = importSave(t, +v); refreshSaves(err || `Imported into slot ${v}. Press Load to play it.`, !!err); });
    };
    inp.click();
  },
  tutstart() { tourBegin(); playtestSaw('tour begun'); save(); closeModal(); render(); },
  tuton() { tourBegin(); playtestSaw('tour begun'); save(); render(); },
  tutnext() { G.tut.step++; save(); render(); },
  fhintok(v) { tutorState().seen[v] = true; keepGame(); if (fight) fight.tipSig = null; paintFightTip(); },
  tutback() { let i = G.tut.step - 1; while (i > 0 && TUTORIAL[i].until) i--; G.tut.step = Math.max(0, i); save(); render(); },
  tutoff() { playtestSaw('tour left', { step: G.tut.on ? G.tut.step : -1 }); G.tut.on = false; G.tut.hints = false; keepGame(); renderTutor(); if (fight) { fight.tipSig = null; paintFightTip(); } },
  hintok(v) { tutorState().seen[v] = true; save(); renderTutor(); },
  fightgo() { closeModal(); const f = ui.heldFight; ui.heldFight = null; if (!f) return; if (f[0] === 'wild') startWildFight(); else if (f[0] === 'practice') startPractice(f[1], f[2]); else startFight(f[0], f[1]); },
  // a practice bout as this man (v), against the man chosen for it on his Orders page
  practice(v) { if (modalQueue.length) closeModal(); if (fight && fight.finished) { $('#arena').hidden = true; fight = null; } startPractice(+v, (ui.pfoe || {})[+v]); },
  ruinstep(v) { G.ruin.step = +v; save(); refreshRuin(); },
  ruinpick(v) { ruinFighter(+v || null); save(); refreshRuin(); },
  ruinboon(v) { ruinBoon(v); save(); refreshRuin(); },
  ruinbuy(v) { if (buyLegacy(v)) { save(); refreshRuin(); } },
  ruinstart() {
    // how it fell, and who was got out: kept with the family, for the pictures of it (intro.js)
    if (G.ruin) { const got = G.ruin.fighter ? byId(G.ruin.fighter) : null; G.dynasty.fell = { why: G.ruin.why, man: got ? got.name : null }; (G.dynasty.cines = G.dynasty.cines || {}).fall = 1; }
    if (!startHeir()) return;
    playtestSaw('heir begun');
    modalQueue.length = 0; paintModal();
    ui.sel = null; ui.picks = {}; ui.wagers = {}; ui.tpick = null; ui.overShown = false; ui.ruinShown = false; ui.tab = 'ludus';
    save(); render();
    if (typeof cinePlay === 'function') cinePlay('fall', heirIntro); else heirIntro();
  },
  devclose() { ui.dev = false; renderDev(); },
  dev(v, w) {
    if (!DEV[v]) return;
    try { ui.devMsg = DEV[v](w); } catch (e) { ui.devMsg = 'Failed: ' + e.message; console.error(e); }
    if (!G.ruin) save();
    render();
    if (G.pendingEvent && !modalQueue.length) showEvent();
    checkEnd();
    renderDev();
  },
  reload() { save(); location.reload(); },
  updatelater() { const el = document.getElementById('updatebar'); if (el) el.remove(); },
  mute() { SFX.toggle(); paintSpeed(); renderTop(); SFX.ui('click'); },
  speed(v) { if (fight && !(fight.B.hands && +v > 1)) { fight.speed = +v; ui.fspeed = +v; try { localStorage.setItem('ludus-magnus-fspeed', v); } catch (e) { /* storage unavailable */ } if (fight.paused) fight.paused = false; paintSpeed(); } },
  fstep() {                                   // stop it, or if it is stopped move it on a tenth of a second
    if (!fight || fight.finished || fight.B.over) return;
    if (!fight.paused) fight.paused = true; else for (let i = 0; i < 3; i++) stepBattle(fight.B, 1 / 30);
    paintSpeed();
  },
  order(v) {
    if (!fight || fight.finished || !canOrder(fight.B, v)) return;
    if (fight.armed !== v) { fight.armed = v; fight.armT = performance.now(); SFX.ui('warn'); paintOrders(); return; }
    fight.armed = null; if (giveOrder(fight.B, v)) paintOrders();
  },
  flog() { ui.flog = !ui.flog; if (fight) fight.logSig = ''; paintFightLog(); paintSpeed(); },
  // The man he fights as: one of his still standing (v, his place among the fighters), or nobody ('watch'). It is said
  // for this fight when the fight asks, or early in it while his man is untouched (maySwap); after that, while his man
  // stands, there is no changing him.
  fme(v) {
    const B = fight && !fight.finished ? fight.B : null; if (!B || B.over) return;
    if (v === 'watch') { setHands(B, false); if (B.planning) B.meWas = null; handsOff(); }
    else {
      const m = B.fighters[+v]; if (!m || !myMen(B).includes(m) || m === B.me || (B.me && !B.planning && !B.take && !maySwap(B))) return;
      const asked = !!B.take || maySwap(B);
      setHands(B, true); fightAs(B, m); handsOff();
      if (asked) { B.slowmo = 0.5; feed(B, `You fight ${B.fell ? 'on ' : ''}as ${m.g.name}`, 0, 'note'); vfx(B, { k: 'ring', under: true, x: m.x, y: m.y, r: 15, col: '#ffd24a', dur: 0.5, fill: true }); }
      if (B.planning) B.planSel = m;
    }
    SFX.ui('tick'); fight.speed = fightSpeed(B); fight.ordState = ''; paintOrders(); paintHand();
  },
  // His hands into the fight, or out of it: the standing choice, kept for the fights to come. Put back in, he is the
  // man he was if that man still stands, and otherwise the fight asks (stepBattle).
  fhands() {
    const on = fight && !fight.finished ? !fight.B.hands : !!ui.watch;
    ui.watch = !on; try { localStorage.setItem('ludus-magnus-watch', ui.watch ? '1' : '0'); } catch (e) { /* storage unavailable */ }
    if (fight && !fight.finished) { setHands(fight.B, on); handsOff(); fight.speed = fightSpeed(fight.B); fight.ordState = ''; paintOrders(); paintHand(); }
  },
  // the fight has stopped for his man's full charge: the ability he names, the foe he turns to, the whole side set on that foe, or the charge held
  abpick(v) { if (picking() && pickAbility(fight.B, +v)) { handsOff(); paintOrders(); } },
  abtarget(v) { if (picking() && faceFoe(fight.B, fight.B.fighters[+v])) { SFX.ui('tick'); paintOrders(); } },
  abmark() { const B = picking() ? fight.B : null; if (B && B.pick.target && !out(B.pick.target) && markFoe(B, B.pick.target)) { SFX.ui('tick'); fight.faceSig = ''; paintOrders(); } },
  abhold() { if (picking() && holdCharge(fight.B)) { handsOff(); paintOrders(); } },
  // The whole side set on the man he faces, or let off him again.
  fmark() { const B = fight && !fight.finished ? fight.B : null; if (B && !B.over && B.me && B.me.target && !out(B.me.target) && markFoe(B, B.me.target)) { SFX.ui('tick'); fight.faceSig = ''; paintHand(); } },
  // What the graphics card does to the pictures (shade.js): the corners taken off their stairs, the light that glows, the air and the water that bend, and the mood of the hour.
  smooth() { shadeFlip('smooth'); },
  glow() { shadeFlip('glow'); },
  bend() { shadeFlip('bend'); },
  mirror() { shadeFlip('mirror'); },
  mood() { shadeFlip('mood'); },
  playtest() { playtestFlip(); },
  cutins() { ui.noCut = !ui.noCut; try { localStorage.setItem('ludus-magnus-cutins', ui.noCut ? '0' : '1'); } catch (e) { /* storage unavailable */ } if (fight) { fight.B.cutins = !ui.noCut; fight.ordState = ''; paintOrders(); } },
  abil(v, w) { const g = byId(v); if (g && toggleAbility(g, w)) { save(); render(); } },
  absig(v, w) { const g = byId(v); if (g && setSignature(g, w)) { SFX.ui('tick'); save(); render(); } },
  skip() {
    if (!fight || fight.finished) return;
    if (!fight.B.over && fight.armed !== 'skip') { fight.armed = 'skip'; fight.armT = performance.now(); paintOrders(); return; }
    fight.skipped = !fight.B.over;
    finishFight();
  },
  pause() { if (fight && !fight.finished && !fight.B.over) { fight.paused = !fight.paused; handsOff(); paintSpeed(); } },
  leavearena() { SFX.stop(); SFX.music(G.field ? 'wild' : 'ludus'); $('#arena').hidden = true; fight = null; closeModal(); nextEvent(); render(); showWhatCame(); },
  wildclick(v, w, el, e) { provClick(el, e); },
  quests() { if (modalQueue.length) { if (modalQueue[0].startsWith('<div class="quests">')) closeModal(); return; } ui.dropArm = null; SFX.ui('scroll'); showModal(questsModal()); },
  questdrop(v) { if (ui.dropArm !== +v) { ui.dropArm = +v; SFX.ui('warn'); } else { ui.dropArm = null; if (errandDrop(+v)) { SFX.ui('thud'); save(); render(); } } if (modalQueue.length && modalQueue[0].startsWith('<div class="quests">')) { modalQueue[0] = questsModal(); paintModal(); } },
  qtab(v) { ui.qtab = +v; ui.dropArm = null; SFX.ui('tick'); if (modalQueue.length && modalQueue[0].startsWith('<div class="quests">')) { modalQueue[0] = questsModal(); paintModal(); } },
  questgo(v) { if (modalQueue.length) closeModal(); if (ui.man) ACTIONS.manback(); ACTIONS.wildgo(v); },
  wildgo(v) {
    const F = G.field; if (!F) return;
    if (prov.scene && !landLeave()) return;      // sent somewhere from a place that is being looked at: away from it first (unless something there waits on an answer)
    if (outPlace(v)) { provBound(v); if (prov.big) { prov.big = false; render(); } return; }      // one of the places under the walls: to its door, and in
    const st = v === 'home' ? { x: WILD.TOWN.x + 12, y: WILD.TOWN.y } : siteById(v); if (!st) return;      // home: right up to the gate, so that arriving takes you in
    if (v !== 'home' && !wildFree() && !homeGround(st.x, st.y)) { provTied(); return; }
    prov.bound = null;
    const path = provPath(F.x, F.y, st.x, st.y) || (v === 'home' ? provPath(F.x, F.y, WILD.TOWN.x + 22, WILD.TOWN.y) : null);
    if (path) { prov.path = path; prov.dest = v === 'home' ? 'Home' : st.name; if (prov.big) { prov.big = false; render(); } } else prov.hint = performance.now() + 1600;
  },
  bigmap() { if (!G.field || (prov.scene && !landLeave())) return; prov.big = !prov.big; prov.path = prov.big ? prov.path : prov.path; render(); },
  scout() { if (!G.field || placeNow()) return; prov.big = false; prov.night = performance.now(); campScout(); SFX.ui('discover'); fieldDayDone(); },
  makecamp() { if (!G.field || placeNow()) return; prov.big = false; prov.night = performance.now(); G.field.march = 0; fieldDay('camp'); SFX.ui('camp'); fieldDayDone(); },      // a rested column starts next week with a whole day's march
  landuse() {
    if (!G.field || G.pendingEvent) return;
    const n = landmarkHere(), st = n && landUseState(n); if (!st || st.why) return;
    const day = !!st.u.week; if (day) { prov.big = false; prov.night = performance.now(); }
    const out = landUseRun(n); if (!out) return;
    if (prov.scene) prov.scene.look = '';
    if (G.field) G.field.note = { day: G.day, ok: true, text: `<b>${n}.</b> ${out}` };
    SFX.ui(day ? 'camp' : 'coin'); save();
    if (day) fieldDayDone(); else render();
  },
  landenter() { if (!G.field || G.pendingEvent || prov.scene) return; const n = landmarkHere(); if (n) landEnter(n); },
  landleave() { if (landOut()) SFX.ui('step'); },
  landclick(v, w, el, e) { landClick(el, e); },
  landspot(v) { landSpot(v); },
  landcont() { landCont(); },
  // a man of the camp clicked, or "Whole page" on a dossier at the school: his page, over the whole screen (and from his page, another man's)
  manopen(v) { if (!byId(v)) return; if (ui.man !== +v) { ui.gearOpen = null; ui.sellArm = null; ui.forgetArm = null; } ui.man = +v; render(); },
  manback() { if (byId(ui.man)) ui.sel = ui.man; ui.man = null; ui.sellArm = null; ui.forgetArm = null; render(); },      // (at the school, the list is left on the man last looked at)
  manturn(v) { const men = manMen(), i = men.findIndex(g => g.id === ui.man); if (i >= 0 && men.length > 1) ACTIONS.manopen(men[(i + +v + men.length) % men.length].id); },
  cinenext() { if (cineOn()) cineGo(cine.i + 1); },
  cineback() { if (cineOn()) cineGo(cine.i - 1); },
  cineskip() { cineEnd(); },
  cinereplay(v) { if (fight && !fight.finished) return; modalQueue.length = 0; paintModal(); cinePlay(v || 'opening', null, true); },      // from the menu: shown again, and then the game as it was
  // the main menu (further down): on with the campaign behind it, a new one, its settings, and in the exe the way out; and the way to it from the menu
  titlewalk(v, w, el, e) {                  // a click on the picture behind the main menu: the lanista walks to the spot, as he does in his yard (sceneWalk, places.js)
    const T = titleScreen, p = T && typeof scenePoint === 'function' ? scenePoint(T.cv, e) : null;
    if (p && typeof yardKick === 'function' && yardKick(p.x, p.y)) return;      // a hen: he goes over and kicks it
    if (p && typeof sceneSpot === 'function') yardGuest.goal = sceneSpot('ludus', p.x, p.y);
  },
  titlego() { if (!titleOn()) return; modalQueue.length = 0; paintModal(); titleEnd(); resume(); },
  titlenew() {
    if (!titleOn()) return;
    if (titleScreen.fresh && slot) { titleEnd(); save(); playtestSaw('campaign begun'); intro(); return; }      // the house behind the menu is the new one: it is kept from now (in the empty slot it stands in)
    let free = 0;
    for (let n = SLOT_COUNT; n >= 1; n--) if (!slotInfo(n)) free = n;
    if (free) { ACTIONS.slotnew(free); return; }
    ACTIONS.saves(); refreshSaves('Every slot is in use. To begin a new game, delete a campaign here first (Export will write it to a file to keep).', true);
  },
  titleset() { ui.menuPage = 'settings'; ui.menuMsg = ''; ui.exitArm = false; showModal(menuModal()); },
  titleexit() { window.close(); },      // (the exe: everything was saved before the menu came up)
  titlereport() { window.open(REPORT_URL, '_blank', 'noopener'); },      // (the page where a player writes down a bug or an idea, opened beside the game)
  menutitle() { if (fight && !fight.finished) return; save(); closeModal(); titleShow(); },
  // the encyclopedia (further down): opened from the menu and from the main menu, its sections, its pages, and the names in a page that lead to another
  codex() {
    if (modalQueue.length) return;
    const C = codexAt(); C.all = codexEntries(); C.find = ''; C.back = [];      // (written afresh each time: some pages say how this house stands)
    if (fight && !fight.finished && !fight.B.over && !fight.paused) { fight.paused = true; paintSpeed(); }      // the sand waits
    showModal(codexModal()); codexPics();
    const box = $('#codexFind'); if (box) box.focus({ preventScroll: true });
  },
  menucodex() { closeModal(); ACTIONS.codex(); },
  codexsec(v) { const C = codexAt(), box = $('#codexFind'); C.sec = v; C.id = ''; C.find = ''; if (box) box.value = ''; codexPaint(); },
  codexpick(v) { codexAt().id = v; codexPaint(true); },
  // a name in a page: on to that thing's own page, and the page left is remembered for Back
  codexgo(v) {
    const C = codexAt(), to = C.all.find(e => e.id === v), now = codexNow();
    if (!to) return;
    if (now && now !== to) { C.back.push(now.id); if (C.back.length > 40) C.back.shift(); }
    codexTo(to);
  },
  codexback() { const C = codexAt(), id = C.back.pop(), to = C.all.find(e => e.id === id); if (to) codexTo(to); },
  askreset() {
    showModal(`<h2>Abandon the ludus?</h2><p>Your current game will be lost.</p>
      <div class="row"><button data-act="close">Keep playing</button><button class="primary" data-act="reset">Start anew</button></div>`);
  },
  reset() {
    modalQueue.length = 0; paintModal();
    ui.sel = null; ui.picks = {}; ui.wagers = {}; ui.overShown = false; ui.ruinShown = false; ui.tab = 'ludus';
    newGame(); render(); intro();
  },
};

const CHANGES = {
  tactic(v, val) { const g = byId(v); if (g) { g.tactic = val; save(); render(); } },
  wager(v, val) { ui.wagers[v] = +val; },
  practicefoe(v, val) { (ui.pfoe = ui.pfoe || {})[+v] = +val || 0; },
  autorest(v, val, el) { G.autoRest = el.checked; save(); },
  slotname(v, val, el) { nameSlot(+v, el.value); },      // no redraw: a click that ended the typing must still land
  housename(v, val, el) { nameHouse(el.value); ui.visitCopied = null; const out = $('#visitOut'); if (out) out.value = houseCode(); },      // nor here: only the code is written again
};

// What each kind of click sounds like. Anything not named here makes the plain click; '' is silent
// (it makes its own sound, or the thing it starts does).
const CLICK_SOUND = {
  fplan: '', fplansel: 'tick', fprey: 'tick', fplanall: 'tick',
  cinenext: 'scroll', cineback: 'scroll', toldpage: 'scroll', cineskip: 'tick', cinereplay: 'scroll',
  titlego: 'gate', titlenew: 'scroll', titleset: 'scroll', titleexit: 'tick', titlereport: 'tick', menutitle: 'scroll', titlewalk: 'tick',
  codex: 'scroll', menucodex: 'scroll', codexsec: 'tick', codexpick: 'tick', pgturn: 'scroll', panetab: 'tick', codexgo: 'tick', codexback: 'tick',
  visitcopy: '', visitadmit: '', visitgo: '',
  village: '', sel: 'tick', rowsel: 'tick', dtab: 'tick', rtab: 'tick', dossier: 'tick', pick: 'tick', cpick: 'tick', tpick: 'tick', activity: 'tick', yard: 'tick', speed: 'tick',
  buy: 'coin', smithbuy: 'coin', smithgive: 'coin', smithsell: 'coin', smithup: 'coin', hire: 'coin', build: 'coin', gift: 'coin', sell: 'coin', tenter: 'coin',
  equip: 'gear', unequip: 'gear', pickperk: 'chime', free: 'chime', csend: 'gate',
  endday: '', forceend: '', makecamp: '', landuse: '', wildclick: '', landclick: '', landspot: '', landleave: '', landenter: '', landcont: 'tick', bigmap: 'scroll', wildgo: 'tick', manopen: 'tick', manback: 'tick', manturn: 'tick', skipdays: '', fight: '', tfight: '', order: '', pause: 'tick', actall: 'click', rsort: 'tick', help: 'scroll', tactic: 'tick', bbest: 'tick', bfill: 'tick', bclear: 'tick', wagerset: 'tick', lfilter: 'tick', cbest: 'tick', msell: 'warn', fire: 'warn', slotdel: 'warn', slotcopy: 'tick', slotrestore: 'warn', slotload: 'chime', fme: '', fhands: 'click', fmark: '', cutins: 'click', abil: 'tick', mute: '', fightgo: '', tutnext: 'tick', tutback: 'tick', hintok: 'tick', evopt: 'scroll', skip: '', leavearena: 'tick',
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act, fn = ACTIONS[act];
  SFX.init();                                // sound may only begin from a click, so the first one wakes it
  if (!ui.musicBegun) { ui.musicBegun = true; if (!fight) SFX.music(G && G.field ? 'wild' : 'ludus'); }
  if (fn && !el.classList.contains('off')) { const s = act in CLICK_SOUND ? CLICK_SOUND[act] : 'click'; if (s) SFX.ui(s); }
  if (fn) fn(el.dataset.v, el.dataset.w, el, e);
});
// Where the mouse is over the map of the province, so that a place can say what it is.
document.addEventListener('mousemove', e => {
  if (!G || !G.field) return;
  const cv = $('#wildCanvas');
  if (e.target !== cv) { prov.mouse = null; return; }
  const r = cv.getBoundingClientRect();
  prov.mouse = { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height };
});
// A click on the sand while an ability is being announced cuts the announcement short.
document.addEventListener('click', e => {
  if (!fight || !fight.B || e.target.id !== 'arenaCanvas') return;
  if (fight.B.planning && fight.B.intro <= 0 && !fight.B.over && !fight.finished) {      // planning: a click on one of yours takes him up, and one on a foe sets him (with Shift, every man) on that foe
    const B = fight.B, o = B.inspect; if (!o || out(o)) return;
    if (o.team === 0) { if (planners(B).includes(o)) { SFX.ui('tick'); ACTIONS.fplansel(B.fighters.indexOf(o)); } }
    else if (B.planSel) { SFX.ui('tick'); ACTIONS.fprey(e.shiftKey ? 'all' : B.fighters.indexOf(B.planSel), B.fighters.indexOf(o)); }
    return;
  }
  if (fight.B.pick && !fight.finished) { const o = fight.under; if (o && o.team !== 0 && !out(o)) ACTIONS.abtarget(fight.B.fighters.indexOf(o)); return; }      // choosing an ability: a click on a foe turns his man to face him
  if (fight.B.take && !fight.finished) { const o = fight.under; if (o && myMen(fight.B).includes(o)) ACTIONS.fme(fight.B.fighters.indexOf(o)); return; }      // the fight is asking whom he fights on as: a click on one of his own is the answer
  if (fight.B.fatal) { if (fight.B.fatal.t > 0.7) fight.B.fatal.t = fight.B.fatal.dur; }      // a click sends a death screen on, once the blow has fallen
  else if (fight.B.cut) fight.B.cut.t = fight.B.cut.dur;
  else if (fight.B.intro > 0.5) fight.B.intro = 0.5;               // and one during the entrance sends the card away
  else if (fight.B.over && fight.B.outro > (fight.B.hands ? 1.6 : 0.8)) fight.B.outro = fight.B.outroEnd;      // and one when it is over goes on to the result (not the last blow of a man still striking)
});
// The mouse on the sand, while his hands are in the fight: the left button strikes for as long as it is held (and,
// pressed on one of theirs, sets his man to face that one); the right button, held and the mouse flicked, is his
// answer to a blow that is held over him (wardAim). While an ability is coming at him the same two are his answer to
// that (handDown, in combat.js).
document.addEventListener('mousedown', e => {
  if (!fight || fight.finished || e.target.id !== 'arenaCanvas' || (e.button !== 0 && e.button !== 2) || !handsLive()) return;
  e.preventDefault();
  if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
  const B = fight.B, o = fight.under;
  // early in a fight, the button pressed on another man of his own: he fights as that man instead (and strikes at nothing, which would settle it)
  if (e.button === 0 && o && o !== B.me && maySwap(B) && myMen(B).includes(o)) { SFX.ui('tick'); ACTIONS.fme(B.fighters.indexOf(o)); return; }
  if (e.button === 0) { if (o && o.team !== 0 && !out(o) && !B.answer && B.me.lock !== o && faceFoe(B, o)) SFX.ui('tick'); handDown(B, 'strike'); const r = e.target.getBoundingClientRect(); fight.drag = { x: e.clientX, y: e.clientY, w: r.width, up: 0, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }], path: [[0, 0]] }; handRose(B, { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, r: AIM_DRAG }); }
  else { handDown(B, 'guard'); const r = e.target.getBoundingClientRect(); fight.ward = { x: e.clientX, y: e.clientY, mx: e.clientX, my: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height, m: B.moment }; handRose(B, { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, r: AIM_DRAG, ward: true }); }
});
document.addEventListener('mouseup', e => { if (fight && !fight.finished) { if (e.button === 0) { handUp(fight.B, 'strike'); if (fight.drag && !fight.drag.up) fight.drag.up = performance.now(); } else if (e.button === 2) { fight.ward = null; if (fight.B.inp.rose && fight.B.inp.rose.ward) handRose(fight.B, null); } } });
document.addEventListener('contextmenu', e => { if (fight && !fight.finished && e.target.id === 'arenaCanvas') e.preventDefault(); });      // (the right button is his answer to a blow, not the browser's menu)
// The strike button held and the mouse drawn across the sand: where it has got to from where the button went down
// says which blow he is sent to make (handAim, in combat.js, which is told the way it lies from there: any way round),
// once that is AIM_DRAG of the picture's width away. A mouse
// in flight is taken to be where it will be in AIM_AHEAD milliseconds, by how it has gone over the last AIM_SPAN, so that
// a flick is read as it begins; one going faster than AIM_FAST of the width a millisecond is on its way somewhere, and
// the blow waits a moment for it. And the hand goes on a little after the button is let go: it is followed for AIM_AFTER.
const AIM_DRAG = 0.025, AIM_AHEAD = 70, AIM_SPAN = 100, AIM_FAST = 0.0003, AIM_AFTER = 140;
// The way the mouse has gone, in degrees as the fight counts ways: 0 to the right, 90 up, 180 to the left, 270 down, and anything between.
const mouseWay = (dx, dy) => (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360;
function dragAim(f) {
  const D = f.drag, now = performance.now();
  if (!D) return;
  if (D.up && now - D.up > AIM_AFTER) { f.drag = null; handRose(f.B, null); return; }
  const P = D.pts, a = P[0], b = P[P.length - 1], fresh = now - b.t < 50 && b.t > a.t, vx = fresh ? (b.x - a.x) / (b.t - a.t) : 0, vy = fresh ? (b.y - a.y) / (b.t - a.t) : 0;
  const dx = b.x - D.x + vx * AIM_AHEAD, dy = b.y - D.y + vy * AIM_AHEAD;
  handAim(f.B, Math.hypot(dx, dy) < D.w * AIM_DRAG ? null : mouseWay(dx, dy), Math.hypot(vx, vy) > D.w * AIM_FAST, D.path);      // (path: the line it has been drawn along, which is shown as his swipe)
}
// The right button held and the mouse flicked: his answer to a blow that is held over his man (handWard, in
// combat.js), said once the mouse is AIM_DRAG of the picture's width from where it was when the blow was held, or
// from where the button went down if that was later. The ring it may be flicked across is drawn there.
function wardAim(f) {
  const D = f.ward, B = f.B;
  if (!D) return;
  const M = B.moment && B.moment.mine ? B.moment : null;
  if (D.m !== M) { D.m = M; D.x = D.mx; D.y = D.my; handRose(B, { u: (D.x - D.l) / D.w, v: (D.y - D.t) / D.h, r: AIM_DRAG, ward: true }); }
  if (!M || M.said) return;
  const dx = D.mx - D.x, dy = D.my - D.y;
  if (Math.hypot(dx, dy) >= D.w * AIM_DRAG && handWard(B, mouseWay(dx, dy))) SFX.ui('tick');
}
// Where the mouse is over the sand, in the fight's own units, so that a man can be looked at.
document.addEventListener('mousemove', e => {
  if (!fight) return;
  const cv = $('#arenaCanvas'), r = cv.getBoundingClientRect();
  fight.mouse = e.target === cv ? { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height } : null;
  if (fight.drag && !fight.finished) { const D = fight.drag, P = D.pts, now = performance.now(); P.push({ x: e.clientX, y: e.clientY, t: now }); while (P.length > 2 && now - P[0].t > AIM_SPAN) P.shift(); if (!D.up && D.path.length < 60) D.path.push([(e.clientX - D.x) / D.w, (e.clientY - D.y) / D.w]); }      // (where it has been lately, and the whole line of it: dragAim)
  if (fight.ward) { fight.ward.mx = e.clientX; fight.ward.my = e.clientY; }
});
// The sliders for sound and music: heard as they are moved, and a note struck when one is let go, to judge it by.
document.addEventListener('input', e => { const el = e.target.closest && e.target.closest('input[data-vol]'); if (el) setVol(el.dataset.vol, +el.value, el); });
document.addEventListener('change', e => {
  const sl = e.target.closest('input[data-vol]');
  if (sl) { SFX.init(); if (!ui.musicBegun) { ui.musicBegun = true; if (!fight) SFX.music(G && G.field ? 'wild' : 'ludus'); } setVol(sl.dataset.vol, +sl.value, sl); if (sl.dataset.vol !== 'music') SFX.ui('tick'); return; }
  const el = e.target.closest('[data-chg]');
  if (el && CHANGES[el.dataset.chg]) { CHANGES[el.dataset.chg](el.dataset.v, el.value, el); renderTutor(); }
});

// A house newly founded is shown how it came to you (the opening: intro.js), and then told the trade.
function intro() { if (typeof cinePlay === 'function' && G.dynasty.gen === 1) cinePlay('opening', introNotice); else introNotice(); }
function introNotice() {
  showModal(`<h2>Ludus Magnus</h2>
    <p>Your uncle is dead and his gladiator school is yours: two fighters, a leaking roof, and ${G.denarii} denarii.</p>
    <ul>
      <li>Set each fighter to <b>train</b> or <b>rest</b>, then end the week.</li>
      <li>Every thirteenth week, once a season, there are <b>games</b>: win bouts for purses and fame. On the sand you fight as one of your men, with your own hands, or stand back and watch.</li>
      <li>Fame opens bigger arenas. Each time it earns a greater one, the arena shuts for thirty weeks while that one is built. At ${FINAL_FAME} fame, the Emperor sends for you.</li>
      <li>Between games, walk the town: hire men out on <b>contracts</b>, buy more at the <b>Market</b>, arm them at the <b>Blacksmith</b> and hire staff under <b>Household</b>. Every fifth week is market week, and all of them have new stock.</li>
      <li>The arena stands outside the east gate, with the temple where you court your <b>Patrons</b>. Once you have fought your first games, the province beyond them is open to you.</li>
      <li>Tired or wounded men lose. Dead men stay dead.</li>
      <li>Stay in debt for ${graceDays()} weeks and the creditors take the ludus. That is not the end: your heir starts again, with whatever the family managed to keep. The same happens if you lose every man and cannot afford another.</li>
    </ul>
    <p class="dim" style="font-size:13px">Your steward can walk you through the first week (about five minutes), and afterwards speak up only when something new happens. You can dismiss him at any time, and call him back from Help or the Chronicle.</p>
    <div class="row"><button class="primary" data-act="tutstart">Show me the ropes</button><button data-act="close">I know the trade</button></div>`);
}

// ---------- dev tools (Shift+Y) ----------
// A drawer of shortcuts for testing: jump to any state of the game without playing to it.

function devEl() {
  let el = document.getElementById('dev');
  if (!el) { el = document.createElement('div'); el.id = 'dev'; el.hidden = true; document.body.appendChild(el); }
  return el;
}
const devSel = () => byId(ui.sel) || G.roster[0] || null;

const DEV = {
  money: v => { G.denarii += +v; return `Denarii ${+v >= 0 ? '+' : ''}${v}.`; },
  fame: v => {
    if (v === 'tier') { const n = TIERS[tier() + 1]; G.fame = n ? n.fame : FINAL_FAME; }
    else if (v === 'final') G.fame = FINAL_FAME;
    else G.fame = Math.max(0, G.fame + +v);
    return `Fame is now ${G.fame} (${TIERS[tier()].name}).`;
  },
  days: v => {
    let n = 0;
    const stop = () => v === 'games' ? isGamesDay() : v === 'festival' ? G.festival.day === G.day : n >= +v;
    do { if (G.denarii < 0) G.denarii = 0; endDay(); G.pendingEvent = null; n++; } while (!stop() && !G.over && !G.ruin && n < 40);
    return `Advanced ${n} week${n === 1 ? '' : 's'} to week ${G.day}. Events on the way were skipped.`;
  },
  heal: () => { G.roster.forEach(g => { g.hp = maxHp(g); g.fatigue = 0; g.injury = 0; g.morale = 85; g.foughtDay = -1; }); return 'Everyone is healed, rested, cheerful and free to fight this week.'; },
  stats: v => { const g = devSel(); if (!g) return 'No fighter.'; STATS.forEach(k => { g.stats[k] = clamp(g.stats[k] + +v, 2, STAT_CAP); }); g.hp = maxHp(g); return `${g.name}: every stat ${+v >= 0 ? '+' : ''}${v}.`; },
  rank: () => { const g = devSel(); if (!g) return 'No fighter.'; if (g.rank >= RANKS.length - 1) return `${g.name} is already a ${RANKS[RANKS.length - 1].name}.`; g.xp = RANKS[g.rank + 1].xp; checkRank(g); return `${g.name} is now a ${RANKS[g.rank].name} with a perk to choose.`; },
  wins: () => { const g = devSel(); if (!g) return 'No fighter.'; g.wins += 3; G.tally.wins += 3; return `${g.name} has ${g.wins} victories.`; },
  recruit: v => {
    const g = welcome(makeGladiator(v === 'champion' ? FINAL_BUDGET : ENEMY_BUDGET[tier()] + 2));
    if (v === 'champion') { g.rank = 3; g.xp = RANKS[3].xp; g.wins = 12; SLOTS.forEach(sl => { g.gear[sl] = makeItem(sl, 5, g.cls); }); g.hp = maxHp(g); }
    addStory(g, 'Appeared out of nowhere.'); G.roster.push(g); ui.sel = g.id;
    return `${g.name} the ${CLASSES[g.cls].name} joins${G.roster.length > capacity() ? ' (over the barracks limit)' : ''}.`;
  },
  remove: () => { const g = devSel(); if (!g) return 'No fighter.'; G.roster = G.roster.filter(x => x !== g); departed(g, 'sold'); return `${g.name} is gone; his gear is in the armoury.`; },
  hurt: () => { const g = devSel(); if (!g) return 'No fighter.'; g.injury = 4; g.hp = Math.round(maxHp(g) * 0.2); g.fatigue = 90; return `${g.name} is injured for 4 weeks and exhausted.`; },
  bond: v => { const a = G.roster[0], b = G.roster[1]; if (!a || !b) return 'Needs two fighters.'; return makeBond(a, b, v) ? `${a.name} and ${b.name}: ${v === 'friend' ? 'sworn friends' : 'bitter rivals'}.` : 'Those two cannot bond (already bonded, or too many bonds).'; },
  kit: v => { const g = devSel(); if (!g) return 'No fighter.'; stripGear(g); SLOTS.forEach(sl => { g.gear[sl] = makeItem(sl, +v, g.cls); }); return `${g.name} wears a full ${RARITY[+v]} set; what he had is in the armoury.`; },
  loot: () => { for (let i = 0; i < 6; i++) { const sl = pick(SLOTS); G.armoury.push(makeItem(sl, rint(0, 6), pick(G.roster.length ? G.roster.map(g => g.cls) : Object.keys(CLASSES)))); } return 'Six random pieces added to the armoury.'; },
  smith: v => { if (v === 'restock') { genSmith(); return 'The blacksmith has new stock.'; } G.smith.level = clamp(G.smith.level + 1, 0, 4); genSmith(); return `Blacksmith is now a ${SMITH_NAMES[G.smith.level].toLowerCase()}, with new stock.`; },
  fac: v => { Object.keys(G.fac).forEach(k => { G.fac[k] = v === 'max' ? facMax(k) : v === 'zero' ? 0 : clamp(G.fac[k] + 1, 0, facMax(k)); }); return 'Facilities: ' + Object.entries(G.fac).map(([k, l]) => k + ' ' + l).join(', ') + '.'; },
  staff: v => { if (v === 'none') { G.staff = {}; return 'All staff dismissed.'; } Object.keys(STAFF_ROLES).forEach(r => { G.staff[r] = { name: pick(STAFF_NAMES), skill: 3, wage: 0 }; }); return 'A master of every trade is hired, unpaid.'; },
  ration: v => { G.ration = +v; return `Rations: ${RATIONS[G.ration].name}.`; },
  favour: v => { Object.keys(G.patrons).forEach(k => favor(k, +v)); return 'Patron favour: ' + Object.entries(G.patrons).map(([k, f]) => k + ' ' + f).join(', ') + '.'; },
  feud: () => { const H = pick(G.houses); feud(H, 50); return `Feud with ${houseDef(H.id).name} is now ${H.grudge}. Their champion calls you out at the next games.`; },
  games: v => {
    if (v) G.festival = { day: G.day, type: v };
    genBouts(); ui.tab = 'arena'; villagePlace('arena');
    return v ? `Held this week: ${FESTIVALS[G.festival.shown || v].name}.` : 'Ordinary games are held this week.';
  },
  event: v => {
    const E = EVENTS[v];
    if (!E.can()) return `"${E.title}" is not possible right now (its conditions are not met).`;
    if (modalQueue.length) return 'Close the open dialog first.';
    G.pendingEvent = { id: v, c: E.make() };
    return `Event: ${E.title}.`;
  },
  legacy: v => { G.dynasty.points += +v; return `The house holds ${G.dynasty.points} legacy.`; },
  boon: () => { const left = Object.keys(BOONS).filter(b => !G.dynasty.boons.includes(b)); if (!left.length) return 'The house already holds every boon.'; const b = pick(left); G.dynasty.boons.push(b); return `Boon gained: ${BOONS[b].name}. It applies from the next heir's ludus.`; },
  ruin: () => { if (G.ruin) return 'The succession is already under way.'; if (modalQueue.length) return 'Close the open dialog first.'; G.denarii = Math.min(G.denarii, -1); beginRuin(); return 'The creditors come.'; },
  fight: v => {
    if (!fight || fight.finished) return 'No fight is in progress.';
    fight.B.fighters.filter(f => f.team === (v === 'win' ? 1 : 0) && !f.down && !f.yielded).forEach(f => { f.hp = 1; });
    return v === 'win' ? 'The opposition is on its last legs.' : 'Your side is on its last legs.';
  },
  tutorial: () => { tourBegin(); return 'The steward is back at step one.'; },
};

function devPanel() {
  const b = (label, cmd, arg, title) => `<button data-act="dev" data-v="${cmd}" data-w="${arg === undefined ? '' : arg}"${title ? ` title="${title}"` : ''}>${label}</button>`;
  const g = devSel();
  const sec = (name, html) => `<h4>${name}</h4><div>${html}</div>`;
  return `<div class="row" style="margin-bottom:4px"><b class="gold" style="flex:1;letter-spacing:.1em">DEV TOOLS</b><button data-act="devclose">Close (Shift+Y)</button></div>
    <div class="dim">Week ${G.day} &middot; ${G.denarii} den &middot; ${G.fame} fame &middot; ${TIERS[tier()].name}<br>
      debt week ${G.debtDays} of ${graceDays()} &middot; ${ordinal(G.dynasty.gen)} generation &middot; games ${isGamesDay() ? 'this week' : 'in ' + daysToGames()} &middot; ${FESTIVALS[G.festival.type].name.replace('The ', '')} week ${G.festival.day}</div>
    ${ui.devMsg ? `<div class="devmsg">${ui.devMsg}</div>` : ''}
    ${sec('Money', b('+100', 'money', 100) + b('+1,000', 'money', 1000) + b('+10,000', 'money', 10000) + b('-300', 'money', -300))}
    ${sec('Fame', b('+50', 'fame', 50) + b('+250', 'fame', 250) + b('Next arena', 'fame', 'tier') + b('Emperor\'s summons', 'fame', 'final'))}
    ${sec('Time', b('+1 week', 'days', 1) + b('+5 weeks', 'days', 5) + b('To games', 'days', 'games') + b('To festival', 'days', 'festival'))}
    ${sec('Selected fighter' + (g ? ': ' + g.name : ''), b('Stats +3', 'stats', 3) + b('Stats -3', 'stats', -3) + b('Rank up', 'rank') + b('+3 wins', 'wins') + b('Injure', 'hurt') + b('Remove', 'remove')
      + '<br>' + [0, 2, 4, 6].map(r => b(RARITY[r] + ' kit', 'kit', r)).join(''))}
    ${sec('Roster', b('Heal all', 'heal') + b('Add recruit', 'recruit') + b('Add champion', 'recruit', 'champion') + b('Befriend first two', 'bond', 'friend') + b('Rival first two', 'bond', 'rival'))}
    ${sec('Ludus', b('Facilities +1', 'fac', 'up') + b('Max', 'fac', 'max') + b('Reset', 'fac', 'zero') + b('Hire all staff', 'staff', 'all') + b('Dismiss staff', 'staff', 'none')
      + '<br>' + RATIONS.map((r, i) => b(r.name, 'ration', i)).join(''))}
    ${sec('Blacksmith', b('Level +1', 'smith', 'up') + b('Restock', 'smith', 'restock') + b('6 random pieces', 'loot'))}
    ${sec('Patrons and rivals', b('Favour +30', 'favour', 30) + b('Favour -30', 'favour', -30) + b('Start a feud', 'feud'))}
    ${sec('Games this week', b('Ordinary', 'games', '') + Object.keys(FESTIVALS).map(k => b(FESTIVALS[k].name.replace('The ', ''), 'games', k)).join(''))}
    ${sec('Fight in progress', b('Win it', 'fight', 'win') + b('Lose it', 'fight', 'lose'))}
    ${sec('Events', Object.keys(EVENTS).map(id => `<button class="${EVENTS[id].can() ? '' : 'off'}" data-act="dev" data-v="event" data-w="${id}" title="${esc(EVENTS[id].title)}">${id}</button>`).join(''))}
    ${sec('Dynasty', b('+50 legacy', 'legacy', 50) + b('Random boon', 'boon') + b('Send the creditors', 'ruin'))}
    ${sec('Other', b('Restart tutorial', 'tutorial'))}`;
}
function renderDev() {
  const el = devEl();
  if (!ui.dev) { el.hidden = true; return; }
  el.innerHTML = devPanel(); el.hidden = false;
}
// The book of the trade turns its pages with Left and Right.
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || $('#modal').hidden || !document.querySelector('#modalBox .help')) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const i = HELP_TABS.findIndex(t => t[0] === ui.helpTab), n = HELP_TABS.length;
  e.preventDefault(); e.stopPropagation(); ACTIONS.helptab(HELP_TABS[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n][0]);
}, true);
// The keys of a fight. While the player's hands are in it, the keys of the man he fights as come before every other
// (HAND_CODES: they are held, so they are heard going down here and coming up below). Then the keys that are his
// alone: 1 to 5 for his abilities, F to set the whole side on the man he faces. Then the fight's own: Enter and the
// numbers while plans are made or a man is chosen, C for the cloth, P to pause (and Space, for whoever is only
// watching), L for the log, the full stop to step it on, the square brackets for its speed.
const fightKeysOn = () => !!(fight && !fight.finished && $('#modal').hidden && !$('#arena').hidden);
// A button has the keyboard because he is going about the buttons with it (and not because he clicked one a while ago).
const onButton = () => !!(document.activeElement && document.activeElement.tagName === 'BUTTON' && document.documentElement.classList.contains('tabbing'));
// Tab is the next foe along (with Shift, the one before) while his hands are in a running fight and he is not going
// about the buttons with the keyboard. It is taken before anything else hears it, so that the page does not take it for
// the start of that (a11y.js); paused, or while the fight waits on him, Tab is the browser's again.
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || !fightKeysOn() || !(handsLive() || picking()) || onButton()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
  if (!e.repeat && faceNext(fight.B, e.shiftKey ? -1 : 1)) { SFX.ui('tick'); if (fight.B.pick) paintOrders(); }
}, true);
document.addEventListener('keydown', e => {
  if (!fight || fight.finished || e.ctrlKey || e.altKey || e.metaKey || $('#arena').hidden) return;
  if (!$('#modal').hidden) {                  // the book is open over the fight: Esc or Enter shuts it, and nothing else reaches the sand
    if (!e.repeat && (e.key === 'Escape' || e.key === 'Enter') && $('#modalBox [data-act=close]')) { e.preventDefault(); $('#modalBox [data-act=close]').click(); }
    return;
  }
  if (fight.tipHold) {                        // the steward is saying a thing the fight waits for: Enter is his "Understood", and the man's keys wait with it
    if (e.key === 'Enter' && !e.repeat && !onButton()) { e.preventDefault(); const b = $('#arenaTip button.primary'); if (b) b.click(); return; }
    if (HAND_CODES[e.code]) { e.preventDefault(); return; }
  }
  const B = fight.B, hand = HAND_CODES[e.code], mine = !!(B.hands && B.me && !B.over && B.intro <= 0 && !B.planning && !B.take && !B.pick && !fight.tipHold);
  if (hand && mine && !(hand === 'step' && onButton())) {      // his own man's keys (Space is still the press of a button he has gone to with the keyboard)
    e.preventDefault();
    if (e.repeat || fight.paused) return;
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();      // (a button clicked a while ago does not keep the keyboard)
    if (hand === 'strike' || hand === 'guard' || hand === 'step' || hand === 'shove') handDown(B, hand); else fight.keys[hand] = true;
    return;
  }
  if (e.repeat && e.key !== '.') return;      // a key held down repeats itself: that steps the fight on, and does nothing else (held, C would throw in the cloth and answer its own "sure?")
  if (e.key === 'F1' || e.key === 'h' || e.key === 'H') { e.preventDefault(); ACTIONS.help(); return; }      // (H lies beside the strike key: while he is striking, the book is F1)
  if (B.planning && B.intro <= 0 && e.key === 'Enter' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); ACTIONS.fplango(); }
  else if (B.planning && B.intro <= 0 && /^[1-9]$/.test(e.key)) { const m = planners(B)[+e.key - 1]; if (m) { e.preventDefault(); SFX.ui('tick'); ACTIONS.fplansel(B.fighters.indexOf(m)); } }
  else if (B.take && /^[1-9]$/.test(e.key)) { const m = myMen(B)[+e.key - 1]; if (m) { e.preventDefault(); ACTIONS.fme(B.fighters.indexOf(m)); } }
  else if (B.pick && /^[1-5]$/.test(e.key)) { e.preventDefault(); ACTIONS.abpick(+e.key - 1); }
  else if (B.pick && (e.key === 'q' || e.key === 'Q')) { e.preventDefault(); ACTIONS.abhold(); }
  else if (B.pick && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); ACTIONS.abmark(); }
  else if (mine && /^[1-5]$/.test(e.key)) { e.preventDefault(); if (!fight.paused && B.me.abl[+e.key - 1]) handDown(B, 'cast', +e.key - 1); }
  else if (mine && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); ACTIONS.fmark(); }
  else if (e.key === 'p' || e.key === 'P') { e.preventDefault(); ACTIONS.pause(); }
  else if (e.key === 'l' || e.key === 'L') { e.preventDefault(); ACTIONS.flog(); }
  else if (e.key === '.') { e.preventDefault(); ACTIONS.fstep(); }
  else if (e.key === '[' || e.key === ']') { e.preventDefault(); const sp = [0.5, 1, 2, 4], i = clamp(sp.indexOf(fight.speed) + (e.key === ']' ? 1 : -1), 0, 3); ACTIONS.speed(sp[i]); }
  else if (e.key === 'c' || e.key === 'C') { e.preventDefault(); ACTIONS.order('yield'); }
  else if (e.key === ' ' && !B.hands && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); ACTIONS.pause(); }
});
// A key of his let go. (Whatever the fight is doing: a key that went down while it ran may come up while it waits.)
document.addEventListener('keyup', e => {
  if (!fight || fight.finished) return;
  const hand = HAND_CODES[e.code]; if (!hand) return;
  if (hand === 'strike' || hand === 'guard') handUp(fight.B, hand); else if (hand !== 'step' && hand !== 'shove') fight.keys[hand] = false;
});
// The window has lost the keyboard: he lets go of everything, and a fight he has his hands in waits for him.
addEventListener('blur', () => {
  if (!fight || fight.finished) return;
  const live = handsLive();
  handsOff();
  if (live) { fight.paused = true; paintSpeed(); }
});
// Keys for everything done often, so the hand can stay off the mouse:
//   W A S D walk the lanista about the village, E end the week, G to the games, up and down through the list on screen,
//   left and right through a fighter's dossier pages, 1-5 to set the chosen fighter's work, H for the page of help, B to buy the man chosen at market, Enter to dismiss a notice, 1-4 to answer an event.
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !G) return;
  if (!$('#arena').hidden && ($('#modal').hidden || (fight && !fight.finished))) return;       // a fight has its own keys; its result, once it is over, is a notice like any other
  const at = document.activeElement || document.body;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) && at.type !== 'checkbox') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const press = el => { if (el && !el.disabled) { e.preventDefault(); el.click(); } };
  // A key held down repeats itself. That walks the lanista and runs down a list, and nothing else: a day is not ended
  // twice, nor a second man bought, nor a notice sent away unread, because a finger rested on the key.
  const held = e.repeat && !/^Arrow/.test(k);
  if (!$('#modal').hidden) {
    if (held) return;
    const btns = [...document.querySelectorAll('#modalBox button:not(:disabled)')], opts = [...document.querySelectorAll('#modalBox [data-act=evopt]')];
    if (k === 'q' && modalQueue[0] && modalQueue[0].startsWith('<div class="quests">')) { e.preventDefault(); closeModal(); }
    else if ((k === 'Enter' || k === ' ' || k === 'Escape') && btns.length === 1 && at.tagName !== 'BUTTON' && at.tagName !== 'SUMMARY') press(btns[0]);
    else if (k === 'Escape' && $('#modalBox [data-act=close]')) press($('#modalBox [data-act=close]'));
    else if (/^[1-9]$/.test(k) && opts[+k - 1]) press(opts[+k - 1]);
    else if (/^[1-3]$/.test(k) && document.querySelectorAll('#modalBox .perkcard')[+k - 1]) press(document.querySelectorAll('#modalBox .perkcard')[+k - 1]);
    return;
  }
  if (manOpen()) {                            // a man's page is up: Esc shuts it, left and right turn to the men beside him, H is still the book, and nothing walks behind it
    if (e.repeat) return;
    if (k === 'Escape') press($('#man [data-act=manback]'));
    else if (k === 'ArrowLeft' || k === 'ArrowRight') press($(`#man [data-act=manturn][data-v="${k === 'ArrowRight' ? 1 : -1}"]`));
    else if (k === 'h' || k === 'F1') { e.preventDefault(); SFX.ui('scroll'); ACTIONS.help(); }
    return;
  }
  if (villageKey(e, true)) { e.preventDefault(); return; }
  if (held) return;
  if (k === 'h' || k === 'F1') { e.preventDefault(); SFX.ui('scroll'); ACTIONS.help(); return; }
  if (G.field) { if (k === 'q') { e.preventDefault(); ACTIONS.quests(); } else if (k === 'e') press($('#camp [data-act=makecamp]')); else if (k === 'f') press($('#wilds [data-act=landuse]')); else if (k === 'v') press($('#camp [data-act=landenter]')); else if (prov.scene && /^[1-9]$/.test(k)) press(document.querySelectorAll('#landPanel [data-act=evopt]')[+k - 1]); else if (prov.scene && (k === 'Enter' || k === ' ') && at.tagName !== 'BUTTON') press($('#landPanel [data-act=landcont]')); else if (prov.scene && k === 'Escape') press($('#landOut [data-act=landleave]')); else if (k === 'm') { e.preventDefault(); SFX.ui('scroll'); ACTIONS.bigmap(); } else if (k === 'r') { e.preventDefault(); SFX.ui('tick'); ACTIONS.wildgo('home'); } else if (k === 'Escape' && prov.big) ACTIONS.bigmap(); return; }           // out in the country, E makes camp
  if (k === 'e') return press($('[data-act=endday]'));
  if (k === 'g') return press($('[data-act=skipdays]'));
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    const cur = $('#view .lrow.sel[data-act]');
    if (!cur) return;
    const rows = [...cur.parentElement.querySelectorAll('.lrow[data-act=sel], .lrow[data-act=rowsel]')];
    const to = rows[rows.indexOf(cur) + (k === 'ArrowDown' ? 1 : -1)];
    if (to) { press(to); const now = $('#view .lrow.sel[data-act]'); if (now) now.scrollIntoView({ block: 'nearest' }); } else e.preventDefault();
    return;
  }
  if (ui.tab === 'arena' && k === 'b') return press($('#view [data-act=bbest]'));
  if (ui.tab === 'arena' && k === 'f') return press($('#view [data-act=bfill]'));
  if (ui.tab === 'arena' && k === 'Enter' && at.tagName !== 'BUTTON') return press($('#view [data-act=fight]'));
  if (k === 'b' && ui.tab === 'market') return press($('#view [data-act=buy]'));
  if (k === 'b' && ui.tab === 'smith') return press($('#view [data-act=smithbuy]'));
  if (k === 'b' && ui.tab === 'contracts') return press($('#view [data-act=cbest]'));
  if (/^[1-5]$/.test(k) && ui.tab === 'ludus') return press($(`#view .lrow.sel .acts button:nth-child(${k})`));
  if (k === 'f' && ui.tab === 'ludus') return press($('#view .dossier [data-act=manopen]'));
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && ui.tab === 'ludus') {
    const i = DTABS.findIndex(t => t[0] === ui.dtab) + (k === 'ArrowRight' ? 1 : -1);
    if (DTABS[i]) { e.preventDefault(); SFX.ui('tick'); ACTIONS.dtab(DTABS[i][0]); }
  }
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && ui.tab === 'market' && $('#view [data-act=rtab]')) {
    const i = Math.max(0, RTABS.findIndex(t => t[0] === ui.rtab)) + (k === 'ArrowRight' ? 1 : -1);
    if (RTABS[i]) { e.preventDefault(); SFX.ui('tick'); ACTIONS.rtab(RTABS[i][0]); }
  }
});
// PageUp and PageDown turn the pages of a list, wherever one is up (pgTurn says which).
document.addEventListener('keydown', e => {
  if ((e.key !== 'PageUp' && e.key !== 'PageDown') || e.ctrlKey || e.altKey || e.metaKey || !G) return;
  if (/^(TEXTAREA|SELECT)$/.test((document.activeElement || document.body).tagName)) return;
  if (pgTurn(e.key === 'PageDown' ? 1 : -1)) { e.preventDefault(); SFX.ui('scroll'); }
});
document.addEventListener('keyup', e => { villageKey(e, false); });
addEventListener('blur', () => villageStill());             // a key let go while the window was elsewhere would leave him walking
document.addEventListener('keydown', e => {
  if (!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || (e.key !== 'Y' && e.key !== 'y')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || document.body).tagName) && document.activeElement.type !== 'checkbox') return;
  e.preventDefault();
  ui.dev = !ui.dev; ui.devMsg = '';
  renderDev();
});

// ---------- the menu: Esc, from anywhere ----------
// Settings, saving, the figures of the house, help, the encyclopedia, the whole screen (in a browser), the way to the main menu, and in the exe the way out.

const DESKTOP = location.hostname === 'ludus.game';          // inside the exe, which answers for that name
const REPORT_URL = 'https://github.com/CheesusCrustBoyMillionare/ludus-magnus/issues/new/choose';      // where a player reports a bug or offers an idea
const canFull = () => !DESKTOP && !!(document.documentElement.requestFullscreen && document.fullscreenEnabled);
const isFull = () => !!document.fullscreenElement;
// In a browser's full screen Escape belongs to the browser: it leaves full screen, and never reaches the game.
const escFree = () => DESKTOP || !isFull();
function escHints() { document.querySelectorAll('[data-key="Esc"], [data-nokey="Esc"]').forEach(b => { if (escFree()) { b.dataset.key = 'Esc'; delete b.dataset.nokey; } else { b.dataset.nokey = 'Esc'; delete b.dataset.key; } }); }
const menuOpen = () => modalQueue.length > 0 && modalQueue[0].startsWith('<div class="menu">');
function menuStats() {
  const rows = [], add = (a, b) => rows.push([a, b]), num = n => (+n || 0).toLocaleString('en');
  const w = G.tally.wins, l = G.tally.losses, men = G.roster, best = men.slice().sort((a, b) => b.wins - a.wins)[0];
  add('Week', num(G.day) + (G.dynasty.gen > 1 ? `, ${ordinal(G.dynasty.gen)} generation` : ''));
  add('Standing', `${TIERS[tier()].name}, ${num(G.fame)} fame`);
  add('Purse', `${num(G.denarii)} denarii`);
  add('Bouts won and lost', `${num(w)} and ${num(l)}${w + l ? ` (${Math.round(100 * w / (w + l))}% won)` : ''}`);
  add('Fighters in the school', `${men.length} of ${capacity()}`);
  add('Kills by the men you have now', num(men.reduce((n, g) => n + (g.kills || 0), 0)));
  if (best && best.wins) add('Most victories', `${best.name}, ${best.wins}`);
  add('Men lost on the sand', num((G.fallen || []).length));
  add('Quests done for the town', num(G.questsDone || 0));
  add('Journeys seen through', num(men.filter(g => QUESTS[g.questDone]).length));
  try { const M = wildMap(); add('Places dealt with in the province', num(M.cleared || 0)); add('Regions made safe', num(Object.keys(M.safe || {}).length)); add('Unique pieces found', num((M.relics || []).length)); } catch (e) { /* no map yet */ }
  try { add('Legacy', num(legacyScore())); } catch (e) { /* not reckoned yet */ }
  return `<table class="mstats">${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
}
function menuModal() {
  const page = ui.menuPage || 'main', inFight = !!(fight && !fight.finished);
  const item = (act, label, note, o) => `<button class="mitem${o && o.cls ? ' ' + o.cls : ''}" data-act="${act}"${o && o.v ? ` data-v="${o.v}"` : ''}${o && o.off ? ' disabled' : ''}${o && o.pressed !== undefined ? ` data-toggle aria-pressed="${!!o.pressed}"` : ''}><b>${label}</b>${note ? `<small>${note}</small>` : ''}</button>`;
  const back = item('menupage', 'Back', '', { v: 'main' });
  if (page === 'settings') {
    const sw = (act, label, on, yes, no) => item('menuset', label, on ? yes || 'on' : no || 'off', { v: act, cls: on ? 'on' : 'off', pressed: !!on });
    // the sliders and the switches stand two abreast
    return `<div class="menu"><h2>Settings</h2><div class="mlist two">
      <div class="mitem mvol">${volSlider('sound')}</div>
      <div class="mitem mvol">${volSlider('music')}</div>
      ${canFull() ? sw('fullscreen', 'Full screen', isFull()) : ''}
      ${sw('fhands', 'In a fight', !(fight && !fight.finished ? !fight.B.hands : ui.watch), 'you fight as one of your men', 'you watch, and they fight for themselves')}
      ${sw('cutins', 'Cut-ins when an ability is used', !ui.noCut)}
      ${sw('glow', 'Light that glows in the pictures', shadeOn.glow, 'on: a flame lights the air round it', 'off: light stays where it is painted')}
      ${sw('bend', 'Heat and water that move', shadeOn.bend, 'on: the air swims over a fire, water slides', 'off: the picture holds still')}
      ${sw('mirror', 'Water that mirrors', shadeOn.mirror, 'on: what stands in water or by it is seen in it', 'off: water as it is painted')}
      ${sw('mood', 'The colour of the hour', shadeOn.mood, 'on: colours turn with the hour and the weather', 'off: colours as they are painted')}
      ${sw('smooth', 'Smoothed edges in the pictures', shadeOn.smooth, 'on: slopes are drawn as lines', 'off: every dot is square')}
      ${PLAYTEST.key ? sw('playtest', 'Playtest counts', !playtest.off, 'on: what is done in the game is counted, with no name to it', 'off: nothing is sent') : ''}
      ${back}</div><p class="dim mnote">These are kept on this ${DESKTOP ? 'computer' : 'browser'}, for every campaign.</p></div>`;
  }
  if (page === 'shown') {      // the runs of pictures (intro.js): the opening always, the others once they have been shown
    const seen = (G.dynasty && G.dynasty.cines) || {};
    return `<div class="menu"><h2>What you were shown</h2><div class="mlist">
      ${item('cinereplay', 'The opening', 'how the school came to you', { v: 'opening' })}
      ${seen.arena ? item('cinereplay', 'The arena', 'the first sight of it', { v: 'arena' }) : ''}
      ${seen.summons ? item('cinereplay', 'The summons', 'the Emperor sends for the school', { v: 'summons' }) : ''}
      ${seen.loss ? item('cinereplay', 'The first man you lost', G.dynasty.lost ? esc(G.dynasty.lost.name) : '', { v: 'loss' }) : ''}
      ${seen.fall ? item('cinereplay', 'The fall of the house', 'and the heir who began again', { v: 'fall' }) : ''}
      ${back}</div></div>`;
  }
  if (page === 'stats') return `<div class="menu"><h2>The house in figures</h2>${menuStats()}<div class="mlist">${back}</div></div>`;
  const info = slotInfo(slot);
  return `<div class="menu"><h2>Ludus Magnus</h2><div class="mlist">
    ${item('close', 'Back to the game', escFree() ? 'Esc' : '')}
    ${item('menusave', 'Save now', inFight ? 'not while a fight is on' : ui.menuMsg || `slot ${slot}${info && info.label ? ', ' + esc(info.label) : ''}: kept at every step`, { off: inFight })}
    ${item('menusaves', 'Saves', inFight ? 'not while a fight is on' : 'load, copy, or begin another campaign', { off: inFight })}
    ${item('menupage', 'Settings', 'sound, music, how fights are shown', { v: 'settings' })}
    ${item('menupage', 'The house in figures', `week ${G.day}, ${G.tally.wins} won`, { v: 'stats' })}
    ${item('menuhelp', 'Help and keys', 'H')}
    ${item('menucodex', 'Encyclopedia', 'styles, abilities, traits and gear')}
    ${typeof cinePlay === 'function' ? item('menupage', 'What you were shown', inFight ? 'not while a fight is on' : 'the opening, and the rest, again', { v: 'shown', off: inFight }) : ''}
    ${canFull() ? item('fullscreen', isFull() ? 'Leave full screen' : 'Full screen', '') : ''}
    ${item('menutitle', 'Main menu', inFight ? 'not while a fight is on' : 'your campaign is saved first', { off: inFight })}
    ${DESKTOP ? item('menuexit', ui.exitArm ? 'Press again to leave' : 'Exit the game', ui.exitArm ? (inFight ? 'this fight will be lost as it stands' : 'your campaign is saved first') : '', { cls: ui.exitArm ? 'warn' : '' }) : ''}
    </div></div>`;
}
function repaintMenu() { if (menuOpen()) { modalQueue[0] = menuModal(); paintModal(); } }
Object.assign(ACTIONS, {
  menu() {
    if (modalQueue.length) return;
    ui.menuPage = 'main'; ui.menuMsg = ''; ui.exitArm = false;
    if (fight && !fight.finished && !fight.B.over && !fight.paused) { fight.paused = true; paintSpeed(); }      // the sand waits
    SFX.ui('scroll'); showModal(menuModal());
  },
  menupage(v) { if (v === 'main' && titleOn()) { closeModal(); return; } ui.menuPage = v; ui.exitArm = false; repaintMenu(); },      // (Settings opened from the main menu has only that to go back to)
  menuset(v) { if (ACTIONS[v]) ACTIONS[v](); repaintMenu(); },
  // out in the province: the surroundings, in words (a11y.js listens for this and says them)
  lookabout() { document.dispatchEvent(new CustomEvent('lookabout')); },
  // the list of places, for a keyboard: he walks there as he would for a click on the building
  goto(v) { villageWalkTo(v); },
  menusave() { if (fight && !fight.finished) return; save(); ui.menuMsg = `saved to slot ${slot}, just now`; ui.exitArm = false; SFX.ui('coin'); repaintMenu(); },
  menusaves() { closeModal(); ACTIONS.saves(); },
  menuhelp() { closeModal(); ACTIONS.help(); },
  menuexit() {            // (the exe only: a tab in a browser is the player's own to close, and the main menu is where he leaves from)
    if (!ui.exitArm) { ui.exitArm = true; repaintMenu(); return; }
    ui.exitArm = false;
    if (!(fight && !fight.finished)) save();
    window.close();
  },
  fullscreen() {
    if (!canFull()) return;
    const p = isFull() ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    if (p && p.catch) p.catch(() => { /* refused by the browser: nothing to do */ });
  },
});
document.addEventListener('fullscreenchange', () => { if (G) { renderTop(); if (G.field && typeof renderWilds === 'function') renderWilds(); } repaintMenu(); titleWrite(); escHints(); });
// Esc opens it when nothing else is open. (When something is, Esc shuts that: see the keys below.)
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !G) return;
  if (e.repeat) { e.preventDefault(); e.stopPropagation(); return; }      // held down, it would open the menu and shut it again for as long as it was held
  { const tb = $('#tip'); if (tb && !tb.hidden) { const byKey = tb.dataset.by === 'key'; hideTip(); if (byKey) { e.preventDefault(); e.stopPropagation(); return; } } }
  if (menuOpen()) {                           // in the menu, Esc goes back a page, and from the first page back to the game
    e.preventDefault(); e.stopPropagation();
    if (ui.menuPage && ui.menuPage !== 'main' && $('#modalBox .mlist')) ACTIONS.menupage('main'); else ACTIONS.close();
    return;
  }
  if (!$('#modal').hidden || modalQueue.length || titleOn()) return;      // (the main menu is not left by Esc, and has no menu over it)
  if (manOpen() && $('#arena').hidden) return;      // a man's page is up: Esc shuts it
  if (G.field && $('#arena').hidden && typeof prov !== 'undefined' && prov.big) return;      // the whole map is up: Esc folds it
  if (G.field && $('#arena').hidden && typeof landIdle === 'function' && landIdle()) return;      // a place is being looked at, and nothing there waits on an answer: Esc goes back to the road
  e.preventDefault(); e.stopPropagation();
  ACTIONS.menu();
}, true);

// ---------- the encyclopedia ----------
// A page for everything the game has a name for: codex.js writes the pages, and this is the window they are read in.
// The sections stand across the top; the pages of the one that is open are listed down the left, under their
// headings; the page chosen is on the right, with its picture. Words typed in the box are looked for in every page of
// every section, and the list is then of the pages that have them all, those named so first. A name in a page that is
// underlined is the way to that thing's own page, and Back returns from it. It is opened from the menu, and from the
// main menu; where it was last read is where it opens again.
const codexOpen = () => modalQueue.length > 0 && modalQueue[0].startsWith('<div class="codex">');
const codexAt = () => ui.codex || (ui.codex = { sec: CODEX_SECTIONS[0][0], id: '', find: '', back: [], all: [] });
const codexSec = k => (CODEX_SECTIONS.find(s => s[0] === k) || CODEX_SECTIONS[0])[1];
// The pages the list holds now: those found, when something is looked for, and otherwise those of the open section.
function codexShown() {
  const C = codexAt(), words = C.find.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return C.all.filter(e => e.sec === C.sec);
  const named = e => words.every(w => e.name.toLowerCase().includes(w)) ? 1 : 0;
  return C.all.filter(e => words.every(w => e.words.includes(w))).sort((a, b) => named(b) - named(a));
}
// The page that is open: the one chosen, if the list holds it, and otherwise the first of the list.
function codexNow() { const C = codexAt(), L = codexShown(); return L.find(e => e.id === C.id) || L[0] || null; }
// What is painted beside a page. A way of fighting, a beast and a rival house's man are shown as the arena draws them.
function codexPic(p) {
  if (!p) return '';
  if (p.ic) return `<span class="cpic cic" aria-hidden="true">${ic(p.ic)}</span>`;
  if (p.mark) return `<canvas class="cpic cmark" width="14" height="14" data-hmark="${p.mark}" aria-hidden="true"></canvas>`;
  if (p.item) return `<span class="cpic" aria-hidden="true">${itemArt(p.item, 108)}</span>`;
  if (p.fig || p.house) { const wide = !!BEASTS[p.fig]; return `<canvas class="cpic cfig${wide ? ' wide' : ''}" width="${wide ? 288 : 192}" height="224" data-codexfig="${p.fig || ''}" data-house="${p.house || ''}" aria-hidden="true"></canvas>`; }      // (a beast is longer than a man is wide)
  return '';
}
// A man of that way of fighting, or a beast of that kind, made only to be painted: he is nobody's, and is not kept.
function codexMan(k) {
  const i = Math.max(0, Object.keys(CLASSES).indexOf(k)), o = ORIGINS[(i * 3) % ORIGINS.length];
  const g = { id: 0, name: '', origin: o.name, cls: k, beast: !!BEASTS[k], stats: { str: 10, agi: 10, skl: 10 }, traits: [], hp: 0, fatigue: 0, morale: 60, injury: 0, tactic: 'balanced', weapon: 2, armor: 2, gear: null, scars: [], look: { skin: o.skin, hair: o.hair[0] } };
  g.hp = maxHp(g);
  return g;
}
// A page too long for its pane runs down two columns, so that it is read whole without scrolling.
function codexFit() {
  const page = $('#codexPage'); if (!page) return;
  page.classList.remove('two');
  if (page.scrollHeight > page.clientHeight + 1) page.classList.add('two');
}
function codexPics() {
  pageFit($('#codexList'));
  codexFit();
  document.querySelectorAll('#codexPage [data-item]').forEach(paintItem);
  paintHelpMarks();
  document.querySelectorAll('[data-codexfig]').forEach(cv => {      // (a rival house's man is one of each way of fighting in turn, in the colours of his house)
    const n = HOUSES.findIndex(h => h.id === cv.dataset.house), H = HOUSES[n];
    try { paintFigure(cv, codexMan(H ? Object.keys(CLASSES)[n % 5] : cv.dataset.codexfig), H); } catch (e) { /* the fight's code is not loaded */ }
  });
}
const codexTabs = () => { const C = codexAt(), finding = !!C.find.trim(); return CODEX_SECTIONS.map(([k, n]) => `<button class="${!finding && C.sec === k ? 'on' : ''}" data-act="codexsec" data-v="${k}">${n}</button>`).join(''); };
function codexList() {
  const C = codexAt(), L = codexShown(), now = codexNow(), finding = !!C.find.trim();
  if (!L.length) return '<p class="dim">No page of the encyclopedia says that.</p>';
  let last = null, html = finding ? `<h4>${L.length} page${L.length === 1 ? '' : 's'} found</h4>` : '';
  for (const e of L) {
    if (!finding && e.group !== last) { html += `<h4>${e.group}</h4>`; last = e.group; }
    html += `<button class="citem${e === now ? ' on' : ''}" data-act="codexpick" data-v="${e.id}"${e === now ? ' aria-current="true"' : ''}><b>${e.name}</b>${finding ? `<small>${codexSec(e.sec)}</small>` : ''}</button>`;
  }
  return html;
}
function codexPage() {
  const e = codexNow();
  if (!e) return '<p class="dim">Try another word, or choose a section above.</p>';
  return `<div class="chd">${codexPic(e.pic)}<div class="cwho"><small>${codexSec(e.sec)} &middot; ${e.tag}</small><h3>${e.name}</h3></div></div>${e.html}`;
}
function codexModal() {
  const C = codexAt();
  return `<div class="codex"><div class="ctop"><h2>Encyclopedia</h2><input type="search" id="codexFind" value="${esc(C.find)}" placeholder="Look for a word" aria-label="Look for a word in every page" autocomplete="off" spellcheck="false"></div>
    <div class="subtabs ctabs" id="codexTabs">${codexTabs()}</div>
    <div class="cbody"><div class="clist" id="codexList" role="group" aria-label="The pages" data-pg="codex" data-pg-items=".citem" data-pg-heads="h4" data-pg-name="the list of pages">${codexList()}</div><div class="cpage" id="codexPage" tabindex="0" role="group" aria-label="The page">${codexPage()}</div></div>
    <div class="row"><button class="primary" data-act="close">Close</button><button id="codexBack" data-act="codexback"${C.back.length ? '' : ' disabled'}${tip('Back to the page you came from by a name in it.')}>Back</button><span class="dim" style="font-size:12px;margin-left:auto">${C.all.length} pages &middot; Up and Down go through the list, Left and Right the sections</span></div></div>`;
}
// What has changed is written again part by part, so that the box being typed in is left alone, with the keyboard in it.
// keep: the list stays where it was scrolled to (a page of it was chosen, and nothing else about it changed).
function codexPaint(keep) {
  if (!codexOpen()) return;
  modalQueue[0] = codexModal();      // (the window as it would be painted whole, should anything ask for that: paintModal)
  const list = $('#codexList'), page = $('#codexPage');
  if (!list || !page) { paintModal(); codexPics(); return; }
  const top = list.scrollTop;
  $('#codexTabs').innerHTML = codexTabs(); list.innerHTML = codexList(); page.innerHTML = codexPage(); page.scrollTop = 0;
  $('#codexBack').disabled = !codexAt().back.length;
  const on = list.querySelector('.citem.on');
  list.scrollTop = keep ? top : on ? Math.max(0, on.offsetTop - list.offsetTop - (list.clientHeight - on.offsetHeight) / 2) : 0;      // (a page come to from elsewhere stands in the middle of the list)
  if (keep && on) on.scrollIntoView({ block: 'nearest' });
  codexPics();
}
// To a page, wherever it is filed: its section is opened, and nothing is looked for any longer.
function codexTo(e) {
  const C = codexAt(), box = $('#codexFind');
  C.sec = e.sec; C.id = e.id; C.find = ''; if (box) box.value = '';
  codexPaint();
}
// Typing in its box looks at once. When the box is emptied the page that was open stays open, in its own section.
addEventListener('input', e => {
  if (!e.target || e.target.id !== 'codexFind' || !codexOpen()) return;
  const C = codexAt(), was = codexNow();
  C.find = e.target.value;
  if (!C.find.trim() && was) { C.sec = was.sec; C.id = was.id; } else C.id = '';
  codexPaint();
});
// Its keys: Up and Down go through the list (from the box too, so that a word can be typed and its pages gone through),
// Left and Right through the sections, and Esc in the box empties it, or shuts the window if it is empty already.
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || !codexOpen() || $('#modal').hidden) return;
  const C = codexAt(), box = $('#codexFind'), at = document.activeElement, typing = at === box, took = () => { e.preventDefault(); e.stopPropagation(); };
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && at !== $('#codexPage')) {      // (on the page itself they scroll it)
    const L = codexShown(), to = L[L.indexOf(codexNow()) + (e.key === 'ArrowDown' ? 1 : -1)];
    took();
    if (to) { C.id = to.id; codexPaint(true); }
  } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !typing) {
    const i = CODEX_SECTIONS.findIndex(s => s[0] === C.sec), n = CODEX_SECTIONS.length;
    took(); SFX.ui('tick'); ACTIONS.codexsec(CODEX_SECTIONS[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n][0]);
  } else if (e.key === 'Escape' && typing) {      // (the keys of a window leave a box that is being typed in alone)
    took();
    if (e.repeat) return;
    if (C.find) { box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true })); } else ACTIONS.close();
  } else if (e.key === 'Enter' && typing) took();      // (and Enter in the box is not "close", as it is for a window over a fight)
}, true);

// ---------- the main menu ----------
// The first thing on the screen when the game is opened, and where "Main menu" in the menu leads. The campaign last
// played is already loaded under it: its picture is the yard of that school as it stands, at its own hour, with the name
// of the game over it, and under the picture are the ways on, the lines of one tablet. The dark round both is the same
// picture again, soft and dim. Saves and Settings are the game's own windows, opened over it. Nothing of the game is
// said or asked (a report, an event, a fight still to be fought) until the player goes on.

let titleScreen = null;      // the main menu, while it is up: its element, its canvas, whether the house behind it has yet been begun, and when it was last saved
const titleOn = () => !!titleScreen;
// With no campaign kept, the house behind it is one founded only so that there is something to show: it is not kept until it is begun.
const titleFresh = () => !!titleScreen && titleScreen.fresh;      // (unbegunHouse, in sim.js, founds it)
// What it offers. With every slot in use a new game has no room, and is sent to the saves to make some.
function titleMenu() {
  const fresh = titleScreen.fresh, item = (act, label, note, primary) => `<button class="titem${primary ? ' primary' : ''}" data-act="${act}"><b>${label}</b>${note ? `<small>${note}</small>` : ''}</button>`;
  let kept = 0, free = 0;
  for (let n = SLOT_COUNT; n >= 1; n--) { if (slotInfo(n)) kept++; else free = n; }
  // (a campaign that would not open is still kept: the menu says so, and what may be done about it)
  const shut = loadFailed && slotInfo(loadFailed) ? `<p class="tnote" role="status">The campaign in slot ${loadFailed} could not be opened. It has been left as it was, and nothing of it is lost. Loading the page again may be all it needs; <b>Saves</b> can write it to a file.</p>` : '';
  const low = (canFull() ? item('fullscreen', isFull() ? 'Leave full screen' : 'Full screen', '') : '') + (DESKTOP ? item('titleexit', 'Exit the game', '') : '');      // (what is of the window and not of the game stands small, in one line at the foot)
  return `${shut}${fresh ? '' : item('titlego', 'Continue', `${G.label ? esc(G.label) + ' &middot; ' : ''}week ${G.day} &middot; ${TIERS[tier()].name} &middot; saved ${ago(titleScreen.at || G.savedAt)}`, true)}
    ${item('titlenew', 'New game', fresh && slot ? 'a school, two men and a leaking roof' : free ? 'a new house, in slot ' + free : 'every slot is in use', fresh)}
    ${item('saves', 'Saves', fresh ? (kept ? 'load one, or bring one in from a file' : 'bring a campaign in from a file') : kept > 1 ? kept + ' campaigns kept' : 'copy, export, or bring one in from a file')}
    ${item('titleset', 'Settings', 'sound, music, how fights are shown')}
    ${item('codex', 'Encyclopedia', 'styles, abilities, traits and gear')}
    ${item('titlereport', 'Report a bug or idea', 'opens the list on GitHub')}
    ${low ? `<div class="tlow">${low}</div>` : ''}`;
}
// The buttons are written again when what they say has changed; the keyboard stays on the one it was on, and when the menu comes up it is on the first.
function titleWrite(first) {
  if (!titleScreen) return;
  const box = titleScreen.el.querySelector('.titlemenu'), at = document.activeElement, was = at && box.contains(at) ? at.dataset.act : '';
  box.innerHTML = titleMenu();
  const to = (was && box.querySelector(`[data-act="${was}"]`)) || (first || was ? box.querySelector('button') : null);
  if (to) to.focus({ preventScroll: true });
}
// The picture: the yard, on a canvas of its own with a whole number of its pixels to each of the yard's.
function titleFrame(ts) {
  const T = titleScreen;
  if (!T) return;
  T.raf = requestAnimationFrame(titleFrame);
  if (ts - T.last < 30 || typeof drawYard !== 'function') return;
  const cv = T.cv, w = cv.getBoundingClientRect().width * (window.devicePixelRatio || 1);
  if (w > 8) { const k = Math.max(2, Math.min(6, Math.ceil(w / 590 - 0.04))); if (cv.width !== 590 * k) { cv.width = 590 * k; cv.height = 190 * k; } }
  T.last = ts;
  try { drawYard(cv, ts / 1000); sceneShade(cv, cv.width / 590, true);      // (and the graphics card goes over it, as over the yard in the game: shade.js)
    if (T.air && ts - T.aired > 500) { T.aired = ts; const a = T.air.getContext('2d'); a.imageSmoothingQuality = 'high'; a.drawImage(cv, 0, 0, T.air.width, T.air.height); } }      // twice a second the same picture small, for the dark round it to have the colours of the hour (#titleAir, which the stylesheet blurs)
  catch (e) { console.error(e); cancelAnimationFrame(T.raf); }      // a picture that cannot be painted leaves the menu standing over the dark
}
// at: when the campaign behind it was last saved, where that is not what the campaign itself says (loading a campaign saves it again).
function titleShow(fresh, at) {
  if (titleScreen) return;
  const old = document.getElementById('title'); if (old) old.remove();      // (one still fading from a moment ago)
  const el = document.createElement('div');
  el.id = 'title'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Ludus Magnus: the main menu');
  el.className = 'dark';
  el.innerHTML = `<div class="titleair" aria-hidden="true"><canvas id="titleAir" width="118" height="38"></canvas></div>
    <div class="titlestage" data-act="titlewalk" role="img" aria-label="The yard of your school, as it stands. A click on it sends the lanista walking there.">
      <canvas id="titleCanvas" width="1180" height="380" aria-hidden="true"></canvas>
      <div class="titlename" aria-hidden="true"><i></i><b>Ludus Magnus</b></div>
      <div class="titleshade"></div>
    </div>
    <div class="titlemenu"></div>`;
  document.body.appendChild(el);
  hideTip();
  titleScreen = { el, cv: el.querySelector('#titleCanvas'), air: el.querySelector('#titleAir'), aired: 0, fresh: !!fresh, at: at || 0, last: 0, raf: 0 };
  titleWrite(true);
  titleScreen.raf = requestAnimationFrame(titleFrame);
  requestAnimationFrame(() => requestAnimationFrame(() => { if (titleScreen) titleScreen.el.classList.remove('dark'); }));      // it comes up out of the dark
}
// The player has gone on: it fades from over the game, and the yard under it is painted again.
function titleEnd() {
  const T = titleScreen;
  if (!T) return;
  cancelAnimationFrame(T.raf); titleScreen = null;
  T.el.classList.add('gone'); T.el.inert = true;
  setTimeout(() => T.el.remove(), 500);
  if (typeof startYard === 'function') startYard();
}
// The game goes on from where it was left: what was waiting to be shown, told or asked is brought out now.
function resume() {
  if (typeof cineFirst === 'function') cineFirst();
  showReports();
  if (G.pendingEvent) showEvent();
  else if (G.field && G.field.fight && !fight) startWildFight();      // the game was closed with a fight out in the province still to be fought: fight it
  checkEnd();
}
// While it is up and nothing is open over it, the keys are its own: Tab and the arrows go round what it offers, Enter and
// Space take the one the keyboard is on, and nothing reaches the game under it.
document.addEventListener('keydown', e => {
  if (!titleScreen || modalQueue.length) return;
  if (e.key === 'Tab') e.stopPropagation(); else e.stopImmediatePropagation();      // (Tab is still heard by a11y.js, which notes that the keyboard is in use)
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const btns = [...titleScreen.el.querySelectorAll('button:not(:disabled)')], i = btns.indexOf(document.activeElement);
  const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey) ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'Tab' ? -1 : 0;
  if (step) { e.preventDefault(); if (btns.length) btns[i < 0 ? 0 : (i + step + btns.length) % btns.length].focus(); }
  else if (e.key === 'Escape') e.preventDefault();
  else if ((e.key === 'Enter' || e.key === ' ') && i < 0) { e.preventDefault(); if (btns.length) btns[0].focus(); }      // the keyboard was nowhere: it is put on the first, and the next press takes it
}, true);

// ---------- noticing a newer published version ----------
// The page carries a build mark (see tools/stamp.js). Every so often the game fetches the page
// afresh and, if the published mark differs from its own, offers a reload.

const buildOf = html => { const m = /<meta name="build" content="([0-9a-f]+)"/.exec(html); return m ? m[1] : ''; };
let updateChecked = 0;
function checkForUpdate() {
  const mine = (document.querySelector('meta[name="build"]') || {}).content;
  if (!mine || !/^https?:$/.test(location.protocol) || Date.now() - updateChecked < 5 * 60 * 1000) return;
  updateChecked = Date.now();
  fetch('index.html?check=' + updateChecked, { cache: 'no-store' }).then(r => (r.ok ? r.text() : '')).then(html => {
    const theirs = buildOf(html);
    if (theirs && theirs !== mine) showUpdateBar();
  }).catch(() => { /* offline, or served from inside the exe: nothing to do */ });
}
function showUpdateBar() {
  if (document.getElementById('updatebar')) return;
  const el = document.createElement('div');
  el.id = 'updatebar'; el.setAttribute('role', 'status');
  el.innerHTML = 'A newer version of Ludus Magnus has been published. Your campaign is saved. <button class="primary" data-act="reload">Reload now</button> <button data-act="updatelater">Later</button>';
  document.body.appendChild(el);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
setInterval(checkForUpdate, 10 * 60 * 1000);

// ---------- boot ----------

// The campaign last played is loaded, or with none kept a house is founded, and the main menu is shown over it.
{
  const at = {};      // when each campaign was last saved, as its slot says now: loading one saves it again
  for (let n = 1; n <= SLOT_COUNT; n++) { const d = readSlot(n); if (d) at[n] = d.savedAt; }
  const kept = load();
  if (!kept) unbegunHouse();
  try { render(); } catch (e) { console.error(e); }      // (a game that cannot be drawn, as when a script of it has not arrived, still shows its menu: which says what could not be opened, and that nothing of it is lost)
  titleShow(!kept, at[slot]);
}
checkForUpdate();
