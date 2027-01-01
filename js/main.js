'use strict';
// Interface: screens, modals, and the arena overlay.

const ui = { tab: 'ludus', sel: null, picks: {}, wagers: {}, cpicks: {}, cterms: {}, dtab: 'stats' };
// In a fight the player fights as one of his men with his own hands, unless he has said he would sooner watch (ui.watch).
// That takes a keyboard: on a thing with only a finger to point with, watching is how it begins.
ui.watch = !!(window.matchMedia && matchMedia($t('main.top.hover_none_and_pointer_coarse')).matches);
try {
  const w = localStorage.getItem('ludus-magnus-watch'); if (w !== null) ui.watch = w === '1';
  ui.fspeed = +localStorage.getItem('ludus-magnus-fspeed') || 1;
  ui.yardLabels = localStorage.getItem('ludus-magnus-yard-labels') === '1';
  ui.noCut = localStorage.getItem('ludus-magnus-cutins') === '0';
  // The old switch covered both. Keep a player's choice on the first visit after the split.
  const fatalities = localStorage.getItem('ludus-magnus-fatalities');
  ui.noFatal = fatalities === null ? ui.noCut : fatalities === '0';
  if (fatalities === null) localStorage.setItem('ludus-magnus-fatalities', ui.noFatal ? '0' : '1');
} catch (e) { /* storage unavailable */ }
try { shadeRead(); } catch (e) { /* storage unavailable */ }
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
const BAR_NAMES = { hp: $t('main.BAR_NAMES.hp.health'), fat: $t('main.BAR_NAMES.fat.fatigue'), mor: $t('main.BAR_NAMES.mor.morale'), prog: $t('main.BAR_NAMES.prog.progress') };
const bar = (cls, v, m) => `<div class="bar ${cls}" role="img" aria-label="${BAR_NAMES[cls] || $t('main.bar.gauge')} ${pct(v, m)}%"><i style="width:${pct(v, m)}%"></i></div>`;

// ---------- tooltips ----------

const TIPS = {
  day: $t('main.TIPS.day.each_week_every_fighter_trains'),
  denarii: $t('main.TIPS.denarii.your_money_the_smaller_figure_is'),
  fame: $t('main.TIPS.fame.fame_comes_from_winning_bouts'),
  games: $t('main.TIPS.games.you_can_only_fight_bouts_on_a'),
  skip: $t('main.TIPS.skip.runs_the_weeks_forward_to_the'),
  steward: $t('main.TIPS.steward.tutorial'),
  endday: $t('main.TIPS.endday.ends_the_week_every_fighter'),
  saves: $t('main.TIPS.saves.save_slots_backups_export_and'),
  health: $t('main.TIPS.health.he_enters_the_arena_with_the'),
  fatigue: $t('main.TIPS.fatigue.rises_with_training_and_with'),
  morale: $t('main.TIPS.morale.men_with_high_morale_train'),
  autorest: $t('main.TIPS.autorest.when_ticked_an_exhausted_fighter'),
  str: $t('main.TIPS.str.strength_how_hard_he_hits_a'),
  agi: $t('main.TIPS.agi.agility_faster_attacks_faster'),
  rating: $t('main.TIPS.rating.power_is_his_three_skills_added'),
  style: 'His style is his highest skill. Strength beats Agility, Agility beats Skill, Skill beats Strength. Against the style his own beats, he deals 10% more damage and takes 10% less. If his two highest skills are equal he has no style: no advantage and no weakness.',
  charge: $t('main.TIPS.charge.the_gold_bar_under_his_health_in'),
  abilities: $t('main.TIPS.abilities.each_skill_teaches_an_ability_at'),
  hands: $t('main.TIPS.hands.fighting_you_fight_as_one_of'),
  practice: $t('main.TIPS.practice.a_bout_with_blunted_swords_in'),
  skl: $t('main.TIPS.skl.skill_more_of_his_blows_land'),
  talent: $t('main.TIPS.talent.talent_how_quickly_this_skill'),
  hidden: $t('main.TIPS.hidden.a_recruits_talent_is_hidden_hire'),
  rank: $t('main.TIPS.rank.fighters_earn_rank_from_bouts'),
  weapon: $t('main.TIPS.weapon.weapon_adds_damage_to_every_blow'),
  head: $t('main.TIPS.head.helm_some_protection_shorter'),
  chest: $t('main.TIPS.chest.cuirass_by_far_the_most'),
  legs: $t('main.TIPS.legs.greaves_some_protection_faster'),
  arms: $t('main.TIPS.arms.arm_guard_some_protection_better'),
  shoulders: $t('main.TIPS.shoulders.pauldrons_some_protection_and_a'),
  rarity: $t('main.TIPS.rarity.grades_run_f_e_d_c_b_a_s_from'),
  armoury: $t('main.TIPS.armoury.gear_you_own_that_nobody_is'),
  smithlevel: $t('main.TIPS.smithlevel.a_better_smith_offers_more'),
  sell: $t('main.TIPS.sell.sells_him_to_the_dealer_for_half'),
  free: $t('main.TIPS.free.a_veteran_given_his_freedom'),
  injured: $t('main.TIPS.injured.he_cannot_train_or_fight_until'),
  exhausted: $t('main.TIPS.exhausted.fatigue_above_three_quarters'),
  fought: $t('main.TIPS.fought.he_has_fought_this_week_and'),
  perk: $t('main.TIPS.perk.he_has_earned_a_new_rank_open'),
  veteran: $t('main.TIPS.veteran.eight_victories_or_more_you_may'),
  bout: $t('main.TIPS.bout.favoured_even_and_underdog_say'),
  power: $t('main.TIPS.power.might_how_dangerous_he_is_right'),
  purse: $t('main.TIPS.purse.the_full_purse_is_paid_only_if'),
  wager: $t('main.TIPS.wager.a_bet_on_your_own_side_at_the'),
  favour: $t('main.TIPS.favour.rises_with_gifts_and_with_the'),
  feud: $t('main.TIPS.feud.grows_when_you_kill_their'),
  rations: $t('main.TIPS.rations.paid_per_fighter_per_week_better'),
  dynasty: $t('main.TIPS.dynasty.if_debt_takes_the_ludus_or_every'),
  friend: $t('main.TIPS.friend.friends_hit_harder_when_they'),
  rivalbond: $t('main.TIPS.rivalbond.rivals_inside_your_own_ludus'),
  vow: $t('main.TIPS.vow.he_has_sworn_to_face_this_rival'),
  contract: $t('main.TIPS.contract.paid_work_for_a_patron_the_men'),
  asked: $t('main.TIPS.asked.this_patron_has_asked_for_your'),
  odds: $t('main.TIPS.odds.the_chance_that_the_men_you_have'),
  danger: $t('main.TIPS.danger.how_likely_a_man_is_to_come_home'),
  away: $t('main.TIPS.away.away_from_the_ludus_he_does_not'),
  flight: $t('main.TIPS.flight.a_man_with_very_low_morale_or'),
  quest: $t('main.TIPS.quest.a_personal_matter_you_promised'),
  awaygames: $t('main.TIPS.awaygames.while_the_arena_is_open_games'),
  bigmap: $t('main.TIPS.bigmap.shows_the_whole_province_at_once'),
  minimap: $t('main.TIPS.minimap.the_whole_province_click_for_the'),
  makecamp: $t('main.TIPS.makecamp.ends_the_week_where_you_are_the'),
  fieldrules: $t('main.TIPS.fieldrules.marching_takes_time_a_weeks'),
  eagle: $t('main.TIPS.eagle.the_hunt_for_the_lost_eagle_of'),
  sound: 'Volume of the whole game, music included. All the way down is silent.',
  music: $t('main.TIPS.music.volume_of_the_music_compared'),
  promise: $t('main.TIPS.promise.you_promised_him_his_freedom'),
};
// The weekly assignments, as buttons on each fighter's card: [activity, label, tooltip].
const ACT_BUTTONS = [
  ['rest', $t('main.ACT_BUTTONS.rest'), $t('main.ACT_BUTTONS.rest_restores_health_and_lowers')],
  ['str', $t('main.ACT_BUTTONS.strength'), $t('main.ACT_BUTTONS.train_strength_harder_blows')],
  ['agi', $t('main.ACT_BUTTONS.agility'), $t('main.ACT_BUTTONS.train_agility_faster_attacks')],
  ['skl', $t('main.ACT_BUTTONS.skill'), $t('main.ACT_BUTTONS.train_skill_more_blows_land_more')],
  ['spar', $t('main.ACT_BUTTONS.all_spar'), $t('main.ACT_BUTTONS.spar_raises_all_three_skills_a')],
  ['teach', $t('main.ACT_BUTTONS.teach'), $t('main.ACT_BUTTONS.t_for_teach_he_trains_nothing')],
];
// Only the three drills have a stat icon.
const actLabel = (k, label) => STAT_NAMES[k] ? ic(k) : label;
const actBlock = (g, k) => g.injury > 0 ? $t('main.actBlock.he_is_injured_and_can_only_rest') : k === 'spar' && !staffLvl('doctore') ? $t('main.actBlock.sparring_needs_a_doctore_hire')
  : k === 'teach' && !canTeach(g) ? $t('main.actBlock.only_a_name_or_better_has', { name: RANKS[TEACH_RANK].name }) : '';
const esc = t => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const tip = k => ` data-tip="${esc(TIPS[k] || k)}"`;

// The keyboard and mouse read the same card. Only the markup built here is HTML.
// A data-tip can include a name supplied by the player, so its words stay plain text.
let tipTarget = null, tipReader = null;
const TIP_SOURCE = '[data-tip], [data-cmp], [data-fighter-tip]';
const tipHeading = (title, badge = '') => `<div class="tiphead"><strong>${esc(title)}</strong>${badge}</div>`;
function tipCopy(el) {
  const { tip: text, portrait, moveTip } = el.dataset;
  if (!text) return '';
  const g = portrait && byId(portrait);
  const locked = el.disabled || el.getAttribute('aria-disabled') === 'true';
  const shortcut = !locked && el.getAttribute('aria-keyshortcuts');
  const mark = shortcut && el.querySelector('.key, .k');
  const key = (mark && mark.textContent.trim()) || shortcut;
  const name = el.getAttribute('aria-label') || (el.textContent || '').trim().split('\n')[0];
  const title = g ? g.name : moveTip || (locked ? $t('main.events.unavailable') : '');
  const badge = g ? `<small>${esc(CLASSES[g.cls].name)}</small>` : key ? `<kbd>${esc(key)}</kbd>` : '';
  const label = mark && key && name.endsWith(key) ? name.slice(0, -key.length).trim() : name;
  const head = title || (key && label.length <= 32 && label !== text ? label : '');
  return `${head ? tipHeading(head, badge) : ''}<div class="tipcopy${locked ? ' blocked' : ''}">${esc(text)}</div>`;
}
function fillTip(box, el) {
  const d = el.dataset, g = d.fighterTip && byId(d.fighterTip);
  const card = d.cmp ? cmpCard(...d.cmp.split(':')) : d.classTip ? classTip(d.classTip) : g ? fighterBrief(g) : '';
  box.classList.toggle('rich', !!card);
  box.innerHTML = card || tipCopy(el);
  box.hidden = !box.innerHTML;
  box.scrollTop = 0;
  if (d.cmp && card) box.querySelectorAll('[data-item]').forEach(paintItem);
}
// Keep any description the control already has, including the details of an arena move.
function readTip(el) {
  if (tipReader) {
    const ids = (tipReader.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== 'tip');
    if (ids.length) tipReader.setAttribute('aria-describedby', ids.join(' '));
    else tipReader.removeAttribute('aria-describedby');
  }
  tipReader = el;
  if (el) el.setAttribute('aria-describedby', [el.getAttribute('aria-describedby'), 'tip'].filter(Boolean).join(' '));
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
  if (spots.length < 2 || !btn.matches(TIP_BTN)) return spots[0];
  // a button counts only if it can be seen and pressed where it is: not one behind a veil
  const seen = o => { const r = o.getBoundingClientRect(); if (!r.width || !r.height) return null; const top = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find(x => !onTip(x)); return top && (o.contains(top) || top.contains(o)) ? r : null; };
  const others = [...document.querySelectorAll(TIP_BTN)].filter(o => o !== btn && !o.contains(btn) && !btn.contains(o)).map(seen).filter(Boolean);
  return spots.find(sp => !others.some(o => tipHits(sp, o))) || spots[0];
}
function placeTip(e, of, btn) {
  const el = $('#tip'), pad = 14, z = ui.z || 1;
  if (el.hidden) return;
  el.style.maxHeight = '';
  const r = el.getBoundingClientRect(), anchor = btn || of;
  const spot = anchor && tipSpot(e, anchor, r.width, r.height, pad);
  const fit = (v, size, room) => Math.max(6, Math.min(v, room - 6 - size));
  let x = e.clientX + pad, y = e.clientY + pad;
  if (spot) { x = spot.left; y = spot.top; }
  else {
    // A very short window may have no room for the whole explanation on either side.
    // Give the card the larger space and let the player scroll it without losing focus.
    const b = anchor && anchor.getBoundingClientRect();
    const above = b && b.top - 12, below = b && innerHeight - b.bottom - 12;
    if (b && Math.max(above, below) >= 84) {
      el.style.maxHeight = Math.max(above, below) / z + 'px';
      y = above > below ? 6 : b.bottom + 6;
    } else if (y + r.height > innerHeight - 6) y = e.clientY - r.height - pad;
    if (x + r.width > innerWidth - 6) x = e.clientX - r.width - pad;
  }
  el.style.left = fit(x, r.width, innerWidth) / z + 'px';
  el.style.top = fit(y, el.getBoundingClientRect().height, innerHeight) / z + 'px';
}

// The interface is drawn for a window of about 1366 by 768 and enlarged as a whole to fill anything bigger,
// so a 1440p or 4K screen shows the same layout at a readable size, not a small one in a sea of empty space.
function fitScreen() {
  const z = Math.round(Math.max(1, Math.min(innerWidth / 1366, innerHeight / 768)) * 100) / 100, st = document.documentElement.style;
  ui.z = z;
  st.setProperty('--z', z); st.setProperty('--vw', innerWidth / z + 'px'); st.setProperty('--vh', innerHeight / z + 'px');
}
// Leave room for the controls at either end of the sand, however many rows they take.
function fitArena() {
  const a = document.getElementById('arena'), head = document.getElementById('arenaHead'), bar = document.getElementById('arenaBar');
  if (!a || a.hidden || !head || !bar) return;
  const ah = a.getBoundingClientRect().height;
  if (!ah) return;
  // The sand has the whole window and the controls lie over it (style.css). The man fought as stands clear of the crowd's
  // meter, which is drawn in the picture; and what is laid over the picture above the controls (the choice of an ability
  // or a man, the log) begins above the highest of them that is showing.
  const ar = a.getBoundingClientRect(), cv = document.getElementById('arenaCanvas').getBoundingClientRect();
  const k = (innerHeight / (ui.z || 1)) / ah, st = document.documentElement.style;
  const hand = document.getElementById('arenaHand');
  let top = ar.bottom;
  for (const el of bar.children) {
    if (el === hand || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.height) top = Math.min(top, r.top);
  }
  // Use the empty margin under the picture when the whole strip fits there.
  // Otherwise keep it above both the buttons and the meter drawn on the sand.
  const handH = hand && !hand.hidden ? hand.getBoundingClientRect().height * k : 0;
  const rail = (ar.bottom - top) * k, gap = (ar.bottom - cv.bottom) * k;
  const low = Math.ceil(gap >= rail + handH + 10 ? rail + 5 : Math.max(rail + 5, gap + cv.height * 0.068 * k));
  st.setProperty('--arena-low', low + 'px');
  const barH = handH ? low + handH : rail;
  // What lies over the picture is placed by the same measure: the choice of abilities sits on top of the controls and
  // not across them, and the log of the fight stops short of the choice while there is one to make.
  const pick = document.getElementById('arenaPick'), ph = pick && !pick.hidden ? pick.getBoundingClientRect().height * k : 0;
  st.setProperty('--arena-bar', Math.ceil(barH) + 'px');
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
  for (const id of ['arenaHead', 'arenaBar', 'arenaPick', 'arenaHand', 'arenaOrders', 'arenaCtl']) { const el = document.getElementById(id); if (el) watch.observe(el); }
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
function hideTip() {
  readTip(null); clearTimeout(tipGo);
  tipGo = 0; tipTarget = null; clsTip = null;
  const el = $('#tip');
  if (el) { el.hidden = true; delete el.dataset.by; }
}
const tipSoon = () => { clearTimeout(tipGo); tipGo = setTimeout(hideTip, 220); };
const onTip = t => !!(t && t.closest && t.closest('#tip'));
function tutorTip(el) {
  return !$('#tutor').hidden && el.closest('#yard, [data-act=skipdays], .rostercol .record, .tut-glow, [data-fighter-tip]');
}
function keyTip(el, source) {
  hideTip();
  if (!source || tutorTip(source)) return;
  const box = $('#tip');
  fillTip(box, source);
  if (box.hidden) return;
  tipTarget = source;
  box.dataset.by = 'key';
  readTip(el);
  const r = source.getBoundingClientRect();
  placeTip({ clientX: r.left - 6, clientY: r.bottom - 8 }, source, source.closest(TIP_BTN));
}
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
  const box = $('#tip');
  if (box.hidden || box.dataset.by !== 'key') return;
  if (e.key === 'Escape') hideTip();
  else if ((e.key === 'PageDown' || e.key === 'PageUp') && box.scrollHeight > box.clientHeight) {
    box.scrollTop += (e.key === 'PageDown' ? 1 : -1) * (box.clientHeight - 20);
  } else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
addEventListener('resize', hideTip);
// What the mouse has come onto. A button is never left under an explanation: one lying over the button goes at once,
// one open for something else goes when the button has none of its own, and the button's own is set clear of it.
function tipOver(t, e) {
  const el = t.closest ? t.closest(TIP_SOURCE) : null, btn = t.closest ? t.closest(TIP_BTN) : null;
  // A step can leave the pointer on a fighter’s record, the yard or the calendar. Keep those descriptions clear of the next prompt.
  if (el && tutorTip(el)) { hideTip(); return; }
  const box = $('#tip'), own = btn && el && btn.contains(el) ? btn : null;
  if (el === tipTarget) { if (el) { clearTimeout(tipGo); tipGo = 0; } else if (!tipGo && !clsTip && !box.hidden && box.dataset.by !== 'key') tipSoon(); }      // come off the explanation onto nothing: it goes
  else if (!el) { tipTarget = null; if (!clsTip && !box.hidden && box.dataset.by !== 'key') tipSoon(); }
  else {
    clearTimeout(tipGo); tipGo = 0;
    tipTarget = el;
    if (!clsTip) { readTip(null); delete box.dataset.by; fillTip(box, el); placeTip(e, el, own); }      // (a type's name under the mouse is being explained instead)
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
  e.stopPropagation();
  const box = $('#tip');
  if (box.scrollHeight > box.clientHeight) return;
  hideTip();
  const under = document.elementFromPoint(e.clientX, e.clientY);
  if (under && !onTip(under)) under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: e.clientX, clientY: e.clientY }));
}, true);
// The name of a gladiator's type explains itself wherever it is written: in a list, on a card, in the middle of a sentence.
// The word under the mouse is read from the page, so nothing that prints a type's name has to say so.
const CLASS_WORDS = (() => { const o = {}; for (const k in CLASSES) { const n = CLASSES[k].name.toLowerCase(); o[n] = k; o[n + 's'] = k; } return Object.assign(o, { murmillones: 'murmillo', thraeces: 'thraex', retiarii: 'retiarius', hoplomachi: 'hoplomachus', dimachaeri: 'dimachaerus' }); })();
function classTip(k) {
  const c = CLASSES[k];
  if (!c || !c.bias) return '';
  const lean = Math.max(...Object.values(c.bias)), best = STATS.filter(s => c.bias[s] === lean);
  const stat = (label, value) => `<div>${label}<b>${value}</b></div>`;
  return `${tipHeading(c.name)}<div class="tipcopy">${esc(c.desc)}</div>
    <div class="classfacts">
      ${stat($t('main.perkEffect.block'), c.shield ? Math.round(c.block * 100) + '%' : $t('main.classTip.no_shield'))}
      ${stat($t('main.perkEffect.dodge'), Math.round(c.dodge * 100) + '%')}
      ${stat($t('main.perkEffect.armour'), c.armor)}
      ${stat($t('main.perkEffect.reach'), c.reach)}
    </div>
    <div class="classlean">${$t('main.tips.favours')} ${best.map(s => `<span>${ic(s)}${STAT_NAMES[s]}</span>`).join(' ')}</div>`;
}
function classLabel(k) {
  const c = CLASSES[k];
  return `<span class="classlabel" data-class-tip="${k}" tabindex="0"${tip(c.desc)}>${c.name}</span>`;
}
function classAt(e) {
  const t = e.target;
  if (!t || !t.closest || t.tagName === 'CANVAS' || t.closest('input, textarea, #tip, .tut-glow')) return null;
  let node = null, off = 0;
  if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(e.clientX, e.clientY); if (r) { node = r.startContainer; off = r.startOffset; } }
  else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(e.clientX, e.clientY); if (p) { node = p.offsetNode; off = p.offset; } }
  if (!node || node.nodeType !== 3) return null;
  const s = node.data, letter = ch => /[A-Za-z]/.test(ch || '');
  let a = Math.min(off, s.length), b = a;
  while (a > 0 && letter(s[a - 1])) a--;
  while (b < s.length && letter(s[b])) b++;
  const k = CLASS_WORDS[s.slice(a, b).toLowerCase()];
  if (!k || !Object.hasOwn(CLASSES, k)) return null;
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
      if (box.scrollHeight <= box.clientHeight && b && b !== tipTarget && !b.contains(tipTarget)) tipOver(under, ev);
      return;
    }
    if (hit && hit.el !== tipTarget) {                    // unless the word is itself a thing with a tooltip of its own
      if (clsTip !== hit.k) {
        clsTip = hit.k; clearTimeout(tipGo); tipGo = 0;
        readTip(null); delete box.dataset.by;
        box.classList.add('rich'); box.innerHTML = classTip(hit.k);
        box.scrollTop = 0; box.hidden = false;
        placeTip(ev, hit.el, hit.el.closest(TIP_BTN));
      }
    } else if (clsTip) {
      clsTip = null;
      if (tipTarget && tipTarget.isConnected) { fillTip(box, tipTarget); placeTip(ev, tipTarget); } else tipSoon();
    }
  });
});

const TAB_NAMES = { ludus: $t('main.TAB_NAMES.ludus.ludus'), arena: $t('main.TAB_NAMES.arena.arena'), contracts: $t('main.TAB_NAMES.contracts.contracts'), market: $t('main.TAB_NAMES.market.market'), facilities: $t('main.TAB_NAMES.facilities.household'), smith: $t('main.TAB_NAMES.smith.blacksmith'), patrons: $t('main.TAB_NAMES.patrons.patrons'), rivals: $t('main.TAB_NAMES.rivals.rivals'), chronicle: $t('main.TAB_NAMES.chronicle.chronicle') };

// One optional tutorial. Each prompt points to the controls used in the game.
const canTrainHere = g => !g.beast && !g.away && !g.injury;
const canBeginTutorial = () => !!(G && !fight && !G.field && !G.over && !G.ruin && G.roster.some(canTrainHere));
const guidedPractice = id => G.tut.on && G.tut.step === TUT.practice && G.tut.id === id;
// One set of milestones for the invitation, the steward and the return from practice.
function tutorialSteps() {
  return [
    [campSign('arch'), $t('main.tutorial.gladiator')],
    [campSign('swords'), $t('main.helpModal.pages.practice')],
    [campSign('boot'), $t('main.tutorial.training')],
    [campSign('route'), $t('main.tutorial.calendar')],
    [campSign('arena'), TAB_NAMES.arena],
  ];
}
function tutorialHeading(step) {
  const steps = tutorialSteps(), [sign, title] = steps[step];
  return `<div class="who">${sign}<strong>${title}</strong><span>${$t('main.tutorial.progress', { step: step + 1, total: steps.length })}</span></div>
    <div class="tuttrack" aria-hidden="true">${steps.map((_, i) => `<i class="${i < step ? 'done' : i === step ? 'now' : ''}"></i>`).join('')}</div>`;
}
const gamesBeforeMarket = weeks => weeks <= (daysToMarket() || MARKET_EVERY);

// The tutorial can be resumed from an older save that has already forgotten the trainee.
function lessonTrainee() {
  const t = G.tut, g = t.on && t.step === TUT.games && byId(t.id);
  return g && !g.away && !g.beast && !g.auto && (STATS.includes(g.activity) || g.activity === 'rest') ? g : null;
}

function beginTutorial() {
  if (!canBeginTutorial()) return;
  G.tut = tutorialState(true);
  playtestSaw('tour begun');
  if (modalQueue.length) closeModal();
  save(); showLesson();
}

function renderTutor() {
  const el = $('#tutor'), t = G && G.tut;
  document.querySelectorAll('.tut-glow').forEach(x => x.classList.remove('tut-glow'));
  ui.wayTo = null; ui.tutAim = null;
  el.hidden = true;
  const atSchool = t && t.step < TUT.games;
  if (!t || !t.on || G.ruin || G.over || G.field || fight ||
      (atSchool && (onStreet() || ui.tab !== 'ludus' || ui.school || manOpen()))) {
    stewardHome(); tutorPlace(); return;
  }
  const games = !atSchool && isGamesDay(), door = games ? 'arena' : null;
  if (games && ui.tab === 'arena') {
    t.on = false; keepGame(); stewardHome(); tutorPlace(); return;
  }
  const g = atSchool && byId(t.id);
  if (atSchool && t.step !== TUT.pick && (!g || !canTrainHere(g))) {
    t.id = null; t.step = TUT.pick; keepGame();
  }
  const step = atSchool ? t.step : games ? TUT.arena : TUT.games;
  if (t.step !== step) { t.step = step; SFX.ui('hint'); keepGame(); }
  const picking = step === TUT.pick || (step === TUT.practice && ui.sel !== t.id);
  let sel, prompt, rest = '', drills = '', side = 'lefts';
  if (picking) {
    sel = '#view [data-pane="roster"] [data-act="sel"][data-trainable] > .grow';
    prompt = $t('main.tutorial.pick');
    side = 'above';
  } else if (step === TUT.practice) {
    const orders = ui.dtab === 'orders';
    sel = orders ? `#view .prac [data-act="practice"][data-v="${g.id}"]` : '#view [data-act="dtab"][data-v="orders"]';
    prompt = orders ? $t('main.tutorial.practice', { name: esc(g.name) }) : $t('main.tutorial.orders', { name: esc(g.name) });
  } else if (step === TUT.train) {
    sel = `#view [data-pane="roster"] [data-act="activity"][data-v="${g.id}"]:is(${STATS.map(k => `[data-w="${k}"]`).join(',')})`;
    prompt = $t('main.tutorial.train', { name: esc(g.name) });
    const effect = { str: $t('main.tutorial.power'), agi: $t('main.tutorial.speed'), skl: $t('main.tutorial.accuracy') };
    drills = `<div class="tutskills">${STATS.map(k => `<button data-act="activity" data-v="${g.id}" data-w="${k}">${ic(k)}${STAT_NAMES[k]}<small>${effect[k]}</small></button>`).join('')}</div>`;
    side = 'above';
  } else if (games) {
    sel = '#yardOut .leave';
    prompt = onStreet() ? $t('main.tutorial.gate') : $t('main.tutorial.arena');
  } else {
    const weeks = daysToGames(), skip = gamesBeforeMarket(weeks), key = skip ? 'G' : 'E', man = weeks <= 2 && lessonTrainee();
    sel = skip ? '[data-act=skipdays]' : '[data-act=endday]';
    prompt = skip ? $t('main.tutorial.advance', { key }) : $t('main.tutorial.games', { key });
    if (man) {
      const name = esc(man.name), fatigue = Math.round(man.fatigue), after = Math.max(0, Math.round(man.fatigue - weeks * restGain(man)[1]));
      if (man.injury) prompt = $t('main.renderTutor.name_is_injured_and_rests', { name, key });
      else if (man.activity === 'rest') prompt = $t('main.renderTutor.name_is_resting_fatigue_is', { name, fatigue, after, key });
      else {
        prompt = $t('main.renderTutor.name_has_fatigue_fatigue', { name, fatigue, after, key });
        rest = `<button class="primary" data-act="activity" data-v="${man.id}" data-w="rest">${$t('main.ACT_BUTTONS.rest')}</button>`;
      }
    }
    prompt = `<span class="tutwhen">${$t('main.tutorial.until', { time: campWeeks(weeks) })}</span> ${prompt}`;
  }
  if (games) stewardTo('gate', false); else stewardHome();
  ui.wayTo = door;
  ui.tutAim = { sel, town: games, side, picking };
  const targets = [...document.querySelectorAll(sel)];
  targets.forEach(x => x.classList.add('tut-glow'));
  // A paged roster can have hidden rows before the first choice.
  const first = targets.find(x => x.offsetWidth);
  const target = first || (games && $('#village'));
  if (target && target.offsetWidth) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  el.innerHTML = `${tutorialHeading(picking ? TUT.pick : step)}
    <p>${prompt}</p>${drills}
    <div class="row">${rest}${games ? `<button class="primary" data-act="tutarena">${$t('main.tutorial.go')}</button>` : ''}
    ${step === TUT.practice ? `<button data-act="tutback">${$t('main.renderTutor.back')}</button>` : ''}
    <button data-act="tutoff">${$t('main.showLesson.end_lesson')}</button></div>`;
  el.hidden = false;
  tutorPlace();
}

// Put the prompt beside the highlighted control or the steward as he walks to the gate.
const tutNarrow = matchMedia('(max-width: 720px)');
function tutorPlace() {
  const el = $('#tutor'), spot = $('#spot'), cv = $('#village'); if (!el || !spot || !cv) return;
  const t = G && G.tut, s = vil.stew, z = ui.z || 1, aim = ui.tutAim;
  const vw = document.documentElement.clientWidth || innerWidth, vh = innerHeight;
  const tour = !!(t && t.on && !el.hidden && !G.field && $('#arena').hidden), town = tour && cv.offsetWidth > 0, seen = town && !!s && !s.home;
  const cr = town ? cv.getBoundingClientRect() : null, k = cr ? cr.width / VILLAGE.W : 1, at = (x, y) => [cr.left + x * k, cr.top + y * k];
  // Aim at the whole group, but light the names separately so a wrapped row's training buttons stay dim.
  const holes = [];
  let lit = tour && aim && aim.town && cr ? [cr.left, cr.top, cr.width, cr.height] : null;
  if (tour && aim && aim.sel && !lit) {
    const list = aim.picking || t.step === TUT.train ? $('#view [data-pane="roster"]') : null;
    const pane = list && list.getBoundingClientRect();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of document.querySelectorAll(aim.sel)) {
      if (!q.offsetWidth) continue;
      const r = q.getBoundingClientRect();
      const top = Math.max(r.top, pane ? pane.top : 0, 0), bottom = Math.min(r.bottom, pane ? pane.bottom : vh, vh);
      if (bottom <= top) continue;
      if (aim.picking) holes.push([r.left - 5, top - 3, r.width + 10, bottom - top + 6]);
      x0 = Math.min(x0, r.left); y0 = Math.min(y0, top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, bottom);
    }
    if (x1 > x0) lit = [x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10];
  }
  if (lit && !holes.length) holes.push(lit);
  const thing = lit && (!(aim.town && cr) || tutNarrow.matches) ? lit : null;      // (the town, when its map is on the screen; from inside a place, the way out to it)
  if (thing && seen && !aim.town) { const [x, y] = at(s.x, s.y - 9); holes.push([x - 12 * k, y - 14 * k, 24 * k, 28 * k]); }
  const n1 = v => Math.round(v * 10) / 10;
  const d = holes.length ? `M0 0H${vw}V${vh}H0Z` + holes.map(([x, y, w, h]) => { const r = Math.min(8, w / 2, h / 2); return `M${n1(x + r)} ${n1(y)}h${n1(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n1(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n1(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n1(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}Z`; }).join('') : '';
  if (spot._d !== d) { spot._d = d; spot.hidden = !d; if (d) spot.style.clipPath = `path(evenodd, "${d}")`; }
  // the bubble
  const on = tour && (!!thing || (!tutNarrow.matches && seen));
  el.classList.toggle('bubble', on);
  if (!on) { if (el.style.left) el.style.left = el.style.top = ''; el.classList.remove('under', 'lefts', 'rights'); return; }
  const b = el.getBoundingClientRect(), W = b.width, H = b.height, gap = 11 * z, f = thing ? 0.5 : 0.35;
  const A = thing || (([x, y]) => [x - 6 * k, y, 12 * k, 24 * k])(at(s.x, s.y - 20)), cx = A[0] + A[2] / 2, cy = A[1] + A[3] / 2;
  const bx = clamp(cx - W * f, 6, vw - W - 6), by = clamp(cy - H * f, 4, vh - H - 4);
  const spots = { above: [bx, A[1] - H - gap], under: [bx, A[1] + A[3] + gap], lefts: [A[0] - W - gap, by], rights: [A[0] + A[2] + gap, by] };
  const fits = ([x, y]) => x >= 4 && y >= 4 && x + W <= vw - 4 && y + H <= vh - 4;
  const order = thing ? [aim.side, 'under', 'above', 'lefts', 'rights'].filter(Boolean) : ['above', 'under'];
  // In a short window put the prompt on the side with the most room.
  const side = order.find(n => fits(spots[n])) || (cy > vh / 2 ? 'above' : 'under');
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
// The rudis, a wooden sword given to a fighter on his release.
function woodenSword() {
  return `<svg viewBox="0 0 248 40" aria-hidden="true">
    <path fill="#532712" stroke="#f1c078" d="M57 9L211 11 245 20 211 29 57 31Z"/>
    <path fill="#dda15a" d="M58 10L211 12 241 20H58Z"/><path fill="#a15a29" d="M58 20H241L211 28 58 30Z"/>
    <path fill="#ffe0a0" d="M58 10L211 12 240 20 209 15 58 14Z"/><path fill="#7b3c1b" d="M58 30L211 28 240 20 209 25 58 26Z"/>
    <path fill="none" stroke="#7c381c" d="M61 17Q86 19 108 17T177 18M78 23Q103 21 144 24T208 23M187 17L211 18"/>
    <path fill="#f1ba6b" d="M60 19L231 20 60 21Z"/>
    <path fill="#85351e" stroke="#edbb72" d="M10 14H53V26H10Z"/>
    <path stroke="#e09a54" stroke-width="2" d="M17 14L21 26M23 14L27 26M29 14L33 26M35 14L39 26M41 14L45 26"/>
    <path fill="#bd7939" stroke="#ffdd95" stroke-width="1.5" d="M47 5Q47 2 51 2L62 5V35L51 38Q47 38 47 35Z"/>
    <path fill="#75341c" d="M50 5L55 6V34L50 35Z"/><circle cx="11" cy="20" r="9" fill="#ad6029" stroke="#fbd389" stroke-width="2"/>
    <path fill="#ffda87" d="M11 14L15 20 11 26 7 20Z M56 13L60 20 56 27 52 20Z"/>
  </svg>`;
}

// Only the review has a live grant. The receipt cannot be used for a second fighter.
const freedomHead = id => `<div class="freedom" data-grant="${id}">`;
// Only the first page projects morale. Read the actual totals once he has left.
function showFreedom(g, men, kit, gain) {
  const done = gain !== undefined, fame = done ? G.fame - gain : G.fame, amount = done ? gain : freeFame(g);
  const rows = men.map(({ man, friend, before, after }) => {
    const end = done ? man.morale : after, change = Math.round(end) - Math.round(before);
    return `<li><span>${esc(man.name)}${friend ? ` <small>${$t('main.storyBlock.people.friend')}</small>` : ''}</span>
      <span>${Math.round(before)} &rarr; ${Math.round(end)}</span><b>${change ? '+' + change : $t('main.freedom.full')}</b></li>`;
  }).join('');
  const title = done ? $t('main.freedom.granted') : $t('main.ACTIONS.free.the_wooden_sword');
  const html = `${freedomHead(done ? '' : g.id)}<div class="pane">
    <div class="freehero">
      <canvas data-evart="fields" width="590" height="190" aria-hidden="true"></canvas>
      <canvas class="portrait" width="192" height="224" aria-hidden="true"></canvas>
      <div><span>${RANKS[g.rank].name}</span><h2>${esc(g.name)}<span class="sr"> · ${title}</span></h2>
        <div>${$t('main.freedom.origin', { name: CLASSES[g.cls].name, origin: g.origin })}</div>
        <div class="freerecord"><b>${g.wins}</b> ${$t('main.manPage.wins')} <b>${g.losses}</b> ${g.losses === 1 ? $t('main.manPage.loss') : $t('main.manPage.losses')}</div>
      </div>
    </div>
    <div class="rudis">${woodenSword()}</div>
    <h3>${title}</h3>
    <p>${done ? $t('main.freedom.farewell', { name: esc(g.name) }) : $t('main.freedom.ask', { name: esc(g.name) })}</p>
    ${kit ? `<div class="freekit">${done ? $t('main.freedom.returned') : $t('main.freedom.returns')}</div>` : ''}
    <div class="freeimpact">
      <div class="freefame">${titleCrest()}<h4>${$t('main.freedom.school_fame')}</h4>
        <b>+${amount}</b><span>${fame} &rarr; ${fame + amount}</span></div>
      <div class="freemorale"><h4>${$t('main.freedom.morale')}</h4>
        ${rows ? `<ul>${rows}</ul>` : `<p>${done ? $t('main.freedom.empty') : $t('main.freedom.last')}</p>`}
      </div>
    </div>
    </div><div class="freeactions">${done ? `<button class="primary" data-act="close">${$t('main.okBtn.continue')}</button>` :
      `<button data-act="close">${$t('main.saveActions.cancel')} <span class="key">Esc</span></button>
      <button class="primary" data-act="grantfree" data-v="${g.id}">${$t('main.freedom.grant')}</button>`}</div>
  </div>`;
  if (done) { modalQueue[0] = html; paintModal(); } else showModal(html);
  // His portrait can no longer be looked up by roster id after the grant.
  const face = $('#modalBox .freehero .portrait');
  if (face && face.getContext) drawPortrait(face, g, 0);
  $('#modalBox').scrollTop = 0;
}

// ---- choosing a perk ----
// Which perks sit well with which style of fighting: no more than a word of advice.
const PERK_SUITS = { str: ['brute', 'bloodthirsty', 'lionheart', 'ironhide', 'thickskin', 'killer', 'finisher', 'shieldmate', 'testudo', 'longreach'], agi: ['quick', 'guarded', 'ironlungs', 'tireless', 'showy', 'fleet', 'duelist', 'opener', 'twinfury', 'longnet'], skl: ['keen', 'killer', 'guarded', 'disciplined', 'steady', 'duelist', 'quickstudy', 'undershield', 'ironwill'] };
const PERK_KIND = { brute: $t('main.PERK_KIND.brute.attack'), quick: $t('main.PERK_KIND.brute.attack'), keen: $t('main.PERK_KIND.brute.attack'), bloodthirsty: $t('main.PERK_KIND.brute.attack'), lionheart: $t('main.PERK_KIND.brute.attack'), killer: $t('main.PERK_KIND.brute.attack'), ironhide: $t('main.PERK_KIND.ironhide.defence'), guarded: $t('main.PERK_KIND.ironhide.defence'), thickskin: $t('main.PERK_KIND.ironhide.defence'), steady: $t('main.PERK_KIND.steady.spirit'), showy: $t('main.PERK_KIND.showy.the_crowd'), disciplined: $t('main.PERK_KIND.disciplined.training'), tireless: $t('main.PERK_KIND.disciplined.training'), ironlungs: $t('main.PERK_KIND.ironlungs.abilities'),
  duelist: $t('main.PERK_KIND.brute.attack'), shieldmate: $t('main.PERK_KIND.brute.attack'), finisher: $t('main.PERK_KIND.brute.attack'), opener: $t('main.PERK_KIND.ironlungs.abilities'), quickstudy: $t('main.PERK_KIND.ironlungs.abilities'), fleet: $t('main.PERK_KIND.ironhide.defence'), ironwill: $t('main.PERK_KIND.ironhide.defence'), mender: $t('main.PERK_KIND.disciplined.training'), teacher: $t('main.PERK_KIND.disciplined.training'), darling: $t('main.PERK_KIND.showy.the_crowd'),
  testudo: $t('main.PERK_KIND.testudo.his_craft'), undershield: $t('main.PERK_KIND.testudo.his_craft'), longnet: $t('main.PERK_KIND.testudo.his_craft'), longreach: $t('main.PERK_KIND.testudo.his_craft'), twinfury: $t('main.PERK_KIND.testudo.his_craft') };
// What a perk would change for this man, in his own figures: he is weighed as he would walk onto the sand with and without it.
function perkEffect(g, t) {
  const rows = [];
  try {
    // he is weighed as he is, then with the perk put on him for a moment, so that everything else about him is the same
    const a = makeFighter(g, 0, 0, 1), a3 = makeFighter(g, 0, 0, 3), r0 = trainRate(g), t0 = trainTire(g, false), h0 = restGain(g)[0];
    g.traits.push(t);
    let b, b3, r1, t1, h1;
    try { b = makeFighter(g, 0, 0, 1); b3 = makeFighter(g, 0, 0, 3); r1 = trainRate(g); t1 = trainTire(g, false); h1 = restGain(g)[0]; } finally { g.traits.pop(); }
    const add = (lab, x, y, fmt, lowGood) => { if (Math.abs(y - x) > 1e-6) rows.push(`<span class="change"><span>${lab}</span><b>${fmt(x)}</b><i>&rarr;</i><b class="${(y > x) !== !!lowGood ? 'good' : 'bad'}">${fmt(y)}</b></span>`); };
    const pc = v => Math.round(v * 100) + '%', f1 = v => v.toFixed(1);
    add($t('main.perkEffect.damage_per_blow'), a.dmg, b.dmg, f1);
    add($t('main.perkEffect.seconds_between_blows'), a.atkTime, b.atkTime, v => v.toFixed(2), true);
    add($t('main.BAR_NAMES.hp.health'), a.maxHp, b.maxHp, v => Math.round(v));
    add($t('main.perkEffect.armour'), a.armor, b.armor, f1);
    add($t('main.perkEffect.dodge'), a.dodge, b.dodge, pc); add($t('main.perkEffect.block'), a.block, b.block, pc);
    add($t('main.perkEffect.accuracy'), a.acc, b.acc, pc); add($t('main.perkEffect.critical_hit_chance'), a.crit, b.crit, pc);
    add($t('main.perkEffect.critical_hit_damage'), a.critMult, b.critMult, v => '&times;' + v.toFixed(1));
    add($t('main.perkEffect.crowd_appeal'), a.show, b.show, pc);
    add($t('main.perkEffect.charge_fills_at'), a.chargeRate, b.chargeRate, pc);
    add($t('main.perkEffect.training_speed'), r0, r1, pc);
    add($t('main.perkEffect.fatigue_from_a_week_of_training'), t0, t1, f1, true);
    add($t('main.perkEffect.health_from_a_week_of_rest'), h0, h1, v => Math.round(v));
    add($t('main.perkEffect.speed_on_the_sand'), a.speed, b.speed, f1); add($t('main.perkEffect.reach'), a.reach, b.reach, v => Math.round(v));
    add($t('main.perkEffect.stuns_shortened_by'), a.stunRes, b.stunRes, pc); add($t('main.perkEffect.charge_at_the_start'), a.charge, b.charge, v => Math.round(v) + '%');
    if (Math.abs(b.dmg - a.dmg) < 1e-6) add($t('main.perkEffect.damage_when_fighting_beside'), a3.dmg, b3.dmg, f1);
    add($t('main.perkEffect.damage_taken_when_fighting'), 1 - a3.resist, 1 - b3.resist, pc, true);
  } catch (e) { /* the description alone will have to do */ }
  return rows.join('');
}
function perkModal(g) {
  const offer = perkOffer(g), st = styleOf(g), rank = RANKS[g.rank], next = RANKS[g.rank + 1], why = perkRerollBlock(g);
  const cards = offer.map((t, i) => {
    const T = TRAITS[t], armed = ui.perkArm === g.id + ':' + t, suits = st && PERK_SUITS[st].includes(t), fx = perkEffect(g, t);
    return `<button class="perkcard${armed ? ' on' : ''}${T.cls ? ' craft' : ''}" data-act="pickperk" data-v="${g.id}" data-w="${t}" aria-pressed="${armed}" aria-keyshortcuts="${i + 1}">
      <span class="kind">${T.cls ? titleCrest() : ''}${PERK_KIND[t] || $t('main.perkModal.cards.perk')}<span class="k" aria-hidden="true">${i + 1}</span></span>
      <b>${T.name}</b>
      <span class="desc">${T.desc}</span>
      ${fx ? `<span class="fx">${fx}</span>` : `<span class="fx none">${$t('main.perkModal.no_change')}</span>`}
      ${suits ? `<span class="suits">${$t('main.perkModal.cards.ic_suits_his_stat_names_style', { ic: ic(st), STAT_NAMES: STAT_NAMES[st].toLowerCase() })}</span>` : ''}
      <span class="take">${armed ? $t('main.perkModal.confirm', { name: T.name }) : $t('main.perkModal.cards.choose')}</span>
    </button>`;
  }).join('');
  const traits = g.traits.filter(t => TRAITS[t]).map(t => `<span class="chip${TRAITS[t].good ? '' : ' red'}"${tip(TRAITS[t].desc)}>${TRAITS[t].name}</span>`).join('');
  return `<div class="perkbox"><div class="perkbody">
    <div class="perkhead">
      <canvas class="portrait" width="192" height="224" data-portrait="${g.id}" aria-hidden="true"></canvas>
      <div class="perkwho"><h2>${g.name}</h2>
        <div>${$t('main.perkModal.record', { name: CLASSES[g.cls].name, origin: g.origin, wins: g.wins, losses: g.losses })}</div>
        <div>${ratingLine(g)} ${styleMark(g)}</div>
      </div>
      <div class="perkhas">${traits || $t('main.perkModal.no_traits_yet')}</div>
      <div class="perkrank">${titleCrest()}<b>${rank.name}</b>
        ${next ? `${bar('prog', g.xp - rank.xp, next.xp - rank.xp)}${$t('main.perkModal.next', { xp: Math.max(0, Math.round(next.xp - g.xp)), rank: next.name })}` : $t('main.gladDetail.highest_rank')}
      </div>
    </div>
    ${cards ? `<div class="perklead"><h3>${$t('main.gladDetail.choose_a_perk')}</h3>
      ${g.perkPending > 1 ? `<b>${$t('main.perkModal.pending', { count: g.perkPending })}</b>` : ''}
      <span>${$t('main.perkModal.how')}</span></div>
      <div class="perkcards">${cards}</div>` : `<p>${$t('main.perkModal.empty')}</p>`}
    </div><div class="perkfoot">
      <button data-act="close">${$t('main.perkModal.decide_later')} <span class="key">Esc</span></button>
      <span class="perkpurse">${campSign('purse')}${$t('main.perkModal.purse', { n: G.denarii })}</span>
      <span id="perkReason"${why ? ' class="bad"' : ''}>${why || $t('main.perkModal.once')}</span>
      <button data-act="perkreroll" data-v="${g.id}" aria-describedby="perkReason"${why ? ' disabled' : ''}>${$t('main.perkModal.reroll', { n: perkRerollCost(g) })}</button>
    </div>
  </div>`;
}

// Follow a numbered choice even when the cards stack. A fresh offer starts at the top.
function repaintPerks(g) {
  modalQueue[0] = perkModal(g); paintModal(); paintPortraits();
  const card = $('#modalBox .perkcard.on');
  if (card && card.scrollIntoView) {
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'nearest' });
  } else $('#modalBox').scrollTop = 0;
}

// The book of the trade: a page to each part of it, opened at the page for wherever you are standing.
const HELP_TABS = [['basics', $t('main.HELP_TABS.the_week')], ['fighters', $t('main.HELP_TABS.fighters')], ['fights', $t('main.HELP_TABS.the_sand')], ['hands', $t('main.HELP_TABS.your_hands')], ['town', $t('main.HELP_TABS.the_town')], ['province', $t('main.HELP_TABS.the_province')], ['legend', $t('main.HELP_TABS.marks')], ['keys', $t('main.HELP_TABS.keys')], ['fkeys', $t('main.HELP_TABS.fight_keys')]];
// Both books use the same gilt signs as the journal. Only the open page paints its scene.
const GUIDE_ART = {
  basics: ['home', 'ludus'], fighters: ['swords', 'market'], fights: ['arena', 'arena'], hands: ['boot', 'arena'],
  town: ['temple', 'square'], province: ['map', 'fields'], legend: ['eye', 'smith'], keys: ['book', 'chronicle'], fkeys: ['arch', 'arena'],
  trade: ['book', 'ludus'], styles: ['swords', 'arena'], abil: ['boot', 'arena'], traits: ['eye', 'market'], gear: ['purse', 'smith'],
  school: ['home', 'facilities'], arena: ['arena', 'arena'], prov: ['map', 'fields'], house: ['arch', 'chronicle']
};
function guideHead(title, search = '') {
  return `<div class="guidehead">${titleCrest()}<h2>${title}</h2>${search}<button class="primary" data-act="close">${$t('main.helpModal.close')}</button></div>`;
}
function guideTopics(tabs, act, selected) {
  return tabs.map(([k, n]) => `<button class="${act === 'helptab' ? 'qcard ' : ''}${k === selected ? 'on' : ''}" data-act="${act}" data-v="${k}" aria-pressed="${k === selected}">
    <span class="qseal">${campSign(GUIDE_ART[k][0])}</span><b>${n}</b></button>`).join('');
}
function helpModal() {
  if (!HELP_TABS.some(t => t[0] === ui.helpTab)) ui.helpTab = 'basics';
  const sec = (h, body) => `<div class="hsec"><h3>${h}</h3><p>${body}</p></div>`;
  const keys = (title, rows) => `<div class="hsec"><h3>${title}</h3><table class="keys">${rows.map(([k, t]) => `<tr><td><b>${k}</b></td><td>${t}</td></tr>`).join('')}</table></div>`;
  const pages = {
    basics: () => sec($t('main.helpModal.pages.time'), `${$t('main.helpModal.pages.nothing_happens_until_you_end')}`)
      + sec($t('main.helpModal.pages.the_arenas_year'), `${$t('main.helpModal.pages.each_time_your_fame_reaches_a')}`)
      + sec($t('main.helpModal.pages.the_aim'), `${$t('main.helpModal.pages.win_bouts_for_purses_and_fame', { FINAL_FAME })}`)
      + sec($t('main.helpModal.pages.money'), `${$t('main.helpModal.pages.purses_wagers_contracts_and_the')}`)
      + sec($t('main.helpModal.pages.debt_and_heirs'), $t('main.helpModal.pages.when_your_money_falls_below_zero'))
      + sec($t('main.helpModal.pages.where_to_look'), `${$t('main.helpModal.pages.hover_over_anything_to_see_what')}`)
      + sec($t('main.helpModal.pages.saving'), `${$t('main.helpModal.pages.the_game_saves_itself_after')}`),
    fighters: () => sec($t('main.helpModal.pages.three_skills'), `${$t('main.helpModal.pages.strength_hits_harder_and_gives')}`)
      + sec($t('main.helpModal.pages.style'), `${$t('main.helpModal.pages.a_mans_highest_skill_is_his')}`)
      + sec($t('main.PERK_KIND.disciplined.training'), `${$t('main.helpModal.pages.train_a_skill_and_its_bar_fills')}`)
      + sec($t('main.PERK_KIND.ironlungs.abilities'), $t('main.helpModal.pages.each_skill_teaches_an_ability_at'))
      + sec($t('main.helpModal.pages.rank_and_perks'), $t('main.helpModal.pages.fights_give_experience'))
      + sec($t('main.helpModal.pages.morale_wounds_bonds'), $t('main.helpModal.pages.low_morale_makes_a_man_worse_at'))
      + sec($t('main.helpModal.pages.freedom'), $t('main.helpModal.pages.after_eight_victories_you_may')),
    fights: () => sec($t('main.helpModal.pages.before_the_bout'), `${$t('main.helpModal.pages.pick_your_men_place_a_bet_if_you')}`)
      + sec($t('main.helpModal.pages.how_it_ends'), `${$t('main.helpModal.pages.a_man_is_beaten_when_he_goes')}`)
      + sec($t('main.helpModal.pages.the_cloth'), `${$t('main.helpModal.pages.throw_in_the_cloth_makes_your')}`)
      + sec($t('main.PERK_KIND.showy.the_crowd'), $t('main.helpModal.pages.critical_hits_abilities_and_a'))
      + sec($t('main.helpModal.pages.watching'), `${$t('main.helpModal.pages.you_fighting_under_the_sand_and')}`)
      + sec($t('main.helpModal.pages.practice'), `${$t('main.helpModal.pages.on_a_mans_orders_page_you_can')}`)
      + sec($t('main.helpModal.pages.festivals'), `${$t('main.helpModal.pages.some_games_weeks_are_festivals_a')}`),
    hands: () => sec($t('main.helpModal.pages.your_own_man'), `${$t('main.helpModal.pages.on_the_sand_you_fight_as_one_of')}`)
      + sec($t('main.helpModal.pages.the_dome'), `${$t('main.helpModal.pages.a_man_who_begins_a_blow_at_yours')}`)
      + sec($t('main.helpModal.pages.the_charge'), `${$t('main.helpModal.pages.each_fighters_gold_bar_fills')}`)
      + sec($t('main.helpModal.pages.answers'), `${$t('main.helpModal.pages.an_ability_aimed_at_your_man_is')}`),
    town: () => sec($t('main.helpModal.pages.inside_the_walls_and_outside'), `${$t('main.helpModal.pages.the_household_the_ludus_the')}`)
      + sec($t('main.helpModal.pages.the_slave_market'), $t('main.helpModal.pages.buy_men_here_or_sell_your_own'))
      + sec($t('main.helpModal.pages.the_blacksmith'), $t('main.helpModal.pages.each_man_wears_a_weapon_and_five'))
      + sec($t('main.PERK_KIND.disciplined.training'), `${$t('main.helpModal.pages.each_man_rests_trains_one_skill')}`)
      + sec($t('main.helpModal.pages.the_school'), `${$t('main.helpModal.pages.at_the_ludus_press_the_school_to')}`)
      + sec($t('main.TAB_NAMES.facilities.household'), `${$t('main.helpModal.pages.staff_are_paid_by_the_week')}`)
      + sec($t('main.TAB_NAMES.patrons.patrons'), `${$t('main.helpModal.pages.the_magistrate_makes_purses')}`)
      + sec($t('main.helpModal.pages.rival_houses'), $t('main.helpModal.pages.a_feud_grows_when_you_kill_a'))
      + sec($t('main.TAB_NAMES.contracts.contracts'), $t('main.helpModal.pages.paid_work_away_from_the_ludus'))
      + sec($t('main.helpModal.pages.things_that_happen'), $t('main.helpModal.pages.now_and_then_an_event_asks_you')),
    province: () => sec($t('main.helpModal.pages.getting_out'), $t('main.helpModal.pages.the_east_gate_is_always_open_as'))
      + sec($t('main.helpModal.pages.time_on_the_road'), $t('main.helpModal.pages.weeks_pass_as_you_march_every'))
      + sec($t('main.helpModal.pages.places'), $t('main.helpModal.pages.lairs_camps_shrines_ruins_and'))
      + sec($t('main.helpModal.pages.fights_in_the_wild'), $t('main.helpModal.pages.there_is_no_crowd_and_no_mercy'))
      + sec('Home', `${$t('main.helpModal.pages.while_the_arena_is_open_games')}`)
      + sec($t('main.helpModal.pages.the_eagle'), $t('main.helpModal.pages.there_is_an_old_story_in_the')),
    legend: () => `<div class="hsec"><h3>${$t('main.helpModal.pages.styles')}</h3><div class="tri">${$t('main.helpModal.pages.ic_strength_beats_ic2_agility', { ic: ic('str'), ic2: ic('agi'), ic3: ic('skl'), ic4: ic('str') })}</div></div>
      <div class="hsec"><h3>${$t('main.helpModal.pages.grades_of_steel')}</h3><div class="grades">${RARITY.map((r, i) => `<span><span class="rar r${i}">${r}</span> ${MATERIAL[i]}</span>`).join('')}</div></div>
      <div class="hsec"><h3>${$t('main.helpModal.pages.bars')}</h3><div class="legbars">${$t('main.helpModal.pages.bar_health_bar2_fatigue_lower_is', { bar: bar('hp', 7, 10), bar2: bar('fat', 6, 10), bar3: bar('mor', 7, 10), bar4: bar('prog', 5, 10) })}</div></div>
      <div class="hsec"><h3>${$t('main.helpModal.pages.in_a_fight')}</h3><div class="marks">${[['bleed', $t('main.helpModal.pages.bleeding_loses_health_as_he')], ['ham', $t('main.helpModal.pages.hamstrung_slowed_dodges_half_as')], ['arm', $t('main.helpModal.pages.arm_wounded_hits_softer')], ['net', $t('main.helpModal.pages.netted_cannot_dodge_or_block')], ['stun', $t('main.helpModal.pages.stunned_cannot_act')], ['weak', $t('main.helpModal.pages.weakened_hits_softer_for_a_time')], ['open', $t('main.helpModal.pages.exposed_every_blow_on_him_lands')], ['buff', $t('main.helpModal.pages.roused_guarding_hasty_or_in_a')]].map(([k, t]) => `<span><canvas width="14" height="14" data-hmark="${k}"></canvas>${t}</span>`).join('')}</div></div>
      <div class="hsec"><h3>${$t('main.helpModal.pages.on_a_fighters_card')}</h3><p>${$t('main.helpModal.pages.injured_2d_out_until_healed')}</p></div>
      <div class="hsec"><h3>${$t('main.helpModal.pages.on_the_province_map')}</h3><p>${$t('main.helpModal.pages.skulls_beside_a_place_how')}</p></div>`,
    keys: () => keys($t('main.helpModal.pages.everywhere'), [['Tab', $t('main.helpModal.pages.moves_to_the_next_button_enter')], ['H', $t('main.helpModal.pages.this_help')], ['J', $t('main.helpModal.pages.the_journal_your_quests_the')], [typeof escFree === 'function' && !escFree() ? 'Esc' : 'Esc', typeof escFree === 'function' && !escFree() ? $t('main.helpModal.pages.leave_full_screen_the_browser') : $t('main.helpModal.pages.close_a_window')], ['Enter', $t('main.helpModal.pages.close_a_notice')], ['1 to 3', $t('main.helpModal.pages.choose_an_answer_in_an_event')]])
      + keys($t('main.helpModal.pages.at_the_ludus_and_in_town'), [['W A S D', $t('main.helpModal.pages.walk_around_the_town_in_a_place')], [$t('main.helpModal.pages.click_the_picture'), $t('main.helpModal.pages.inside_a_building_walk_to_that')], ['E', $t('main.helpModal.pages.end_the_week')], ['G', $t('main.helpModal.pages.skip_ahead_to_the_next_games_or')], [$t('main.helpModal.pages.up_down'), $t('main.helpModal.pages.move_through_the_list_on_screen')], [$t('main.helpModal.pages.pageup_pagedown'), $t('main.helpModal.pages.turn_the_pages_of_a_long_list')], ['Left, Right', $t('main.helpModal.pages.turn_the_pages_of_a_dossier')], ['1 to 5', $t('main.helpModal.pages.set_the_selected_fighters_work')], ['B', $t('main.helpModal.pages.buy_at_the_market_or_the_smith')], ['Enter', $t('main.helpModal.pages.start_the_fight')]])
      + keys($t('main.helpModal.pages.in_the_province'), [['W A S D', $t('main.helpModal.pages.march_the_column')], ['click', $t('main.helpModal.pages.march_to_that_place_on_the_arena')], ['E', $t('main.helpModal.pages.make_camp')], ['Q', $t('main.helpModal.pages.the_journal_at_its_quests')], ['M', $t('main.helpModal.pages.the_whole_map')], ['R', $t('main.helpModal.pages.set_out_for_home')], ['F', $t('main.helpModal.pages.use_the_landmark_the_column')], ['V', $t('main.helpModal.pages.go_up_to_a_landmark_that_has_a')], ['W A S D', $t('main.helpModal.pages.at_such_a_landmark_walk_about_it')], ['1 2 3', $t('main.helpModal.pages.answer_whoever_is_met_there')]]),
    fkeys: () => keys($t('main.helpModal.pages.in_a_fight_as_your_man'), [['W A S D', $t('main.helpModal.pages.move_him_the_arrow_keys_too')], [$t('main.helpModal.pages.left_click'), $t('main.helpModal.pages.a_blow_at_the_man_he_faces_held')], [$t('main.helpModal.pages.left_button_held_and_the_mouse'), $t('main.helpModal.pages.towards_his_man_a_thrust_may')], [$t('main.helpModal.pages.right_button_held_and_the_mouse'), $t('main.helpModal.pages.when_a_blow_or_an_ability_is')], ['1 to 5', $t('main.helpModal.pages.choose_an_ability_when_his')], ['Q', $t('main.helpModal.pages.hold_the_charge_instead_and_be')], [$t('main.helpModal.pages.tab_or_click_a_foe'), $t('main.helpModal.pages.face_the_next_foe_shift_the_one')]])
      + keys($t('main.helpModal.pages.in_any_fight'), [['P', $t('main.helpModal.pages.pause_space_too_while_you_are')], ['.', $t('main.helpModal.pages.step_a_tenth_of_a_second')], ['[ and ]', $t('main.helpModal.pages.slower_and_faster')], ['L', $t('main.helpModal.pages.the_log_of_the_fight')], [$t('main.helpModal.pages.c_twice'), $t('main.helpModal.pages.throw_in_the_cloth')], ['1 to 9', $t('main.helpModal.pages.when_your_man_is_down_the_man_to')], [$t('main.helpModal.pages.h_or_f1'), $t('main.helpModal.pages.this_help')], ['Esc', $t('main.helpModal.pages.the_menu')], [$t('main.helpModal.pages.click_the_sand'), $t('main.helpModal.pages.skip_an_entrance_an_announcement')]])
  };
  const at = HELP_TABS.findIndex(([k]) => k === ui.helpTab);
  return `<div class="help">${guideHead($t('main.helpModal.how_to_run_a_ludus'))}
    <div class="hbody">
      <div class="helptabs">${guideTopics(HELP_TABS, 'helptab', ui.helpTab)}</div>
      <article class="hpage qdetail" tabindex="0" aria-label="${HELP_TABS[at][1]}">
        ${journalView(GUIDE_ART[ui.helpTab][1], `${at + 1} / ${HELP_TABS.length}`, HELP_TABS[at][1])}
        <div class="guidetext">${pages[ui.helpTab]()}</div>
      </article>
    </div>
    <div class="guidefoot"><button data-act="tutstart"${canBeginTutorial() ? '' : ' disabled'}${tip('steward')}>${$t('main.helpModal.restart_the_tutorial')}</button>
      <button data-act="menucodex">${$t('main.menuModal.encyclopedia')}</button><small>${$t('main.helpModal.left_and_right_turn_the_pages')}</small></div></div>`;
}
function paintHelpMarks() {
  document.querySelectorAll('[data-hmark]').forEach(cv => { const c = cv.getContext('2d'); c.clearRect(0, 0, 14, 14); try { drawMark(c, cv.dataset.hmark, 2, 2, 2); } catch (e) { /* the fight's code is not loaded */ } });
}

// ---------- modal queue ----------

const modalQueue = [];
const isAssignmentReport = html => !!html && html.startsWith('<div class="assignment"');
const isTriumph = html => !!html && html.startsWith('<div class="triumph">');
const isRestart = html => !!html && html.startsWith('<div class="restart">');
function showModal(html) { modalQueue.push(html); if (modalQueue.length === 1) paintModal(true); }
function paintModal(fresh = false) {
  const m = $('#modal'), box = $('#modalBox');
  if (!modalQueue.length) { m.hidden = true; return; }
  upgradeEnd();
  const previous = box.className;
  box.innerHTML = modalQueue[0];
  box.classList.toggle('noticebox', /^<div class="(tnews|leavegames)"/.test(modalQueue[0]));
  $('#modalBox').classList.toggle('reportbox', /^<div class="res[ "]/.test(modalQueue[0]));
  const event = modalQueue[0].startsWith('<div class="ev">');
  $('#modalBox').classList.toggle('evbox', event);
  $('#modalBox').classList.toggle('helpbox', modalQueue[0].startsWith('<div class="help">'));
  $('#modalBox').classList.toggle('freebox', modalQueue[0].startsWith('<div class="freedom"'));
  $('#modalBox').classList.toggle('assignmentbox', isAssignmentReport(modalQueue[0]));
  $('#modalBox').classList.toggle('marketbox', modalQueue[0].startsWith('<div class="marketdialog"'));
  $('#modalBox').classList.toggle('tavernbox', atTable());
  $('#modalBox').classList.toggle('exchangebox', modalQueue[0].startsWith('<div class="exchange'));
  $('#modalBox').classList.toggle('perkwide', modalQueue[0].startsWith('<div class="perkbox">'));
  $('#modalBox').classList.toggle('savebox', modalQueue[0].startsWith('<div class="saves">'));
  $('#modalBox').classList.toggle('menubox', modalQueue[0].startsWith('<div class="menu">'));
  $('#modalBox').classList.toggle('codexbox', modalQueue[0].startsWith('<div class="codex">'));
  $('#modalBox').classList.toggle('questbox', modalQueue[0].startsWith('<div class="quests">'));
  $('#modalBox').classList.toggle('modsbox', modsOpen());
  $('#modalBox').classList.toggle('makerbox', makerOpen());
  const heir = modalQueue[0].startsWith('<div class="inheritance">'), triumph = isTriumph(modalQueue[0]);
  $('#modalBox').classList.toggle('heirbox', heir);
  $('#modalBox').classList.toggle('triumphbox', triumph);
  const restart = isRestart(modalQueue[0]);
  $('#modalBox').classList.toggle('restartbox', restart);
  // Refreshing a panel keeps its place. The next notice starts at its own heading.
  box._fresh = fresh || m.hidden || previous !== box.className;
  if (event || box._fresh) m.scrollTop = box.scrollTop = 0;
  paintHelpMarks();
  m.hidden = false;
  if (heir || triumph || restart || modsOpen() || makerOpen()) {
    const body = $('#modalBox .heirbody, #modalBox .triumphbody, #modalBox .restartbody, #modalBox .modsbody, #modalBox .mkpages, #modalBox .mkask');
    if (body.scrollHeight > body.clientHeight) body.tabIndex = 0;
  }
  // (its pictures are painted once the window is on the page and a result has been fitted into it: a face is fitted to the place it has there)
  if (typeof paintEventArt === 'function') paintEventArt();
  if (typeof paintResultFaces === 'function') paintResultFaces();
  if (heir || isAssignmentReport(modalQueue[0]) || atTable() || atExchange() || atFriend()) paintPortraits($('#modalBox'));
  if (atFriend()) paintMatchFaces();
  if (modalQueue[0].startsWith('<div class="saves">')) paintSaveFaces();
  if (menuOpen()) document.querySelectorAll('#modalBox .mreplays canvas').forEach(cv => cineMiniature(cv, cv.dataset.story));
  if (menuOpen()) document.querySelectorAll('#modalBox .mhero canvas').forEach(cv => {
    const games = sideState(0).games;
    games.air.sky = yardSky(0, 0.68);
    sidePic(cv.getContext('2d'), 'games', cv.width, cv.height, 0, games);
  });
}
function closeModal() {
  if (modalQueue[0]?.startsWith('<div class="saves">')) ui.confirmSlot = null;
  if (journalUp()) ui.dropArm = null;
  if (isRestart(modalQueue[0])) ui.restart = null;
  if (atExchange()) ui.visitTarget = ui.visitCheck = null;
  if (modalQueue[0] && modalQueue[0].startsWith('<div class="perkbox">')) ui.perkArm = null;
  if (isAssignmentReport(modalQueue[0])) { G.reports.shift(); save(); }
  modalQueue.shift(); paintModal(true);
  if (!modalQueue.length && titleScreen) { titleScreen.el.inert = false; titleWrite(true); }      // (a window shut over the main menu: the menu can be reached again, says what is so now, and has the keyboard)
}
const okBtn = (label) => `<div class="row"><button class="primary" data-act="close">${label || $t('main.okBtn.continue')}</button></div>`;

// ---------- rendering ----------

function render() {
  hideTip();
  if (G && !G.field) tabHome();
  // Place the player before renderTabs chooses between the street and the yard for the first frame.
  if (typeof startVillage === 'function') startVillage();
  { const y = $('#yard'); if (y) { if (!y.dataset.home) y.dataset.home = y.dataset.tip; y.dataset.tip = ui.tab !== 'ludus' && PLACE_TIPS[ui.tab] ? PLACE_TIPS[ui.tab] : y.dataset.home; } }      // the picture's tooltip follows the picture
  if (G) SFX.mood({ tense: G.denarii < 0, festive: isGamesDay() });       // the yard's tune darkens in debt, and gains a drum on games weeks
  if (G && typeof arenaHold === 'function') arenaHold();      // fame has reached a greater arena: it is shut from next week (sim.js)
  renderTop(); renderTabs(); renderView(); renderMan(); paintPortraits(); unsavedPaint();
  try { sidePaint(); } catch (e) { console.error(e); }      // the pictures of the bar, now and from now on (and whatever befalls one of them, the screen is written)
  if (!SIDE.raf) SIDE.raf = requestAnimationFrame(sideFrame);
  // a browser may briefly pair a cached page with newer scripts; never let a missing yard stop the game
  if (typeof startYard === 'function') startYard();
  if (typeof renderWilds === 'function') renderWilds();          // the map of the province, when the school is outside the walls
  renderTutor();
  if (ui.dev) renderDev();
  if (typeof cineFirst === 'function') cineFirst();      // the first time he stands at the arena, he is shown it (intro.js)
}

// The bar down the right-hand side: the day's figures and the two buttons that move time on,
// then (from renderTabs) the screens, and at the foot the saves and the small switches.
// The purse and the fame in the bar at the side are seen to move: when either changes, the figure runs from what it was to
// what it is over most of a second. With reduced motion, just show the new figure and its signed change.
const TICK = { den: null, fame: null, key: '', day: 0, raf: 0, tags: {} };
const motionOff = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const tickAt = (t, now) => { const p = clamp((now - t.t0) / 700, 0, 1), e = 1 - Math.pow(1 - p, 3); return Math.round(t.from + (t.to - t.from) * e); };
function tickNum(k, v) {
  const now = performance.now(), key = slot + ':' + (G.dynasty ? G.dynasty.gen : 0), other = TICK.key !== key || G.day < TICK.day, t = TICK[k];
  if (other || !t) {
    TICK.tags[k]?.remove(); delete TICK.tags[k];
    TICK[k] = { from: v, to: v, t0: 0 }; return v;
  }
  if (t.to !== v) {
    const still = motionOff();
    TICK[k] = { from: still ? v : tickAt(t, now), to: v, t0: now };
    tickFloat(k, v - t.to);
    if (!still && !TICK.raf) TICK.raf = requestAnimationFrame(tickRun);
  }
  return tickAt(TICK[k], now);
}
function tickRun() {
  const now = performance.now(); let going = false;
  for (const [k, id] of [['den', 'tkDen'], ['fame', 'tkFame']]) { const t = TICK[k], el = document.getElementById(id); if (!t) continue; const v = tickAt(t, now); if (el && el.textContent !== String(v)) el.textContent = v; if (now - t.t0 < 700) going = true; }
  TICK.raf = going ? requestAnimationFrame(tickRun) : 0;
}
// The bar is replaced after every action. Keep one change per figure outside it, in viewport pixels.
function tickFloat(k, d) {
  if (!d) return;
  const change = (d > 0 ? '+' : '\u2212') + Math.abs(d);
  const text = k === 'den' ? $t('main.feedback.purse', { change }) : $t('main.feedback.fame', { change });
  feedback(text);
  TICK.tags[k]?.remove();
  const at = document.getElementById(k === 'den' ? 'tkDen' : 'tkFame'); if (!at) return;
  const r = at.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top >= innerHeight) return;
  const el = document.createElement('i'); el.className = 'tkf ' + (d > 0 ? 'up' : 'down') + (k === 'fame' ? ' fame' : ''); el.setAttribute('aria-hidden', 'true');
  el.textContent = text; document.body.appendChild(el); TICK.tags[k] = el;
  const { width, height } = el.getBoundingClientRect(), low = innerHeight - height - 6;
  const left = clamp(r.left - width - 24, 6, innerWidth - width - 6);
  let top = clamp(r.top + (r.height - height) / 2, 6, low);
  const other = TICK.tags[k === 'den' ? 'fame' : 'den']?.getBoundingClientRect();
  if (other && top < other.bottom + 4 && top + height > other.top - 4 && left < other.right && left + width > other.left) {
    top = other.bottom + 4 <= low ? other.bottom + 4 : Math.max(6, other.top - height - 4);
  }
  el.style.left = Math.round(left) + 'px'; el.style.top = Math.round(top) + 'px';
  setTimeout(() => { el.remove(); if (TICK.tags[k] === el) delete TICK.tags[k]; }, 1500);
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
// Each readout has a stable name for the keyboard and reports the settled figure while the digits count up.
function sideStat(kind, label, hint, figure, caption, extra = '') {
  return `<div class="stat ${kind}" id="side-${kind}" role="img" tabindex="0" aria-label="${esc(label)}"${tip(hint)}${extra}>
    ${sidePicAt(kind)}<b>${ic(kind === 'purse' ? 'coin' : kind)}${figure}</b><span>${caption}</span></div>`;
}
function renderTop() {
  const t = tier(), base = TIERS[t].fame, next = TIERS[t + 1] ? TIERS[t + 1].fame : FINAL_FAME;
  const shown = { den: tickNum('den', G.denarii), fame: tickNum('fame', G.fame) }; TICK.key = slot + ':' + (G.dynasty ? G.dynasty.gen : 0); TICK.day = G.day;
  const week = $t('main.assignment.week', { n: G.day }), season = SEASONS[seasonNo(G.day)];
  const income = stipend(), costs = upkeep(), net = income - costs;
  const balance = $t('main.renderTop.v_net_a_week', { v: net >= 0 ? '+' : '', net });
  const budget = $t('main.sidebar.budget', { income, costs });
  const fame = $t('main.sidebar.fame', { n: G.fame, next, arena: TIERS[t].name });
  const progress = clamp((G.fame - base) / (next - base), 0, 1);
  const dg = daysToGames(), shut = arenaShut();
  const games = dg === 0 ? $t('main.gladDetail.pages.this_week') : dg === 1 ? $t('main.sidebar.one') : $t('main.sidebar.weeks', { n: dg });
  const caption = shut ? $t('main.renderTop.arena_shut_next_games') : dg ? $t('main.renderTop.next_games') : $t('main.sidebar.games');
  const guided = G.tut && G.tut.on && G.tut.step >= TUT.games;
  const skip = dg > 1 || (guided && dg === 1);
  const why = skip ? 'skip' : dg ? $t('main.sidebar.lastWeek') : $t('main.sidebar.already');
  const large = (a, b) => Math.max(String(a).length, String(b).length) > 6 ? ' class="compact"' : '';
  $('#topbar').innerHTML = `
    <h1 class="title">${$t('main.renderTop.ludus_magnus_v', { v: G.dynasty.gen > 1 ? ` <small${tip('dynasty')}>${$t('main.renderTop.ordinal_generation', { ordinal: ordinal(G.dynasty.gen) })}</small>` : '' })}</h1>
    <button class="primary" data-act="endday"${tip('endday')}>${$t('main.renderTop.end_week_e')}</button>
    ${sideStat('day', `${week}, ${season}`, 'day', week, season)}
    ${sideStat('purse', $t('main.sidebar.purse', { n: G.denarii, balance, budget }), budget + '\n' + TIPS.denarii,
      `<span id="tkDen"${large(G.denarii, shown.den)}>${shown.den}</span>`, balance, ` data-balance="${net < 0 ? 'loss' : net > 0 ? 'gain' : 'even'}"${G.denarii < 0 ? ' data-debt' : ''}`)}
    ${sideStat('fame', fame, 'fame', `<span id="tkFame"${large(G.fame, shown.fame)}>${shown.fame}</span><small>/${next}</small>`,
      TIERS[t].name, ` style="--fame:${Math.round(progress * 100)}%"`)}
    ${sideStat('games', `${caption}, ${games}`, 'games', games, caption, shut ? ' data-shut' : dg ? '' : ' data-today')}
    ${gamesBeforeMarket(dg) ? `<button data-act="skipdays"${tip(why)}${skip ? '' : ' disabled'}>${$t('main.renderTop.to_the_games')}${skip ? '<span class="key">G</span>' : ''}</button>` : ''}`;

  $('#sidefoot').innerHTML = `<button class="wide half" data-act="journal"${tip($t('main.renderTop.the_journal_your_quests_the'))}>${$t('main.renderTop.journal_j')}</button>
    <button class="wide half" data-act="menu"${tip($t('main.renderTop.settings_saves_the_encyclopedia'))}>${$t('main.sidebar.menu')}${escFree() ? ' <span class="key">Esc</span>' : ''}</button>
    <button class="wide half" data-act="help"${tip($t('main.renderTop.help_how_the_game_works_and_the'))}>${$t('main.renderTop.help')}<span class="key">H</span></button>
    <button class="wide half" data-act="saves"${tip('saves')}>${$t('main.renderTop.saves')}</button>
    ${canFull() ? `<button class="wide" data-act="fullscreen"${tip($t('main.renderTop.turns_full_screen_on_or_off_esc'))}>${isFull() ? $t('main.renderTop.leave_full_screen') : $t('main.renderTop.full_screen')}</button>` : ''}
    ${volSlider('sound')}${volSlider('music')}`;
}
// A slider for how loud: the sound of the whole game, or the music within it. (See the 'input' listener, and SFX in sfx.js.)
const volWord = v => v > 0 ? String(v) : 'off';
function volSlider(kind) {
  const v = kind === 'music' ? SFX.musicVolume : SFX.volume, name = kind === 'music' ? $t('main.volSlider.name.music') : $t('main.volSlider.name.sound');
  return `<label class="vol${v ? '' : ' off'}"${tip(kind)}><span>${name}</span><input type="range" min="0" max="100" step="5" value="${v}" data-vol="${kind}" style="--level:${v}%" aria-label="${$t('main.volSlider.name_how_loud', { name })}" aria-valuetext="${v ? $t('main.volSlider.v_in_100', { v }) : 'off'}"><b class="num">${volWord(v)}</b></label>`;
}
function setVol(kind, v, from) {
  if (kind === 'music') SFX.setMusicVolume(v); else SFX.setVolume(v);
  const now = kind === 'music' ? SFX.musicVolume : SFX.volume;
  for (const el of document.querySelectorAll(`input[data-vol="${kind}"]`)) {      // every slider for it on the screen says the same: the side bar's, and the one under Settings
    if (el !== from) el.value = now;
    el.style.setProperty('--level', now + '%');
    el.setAttribute('aria-valuetext', now ? $t('main.setVol.now_in_100', { now }) : 'off');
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
const onStreet = () => !!(G && !G.field && typeof vil !== 'undefined' && !vil.inside && !vil.out);
function sceneFit() {
  const app = $('#app'); if (!app || !G || typeof vil === 'undefined') return;
  const street = onStreet();
  if ((ui.shown === 'street') !== street) {
    renderTabs(); renderView(); paintPortraits(); renderTutor();
  }
  if (street) {
    const to = villageDestination();
    if (to !== ui.walkingTo) {
      ui.walkingTo = to;
      for (const b of app.querySelectorAll('#view [data-act="goto"]')) {
        if (b.dataset.v === to) b.setAttribute('aria-current', 'location');
        else b.removeAttribute('aria-current');
      }
    }
  }
}
function renderTabs() {
  const app = $('#app');
  const street = onStreet(), out = !street && typeof vil !== 'undefined' && !!vil.out;
  app.classList.toggle('street', street);
  const labels = typeof vil !== 'undefined' && vil.inside === 'ludus' ? `<button data-act="yardlabels">${ui.yardLabels ? $t('main.renderTabs.labels.hide_labels') : $t('main.renderTabs.labels.show_labels')}</button>` : '';
  const h = street || (G && G.field) ? '' : labels + `<button class="leave" data-act="goto" data-v="${out ? 'gate' : 'street'}"${tip(out ? $t('main.renderTabs.h.walks_out_of_what_by_the_foot_of', { what: outPlace(vil.out).what }) : $t('main.renderTabs.h.walks_out_into_the_street_where'))}>${$t('main.renderTabs.h.leave')}</button>`;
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
    b.style.left = Math.round((r.right - ox) / z - ix - b.offsetWidth - gap) + 'px';
    // An errand usually stands at the bottom right. Keep the way out above it for the whole visit.
    const above = id === 'landOut' && typeof landOn === 'function' && landOn() && (landOn().encounter || (!roomOn() && landSpots().some(s => s.id === 'errand')));
    b.style.top = Math.round(above ? (r.top - oy) / z - iy + gap : (r.bottom - oy) / z - iy - b.offsetHeight - gap) + 'px'; b.style.visibility = '';
  }
}
// Called by the village when the lanista steps onto a doorstep.
function villageEnter(key) { if (ui.tab === key) return; ui.tab = key; SFX.ui('door'); render(); }
// The screens of the arena, the temple, the record house and the tavern are to be had only in them. Wherever else he
// is, the school is his home tab. The street has its own view over it. And if the screen has
// been changed under him while he was in one of them (another campaign opened), he is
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

// The street has its own page. A button gives the same walking order as a click on the map.
function viewStreet() {
  const marks = villageMarks(), folk = fountainFolk(), net = stipend() - upkeep(), dm = daysToMarket(), dg = daysToGames();
  const fit = G.roster.filter(canFight).length, free = Math.max(0, capacity() - G.roster.length);
  const waiting = G.hires.filter(h => !AWAY_POSTS.includes(h.role)).length;
  const signs = { facilities: 'home', ludus: 'swords', contracts: 'purse', arena: 'arena', patrons: 'temple', chronicle: 'book', gate: 'arch' };
  const icons = {
    market: 'M4 3h16l3 7q-2 4-5.5 1-2.5 3-5.5 0-3 3-5.5 0Q3 14 1 10Zm0 11h2v3h12v-3h2v7H4Z',
    smith: 'M1 7h8V5h14v4l-5 2q-4 1-3 5l4 2v2H5v-2l4-2v-4Q3 12 1 7Z',
    rivals: 'M2 2h9v12l-4.5-3L2 14Zm11 3h9v12l-4.5-3-4.5 3ZM5 14h3v8H5Zm11 3h3v5h-3Z',
  };
  const notes = {
    facilities: waiting ? $t('main.viewStreet.notes.hiring_hall_waiting_seeking_work', { waiting }) : $t('main.viewStreet.notes.staff_food_and_accounts'),
    ludus: $t('main.viewStreet.notes.training_fit_fit_to_fight', { fit }),
    market: $t('main.viewStreet.notes.length_for_sale_free_free_cell_v', { length: G.market.length, free, v: free === 1 ? '' : 's' }),
    smith: $t('main.viewStreet.notes.gear_length_for_sale', { length: G.smith.stock.length }),
    contracts: $t('main.viewStreet.notes.paid_work_length_offer_v', { length: G.contracts.length, v: G.contracts.length === 1 ? '' : 's' }),
    arena: arenaShut() ? $t('main.viewStreet.notes.closed_for_building') : dg ? $t('main.viewStreet.notes.games_in_dg_week_v', { dg, v: dg === 1 ? '' : 's' }) : $t('main.devPanel.games_this_week'),
    patrons: $t('main.viewStreet.notes.favour_gifts_and_the_shrine'),
    chronicle: $t('main.viewStreet.notes.records_wins_won_losses_lost', { wins: G.tally.wins, losses: G.tally.losses }),
    rivals: $t('main.viewStreet.notes.rival_houses_ordinal_of_v', { ordinal: ordinal(G.houses.filter(h => h.prestige > G.fame).length + 1), v: G.houses.length + 1 }),
    gate: gateOpen() ? $t('main.viewStreet.notes.march_into_the_province') : $t('main.viewStreet.notes.local_roads_until_the_first'),
  };
  const door = key => {
    const sign = icons[key] ? `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="${icons[key]}"/></svg>` : campSign(signs[key]);
    const mark = marks[key], name = key === 'gate' ? $t('main.viewStreet.door.east_gate') : TAB_NAMES[key];
    return `<button class="walk" data-act="goto" data-v="${key}"${tip(key === 'gate' ? notes.gate : PLACE_INFO[key] + '\n' + villageStatus(key))}>
      <span class="seal">${sign}</span><span><b>${name}</b><small>${notes[key]}</small></span>
      ${mark ? `<strong>${mark === '!' ? $t('main.viewStreet.door.new') : mark}</strong>` : ''}</button>`;
  };
  const visitors = folk.map(({ q, owed }, i) => `<button class="visitor" data-act="goto" data-v="giver${i}"><b>${esc(q.giver.name)}</b><span>${owed ? $t('main.viewStreet.visitors.collect_payment') : $t('main.viewStreet.visitors.hear_offer')}</span></button>`).join('');
  return `<div class="fill one"><div><div class="pane" data-pane="street"><div class="streetguide">
    <section><h2>${$t('main.viewStreet.the_village')}</h2>${PLACES.map(p => door(p.key)).join('')}</section>
    <section><h2>${$t('main.viewStreet.beyond_the_walls')}</h2>${OUT_PLACES.map(p => door(p.key)).join('')}${door('gate')}</section>
    <section class="townweek"><h2>${$t('main.viewStreet.week_day_seasons', { day: G.day, SEASONS: SEASONS[seasonNo(G.day)] })}</h2>
      <div class="townfigures">
        <div>${$t('main.viewStreet.fit_to_fight_fit_of_length', { fit, length: G.roster.length })}</div>
        <div>${$t('main.viewStreet.market_day_v', { v: dm ? $t('main.viewStreet.in_dm_week_v', { dm, v: dm === 1 ? '' : 's' }) : $t('main.calendar.this_week') })}</div>
        <div${tip('denarii')}>${$t('main.viewStreet.weekly_balance')} <b class="${net < 0 ? 'bad' : 'good'}">${$t('main.viewStreet.v_net_denarii', { v: net > 0 ? '+' : '', net })}</b></div>
      </div>
      <h3>${$t('main.viewStreet.at_the_fountain')}</h3>${visitors || `<p>${$t('main.viewStreet.no_one_is_waiting_for_you')}</p>`}
    </section>
  </div></div></div></div>`;
}


// The view is rebuilt after every action, so each scrolling pane is put back where the player left it.
function renderView() {
  const v = { ludus: viewLudus, arena: viewArena, contracts: viewContracts, market: viewMarket, smith: viewSmith, rivals: viewRivals, facilities: viewFacilities, patrons: viewPatrons, chronicle: viewChronicle }[ui.tab];
  const el = $('#view'), keep = {}, page = onStreet() ? 'street' : ui.tab;
  if (ui.shown !== page) {
    if (ui.shown === 'patrons') ui.petSel = ui.petArm = null;
    if (ui.shown === 'rivals') { ui.dealArm = ui.visitArm = null; ui.houseNews = false; }
    ui.stakeArm = null; ui.watchArm = false; ui.marketReceipt = null;
    if (page === 'contracts') ui.cside = 'offers';
    ui.sellArm = ui.fireArm = ui.forgetArm = null;
    if (page !== 'street') { ui.school = page === 'ludus' && !!ui.schoolNext; ui.schoolNext = false; }
  }
  // A second press only confirms while the same fighter and action are still in view.
  if (page === 'ludus' && !manOpen()) {
    if (!ui.school) ui.fireArm = null;
    if (ui.school || ui.dtab !== 'orders' || ui.sellArm !== ui.sel) ui.sellArm = null;
    if (ui.school || ui.dtab !== 'stats' || (ui.forgetArm && !ui.forgetArm.startsWith(ui.sel + ':'))) ui.forgetArm = null;
  }
  if (ui.shown === page) el.querySelectorAll('[data-pane]').forEach(p => { keep[p.dataset.pane] = p.scrollTop; });
  ui.walkingTo = null;
  el.innerHTML = page === 'street' ? viewStreet() : v();
  pageFit(el);
  el.querySelectorAll('[data-pane]').forEach(p => { if (keep[p.dataset.pane]) p.scrollTop = keep[p.dataset.pane]; });
  ui.shown = page;
}

// ---------- lists and what is chosen in them ----------

// One line of a list. Clicking it makes it the chosen one for that list (ui[key]).
const lrow = (key, id, inner, cls) => `<div class="lrow ${ui[key] === id ? 'sel' : ''} ${cls || ''}" data-act="rowsel" data-v="${key}" data-w="${id}">${inner}</div>`;
const prow = inner => `<div class="lrow" style="cursor:var(--cur)">${inner}</div>`;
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
function feedback(detail) { document.dispatchEvent(new CustomEvent('feedback', { detail })); }
function pgBar(l, pg, n) {
  if (l._pgbar) l._pgbar.remove();
  const k = l.dataset.pg, b = document.createElement('div');
  const title = $t('main.pgBar.pages_of_v', { v: l.dataset.pgName || $t('main.pgBar.the_list') });
  const page = $t('main.pgBar.page', { page: pg + 1, total: n });
  // The first bar reserves its height while the rows are being fitted.
  const rows = l._pages && l._pages[pg];
  const range = rows ? $t('main.pgBar.range', { start: rows[0] + 1, end: rows[1], count: l._items.length }) : '';
  b.className = 'pager pgbar'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', title);
  b.style.setProperty('--progress', (pg + 1) / n * 100 + '%');
  b._summary = [title, page, range].join('. ');
  const turn = (d, key, disabled, hint, label) => `<button class="mini" data-act="pgturn" data-v="${esc(k)}" data-w="${d}"${disabled ? ' disabled' : tip(hint)} aria-label="${esc(label)}" aria-keyshortcuts="${key}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d < 0 ? 'M11 2 5 8l6 6' : 'M5 2l6 6-6 6'}"/></svg></button>`;
  b.innerHTML = turn(-1, 'PageUp', pg === 0, $t('main.pgBar.the_page_before_key_pageup'), $t('main.pgBar.the_page_before'))
    + `<span>${esc(page)} <small>${esc(range)}</small></span>`
    + turn(1, 'PageDown', pg === n - 1, $t('main.pgBar.the_next_page_key_pagedown'), $t('main.pgBar.the_next_page'));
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
    if (l.id === 'codexList') { l._pages = codexRanges(l, it); break; }
    const n = pgMost(p, l, it, 0, least);
    if (n >= it.length) { l._pgbar.remove(); l._pgbar = null; continue; }
    l._pages = [[0, n]];
    if (pgFits(p)) break;
  }
  // then the pages after it, with the others as they stand
  for (const l of lists) {
    if (!l._pages) continue;
    const it = l._items;
    if (l._pages.length === 1) {
      const first = l._pages[0][1], tight = (pgShow(l, it, 0, first), !pgFits(p));      // (a pane with no room even for the fewest rows keeps that many to a page)
      for (let s = first; s < it.length;) { const n = pgMost(p, l, it, s, tight ? first : 1); l._pages.push([s, s + n]); s += n; }
    }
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
  const active = document.activeElement;
  if (!l && top) {
    const paged = [...top.querySelectorAll('[data-pg]')].filter(x => x._pages && x.getClientRects().length && !x.closest('[inert]'));
    l = paged.find(x => x.contains(active) || x._pgbar?.contains(active)) || paged.find(x => x.querySelector('.sel, [aria-current="true"]')) || paged[0];
  }
  if (!l || !l._pages) return false;
  const k = l.dataset.pg, to = clamp((ui.pg[k] || 0) + d, 0, l._pages.length - 1);
  if (to === ui.pg[k]) return true;
  const byKey = l._pgbar?.contains(active) ? active.dataset.w : active && l.contains?.(active) ? d : null;
  ui.pg[k] = to;
  pagePane(pgPane(l));
  paintPortraits(pgPane(l));      // (the rows turned to were put away when the screen was painted, and a face or a piece is fitted to the place it has: dotFit in art.js)
  if (l._pgbar) {
    if (byKey) {
      const next = l._pgbar.querySelector(`[data-w="${byKey}"]:not(:disabled)`) || l._pgbar.querySelector('button:not(:disabled)');
      if (next) { next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' }); }
    }
    feedback(l._pgbar._summary);
  }
  return true;
}

// His style as a small mark: the icon of his highest skill, with what it beats and loses to in the tooltip.
const STYLE_LOSES = { str: 'skl', agi: 'str', skl: 'agi' };
function styleMark(g) {
  const st = styleOf(g);
  return st ? `<span class="stylemark"${tip($t('main.styleMark.stat_names_style_beats_stat', { STAT_NAMES: STAT_NAMES[st], STAT_NAMES2: STAT_NAMES[STYLE_BEATS[st]], STAT_NAMES3: STAT_NAMES[STYLE_LOSES[st]] }))}>${ic(st)}</span>`
    : `<span class="stylemark none"${tip($t('main.styleMark.no_style_his_two_highest_skills'))}>&ndash;</span>`;
}
// How his style stands against one opponent's: up, down, or nothing.
function edgeMark(g, foe) {
  const e = styleEdge(styleOf(g), styleOf(foe));
  return e > 1 ? ` <b class="good" role="img" aria-label="${$t('main.edgeMark.his_style_beats_this_man')}" title="${$t('main.edgeMark.his_style_beats_this_man')}">&#9650;</b>` : e < 1 ? ` <b class="bad" role="img" aria-label="${$t('main.edgeMark.this_mans_style_beats_his')}" title="${$t('main.edgeMark.this_mans_style_beats_his')}">&#9660;</b>` : '';
}
const ratingLine = (g, hide) => `<span${tip('rating')}>${$t('main.ratingLine.power_rating_potential_v', { rating: rating(g), v: hide ? '?' : potential(g) })}</span>`;

// What is to be known of a man at a glance, as small plates. (short: for his row in the list, which has room for
// a word after his record: each plate is the short form there, and says the rest when it is pointed at.)
function statusChips(g, short) {
  let s = '';
  if (g.away) s += `<span class="chip gold"${tip('away')}>${$t('main.statusChips.away_daysleft_d', { daysLeft: daysLeft(jobOf(g)) })}</span>`;
  if (g.quest && QUESTS[g.quest.id]) s += short ? `<span class="chip gold"${tip('quest')}>${$t('main.statusChips.journey')}</span>${journeyGo(g)}` : `<span class="chip gold"${tip('quest')}>${$t('main.statusChips.journey_promised')}</span>${journeyGo(g)}`;
  if (g.wish) s += `<span class="chip red"${tip('vow')}>${$t('main.statusChips.vow')}</span>`;
  if (g.perkPending > 0) s += `<span class="chip gold"${tip('perk')}>${short ? $t('main.perkModal.cards.perk') : $t('main.statusChips.perk_to_choose')}</span>`;
  if (g.injury > 0) s += `<span class="chip red"${tip('injured')}>${short ? $t('main.statusChips.hurt') : $t('main.statusChips.injured')} ${g.injury}d</span>`;
  if (g.fatigue > 75) s += `<span class="chip red"${tip('exhausted')}>${short ? $t('main.statusChips.spent') : $t('main.statusChips.exhausted')}</span>`;
  if (g.foughtDay === G.day) s += `<span class="chip"${tip('fought')}>${short ? $t('main.statusChips.fought') : $t('main.statusChips.fought_this_week')}</span>`;
  if (canFree(g)) s += `<span class="chip gold"${tip('veteran')}>${$t('main.statusChips.veteran')}</span>`;
  return s;
}

// This week's work for one man, as six orders and the doctore's. (keys: said of the row in the list, where 1 to 5 press them.)
function workButtons(g, keys) {
  // a button that cannot be used stays hoverable so its tooltip can say why
  const actBtn = ([k, label, what], i) => {
    const why = actBlock(g, k), on = g.activity === k && g.injury <= 0;
    return `<button class="${on ? 'on' : ''} ${why ? 'off' : ''} ${g.auto && g.activity === k ? 'byauto' : ''}" data-act="activity" data-v="${g.id}" data-w="${k}" aria-label="${label}" aria-pressed="${on}"${tip(why || `${what}${keys && i < 5 ? $t('main.workButtons.actBtn.key_v_for_whoever_is_chosen', { v: i + 1 }) : ''}`)}>${actLabel(k, label)}</button>`;
  };
  const noDoc = !staffLvl('doctore');
  const autoBtn = `<button class="${g.auto ? 'on' : ''} ${noDoc ? 'off' : ''}" data-act="actauto" data-v="${g.id}" aria-pressed="${!!g.auto}"${tip(noDoc ? $t('main.workButtons.autoBtn.auto_needs_a_doctore_hire_one_at') : $t('main.workButtons.autoBtn.a_for_auto_the_doctore_sets_his', { v: g.auto ? $t('main.workButtons.autoBtn.today_the_doctore_has_him_v', { v: g.activity === 'rest' ? $t('main.workButtons.autoBtn.resting') : g.activity === 'spar' ? $t('main.workButtons.autoBtn.sparring') : g.activity === 'teach' ? $t('main.workButtons.autoBtn.teaching') : $t('main.workButtons.autoBtn.at_stat_names', { STAT_NAMES: STAT_NAMES[g.activity].toLowerCase() }) }) : '' }))}>${$t('main.ACT_BUTTONS.auto')}</button>`;
  return `<div class="acts mini">${ACT_BUTTONS.map(actBtn).join('')}${autoBtn}</div>`;
}
// One fighter per row. Keep the rank and the exact drill figures in the tip on his record.
function gladCard(g) {
  const J = jobOf(g);
  const work = J ? `<div class="awaynote">${$t('main.gladCard.work.away_jobtitle_back_backwhen', { jobTitle: jobTitle(J), backWhen: backWhen(J) })}</div>` : workButtons(g, true);
  const skills = STATS.map(s => `${STAT_NAMES[s]} ${g.stats[s]}${trains(g, s) ? $t('main.gladCard.skills.in_training') : ''}`).join(' · ');
  const record = `${RANKS[g.rank].name} · ${skills}\n${TIPS.rating}`;
  return `<div class="lrow grow-row lud ${ui.sel === g.id ? 'sel' : ''} ${J ? 'away' : ''}" data-act="sel" data-v="${g.id}"${canTrainHere(g) ? ' data-trainable' : ''}>
    <canvas width="48" height="56" data-portrait="${g.id}"></canvas>
    <div class="grow"><span class="t" data-fighter-tip="${g.id}">${g.name} <small class="inl">${CLASSES[g.cls].name}</small></span>
      <div class="l2"><span class="record"${tip(record)}>${$t('main.gladCard.power_rating_wins_w_losses_l', { rating: rating(g), wins: g.wins, losses: g.losses })}</span>${statusChips(g, true)}</div></div>
    <div class="gauges"><div${tip(`Health ${Math.round(g.hp)} of ${maxHp(g)}.\n${TIPS.health}`)}>${bar('hp', g.hp, maxHp(g))}</div><div${tip($t('main.gladCard.fatigue_fatigue_of_100_fatigue2', { fatigue: Math.round(g.fatigue), fatigue2: TIPS.fatigue }))}>${bar('fat', g.fatigue, 100)}</div><div${tip($t('main.gladCard.morale_morale_of_100_morale2', { morale: Math.round(g.morale), morale2: TIPS.morale }))}>${bar('mor', g.morale, 100)}</div></div>
    ${work}
  </div>`;
}

// What this week holds for him, in a sentence or two: what his work will do and when it will pay.
function todayNote(g) {
  const J = jobOf(g);
  if (J) return `Away: ${jobTitle(J).toLowerCase()}, back ${backWhen(J)}.`;
  const [heal, shed] = restGain(g), need = Math.max(Math.ceil((maxHp(g) - g.hp) / heal), Math.ceil(g.fatigue / shed));
  const mend = need <= 0 ? $t('main.todayNote.mend.he_is_whole_and_fresh') : $t('main.todayNote.mend.whole_and_fresh_in_need_week_v', { need, v: need === 1 ? '' : 's' });
  if (g.injury > 0) return `${$t('main.todayNote.injured_he_can_only_rest_injury', { injury: g.injury, v: g.injury === 1 ? '' : 's' })}`;
  const tired = G.autoRest && g.fatigue > 75;
  if (g.activity === 'rest' || tired) {
    return `${$t('main.todayNote.v_each_week_gives_back_heal', { v: tired ? $t('main.todayNote.too_tired_to_train_so_he_rests') : $t('main.todayNote.resting'), heal: Math.round(heal), shed, v2: need <= 0 && !tired ? `<span class="bad">${$t('main.todayNote.rest_is_wasted_on_him_this_week')}</span>` : mend })}`;
  }
  const byDoc = g.auto ? ` <span class="dim">${$t('main.todayNote.byDoc.the_doctores_choice')}</span>` : '';
  if (g.activity === 'teach') {
    const pupils = G.roster.filter(o => o !== g && !o.away && o.injury <= 0 && STATS.includes(o.activity) && g.stats[o.activity] >= o.stats[o.activity] + 2);
    return `${$t('main.todayNote.teaching_bydoc_v_he_barely_tires', { byDoc, v: pupils.length ? $t('main.todayNote.namesof_v_v2_faster_for_it', { namesOf: namesOf(pupils), v: pupils.length === 1 ? $t('main.todayNote.learns') : $t('main.todayNote.learn'), v2: Math.round((0.2 + 0.05 * g.rank) * 100) }) : `<span class="bad">${$t('main.todayNote.nobody_is_training_a_skill_he_is')}</span>` })}`;
  }
  const spar = g.activity === 'spar', sb = spar ? sparBonus(g) : 1, rate = trainRate(g) * sb, tire = trainTire(g, spar);
  const days = s => g.stats[s] >= STAT_CAP ? 0 : Math.max(1, Math.ceil((needProg(g.stats[s]) - g.prog[s]) / (rate * g.pot[s] * (spar ? 0.32 : 1) * (1 + teachBonus(g, s)))));
  const gains = (spar ? STATS : [g.activity]).map(s => { const d = days(s); return d ? $t('main.todayNote.gains.stat_names_v_in_d_week_v2', { STAT_NAMES: STAT_NAMES[s], v: g.stats[s] + 1, d, v2: d === 1 ? '' : 's' }) : $t('main.todayNote.gains.stat_names_can_go_no_higher', { STAT_NAMES: STAT_NAMES[s] }); }).join(', ');
  const left = Math.max(0, Math.ceil((75 - g.fatigue) / tire));
  const warn = g.fatigue > 75 ? `<span class="bad">${$t('main.todayNote.warn.he_is_exhausted_and_may_be')}</span>` : left <= 1 ? `<span class="bad">${$t('main.todayNote.warn.exhausted_after_this_week')}</span>` : $t('main.todayNote.warn.exhausted_in_left_weeks_at_this', { left });
  const tb = spar ? 0 : teachBonus(g, g.activity), bc = Math.round(breakChance(g) * 100);
  const extra = (tb ? ` <span class="good">${$t('main.todayNote.extra.taught_v', { v: Math.round(tb * 100) })}</span>` : '') + (spar ? (sb > 1 ? ` <span class="good">${$t('main.todayNote.extra.a_stronger_partner_15')}</span>` : sb < 1 ? ` <span class="bad">${$t('main.todayNote.extra.nobody_to_spar_with_15_less')}</span>` : '') : '')
    + (bc ? ` <span class="dim"${tip($t('main.todayNote.extra.a_man_with_good_morale_sometimes'))}>${$t('main.todayNote.extra.bc_chance_of_a_great_week', { bc })}</span>` : '');
  return `<b>${spar ? $t('main.todayNote.sparring') : $t('main.todayNote.drilling') + STAT_NAMES[g.activity].toLowerCase() + '.'}</b>${byDoc} ${gains}. ${warn}${extra}`;
}

// The school at a glance, and one order for everybody.
const RSORTS = [['cells', $t('main.RSORTS.by_arrival')], ['power', $t('main.RSORTS.by_power')], ['ready', $t('main.RSORTS.by_readiness')]];
function rosterSorted() {
  const r = [...G.roster], fit = g => (canFight(g) ? 2 : g.away ? 0 : 1) + g.hp / maxHp(g) - g.fatigue / 200;
  if (ui.rsort === 'power') r.sort((a, b) => rating(b) - rating(a));
  else if (ui.rsort === 'ready') r.sort((a, b) => fit(b) - fit(a));
  return r;
}
function schoolBar(flip) {
  const here = G.roster.filter(g => !g.away), fit = G.roster.filter(canFight).length, hurt = G.roster.filter(g => g.injury > 0).length, away = G.roster.length - here.length;
  const spent = here.filter(g => g.injury <= 0 && g.fatigue > 75).length, idle = here.filter(g => g.injury <= 0 && g.activity === 'rest' && g.hp >= maxHp(g) && g.fatigue <= 0).length;
  const bit = (n, word, cls, t) => n ? `<span class="${cls}"${tip(t)}><b class="num">${n}</b> ${word}</span>` : '';
  const all = ACT_BUTTONS.filter(([k]) => k !== 'teach').map(([k, label]) => {
    const off = k === 'spar' && !staffLvl('doctore');
    return `<button class="${off ? 'off' : ''}" data-act="actall" data-w="${k}" aria-label="${label}"${tip(off ? $t('main.actBlock.sparring_needs_a_doctore_hire') : $t('main.schoolBar.all.set_every_man_who_is_here_and', { label: label.toLowerCase() }))}>${actLabel(k, label)}</button>`;
  }).join('') + `<button class="${staffLvl('doctore') ? '' : 'off'}" data-act="actall" data-w="auto"${tip(staffLvl('doctore') ? $t('main.schoolBar.all.a_for_auto_the_doctore_sets_the') : $t('main.workButtons.autoBtn.auto_needs_a_doctore_hire_one_at'))}>${$t('main.ACT_BUTTONS.auto')}</button>`;
  return `<div class="schoolbar schoolhead">
    <h2>${$t('main.schoolBar.gladiators_length_of_capacity', { length: G.roster.length, capacity: capacity() })}</h2>
    <div class="tally">${bit(fit, $t('main.schoolBar.fit_to_fight'), 'good', $t('main.schoolBar.uninjured_here_and_not_yet')) || `<span class="bad">${$t('main.schoolBar.no_one_fit_to_fight')}</span>`}${bit(hurt, 'injured', 'bad', $t('main.schoolBar.resting_until_they_heal_an'))}${bit(spent, 'exhausted', 'bad', TIPS.exhausted)}${bit(away, 'away', 'gold', TIPS.away)}${bit(idle, 'idle', 'bad', $t('main.schoolBar.resting_although_healthy_and_not'))}
      <span${tip($t('main.schoolBar.food_for_every_man_here_and_the'))}>${$t('main.schoolBar.upkeep_upkeep_a_week', { upkeep: upkeep() })}</span></div>
    ${flip}
  </div>
  <div class="schoolbar rostbar">
    <label class="rule"${tip('autorest')}><input type="checkbox" data-chg="autorest" ${G.autoRest ? 'checked' : ''}> ${$t('main.viewLudus.left.the_exhausted_rest_on_their_own')}</label>
    <button class="mini" data-act="rsort"${tip($t('main.schoolBar.change_the_order_of_the_list_by'))}>${RSORTS.find(s => s[0] === (ui.rsort || 'cells'))[1]}</button>
    <div class="acts mini">${$t('main.schoolBar.everyone_all', { all })}</div>
  </div>`;
}

// Is this one of your fighters, currently set to train this stat?
function trains(g, s) { return !G.field && G.roster.includes(g) && g.injury <= 0 && !g.away && (g.activity === s || g.activity === 'spar'); }

function statRows(g, hide, market = false) {
  const pupil = !market && G.roster.includes(g);
  // At market the bars compare current skill. In the school they track the next point of training.
  const meter = s => market ? `<div class="bar prog" aria-hidden="true"><i style="width:${pct(g.stats[s], STAT_CAP)}%"></i></div>` : bar('prog', g.prog[s], needProg(g.stats[s]));
  return STATS.map(s => `<div class="statrow"${tip(s)}>
      <span class="statname ${trains(g, s) ? 'gold' : ''}">${ic(s)} ${STAT_NAMES[s]}${trains(g, s) ? `<small class="gold">${$t('main.statRows.training')}</small>` : ''}</span><b class="num">${g.stats[s]}</b>
      <div class="progcell">${pupil ? `<span class="point num">${pct(g.prog[s], needProg(g.stats[s])) + '%'}</span>` : ''}${meter(s)}${(a => g.beast || !ABILITIES[g.cls] ? '' : a ? `<small>${$t('main.statRows.name_at_at', { name: a.name, at: a.at })}</small>` : `<small>${$t('main.statRows.nothing_more_to_learn')}</small>`)(g.beast || !ABILITIES[g.cls] ? null : abilityNext(g, s))}</div>
      <span class="stars" role="img" aria-label="${hide ? $t('main.statRows.talent_unknown') : $t('main.statRows.talent_stars_of_5', { stars: stars(g.pot[s]) })}"${tip(hide ? 'hidden' : 'talent')}>${hide ? '? ? ?' : '★'.repeat(stars(g.pot[s])) + '☆'.repeat(5 - stars(g.pot[s]))}</span>
    </div>`).join('');
}
function traitList(g) {
  const mine = G.roster.includes(g);
  return g.traits.length
    ? g.traits.map(t => {
      const can = mine && perkLearnable(t), why = can ? forgetBlock(g, t) : '', armed = ui.forgetArm === g.id + ':' + t;
      return `<div class="trait"><b class="${TRAITS[t].good ? 'good' : 'bad'}">${TRAITS[t].name}</b> <span class="dim">${TRAITS[t].desc}</span>${why ? `<small class="why">${why}</small>` : ''}${can ? `<button class="mini unlearn ${armed ? 'primary' : ''}" data-act="forget" data-v="${g.id}" data-w="${t}" ${why ? 'disabled' : ''}${tip($t('main.traitList.pay_forgetcost_denarii_to_remove', { forgetCost: forgetCost(g), v: why ? '\n' + why : '' }))}>${armed ? $t('main.traitList.sure_forgetcost', { forgetCost: forgetCost(g) }) : $t('main.profile.unlearn', { cost: forgetCost(g) })}</button>` : ''}</div>`; }).join('')
    : `<div class="dim">${$t('main.traitList.no_notable_traits')}</div>`;
}

// What the portrait is showing, in words: his mood and the marks he carries.
function faceTip(g) {
  const mood = { hurt: $t('main.faceTip.mood.bandaged_and_in_pain'), angry: $t('main.faceTip.mood.there_is_anger_in_his_face'), weary: $t('main.faceTip.mood.he_is_worn_out'), low: $t('main.faceTip.mood.his_spirits_are_low'), proud: $t('main.faceTip.mood.he_holds_his_head_high'), grim: $t('main.faceTip.mood.he_gives_nothing_away') }[moodOf(g)];
  const n = scarsOf(g).length;
  return mood + (n ? $t('main.faceTip.he_carries_n_scar_v_from_the', { n, v: n === 1 ? '' : 's' }) : $t('main.faceTip.no_blade_has_marked_him_yet'));
}

// The dossier of a man for sale, in tabs as a man's of the school is.
const RTABS = [['stats', $t('main.RTABS.stats')], ['traits', $t('main.RTABS.past_and_traits')], ['abil', $t('main.PERK_KIND.ironlungs.abilities')], ['compare', $t('main.market.compare')]];
const DTABS = [['stats', $t('main.RTABS.stats')], ['abil', $t('main.PERK_KIND.ironlungs.abilities')], ['gear', $t('main.DTABS.gear')], ['story', $t('main.DTABS.story')], ['orders', $t('main.DTABS.orders')]];
// Show what he takes into the arena first. Swapping a move and choosing a signature are separate actions.
function abilityBlock(g) {
  const known = abilitiesKnown(g), carried = known.length ? abilitiesOf(g) : [], sig = signatureOf(g);
  const spare = known.filter(a => !carried.includes(a));
  const pace = Math.round((g.traits.includes('ironlungs') ? 1.25 : 1) * (1 - g.fatigue / 250) * 100);
  const move = a => {
    const on = carried.includes(a), marked = a === sig, mr = masteryRank(g, a.id), uses = masteryUses(g, a.id);
    const mastery = `<span class="mast r${mr}" tabindex="0" data-move-tip="${esc(a.name)}"${tip(abilityTags(a, g).join(' · ') + '\n' + $t('main.abilityBlock.rows.v_used_uses_time_v2_in_fights', { v: mr ? MAST_NAMES[mr] + '. ' : '', uses, v2: uses === 1 ? '' : 's', MAST_AT: MAST_AT[0], MAST_AT2: MAST_AT[1], MAST_AT3: MAST_AT[2], v4: Math.round(MAST_STEP * 100) }))}>${'●'.repeat(mr)}${'○'.repeat(3 - mr)} ${mr ? MAST_NAMES[mr] : ''} ${uses}${mr < 3 ? '/' + MAST_AT[mr] : ''}</span>`;
    const star = on ? `<button class="sig${marked ? ' on' : ''}" data-act="absig" data-v="${g.id}" data-w="${a.id}" aria-pressed="${marked}" aria-label="${esc($t('main.profile.signature', { name: a.name }))}"${tip(marked ? $t('main.abilityBlock.rows.his_signature_after_he_uses_it') : $t('main.abilityBlock.rows.make_this_his_signature_after_he'))}>${marked ? '★' : '☆'}</button>` : '';
    const swap = spare.length ? `<button class="mini swapmove" data-act="abil" data-v="${g.id}" data-w="${a.id}">${on ? $t('main.profile.swap', { name: spare[0].name }) : $t('main.profile.replace', { name: carried[carried.length - 1].name })}</button>` : '';
    return `<div class="ab${on ? ' on' : ''}${marked ? ' sigd' : ''}">
      <div><b>${a.name}</b> ${mastery}<div class="movedesc">${a.desc}</div>${swap}</div>${star}</div>`;
  };
  const later = STATS.map(k => {
    const left = ABILITIES[g.cls][k].filter(a => !known.includes(a));
    if (!left.length) return '';
    return `<div class="abgroup"><div class="abhead">${ic(k)} ${STAT_NAMES[k]} <b class="num">${g.stats[k]}</b>
      <small>${$t('main.abilityBlock.rows.v_to_go', { v: left[0].at - g.stats[k] })}</small></div>
      ${left.map(a => `<div class="futuremove"><span class="num">${a.at}</span><div><b>${a.name}</b> ${a.desc}</div></div>`).join('')}</div>`;
  }).join('');
  return `<div class="moves">
    <div class="movetally"><b${tip('abilities')}>${$t('main.profile.carried', { n: carried.length, max: ABILITY_CARRY })}</b>
      <span class="${pace < 85 ? 'bad' : ''}"${tip($t('main.abilityBlock.how_fast_his_gold_bar_fills_in_a'))}>${$t('main.profile.charge', { pace })}</span></div>
    <div class="movehint">${known.length ? (sig ? $t('main.abilityBlock.his_signature_is_name', { name: sig.name }) : $t('main.abilityBlock.star_one_he_carries_to_make_it')) : $t('main.abilityBlock.he_has_no_abilities_yet_the')}</div>
    <div class="movegrid">${carried.map(move).join('')}</div>
    ${spare.length ? `<h4>${$t('main.profile.reserve')}</h4><div class="movegrid">${spare.map(move).join('')}</div>` : ''}
    ${later ? `<h4>${$t('main.profile.unlocks')}</h4><div class="abcols">${later}</div>` : ''}
  </div>`;
}

// A bout with blunted swords, to learn his keys and his abilities by: against another man of the yard, or (when he is the
// only one) his own likeness. This is the choice of the other man, nearest his own worth first.
function practiceFoe(g) {
  const others = G.roster.filter(o => o !== g && !o.away && !o.beast).sort((a, b) => Math.abs(power(a) - power(g)) - Math.abs(power(b) - power(g)));
  if (!others.length) return '';
  const cur = others.find(o => o.id === (ui.pfoe || {})[g.id]) || others[0];
  const choice = o => {
    const sum = Math.round(statSum(o)), who = `${o.name}, ${CLASSES[o.cls].name.toLowerCase()} (${sum})`;
    return `<button class="mini ${o === cur ? 'on' : ''}" data-act="practicefoe" data-v="${g.id}" data-w="${o.id}" aria-pressed="${o === cur}" aria-label="${esc(who)}"${tip(who)}>${o.name} &middot; ${sum}</button>`;
  };
  return `<div class="opponents" role="group" aria-label="${$t('main.practiceFoe.the_man_he_practises_against')}">${$t('main.practiceFoe.against')} ${others.map(choice).join('')}</div>`;
}

function fighterVitals(g) {
  const next = RANKS[g.rank + 1];
  const meter = (key, label, kind, n, max, value, warn) => `<div${tip(key)}><span>${label} <b class="num${warn ? ' bad' : ''}">${value}</b></span>${bar(kind, n, max)}</div>`;
  return `<div class="vitals four">
    ${meter('health', BAR_NAMES.hp, 'hp', g.hp, maxHp(g), Math.round(g.hp) + '/' + maxHp(g))}
    ${meter('fatigue', BAR_NAMES.fat, 'fat', g.fatigue, 100, Math.round(g.fatigue), g.fatigue > 75)}
    ${meter('morale', BAR_NAMES.mor, 'mor', g.morale, 100, Math.round(g.morale), g.morale < 30)}
    ${next ? meter('rank', next.name, 'prog', g.xp - RANKS[g.rank].xp, next.xp - RANKS[g.rank].xp, $t('main.profile.xp', { n: Math.max(0, Math.round(next.xp - g.xp)) })) : `<div><span>${$t('main.gladDetail.highest_rank')}</span></div>`}
  </div>`;
}

function gladDetail(g) {
  const c = CLASSES[g.cls], ep = epithetOf(g);
  if (!DTABS.some(t => t[0] === ui.dtab)) ui.dtab = 'stats';
  const pages = {
    stats: () => `<div class="today"><span class="lbl">${$t('main.gladDetail.pages.this_week')}</span><div>${todayNote(g)}</div></div>
      <div class="traininglines">${statRows(g)}</div>
      <div class="mtraits">${traitList(g)}</div>
      <div class="stylebrief"><b>${c.name}</b> ${c.desc} <span>${$t('main.gladDetail.pages.worth_about_value_denarii', { value: value(g) })}</span></div>`,
    abil: () => abilityBlock(g),
    gear: () => gearBlock(g),
    story: () => questBlock(g) + storyBlock(g),
    orders: () => `
      ${g.away ? `<small>${$t('main.gladDetail.pages.he_is_away_from_the_ludus', { jobTitle: jobTitle(jobOf(g)).toLowerCase(), backWhen: backWhen(jobOf(g)) })}</small>` : `
      ${(foe => `<div class="partings practice"><div><b${tip($t('main.gladDetail.pages.you_fight_as_him_with_your_own', { v: foe ? $t('main.gladDetail.pages.against_another_of_your_men') : $t('main.gladDetail.pages.against_a_partner_of_his_own') }))}>${$t('main.gladDetail.pages.practice_on_the_sand_nobody_is')}</b>
          <div class="prac">${foe}<button data-act="practice" data-v="${g.id}"${tip('practice')}>${$t('main.gladDetail.pages.practise_as_name', { name: g.name })}</button>
          ${guidedPractice(g.id) ? `<button data-act="practice" data-v="${g.id}" data-w="watch">${$t('main.tutorial.watch')}</button>` : ''}</div></div></div><hr class="sep">`)(practiceFoe(g))}
      <div class="partings">
        <div><b${tip($t('main.gladDetail.pages.he_is_worth_about_value_denarii', { value: value(g) }))}>${$t('main.gladDetail.pages.sell_him_worth_about_value', { value: value(g) })}</b>
          <button class="${ui.sellArm === g.id ? 'primary' : ''}" data-act="msell" data-v="${g.id}"${tip('sell')}>${ui.sellArm === g.id ? $t('main.gladDetail.pages.sure_sell_name', { name: g.name }) : $t('main.gladDetail.pages.sell_for_sellprice', { sellPrice: sellPrice(g) })}</button></div>
        <div><b${tip(canFree(g) ? $t('main.gladDetail.pages.he_leaves_for_good_fame_freefame', { freeFame: freeFame(g) }) : $t('main.gladDetail.pages.freedom_may_be_granted_after', { FREE_WINS, wins: g.wins }))}>${$t('main.gladDetail.pages.grant_the_wooden_sword_v', { v: canFree(g) ? $t('main.gladDetail.pages.fame_freefame', { freeFame: freeFame(g) }) : $t('main.gladDetail.pages.wins_of_free_wins_wins', { wins: g.wins, FREE_WINS }) })}</b>
          ${canFree(g) ? `<button data-act="free" data-v="${g.id}"${tip('free')}>${$t('main.gladDetail.pages.free_name', { name: g.name })}</button>` : bar('prog', g.wins, FREE_WINS)}</div>
      </div>`}`,
  };
  const mark = { story: g.quest && QUESTS[g.quest.id] ? '!' : '' };
  return `<div class="panel dossier" data-pane="fighter-${g.id}">
    <div class="dhead">
      <canvas class="portrait" width="192" height="224" data-portrait="${g.id}" role="img" tabindex="0" aria-label="${esc(g.name)}"${tip(faceTip(g))}></canvas>
      <div class="dinfo">
        <div class="dname"><h2>${g.name}</h2>${ep ? `<i class="ep"${tip($t('main.gladDetail.a_nickname_the_yard_has_given'))}>${ep}</i>` : ''}</div>
        <div class="dline">${$t('main.gladDetail.name_name2_of_origin_ratingline', { name: RANKS[g.rank].name, name2: classLabel(g.cls), origin: g.origin, ratingLine: ratingLine(g), styleMark: styleMark(g) })}</div>
        <div class="record">${g.wins} ${g.wins === 1 ? $t('main.gladDetail.win') : $t('main.gladDetail.wins')} &middot; ${g.losses} ${g.losses === 1 ? $t('main.gladDetail.loss') : $t('main.gladDetail.losses')} &middot; ${g.kills} ${g.kills === 1 ? $t('main.vowNote.kill') : $t('main.gladDetail.kills')}</div>
        <div class="dchips">${statusChips(g)}${g.perkPending > 0 ? `<button class="primary mini" data-act="perk" data-v="${g.id}">${$t('main.gladDetail.choose_a_perk')}</button>` : ''}</div>
        ${fighterVitals(g)}
      </div>
      <button class="whole" data-act="manopen" data-v="${g.id}"${tip($t('main.gladDetail.everything_about_him_on_one'))}>${titleCrest()}${$t('main.gladDetail.whole_page')} <span class="key">F</span></button>
    </div>
    <div class="subtabs">${DTABS.map(([k, n]) => `<button class="${ui.dtab === k ? 'on' : ''}" data-act="dtab" data-v="${k}" aria-pressed="${ui.dtab === k}">${n}${mark[k] ? `<span class="badge">${mark[k]}</span>` : ''}</button>`).join('')}</div>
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
  const men = manMen(), ep = epithetOf(g);
  const tile = (n, label, k) => `<div class="mtile"${k ? tip(k) : ''}><b class="num">${n}</b><span>${label}</span></div>`;
  const face = o => `<button class="mface ${o === g ? 'on' : ''}" data-act="manopen" data-v="${o.id}" aria-pressed="${o === g}"${tip(`${o.name}, ${CLASSES[o.cls].name}, power ${rating(o)}.${o.injury > 0 ? $t('main.manPage.face.wounded') : o.fatigue > 75 ? $t('main.manPage.face.exhausted') : ''}${o.perkPending > 0 ? $t('main.manPage.face.has_a_perk_to_choose') : ''}`)}><canvas width="48" height="56" data-portrait="${o.id}"></canvas><span>${o.name}</span>${o.injury > 0 || o.fatigue > 75 ? '<i class="bad">&#9679;</i>' : o.perkPending > 0 ? '<i class="gold">&#9679;</i>' : ''}</button>`;
  const turn = (d, sign) => `<button class="mini" data-act="manturn" data-v="${d}" ${men.length > 1 ? '' : 'disabled'}${tip(`The ${d < 0 ? $t('main.manPage.turn.man_before_him') : $t('main.manPage.turn.next_man')}. Key: ${d < 0 ? 'left' : 'right'} arrow`)} aria-label="${d < 0 ? $t('main.manPage.turn.the_man_before_him') : $t('main.manPage.turn.the_next_man')}">${sign}</button>`;
  const foe = g.away ? '' : practiceFoe(g);
  const index = [['who', $t('main.profile.overview')], ['skills', $t('main.RTABS.stats')], ['moves', $t('main.PERK_KIND.ironlungs.abilities')], ['kit', $t('main.DTABS.gear')], ['past', $t('main.DTABS.story')]];
  const heading = (id, icon, words) => `<h3 class="foliohead" data-section="${id}" tabindex="-1">${campSign(icon)}${words}</h3>`;
  const forum = !G.field && ui.tab === 'contracts';
  const back = G.field ? $t('main.manPage.province') : forum ? $t('main.contracts.board') : $t('main.manPage.school');
  const backTip = G.field ? $t('main.manPage.back_to_the_map_and_the_camp') : forum ? $t('main.contracts.backTip') : $t('main.manPage.back_to_the_school_and_its_list');
  return `<div class="mbar">
      <button data-act="manback"${tip(backTip)}>${$t('main.manPage.back_to_the_v_v2', { v: back, v2: escFree() ? '<span class="key">Esc</span>' : '' })}</button>
      <div class="mfaces">${men.map(face).join('')}</div>
      <span class="mturn">${turn(-1, '&lsaquo;')}<small class="num">${men.indexOf(g) + 1} / ${men.length}</small>${turn(1, '&rsaquo;')}</span>
    </div>
    <div class="mindex">${index.filter(([k]) => (k !== 'kit' || g.gear) && (k !== 'moves' || ABILITIES[g.cls])).map(([k,n]) => `<button class="mini" data-act="manjump" data-v="${k}">${n}</button>`).join('')}</div>
    <div class="mgrid" data-pane="man">
      <section class="mcol who" data-pane="man-who" aria-label="${$t('main.manPage.who_he_is')}">
        <div class="midentity" data-section="who" tabindex="-1">${titleCrest()}<div>
        <div class="dname"><h2>${g.name}</h2>${ep ? `<i class="ep"${tip($t('main.gladDetail.a_nickname_the_yard_has_given'))}>${ep}</i>` : ''}</div>
        <div class="dline">${RANKS[g.rank].name} &middot; ${classLabel(g.cls)} ${$t('main.manPage.of_origin_stylemark', { origin: g.origin, styleMark: styleMark(g) })}</div>
        </div></div>
        <div class="mhero">
          <canvas class="portrait" width="192" height="224" data-portrait="${g.id}" role="img" tabindex="0" aria-label="${esc(g.name)}"${tip(faceTip(g))}></canvas>
          <div class="mtiles">${tile(rating(g), $t('main.manPage.power'), 'rating')}${tile(potential(g), $t('main.manPage.potential'), 'rating')}${tile(g.wins, g.wins === 1 ? $t('main.manPage.win') : $t('main.manPage.wins'))}${tile(g.losses, g.losses === 1 ? $t('main.manPage.loss') : $t('main.manPage.losses'))}${tile(g.kills, g.kills === 1 ? $t('main.manPage.kill') : $t('main.manPage.kills'))}${tile(value(g), $t('main.manPage.denarii'), $t('main.manPage.what_he_would_fetch_at_market'))}</div>
        </div>
        <div class="dchips">${statusChips(g)}${g.perkPending > 0 ? `<button class="primary mini" data-act="perk" data-v="${g.id}">${$t('main.gladDetail.choose_a_perk')}</button>` : ''}</div>
        ${fighterVitals(g)}
        <div class="today"><span class="lbl">${$t('main.gladDetail.pages.this_week')}</span><div>${G.field && !g.away && g.injury <= 0 ? $t('main.manPage.with_the_column_nobody_trains') : todayNote(g)}</div></div>
        ${G.field || g.away ? '' : `<div class="mwork">${$t('main.manPage.his_work_workbuttons', { workButtons: workButtons(g) })}</div>`}
        ${g.away ? `<div class="mnote">${$t('main.gladDetail.pages.he_is_away_from_the_ludus', { jobTitle: jobTitle(jobOf(g)).toLowerCase(), backWhen: backWhen(jobOf(g)) })}</div>` : `<div class="mdo">
          <div class="prac">${foe}<button class="mini" data-act="practice" data-v="${g.id}"${tip('practice')}>${$t('main.manPage.practise_as_him')}</button></div>
          <div class="prac"><button class="mini ${ui.sellArm === g.id ? 'primary' : ''}" data-act="msell" data-v="${g.id}"${tip($t('main.manPage.sell_he_is_worth_about_value', { sell: TIPS.sell, value: value(g) }))}>${ui.sellArm === g.id ? $t('main.gladDetail.pages.sure_sell_name', { name: g.name }) : $t('main.gladDetail.pages.sell_for_sellprice', { sellPrice: sellPrice(g) })}</button>
            ${canFree(g) ? `<button class="mini" data-act="free" data-v="${g.id}"${tip(`${TIPS.free}\nFame +${freeFame(g)}.`)}>${$t('main.manPage.grant_the_wooden_sword')}</button>` : `<span class="mfree"${tip($t('main.manPage.freedom_may_be_granted_after', { FREE_WINS, wins: g.wins, free: TIPS.free }))}>${$t('main.manPage.the_wooden_sword_wins_free_wins', { wins: g.wins, FREE_WINS, bar: bar('prog', g.wins, FREE_WINS) })}</span>`}</div>
        </div>`}
      </section>
      <section class="mcol can" data-pane="man-can" aria-label="${$t('main.manPage.what_he_can_do')}">
        ${heading('skills', 'arena', $t('main.manPage.skills_the_bar_is_his_progress'))}
        <div class="traininglines">${statRows(g)}</div>
        <div class="subhead">${$t('main.manPage.traits_v', { v: g.traits.length ? $t('main.manPage.length_for_him_length2_against', { length: g.traits.filter(t => TRAITS[t].good).length, length2: g.traits.filter(t => !TRAITS[t].good).length }) : '' })}</div>
        <div class="mtraits">${traitList(g)}</div>
        ${ABILITIES[g.cls] ? `${heading('moves', 'swords', $t('main.PERK_KIND.ironlungs.abilities'))}${abilityBlock(g)}` : ''}
      </section>
      <section class="mcol has" data-pane="man-has" aria-label="${$t('main.manPage.what_he_wears_and_his_story')}">
        ${g.gear ? `${heading('kit', 'swords', $t('main.manPage.equipment_click_a_slot_to_change'))}${gearBlock(g)}` : ''}
        ${heading('past', 'book', $t('main.manPage.story_v', { v: g.quest && QUESTS[g.quest.id] ? `<small class="gold">${$t('main.manPage.a_journey_is_promised_him')}</small>` : '' }))}
        ${questBlock(g)}${storyBlock(g)}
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
  const chosen = el.querySelector('.mface.on');
  if (chosen) chosen.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  el.querySelectorAll('[data-pane]').forEach(p => { if (keep[p.dataset.pane]) p.scrollTop = keep[p.dataset.pane]; });
}

// How things stand behind each door, in a line, for the map of the town.
function villageStatus(key) {
  const dg = daysToGames(), when = n => n === 0 ? $t('main.renderTop.this_week') : n === 1 ? $t('main.villageStatus.when.next_week') : $t('main.villageStatus.when.in_n_weeks', { n }), net = stipend() - upkeep();
  const here = G.roster.filter(g => !g.away), hurt = G.roster.filter(g => g.injury > 0).length, away = G.roster.length - here.length;
  if (key === 'ludus') return $t('main.villageStatus.length_fit_to_fight_v_v2_v3', { length: G.roster.filter(canFight).length, v: hurt ? $t('main.villageStatus.hurt_hurt', { hurt }) : '', v2: away ? $t('main.villageStatus.away_away', { away }) : '', v3: G.roster.some(g => g.perkPending > 0) ? $t('main.villageStatus.a_perk_to_choose') : '' });
  if (key === 'facilities') return $t('main.villageStatus.purse_denarii_v_net_a_week_v2', { denarii: G.denarii, v: net >= 0 ? '+' : '', net, v2: G.denarii < 0 ? $t('main.villageStatus.the_creditors_are_at_the_door') : '' });
  if (key === 'arena') { const open = (G.bouts || []).filter(b => !b.done).length; return isGamesDay() ? (open ? $t('main.villageStatus.open_bout_v_waiting_this_week', { open, v: open === 1 ? '' : 'S' }) : $t('main.villageStatus.the_weeks_bouts_are_done')) : arenaShut() ? $t('main.villageStatus.shut_for_building_games_when', { when: when(dg) }) : $t('main.villageStatus.games_when', { when: when(dg) }); }
  if (key === 'market') return $t('main.villageStatus.length_for_sale_max_cell_v_free', { length: G.market.length, max: Math.max(0, capacity() - G.roster.length), v: capacity() - G.roster.length === 1 ? '' : 'S', when: when(daysToMarket()) });
  if (key === 'smith') return $t('main.villageStatus.length_piece_v_for_sale_v2', { length: G.smith.stock.length, v: G.smith.stock.length === 1 ? '' : 'S', v2: G.armoury.length ? $t('main.villageStatus.length_spare_on_your_racks', { length: G.armoury.length }) : '' });
  if (key === 'contracts') return $t('main.villageStatus.length_offer_v_of_work_v2_v3', { length: G.contracts.length, v: G.contracts.length === 1 ? '' : 'S', v2: G.contracts.some(c => c.asked) ? $t('main.villageStatus.one_asks_for_you_by_name') : '', v3: G.jobs.length ? $t('main.villageStatus.length_outing_v_under_way', { length: G.jobs.length, v: G.jobs.length === 1 ? '' : 'S' }) : '' });
  if (key === 'patrons') return $t('main.villageStatus.magistrate_magistrate_guild', { magistrate: Math.round(G.patrons.magistrate), guild: Math.round(G.patrons.guild), temple: Math.round(G.patrons.temple) });
  if (key === 'rivals') { const hot = G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0]; return $t('main.villageStatus.you_stand_ordinal_of_v_v2', { ordinal: ordinal(G.houses.filter(H => H.prestige > G.fame).length + 1).toUpperCase(), v: G.houses.length + 1, v2: hot && hot.grudge >= 25 ? $t('main.villageStatus.feudword_with_name', { feudWord: feudWord(hot.grudge).toUpperCase(), name: houseDef(hot.id).name.toUpperCase() }) : '' }); }
  return $t('main.villageStatus.week_day_wins_won_and_losses', { day: G.day, wins: G.tally.wins, losses: G.tally.losses, v: G.fallen.length ? $t('main.villageStatus.length_fallen', { length: G.fallen.length }) : '' });
}

function viewLudus() {
  if (ui.school) return schoolPanel();
  const flip = `<button class="mini h2btn" data-act="school"${tip($t('main.viewLudus.flip.the_schools_own_buildings'))}>${$t('main.helpModal.pages.the_school')}</button>`;
  if (!G.roster.length) return `<div class="fill"><div><h2>${$t('main.viewLudus.gladiators_flip', { flip })}</h2><div class="pane"><div class="panel">${$t('main.viewLudus.your_cells_are_empty_visit_the')}</div></div></div><div></div></div>`;
  if (!byId(ui.sel)) ui.sel = G.roster[0].id;
  const left = `<div class="rostercol">${schoolBar(flip)}
      <div class="pane" data-pane="roster"><div class="list" data-pg="roster" data-pg-name="the men">${rosterSorted().map(gladCard).join('')}${capacity() > G.roster.length ? `<div class="lrow emptycell"><span class="dim">${$t('main.viewLudus.left.v_empty_cell_v2_the_slave_market', { v: capacity() - G.roster.length, v2: capacity() - G.roster.length === 1 ? '' : 's' })}</span></div>` : ''}</div></div></div>`;
  return `<div class="fill ludus">
    ${left}
    <div class="mancol">${gladDetail(byId(ui.sel))}</div>
  </div>`;
}

// ---------- contracts and journeys ----------

const daysLeft = J => J ? Math.max(1, J.end - G.day) : 0;
const backWhen = J => { const n = daysLeft(J); return n === 1 ? $t('main.calendar.next_week') : $t('main.backWhen.in_n_weeks_week_end', { n, end: J.end }); };
const asPct = p => Math.round(p * 100) + '%';
function suitTip(g, D, need, land) {
  const a = aptitude(g, D, land), p = jobOdds(D, need, [g], 0, land);
  return $t('main.contracts.alone', { name: g.name, odds: asPct(p) }) + ' · ' + oddsWord(p) + (a.why.length ? '\n' + cap1(a.why.join(', ')) + '.' : '') + (flightRisk(g) ? $t('main.suitTip.he_may_not_come_back') : '');
}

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
// For each man who stays with the party, finishJob rolls for harm, then for a fatal wound on failure.
function roadRisk(D, p) {
  const failure = (1 - p) * D.danger * 0.6;
  const death = D.danger >= 0.5 ? failure * clamp(D.danger * 0.25 - mercyBonus(), 0.02, 0.3) : 0;
  return [p * D.danger * 0.28 + failure - death, death];
}
const oddsBar = p => `<div class="bar odds"><i class="${p >= 0.75 ? 'hi' : p >= 0.5 ? 'mid' : 'lo'}" style="width:${Math.round(p * 100)}%"></i><u style="left:50%"></u></div>`;

const contractWeeks = n => n === 1 ? $t('main.contracts.week') : $t('main.contracts.weeks', { n });
const contractChance = (p, edge) => clamp(p + (edge || 0), 0, 1);
const contractPortrait = g => `<canvas width="48" height="56" data-portrait="${g.id}"></canvas>`;

// The offer and the order on the road share the patron's seal and the date the men are due home.
function contractHead(c, end) {
  const D = CONTRACTS[c.type];
  return `<div class="writhead">
    <canvas class="portrait" width="48" height="56" data-folk="patron:${c.patron}"></canvas>
    <div><small>${PATRONS[c.patron].name}${c.asked ? ` · <b class="gold"${tip('asked')}>${$t('main.viewContracts.rows.asked_by_name')}</b>` : ''}</small>
      <h3>${D.name}</h3><small>${$t('main.contracts.return', { end })} · ${DANGER_WORD(D.danger)}</small></div>
  </div>`;
}

function contractList(c, best) {
  const list = G.contracts.map(x => {
    const D = CONTRACTS[x.type], b = x === c ? best : bestTeam(x);
    const size = x.size === 1 ? $t('main.contractCard.one_man') : $t('main.contractCard.size_men', { size: x.size });
    const terms = contractTerms(x, ui.cterms[x.id]), net = terms.now + terms.pay - terms.cost;
    const odds = b ? $t('main.contracts.best', { odds: asPct(contractChance(b.p, terms.edge)) }) : $t('main.viewContracts.rows.too_few_free');
    const hint = b ? $t('main.viewContracts.rows.the_best_you_could_send_this', { namesOf: namesOf(b.men) }) : $t('main.viewContracts.rows.you_have_too_few_men_free_for');
    return lrow('csel', x.id, `<div class="grow"><span class="t">${D.name}</span>
      <small>${PATRONS[x.patron].name}${x.asked ? ` · <b class="gold"${tip('asked')}>${$t('main.viewContracts.rows.asked_by_name')}</b>` : ''}</small>
      <small>${size} · ${contractWeeks(x.days)} · <span class="${missesGames(x.days) ? 'bad' : ''}">${missesGames(x.days) ? $t('main.viewContracts.rows.over_the_games') : DANGER_WORD(D.danger)}</span></small></div>
      <div class="writprice"${tip($t('main.contracts.netHint', { n: Math.round(net / x.size / x.days) }) + ' ' + hint)}><b>${$t('main.contracts.net', { net })}</b><small>${odds}</small></div>`);
  }).join('');
  const why = askAroundBlock(), dm = daysToMarket() || MARKET_EVERY;
  return `<section class="writlist">
    <div class="writbar"><h3>${$t('main.contracts.offers')}</h3><small${tip($t('main.viewContracts.the_board_is_cleared_and_filled'))}>${$t('main.contracts.refresh', { n: contractWeeks(dm) })}</small></div>
    <div class="pane" data-pane="offers"><div data-pg="offers" data-pg-name="${$t('main.contracts.offers')}" data-pg-min="1">${list}</div></div>
    <div class="writfoot"><button data-act="caround"${why ? ' disabled' : ''}${tip(why || $t('main.viewContracts.pay_to_find_one_more_offer_of', { v: '' }))}>${$t('main.viewContracts.ask_around_askaroundcost', { askAroundCost: askAroundCost() })}</button>
      ${why ? `<small>${why}</small>` : ''}</div>
  </section>`;
}

// Each term states what changes at signing. The settlement below it uses that term's pay and favour.
function contractOffer(c, terms, T) {
  const D = CONTRACTS[c.type], stats = STATS.filter(k => D.w[k] >= 0.3).sort((a,b) => D.w[b] - D.w[a]);
  const suits = D.cls.map(k => CLASSES[k].name).concat(D.likes.map(t => TRAITS[t].name.toLowerCase())).join(', ');
  const buttons = Object.keys(TERMS).filter(k => k !== 'hazard' || D.danger >= 0.5).map(k => {
    const t = contractTerms(c, k);
    const note = k === 'advance' ? $t('main.contracts.advance', { now: t.now, pay: t.pay })
      : k === 'provision' ? $t('main.contracts.provision', { cost: t.cost, edge: Math.round(t.edge * 100) })
      : k === 'hazard' ? $t('main.contracts.hazard', { pay: t.pay }) : $t('main.contracts.standard', { pay: t.pay });
    return `<button class="${terms === k ? 'on' : ''}" data-act="cterms" data-v="${c.id}" data-w="${k}" aria-pressed="${terms === k}"${tip(TERMS[k].what)}>${TERMS[k].name}<small>${note}</small></button>`;
  }).join('');
  const gains = [$t('main.contracts.reward', { pay: T.pay, favor: T.favor })];
  if (D.fame) gains.push($t('main.contracts.fame', { n: contractFame(D) }));
  for (const k in D.anger) gains.push(PATRONS[k].name + ' ' + D.anger[k]);
  if (D.trait) gains.push(`<span${tip(TRAITS[D.trait].desc)}>${$t('main.contracts.trait', { name: TRAITS[D.trait].name })}</span>`);
  if (D.feud) gains.push($t('main.contractCard.it_will_make_an_enemy_among_the'));
  const loss = (c.asked ? 6 : 4) + (terms === 'advance' ? 2 : 0);
  return `<section class="writdetail pane" data-pane="contract-${c.id}">
    ${contractHead(c, G.day + c.days)}
    <div class="writbody"><p>${D.text(c)}</p>
      <div class="writstats"${tip($t('main.contractCard.suits') + suits + '.')}>${stats.map(k => `<span>${ic(k)} ${STAT_NAMES[k]}</span>`).join('')}
        <span class="${missesGames(c.days) ? 'bad' : 'good'}">${missesGames(c.days) ? $t('main.contractCard.misses_the_games_on_week', { gamesDay: G.day + daysToGames() }) : $t('main.contractCard.back_before_the_games')}</span></div>
      <div class="writterms" role="group" aria-label="${$t('main.contractCard.terms')}">${buttons}</div>
      <div class="writresult" aria-live="polite"${tip($t('main.contractCard.either_way_they_learn_on_the'))}>
        <div><b class="good">${$t('main.contracts.success')}</b> ${gains.join(' · ')}</div>
        <div><b class="bad">${$t('main.contracts.failure')}</b> ${$t('main.contracts.loss', { loss })}${terms === 'advance' ? ' ' + $t('main.contracts.keep') : ''}</div>
        ${c.asked ? `<div class="gold">${$t('main.contracts.ignore')}</div>` : ''}
      </div>
    </div>
  </section>`;
}

function contractRisk(D, p, preview, terms) {
  const [wound, death] = roadRisk(D, p);
  const pct = n => n > 0 && n < 0.01 ? $t('main.contracts.under') : asPct(n);
  const about = terms ? $t('main.contracts.estimate', { n: Math.round(terms.now - terms.cost + terms.pay * p) }) : '';
  return `<div class="writodds"${tip(TIPS.odds + about)}>
    <div>${preview ? $t('main.contracts.bestOdds') : $t('main.contractCard.chance_of_success')} <b class="${p >= 0.5 ? 'good' : 'bad'}">${asPct(p)}</b></div>${oddsBar(p)}
    <small${tip('danger')}>${!D.danger ? DANGER_WORD(0) : $t('main.contracts.risk', { wound: pct(wound), death: pct(death) })}</small>
  </div>`;
}

function contractTeam(c, T, best) {
  const D = CONTRACTS[c.type], available = G.roster.filter(canSend).sort((a,b) => aptitude(b, D, c.land).score - aptitude(a, D, c.land).score);
  const picks = ui.cpicks[c.id] = (ui.cpicks[c.id] || []).filter(id => canSend(byId(id)));
  const men = picks.map(byId), ready = men.length === c.size, runners = men.filter(flightRisk);
  const base = ready ? contractOdds(c, men) : best && best.p;
  const p = contractChance(base, T.edge), isBest = ready && best && Math.abs(best.p - base) < 0.001;
  const rows = available.map(g => {
    const on = picks.includes(g.id), score = asPct(contractOdds(c, [g]));
    return `<button class="writman${on ? ' on' : ''}" data-act="cpick" data-v="${c.id}" data-w="${g.id}" aria-pressed="${on}"${tip(suitTip(g, D, c.need, c.land))}>
      ${contractPortrait(g)}<span>${esc(g.name)}<small>${CLASSES[g.cls].name}${flightRisk(g) ? ` · <span class="bad">${$t('main.contracts.flight')}</span>` : ''}</small></span>
      <span class="writscore">${score}<small>${$t('main.contracts.solo')}</small></span><i aria-hidden="true">${on ? '✓' : '+'}</i></button>`;
  }).join('');
  const busy = G.roster.filter(g => !canSend(g)).map(g => `<div class="writman busy">${contractPortrait(g)}<span>${esc(g.name)}<small>${g.away ? $t('main.contracts.away') : g.injury > 0 ? $t('main.statusChips.injured') : $t('main.contracts.tourney')}</small></span></div>`).join('');
  const short = T.cost > G.denarii;
  const send = ready ? $t('main.contractCard.send_v', { v: esc(namesOf(men)) }) : !best ? $t('main.contracts.shortTeam', { n: c.size }) : $t('main.contractCard.choose_v_more', { v: c.size - men.length });
  return `<section class="writteam">
    <div class="writbar"><h3>${$t('main.contracts.team', { n: men.length, size: c.size })}</h3>
      <button class="mini" data-act="cbest" data-v="${c.id}" aria-keyshortcuts="B"${!best || isBest ? ' disabled' : ''}${tip($t('main.contractCard.picks_the_available_men_who'))}>${isBest ? $t('main.contractCard.best_chosen') : $t('main.contracts.pick')} <span class="key">B</span></button></div>
    <div class="pane" data-pane="team-${c.id}"><div data-pg="cpick" data-pg-min="1" data-pg-name="${$t('main.contracts.fighters')}" data-pg-follow="[aria-pressed=true]">${rows}${busy}</div></div>
    <div class="writfoot" aria-live="polite">
      ${best ? contractRisk(D, p, !ready, T) : `<small class="bad">${$t('main.viewContracts.rows.you_have_too_few_men_free_for')}</small>`}
      ${runners.length ? `<small class="bad">${$t('main.contractCard.namesof_may_not_come_back', { namesOf: esc(namesOf(runners)) })}</small>` : ''}
      ${short ? `<small class="bad">${$t('sim.raiseBlock.you_are_v_denarii_short', { v: T.cost - G.denarii })}</small>` : ''}
      <button class="primary" data-act="csend" data-v="${c.id}"${ready && !short ? '' : ' disabled'}>${send}</button>
    </div>
  </section>`;
}

function contractBoard() {
  const c = keepSel('csel', G.contracts), best = c && bestTeam(c);
  const list = contractList(c, best);
  if (!c) return list + `<section class="writblank">${campSign('purse')}${$t('main.viewContracts.rows.nobody_in_town_has_work_for_your')}</section>`;
  if (!TERMS[ui.cterms[c.id]] || (ui.cterms[c.id] === 'hazard' && CONTRACTS[c.type].danger < 0.5)) ui.cterms[c.id] = 'standard';
  const terms = ui.cterms[c.id], T = contractTerms(c, terms);
  return list + contractOffer(c, terms, T) + contractTeam(c, T, best);
}


// The quests taken from people at the fountain, and who is waiting there now.
function questsHtml() {
  if (typeof errands !== 'function') return '';
  const mine = errands().map(q => { const T = ERRANDS[q.tpl], second = T.type === 'rescue' && q.step === 1, left = Math.max(0, q.until - G.day);
    return prow(`<div class="grow"><span class="t">${T.title(second ? q.mark2 : q.mark)}</span><small>${$t('main.questsHtml.mine.for_name_v_wildregion_danger', { name: q.giver.name, v: second ? q.mark2 : q.mark, wildRegion: wildRegion(second ? q.x2 : q.x, second ? q.y2 : q.y), tier: q.tier })} <span class="${left <= 3 ? 'bad' : ''}">${questTimeLeft(left)}</span>${goalHint(T) ? ` &middot; <span class="gold">${goalHint(T)}</span>` : ''}</small></div>
      <span class="end">${q.relic ? `<span class="chip gold"${tip(RELICS[q.relic].note)}>${RELICS[q.relic].name}</span> ` : ''}<b class="gold num">${q.pay}</b></span>`); }).join('');
  const waiting = asksNow().map(q => prow(`<div class="grow">${$t('main.questsHtml.waiting.name_what_waiting_by_the', { name: q.giver.name, what: GIVERS[q.giver.kind].what, max: Math.max(1, q.leaves - G.day + 1), v: q.leaves - G.day + 1 === 1 ? '' : 's' })}</div><span class="end"><span class="chip gold">${$t('main.questsHtml.waiting.walk_to_the_fountain')}</span></span>`)).join('');
  const paying = owed().map(q => prow(`<div class="grow">${$t('main.questsHtml.paying.name_is_waiting_to_pay_you_title', { name: q.giver.name, title: ERRANDS[q.tpl].title(q.mark), v: ERRANDS[q.tpl].next ? $t('main.questsHtml.paying.and_has_more_to_say') : '' })}</div><span class="end"><b class="gold num">${q.owedPay}</b></span>`)).join('');
  if (!mine && !waiting && !paying) return '';
  return `<div class="subhead"${tip($t('main.questsHtml.townspeople_with_work_of_their'))}>${$t('main.questsHtml.quests_length_of_3_taken_on_v', { length: errands().length, v: G.questsDone ? $t('main.questsHtml.questsdone_done', { questsDone: G.questsDone }) : '' })}</div><div class="panel list">${paying}${mine}${waiting}</div>`;
}
// A dispatched party keeps the terms it signed. Events on the road can change its pay, outlook or date of return.
function contractsAway() {
  const job = keepSel('roadJob', G.jobs);
  if (!job) return `<section class="writblank whole">${campSign('swords')}${$t('main.viewContracts.away.every_man_is_in_the_yard')}</section>`;
  const rows = G.jobs.map(j => lrow('roadJob', j.id, `<div class="grow"><span class="t">${jobTitle(j)}</span>
    <small>${esc(jn(j))} · ${$t('main.contracts.back', { when: backWhen(j) })}</small>
    ${bar('prog', G.day - j.start, Math.max(1, j.end - j.start))}</div>`)).join('');
  const men = jobMen(job), D = jobDef(job), chance = contractChance(contractOdds(job, men), job.edge);
  const name = $t('main.contracts.road');
  return `<section class="writlist"><div class="writbar"><h3>${name}</h3></div>
    <div class="pane" data-pane="road"><div data-pg="road" data-pg-name="${name}" data-pg-min="1">${rows}</div></div></section>
    <section class="writdetail pane" data-pane="road-${job.id}">
      ${contractHead(job, job.end)}
      <div class="writbody"><p>${D.text(job)}</p>
        <div class="writresult">${$t('main.contracts.departed', { start: job.start, when: backWhen(job) })}</div>
        ${job.abandon ? `<p class="bad">${$t('main.contracts.recalled')}</p>` : `<p><b class="gold">${(TERMS[job.terms] || TERMS.standard).name}</b> · ${$t('main.contracts.reward', { pay: job.pay, favor: job.favor })} ${$t('main.contracts.ifSuccessful')}</p>${contractRisk(D, chance, false)}`}
      </div></section>
    <section><div class="writbar"><h3>${$t('main.contracts.fighters')}</h3></div>
      <div class="pane" data-pane="away-${job.id}">${men.map(g => `<button class="writman" data-act="manopen" data-v="${g.id}">${contractPortrait(g)}
        <span>${esc(g.name)}<small>${CLASSES[g.cls].name}</small></span><small>${$t('main.contracts.profile')}</small></button>`).join('')}</div></section>`;
}

function contractJourneys(promises) {
  const g = keepSel('promise', promises), title = $t('main.viewContracts.journeys_promised');
  const rows = promises.map(m => lrow('promise', m.id, `${contractPortrait(m)}<div class="grow"><span class="t">${esc(m.name)}</span>
    <small>${questDef(m).name}</small></div>`)).join('');
  const promise = g ? `<section class="writlist"><div class="writbar"><h3>${title}</h3></div>
      <div class="pane" data-pane="promises"><div data-pg="promises" data-pg-name="${title}" data-pg-min="1">${rows}</div></div></section>
    <section class="writdetail pane" data-pane="promise-${g.id}">
      <div class="writbar"><h3>${esc(g.name)}</h3><button class="mini" data-act="cstory" data-v="${g.id}">${$t('main.contracts.story')}</button></div>
      ${questBlock(g)}<div class="writbody">${questDef(g).ask(g, g.quest.mark || $t('province.questsModal.rows.the_place'))}</div></section>`
    : `<section class="writblank pair">${campSign('map')}${$t('main.contracts.noPromises')}</section>`;
  return promise + `<section class="writtown">
    <div class="writbar"><h3>${$t('main.contracts.town')}</h3><button class="mini" data-act="quests">${$t('main.contracts.log')}</button></div>
    <div class="pane" data-pane="townWork">${questsHtml() || `<p>${$t('main.contracts.fountain')}</p>`}</div>
  </section>`;
}

function viewContracts() {
  const promises = G.roster.filter(questDef), free = G.roster.filter(canSend).length;
  const tabs = [['offers', $t('main.contracts.offers'), G.contracts.length], ['road', $t('main.contracts.road'), G.jobs.length], ['journeys', $t('province.questsPage.journeys'), promises.length]];
  const rep = Math.round((workPay(workRep()) - 1) * 100);
  const bounty = bountyLive() ? `<button class="mini" data-act="quests" data-v="bounty"${tip($t('main.viewContracts.the_magistrate_pays_pay_denarii', { pay: G.bounty.pay, name: G.bounty.name, region: G.bounty.region, tier: G.bounty.tier, deadline: questTimeLeft(G.bounty.until - G.day) }))}>${$t('main.viewContracts.bounty_pay_for_name', { pay: G.bounty.pay, name: G.bounty.name })}</button>` : '';
  const body = ui.cside === 'journeys' ? contractJourneys(promises) : ui.cside === 'road' ? contractsAway() : contractBoard();
  return `<div class="fill one"><div class="trade contractdesk">
    <div class="marketbar"><h2>${titleCrest()}${TAB_NAMES.contracts}</h2>
      <span${tip('denarii')}>${campSign('purse')}<b>${$t('main.market.denarii', { n: G.denarii })}</b></span>
      <span class="${free ? '' : 'bad'}">${$t('main.viewContracts.free_free_to_send', { free })}</span>
      <span class="writrep"${tip($t('main.viewContracts.how_the_town_rates_your_houses', { workRep: Math.round(workRep()), v: rep }))}>${workWord(workRep())}${rep ? ` <b>${$t('main.viewContracts.v_pay', { v: rep })}</b>` : ''}</span>
      ${bounty}${paneTabs('cside', tabs)}</div>
    <div class="writgrid">${body}</div></div></div>`;
}


// A fighter's own journey, in his dossier: what you promised him, and where it is.
// Out in the province, a man's promised journey can be set out for from wherever it is named: the way is laid to the
// place, by the roads. (Nothing in the town: there is no column to send.)
function journeyGo(g, label) {
  if (!G.field || !g.quest || !QUESTS[g.quest.id] || g.away || typeof questMarkId !== 'function') return '';
  const id = questMarkId(g), st = siteById(id); if (!st) return '';
  return `<button class="mini primary jgo" data-act="questgo" data-v="${id}"${tip($t('main.journeyGo.sends_the_column_to_questwhere', { questWhere: questWhere(g), wayTo: wayTo(st.x, st.y) }))}>${label || $t('main.journeyGo.set_out')}</button>`;
}
function questBlock(g) {
  const Q = questDef(g);
  if (!Q) return '';
  const waited = Math.max(0, G.day - g.quest.since), next = 15 - waited % 15;
  const route = journeyGo(g, $t('main.questBlock.set_out_for_it'));
  const where = g.away ? $t('main.contracts.waitHome') : !G.field ? $t('main.contracts.gate') : '';
  return `<div class="journeycard">
    <div>${campSign('map')}<b>${Q.name}</b></div>
    <p>${questWhere(g)}</p>
    <small>${where}${g.quest.heard ? $t('main.questBlock.he_has_told_you_what_is_waiting') : ''}</small>
    <small class="${!g.away && next <= 3 ? 'bad' : ''}">${$t('main.contracts.promised', { week: g.quest.since })}${g.away ? '' : ' · ' + $t('main.contracts.morale', { time: contractWeeks(next) })}</small>
    ${route}<button class="mini" data-act="quests" data-v="${g.id}">${$t('main.contracts.inLog')}</button>
  </div>`;
}


// What came of the outings that ended this morning.
function assignmentParty(men) {
  return `<section class="returnmen"><h3>${campSign('swords')}${$t('main.contracts.fighters')}</h3>${men.map(g => {
    const home = g.state === 'returned', gone = g.state === 'deserted' || g.state === 'fallen';
    const status = home ? $t('main.assignment.returned') : g.state === 'wounded' ? $t('main.assignment.rest', { time: contractWeeks(g.injury) })
      : g.state === 'deserted' ? $t('main.assignment.deserted') : $t('main.assignment.fallen');
    const face = !gone && byId(g.id) ? contractPortrait(g) : campSign(g.state === 'deserted' ? 'boot' : 'swords');
    return `<div class="returnman">${face}<div><b>${esc(g.name)}</b>
      <div class="${home ? 'good' : 'bad'}">${status}</div>${gone ? '' : `<small>${$t('main.assignment.fatigue', { n: g.fatigue })}</small>`}</div></div>`;
  }).join('')}</section>`;
}
function assignmentTotals(r) {
  const stat = (icon, label, n) => `<div>${icon}<div>${label}<b class="${!n ? 'dim' : n < 0 ? 'bad' : 'good'}">${n > 0 ? '+' : ''}${n}</b></div></div>`;
  return `<div class="settlement">
    <div>${campSign('purse')}<div>${$t('main.assignment.paid')}<b class="gold">${$t('main.market.denarii', { n: r.paid })}</b></div></div>
    ${stat(campSign('temple'), $t('main.assignment.favour'), r.favor)}
    ${stat(campSign('arch'), $t('main.assignment.reputation'), r.rep)}
    ${stat(titleCrest(), $t('main.assignment.fame'), r.fame)}</div>`;
}
function assignmentReport(report, n, count) {
  const r = report.result, title = esc(report.title);
  const outcomes = {
    exceptional: $t('main.assignment.exceptional'), success: $t('main.contracts.success'), partial: $t('main.assignment.partial'),
    failed: $t('main.assignment.failed'), recalled: $t('main.assignment.recalled'),
  };
  const progress = count > 1 ? $t('main.assignment.progress', { n, count }) : $t('main.assignment.report');
  return `<div class="assignment">
    <article tabindex="0" aria-label="${title}">
      <header class="freehero">
        <canvas data-evart="fields" width="590" height="190" aria-hidden="true"></canvas>
        ${r ? `<canvas class="portrait" data-folk="patron:${r.patron}" width="96" height="112" aria-hidden="true"></canvas>` : titleCrest()}
        <div><span>${r ? outcomes[r.outcome] : $t('main.assignment.report')}</span><h2>${title}</h2>
          ${r ? `${PATRONS[r.patron].name} · ${TERMS[r.terms].name}` : ''}</div>
      </header>
      ${r ? assignmentTotals(r) : ''}
      <div class="returnbody"><section class="dispatch"><h3>${campSign('map')}${$t('main.assignment.dispatch')}</h3>
        ${report.html}</section>${r ? assignmentParty(r.men) : ''}</div>
    </article>
    <footer><div>${progress}${r ? ` · ${$t('main.assignment.week', { n: r.week })}` : ''}</div>
      <button class="primary" data-act="close">${n < count ? $t('main.assignment.next') : $t('main.okBtn.continue')}</button></footer>
  </div>`;
}
function showReports() {
  if (!G.reports || !G.reports.length || modalQueue.some(isAssignmentReport)) return;
  // Save each dismissal separately so a reload between returns keeps the unread ones.
  G.reports.forEach((r, i) => showModal(assignmentReport(r, i + 1, G.reports.length)));
  SFX.ui('gate');
}

const bestBoutTeam = b => bestTeamOf(b);
// A line on how a bout went.
function boutResLine(r) {
  return `<b class="${r.win ? 'good' : 'bad'}">${r.win ? $t('main.boutResLine.won') : $t('main.boutResLine.lost')}</b>${r.purse ? ` &middot; <span class="gold num">+${r.purse}</span>` : ''}${r.fame ? ` ${$t('main.boutResLine.fame_fame', { fame: r.fame })}` : ''}${r.bet ? ` &middot; <span class="num ${r.bet > 0 ? 'gold' : 'bad'}">${$t('main.boutResLine.wager_v_bet', { v: r.bet > 0 ? '+' : '&minus;', bet: Math.abs(r.bet) })}</span>` : ''}`;
}
// What a card came to, in a few words.
function cardLine(s) {
  return `${$t('main.cardLine.w_won_l_lost_v_v2_denarii_fame', { w: s.w, l: s.l, v: s.purse + s.bet >= 0 ? '+' : '&minus;', v2: Math.abs(s.purse + s.bet), fame: s.fame, v3: s.dead ? ` ${$t('main.cardLine.dead_dead', { dead: s.dead })}` : '' })}`;
}
// The last card and the recent history of the school. The full account of each bout is on its tip.
function lastGames() {
  const L = G.cardLog || []; if (!L.length) return '';
  const C = L[0], s = cardSum(C.rows);
  const rows = C.rows.map(r => `<div class="lrow gres" style="cursor:var(--cur)"${tip($t('main.lastGames.rows.t_against_house_join_fought_it_v', { t: r.t, house: r.house, join: r.men.join(', '), v: r.dead.length ? $t('main.lastGames.rows.join_died', { join: r.dead.join(' and ') }) : '', v2: r.kills ? $t('main.lastGames.rows.kills_slain', { kills: r.kills }) : '', v3: r.exc > 55 ? $t('main.lastGames.rows.roared') : r.exc > 30 ? $t('main.lastGames.rows.was_pleased') : $t('main.lastGames.rows.was_restless') }))}><div class="grow"><span class="t">${r.t}${r.death ? ` <span class="chip red">${$t('main.lastGames.rows.to_the_death')}</span>` : ''} <small class="inl">${$t('main.lastGames.rows.vs_swatch_house', { swatch: swatch(r.houseId), house: r.house })}${r.men.join(', ')}${r.dead.length ? ` ${$t('main.lastGames.rows.join_died_2', { join: r.dead.join(' and ') })}` : ''}</small></span></div><span class="end">${boutResLine(r)}</span></div>`).join('');
  const older = L.slice(1, 4).map(c => `<div class="lrow gres old" style="cursor:var(--cur)"><div class="grow"><span class="t">${$t('main.lastGames.older.week_day_arena', { day: c.day, arena: c.arena })}</span></div><span class="end">${c.rows.length ? cardLine(cardSum(c.rows)) : '<span class="dim">' + (c.away ? $t('main.lastGames.older.the_school_was_away') : $t('main.lastGames.older.no_bout_fought')) + '</span>'}</span></div>`).join('');
  return `<div class="subhead">${$t('main.lastGames.the_last_games_week_day_arena_v', { day: C.day, arena: C.arena, v: C.rows.length ? ` &middot; ${cardLine(s)}${C.passed ? $t('main.lastGames.passed_let_pass', { passed: C.passed }) : ''}` : '' })}</div><div class="panel list tight lastgames">
    ${C.rows.length ? `<div class="gresrows">${rows}</div>` : `<div class="listnote">${C.away ? $t('main.lastGames.the_school_was_on_the_road_and') : $t('main.lastGames.you_sent_no_one_to_the_sand')}</div>`}
    ${older}</div>`;
}
const might = g => Math.round(power(g));

function bookingFace(g) {
  return `<canvas width="48" height="56" data-portrait="${g.id}"></canvas>`;
}
// A bet can only cost what is left after other bouts and the tournament fee.
function boutStake(b) {
  return Math.min(ui.wagers[b.id] || 0, Math.max(0, G.denarii));
}
function wagerButtons(b) {
  const wager = boutStake(b);
  const stakes = [0, 25, 50, 100, 250, 500].filter(w => w <= Math.max(0, G.denarii));
  if (!stakes.includes(wager)) stakes.push(wager);      // the purse has fallen below what he chose
  return stakes.map(w => `<button class="mini ${w === wager ? 'on' : ''}" aria-pressed="${w === wager}" data-act="wagerset" data-v="${b.id}" data-w="${w}">${w || $t('main.booking.none')}</button>`).join('');
}
function boutCard(b) {
  const them = boutEnemies(b).slice().sort((x, y) => power(y) - power(x)), one = them.length === 1 && !them[0].beast ? them[0] : null;
  const face = e => `<canvas width="48" height="56" ${!b.enemies && (b.houseId || b.visitId) ? `data-rportrait="${b.houseId || b.visitId}:${e.id}"` : `data-opponent="${b.id}:${e.id}"`}></canvas>`;
  const foes = them.map(e => e.beast
    ? `<div class="lrow foe" style="cursor:var(--cur)">${face(e)}<div class="grow">${$t('main.boutCard.foes.name_a_beast_it_never_yields_and', { name: e.name })}</div><span class="end num"${tip('power')}>${might(e)}</span></div>`
    : `<div class="lrow lud foe" style="cursor:var(--cur)"${tip(`${e.name} carries ${abilitiesOf(e).map(a => a.name).join(', ') || $t('main.boutCard.foes.no_abilities')}.${e.traits.length ? '\n' + e.traits.map(t => TRAITS[t].name + ': ' + TRAITS[t].desc).join('\n') : ''}`)}>
        ${face(e)}
        <div class="grow"><span class="t">${e.name} ${styleMark(e)} <small class="inl">${RANKS[e.rank] ? RANKS[e.rank].name + ' &middot; ' : ''}${CLASSES[e.cls].name}${!e.vs && e.wins !== undefined ? ` &middot; ${e.wins}W ${e.losses}L` : ''}</small></span>
          <div class="l2"><span class="sks">${STATS.map(k => `<span class="sk">${ic(k)}<b class="num">${e.stats[k]}</b></span>`).join('')}</span><small class="notes">${rivalNote(e)}${vowNote(e)}</small></div></div>
        <span class="end num"${tip('power')}>${might(e)}</span></div>`).join('');
  let body, lineup = '';
  if (b.done) body = b.res ? `<div class="oddsbox foughtbox"><div>${boutResLine(b.res)}</div><small class="dim">${$t('main.boutCard.join_fought_it_v', { join: b.res.men.join(', '), v: b.res.dead.length ? `${$t('main.boutCard.join_did_not_come_back', { join: b.res.dead.join(' and ') })}` : '' })}</small></div>` : `<div class="dim">${$t('main.boutCard.this_bout_has_been_fought')}</div>`;
  else {
    const picks = ui.picks[b.id] || [];
    const avail = G.roster.filter(g => boutFit(b, g)).sort((x, y) => power(y) - power(x));
    const elsewhere = id => Object.keys(ui.picks).some(k => +k !== b.id && (ui.picks[k] || []).includes(id));
    const chips = avail.length
      ? avail.map(g => {
        const worn = g.hp < maxHp(g) * 0.7 || g.fatigue > 60;
        const selected = picks.includes(g.id);
        return `<button class="entrant ${selected ? 'on' : ''} ${worn ? 'worn' : ''}" aria-pressed="${selected}" data-act="pick" data-v="${b.id}" data-w="${g.id}"${tip(`${g.name}: might ${might(g)}. Health ${Math.round(g.hp)} of ${maxHp(g)}, fatigue ${Math.round(g.fatigue)}, morale ${Math.round(g.morale)}.${worn ? $t('main.boutCard.chips.he_is_not_at_his_best_this_week') : ''}${elsewhere(g.id) ? $t('main.boutCard.chips.he_is_already_entered_in_another') : ''}`)}>
          ${bookingFace(g)}<span class="identity"><b>${g.name}</b><small>${CLASSES[g.cls].name}${elsewhere(g.id) ? ` · ${$t('main.boutCard.chips.busy')}` : ''}</small></span>
          <span class="num">${one ? edgeMark(g, one) : ''} ${might(g)}</span><i aria-hidden="true">${selected ? '&#10003;' : '+'}</i></button>`;
      }).join('')
      : `<span class="dim">${b.defence ? $t('main.boutCard.chips.name_cannot_fight_this_week_if', { name: G.title.name }) : b.novice ? $t('main.boutCard.chips.you_have_no_tiro_or_gregarius') : b.style ? $t('main.boutCard.chips.you_have_no_one_fit_who_fights', { STAT_NAMES: STAT_NAMES[b.style].toLowerCase() }) : $t('main.boutCard.chips.no_one_is_fit_to_fight')}</span>`;
    const mine = picks.map(byId);
    const odds = winOdds(mine, boutEnemies(b));
    const ready = picks.length === b.size, best = bestBoutTeam(b), isBest = ready && best && Math.abs(best.p - odds.p) < 0.001;
    const need = ready ? '' : avail.length < b.size ? $t('main.boutCard.it_needs_size_and_only_length_v', { size: b.size, length: avail.length, v: avail.length === 1 ? $t('main.contractCard.is') : $t('main.contractCard.are') }) : $t('main.contractCard.choose_v_more', { v: b.size - picks.length });
    const wager = boutStake(b);
    const sums = $t('main.boutCard.sums.reduce_against_reduce2', { reduce: mine.reduce((n, g) => n + might(g), 0), reduce2: them.reduce((n, e) => n + might(e), 0) });
    const wk = (ui.wkind = ui.wkind || {})[b.id] || 'win', W = WAGER_KINDS[wk], wpay = wagerReturn(100, odds.pay, wk) / 100;
    const kinds = Object.keys(WAGER_KINDS).map(k => `<button class="mini ${k === wk ? 'on' : ''}" aria-pressed="${k === wk}" data-act="wkind" data-v="${b.id}" data-w="${k}"${tip(WAGER_KINDS[k].what)}>${WAGER_KINDS[k].name}</button>`).join('');
    const sb = stakesBlock(b), armed = ui.stakeArm === b.id;
    const sendTip = b.defence ? $t('main.boutCard.sendTip.only_the_champion_may_answer') : b.novice ? $t('main.boutCard.sendTip.send_a_tiro_or_a_gregarius') : b.style ? $t('main.boutCard.sendTip.send_a_man_who_fights_in_the', { STAT_NAMES: STAT_NAMES[b.style].toLowerCase() }) : $t('main.boutCard.sendTip.send_v_the_strongest_are_named', { v: b.size === 1 ? $t('main.boutCard.sendTip.one_fighter') : $t('main.boutCard.sendTip.size_fighters', { size: b.size }) });
    lineup = `<section class="fieldside"><div class="sidehead"><strong${tip(sendTip)}>${$t('main.booking.your_side')} <b class="num">${picks.length}/${b.size}</b></strong>
        ${best ? `<button class="mini" data-act="bbest" data-v="${b.id}" ${isBest ? 'disabled' : ''}${tip($t('main.boutCard.picks_the_fit_men_who_give_the'))}>${isBest ? $t('main.contractCard.best_chosen') : $t('main.contractCard.pick_the_best_aspct', { asPct: asPct(best.p) })}</button>` : ''}</div>
      <div class="lineup ${avail.length > 4 ? 'crowded' : ''}" data-pane="picks-${b.id}" data-pg="arenaMen" data-pg-min="1" data-pg-name="${$t('main.booking.your_side')}">${chips}</div></section>`;
    body = `<div class="bookingfoot">
      ${ready ? `<div class="oddsline"${tip($t('main.boutCard.the_bookmakers_estimate_from'))}><span>${$t('main.boutCard.chance_of_victory')} <b class="num ${odds.p >= 0.5 ? 'good' : 'bad'}">${asPct(odds.p)}</b> <span class="dim">${$t('main.boutCard.might_sums', { sums })}</span></span>${oddsBar(odds.p)}</div>`
        : `<div class="oddsline dim">${need}</div>`}
      <div class="wagerrow"><span class="lbl"${tip('wager')}>${$t('main.boutCard.wager')}</span><div class="acts mini">${wagerButtons(b)}</div><div class="acts mini kinds"${tip($t('main.boutCard.what_you_are_betting_will_happen'))}>${kinds}</div></div>
      <div class="fightrow">
        ${sb ? '' : `<button class="mini ${armed ? 'primary' : ''}" data-act="stakes" data-v="${b.id}"${tip($t('main.boutCard.offer_to_fight_it_sine_missione'))}>${armed ? $t('main.boutCard.sure_to_the_death') : $t('main.boutCard.raise_the_stakes')}</button>`}
        <small class="wagernote dim">${ready ? (wager ? `${$t('main.boutCard.pays_v_at_x_wpay_v2', { v: wagerReturn(wager, odds.pay, wk), wpay, v2: wk === 'win' ? $t('main.boutCard.if_you_win') : wk === 'clean' ? $t('main.boutCard.if_you_win_barely_touched') : $t('main.boutCard.if_you_win_inside_swift_time', { SWIFT_TIME }) })}` : $t('main.boutCard.the_bookmakers_pay_x_wpay_on_you', { wpay, v: wk === 'win' ? '' : ', ' + W.name.toLowerCase() })) : ''}</small><button class="primary" data-act="fight" data-v="${b.id}" ${ready ? '' : 'disabled'}${tip(need || $t('main.boutCard.key_enter'))}>${$t('main.boutCard.to_the_sand')}</button></div></div>`;
  }
  const H = b.houseId && houseOf(b.houseId), above = H && H.prestige > G.fame;
  // What is particular to this bout, if anything is: said once, on the line with the warnings.
  const cond = b.style ? $t('main.boutCard.cond.stat_names_fighters_only', { STAT_NAMES: STAT_NAMES[b.style].toLowerCase() }) : b.captive ? $t('main.boutCard.cond.they_have_nothing_left_to_lose') : b.defence ? $t('main.boutCard.cond.v_s_title_is_staked', { v: G.title ? G.title.name : $t('main.boutCard.cond.your_man') }) : b.title ? $t('main.boutCard.cond.beat_him_and_the_title_is_yours') : b.novice ? $t('main.boutCard.cond.a_tiro_or_a_gregarius_only') : b.grudge ? $t('main.boutCard.cond.win_or_lose_the_feud_cools') : b.called ? $t('main.boutCard.cond.you_challenged_them_be_sure_to') : H && H.grudge >= 25 ? $t('main.boutCard.cond.feudword_between_you', { feudWord: feudWord(H.grudge).toLowerCase() }) : '';
  const warns = [b.death ? `<span>${$t('main.boutCard.warns.v_sine_missione_to_the_death', { v: b.funeral ? $t('main.boutCard.warns.funeral_games') : b.captive ? $t('main.boutCard.warns.the_triumph') : b.raised ? $t('main.boutCard.warns.at_your_asking') : '' })}</span>` : '', b.hunt ? `<span>${$t('main.boutCard.warns.beasts_give_no_quarter')}</span>` : '',
    b.final ? `<span${tip($t('main.boutCard.warns.win_and_you_win_the_campaign', { FINAL_LOSS, FINAL_WAIT }))}>${$t('main.boutCard.warns.lose_before_the_emperor_final', { FINAL_LOSS, FINAL_WAIT })}</span>` : ''].filter(Boolean).join('');
  return `<div class="booking bout ${b.done ? 'done' : ''}">
    <h3><span class="bt"${tip('bout')}>${$t('main.boutCard.bouttitle_vs_swatch_house', { boutTitle: boutTitle(b), swatch: swatch(b.houseId || b.visitId), house: b.house })}</span>
      <span class="stakes"><span${tip('purse')}>${$t('main.boutCard.purse_purse', { purse: b.purse })}</span><span${tip($t('main.boutCard.fame_if_you_win_the_more_excited', { v: above ? $t('main.boutCard.and_this_house_stands_above') : '' }))}>${$t('main.boutCard.fame_fame_v', { fame: b.fame, v: above ? '<i class="gold">&#9650;</i>' : '' })}</span></span></h3>
    ${warns || cond ? `<div class="death boutnote">${warns}${cond ? `<small>${cond}</small>` : ''}</div>` : ''}
    <div class="matchup${b.done ? ' settled' : ''}">
      <section class="fieldside"><div class="sidehead"><strong>${$t('main.booking.opposition')}</strong><span${tip('power')}>${$t('main.booking.might')}</span></div>
        <div class="foelist ${them.length === 1 ? 'duel' : ''}" data-pane="foes-${b.id}">${foes}</div></section>
      ${lineup}
    </div>
    ${body}
  </div>`;
}

function viewArena() {
  return `<div class="fill one"><div>${arenaBooking()}</div></div>`;
}
function arenaBooking() {
  if (!G.bouts) {
    const t = tier(), dg = daysToGames();
    ui.stakeArm = null; ui.watchArm = false;
    const target = TIERS[t + 1] ? TIERS[t + 1].fame : FINAL_FAME;
    const progress = clamp((G.fame - TIERS[t].fame) / (target - TIERS[t].fame), 0, 1);
    const road = TIERS.map((x, i) => `<li class="${i === t ? 'cur' : i < t ? 'past' : ''}"${i === t ? ' aria-current="step"' : ''}>
      <span>${x.name}</span><b class="num">${x.fame}</b>
      ${i === t ? `<i class="tierfill"><i style="width:${100 * progress}%"></i></i>` : ''}</li>`).join('');
    let fitN = 0;
    const ready = G.roster.map(g => {
      const J = jobOf(g), back = J ? J.end - G.day : 0;
      const [word, cls, short] = J ? (back <= dg ? [$t('main.viewArena.ready.away_back_in_back_week_v', { back, v: back === 1 ? '' : 's' }), 'gold', $t('main.viewArena.ready.back_in_back', { back })] : [$t('main.viewArena.ready.away_over_the_games'), 'bad', $t('main.booking.away')])
        : g.injury > dg ? [$t('main.viewArena.ready.injured_injury_weeks_he_will', { injury: g.injury }), 'bad', $t('main.viewArena.ready.injured_injury_d', { injury: g.injury })] : g.injury > 0 ? [$t('main.viewArena.ready.injured_injury_week_v_healed_in', { injury: g.injury, v: g.injury === 1 ? '' : 's' }), 'gold', $t('main.viewArena.ready.mending_injury_d', { injury: g.injury })]
        : g.fatigue > 60 ? [$t('main.viewArena.ready.tired_rest_him_before_the_games'), 'bad', $t('main.booking.tired')] : g.hp < maxHp(g) * 0.7 ? [$t('main.viewArena.ready.hurt_rest_will_mend_him'), 'gold', $t('main.booking.hurt')] : [$t('main.booking.ready'), 'good', ''];
      if (cls !== 'bad') fitN++;
      return `<div class="readyline"${tip(`${g.name}, ${CLASSES[g.cls].name}, might ${might(g)}: ${word}.`)}>${bookingFace(g)}
        <span class="identity"><b>${g.name}</b><small>${CLASSES[g.cls].name} · ${might(g)}</small></span>
        <small class="${cls}">${short || word}</small></div>`;
    }).join('');
    const wait = shutAhead(), shut = arenaShut(), soon = !shut && !!wait;
    return `<div class="bookinggrid waiting">
      <div class="booking preparation" data-pane="quiet">
        <h2>${campSign('arena')}<span>${shut ? $t('main.viewArena.the_arena_is_shut') : $t('main.viewArena.the_arena_is_quiet')} <small>${shut ? $t('main.viewArena.it_opens_in_v_week_v2', { v: wait.left, v2: wait.left === 1 ? '' : 's' }) : $t('main.viewArena.the_next_games_are_in_dg_week_v', { dg, v: dg === 1 ? '' : 's' })}</small></span></h2>
        <div class="quietnote">${shut ? `${$t('main.viewArena.a_greater_arena_is_being_built', { dg })}` : $t('main.viewArena.train_rest_and_arm_your_fighters', { v: soon ? $t('main.viewArena.from_next_week_the_arena_is_shut') : '' })}</div>
        <div class="subhead">${$t('main.viewArena.who_will_be_ready_v', { v: G.roster.length ? $t('main.viewArena.fitn_of_length_as_things_stand', { fitN, length: G.roster.length }) : '' })}</div>
        <div class="readymen ${G.roster.length > 4 ? 'crowded' : ''}">${ready || `<span class="dim">${$t('main.viewArena.you_have_no_fighters')}</span>`}</div>
        ${lastGames()}
      </div>
      <div class="booking road" data-pane="road">
        <h2>${titleCrest()}${$t('main.viewArena.the_road_to_rome')}</h2>
        <ol class="tiers"${tip('fame')}>${road}</ol>
        <small${tip($t('main.viewArena.fame_opens_greater_arenas_with'))}>${$t('main.viewArena.fame_fame_v', { fame: G.fame, v: G.fame < FINAL_FAME ? $t('main.viewArena.the_emperor_summons_at_final', { FINAL_FAME }) : `<span class="gold">${$t('main.viewArena.the_emperor_summons_you')}</span>` })}</small>
        ${festivalNote()}
      </div>
      ${arenaStandings()}
    </div>`;
  }
  // A fighter entered in the tournament is no longer available on any line of the card.
  for (const b of G.bouts) if (!b.done && ui.picks[b.id]) ui.picks[b.id] = ui.picks[b.id].filter(id => byId(id) && boutFit(b, byId(id)));
  const items = (G.tourney ? [{ id: 'lists' }] : []).concat(G.bouts);
  const cur = keepSel('bsel', items);
  const rows = items.map((b, i) => {
    if (b.id === 'lists') return lrow('bsel', 'lists', `${titleCrest()}<div class="grow">${$t('main.viewArena.rows.the_lists_name_eight_fighters', { name: FESTIVALS.tourney.name })}</div>`);
    const bt = b.done ? null : bestBoutTeam(b), chosen = (ui.picks[b.id] || []).map(byId).filter(Boolean);
    return lrow('bsel', b.id, `<span class="boutno" aria-hidden="true">${String(i + (G.tourney ? 0 : 1)).padStart(2, '0')}</span><div class="grow"><span class="t ${b.title ? 'gold' : ''}">${boutTitle(b)}${b.death || b.hunt ? ` <span class="chip red">${$t('main.lastGames.rows.to_the_death')}</span>` : ''}${b.fest ? ` <span class="chip gold"${tip($t('main.viewArena.rows.one_of_the_festivals_own_bouts'))}>${$t('main.viewArena.rows.festival')}</span>` : ''}</span>
        <small>${$t('main.viewArena.rows.vs_swatch_house_might_join_v', { swatch: swatch(b.houseId || b.visitId), house: b.house, join: boutEnemies(b).map(might).join(' + '), v: chosen.length ? ` &middot; <span class="gold">${namesOf(chosen)}</span>` : '' })}</small></div>
        ${b.done ? '' : `<div class="bestodds"${tip(bt ? $t('main.viewArena.rows.the_best_you_could_send_namesof', { namesOf: namesOf(bt.men) }) : $t('main.viewArena.rows.you_have_too_few_men_fit_to'))}>${bt ? `${$t('main.viewContracts.rows.oddsbar_at_best_aspct', { oddsBar: oddsBar(bt.p), asPct: asPct(bt.p) })}` : `<small class="bad">${$t('main.viewArena.rows.too_few_fit')}</small>`}</div>`}
        <span class="end">${b.done ? (b.res ? boutResLine(b.res) : `<span class="dim">${$t('main.viewArena.rows.fought')}</span>`) : `<b class="gold num"${tip('purse')}>${ic('coin')} ${b.purse}</b><small class="num"${tip('fame')}>+${b.fame}</small>`}</span>`, b.done ? 'done' : '');
  }).join('');
  const left = G.bouts.filter(b => !b.done), fit = G.roster.filter(canFight).length, purse = left.reduce((n, b) => n + b.purse, 0);
  const fought = G.bouts.filter(b => b.res).map(b => b.res), CP = left.length ? cardPlan() : null;
  const planned = CP ? Object.keys(CP.plan) : [], same = CP && left.every(b => (CP.plan[b.id] || []).slice().sort().join() === (ui.picks[b.id] || []).slice().sort().join());
  const anyPick = left.some(b => (ui.picks[b.id] || []).length);
  // What else is true of the day (a run of wins, the title, a bout sold, what it has come to so far): a line under the
  // heading, and only when there is something to put in it.
  const more = `${(G.streak || 0) >= 2 ? `<span class="gold"${tip($t('main.viewArena.more.a_run_of_victories_draws_the', { v: G.bestStreak || 0 }))}>${$t('main.viewArena.more.streak_won_running_v_fame', { streak: G.streak, v: Math.round(streakBonus() * 100) })}</span>` : ''}
${titleYours() ? `<span class="gold"${tip($t('main.viewArena.more.your_man_holds_the_championship'))}>${$t('main.viewArena.more.name_is_champion', { name: G.title.name })}</span>` : ''}
${G.fix ? `<span class="bad"><b>${$t('main.viewArena.more.you_have_agreed_to_lose_your')}</b></span>` : ''}${fought.length ? `<span${tip($t('main.viewArena.more.this_weeks_total_so_far_money'))}>${$t('main.viewArena.more.so_far_cardline', { cardLine: cardLine(cardSum(fought)) })}</span>` : ''}`.trim();
  return `<div class="bookinggrid">
    <div class="booking gamecard"><div class="billhead"><h2>${titleCrest()}${$t('main.viewArena.this_weeks_games')}</h2>
        <div class="billcount">
        <span class="${left.length ? 'gold' : ''}">${$t('main.viewArena.length_to_fight', { length: left.length })}</span>
        <span class="${fit ? '' : 'bad'}"${tip($t('main.viewArena.a_man_fights_once_a_week_whoever'))}>${$t('main.viewArena.fit_fit', { fit })}</span>
        ${left.length ? `<span${tip('purse')}>${$t('main.viewArena.purses_purse', { purse })}</span>` : `<span>${$t('main.viewArena.the_games_are_done')}</span>`}</div>
        ${left.length > 1 ? `<div class="acts mini"><button class="mini" data-act="bfill" ${planned.length && !same ? '' : 'disabled'}${tip(planned.length ? $t('main.viewArena.enters_men_in_v_at_once_the', { v: planned.length === left.length ? $t('main.viewArena.every_bout') : $t('main.viewArena.length_of_the_length2_bouts', { length: planned.length, length2: left.length }), v2: CP.skipped.length ? $t('main.viewArena.a_bout_your_best_men_would') : '' }) : $t('main.viewArena.there_is_no_bout_here_that_your'))}>${same && planned.length ? $t('main.viewArena.card_filled') : $t('main.viewArena.fill_the_card')}</button><button class="mini" data-act="bclear" ${anyPick ? '' : 'disabled'}${tip($t('main.viewArena.take_every_man_off_the_card_and'))}>${$t('main.viewArena.clear')}</button></div>` : ''}</div>
      ${more ? `<div class="daymore">${more}</div>` : ''}
      <div class="billrows${items.length > 4 ? ' longbill' : ''}" data-pane="bouts" data-pg="bouts" data-pg-min="1" data-pg-name="${$t('main.viewArena.this_weeks_games')}">${rows}</div>${festivalNote(true)}</div>
    <div class="bookingdetail" data-pane="booking-${cur ? cur.id : 0}">${cur ? (cur.id === 'lists' ? tourneyPanel() : boutCard(cur)) : ''}</div>
  </div>`;
}

// The school's record, who holds the title, and the best in the province.
function arenaStandings() {
  const T = G.title, holder = titleHolder(), W = G.tally.wins, L = G.tally.losses;
  const ranks = arenaRanks(7).map((x, n) => `<div class="rankrow ${x.h === null ? 'yours' : ''}"><b class="num">${n + 1}</b><span class="nm">${x.h === null ? '' : swatch(x.h)}${x.g.name}${holder === x.g ? ` <span class="chip gold"${tip($t('main.arenaStandings.ranks.he_holds_the_championship_of_the'))}>${$t('main.arenaStandings.ranks.champion')}</span>` : ''}</span><small>${x.h === null ? $t('main.arenaStandings.ranks.yours') : houseDef(x.h).name}</small><small class="num">${x.g.wins || 0}W ${x.g.losses || 0}L</small><b class="num"${tip('power')}>${might(x.g)}</b></div>`).join('');
  return `<div class="booking standings" data-pane="standings">
    <h2>${campSign('swords')}${$t('main.booking.standings')}</h2>
    <div class="kvs three">
      <div>${$t('main.arenaStandings.record_w_l', { W, L })}<small${tip($t('main.arenaStandings.festival_crowns_held_by_the', { v: Object.keys(G.trophies || {}).map(k => `${FESTIVALS[k].name} \u00d7${G.trophies[k]}`).join(', ') || $t('main.arenaStandings.none_yet') }))}>${W + L ? Math.round(W / (W + L) * 100) + '%' + (trophies() ? '' : ' won') : $t('main.arenaStandings.no_bout_fought_yet')}${trophies() ? ` &middot; <i class="gold" style="font-style:normal">${trophies()} crown${trophies() === 1 ? '' : 's'}</i>` : ''}</small></div>
      <div${tip($t('main.arenaStandings.each_win_in_a_row_adds_2_to_the'))}><span>${$t('main.arenaStandings.won_running')}</span><b class="num ${(G.streak || 0) >= 2 ? 'gold' : ''}">${G.streak || 0}</b><small>${$t('main.arenaStandings.longest_v', { v: G.bestStreak || 0 })}</small></div>
      <div${tip($t('main.arenaStandings.from_the_second_arena_up_there'))}><span>${$t('main.arenaStandings.ranks.champion')}</span><b class="${T && T.house === null ? 'gold' : ''}" style="font-size:15px">${holder ? holder.name : '&mdash;'}</b><small>${!holder ? (tier() < 1 ? $t('main.arenaStandings.the_pits_crown_no_one') : $t('main.arenaStandings.the_title_stands_empty')) : T.house === null ? $t('main.arenaStandings.yours_defences_defence_v', { defences: T.defences, v: T.defences === 1 ? '' : 's' }) : houseDef(T.house).name}</small></div>
    </div>
    <div class="sendhead"><span>${$t('main.arenaStandings.the_best_in_the_province')}</span></div><div class="ranks">${ranks}</div></div>`;
}

// What the dealer is asking against what the man is worth: only a scout can tell you.
function dealOf(m) {
  const r = m.price / Math.max(1, value(m) + (m.gear && m.gear.weapon ? itemPrice(m.gear.weapon) * 0.6 : 0));
  return r < 1.07 ? ['good', $t('main.dealOf.fair_price'), $t('main.dealOf.your_scout_says_the_dealer_is')] : r > 1.17 ? ['bad', $t('main.dealOf.dear'), $t('main.dealOf.your_scout_says_the_dealer_is_2')] : null;
}
// How he would sit among the men you have.
function fitNotes(m) {
  const mine = G.roster, out = [], st = styleOf(m);
  if (!mine.length) return [$t('main.fitNotes.he_would_be_your_first_fighter')];
  const weaker = mine.filter(g => rating(g) < rating(m)).length;
  const tied = !weaker && mine.some(g => rating(g) === rating(m));
  out.push(weaker === mine.length ? `<b class="good">${$t('main.fitNotes.stronger_than_every_man_you_have')}</b>` : weaker ? $t('main.fitNotes.stronger_than_weaker_of_your', { weaker, length: mine.length }) : tied ? $t('main.market.tie') : $t('main.fitNotes.weaker_than_every_man_you_have_v', { v: mine.length === 1 ? '' : $t('main.fitNotes.this_week') }));
  const same = mine.filter(g => g.cls === m.cls).length;
  out.push(same ? $t('main.fitNotes.you_have_same_name_v_already', { same, name: CLASSES[m.cls].name, v: same === 1 ? '' : $t('main.fitNotes.fighters') }) : `<b class="good">${$t('main.fitNotes.your_first_name', { name: CLASSES[m.cls].name })}</b>`);
  if (st) {
    const n = mine.filter(g => styleOf(g) === st).length, by = mine.filter(g => styleOf(g) === STYLE_LOSES[st]).length;
    out.push(n ? $t('main.fitNotes.n_of_your_men_v_in_the_stat', { n, v: n === 1 ? $t('main.fitNotes.fights') : $t('main.fitNotes.fight'), STAT_NAMES: STAT_NAMES[st].toLowerCase() }) : `${$t('main.fitNotes.no_one_of_yours_fights_in_the', { STAT_NAMES: STAT_NAMES[st].toLowerCase(), STAT_NAMES2: STAT_NAMES[STYLE_BEATS[st]].toLowerCase(), v: by ? '' : $t('main.fitNotes.whom_nobody_of_yours_beats') })}`);
  }
  return out;
}

// A bid and a sale are final. Only the matching review can commit the displayed amount.
const marketReview = (act, id, amount) => `<div class="marketdialog" data-review="${act}-${id}-${amount}">`;
function marketDialog(g, title, text, figures, act = '', amount = 0, label = '') {
  showModal(`${marketReview(act, g.id, amount)}
    <div class="lothead"><canvas class="portrait" width="192" height="224" aria-hidden="true"></canvas>
      <div><h2>${title}</h2><b>${esc(g.name)}</b><div>${$t('main.viewMarket.card.name_of_origin', { name: CLASSES[g.cls].name, origin: g.origin })}</div></div>
    </div>
    <p>${text}</p>
    <div class="lotfigures">${figures.map(([name, value]) => `<div>${name}<b>${value}</b></div>`).join('')}</div>
    <div class="lotactions">${act ? `<button data-act="close">${$t('main.saveActions.cancel')} <span class="key">Esc</span></button>
      <button class="primary" data-act="${act}" data-v="${g.id}" data-w="${amount}">${label}</button>` : `<button class="primary" data-act="close">${$t('main.okBtn.continue')}</button>`}</div>
  </div>`);
  const face = $('#modalBox .lothead .portrait');
  if (face && face.getContext) drawPortrait(face, g, 0);
}

// The market keeps a separate selection for each side of the counter.
function marketRow(m, selling, lot, scout) {
  const deal = !selling && !lot && scout && dealOf(m);
  const marks = [];
  if (selling && m.away) marks.push($t('main.viewMarket.mine.away'));
  if (lot) marks.push($t('main.market.auction'));
  if (!selling && !lot) {
    if (m.held) marks.push($t('main.viewMarket.rows.held'));
    if (m.kept) marks.push($t('main.viewMarket.rows.kept_for_you'));
    if (m.ordered) marks.push($t('main.viewMarket.rows.sent_for'));
    if (m.levy) marks.push($t('main.viewMarket.rows.from_the_magistrate'));
    if (m.spoils) marks.push($t('main.viewMarket.rows.spoils'));
    if (m.tried) marks.push($t('main.viewMarket.card.tried'));
  }
  const price = selling ? sellPrice(m) : lot ? lot.worth : m.price, why = selling ? '' : lot ? auctionBlock(price) : buyBlock(m);
  return lrow(selling ? 'mseller' : 'msel', m.id, `<canvas width="96" height="112" ${selling ? 'data-portrait' : 'data-mportrait'}="${m.id}" aria-hidden="true"></canvas>
    <div class="grow"><span class="t">${esc(m.name)} <em>${CLASSES[m.cls].name}</em></span>
      <div class="marketmarks"><b${tip('rating')}>${$t('main.market.power', { n: rating(m) })}</b>
        ${STATS.map(k => `<span${tip(k)}>${ic(k)}${m.stats[k]}</span>`).join('')}
        ${!selling && (scout || m.tried) ? `<span${tip('talent')}>${$t('main.market.potential', { n: potential(m) })}</span>` : ''}
        ${marks.map(mark => `<strong>${mark}</strong>`).join('')}</div></div>
    <div class="marketprice"${why ? tip(why) : ''}><b class="${why ? 'bad' : 'gold'}">${lot ? $t('main.market.bid') : $t('main.viewMarket.rows.price_price', { price })}</b>
      ${lot ? `<small>${$t('main.market.worth_n', { n: price })}</small>` : deal ? `<small class="${deal[0]}"${tip(deal[2])}>${deal[1]}</small>` : ''}</div>`, lot ? 'prizelot' : '');
}

function marketCompare(g, selling) {
  const others = G.roster.filter(m => m !== g);
  if (!others.length) return `<p>${selling ? $t('main.market.only') : $t('main.fitNotes.he_would_be_your_first_fighter')}</p>`;
  const row = m => `<tr><th scope="row">${esc(m.name)} <em>${CLASSES[m.cls].name}</em></th><td>${rating(m)}</td>
    ${STATS.map(k => `<td>${m.stats[k]}</td>`).join('')}</tr>`;
  return `${selling ? '' : `<div class="marketfit">${fitNotes(g).join(' ')}</div>`}
    <table class="markettotals"><thead><tr><th>${$t('main.market.fighter')}</th><th>${$t('main.manPage.power')}</th>
      ${STATS.map(k => `<th${tip(k)}>${ic(k)}<span class="sr">${STAT_NAMES[k]}</span></th>`).join('')}</tr></thead>
    <tbody>${row(g)}${others.sort((a, b) => rating(b) - rating(a)).map(row).join('')}</tbody></table>`;
}

function marketFacts(g, tab, selling, lot, hidden) {
  if (tab === 'compare') return marketCompare(g, selling);
  if (tab === 'traits') {
    const bg = BACKGROUNDS[g.bg];
    return `<div class="marketfit"><b>${CLASSES[g.cls].name}</b> ${CLASSES[g.cls].desc}</div>
      ${bg && bg.name ? `<p><b>${bg.name}</b> ${bg.desc}</p>` : ''}
      ${g.traits.map(t => `<p><b class="${TRAITS[t].good ? 'good' : 'bad'}">${TRAITS[t].name}</b> ${TRAITS[t].desc}</p>`).join('') || $t('main.traitList.no_notable_traits')}`;
  }
  if (tab === 'abil') {
    const known = abilitiesKnown(g), next = STATS.map(k => {
      const a = abilityNext(g, k);
      return a ? `<p>${ic(k)} <b>${$t('main.market.unlock', { skill: STAT_NAMES[k], n: a.at, name: a.name })}</b> ${a.desc}</p>` : '';
    }).join('');
    return `${known.map(a => `<p><b class="good">${a.name}</b> ${a.desc}</p>`).join('') || $t('main.viewMarket.card.knows_no_abilities_yet_a_skill')}
      ${next ? `<h4>${$t('main.market.next')}</h4>${next}` : ''}`;
  }
  return `<div class="traininglines">${statRows(g, hidden, true)}</div>
    ${hidden ? `<div class="marketnote">${lot ? $t('main.market.lot_hidden') : $t('main.market.talent_hidden')}</div>` : ''}
    ${selling ? '' : `<div class="marketfit">${fitNotes(g).slice(0, 2).join(' ')}</div>`}`;
}

function marketCard(g, selling, lot, scout) {
  const tab = RTABS.some(t => t[0] === ui.rtab) ? ui.rtab : 'stats', hidden = !selling && !scout && !g.tried;
  return `<div class="marketcard">
    <div class="marketface">
      <canvas class="portrait" width="192" height="224" ${selling ? 'data-portrait' : 'data-mportrait'}="${g.id}" aria-hidden="true"></canvas>
      <div><h3>${esc(g.name)} ${styleMark(g)}</h3>
        <div>${$t('main.viewMarket.card.name_of_origin', { name: CLASSES[g.cls].name, origin: g.origin })} &middot; ${$t('main.market.record', { w: g.wins, l: g.losses })}</div>
        <div>${ratingLine(g, hidden)} &middot; ${$t('main.market.health', { n: maxHp(g) })}</div>
        ${g.gear && g.gear.weapon ? `<div class="marketarm">${selling ? '' : itemArt(g.gear.weapon, 36)}<span>${itemTag(g.gear.weapon)}</span></div>` : ''}
      </div>
    </div>
    <div class="markettabs">${RTABS.map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-act="rtab" data-v="${k}" aria-pressed="${k === tab}">${n}</button>`).join('')}</div>
    <div class="marketfacts pane" data-pane="recruit-${g.id}-${tab}">${marketFacts(g, tab, selling, lot, hidden)}</div>
  </div>`;
}

// The price on a held recruit already includes the deposit.
function marketBuy(g, scout) {
  const why = buyBlock(g), deal = scout && dealOf(g), cost = holdCost(g), trial = tryCost();
  const action = (act, label, note, blocked) => `<button data-act="${act}" data-v="${g.id}"${blocked ? ' disabled' : ''}>${label}<small>${note}</small></button>`;
  return `<div class="mktcost"><h4>${$t('main.market.asking')}</h4><b>${$t('main.market.denarii', { n: g.price })}</b></div>
    <div class="mktterms">${$t('main.viewMarket.rows.v_a_point', { v: Math.round(g.price / rating(g)) })}${deal ? ` &middot; <b class="${deal[0]}"${tip(deal[2])}>${deal[1]}</b>` : ''}</div>
    <button class="primary mktbuy" data-act="buy" data-v="${g.id}" aria-keyshortcuts="B"${why ? ` disabled${tip(why)}` : ''}>${$t('main.market.buy', { name: esc(g.name) })} <span class="key">B</span></button>
    <div class="mktterms${why ? ' bad' : ''}">${why || $t('main.market.left', { n: G.denarii - g.price })}</div>
    <div class="mktoptions">
      ${action('mhaggle', $t('main.viewMarket.card.haggle'), g.haggled ? $t('main.market.haggled') : $t('main.market.odds', { n: Math.round(haggleChance() * 100) }), g.haggled)}
      ${action('mhold', g.held ? $t('main.viewMarket.rows.held') : g.kept ? $t('main.viewMarket.rows.kept_for_you') : $t('main.viewMarket.card.hold_holdcost', { holdCost: cost }),
        g.held ? $t('main.market.held') : g.kept ? $t('main.market.kept') : G.denarii < cost ? $t('sim.raiseBlock.you_are_v_denarii_short', { v: cost - G.denarii }) : $t('main.market.deposit'), g.held || g.kept || G.denarii < cost)}
      ${scout ? '' : action('mtry', g.tried ? $t('main.viewMarket.card.tried') : $t('main.market.trial', { n: trial }),
        g.tried ? $t('main.market.revealed') : G.denarii < trial ? $t('sim.raiseBlock.you_are_v_denarii_short', { v: trial - G.denarii }) : $t('main.market.trial_hint'), g.tried || G.denarii < trial)}
    </div>`;
}

function marketLot(A) {
  const H = houseDef(A.h), full = G.roster.length >= capacity();
  const notes = [$t('main.market.at_value'), $t('main.market.above'), $t('main.market.top')];
  return `<div class="mktcost"><h4>${$t('main.market.auction')}</h4><b>${$t('main.market.worth_n', { n: A.worth })}</b></div>
    <p>${$t('main.market.against', { lanista: H.lanista, house: H.name })}</p>
    ${full ? `<p class="bad">${auctionBlock(A.worth)}</p>` : ''}
    <div class="mktoptions">${auctionBids(A).map((amount, i) => {
      const why = auctionBlock(amount);
      return `<button data-act="mbid" data-v="${amount}" data-w="${A.g.id}"${why ? ' disabled' : ''}>
        ${$t('main.market.bid_n', { n: amount })}<small>${full ? notes[i] : why || notes[i]}</small></button>`;
    }).join('')}</div>
    ${dealer() >= 15 ? `<div class="dealmsg">${$t('main.viewMarket.card.the_dealer_behind_his_hand_they', { v: Math.round(A.cap / 25) * 25 })}</div>` : ''}
    ${full ? '' : `<div class="mktterms">${$t('main.market.one_bid')}</div>`}`;
}

function marketSale(g) {
  const friends = bondsOf(g).filter(b => b.type === 'friend'), kit = SLOTS.filter(k => g.gear && g.gear[k]);
  return `<div class="mktcost"><h4>${$t('main.market.offer')}</h4><b>${$t('main.market.denarii', { n: sellPrice(g) })}</b></div>
    <div class="mktterms">${$t('main.market.cut', { percent: dealer() >= 15 ? 60 : 50, n: value(g) })}</div>
    <button class="primary mktbuy" data-act="msale" data-v="${g.id}"${g.away ? ' disabled' : ''}>${$t('main.market.sell', { name: esc(g.name) })}</button>
    ${g.away ? `<p class="bad">${$t('main.market.away')}</p>` : `<div class="mktterms">${$t('main.market.after_sale', { n: G.denarii + sellPrice(g) })}</div>`}
    ${G.roster.length === 1 ? `<p class="bad">${$t('main.market.only')}</p>` : ''}
    ${friends.length ? `<p>${$t('main.market.friends', { names: friends.map(b => esc(b.other.name)).join(', ') })}</p>` : ''}
    ${kit.length ? `<div class="marketkit" aria-hidden="true">${kit.map(k => itemArt(g.gear[k], 36)).join('')}</div>
      <p>${$t('main.market.kit', { items: kit.map(k => itemName(g.gear[k])).join(', ') })}</p>` : ''}`;
}

function viewMarket() {
  const A = G.auction, lot = A && !A.done ? A : null, scout = staffLvl('scout');
  const stock = lot ? [lot.g, ...G.market] : G.market, free = Math.max(0, capacity() - G.roster.length), dg = daysToMarket() || MARKET_EVERY;
  const restock = dg === 1 ? $t('main.market.stock_one') : $t('main.market.stock', { n: dg });
  if (!G.roster.length) ui.mside = 'buy';
  const selling = ui.mside === 'sell', list = selling ? G.roster : stock;
  const g = keepSel(selling ? 'mseller' : 'msel', list), auction = lot && g === lot.g;
  const msg = saidThisWeek('mktMsg'), note = !selling && g && msg && msg.id === g.id ? msg : saidThisWeek('marketReceipt');
  return `<div class="fill one"><div class="trade marketdesk">
    <div class="marketbar"><h2>${titleCrest()}${$t('main.market.title')}</h2>
      <span${tip('denarii')}>${campSign('purse')}<b>${$t('main.market.denarii', { n: G.denarii })}</b></span>
      <span class="${free ? '' : 'bad'}"${tip($t('main.viewMarket.each_man_needs_a_cell_each'))}>${$t('main.viewMarket.max_cell_v_free', { max: free, v: free === 1 ? '' : 's' })}</span>
      <span${tip($t('main.viewMarket.the_dealer_brings_new_men_every'))}>${restock}</span>
      <span${tip($t('main.viewMarket.your_standing_with_the_dealer', { dealer: dealer(), v: dealerNext(dealer()) ? $t('main.viewMarket.dealernext_more_to_the_next', { dealerNext: dealerNext(dealer()) }) : '' }))}>${$t('main.market.standing', { name: dealerWord(dealer()) })}</span>
      <span${tip(scout ? $t('main.viewMarket.your_scout_shows_each_mans') : TIPS.hidden)}>${campSign('eye')}${scout ? $t('main.market.scout') : $t('main.market.no_scout')}</span>
      ${G.marketOrder ? `<strong>${$t('main.market.ordered', { name: CLASSES[G.marketOrder].name })}</strong>` :
        `<button data-act="mrequest">${$t('main.market.request', { n: orderCost() })}</button>`}
    </div>
    <div class="marketfloor">
      <div class="marketlist">
        ${G.roster.length ? paneTabs('mside', [['buy', $t('main.viewMarket.for_sale'), stock.length], ['sell', $t('main.market.sell_tab'), G.roster.length, $t('main.viewMarket.what_the_dealer_would_pay_for')]]) : ''}
        ${note ? `<div role="status" class="dealmsg${note.ok === false ? ' bad' : ''}">${note.text}</div>` : ''}
        <div class="pane" data-pane="market">
          <div data-pg="${selling ? 'sellmen' : 'market'}" data-pg-min="1" data-pg-name="${selling ? $t('main.viewMarket.your_men') : $t('main.viewMarket.for_sale')}">
            ${list.map(m => marketRow(m, selling, lot && m === lot.g ? lot : null, scout)).join('')}
          </div>
          ${!selling && A && A.done ? `<div class="dealmsg">${A.won ? $t('main.market.won', { name: esc(A.g.name), amount: A.bid }) : $t('main.viewMarket.lotNote.name_the_prize_lot_went_to_name2', { name: esc(A.g.name), name2: houseDef(A.h).name, cap: A.cap, bid: A.bid })}</div>` : ''}
        </div>
      </div>
      ${g ? `<div class="marketdetail" data-pane="trade-${g.id}">
        ${marketCard(g, selling, auction, scout)}
        <div class="marketdeal pane" data-pane="deal-${g.id}">${selling ? marketSale(g) : auction ? marketLot(lot) : marketBuy(g, scout)}</div>
      </div>` : `<div class="marketempty">${campSign('purse')}<h3>${$t('main.viewMarket.rows.the_dealer_has_nothing_left')}</h3>
        <p>${restock}</p></div>`}
    </div>
  </div></div>`;
}

// Where morale settles on these rations, with the cook and the Temple counted in.
const moraleAt = i => Math.min(100, moraleBase(i));
const grade = (n, of) => `<span class="pips" role="img" aria-label="${$t('main.grade.n_of_v', { n, v: of || 3 })}">${'●'.repeat(n)}${'○'.repeat(Math.max(0, (of || 3) - n))}</span>`;

// The buildings of the school itself are improved at the school; the rest belong to the house.
const SCHOOL_FACS = ['barracks', 'ground', 'infirmary', 'baths', 'stables', 'eagle'];
// One measure to compare at a glance, with all the effects in the building's tip.
const SCHOOL_BENEFITS = {
  barracks: [$t('main.school.cellsLabel'), l => 3 + 2 * l],
  ground: [$t('main.school.training'), l => '+' + 20 * l + '%'],
  infirmary: [$t('main.school.health'), l => (22 + 8 * l) + '%'],
  baths: [$t('main.school.fatigue'), l => 30 + 8 * l],
  stables: [$t('main.school.march'), l => '+' + 12 * l + '%'],
  eagle: [$t('main.school.sight'), l => '+' + 20 * l + '%']
};
// The tools and animals of the yard, in the same gold as the signs above the columns.
function schoolSign(k) {
  if (k === 'barracks') return campSign('arch');
  if (k === 'ground') return campSign('swords');
  const mark = {
    infirmary: 'M11 3H13V21H11ZM6 5Q1 9 10 11L15 12Q21 14 14 18V16Q18 14 14 14L8 12Q0 10 4 5ZM15 5L18 3L21 6L18 8L14 7Z M9 14V16Q6 18 11 20V22Q2 19 9 14Z',
    baths: 'M1 12H23V14H1ZM3 15H21Q20 20 17 20V22H15V20H9V22H7V20Q4 20 3 15ZM6 11Q2 8 6 4Q5 7 8 8L7 11ZM12 10Q7 6 13 1Q10 5 14 7L13 10ZM18 11Q14 8 19 4Q17 7 20 9L19 11Z',
    stables: 'M2 8L14 6L17 11H13V17H5L2 14ZM14 6L16 2L17 5L20 2L20 6L23 10L22 12L18 10L17 16L14 15ZM5 16H8L6 22H4ZM13 16H16L18 22H16ZM3 9L1 16L0 12L1 9Z',
    eagle: 'M10 10L5 7L0 3L1 9L5 12L1 11L4 15L10 14L7 21L12 19L17 21L14 14L20 15L23 11L19 12L23 9L24 3L19 7L14 10L14 6L17 6L15 4H11Z'
  };
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="${mark[k]}"/></svg>`;
}

function facTile(k) {
  const f = FACILITIES[k], level = facLvl(k), max = facMax(k), full = level >= max, cost = FAC_COST[level], need = facNeed(k);
  const info = $t('main.school.effects', { description: f.desc, now: f.effect(level) }) + (full ? '' : $t('main.school.next', { next: f.effect(level + 1) })) + (need ? '\n' + need : '');
  if (!SCHOOL_FACS.includes(k)) {
    return `<div class="htile"${tip(info)}><div class="hh"><b>${f.name}</b>${grade(level, max)}</div>
      <small>${f.effect(level)}.</small>
      ${full ? `<span class="done">${$t('main.facTile.fully_built')}</span>` : `<button class="mini" data-act="build" data-v="${k}" ${G.denarii < cost || need ? 'disabled' : ''}>${$t('main.facTile.verb.improve')} &mdash; ${cost}</button>`}</div>`;
  }
  const [name, at] = SCHOOL_BENEFITS[k], verb = k === 'eagle' ? (level ? $t('main.facTile.verb.train') : $t('main.facTile.verb.buy')) : $t('main.facTile.verb.improve');
  const short = !full && cost > G.denarii, reason = need ? $t('main.school.needs') : short ? $t('main.school.short', { n: cost - G.denarii }) : '';
  return `<div class="schoolwork"${tip(info)}>
    <div class="workname"><b>${schoolSign(k)}${f.name}</b>${grade(level, max)}</div>
    <div class="workgain">${name} <b>${at(level)}</b>${full ? '' : ` <span>&rarr; ${at(level + 1)}</span>`}</div>
    <div class="workcost">${full ? `<span class="good">✓ ${k === 'eagle' ? $t('main.facTile.fully_trained') : $t('main.facTile.fully_built')}</span>` : `${reason ? `<small>${reason}</small>` : ''}
      <button class="mini" data-act="build" data-v="${k}" ${short || need ? 'disabled' : ''} aria-label="${esc($t('main.school.improve', { verb, name: f.name, cost }))}">${verb} · ${cost}</button>`}</div>
  </div>`;
}

// A post in the household: who holds it, with what he may be raised to, or the empty post and how to fill it.
function staffTile(k) {
  const r = STAFF_ROLES[k], st = G.staff[k], armed = ui.fireArm === k, offers = G.hires.filter(h => h.role === k).length;
  const face = `<canvas class="portrait" width="48" height="46" data-folk="post:${k}"></canvas>`;      // whoever holds it, or the wall where he would stand
  return st
    ? `<div class="htile faced"${tip($t('main.staffTile.desc_name_staff_grades_has_held', { desc: r.desc(st.skill), name: st.name, STAFF_GRADES: STAFF_GRADES[st.skill].toLowerCase(), servedDays: servedDays(st), v: servedDays(st) === 1 ? '' : 's' }))}>${face}<div class="hh"><b>${r.name}</b></div><div class="hsub"><b>${st.name}</b>${grade(st.skill, staffMax(k))}</div>
        <small class="num">${st.wage ? $t('main.staffTile.wage_a_week', { wage: st.wage }) : $t('main.staffTile.no_wage')}</small>
        <div class="hbtns">${st.skill < staffMax(k) ? `<button class="mini ${raiseBlock(k) ? '' : 'primary'}" data-act="raise" data-v="${k}" ${raiseBlock(k) ? 'disabled' : ''}${tip($t('main.staffTile.raise_him_to_staff_grades_desc', { STAFF_GRADES: STAFF_GRADES[st.skill + 1].toLowerCase(), desc: r.desc(st.skill + 1), v: st.wage ? $t('main.staffTile.and_his_wage_goes_to_v_a_week', { v: 1 + 2 * (st.skill + 1) }) : '', raiseDays: raiseDays(st), v2: raiseBlock(k) ? '\n' + raiseBlock(k) : '' }))}>${$t('main.staffTile.raise_raisecost', { raiseCost: raiseCost(st) })}</button>` : ''}<button class="mini ${armed ? 'primary' : ''}" data-act="fire" data-v="${k}"${tip($t('main.staffTile.dismissing_him_saves_his_wage'))}>${armed ? $t('main.viewMarket.mine.sure') : $t('main.staffTile.dismiss')}</button></div></div>`
    : `<div class="htile vacant faced"${tip($t('main.staffTile.a_journeyman_would_give_desc', { desc: r.desc(1) }))}>${face}<div class="hh"><b>${r.name}</b></div>
        <small>${r.desc(1)}</small>
        ${offers ? '' : `<div class="hbtns"><button class="mini" data-act="seek" data-v="${k}" ${seekBlock(k) ? 'disabled' : ''}${tip($t('main.staffTile.pay_to_send_for_one_a_name_will', { name: r.name.toLowerCase(), v: $t('main.staffTile.in_the_hall'), v2: seekBlock(k) ? '\n' + seekBlock(k) : '' }))}>${G.hireOrder === k ? $t('main.viewMarket.rows.sent_for') : $t('main.staffTile.send_for_one_seekcost', { seekCost: seekCost() })}</button></div>`}</div>`;
}
// A man looking for a place: what he would give, against whoever holds the post now.
function hireTile(h) {
  const cur = G.staff[h.role], better = cur && h.skill > cur.skill, worse = cur && h.skill < cur.skill, dw = cur ? h.wage - cur.wage : h.wage;
  const note = cur ? `${better ? $t('main.hireTile.note.better') : worse ? $t('main.hireTile.note.worse') : $t('main.hireTile.note.no_better')} than ${cur.name}, your ${STAFF_GRADES[cur.skill].toLowerCase()}; wages ${dw > 0 ? $t('main.hireTile.note.rise_by_dw', { dw }) : dw < 0 ? $t('main.hireTile.note.fall_by_v', { v: -dw }) : $t('main.hireTile.note.stay_the_same')}.` : $t('main.hireTile.note.fills_an_empty_post');
  const details = `<div class="hh"><b>${esc(h.name)}</b>${grade(h.skill)}</div><small>${$t('main.staffTile.wage_a_week', { wage: h.wage })}${h.sought ? ` · ${$t('main.viewMarket.rows.sent_for')}` : ''}</small>`;
  return `<div class="htile hire faced"${tip(`${STAFF_ROLES[h.role].desc(h.skill)}\n${note}`)}><canvas class="portrait" width="48" height="46" data-folk="hire:${h.id}"></canvas>${details}
    <button class="mini ${worse ? '' : 'primary'}" data-act="hire" data-v="${h.id}" ${G.denarii < h.fee ? 'disabled' : ''}>${cur ? $t('main.hireTile.replace') : $t('main.hireTile.hire')} &mdash; ${h.fee}</button></div>`;
}
// Buildings that stand somewhere else in town, the post that goes with the forge, and the one kept at the school.
const ELSEWHERE_FACS = { shrine: $t('main.TAB_NAMES.patrons.patrons') }, SMITH_POSTS = ['faber'], LUDUS_POSTS = ['doctore'], AWAY_POSTS = SMITH_POSTS.concat(LUDUS_POSTS);
function facButton(k) {
  const f = FACILITIES[k], l = G.fac[k] || 0, cost = FAC_COST[l], top = facMax(k), short = l < top && G.denarii < cost;
  return `<button class="mini facbtn" data-act="build" data-v="${k}" ${l >= top || short ? 'disabled' : ''}${tip(`${f.name}: ${f.desc}\nNow: ${f.effect(l)}.${l < top ? `\nNext, for ${cost} denarii: ${f.effect(l + 1)}.${short ? $t('main.facButton.you_are_v_denarii_short', { v: cost - G.denarii }) : ''}` : $t('main.facButton.fully_built')}`)}>${f.name} ${grade(l, top)} · ${l >= top ? $t('main.facTile.fully_built') : $t('main.market.denarii', { n: cost })}${short ? ` · ${$t('main.school.short', { n: cost - G.denarii })}` : ''}</button>`;
}
// The doctore and armourer each show their fee, wage and effect where they work.
function schoolPost(k) {
  const role = STAFF_ROLES[k], st = G.staff[k], offers = G.hires.filter(h => h.role === k);
  const face = `<canvas class="portrait" width="48" height="56" data-folk="post:${k}"></canvas>`;
  const wage = n => n ? $t('main.staffTile.wage_a_week', { wage: n }) : $t('main.staffTile.no_wage');
  const identity = (portrait, man) => `<div class="schoolperson">${portrait}<div><b>${esc(man.name)}</b>
    <div>${STAFF_GRADES[man.skill]} · ${wage(man.wage)}</div><small>${role.desc(man.skill)}</small></div></div>`;
  const next = st && st.skill < staffMax(k) ? st.skill + 1 : 0;
  const why = next ? raiseBlock(k) : '', seek = !st && !offers.length ? seekBlock(k) : '';
  const empty = st ? '' : `<div class="schoolperson">${face}<div><b>${$t('main.schoolPost.empty.post_vacant')}</b><div>${k === 'faber' ? role.desc(1) : $t('main.schoolPost.empty.hire_a_doctore_to_unlock')}</div></div></div>
    ${offers.length ? '' : `<div class="schoolactions"><button class="mini" data-act="seek" data-v="${k}" ${seek ? 'disabled' : ''}>${G.hireOrder === k ? $t('main.viewMarket.rows.sent_for') : $t('main.staffTile.send_for_one_seekcost', { seekCost: seekCost() })}</button>
      <small>${G.hireOrder === k || !seek ? $t('main.schoolPost.empty.arrives_next_market_week') : seek}</small></div>`}`;
  const held = st ? `${identity(face, st)}
    ${next ? `<div class="postraise">${$t('main.school.raise', { grade: STAFF_GRADES[next], wage: wage(st.wage ? 1 + 2 * next : 0) })}${why ? `<small>${why}</small>` : ''}</div>` : ''}
    <div class="schoolactions">${ui.fireArm === k
      ? `<button class="mini primary" data-act="fire" data-v="${k}">${$t('main.school.confirm', { name: esc(st.name) })}</button><button class="mini" data-act="keepstaff">${$t('main.saveActions.cancel')}</button>`
      : `${next ? `<button class="mini" data-act="raise" data-v="${k}" ${why ? 'disabled' : ''}${tip(why || role.desc(next))}>${$t('main.staffTile.raise_raisecost', { raiseCost: raiseCost(st) })}</button>` : ''}
        <button class="mini" data-act="fire" data-v="${k}"${tip($t('main.staffTile.dismissing_him_saves_his_wage'))}>${$t('main.staffTile.dismiss')}</button>`}</div>` : '';
  const asking = offers.map(h => {
    const diff = st ? h.wage - st.wage : 0, short = h.fee > G.denarii;
    const change = !st ? '' : $t('main.school.wageChange', { n: diff > 0 ? '+' + diff : diff });
    const hire = st ? $t('main.hireTile.replace') : $t('main.hireTile.hire');
    return `<div class="schoolask">${identity(`<canvas class="portrait" width="48" height="56" data-folk="hire:${h.id}"></canvas>`, h)}
      <div class="schoolactions"><button class="mini ${!st || h.skill >= st.skill ? 'primary' : ''}" data-act="hire" data-v="${h.id}" ${short ? 'disabled' : ''} aria-label="${esc($t('main.school.hire', { verb: hire, name: h.name, fee: h.fee }))}">${hire} · ${h.fee}</button>
      ${change ? `<small>${change}</small>` : ''}${short ? `<small class="bad">${$t('main.school.short', { n: h.fee - G.denarii })}</small>` : ''}${h.sought ? `<small>${$t('main.viewMarket.rows.sent_for')}</small>` : ''}</div></div>`;
  }).join('');
  return `<section class="schoolpost" data-pane="school-${k}">
    <h3${tip(k === 'faber' ? $t('main.armourerRow.a_man_of_your_own_at_the_forge', { desc: role.desc(1) }) : $t('main.schoolPanel.the_doctore_trains_the_men'))}>${campSign('swords')}${role.name}</h3>
    <div class="schoolholder">${held || empty}</div>
    <h4>${$t('main.schoolPost.applicants_length', { length: offers.length })}</h4>
    ${asking || `<div class="schoolnone">${$t('main.schoolPost.no_applicants_at_the_gate')}</div>`}
  </section>`;
}

// All three regimens use the same ground and doctore. A fighter's own talent and condition apply afterwards.
function schoolTraining() {
  const base = (1 + 0.2 * G.fac.ground) * (1 + 0.15 * staffLvl('doctore'));
  const rows = REGIMENS.map((r, i) => {
    const on = regimen() === r, rate = Math.round(base * r.rate * 100), tire = Math.round(r.tire * 100);
    const morale = r.morale > 0 ? '+' + r.morale : r.morale;
    return `<button class="drillchoice${on ? ' on' : ''}" data-act="regimen" data-v="${i}" aria-pressed="${on}" aria-label="${esc($t('main.school.option', { name: r.name, rate, tire, morale }))}"${tip(r.what)}>
      <b>${r.name}</b><span>${rate}%</span><span>${tire}%</span><span>${morale}</span></button>`;
  }).join('');
  return `<section class="schooldrills" data-pane="school-drills">
    <h3${tip($t('main.schoolPanel.how_hard_the_men_are_worked_it'))}>${$t('main.schoolTraining.campsign_training_intensity', { campSign: campSign('arena') })}</h3>
    <div class="drilltable"><div class="drillhead">${$t('main.schoolTraining.regimen_learning_fatigue_morale')}</div>${rows}</div>
    <div class="drillnote"${tip($t('main.schoolPanel.the_combined_effect_of_the'))}>
      <b>${$t('main.school.base', { n: Math.round(base * 100) })}</b>
      <div class="drillsource">${$t('main.school.sources', { ground: 20 * G.fac.ground, staff: 15 * staffLvl('doctore') })}</div>
      <div>${$t('main.schoolTraining.learning_includes_the_ground_and')}</div>
    </div></section>`;
}

function schoolPanel() {
  const hurt = G.roster.filter(g => g.injury > 0).length, teaching = teachers(), auto = G.roster.filter(g => g.auto).length;
  return `<div class="fill one ludus"><div class="schooldesk">
    <div class="schooltitle"><h2>${titleCrest()}${$t('main.helpModal.pages.the_school')}</h2>
      <div class="schoolfigures">
        <span${tip('denarii')}>${campSign('coin')}<b>${G.denarii}</b></span>
        <span class="${G.roster.length >= capacity() ? 'bad' : ''}"${tip($t('main.schoolPanel.each_man_needs_a_cell_the'))}>${$t('main.school.cells', { n: G.roster.length, max: capacity() })}</span>
        <span>${$t('main.school.yard', { n: G.roster.filter(g => !g.away).length })}</span>
        <span class="${hurt ? 'bad' : ''}">${$t('main.schoolPanel.hurt_injured', { hurt })}</span>
        <span${tip($t('main.schoolPanel.a_name_or_better_can_be_set_to', { name: RANKS[TEACH_RANK].name, v: teaching.length ? $t('main.schoolPanel.teaching_this_week_namesof', { namesOf: namesOf(teaching) }) : '' }))}>${$t('main.schoolPanel.length_teaching', { length: teaching.length })}</span>
        <span${tip($t('main.schoolPanel.men_on_auto_the_doctore_sets'))}>${$t('main.school.auto', { n: auto })}</span>
      </div>
      <button class="mini" data-act="school"${tip($t('main.viewLudus.flip.back_to_the_men'))}>${$t('main.schoolPanel.gladiators')}</button>
    </div>
    <div class="schoolgrid">
      <section class="schoolbuild" data-pane="school"><h3>${$t('main.schoolPanel.campsign_facilities', { campSign: campSign('temple') })}</h3>
        <div class="workgrid">${SCHOOL_FACS.map(facTile).join('')}</div></section>
      ${LUDUS_POSTS.map(schoolPost).join('')}${schoolTraining()}
    </div>
  </div></div>`;
}

function viewFacilities() {
  const dg = daysToGames(), dm = daysToMarket(), net = stipend() - upkeep(), fed = G.roster.filter(g => !g.away).length;
  // A post and everyone asking for it stay together. The doctore and armourer are hired where they work.
  const posts = Object.keys(STAFF_ROLES).filter(k => !AWAY_POSTS.includes(k));
  const staff = posts.map(k => {
    const offers = G.hires.filter(h => h.role === k);
    return `<div class="htiles brief postrow">${staffTile(k)}${offers.map(hireTile).join('')}</div>`;
  }).join('');
  const lack = staffLack(), waiting = G.hires.filter(h => posts.includes(h.role)).length;
  const advice = lack ? `<span>${$t('main.viewFacilities.advice', { post: STAFF_ROLES[lack[0]].name.toLowerCase(), why: lack[1] })}</span>` : '';
  const elsewhere = AWAY_POSTS.filter(k => G.hires.some(h => h.role === k) || (lack && lack[0] === k)).map(k => {
    const school = LUDUS_POSTS.includes(k), key = school ? 'ludus' : 'smith';
    return `<button class="mini" data-act="goto" data-v="${key}" data-w="${school ? 'school' : 'forge'}">${STAFF_ROLES[k].name} &rarr; ${TAB_NAMES[key]}</button>`;
  }).join('');
  const fac = Object.keys(FACILITIES).filter(k => !SCHOOL_FACS.includes(k) && !ELSEWHERE_FACS[k]).map(facTile).join('');
  const avg = fed ? Math.round(G.roster.filter(g => !g.away).reduce((n, g) => n + g.morale, 0) / fed) : 0;
  const rations = RATIONS.map((r, i) => {
    const each = Math.max(1, r.cost - (boon('grain') ? 1 : 0)), on = G.ration === i;
    return `<button class="ration ${on ? 'on' : ''}" data-act="ration" data-v="${i}" aria-pressed="${on}"${tip($t('main.viewFacilities.rations.each_denarii_a_man_each_week', { each, moraleAt: Math.round(moraleAt(i)) }))}>${$t('main.viewFacilities.rations.name_foodcost_denarii_a_week', { name: r.name, foodCost: foodCost(i), moraleAt: Math.round(moraleAt(i)) })}</button>`;
  }).join('');
  const last = net < 0 ? Math.floor(Math.max(0, G.denarii) / -net) : -1;
  return `<div class="fill household">
    <div><h2>${$t('main.viewFacilities.household_length_of_length2', { length: posts.filter(k => G.staff[k]).length, length2: posts.length })}</h2>
      <div class="pane" data-pane="staff">
        <div class="halltitle"><b>${$t('main.viewStreet.notes.hiring_hall_waiting_seeking_work', { waiting })}</b>
          <span${tip($t('main.viewFacilities.new_applicants_come_to_the'))}>${$t('main.viewFacilities.new_applicants_v', { v: dm === 0 ? `<b>${$t('main.calendar.this_week')}</b>` : `${$t('main.viewContracts.in_dm_week_v', { dm, v: dm === 1 ? '' : 's' })}` })}</span></div>
        ${staff}
        ${advice || elsewhere ? `<div class="stewsays">${advice}${elsewhere}</div>` : ''}
      </div></div>
    <div><h2${tip('rations')}>${$t('main.viewFacilities.rations_fed_at_table_morale_avg', { fed, avg })}</h2>
      <div class="pane" data-pane="fac">
        <div class="rations">${rations}</div>
        <div class="htiles solo"${tip($t('main.viewFacilities.the_barracks_training_ground'))}>${fac}</div>
        <h2>${$t('main.viewFacilities.weekly_ledger_before_prizes_and')}</h2>
        <div class="cashline">
          <span${tip('denarii')}>${$t('main.viewMarket.purse_denarii', { denarii: G.denarii })}</span>
          ${purseHistory()}
          ${last >= 0 ? `<span class="${last < dg ? 'bad' : ''}"${tip($t('main.viewFacilities.how_long_your_money_lasts_at'))}>${$t('main.viewFacilities.purse_lasts_last_week_v', { last, v: last === 1 ? '' : 's' })}</span>` : ''}
        </div>
        ${ledger()}
      </div></div>
  </div>`;
}

function purseHistory() {
  // the purse over the last days, as bars
  const P = (G.purseLog || []).slice(-24), hi = Math.max(1, ...P.map(Math.abs));
  return P.length > 1 ? `<div class="spark"${tip($t('main.ledger.spark.the_purse_at_each_weeks_end_over', { length: P.length, P: P[0], P2: P[P.length - 1] }))}>${P.map(v => `<i class="${v < 0 ? 'neg' : ''}" style="height:${Math.max(6, Math.round(Math.abs(v) / hi * 100))}%"></i>`).join('')}</div>` : '';
}

function ledger() {
  const fed = G.roster.filter(g => !g.away).length, each = Math.max(1, RATIONS[G.ration].cost - (boon('grain') ? 1 : 0));
  const cell = v => `<b class="num ${v < 0 ? 'bad' : v > 0 ? 'good' : 'dim'}">${v > 0 ? '+' : ''}${v}</b>`;
  const who = Object.entries(G.staff).filter(([, st]) => st.wage).map(([k, st]) => `${STAFF_ROLES[k].name.toLowerCase()} ${st.wage}`).join(', ');
  const rows = [[$t('main.ledger.rows.food'), $t('main.ledger.rows.fed_at_table_each_each_v_v2', { fed, each, v: facLvl('stores') ? $t('main.ledger.rows.less_v', { v: 10 * facLvl('stores') }) : '', v2: G.grainUntil > G.day ? $t('main.ledger.rows.at_the_guilds_cost') : '' }), -foodCost()], [$t('main.ledger.rows.wages'), who || $t('main.ledger.rows.no_one_on_wages'), -wages()]];
  if (thrift()) rows.push([$t('main.ledger.thrift'), $t('main.ledger.the_dispensators_books'), thrift()]);
  rows.push([$t('main.ledger.stipend'), $t('main.ledger.favour_guild', { guild: Math.round(G.patrons.guild) }), stipend()]);
  return `<div class="panel ledger n${rows.length + 1}">${rows.map(([n, why, v]) => `<div${tip(why)}><span>${n}</span> ${cell(v)}<small class="sr">${why}</small></div>`).join('')}
      <div class="net"${tip($t('main.viewFacilities.the_guild_stipend_minus_food_and'))}>${$t('main.ledger.balance_cell', { cell: cell(stipend() - upkeep()) })}</div></div>`;
}

// How a patron stands towards you, in a word.
const STANDING = [[80, $t('main.STANDING.devoted')], [60, $t('main.STANDING.trusted')], [35, $t('main.STANDING.friendly')], [15, $t('main.STANDING.known')], [0, $t('main.STANDING.a_stranger')]];
// The order follows the three fires in the temple above. A zero threshold marks a continuous benefit.
const PATRON_ORDER = ['magistrate', 'temple', 'guild'];
const PATRON_MARKS = { magistrate: [35, 40, 60, 80], guild: [20, 35, 60, 80], temple: [20, 35, 60, 80] };
function patronBenefits(k, f) {
  const granted = (G.honoured || {})[k], lines = [];
  if (k === 'magistrate') lines.push([0, $t('main.PATRON_GIVES.magistrate.purses_v', { v: Math.round(f * 0.3) })]);
  if (k === 'guild') lines.push([0, $t('main.PATRON_GIVES.guild.a_stipend_of_v_denarii_a_week', { v: Math.round(f / 10 * (1 + tier())) })]);
  if (k === 'temple') lines.push([0, $t('main.PATRON_GIVES.temple.morale_settles_v_higher', { v: Math.round(f / 10) })],
    [0, $t('main.PATRON_GIVES.temple.the_fallen_are_spared_v_more', { v: Math.round(f / 10) })]);
  lines.push([35, $t('main.BY_NAME.offers_of_work_that_ask_for_you')]);
  if (k === 'magistrate') lines.push([40, $t('main.PATRON_GIVES.magistrate.you_may_accuse_a_rival_school')], [60, $t('main.PATRON_GIVES.magistrate.an_extra_bout_at_every_games')]);
  lines.push([HONOUR_AT, granted ? $t('main.powers.honoured', { week: granted, gift: HONOURS[k] }) : $t('main.powers.once', { gift: HONOURS[k] }), !!granted]);
  lines.push([80, k === 'magistrate' ? $t('main.PATRON_GIVES.magistrate.fame_from_every_bout_10') : k === 'guild' ? $t('main.PATRON_GIVES.guild.wagers_won_pay_20_more') : $t('main.PATRON_GIVES.temple.wounds_from_the_arena_mend_a')]);
  return lines.map(([at, text, on = f >= at]) => `<li class="${on ? 'earned' : ''}"><b>${at || '◆'}</b><span>${text}</span></li>`).join('');
}


// What moves each patron, as the rules have it.
const PATRON_WAYS = {
  magistrate: [['good', $t('main.PATRON_WAYS.magistrate.every_bout_won_more_if_to_the')], ['bad', $t('main.PATRON_WAYS.magistrate.ducking_a_grudge_bout_staying')]],
  guild: [['good', $t('main.PATRON_WAYS.guild.a_win_that_had_the_crowd_roaring')], ['bad', $t('main.PATRON_WAYS.guild.winning_a_bout_you_were_paid_to')]],
  temple: [['good', $t('main.PATRON_WAYS.temple.offerings_when_the_priests_come')], ['bad', $t('main.PATRON_WAYS.temple.sending_the_priests_away_failing')]],
};
// What the next gift would change, in words: few enough to stand on one line beside the button.
function giftGain(k, f) {
  const to = Math.min(100, f + 10);
  if (k === 'magistrate') return $t('main.giftGain.purses_v_v2', { v: Math.round(to * 0.3) - Math.round(f * 0.3), v2: f < 60 && to >= 60 ? $t('main.giftGain.the_extra_bout') : f < 40 && to >= 40 ? $t('main.giftGain.accusing_rivals') : '' });
  if (k === 'guild') { const d = Math.round(to / 10 * (1 + tier())) - Math.round(f / 10 * (1 + tier())); return d > 0 ? $t('main.powers.stipend', { d }) : $t('main.giftGain.nothing_more_a_week_yet'); }
  return $t('main.giftGain.morale_v_v2_more_spared', { v: Math.round(to / 10) - Math.round(f / 10), v2: Math.round(to * 0.1) - Math.round(f * 0.1) });
}

// A request stays in view whichever patron is selected. Only an offering can be made after games week.
function patronRequest() {
  const r = G.request; if (!r) return '';
  const name = PATRONS[r.patron].name;
  if (r.done) return `<div class="powernote good">${$t('main.powers.fulfilled', { name })}</div>`;
  const tithe = r.type === 'tithe', missed = !tithe && r.day !== G.day;
  const task = r.type === 'wins' ? $t('main.powers.wins', { need: r.need, got: r.got })
    : r.type === 'show' ? $t('main.powers.show') : r.type === 'stake' ? $t('main.powers.stake', { need: r.need })
    : $t('main.powers.offering', { cost: r.cost, week: nextGames() });
  const reward = $t('main.powers.reward', { favor: r.favor, pay: r.pay ? $t('main.calendar.and_pay_denarii', { pay: r.pay }) : '' });
  const short = tithe && G.denarii < r.cost;
  return `<div class="powernote request">
    <b>${name} · ${missed ? $t('main.powers.missed') : tithe ? $t('main.powers.tithe') : $t('main.calendar.this_week')}</b>
    <div>${task}</div><div class="${missed ? 'bad' : 'gold'}">${missed ? $t('main.powers.overdue', { week: nextGames() }) : reward}</div>
    ${tithe ? `<button class="mini primary" data-act="tithe" ${short ? 'disabled' : ''}>${$t('main.patronRequest.make_the_offering_cost', { cost: r.cost })}</button>
      ${short ? `<span class="bad">${$t('main.school.short', { n: r.cost - G.denarii })}</span>` : ''}` : ''}
  </div>`;
}


// What has been granted and is still running.
function patronBoons() {
  const b = [];
  if (G.richCard && G.richCard >= G.day) b.push($t('main.patronBoons.a_richer_card_at_the_next_games'));
  if (G.grainUntil && G.grainUntil > G.day) b.push($t('main.patronBoons.grain_at_the_guilds_cost_for_v', { v: G.grainUntil - G.day, v2: G.grainUntil - G.day === 1 ? '' : 's' }));
  if (G.blessed && G.blessed >= G.day) b.push($t('main.patronBoons.the_temples_blessing_on_your'));
  if (G.bookUntil && G.bookUntil >= G.day) b.push($t('main.patronBoons.the_guilds_book_behind_you'));
  if (G.rigged && G.rigged >= G.day) b.push(`<span class="bad">${$t('main.patronBoons.a_bought_man_at_the_editors')}</span>`);
  if (G.fix) b.push(`<span class="bad">${$t('main.patronBoons.you_have_agreed_to_lose_your', { pay: G.fix.pay })}</span>`);
  return b.length ? `<span class="seg">${$t('main.patronBoons.in_force_join', { join: b.join(' &middot; ') })}</span>` : '';
}
function petitionArmed(k, id) {
  const a = saidThisWeek('petArm');
  return a && a.k === k && a.id === id && a.favor === G.patrons[k];
}
function patronSeat(k, selected) {
  const p = PATRONS[k], f = G.patrons[k], stand = STANDING.find(x => f >= x[0])[1];
  const requested = G.request && !G.request.done && G.request.patron === k;
  const asked = G.contracts.some(c => c.asked && c.patron === k);
  return `<button class="patron${k === selected ? ' on' : ''}" data-act="patron" data-v="${k}" aria-pressed="${k === selected}"${tip(p.desc)}>
    <span class="pbody"><canvas class="portrait" width="48" height="56" data-folk="patron:${k}" aria-hidden="true"></canvas>
      <span class="powername"><strong>${p.name}</strong><span>${stand}${requested || asked ? ` · <em>${requested ? $t('main.powers.request') : $t('main.powers.named')}</em>` : ''}</span>
        <span class="bar prog" aria-hidden="true"><i style="width:${pct(f, 100)}%"></i>${PATRON_MARKS[k].map(m => `<u class="${f >= m ? 'got' : ''}" style="left:${m}%"></u>`).join('')}</span></span>
      <span class="powerlevel"><b>${Math.round(f)}</b>${$t('main.viewPatrons.cards.favour')}</span>
    </span></button>`;
}

function patronGift(k, f) {
  const cost = giftCost(k), gain = Math.min(10, 100 - f);
  const why = !gain ? $t('main.viewPatrons.cards.favour_could_go_no_higher') : G.denarii < cost ? $t('main.viewPatrons.cards.you_are_v_denarii_short', { v: cost - G.denarii }) : '';
  return `<div class="powergift">
    <button class="primary" data-act="gift" data-v="${k}" ${why ? 'disabled' : ''}${tip(why || $t('main.powers.dearer'))}>${$t('main.powers.send', { cost })}</button>
    <div>${gain ? `<b class="gold">${$t('main.powers.gain', { gain })}</b> · ${giftGain(k, f)}` : ''}
    ${why ? `<div class="bad">${why}</div>` : ''}</div></div>`;
}

function patronPetition(k, P) {
  const why = petitionBlock(k, P), armed = !why && petitionArmed(k, P.id);
  const what = typeof P.desc === 'function' ? P.desc() : P.desc;
  const used = (G.petitioned || {})[k] === dealCycle(), f = G.patrons[k];
  const reason = used ? $t('main.powers.used', { week: nextMarket() }) : f < P.need ? $t('main.powers.need', { n: P.need }) : '';
  const cost = $t('main.powers.spend', { cost: P.cost });
  const left = $t('main.powers.left', { n: f - P.cost });
  return `<div class="petition${armed ? ' armed' : ''}">
    <div><b>${P.name}</b><div>${what}</div>${why && !reason ? `<div class="bad">${why}</div>` : ''}${armed ? `<div class="good">${left}</div>` : ''}</div>
    <div class="petcost">
      <button data-act="petition" data-v="${k}" data-w="${P.id}" class="${armed ? 'primary' : ''}" ${why ? 'disabled' : ''}
        aria-label="${esc($t('main.powers.ask', { name: P.name, cost, confirm: armed ? $t('main.powers.confirm') : '' }))}">
        ${armed ? $t('main.powers.confirmCost', { cost: P.cost }) : cost}</button>
      ${armed ? `<button class="mini" data-act="petcancel">${$t('main.saveActions.cancel')}</button>`
        : `<span class="${why ? 'locked' : 'good'}">${why ? reason || $t('main.powers.blocked') : left}</span>`}
    </div></div>`;
}

function patronNews(k) {
  const pm = saidThisWeek('petMsg'), boons = patronBoons();
  const offers = G.contracts.filter(c => c.patron === k), asked = offers.find(c => c.asked);
  const work = $t('main.powers.work', { offers: offers.length, away: G.jobs.filter(j => j.patron === k).length });
  return `${pm && PATRONS[pm.k] ? `<span class="powernote ${pm.ok ? 'good' : 'bad'}" role="status"><span>${PATRONS[pm.k].name}</span>${pm.text}</span>` : ''}
    ${patronRequest()}
    ${boons ? `<div class="powernote">${boons}</div>` : ''}
    <div class="powerwork"><button class="mini" data-act="goto" data-v="contracts">${$t('main.powers.board')} &rarr;</button>${work}</div>
    ${asked ? `<div class="powernote gold">${$t('main.powers.named')} · ${CONTRACTS[asked.type].name}. ${$t('main.contracts.ignore')}</div>` : ''}
    ${PATRON_WAYS[k].map(([c, t]) => `<div class="powerway"><b class="${c}">${c === 'good' ? $t('main.viewPatrons.cards.pleased_by') : $t('main.viewPatrons.cards.angered_by')}</b> ${t}</div>`).join('')}`;
}

function viewPatrons() {
  const named = G.contracts.find(c => c.asked);
  const k = ui.petSel || (G.request && !G.request.done && G.request.patron) || (named && named.patron) || PATRON_ORDER[0];
  const f = G.patrons[k], next = PATRON_MARKS[k].find(m => m > f);
  const head = (icon, title, note = '') => `<h3>${campSign(icon)}${title}${note ? `<span>${note}</span>` : ''}</h3>`;
  return `<div class="fill one"><div class="trade powers">
    <div class="marketbar"><h2>${titleCrest()}${TAB_NAMES.patrons}</h2>
      <span>${campSign('purse')}<b>${$t('main.market.denarii', { n: G.denarii })}</b></span>
      <span${tip($t('main.viewPatrons.what_the_guild_pays_you_every'))}>${$t('main.viewPatrons.stipend_stipend_a_week', { stipend: stipend() })}</span>
      <span${tip('favour')}>${$t('main.powers.decay', { week: nextMarket() })}</span>
      ${facButton('shrine')}</div>
    <div class="powerseats">${PATRON_ORDER.map(id => patronSeat(id, k)).join('')}</div>
    <div class="powergrid">
      <section class="powerperks">
        ${head('temple', $t('main.powers.benefits'), next ? $t('main.powers.next', { n: Math.ceil(next - f) }) : $t('main.viewPatrons.cards.every_mark_reached'))}
        <ul tabindex="0" data-pane="benefits-${k}">${patronBenefits(k, f)}</ul>${patronGift(k, f)}
      </section>
      <section class="powerasks">
        ${head('book', $t('main.powers.petitions'), $t('main.powers.limit'))}
        <div class="petlist" tabindex="0" data-pane="petitions-${k}">${PETITIONS[k].map(P => patronPetition(k, P)).join('')}</div>
      </section>
      <section class="powernews">
        ${head('map', $t('main.powers.news'))}
        <div tabindex="0" data-pane="news-${k}-${saidThisWeek('petMsg') ? ui.petMsg.k : ''}-${G.day}">${patronNews(k)}</div>
      </section>
    </div>
  </div></div>`;
}


function swatch(id) {
  const d = id && (houseDef(id) || visitorOf(id));
  return d ? `<span class="swatch" style="background:${d.col}"></span>` : '';
}
function rivalNote(e) {
  if (!e.vs) return '';
  return ` <span class="dim num">${e.wins}W ${e.losses}L</span>`
    + (e.vs.w || e.vs.l ? ` <span class="dim">${$t('main.rivalNote.w_l_against_you', { w: e.vs.w, l: e.vs.l })}</span>` : '')
    + (e.exYours ? ` <span class="gold">${$t('main.rivalNote.once_yours')}</span>` : '')
    + (e.slew.length ? ` <span class="bad">${$t('main.rivalNote.slew_join', { join: e.slew.join(', ') })}</span>` : '');
}

// What a house's way of fighting means on the sand, as the rules have it.
const HOUSE_WAYS = {
  butchers: $t('main.HOUSE_WAYS.butchers.every_man_goes_for_whoever_is'),
  quick: $t('main.HOUSE_WAYS.quick.they_field_only_net_men_twin'),
  savage: () => $t('main.HOUSE_WAYS.savage.every_man_is_a_brute_replace', { replace: TRAITS.brute.desc.replace(/\.$/, '').toLowerCase() }),
  fanatics: () => $t('main.HOUSE_WAYS.fanatics.every_man_is_lionhearted_replace', { replace: TRAITS.lionheart.desc.replace(/\.$/, '').toLowerCase() }),
  wealthy: $t('main.HOUSE_WAYS.wealthy.every_man_carries_a_weapon_one'),
};
const feudWord = g => g >= 70 ? $t('main.feudWord.blood_feud') : g >= 40 ? $t('main.feudWord.open_feud') : g >= 25 ? $t('main.feudWord.bad_blood') : g > 0 ? $t('main.feudWord.a_grievance') : $t('main.feudWord.no_quarrel');

// ---- the tavern's own business: the book, the dice, a night for the men, and word of a place ----
const DIE_PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const DIE = n => `<span class="die">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<i${DIE_PIPS[n].includes(i) ? ' class="on"' : ''}></i>`).join('')}</span>`;
// What the keeper has to say this week.
function tavernTalk() {
  const t = G.tavern || {}, top = G.houses.slice().sort((a, b) => b.prestige - a.prestige)[0], hot = hottestHouse();
  const up = G.houses.filter(H => H.was != null && H.prestige > H.was).sort((a, b) => (b.prestige - b.was) - (a.prestige - a.was))[0];
  if (t.last && t.last.day === G.day) return t.last.off ? $t('main.tavernTalk.the_bout_you_had_money_on_was') : t.last.win ? $t('main.tavernTalk.name_won_the_man_with_the_book', { name: houseDef(t.last.on).name, pay: t.last.pay }) : $t('main.tavernTalk.name_lost_and_your_stake_denarii', { name: houseDef(t.last.on).name, stake: t.last.stake });
  const says = [];
  if (t.bet) says.push($t('main.tavernTalk.your_stake_is_on_name_half_the', { stake: t.bet.stake, name: houseDef(t.bet.on).name }));
  if (hot && hot.grudge >= 40) says.push($t('main.tavernTalk.the_men_of_name_drink_at_the_far', { name: houseDef(hot.id).name }));
  says.push(G.fame > top.prestige ? $t('main.tavernTalk.they_drink_your_health_here_now') : $t('main.tavernTalk.name_drink_free_here_first_house', { name: houseDef(top.id).name }));
  if (up) says.push($t('main.tavernTalk.all_the_talk_is_of_name_up_v', { name: houseDef(up.id).name, v: up.prestige - up.was }));
  says.push($t('main.tavernTalk.the_keeper_fought_eleven_years'));
  says.push($t('main.tavernTalk.the_dice_in_the_corner_are_bone'));
  return says[G.day % says.length];
}
// The same four seats are within reach from the tavern wall and from each table.
function tavernSign(page) {
  if (page === 'book' || page === 'word') return campSign(page === 'book' ? 'book' : 'route');
  const mark = page === 'dice'
    ? '<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="8" r="1.6"/><circle cx="16" cy="8" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="8" cy="16" r="1.6"/><circle cx="16" cy="16" r="1.6"/>'
    : '<path d="M5 4H19L18 10Q17 14 13 15V19L18 20V22H6V20L11 19V15Q7 14 6 10Z"/><path d="M6 6H1Q2 13 8 12M18 6H23Q22 13 16 12" fill="none" stroke="currentColor" stroke-width="1.8"/>';
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${mark}</svg>`;
}
function tavernHtml() {
  const bet = tavern().bet, tm = saidThisWeek('tavMsg'), talk = tavernTalk();
  const night = tavern().night === dealCycle() ? $t('main.tav.again', { week: nextMarket() }) : $t('main.market.denarii', { n: nightCost() });
  return `<div class="tavbar">
    <strong>${campSign('swords')}${$t('main.tavernHtml.the_crossed_swords')}</strong>
    <button data-act="tbook">${tavernSign('book')}${$t('main.tavernHtml.the_book_v', { v: bet ? $t('main.tavernHtml.stake_down', { stake: bet.stake }) : '' })}</button>
    <button data-act="tdice">${tavernSign('dice')}${$t('main.tavernHtml.dice_diceleft', { diceLeft: diceLeft() })}</button>
    <button data-act="tnight">${tavernSign('night')}${$t('main.tavernHtml.a_night_for_the_men_v', { v: ' · ' + night })}</button>
    <button data-act="tword">${tavernSign('word')}${$t('main.tavernHtml.word_of_a_place')}</button>
    ${tm ? `<div class="dealmsg ${tm.ok ? 'good' : 'bad'}">${tm.text}</div>` : `<div class="keeper"${tip(talk)}>${talk}</div>`}
  </div>`;
}

const atTable = page => !!modalQueue[0] && modalQueue[0].startsWith(page ? `<div class="taproom" data-table="${page}"` : '<div class="taproom"');
function clearHouseOffer() {
  if (!ui.dealArm && !ui.visitArm) return;
  ui.dealArm = ui.visitArm = null;
  render();      // closing the window must not uncover an old confirmation
}
function tavernWindow(page, body) {
  clearHouseOffer();
  const tab = (k, label) => `<button class="${page === k ? 'on' : ''}" aria-pressed="${page === k}" data-act="tseat" data-v="${k}">${tavernSign(k)}${label}</button>`;
  const html = `<div class="taproom" data-table="${page}">
    <div class="tavhead">
      ${titleCrest()}<h2>${$t('main.tavernHtml.the_crossed_swords')}</h2>
      <span>${$t('main.assignment.week', { n: G.day })}</span>
      <strong>${campSign('purse')}${$t('main.market.denarii', { n: G.denarii })}</strong>
      <button data-act="close">${$t('main.helpModal.close')}</button>
    </div>
    <div class="tavseats">${tab('book', $t('main.tavernHtml.the_book_v', { v: '' }))}${tab('dice', $t('main.tav.dice'))}
      ${tab('night', $t('main.tavernHtml.a_night_for_the_men_v', { v: '' }))}${tab('word', $t('main.tavernHtml.word_of_a_place'))}</div>
    <article tabindex="0">${body}</article>
    <div class="tavtalk">${tavernTalk()}</div>
  </div>`;
  // Moving chairs or refreshing a price must not dismiss another notice waiting behind the tavern.
  if (atTable()) {
    const pane = atTable(page) && $('#modalBox .taproom article'), top = pane && pane.scrollTop;
    modalQueue[0] = html; paintModal();
    if (top) $('#modalBox .taproom article').scrollTop = top;
  }
  else showModal(html);
}

// A price is quoted for the whole return, including the stake. A bet keeps its own price.
function bookModal(msg, pick, stake) {
  const { bet, last } = tavern(), pairs = houseCard(), stakes = BOOK_STAKES.map(tavernStake);
  const selected = bet ? bet.on : pick || pairs[0].A.id, amount = bet ? bet.stake : stake || stakes[0];
  const side = (H, price, chance) => {
    const c = houseChampion(H), d = houseDef(H.id), on = selected === H.id;
    return `<button class="bookside${on ? ' on' : ''}" data-act="bkpick" data-v="${H.id}" data-w="${amount}" aria-pressed="${on}" style="--house:${d.col}" ${bet ? 'disabled' : ''}>
      ${c ? `<canvas width="48" height="56" data-rportrait="${H.id}:${c.id}" aria-hidden="true"></canvas>` : ''}
      <span>${$t('main.bookModal.side.name_renown_prestige', { name: d.name, prestige: H.prestige })}
        <span>${c ? $t('main.bookModal.side.name_name2_power_rating', { name: c.name, name2: CLASSES[c.cls].name, rating: rating(c) }) : $t('main.bookModal.side.no_champion')}</span></span>
      <span class="bookodds"><b>×${(on && bet ? bet.price : price).toFixed(2)}</b>${$t('main.tav.odds', { n: chance / 10 })}</span>
    </button>`;
  };
  const bouts = pairs.map(({ A, B }) => {
    const q = bookQuote(A, B), chance = Math.round(q.p * 1000);
    return `<div class="bookpair">${side(A, q.a, chance)}<span>${$t('main.tav.versus')}</span>${side(B, q.b, 1000 - chance)}</div>`;
  }).join('');
  const receipt = last ? `<div class="lastbet">${$t('main.bookModal.last.last_time_v', { v: last.off ? $t('main.bookModal.last.the_bout_was_never_fought_and', { stake: last.stake }) : $t('main.bookModal.last.stake_on_name_against_name2_and', { stake: last.stake, name: houseDef(last.on).name, name2: houseDef(last.vs).name, v: last.win ? $t('main.bookModal.last.won_the_book_paid_pay', { pay: last.pay }) : $t('main.bookModal.last.lost') }) })}</div>` : '';
  const { A, B } = pairs.find(p => p.A.id === selected || p.B.id === selected);
  const odds = bookQuote(A, B), price = bet ? bet.price : selected === A.id ? odds.a : odds.b;
  const name = houseDef(selected).name;
  const pay = Math.round(amount * price);
  const options = bet ? '' : stakes.map(n => {
    const why = bookBlock(n), on = n === amount;
    return `<button class="${on ? 'on' : ''}" data-act="bkstake" data-v="${n}" data-w="${selected}" aria-pressed="${on}" ${why ? 'disabled' : ''}>
      <b>${$t('main.market.denarii', { n })}</b><small>${why || $t('main.tav.returns', { pay: Math.round(n * price) })}</small></button>`;
  }).join('');
  const terms = $t('main.tav.ticket', { amount, name, price: price.toFixed(2), pay, gain: pay - amount });
  tavernWindow('book', `<div class="tavintro"><h3>${$t('main.tav.next', { week: nextGames() })}</h3>
    <span>${bet ? $t('main.tav.held') : $t('main.tav.bookRule')}</span></div>
    ${bouts}
    ${bet ? '' : `<div class="tavstakes">${options}</div>`}
    <div class="tavbill" role="status">
      <div><b>${bet ? $t('main.tav.placed') : $t('main.tav.slip')}</b> ${terms}
        ${msg ? `<div class="${msg.ok ? 'good' : 'bad'}">${msg.text}</div>` : ''}</div>
      ${bet ? '' : `<button class="primary" data-act="bkbet" data-v="${selected}" data-w="${amount}" ${bookBlock(amount) ? 'disabled' : ''}>${$t('main.tav.back', { name })}</button>`}
    </div>${receipt}`);
}

// Word of a place, bought of the old hunter at the tavern: every place on the family's map that has a way through it,
// with its price; and under each he has told of already, the chart he drew of it.
const WORD_KIND = { lair: $t('main.WORD_KIND.lair.a_lair'), camp: $t('main.WORD_KIND.camp.a_camp'), ruin: $t('main.WORD_KIND.ruin.a_ruin'), bounty: $t('main.WORD_KIND.bounty.the_magistrates_bounty'), chief: $t('main.WORD_KIND.chief.the_outlaws_fort'), barrow: $t('main.WORD_KIND.barrow.a_tomb_of_the_old_kings'), vault: $t('main.WORD_KIND.vault.the_cellar_under_the_colossus') };
function wordModal(msg) {
  // An empty map has no leads. There is no need to generate the province just to say so.
  const map = wildMap(), mapped = Object.keys(map.seen).length || Object.keys(map.marks).length;
  const rows = !mapped ? '' : placeWordList().map(({ s, cost, told }) => {
    const short = cost > G.denarii, t = clamp(s.tier, 1, 5), fresh = msg && msg.sid === s.id;
    return `<div class="wplace${fresh ? ' new' : ''}">
      <div class="wname"><b>${esc(s.name)}</b> <span class="skulls" role="img" aria-label="${$t('main.wordModal.rows.danger_t_of_5', { t })}">${'<i></i>'.repeat(t)}</span>
        <small>${$t('main.wordModal.rows.word_kind_rumourway_of_the_town', { WORD_KIND: WORD_KIND[s.kind], rumourWay: rumourWay(s.x, s.y), rumourName: esc(rumourName(wildRegion(s.x, s.y))) })}</small>
      </div>
      ${told ? `<strong class="good">${$t('main.tav.chart')}</strong>` :
        `<div class="wordprice"><button data-act="twbuy" data-v="${s.id}" aria-label="${esc($t('main.tav.ask', { name: s.name, cost }))}" ${short ? 'disabled' : ''}>${$t('main.wordModal.rows.ask_him_cost', { cost })}</button>
          ${short ? `<small class="bad">${$t('sim.raiseBlock.you_are_v_denarii_short', { v: cost - G.denarii })}</small>` : ''}</div>`}
      ${fresh ? `<div class="wsaid good" role="status">${msg.text}</div>` : ''}
      ${told ? roomChartHtml(placeChartOf(s), true) : ''}
    </div>`;
  }).join('');
  tavernWindow('word', `<div class="tavintro"><h3>${$t('main.tav.hunter')}</h3>
    <span>${$t('main.tav.wordRule')}</span></div>
    ${msg && !msg.sid ? `<p role="status" class="bad">${msg.text}</p>` : ''}
    ${rows || `<div class="tavempty">${tavernSign('word')}<strong>${$t('main.tav.empty')}</strong>${$t('main.wordModal.there_is_no_lair_camp_or_ruin_on')}</div>`}`);
  const fresh = $('#modalBox .wplace.new');
  if (fresh && fresh.scrollIntoView) fresh.scrollIntoView({ block: 'nearest' });
}

function diceModal(res) {
  const left = diceLeft(), roll = saidThisWeek('tavRoll'), sum = a => a[0] + a[1] + a[2];
  const row = (who, a, won) => `<div class="${won ? 'won' : ''}">
    <strong>${who}</strong><span class="throw" role="img" aria-label="${a.join(', ')}">${a.map(DIE).join('')}</span>
    <b class="num">${sum(a)}</b></div>`;
  const result = r => r.venus ? $t('main.diceModal.out.three_sixes_the_venus_the_whole', { gain: r.gain }) :
    r.win ? $t('main.diceModal.out.yours_gain_denarii_come_across', { gain: r.gain }) :
    r.tie ? $t('main.diceModal.out.a_tie_and_the_table_wins_a_tie', { stake: r.stake }) :
    sum(r.mine) === 3 ? $t('main.diceModal.out.three_ones_the_dogs_your_stake', { stake: r.stake }) :
    $t('main.diceModal.out.theirs_your_stake_denarii_go', { stake: r.stake });
  const buttons = DICE_STAKES.map(tavernStake).map(st => {
    const why = diceBlock(st);
    return `<button data-act="tdice" data-v="${st}" ${why ? 'disabled' : ''}>
      <b>${$t('main.diceModal.throw_for_st', { st })}</b><small>${left && why ? why : $t('main.tav.prizes', { n: st, extra: st * 2 })}</small></button>`;
  }).join('');
  tavernWindow('dice', `<div class="tavintro"><h3>${$t('main.tav.throws', { left, max: DICE_THROWS })}</h3>
    <span>${$t('main.tav.diceRule')}</span></div>
    <div class="dicetray" role="status">
      ${roll ? `<div class="dice">${row($t('main.diceModal.out.you'), roll.mine, roll.win)}${row($t('main.diceModal.out.the_table'), roll.theirs, !roll.win)}</div>
        <div class="${roll.win ? 'good' : 'bad'}">${result(roll)}</div>` :
        `<div class="tavempty">${tavernSign('dice')}<strong>${$t('main.tav.corner')}</strong>${$t('main.tav.company')}</div>`}
    </div>
    <div class="tavstakes">${buttons}</div>
    ${!left ? `<div class="tavbill">${$t('main.tav.out', { week: G.day + 1 })}</div>` : res && !res.ok ? `<p class="bad" role="status">${res.text}</p>` : ''}`);
}

// A new week or a different party needs a fresh invitation.
const nightQuote = () => [G.day, nightCost(), ...nightMen().map(g => g.id)].join(':');
function nightModal() {
  const men = nightMen(), cost = nightCost(), why = nightBlock(), msg = saidThisWeek('tavMsg');
  ui.nightOffer = why ? null : nightQuote();
  const used = tavern().night === dealCycle();
  const stat = (label, v, add) => `<span>${label} <b>${v} → ${Math.min(100, v + add)}</b></span>`;
  const guests = men.map(g => `<div class="nightman">
    <canvas data-portrait="${g.id}" width="48" height="56" aria-hidden="true"></canvas>
    <div><strong>${g.name}</strong>${stat($t('main.BAR_NAMES.mor.morale'), g.morale, 10)}${stat($t('main.BAR_NAMES.fat.fatigue'), g.fatigue, 8)}</div>
  </div>`).join('');
  tavernWindow('night', `<div class="tavintro"><h3>${$t('main.tav.night')}</h3>
    <span>${$t('main.tav.nightRule')}</span></div>
    ${used || !men.length ? `<div class="tavempty">${tavernSign('night')}<strong>${used ? $t('main.tav.again', { week: nextMarket() }) : $t('main.tav.noMen')}</strong>${why}</div>` :
      `<div class="nightlist">${guests}</div>
      <div class="tavbill"><div><b>${$t('main.tav.bill', { n: men.length, price: NIGHT_HEAD + 4 * tier(), cost })}</b>
        ${why ? `<span class="bad">${why}</span>` : $t('main.tav.left', { n: G.denarii - cost })}</div>
        <button class="primary" data-act="tnight" ${why ? 'disabled' : ''}>${$t('main.tav.buyNight', { cost })}</button></div>`}
    ${msg ? `<div role="status" class="tavbill ${msg.ok ? 'good' : 'bad'}">${msg.text}</div>` : ''}`);
}

// ---- visiting houses: another player's school, brought in by a code (the rules are in sim.js) ----
const visitCard = id => (G.bouts || []).filter(b => !b.done && b.visitId === id);
const visitCount = n => n === 1 ? $t('main.guest.one') : $t('main.guest.count', { n });

function visitorRows() {
  return G.visitors.map(X => {
    const on = ui.hsel === X.id;
    const record = X.won + X.lost ? $t('main.visitorRows.lost_to_you_won_to_them', { lost: X.lost, won: X.won }) : $t('main.visitorRows.never_met');
    return `<button class="lrow${on ? ' sel' : ''}${on ? ' on' : ''}" data-act="rowsel" data-v="hsel" data-w="${X.id}" aria-pressed="${on}" style="--house:${X.col}">
      ${guestShield(X)}<span class="leaguename"><strong>${esc(X.name)}${visitCard(X.id).length ? campSign('swords') : ''}</strong>
        ${visitCount(X.men.length)} · ${record}</span></button>`;
  }).join('');
}

function guestShield(X) {
  return `<svg class="guestshield" viewBox="0 0 40 46" aria-hidden="true">
    <path d="M2 4L20 1L38 4V23Q38 35 20 45Q2 35 2 23Z" fill="${X.colD}" stroke="#edbe70" stroke-width="2"/>
    <path d="M6 8L20 5L34 8V22Q34 32 20 40Q6 32 6 22Z" fill="${X.col}"/>
    <path d="M20 5L34 8V22Q34 32 20 40Z" fill="#100706" opacity=".18"/>
    <path d="M20 10L23 18L30 21L23 24L20 33L17 24L10 21L17 18Z" fill="#ffe4a2" stroke="#60341f"/>
  </svg>`;
}

function visitRemovalArmed(id) {
  const a = saidThisWeek('visitArm');
  return a && a.id === id && ui.hsel === id;
}

function visitorDetail(X) {
  const men = X.men.slice().sort((a, b) => rating(b) - rating(a)), best = G.roster.slice().sort((a, b) => rating(b) - rating(a))[0];
  const styles = STATS.map(k => [k, men.filter(e => styleOf(e) === k).length]).filter(x => x[1]).map(([k, n]) => `<span class="sk">${ic(k)}<b class="num">${n}</b></span>`).join('');
  const card = visitCard(X.id), armed = visitRemovalArmed(X.id);
  let home = 0;
  TIERS.forEach((t, i) => { if (X.fame >= t.fame) home = i; });
  return `<section class="guestbook" style="--house:${X.col}" data-pane="guest-${X.id}-${!!armed}" tabindex="0">
    <div class="guesthead">
      ${guestShield(X)}<div><h3>${esc(X.name)}</h3>${$t('main.guest.from', { day: X.day, fighters: visitCount(men.length) })}</div>
      ${armed ? '' : `<div class="guestacts">
        <button data-act="visitopen" data-v="${X.id}"${tip($t('main.visitorDetail.a_newer_code_from_the_same'))}>${$t('main.visitorDetail.bring_a_newer_code')}</button>
        <button data-act="visitgo" data-v="${X.id}">${$t('main.visitorDetail.send_them_home')}</button>
      </div>`}
    </div>
    ${armed ? `<div class="departure"><div role="alert"><b>${$t('main.guest.remove', { name: esc(X.name) })}</b>
      ${$t('main.guest.forget')} ${card.length ? $t('main.guest.drop') : ''}</div>
      <button data-act="visitcancel">${$t('main.saveActions.cancel')}</button>
      <button class="primary" data-act="visitgo" data-v="${X.id}">${$t('main.guest.confirm')}</button>
    </div>` : ''}
    <div class="gueststats">
      <div>${$t('main.visitorDetail.against_you_won_lost_v', { won: X.won, lost: X.lost, v: X.won + X.lost ? $t('main.guest.record') : $t('main.visitorRows.never_met') })}</div>
      <div>${$t('main.visitorDetail.at_home_fame_fame_the_name', { fame: X.fame, name: TIERS[home].name })}</div>
      <div>${$t('main.visitorDetail.slain_here_length_v', { length: X.slain.length, v: X.slain.length ? X.slain.join(', ') : $t('main.visitorDetail.none_of_them') })}</div>
      <div>${$t('main.visitorDetail.styles_v_length_v2_in_town', { v: styles || '&ndash;', length: men.length, v2: men.length === 1 ? $t('main.visitorDetail.man') : $t('main.visitorDetail.men') })}</div>
    </div>
    ${card.length ? `<div class="gold oncard">${campSign('swords')}${$t('main.visitorDetail.on_this_weeks_card_join', { join: card.map(b => b.size === 1 ? $t('main.visitorDetail.a_duel') : $t('main.visitorDetail.size_a_side', { size: b.size })).join('; ') })}</div>` : ''}
    ${men.length ? `<div class="guestteam">${men.map(e => rivalFighter(X, e, false, best, card)).join('')}</div>` :
      `<div class="bad oncard">${$t('main.visitorDetail.no_man_of_theirs_is_left_alive')}</div>`}
  </section>`;
}

// A preview only borrows the IDs that readHouseCode assigns to men and kit.
// The actual admission reads the same text again and gives them permanent IDs.
function checkVisit(text) {
  const before = G.nextId;
  let r;
  try { r = readHouseCode(text); } finally { G.nextId = before; }
  if (!r.ok) return r;
  const id = 'visit-' + r.house.uid, old = visitorOf(id);
  if (ui.visitTarget && ui.visitTarget !== id) return { ok: false, text: $t('main.guest.mismatch', { name: visitorOf(ui.visitTarget).name }) };
  if (!old && G.visitors.length >= VISIT.HOUSES) return { ok: false, text: $t('sim.admitHouse.text.the_town_has_lodgings_for_houses', { HOUSES: VISIT.HOUSES }) };
  return { ok: true, id, house: r.house, code: text };
}

function codeFighters(men, incoming) {
  return `<div class="codeteam">${men.map((g, i) => `<div>
    <canvas width="48" height="56" aria-hidden="true" ${incoming ? `data-guestface="${i}"` : `data-portrait="${g.id}"`}></canvas>
    <span><strong>${esc(g.name)}</strong><small>${CLASSES[g.cls].name} · ${$t('main.market.power', { n: rating(g) })}</small></span>
  </div>`).join('')}</div>`;
}

function visitPreview() {
  const r = ui.visitCheck;
  if (!r) return '';
  if (!r.ok) return `<div class="visitnotice bad" role="alert">${r.text}</div>`;
  if (!r.house) return `<div class="visitnotice good" role="status">${r.text}
    <button data-act="visitview" data-v="${r.id}">${$t('main.guest.view')}</button></div>`;
  const h = r.house, old = visitorOf(r.id);
  return `<div class="arrival">
    <div role="status"><h3>${esc(h.name)}</h3>${$t('main.guest.summary', { day: h.day, fame: h.fame, fighters: visitCount(h.men.length) })}</div>
    ${codeFighters(h.men, true)}
    ${old ? `<div class="visitnotice">${$t('main.guest.update', { name: esc(old.name), day: old.day })}
      ${h.day < old.day ? `<span class="bad">${$t('main.guest.older')}</span>` : ''}
      ${visitCard(r.id).length ? `<span class="bad">${$t('main.guest.drop')}</span>` : ''}
    </div>` : ''}
    <button class="primary" data-act="visitadmit">${old ? $t('main.guest.replace') : $t('main.visitModal.bring_them_to_town')}</button>
  </div>`;
}

const atExchange = () => !!modalQueue[0] && modalQueue[0].startsWith('<div class="exchange">');
function visitModal() {
  const men = codeMen(), code = houseCode(men), guests = G.visitors, target = visitorOf(ui.visitTarget);
  const title = target ? $t('main.guest.newCode', { name: esc(target.name) }) : $t('main.visitModal.a_friends_house');
  return `<div class="exchange">
    <div class="exchangehead">${titleCrest()}<h2>${$t('main.houses.guests')}</h2>
      <span>${$t('main.visitModal.full_of_houses_lodgings_taken', { full: guests.length, HOUSES: VISIT.HOUSES })}</span>
      <button data-act="close">${$t('main.visitModal.done')}</button>
    </div>
    <div class="exchangepages" tabindex="0">
      <div class="codepair">
        <section class="sending"><h3>${campSign('book')}${$t('main.visitModal.your_house')}</h3>
          <label for="visitName">${$t('main.visitModal.the_name_your_house_goes_by_in')}</label>
          <input type="text" id="visitName" maxlength="${VISIT.NAME}" value="${esc(G.dynasty.house || '')}" placeholder="${esc(houseName())}" data-chg="housename" autocomplete="off">
          ${code ? `<textarea id="visitOut" readonly rows="4" spellcheck="false" aria-label="${$t('main.visitModal.your_houses_code')}">${code}</textarea>
            <div class="exchangeacts"><button class="primary" data-act="visitcopy">${$t('main.visitModal.copy_the_code')}</button>
              <span role="status" id="visitCopyStatus">${$t('main.guest.sent', { day: G.day, fighters: visitCount(men.length) })}</span></div>
            ${codeFighters(men, false)}
            <div class="exchangehelp">${$t('main.guest.share', { n: VISIT.MEN })}</div>` : `<div class="visitnotice">${$t('main.visitModal.you_have_nobody_to_send')}</div>`}
        </section>
        <section class="receiving"><h3>${campSign('route')}${title}</h3>
          <label for="visitIn">${$t('main.guest.checkFirst')}</label>
          <textarea id="visitIn" rows="4" placeholder="${$t('main.visitModal.paste_their_code_here')}" spellcheck="false" autocomplete="off" autocapitalize="none" aria-describedby="visitResult"></textarea>
          <div class="exchangeacts">
            <button data-act="visitcheck">${$t('main.guest.check')}</button>
            <button data-act="visitclear">${$t('main.guest.clear')}</button>
          </div>
          <div id="visitResult">${visitPreview()}</div>
          <div class="exchangehelp">${$t('main.guest.how')}</div>
        </section>
      </div>
      ${guests.length ? `<div class="lodgings"><h3>${$t('main.guest.inTown')}</h3>
        <div>${guests.map(X => `<button data-act="visitview" data-v="${X.id}">${guestShield(X)}<span>${esc(X.name)}<small>${visitCount(X.men.length)}</small></span></button>`).join('')}</div>
      </div>` : ''}
    </div>
  </div>`;
}

function paintVisitFaces() {
  const r = ui.visitCheck;
  if (!r || !r.house) return;
  const old = visitorOf(r.id), col = old ? [old.col, old.colD] : VISIT_COLS.find(c => !G.visitors.some(x => x.col === c[0])) || VISIT_COLS[0];
  document.querySelectorAll('#visitResult [data-guestface]').forEach(cv => drawPortrait(cv, r.house.men[+cv.dataset.guestface], 1, col[0], col[1]));
}

// Leave both fields and the clipboard selection alone while checking what was pasted.
function showVisitCheck(r) {
  ui.visitCheck = r;
  const el = $('#visitResult');
  el.innerHTML = visitPreview();
  $('#visitIn').setAttribute('aria-invalid', String(!!r && !r.ok));
  paintVisitFaces();
  if (r && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
}

// A match with a friend. Until the channel opens, each player sees the two codes in the order they need them.
const atFriend = () => !!modalQueue[0] && modalQueue[0].startsWith('<div class="exchange netm"');
const netPage = N => N.S && (N.S.open || N.S.stage === 'gone') ? N.S.stage : N.step;

function matchLetter(answer) {
  return `<svg class="matchletter" viewBox="0 0 108 70" aria-hidden="true">
    <path fill="#160b0866" d="M16 17H92V59H16Z"/>
    <g stroke="#713e20" stroke-linejoin="round">
      <path fill="#dba665" d="M19 13H89V55H19Z"/>
      <path fill="#f4ce8b" d="M19 55L54 27L89 55Z"/>
      <path fill="#ffe0a0" d="M19 13L54 40L89 13Z"/>
      <circle cx="54" cy="38" r="11" fill="${answer ? '#317364' : '#972f20'}" stroke="#e9aa56" stroke-width="2"/>
      <path fill="#ffdb83" d="M54 30L56 36L61 38L56 40L54 46L52 40L47 38L52 36Z"/>
    </g>
    <g transform="${answer ? 'translate(108 0) scale(-1 1)' : ''}" fill="none">
      <path d="M5 34H30M22 27L30 34L22 41" stroke="#542d16" stroke-width="6"/>
      <path d="M5 34H30M22 27L30 34L22 41" stroke="#ffdf91" stroke-width="3"/>
    </g>
  </svg>`;
}

function matchStart() {
  return `<div class="matchintro">${campSign('swords')}${$t('main.friend.rules')}</div>
    <div class="codepair matchchoices">
      <section class="sending">${matchLetter(false)}
        <button class="primary" data-act="netinvite">${$t('main.netModal.invite_a_friend')}</button>
        <div>${$t('main.friend.host')}</div>
      </section>
      <section class="receiving">${matchLetter(true)}
        <button data-act="netanswer">${$t('main.netModal.answer_an_invitation')}</button>
        <div>${$t('main.friend.join')}</div>
      </section>
    </div>
    <div class="matchhint">${$t('main.friend.direct')}</div>`;
}

function matchCodes(N) {
  const host = N.step === 'invite', locked = N.busy || N.waiting || (!host && N.code);
  const making = host ? $t('main.netModal.making_the_invitation') : $t('main.friend.making');
  const sent = host ? $t('main.netModal.send_it_to_your_friend') : $t('main.netModal.send_it_back_the_match_opens');
  const outgoing = `<section class="sending">
    <h3>${campSign('book')}${host ? $t('main.netModal.1_your_invitation') : $t('main.netModal.2_your_answer')}</h3>
    ${N.code ? `<textarea readonly rows="5" id="netOut" spellcheck="false" aria-label="${host ? $t('main.netModal.your_invitation') : $t('main.netModal.your_answer')}">${esc(N.code)}</textarea>
      <div class="exchangeacts"><button class="primary" data-act="netcopy">${host ? $t('main.netModal.copy_the_invitation') : $t('main.netModal.copy_the_answer')}</button>
        <span id="netCopied" role="status"></span></div>
      <div class="exchangehelp">${sent}</div>`
      : host && N.msg ? `<div class="bad" role="alert">${N.msg}</div><button data-act="netinvite">${$t('main.unsavedPaint.html.try_again')}</button>`
      : `<div class="matchwait" role="status">${matchLetter(!host)}${host || N.busy ? making : $t('main.friend.needInvite')}</div>`}
    </section>`;
  const incoming = `<section class="receiving">
    <h3><label for="netIn">${host ? $t('main.netModal.2_their_answer') : $t('main.netModal.1_their_invitation')}</label></h3>
    <textarea id="netIn" rows="5" spellcheck="false" autocomplete="off" autocapitalize="none" placeholder="${host ? $t('main.netModal.paste_their_answer_here') : $t('main.netModal.paste_their_invitation_here')}"${locked ? ' readonly' : ''}${N.msg && (!host || N.code) ? ' aria-invalid="true" aria-describedby="netError"' : ''}>${esc(N.paste || '')}</textarea>
    ${locked ? `<div role="status">${host ? $t('main.netModal.connecting') : N.busy ? making : $t('main.friend.accepted')}</div>` :
      `<div class="exchangeacts">
        ${host ? `<button class="primary" data-act="netconnect"${N.code ? '' : ' disabled'}>${$t('main.netModal.connect')}</button>` : `<button class="primary" data-act="netmake">${$t('main.netModal.make_my_answer')}</button>`}
        <button data-act="netclear">${$t('main.guest.clear')}</button>
      </div>`}
    ${N.msg && (!host || N.code) ? `<div class="bad" id="netError" role="alert">${N.msg}</div>` : ''}
    </section>`;
  return `<div class="codepair">${host ? outgoing + incoming : incoming + outgoing}</div>
    <div class="matchhint">${N.waiting || (!host && N.code) ? $t('main.friend.stalled') : $t('main.friend.direct')}</div>`;
}

const matchEligible = g => !g.away && !g.beast;
function matchSide(S, mine) {
  const p = mine ? S.me : S.them, g = p.g, house = mine ? houseName() : p.house;
  const lobby = S.stage === 'lobby', side = mine ? S.side : 1 - S.side;
  const f = !lobby && S.match && !S.match.off && S.match.B.fighters.find(x => x.team === side);
  const state = p.ready ? $t('main.netModal.ready_2') : g ? $t('main.friend.picked') : $t('main.netModal.choosing');
  return `<section class="${mine ? 'sending' : 'receiving'}">
    <h3>${esc(house)}${lobby ? `<span class="${p.ready ? 'good' : ''}" role="status">${state}</span>` : ''}</h3>
    ${g ? `<div class="matchfighter">
      <canvas width="96" height="112" data-matchface="${mine ? 'me' : 'them'}" aria-hidden="true"></canvas>
      <div><strong>${esc(g.name)}</strong>
        <div>${CLASSES[g.cls].name} · ${$t('main.market.power', { n: rating(g) })}</div>
        <div class="matchstats">${STATS.map(k => `<span>${STAT_NAMES[k]} <b>${g.stats[k]}</b></span>`).join('')}</div>
      </div></div>` : lobby ? `<div class="matchwait">${campSign('swords')}${!mine ? $t('main.friend.wait') : G.roster.some(matchEligible) ? $t('main.friend.pick') : $t('main.netModal.nobody_of_yours_is_home_to_go')}</div>` : ''}
    ${f ? `<div class="matchstats reportline"><span>${$t('main.finishFight.damage_dealt')} <b>${Math.round(f.dmgDealt)}</b></span><span>${$t('main.finishFight.damage_taken')} <b>${Math.round(f.dmgTaken)}</b></span></div>` : ''}
    </section>`;
}

function matchRoster(S) {
  const men = G.roster.filter(matchEligible);
  if (!men.length) return '';
  return `<h3>${$t('main.friend.fighters')}</h3><div class="netmen">${men.map(g => {
    const on = S.me.g === g;
    return `<button data-act="netman" data-v="${g.id}" class="${on ? 'on' : ''}" aria-pressed="${on}"${ui.net.leaving ? ' disabled' : ''}>
      <canvas width="48" height="56" data-portrait="${g.id}" aria-hidden="true"></canvas>
      <span>${esc(g.name)}<small>${CLASSES[g.cls].name} · ${$t('main.market.power', { n: rating(g) })}</small></span>
    </button>`;
  }).join('')}</div>`;
}

function matchBoard(S) {
  let result = '';
  if (S.stage === 'after') {
    const won = !S.match.off && S.match.B.winner === S.side;
    result = S.match.off ? `<div class="bad matchhint" role="alert">${$t('main.netModal.why.the_two_games_stopped_showing')}</div>`
      : `<div class="matchresult ${won ? 'good' : 'bad'}" role="status">${won ? $t('main.netModal.after.you_have_the_better_of_it') : $t('main.netModal.after.you_are_put_down')}</div>`;
  }
  if (S.stage === 'gone') {
    const why = { version: $t('main.netModal.why.their_game_is_not_the_same'), left: $t('main.netModal.why.they_have_left_the_match'), closed: $t('main.netModal.why.the_line_to_their_game_has_gone') }[S.why] || $t('main.netModal.why.the_match_is_over');
    result = `<div class="matchhint" role="alert">${why}</div>`;
  }
  if (!S.them.house) return result;
  return `${result}<div class="matchscore">
      <span>${$t('main.friend.you')}</span><b>${S.won[0]}</b>
      <span>${campSign('swords')}${$t('main.friend.score')}</span>
      <b>${S.won[1]}</b><span>${$t('main.friend.friend')}</span>
    </div>
    <div class="codepair">${matchSide(S, true)}${matchSide(S, false)}</div>
    ${S.stage === 'lobby' ? matchRoster(S) : ''}`;
}

function netModal() {
  const N = ui.net, S = N.S, stage = netPage(N), playing = stage === 'lobby' || stage === 'after';
  const codes = stage === 'invite' || stage === 'answer', back = codes || stage === 'hello';
  const close = playing ? $t('main.renderTabs.h.leave') : back ? $t('main.renderTutor.back') : $t('main.helpModal.close');
  const state = stage === 'lobby' ? $t('main.friend.lobby') : stage === 'after' ? $t('main.friend.result') : '';
  let foot = '';
  if (N.leaving && playing) foot = `<div role="alert">${$t('main.friend.end')}</div>
    <button data-act="netstay">${$t('main.saveActions.cancel')}</button><button class="primary" data-act="netleave">${$t('main.netModal.leave.leave_the_match')}</button>`;
  else if (stage === 'lobby') foot = `<div>${S.me.ready ? $t('main.friend.waitReady') : $t('main.friend.ready')}</div>
    <button class="primary" data-act="netready"${S.me.g ? '' : ' disabled'}>${S.me.ready ? $t('main.netModal.not_ready_after_all') : $t('main.netModal.ready_2')}</button>`;
  else if (stage === 'after') foot = `<div>${$t('main.friend.rematch')}</div><button class="primary" data-act="netagain">${$t('main.netModal.another_bout')}</button>`;
  else if (stage === 'gone') foot = `<button class="primary" data-act="netopen" data-v="new">${$t('main.netModal.start_again')}</button>`;
  return `<div class="exchange netm" data-stage="${stage}">
    <div class="exchangehead">${titleCrest()}<h2>${$t('main.netModal.head.a_match_with_a_friend')}</h2>
      ${state ? `<span>${state}</span>` : ''}
      ${N.leaving && playing ? '' : `<button data-act="netback">${close}</button>`}
    </div>
    <div class="exchangepages" tabindex="0">${stage === 'start' ? matchStart() : codes ? matchCodes(N) :
      stage === 'hello' ? `<div class="matchwait" role="status">${campSign('swords')}${$t('main.netModal.joined_waiting_for_their_game_to')}</div>` : matchBoard(S)}</div>
    ${foot ? `<div class="matchfoot">${foot}</div>` : ''}
  </div>`;
}

function paintMatchFaces() {
  const S = ui.net.S;
  document.querySelectorAll('#modalBox [data-matchface]').forEach(cv => {
    const mine = cv.dataset.matchface === 'me';
    drawPortrait(cv, mine ? S.me.g : S.them.g, mine ? 0 : 1);
  });
}

// Keep the roster in place as the other player makes a choice or changes their mind.
function refreshNet() {
  if (!atFriend()) return;
  const pane = $('#modalBox .exchangepages'), same = $('#modalBox .netm').dataset.stage === netPage(ui.net);
  const top = same && pane.scrollTop;
  modalQueue[0] = netModal(); paintModal();
  if (top) $('#modalBox .exchangepages').scrollTop = top;
}

function clearNetError(el) {
  const N = ui.net;
  N.paste = el.value;
  const error = $('#netError');
  if (!error) return;
  N.msg = ''; error.remove();
  el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby');
}
document.addEventListener('input', e => { if (e.target.id === 'netIn' && ui.net) clearNetError(e.target); });

async function makeInvitation() {
  const N = ui.net = { step: 'invite' }; refreshNet();
  try {
    const I = await netInvite();
    if (ui.net !== N) { I.link.close(); return; }
    N.inv = I; N.code = I.code; netJoin(I.link, true);
  } catch (e) { if (ui.net !== N) return; N.msg = $t('main.ACTIONS.netinvite.your_game_could_not_make_an'); }
  refreshNet();
}
async function acceptAnswer() {
  const N = ui.net;
  if (!N || !N.inv || N.busy || N.waiting) return;
  N.paste = $('#netIn').value; N.busy = true; N.msg = ''; refreshNet();
  let ok = false;
  try { ok = await N.inv.answer(N.paste); } catch (e) { /* a damaged answer */ }
  if (ui.net !== N || netPage(N) !== 'invite') return;
  N.busy = false; N.waiting = ok;
  if (!ok) N.msg = $t('main.ACTIONS.netconnect.that_is_not_an_answer_to_this');
  SFX.ui(ok ? 'tick' : 'thud'); refreshNet();
}
async function makeAnswer() {
  const N = ui.net;
  if (!N || N.step !== 'answer' || N.busy || N.code) return;
  N.paste = $('#netIn').value; N.busy = true; N.msg = ''; refreshNet();
  let A = null;
  try { A = await netAnswer(N.paste); } catch (e) { N.msg = $t('main.friend.failed'); }
  if (ui.net !== N) { if (A) A.link.close(); return; }
  N.busy = false;
  if (!A) { N.msg = N.msg || $t('main.ACTIONS.netmake.that_is_not_an_invitation_paste'); SFX.ui('thud'); refreshNet(); return; }
  N.code = A.code; netJoin(A.link, false);
  SFX.ui('tick'); refreshNet();
  $('#netOut').scrollIntoView({ block: 'center' });
}
// The line to the other game is open: the session begins, and whatever it says is shown.
function netJoin(link, host) {
  const S = netSession(link, host);
  ui.net.S = S;
  S.told = () => {
    if (!ui.net || ui.net.S !== S) return;
    if (S.stage === 'gone') ui.net.leaving = false;
    if (S.stage === 'fight' && !(fight && fight.net === S)) { netArenaShut(); while (modalQueue.length) closeModal(); netFight(S); return; }
    // Either player can ask for another bout. Replace the result in the same window.
    if (S.stage === 'lobby' && fight && fight.net === S && fight.finished) netArenaShut();
    refreshNet();
  };
}
// Out onto the sand, both games at once.
function netFight(S) {
  const B = S.match.B, H = B.names;
  $('#arena').classList.add('net');
  openArena(B, { net: S }, `<span style="color:${B.col[0]}">${esc(H[0])}</span> <span class="dim">${$t('main.startPractice.against')}</span> <span style="color:${B.col[1]}">${esc(H[1])}</span> <span class="dim">${$t('main.netFight.a_match_with_blunted_swords')}</span>`);
}
// The arena of a match that is done with is shut.
function netArenaShut() {
  if (!fight || !fight.net || !fight.finished) return;
  SFX.stop(); SFX.music(G.field ? 'wild' : 'ludus');
  $('#arena').hidden = true; $('#arena').classList.remove('net'); fight = null;
  render();
}
// A bout that has left the card takes with it the men who were entered for it.
function prunePicks() { Object.keys(ui.picks).forEach(k => { if (!(G.bouts || []).some(b => b.id === +k)) delete ui.picks[k]; }); }
// Puts text on the clipboard, by the new way or the old, and says when it is there.
function copyText(text, done, failed) {
  const old = () => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0';
    document.body.appendChild(ta); ta.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch (e) { /* clipboard unavailable */ }
    ta.remove();
    if (copied) done(); else if (failed) failed();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
}

// The Crossed Swords. Keep the standings and reports independent of the house being studied.
function rivalTable(rows, today) {
  const top = Math.max(rows[0].p, 1);
  return rows.map(({ H, name, p }, i) => {
    const me = !H, on = H && ui.hsel === H.id, change = H && H.was != null ? p - H.was : 0;
    const record = me ? $t('main.viewRivals.table.your_renown_is_your_fame') : H.won + H.lost
      ? $t('main.viewRivals.table.lost_won_to_you', { lost: H.lost, won: H.won }) : $t('main.visitorRows.never_met');
    const trend = change ? $t('main.viewRivals.table.v_v2_since_the_games_before_last', { v: change > 0 ? $t('main.viewRivals.table.up') : $t('main.viewRivals.table.down'), v2: Math.abs(change) }) : '';
    const what = H && $t('main.viewRivals.table.renown_p_v_a_house_gains_about', { p, rate: houseDef(H.id).rate, v: trend });
    const row = `<b class="rk">${i + 1}</b><span class="leaguename">
        <strong>${me ? '' : swatch(H.id)}${name}${H && today.some(b => b.houseId === H.id) ? campSign('swords') : ''}</strong>
        <span>${record}${me ? '' : ` · <span class="${H.grudge >= 40 ? 'bad' : ''}">${feudWord(H.grudge)}${H.grudge ? ' ' + Math.round(H.grudge) : ''}</span>`}</span></span>
      <span class="leaguepoints"><b>${p}</b>${change ? `<small class="${change > 0 ? 'good' : 'bad'}">${change > 0 ? '▲' : '▼'}${Math.abs(change)}</small>` : ''}<span class="bar prog"><i style="width:${pct(p, top)}%"></i></span></span>`;
    return me ? `<div class="leaguehome">${row}</div>` :
      `<button class="lrow${on ? ' sel' : ''}${on ? ' on' : ''}" data-act="rowsel" data-v="hsel" data-w="${H.id}" aria-pressed="${on}"${tip(what)}>${row}</button>`;
  }).join('');
}

function rivalStandings(rows, today) {
  const news = (G.rivalMoves || []).map(x => ({ d: x.d + 0.5, x })).concat((G.rivalNews || []).map(x => ({ d: x.d, x }))).sort((a, b) => b.d - a.d);
  const log = ui.houseNews, guests = G.visitors || [], guest = visitorOf(ui.hsel);
  const visiting = guests.length ? `<button class="${guest && !log ? 'on' : ''}" data-act="hpage" data-v="visitors" data-w="${(guest || guests[0]).id}" aria-pressed="${!!guest && !log}">${$t('main.guest.visitors', { n: guests.length })}</button>` : '';
  const tab = (k, label, on) => `<button class="${on ? 'on' : ''}" data-act="hpage" data-v="${k}" aria-pressed="${!!on}">${label}</button>`;
  const stories = () => news.map(({ x }) => `<div>${x.text
    ? $t('main.houses.move', { week: x.d, mark: swatch(x.h), name: houseDef(x.h).name, text: x.text })
    : $t('main.viewRivals.week_d_swatch_name_beat_swatch2', { d: x.d, swatch: swatch(x.w), name: houseDef(x.w).name, swatch2: swatch(x.l), name2: houseDef(x.l).name, by: x.by })}</div>`).join('');
  return `<section class="league">
    <div class="panetabs">${tab('table', $t('main.viewRivals.standing'), !log && !guest)}${visiting}${tab('news', $t('main.houses.news', { n: news.length }), log)}</div>
    ${log ? `<div class="rnews" tabindex="0" data-pane="rivalnews">${news.length ? stories() : `<p>${$t('main.houses.quiet')}</p>`}</div>`
      : guest ? `<div class="guestrows" data-pane="visitors">${visitorRows()}</div>`
      : `<div class="standing" data-pane="houses">${rivalTable(rows, today)}</div>`}
  </section>`;
}

// Only confirm an offer still on the screen, at the price the player saw.
function rivalArmed(H, action, cost) {
  const a = ui.dealArm;
  return a && a.house === H.id && a.action === action && a.cost === cost && a.week === G.day;
}

function rivalOffer(H, kind, label, effect, man) {
  const action = man ? 'buy:' + man.id : kind, cost = dealCost(kind, man);
  const why = dealBlock(H, kind, man), armed = !why && rivalArmed(H, action, cost);
  const price = cost ? $t('main.market.denarii', { n: cost }) : $t('main.houses.call');
  const reason = H.dealt === dealCycle() || (kind === 'gift' && !H.grudge) ? '' : why;
  const quote = man ? $t('main.houses.buy', { name: man.name }) : label;
  const button = armed ? $t('main.houses.confirm') : man ? $t('main.viewRivals.list.buy_dealcost', { dealCost: cost }) : price;
  return `<div class="houseoffer${armed ? ' armed' : ''}">
    ${man && !armed ? '' : `<div class="terms"><b>${armed ? `${quote} · ${price}` : label}</b>${effect}
      ${!man && reason ? `<div class="bad">${reason}</div>` : ''}</div>`}
    <div class="houseacts">
      <button class="${armed ? 'primary' : ''}" data-act="hdeal" data-v="${H.id}" data-w="${action}" ${why ? 'disabled' : ''}
        aria-label="${esc(`${armed ? button + ' · ' : ''}${quote} · ${price}`)}">${button}</button>
      ${armed ? `<button data-act="hcancel">${$t('main.saveActions.cancel')}</button>` : ''}
    </div>
    ${man && reason ? `<small>${reason}</small>` : ''}
  </div>`;
}

function rivalDeals(H) {
  const messages = saidThisWeek('dealMsg'), dm = messages && messages.replies[H.id];
  const used = H.dealt === dealCycle();
  const deadline = used ? $t('main.houses.again', { week: nextMarket() }) : $t('main.houses.limit');
  return `<section class="negotiations">
    <h3>${campSign('purse')}${$t('main.viewRivals.deals.dealings')}<small>${deadline}</small></h3>
    <div class="termslist" tabindex="0" data-pane="terms-${H.id}-${used}-${G.day}">
      ${dm ? `<div role="status" class="dealmsg ${dm.ok ? 'good' : 'bad'}">${dm.text}</div>` : ''}
      ${rivalOffer(H, 'spar', $t('main.viewRivals.deals.train_against_them'), $t('main.houses.spar', { stat: STAT_NAMES[sparStat(H)].toLowerCase(), limit: SPAR_FEUD }))}
      ${rivalOffer(H, 'gift', $t('main.viewRivals.deals.send_a_gift'), H.grudge ? $t('main.houses.gift', { n: Math.min(20, Math.round(H.grudge)) }) : $t('main.houses.peace'))}
      ${rivalOffer(H, 'challenge', H.called ? $t('main.viewRivals.deals.called_out') : $t('main.viewRivals.deals.call_them_out'), $t('main.houses.challenge', { week: nextGames() }))}
      ${rivalOffer(H, 'sabotage', $t('main.viewRivals.deals.sabotage'), $t('main.houses.sabotage', { n: 20 + tier() * 10 }))}
    </div>
  </section>`;
}

function rivalFighter(H, e, champion, best, card) {
  const vow = vowNote(e), lost = G.roster.filter(g => g.lostTo && g.lostTo.gid === e.id);
  const gear = $t('main.houses.carries', { name: e.name, kit: abilitiesOf(e).map(a => a.name).join(', ') || $t('main.boutCard.foes.no_abilities') });
  const past = !vow && lost.length ? ` <span class="bad">${$t('main.viewRivals.list.beat_join', { join: lost.map(g => g.name).join(', ') })}</span>` : vow;
  const delta = best && rating(e) - rating(best);
  const booked = card.some(b => b.enemyIds && b.enemyIds.includes(e.id));
  return `<div class="houseman">
      <canvas width="48" height="56" data-rportrait="${H.id}:${e.id}" aria-hidden="true"></canvas>
      <div class="fighterinfo"${tip([gear, ...e.traits.map(t => TRAITS[t].name + ': ' + TRAITS[t].desc)].join('\n'))}>
        <strong>${e.name} ${styleMark(e)}</strong> ${RANKS[e.rank].name} &middot; ${CLASSES[e.cls].name}
        ${champion ? `<span class="chip gold">${$t('main.arenaStandings.ranks.champion')}</span>` : ''}
        ${booked ? `<span class="gold">${$t('main.viewRivals.table.on_this_weeks_card')}</span>` : ''}
        <div>${rivalNote(e)}${past}</div>
        <div class="sks"><b class="gold num">${$t('main.houses.power', { n: rating(e) })}</b>
          ${STATS.map(k => `<span class="sk">${ic(k)}<b class="num">${e.stats[k]}</b></span>`).join('')}
          ${best ? `<span class="${delta > 0 ? 'bad' : 'dim'}"${tip($t('main.visitorDetail.list.against_name_your_strongest_at', { name: best.name, rating: rating(best) }))}>${$t('main.houses.against', { n: delta > 0 ? '+' + delta : delta, name: best.name })}</span>` : ''}
        </div>
      </div>
      ${champion || H.men ? '' : rivalOffer(H, 'buy', '', $t('main.houses.kit'), e)}
    </div>`;
}

function rivalProfile(H, card) {
  const d = houseDef(H.id), way = HOUSE_WAYS[d.trait];
  const men = H.roster.slice().sort((a, b) => rating(b) - rating(a)), best = G.roster.slice().sort((a, b) => rating(b) - rating(a))[0];
  const styles = STATS.map(k => [k, men.filter(e => styleOf(e) === k).length]).filter(x => x[1]);
  const lead = styles.slice().sort((a, b) => b[1] - a[1])[0];
  const counters = lead && G.roster.filter(g => styleOf(g) === STYLE_LOSES[lead[0]]).length;
  const advice = !lead ? '' : counters
    ? $t('main.houses.counter', { n: counters, style: STAT_NAMES[lead[0]].toLowerCase(), beats: STAT_NAMES[STYLE_LOSES[lead[0]]] })
    : $t('main.houses.train', { style: STAT_NAMES[lead[0]].toLowerCase(), beats: STAT_NAMES[STYLE_LOSES[lead[0]]].toLowerCase() });
  const form = (H.form || []).map(r => `<i class="${r === 'W' ? 'w' : 'l'}">${r}</i>`).join('') || $t('main.viewRivals.form.no_word_yet');
  const gap = H.prestige - G.fame, feud = Math.round(H.grudge);
  const bouts = card.map(b => {
    const match = b.grudge ? $t('main.viewRivals.a_grudge_match') : b.called ? $t('main.viewRivals.your_challenge') :
      b.size === 1 ? $t('main.visitorDetail.a_duel') : $t('main.visitorDetail.size_a_side', { size: b.size });
    return match + (b.death ? $t('main.viewRivals.to_the_death') : '');
  });
  return `<section class="housecard" tabindex="0" data-pane="rival-${H.id}" style="--house:${d.col}">
    <div class="faced">
      <canvas class="portrait" width="96" height="112" data-folk="house:${H.id}" aria-hidden="true"></canvas>
      <div><h3${tip(d.blurb)}>${d.name}<small>${$t('main.viewRivals.lanista_length_fighters', { lanista: d.lanista, length: men.length })}</small></h3>
        <div>${typeof way === 'function' ? way() : way}</div>
        <div class="houseways">${styles.map(([k, n]) => `<span class="sk">${ic(k)}<b class="num">${n}</b></span>`).join('')} <span>${advice}</span></div>
      </div>
    </div>
    <div class="rivalstats">
      <div${gap > 0 ? tip($t('main.viewRivals.beating_a_house_that_stands')) : ''}>${$t('main.viewRivals.renown_prestige', { prestige: H.prestige })}
        <small>${gap > 0 ? $t('main.viewRivals.v_above_you', { v: gap }) : gap < 0 ? $t('main.viewRivals.v_below_you', { v: -gap }) : $t('main.houses.level')}</small></div>
      <div${tip($t('main.viewRivals.their_last_five_results_against'))}>${$t('main.viewRivals.against_you_won_lost', { won: H.won, lost: H.lost })}<small class="form">${form}</small></div>
      <div${tip('feud')}><span>${$t('main.viewRivals.feud')}</span> <b class="num ${feud >= 40 ? 'bad' : ''}">${feud}/100</b>
        <small>${feudWord(H.grudge)} · ${H.grudge >= 40 ? $t('main.houses.grudge') : $t('main.houses.short', { n: Math.ceil(40 - H.grudge) })}</small>
        <div class="bar hp"><i style="width:${pct(feud, 100)}%"></i><u style="left:40%"></u></div></div>
    </div>
    ${bouts.length ? `<div class="gold oncard">${campSign('swords')}${$t('main.visitorDetail.on_this_weeks_card_join', { join: bouts.join('; ') })}</div>` : ''}
    ${H.called ? `<div class="gold oncard">${$t('main.houses.pending', { week: nextGames() })}</div>` : ''}
    ${men.map((e, i) => rivalFighter(H, e, i === 0, best, card)).join('')}
  </section>`;
}

function viewRivals() {
  const S = keepSel('hsel', G.houses.concat(G.visitors || [])), X = S && S.men ? S : null, H = X ? null : S;
  const rows = G.houses.map(h => ({ name: houseDef(h.id).name, p: h.prestige, H: h }))
    .concat([{ name: $t('main.viewRivals.rows.your_ludus'), p: G.fame }]).sort((a, b) => b.p - a.p);
  const mine = rows.findIndex(r => !r.H), above = rows[mine - 1], below = rows[mine + 1];
  const today = (G.bouts || []).filter(b => !b.done && b.houseId);
  const hot = G.houses.slice().sort((a, b) => b.grudge - a.grudge)[0], call = today.find(b => b.grudge);
  const rank = above ? $t('main.viewRivals.v_fame_to_pass_name', { v: above.p - G.fame + 1, name: above.name })
    : below ? $t('main.houses.lead', { n: G.fame - below.p, name: below.name }) : $t('main.viewRivals.no_one_stands_above_you');
  return `<div class="fill one"><div class="trade rivalsdesk">
    <div class="marketbar">
      <h2>${titleCrest()}${$t('main.helpModal.pages.rival_houses')}</h2>
      <span>${campSign('purse')}<b>${$t('main.market.denarii', { n: G.denarii })}</b></span>
      <span${tip($t('main.viewRivals.renown_comes_from_fame_win_bouts'))}>${$t('main.viewRivals.ordinal_of_length', { ordinal: ordinal(mine + 1), length: rows.length })} · ${rank}</span>
      ${call ? `<span class="bad"${tip($t('main.viewRivals.leave_it_unanswered_and_it_costs'))}><b>${$t('main.viewRivals.house_calls_you_out_this_week', { house: call.house })}</b></span>` :
        hot && hot.grudge >= 25 ? `<span class="${hot.grudge >= 40 ? 'bad' : ''}"${tip('feud')}>${$t('main.viewRivals.feudword_with_name', { feudWord: feudWord(hot.grudge), name: houseDef(hot.id).name })}</span>` : ''}
      <div class="guestacts">
        <button data-act="visitopen"${tip($t('main.viewRivals.a_friend_who_plays_can_send_you'))}>${$t('main.viewRivals.exchange_codes')}</button>
        <button data-act="netopen"${tip($t('main.viewRivals.fight_a_friend_now_their_game'))}>${$t('main.viewRivals.fight_a_friend_now')}</button>
      </div>
    </div>
    <div class="rivalgrid">
      ${rivalStandings(rows, today)}
      ${H ? rivalProfile(H, today.filter(b => b.houseId === H.id)) + rivalDeals(H) :
        X ? visitorDetail(X) : ''}
    </div>
    ${tavernHtml()}
  </div></div>`;
}

function festivalNote(brief) {
  const f = G.festival;
  if (!f) return '';
  const today = f.day === G.day && G.bouts, type = today ? (f.shown || f.type) : f.type, F = FESTIVALS[type], left = f.day - G.day;
  const when = today ? $t('main.calendar.this_week') : left === 1 ? $t('main.calendar.next_week') : $t('main.festivalNote.when.in_left_weeks', { left });
  const need = today ? crownNeed() : FEST_CROWN[type], won = f.won || 0;
  const crownText = type === 'tourney' ? $t('main.festivalNote.crownText.win_the_tournament') : type === 'melee' ? $t('main.festivalNote.crownText.win_the_great_melee') : $t('main.festivalNote.crownText.win_need_of_the_festivals_bouts', { need });
  const crown = f.crowned ? `<span class="gold">${$t('main.festivalNote.crown.crowned_victor')}</span>` : today && type !== 'tourney' ? $t('main.festivalNote.crown.crown_won_of_need_won', { won, need }) : $t('main.festivalNote.crown.crown_crowntext', { crownText });
  const crownTip = $t('main.festivalNote.crownTip.be_named_victor_of_the_festival', { crownText, round5: round5(PURSE[tier()] * 0.8), trophies: trophies() });
  const sb = sponsorBlock(), canAsk = !f.sponsor && left <= 5 && left >= 0 && !(today && G.bouts.some(b => b.done));
  const sponsor = f.sponsor ? `<span class="chip gold"${tip($t('main.festivalNote.sponsor.your_name_is_on_the_festival'))}>${$t('main.festivalNote.sponsor.sponsor')}</span>`
    : canAsk ? `<button class="mini" data-act="sponsor" ${sb ? 'disabled' : ''}${tip($t('main.festivalNote.sponsor.pay_sponsorcost_denarii_to_put', { sponsorCost: sponsorCost(), v: sb ? '\n' + sb : '' }))}>${$t('main.festivalNote.sponsor.sponsor_it_sponsorcost', { sponsorCost: sponsorCost() })}</button>` : '';
  if (brief) return `<div class="panel festline"><b${tip(F.blurb)}>${F.name}</b> <small>${when}</small> <small${tip(crownTip)}>&middot; ${crown}</small>${sponsor}</div>`;
  const Q = G.festQueue || [], then = Q.slice(0, 1).map(x => `<span${tip(`${FESTIVALS[x.type].blurb}${Q.length > 1 ? $t('main.festivalNote.then.after_it_join', { join: Q.slice(1).map(y => $t('main.festivalNote.then.name_week_day', { name: FESTIVALS[y.type].name, day: y.day })).join('; ') }) : ''}`)}>${$t('main.festivalNote.then.name_week_day_2', { name: FESTIVALS[x.type].name, day: x.day })}</span>`).join('');      // the one after this; those after that, when the mouse rests on it
  return `<div class="panel festcard"><h3><span${tip(F.blurb)}>${F.name}</span> <small>${when}</small>${sponsor}</h3>
    <div class="festmeta"><span${tip(crownTip)}>${crown}</span>${then ? `${$t('main.festivalNote.then_then', { then })}` : ''}</div></div>`;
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
    const name = e.you ? (me ? me.name : open ? $t('main.tourneyPanel.ent.your_man') : $t('main.boutCard.cond.your_man')) : e.name;
    const what = e.you ? (me ? `${me.name}, yours: ${CLASSES[me.cls].name}, might ${might(me)}.` : $t('main.tourneyPanel.ent.the_place_kept_for_your_man_if'))
      : g ? `${e.name} of ${houseDef(e.hid).name}: ${CLASSES[g.cls].name}, might ${might(g)}, ${g.wins}W ${g.losses}L.${T.state === 'running' && !outNow && tHealth(g) < 0.995 ? $t('main.tourneyPanel.ent.what_the_rounds_have_cost_him_he', { v: Math.round(tHealth(g) * 100) }) : ''}` : `${e.name} of ${houseDef(e.hid).name}.`;
    const held = !e.you && G.laurels && G.laurels.length && G.laurels[G.laurels.length - 1].gid === e.gid && G.laurels[G.laurels.length - 1].day !== G.day;
    const bettable = canBet && o, tag = bettable ? 'button' : 'div';
    return `<${tag} class="bent ${e.you ? 'you' : ''} ${outNow ? 'out' : ''} ${bettable && ui.tbet === key ? 'on' : ''}" ${bettable ? `data-act="tbetpick" data-v="${key}" aria-pressed="${ui.tbet === key}"` : ''}${tip(what + (held ? $t('main.tourneyPanel.ent.he_took_the_laurel_last_time') : '') + (o && r === 0 && T.state !== 'done' ? $t('main.tourneyPanel.ent.the_bookmakers_give_him_aspct', { asPct: asPct(o.p), pay: o.pay, v: canBet ? $t('main.tourneyPanel.ent.click_to_back_him') : '' }) : ''))}>${e.you ? '' : swatch(e.hid)}<span>${name}</span>${held ? '<i>&#9733;</i>' : ''}${bettable ? `<small class="price">×${o.pay}</small>` : ''}${g && r === 0 ? `<b class="num">${might(g)}</b>` : ''}</${tag}>`;
  };
  const heads = [$t('main.booking.quarters'), $t('main.booking.semis'), $t('main.tourneyPanel.heads.final'), $t('main.tourneyPanel.heads.laurel')];
  // Draw the paths for a full field. Watching without entering leaves a bye in the first round.
  const bracket = `<div class="bracket">${heads.map((heading, r) => {
    const slots = cols[r] ? cols[r].map(e => ent(e, r)).join('') : r === 3 ? titleCrest()
      : Array.from({ length: 8 >> r }, () => '<i class="vacancy" aria-hidden="true"></i>').join('');
    const pairs = r < 3 && cols[0].length === 8 ? `<div class="paths" aria-hidden="true">${'<i></i>'.repeat(4 >> r)}</div>` : '';
    return `<div class="bcol"><div class="bhead">${cols[0].length < 8 && r === 0 ? $t('main.tourneyPanel.bracket.the_field') : heading}</div><div class="bents">${slots}${pairs}</div></div>`;
  }).join('')}</div>`;
  // the bet on the laurel
  let bet = '';
  if (T.bet) bet = `<div class="tbet">${$t('main.tourneyPanel.your_bet_stake_on_name_at_x_pay', { stake: T.bet.stake, name: T.bet.name, pay: T.bet.pay, v: T.bet.settled ? (T.bet.won ? `${$t('main.tourneyPanel.it_pays_gain', { gain: T.bet.gain })}` : `${$t('main.tourneyPanel.lost')}`) : `${$t('main.tourneyPanel.to_pay_v', { v: Math.round(T.bet.stake * T.bet.pay) })}` })}</div>`;
  else if (canBet) {
    const o = ui.tbet && odds[ui.tbet];
    bet = `<div class="tbet"${tip($t('main.tourneyPanel.you_may_place_one_bet_on_who'))}>${$t('main.tourneyPanel.back_a_man_v', { v: o
      ? `<span>${$t('main.tourneyPanel.name_at_x_pay', { name: o.name, pay: o.pay })}</span><div class="acts mini">${[25, 50, 100, 250].map(w => `<button class="mini" data-act="tbet" data-v="${w}" ${G.denarii < w ? 'disabled' : ''}>${w}</button>`).join('')}</div>`
      : `<small class="dim">${$t('main.tourneyPanel.click_a_man_on_the_bracket_to')}</small>` })}</div>`;
  }
  const past = (G.laurels || []).filter(x => x.day !== G.day).slice(-3).reverse();
  const pastRow = past.length ? `<div class="tpast">${$t('main.tourneyPanel.pastRow.past_laureates_join', { join: past.map(x => `<span>${x.hid ? swatch(x.hid) : ''}<b class="${x.hid ? '' : 'gold'}">${x.name}</b> <small>${$t('main.tourneyPanel.pastRow.week_day', { day: x.day })}</small></span>`).join('') })}</div>` : '';
  let body;
  if (open) {
    const avail = G.roster.filter(canFight);
    if (!avail.some(g => g.id === ui.tpick)) ui.tpick = null;
    const chips = avail.map(g => `<button class="mini ${ui.tpick === g.id ? 'on' : ''}" aria-pressed="${ui.tpick === g.id}" data-act="tpick" data-v="${g.id}">${g.name} <span class="num">${might(g)}</span></button>`).join('')
      || `<span class="dim">${$t('main.tourneyPanel.chips.no_one_is_fit_to_enter')}</span>`;
    body = `<div class="sendmen acts mini"><span class="lbl"${tip($t('main.tourneyPanel.choose_a_champion_he_may_fight'))}>${$t('main.tourneyPanel.your_champion')}</span>${chips}</div>
      <div class="row fightrow"><button class="primary" data-act="tenter" ${ui.tpick && G.denarii >= T.fee ? '' : 'disabled'}${tip(G.denarii < T.fee ? $t('main.tourneyPanel.the_entry_fee_is_fee_denarii_and', { fee: T.fee }) : $t('main.tourneyPanel.he_is_entered_and_the_draw_is'))}>${$t('main.tourneyPanel.enter_the_lists_fee', { fee: T.fee })}</button>
        <button class="mini ${ui.watchArm ? 'primary' : ''}" data-act="twatch"${tip($t('main.tourneyPanel.enter_nobody_and_watch_it_fought'))}>${ui.watchArm ? $t('main.tourneyPanel.sure_watch') : $t('main.tourneyPanel.watch_from_the_stands')}</button>${pastRow.replace('class="tpast"', 'class="tpast inrow"')}</div>`;
  } else if (T.state === 'running' && T.bout && me) {
    const o = winOdds([me], boutEnemies(T.bout)), foe = boutEnemies(T.bout)[0], tb = tendBlock();
    const wager = boutStake(T.bout);
    const tend = T.round === 0 ? '' : `<div class="tbet"><span class="lbl"${tip($t('main.tourneyPanel.tend.between_rounds_he_gets_a_little'))}>${$t('main.tourneyPanel.tend.between_rounds')}</span>${T.tended
      ? `<span class="gold">${TENDS[T.tended].name}</span>`
      : Object.keys(TENDS).map(k => `<button class="mini" data-act="ttend" data-v="${k}" ${tb ? 'disabled' : ''}${tip(tb || TENDS[k].what)}>${TENDS[k].name}</button>`).join('')}</div>`;
    body = `<div class="kvs three">
        <div><span>${ROUND_NAMES[T.round]}</span><b style="font-size:15px">${foe ? foe.name : '&mdash;'}</b><small>${foe ? $t('main.tourneyPanel.name_might_might', { name: CLASSES[foe.cls].name, might: might(foe) }) : ''}</small></div>
        <div><span>${me.name}</span><b class="num ${me.hp < maxHp(me) * 0.5 ? 'bad' : ''}">${Math.round(me.hp)}/${maxHp(me)}</b><small>${$t('main.tourneyPanel.health_might_might_v', { might: might(me), v: me.whet ? $t('main.tourneyPanel.blade_whetted') : '' })}</small></div>
        <div><span>${$t('main.tourneyPanel.chance')}</span><b class="num ${o.p >= 0.5 ? 'good' : 'bad'}">${asPct(o.p)}</b><small>${$t('main.tourneyPanel.the_bookmakers_pay_x_pay', { pay: wagerReturn(100, o.pay, 'win') / 100 })}</small></div></div>
      ${tend}
      <div class="wagerrow"><span class="lbl"${tip('wager')}>${$t('main.boutCard.wager')}</span><div class="acts mini">${wagerButtons(T.bout)}</div>
        <small class="dim" style="margin-left:8px;flex:1">${wager ? $t('main.tourneyPanel.pays_v_if_he_wins', { v: wagerReturn(wager, o.pay, 'win') }) : ''}</small>
        <button class="primary" data-act="tfight"${tip($t('main.boutCard.key_enter'))}>${$t('main.boutCard.to_the_sand')}</button></div>`;
  } else {
    body = T.champion === 'you' ? `<b class="gold">${$t('main.tourneyPanel.your_man_wears_the_laurel')}</b>` : `<span>${$t('main.tourneyPanel.v_v2_takes_the_laurel', { v: T.champion || $t('main.tourneyPanel.a_rival'), v2: T.championHouse ? $t('main.tourneyPanel.of_name', { name: houseDef(T.championHouse).name }) : '' })}</span>`;
  }
  return `<div class="booking bout lists"><h3>${$t('main.tourneyPanel.the_lists_prizes', { prizes })}</h3>
    ${bracket}
    ${T.state === 'done' && T.log.length ? `<div class="dim tlog">${T.log.slice(-2).join('<br>')}</div>` : ''}
    ${bet}
    ${body}
    ${open ? '' : pastRow}</div>`;
}

// ---------- save menu ----------

// How long ago a campaign was saved, in words.
function ago(t) {
  if (!t) return $t('main.ago.at_an_unknown_time');
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return $t('main.ago.just_now');
  if (m < 60) return $t('main.ago.m_minute_v_ago', { m, v: m === 1 ? '' : 's' });
  if (m < 60 * 24) { const h = Math.round(m / 60); return $t('main.ago.h_hour_v_ago', { h, v: h === 1 ? '' : 's' }); }
  return $t('main.ago.on_tolocaledatestring', { toLocaleDateString: new Date(t).toLocaleDateString([], { dateStyle: 'medium' }) });
}
// A slot is a campaign, not a request to load it. Looking through the five cards never touches the game.
function saveName(i, n) {
  return i.label || (i.gen > 1 ? $t('main.savesModal.cap1_generation', { cap1: cap1(ordinal(i.gen)) }) : cap1($t('main.savesModal.slot_slot', { slot: n })));
}

function saveCard(i, n, on, playing) {
  const face = i && i.men.length ? `<canvas class="portrait" width="96" height="112" data-sface="${n}:0"></canvas>`
    : `<span class="vacancy" aria-hidden="true">${i ? titleCrest() : '+'}</span>`;
  const status = playing ? `<span class="gold">${$t('main.savesModal.playing_now')}</span>`
    : i && i.won ? `<span class="gold">${$t('main.savesModal.state.victor')}</span>`
    : i && i.over ? `<span class="bad">${$t('main.savesModal.state.fallen')}</span>` : '';
  const words = i ? $t('main.savesModal.named_week_day_tier_v', { named: esc(saveName(i, n)), day: i.day, tier: i.tier, v: status || ago(i.savedAt) })
    : $t('main.saveCard.words.empty_slot_start_or_import_a');
  const brief = i ? $t('main.saveCard.brief.week_day', { day: i.day }) : $t('main.saveCard.brief.empty');
  return `<button class="savetile ${on ? 'on' : ''} ${i ? '' : 'empty'} ${playing ? 'cur' : ''}" data-act="slotpick" data-v="${n}" aria-pressed="${on}">
    <span class="sn">${n}</span>${face}<span class="st">${words}</span><span class="savebrief" aria-hidden="true">${brief}</span></button>`;
}

// Only the fame earned since the current arena counts towards the next one. A full bar ends the climb.
function saveFame(i) {
  const next = TIERS.find(t => t.fame > i.fame), target = next ? next.fame : FINAL_FAME;
  const from = TIERS[Math.max(0, (next ? TIERS.indexOf(next) : TIERS.length) - 1)].fame;
  const value = clamp(i.fame, from, target), part = Math.round((value - from) / (target - from) * 100);
  const goal = i.won ? $t('main.savesModal.the_great_arena_is_won') : next ? $t('main.saveFame.next', { more: target - value, name: next.name })
    : value < target ? $t('main.saveFame.goal.v_to_the_final_games', { v: target - value }) : $t('main.saveFame.goal.final_games_unlocked');
  return `<div class="savefame"><div>${$t('main.saveFame.ic_fame_fame_goal', { ic: ic('fame'), fame: i.fame, goal })}</div>
    <div class="saveway" role="progressbar" aria-label="${$t('main.finishFight.fame')}" aria-valuemin="${from}" aria-valuemax="${target}" aria-valuenow="${value}" aria-valuetext="${esc(goal)}"><i style="width:${part}%"></i></div></div>`;
}

function saveActions(n, cur, fresh, back) {
  const del = ui.confirmSlot === 'del' + n, copy = ui.confirmSlot === 'copy' + n, restore = back && ui.confirmSlot === 'restore' + n;
  if (del || copy || restore) {
    const what = del ? $t('main.saveActions.what.delete_slot_n_and_its_backup', { n }) : copy ? $t('main.saveActions.what.replace_slot_n_and_its_backup', { n })
      : $t('main.saveActions.what.restore_slot_n_to_week_day_later', { n, day: back.day });
    const act = del ? 'slotdel' : copy ? 'slotcopy' : 'slotrestore';
    return `<div class="saveacts confirm"><span role="alert">${what}</span>
      <button class="danger" data-act="${act}" data-v="${n}">${del ? $t('main.savesModal.delete') : copy ? $t('main.saveActions.overwrite') : $t('main.saveActions.restore')}</button>
      <button data-act="slotcancel">${$t('main.saveActions.cancel')}</button></div>`;
  }
  const resume = cur ? (titleOn() ? `<button class="primary" data-act="titlego">${$t('main.okBtn.continue')}</button>`
    : `<button class="primary" data-act="close">${$t('main.saveActions.resume.return_to_game')}</button>`)
    : `<button class="primary" data-act="slotload" data-v="${n}">${$t('main.saveActions.resume.load_campaign')}</button>`;
  return `<div class="saveacts">${resume}
    <button data-act="slotexport" data-v="${n}"${tip($t('main.savesModal.writes_this_save_to_a_file_you'))}>${$t('main.savesModal.export')}</button>
    ${cur || fresh ? '' : `<button data-act="slotcopy" data-v="${n}"${tip($t('main.savesModal.replaces_this_save_with_the_game'))}>${$t('main.savesModal.overwrite_with_current')}</button>`}
    <button class="erase" data-act="slotdel" data-v="${n}">${$t('main.savesModal.delete')}</button></div>`;
}

function saveDetail(info, sel, cur, fresh, bak) {
  const exact = t => t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const back = bak && backupDiffers(sel) ? bak : null;
  const state = info.won ? $t('main.savesModal.state.victor') : info.over ? $t('main.savesModal.state.fallen') : '';
  const men = info.men.map((g, k) => `<div class="saveman"><canvas class="portrait" width="96" height="112" data-sface="${sel}:${k}"></canvas>
    ${$t('main.saveDetail.men.name_power_powers', { name: esc(String(g && g.name || '')), powers: info.powers[k] })}</div>`).join('');
  const tier = info.fame >= FINAL_FAME ? TIERS.length : Math.max(0, TIERS.findIndex(t => t.name === info.tier));
  return `<div class="savedetail">
    <div class="savehead">
      <canvas class="savearena" width="112" height="40" data-tier="${tier}" aria-hidden="true"></canvas>
      <div class="savetitle">
        <div class="saveplace">${info.tier} ${state ? `<strong>${state}</strong>` : ''}</div>
        <label class="saveedit"><input class="savename" type="text" maxlength="28" value="${esc(info.label)}" placeholder="${esc(saveName(info, sel))}" data-chg="slotname" data-v="${sel}" aria-label="${$t('main.savesModal.name_of_the_campaign_in_slot_n', { n: sel })}"${tip($t('main.savesModal.a_name_of_your_own_for_this_save'))}>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor"><path d="M2 14 13 3l4 4L6 18l-5 1zM14 2l1-1q1-1 2 0l2 2q1 1 0 2l-1 1z"/></svg></label>
        <small title="${exact(info.savedAt)}">${info.gen > 1 ? `${$t('main.savesModal.cap1_generation', { cap1: cap1(ordinal(info.gen)) })} · ` : ''}${$t('main.savesModal.saved_ago', { ago: ago(info.savedAt) })}</small>
      </div>
    </div>
    <div class="savefacts">
      <div>${$t('main.savesModal.week_day', { day: info.day })}</div>
      <div><span>${$t('main.savesModal.purse')}</span><b class="${info.denarii < 0 ? 'bad' : 'gold'}">${ic('coin')}${info.denarii}</b></div>
      <div>${$t('main.savesModal.bouts_wins_losses', { wins: info.wins, losses: info.losses })}</div>
      <div>${$t('main.saveDetail.roster_roster', { roster: info.roster })}</div>
    </div>
    ${saveFame(info)}
    <div class="savemen"><h3>${$t('main.saveDetail.leading_gladiators')}</h3>${men ? `<div>${men}</div>` : `<p>${$t('main.saveDetail.no_gladiators_in_this_school')}</p>`}</div>
    <div class="saveback">${$t('main.saveDetail.campsign_morning_backup_v_v2', { campSign: campSign('book'), v: back ? $t('main.saveDetail.week_day_exact', { day: back.day, exact: exact(back.savedAt) }) : $t('main.saveDetail.no_earlier_copy_to_restore'), v2: back && !ui.confirmSlot ? `<button data-act="slotrestore" data-v="${sel}"${tip($t('main.savesModal.a_copy_from_the_morning_of_the', { exact: exact(back.savedAt) }))}>${back.day === info.day ? $t('main.savesModal.back_to_this_morning') : $t('main.savesModal.back_to_week_day', { day: back.day })}</button>` : '' })}</div>
    ${saveActions(sel, cur, fresh, back)}
  </div>`;
}

function emptySave(sel, fresh) {
  const way = (act, sign, title, what) => `<button class="savechoice" data-act="${act}" data-v="${sel}">${campSign(sign)}<span><b>${title}</b><small>${what}</small></span></button>`;
  return `<div class="savedetail empty">
    <div class="savehead"><canvas class="savearena" width="112" height="40" data-tier="0" aria-hidden="true"></canvas>
      <div class="savetitle"><div class="saveplace">${$t('main.savesModal.slot_slot', { slot: sel })}</div><h3>${$t('main.emptySave.begin_a_campaign')}</h3></div></div>
    <div class="saveways">
      ${way('slotnew', 'swords', $t('main.savesModal.free.new_game'), $t('main.emptySave.found_a_new_gladiator_school_in'))}
      ${fresh ? '' : way('slotcopy', 'book', $t('main.savesModal.free.copy_current'), $t('main.emptySave.keep_a_separate_copy_of_your'))}
      ${way('slotimport', 'arch', $t('main.savesModal.free.import'), $t('main.emptySave.open_a_campaign_from_an_exported'))}
    </div></div>`;
}

function savesModal() {
  const fresh = titleFresh(), infos = [null], backups = [null];
  let used = 0;
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const i = slotInfo(n), b = slotInfo(n, true);
    infos.push(i); backups.push(b); used += (i ? i.size : 0) + (b ? b.size : 0);
  }
  const count = infos.filter(Boolean).length;
  if (!(ui.saveSel >= 1 && ui.saveSel <= SLOT_COUNT)) ui.saveSel = !fresh && infos[slot] ? slot : Math.max(1, infos.findIndex(Boolean));
  const sel = ui.saveSel, info = infos[sel], cur = sel === slot && !!info && !fresh;
  const tiles = infos.slice(1).map((i, k) => saveCard(i, k + 1, k + 1 === sel, !!i && k + 1 === slot && !fresh));
  const where = typeof steamStore !== 'undefined' && steamStore ? $t('main.savesModal.where.kept_by_steam_cloud_a_file_to_a')
    : typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? $t('main.savesModal.where.kept_in_this_browser_on_this')
    : $t('main.savesModal.where.kept_in_the_programs_own_folder');
  return `<div class="saves">
    <div class="savebar">${titleCrest()}<h2>${$t('main.savesModal.saved_campaigns')}</h2>
      <small>${$t('main.savesModal.count_of_slot_count_slots_in_use', { count, SLOT_COUNT, v: used ? $t('main.savesModal.about_max_kb', { max: Math.max(1, Math.round(used / 1024)) }) : '' })}</small>
      <button data-act="close">${$t('main.visitModal.done')}</button></div>
    ${!fresh && saveFailed ? `<p class="savemsg bad" role="alert">${$t('main.savesModal.you_are_playing_v_week_day', { v: esc(G.label || '') || $t('main.savesModal.slot_slot', { slot }), day: G.day, unsavedSince: unsavedSince() })}</p>` : ''}
    ${ui.saveMsg ? `<p class="savemsg ${ui.saveErr ? 'bad' : 'good'}" role="status">${ui.saveMsg}</p>` : ''}
    <div class="savegrid"><div class="savelist">${tiles.join('')}</div>${info ? saveDetail(info, sel, cur, fresh, backups[sel]) : emptySave(sel, fresh)}</div>
    <p class="savewhere">${$t('main.savesModal.the_game_saves_itself_after')} ${where}</p>
  </div>`;
}
// The faces of a saves window, each of the man of its save that it asks for ("slot:place", the best first): painted
// once the window is shown, from the save as it is kept. A save the portrait painter cannot read is left without them.
function paintSaveFaces() {
  // The small arena picture belongs to the selected save, even while a different school is being played.
  document.querySelectorAll('#modalBox .savearena').forEach(cv => {
    const air = { sky: yardSky(0, 0.69), wx: yardWeather(0) };
    sidePic(cv.getContext('2d'), 'games', cv.width, cv.height, 0, { tier: +cv.dataset.tier, dg: 4, air });
  });
  const kept = {};
  document.querySelectorAll('#modalBox [data-sface]').forEach(cv => {
    const [n, k] = cv.dataset.sface.split(':').map(Number);
    if (!(n in kept)) kept[n] = slotInfo(n);
    const g = kept[n] && kept[n].men[k];
    if (g) try { drawPortrait(cv, g, 0); } catch (e) { /* a save from a game older than its portraits */ }
  });
}
function refreshSaves(msg, err) {
  ui.saveMsg = msg || ''; ui.saveErr = !!err;
  if (modalQueue.length && modalQueue[0].startsWith('<div class="saves">')) { modalQueue[0] = savesModal(); paintModal(); }      // (only the saves window: an export from the bar over another window leaves that one as it is)
  titleWrite();
}
// After the game in memory has been replaced: forget selections and redraw everything.
function afterLoad() {
  titleEnd();
  upgradeEnd();
  TICK.key = '';
  ui.failedSlot = 0;
  noticeWrite('saveok', '');
  ui.restart = null;
  modalQueue.length = 0; paintModal();
  prov.plan = null; prov.big = false;
  ui.cside = 'offers'; ui.csel = ui.roadJob = ui.promise = null; ui.cpicks = {}; ui.cterms = {};
  ui.sside = 'stock'; ui.smithtool = 'give'; ui.isel = ui.smithman = null;
  ui.marketReceipt = ui.mktMsg = ui.mseller = ui.msel = null; ui.mside = 'buy'; ui.rtab = 'stats';
  ui.petSel = ui.petArm = ui.petMsg = null;
  ui.hsel = ui.visitArm = ui.dealArm = ui.dealMsg = null; ui.houseNews = false;
  ui.tavMsg = ui.tavRoll = ui.nightOffer = null;
  ui.lfilter = ui.ltopic = 'all'; ui.lpage = 0; ui.ctab = 'house'; ui.recordWeek = null;
  ui.deedFilter = ui.menFilter = 'all';
  ui.sel = null; ui.picks = {}; ui.wagers = {}; ui.tpick = null; ui.overShown = false; ui.ruinShown = false; ui.confirmSlot = null; ui.saveMsg = ''; ui.tab = 'ludus';
  render();
  showWhatCame(); showLesson();
}
// A destructive button must be pressed twice; the first press only relabels it.
function confirmSlot(key) {
  if (ui.confirmSlot === key) { ui.confirmSlot = null; return true; }
  ui.confirmSlot = key; refreshSaves();
  // Keep the question in sight on short screens. A second press of Enter should be safe.
  const cancel = $('#modalBox [data-act="slotcancel"]');
  if (cancel && cancel.focus) cancel.focus();
  return false;
}

function vowNote(e) {
  const g = G.roster.find(x => x.wish && x.wish.gid === e.id);
  return g ? ` <span class="gold">${$t('main.vowNote.name_has_sworn_to_v_him', { name: g.name, v: g.wish.type === 'avenge' ? $t('main.vowNote.kill') : $t('main.vowNote.beat') })}</span>` : '';
}

// Bonds, vows, promises and the last few lines of a fighter's history, for the dossier.
// What the yard calls him, from what he has done.
function epithetOf(g) {
  const fought = g.wins + g.losses, scars = scarsOf(g).length;
  if (g.traits.includes('laureate')) return $t('main.epithetOf.the_laureate');
  if (g.traits.includes('embittered')) return $t('main.epithetOf.the_embittered');
  if (!fought) return $t('main.epithetOf.the_untried');
  if (g.wins >= 5 && !g.losses) return $t('main.epithetOf.the_unbeaten');
  if (g.kills >= 6) return $t('main.epithetOf.the_butcher');
  if ((g.fame || 0) >= 80) return $t('main.epithetOf.darling_of_the_crowd');
  if (scars >= 5) return $t('main.epithetOf.the_scarred');
  if (g.wins >= 10) return $t('main.epithetOf.the_old_hand');
  if (g.losses > g.wins && fought >= 4) return $t('main.epithetOf.the_survivor');
  if (g.kills >= 3) return $t('main.epithetOf.the_killer');
  if (g.wins >= 3 && g.losses <= 1) return $t('main.epithetOf.the_rising');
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
  const scarWords = Object.entries(sc).map(([k, n]) => plural(n, { cut: 'cut', deep: $t('main.storyBlock.scarWords.deep_wound'), claw: $t('main.storyBlock.scarWords.claw_mark'), arm: $t('main.storyBlock.scarWords.wound_to_the_arm') }[k] || 'scar'));
  const bio = [`${$t('main.storyBlock.bio.name_v_is_a_name2_from_v2_name3', { name: g.name, v: ep ? `${$t('main.storyBlock.bio.called_ep', { ep })}` : '', name2: c.name, v2: g.origin || $t('main.storyBlock.bio.nobody_knows_where'), name3: RANKS[g.rank].name, plural: plural(days, 'week') })}`,
    fought ? $t('main.storyBlock.bio.he_has_fought_plural_and_won', { plural: plural(fought, 'time'), wins: g.wins, v: g.kills ? $t('main.storyBlock.bio.and_killed_plural', { plural: plural(g.kills, 'man', 'men') }) : '' }) : $t('main.storyBlock.bio.he_has_not_yet_stood_on_the_sand'),
    scarWords.length ? $t('main.storyBlock.bio.he_carries_replace', { replace: scarWords.join(', ').replace(/, ([^,]*)$/, ' and $1') }) : fought >= 3 ? $t('main.storyBlock.bio.no_blade_has_marked_him_yet') : '',
    (g.fame || 0) >= 40 ? $t('main.storyBlock.bio.the_city_knows_his_name') : (g.fame || 0) >= 15 ? $t('main.storyBlock.bio.people_in_town_have_begun_to') : ''].filter(Boolean).join(' ');
  // those he is bound to, and what he has sworn or been promised
  const people = bonds.map(b => `<div class="sbond ${b.type}" data-act="dossier" data-v="${b.other.id}"${tip(b.type === 'friend' ? 'friend' : 'rivalbond')}><canvas width="48" height="56" data-portrait="${b.other.id}"></canvas><div><small>${b.type === 'friend' ? $t('main.storyBlock.people.friend') : $t('main.storyBlock.people.rival')}</small><b>${b.other.name}</b></div></div>`).join('');
  const vows = [];
  if (g.wish) vows.push(`<div class="svow bad"${tip('vow')}><small>${g.wish.type === 'avenge' ? $t('main.storyBlock.sworn_to_kill') : $t('main.storyBlock.wants_again')}</small><b>${g.wish.name}</b>${g.wish.for ? `<span>${$t('main.storyBlock.for_for', { for: g.wish.for })}</span>` : ''}</div>`);
  if (g.promise) { const left = Math.max(0, g.promise.at - g.wins); vows.push(`<div class="svow gold"${tip('promise')}>${$t('main.storyBlock.promised_his_freedom_v_bar', { v: left ? plural(left, $t('main.storyBlock.more_victory'), $t('main.storyBlock.more_victories')) : $t('main.storyBlock.it_is_owed_him_now'), bar: bar('prog', Math.max(0, 3 - left), 3) })}</div>`); }
  if (!g.promise && !g.away && canFree(g)) vows.push(`<div class="svow gold"${tip('free')}>${$t('main.storyBlock.has_earned_the_wooden_sword_on')}</div>`);
  const lines = story.slice().reverse().map(x => `<div class="sline ${storyKind(x.t)}">${$t('main.storyBlock.lines.week_d_t', { d: x.d, t: x.t })}</div>`).join('');
  return `<p class="sbio">${bio}</p>
    ${people || vows.length ? `<div class="sties">${people}${vows.join('')}</div>` : ''}
    <div class="shead">${$t('main.storyBlock.his_story_v', { v: `<b class="num">${story.length}</b>` })}</div>
    ${lines ? `<div class="slines">${lines}</div>` : `<div class="dim" style="font-size:13px">${$t('main.storyBlock.nothing_worth_telling_of_him_yet')}</div>`}`;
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

// The forge and the comparison under the mouse use the same percentages.
const piecePercent = v => +((v * 100).toFixed(1)) + '%';
const CMP_ROWS = [
  ['edge', $t('main.CMP_ROWS.damage_on_a_blow'), piecePercent], ['ward', $t('main.CMP_ROWS.taken_off_a_blow'), piecePercent],
  ['block', $t('main.perkEffect.block'), v => (v * 100).toFixed(1) + '%'], ['dodge', $t('main.perkEffect.dodge'), v => (v * 100).toFixed(1) + '%'], ['speed', $t('main.CMP_ROWS.speed'), v => Math.round(v * 100) + '%'],
  ['stunRes', $t('main.CMP_ROWS.stuns_shorter'), v => Math.round(v * 100) + '%'], ['critRes', $t('main.CMP_ROWS.fewer_critical_hits_taken'), v => Math.round(v * 100) + '%'],
  ['bleedRes', $t('main.CMP_ROWS.shrugs_off_bleeding'), v => Math.round(v * 100) + '%'], ['hamRes', $t('main.CMP_ROWS.shrugs_off_a_hamstring'), v => Math.round(v * 100) + '%'], ['armRes', $t('main.CMP_ROWS.shrugs_off_an_arm_wound'), v => Math.round(v * 100) + '%'],
];
function pieceComparison(it, cur, vs, preview = false) {
  const a = itemStats(it), b = vs && cur ? itemStats(cur) : null;
  const rows = CMP_ROWS.filter(([k]) => Math.abs(a[k]) > 1e-9 || (b && Math.abs(b[k]) > 1e-9)).map(([k, name, fmt]) => {
    const d = a[k] - (b ? b[k] : 0), flat = Math.abs(d) < 1e-9;
    const value = v => (v < -1e-9 ? '&minus;' : '') + fmt(Math.abs(v));
    const worn = vs && preview ? `<b class="num worn">${value(b ? b[k] : 0)}</b>` : '';
    return `<div class="cmprow"><span>${name}</span>${worn}<b class="num">${value(a[k])}</b>${vs ? `<i class="num ${flat ? 'dim' : d > 0 ? 'good' : 'bad'}">${flat ? '=' : (d > 0 ? '+' : '&minus;') + fmt(Math.abs(d))}</i>` : ''}</div>`;
  }).join('');
  const head = !vs ? '' : preview ? `<span></span><b>${$t('main.profile.worn')}</b><b>${$t('main.tips.new')}</b><i>${$t('main.tips.change')}</i>` : $t('main.cmpCard.this_change');
  return `<div class="cmprows${vs && preview ? ' versus' : ''}">${vs ? `<div class="cmprow head">${head}</div>` : ''}${rows}</div>`;
}
function cmpCard(id, gid) {
  const it = anyItem(id);
  if (!it) return '';
  const g = gid ? byId(gid) : null, cur = g && g.gear ? g.gear[it.slot] : null, vs = !!g && cur !== it;
  const side = (x, lbl) => `<div class="cmpside">${slotPic(x, it.slot, 36)}<div><small>${esc(lbl)}</small><b>${x ? `<span class="rar r${x.r}">${RARITY[x.r]}</span> ${esc(itemName(x))}` : it.slot === 'weapon' ? $t('main.cmpCard.side.a_practice_weapon_names', { WEAPON_NAMES: WEAPON_NAMES[g.cls] }) : $t('main.cmpCard.side.nothing')}</b></div></div>`;
  const notes = [it.relic ? RELICS[it.relic].note : '', it.fit && FITS[it.fit] ? `${FITS[it.fit].name}: ${FITS[it.fit].what}` : '', it.mw ? $t('main.cmpCard.notes.master_wrought_better_than_its') : '', it.slot === 'weapon' ? $t('main.cmpCard.notes.only_a_name_can_use_it', { name: CLASSES[it.cls].name }) : ''].filter(Boolean);
  return `<div class="cmp">${vs ? side(cur, $t('main.cmpCard.name_wears', { name: g.name })) : ''}${side(it, vs ? $t('main.tips.new') : SLOT_INFO[it.slot].name)}</div>
    ${pieceComparison(it, cur, vs, true)}
    ${notes.length ? `<div class="cmpnote">${notes.join('<br>')}</div>` : ''}`;
}

// The six equipment slots on a fighter's dossier, laid out round the man himself as he stands in what he wears.
// Click a slot and everything on the racks that fits it is set out underneath, best gain first.
function gearBlock(g) {
  if (!g.gear) return '';
  noteItems();
  const better = bestSpares(g), choice = ui.gearOpen && String(ui.gearOpen).startsWith(g.id + ':') ? ui.gearOpen.split(':')[1] : null;
  const mine = ['weapon'].concat(STYLE_KIT[g.cls]);
  const open = mine.includes(choice) ? choice : better.length ? better[0].slot : 'weapon';
  const spareOf = slot => G.armoury.filter(x => x.slot === slot && fits(x, g)).map(x => ({ x, dl: itemDelta(x, g) })).sort((a, b) => b.dl.d - a.dl.d);
  const smithOf = slot => G.smith.stock.filter(x => x.slot === slot && fits(x, g) && (!g.gear[slot] || x.r > g.gear[slot].r)).length;
  const slotBox = (slot, side) => {
    if (slot !== 'weapon' && !wears(g.cls, slot)) return `<div class="dslot ${side} none"${tip(`No ${CLASSES[g.cls].name} wears ${SLOT_INFO[slot].piece === 'helm' ? $t('main.gearBlock.slotBox.a_helm') : $t('main.gearBlock.slotBox.the_piece', { piece: SLOT_INFO[slot].piece })}.`)}>
      ${$t('main.gearBlock.slotBox.slotpic_name_not_worn_by_his', { slotPic: slotPic(null, slot, 36), name: SLOT_INFO[slot].name })}</div>`;      // (STYLE_KIT: what his style wears)
    const it = g.gear[slot], sp = spareOf(slot), up = sp.length && sp[0].dl.d > 0.05, sm = smithOf(slot);
    return `<button class="dslot ${side}${open === slot ? ' on' : ''}" aria-pressed="${open === slot}" data-act="gearmore" data-v="${g.id}" data-w="${slot}" ${it ? `data-cmp="${it.id}"` : tip($t('main.gearBlock.slotBox.name_v_click_to_see_what_on_the', { name: SLOT_INFO[slot].name, v: slot === 'weapon' ? $t('main.gearBlock.slotBox.a_practice_weapon_names', { WEAPON_NAMES: WEAPON_NAMES[g.cls] }) : $t('main.gearBlock.slotBox.nothing') })).trim()}>
      <span class="dpic">${slotPic(it, slot, 36)}</span>
      <span class="dtxt"><small>${SLOT_INFO[slot].name}${up ? '<u class="up">&#9650;</u>' : ''}${sm ? '<u class="sm">&#9679;</u>' : ''}</small><b>${it ? `<span class="rar r${it.r}">${RARITY[it.r]}</span> ${itemName(it)}` : `<span class="dim">${slot === 'weapon' ? $t('main.gearBlock.slotBox.practice_weapon_names', { WEAPON_NAMES: WEAPON_NAMES[g.cls] }) : $t('main.cmpCard.side.nothing')}</span>`}</b><i>${it ? itemGist(it) : sp.length ? $t('main.gearBlock.slotBox.length_on_the_racks', { length: sp.length }) : ''}</i></span></button>`;
  };
  const it = g.gear[open], sp = spareOf(open), sm = smithOf(open);
  const tiles = sp.map(({ x, dl }) => `<button ${tileLook(x, 'sparepiece')} data-act="equip" data-v="${g.id}" data-w="${x.id}" data-cmp="${x.id}:${g.id}">
    ${itemArt(x, 36)}<span><b>${itemName(x)}</b><small class="${dl.d > 0.05 ? 'good' : dl.d < -0.05 ? 'bad' : 'dim'}">${dl.text}</small></span>
    <em>${$t('main.profile.equip')}</em></button>`).join('');
  const pick = `<div class="dpick"><div class="dpickhead"><span class="lbl">${SLOT_INFO[open].name}</span>
        <span class="grow">${it ? `${itemName(it)} <small class="dim">${itemGist(it)}</small>` : `<span class="dim">${open === 'weapon' ? $t('main.cmpCard.side.a_practice_weapon_names', { WEAPON_NAMES: WEAPON_NAMES[g.cls] }) : $t('main.gearBlock.nothing_worn')}</span>`}</span>
        ${sm ? `<small class="gold"${tip($t('main.gearBlock.the_blacksmith_has_something'))}>${$t('main.gearBlock.smith_sm_better', { sm })}</small>` : ''}
        ${it ? `<button class="mini" data-act="unequip" data-v="${g.id}" data-w="${open}"${tip($t('main.gearBlock.take_it_off_him_it_goes_back_to'))}>${$t('main.gearBlock.take_off')}</button>` : ''}</div>
      <div class="dpicktiles">${tiles || `<span class="dim">${$t('main.gearBlock.nothing_on_the_racks_fits_this', { v: open === 'weapon' ? $t('main.gearBlock.only_a_weapon_names_will_do_for', { WEAPON_NAMES: WEAPON_NAMES[g.cls] }) : '' })}</span>`}</div></div>`;
  const gs = gearStats(g), worn = mine.filter(k => g.gear[k]).length;
  return `<div class="kitline"${tip($t('main.gearBlock.pick.click_a_slot_to_change_what_he'))}>
      <span>${$t('main.profile.damage')} <b>+${pc(gs.edge)}</b></span>
      <span>${$t('main.profile.protection')} <b>${pc(Math.min(WARD_MOST, gs.ward))}</b></span>
      <span>${$t('main.profile.dodge')} <b class="${gs.dodge < 0 ? 'bad' : ''}">${+(gs.dodge * 100).toFixed(1)}%</b></span>
      <span>${$t('main.profile.worn')} <b>${worn}/${mine.length}</b></span>
    </div>
    ${gs.full ? `<span class="gold"${tip($t('main.gearBlock.all_five_pieces_of_armour_worn_8'))}>${gs.full === 2 ? $t('main.gearBlock.a_matched_harness_14') : $t('main.gearBlock.a_full_harness_8')}</span>` : ''}
    <div class="dollbox"><div class="doll">
      <div class="dollcol">${['head', 'shoulders', 'chest'].map(s => slotBox(s, 'l')).join('')}</div>
      <canvas class="dollfig" width="192" height="224" data-figure="${g.id}"${tip($t('main.gearBlock.as_he_stands_on_the_sand_in_the'))}></canvas>
      <div class="dollcol">${['weapon', 'arms', 'legs'].map(s => slotBox(s, 'r')).join('')}</div>
    </div></div>
    ${better.length ? `<button class="mini primary wearbest" data-act="wearbest" data-v="${g.id}"${tip($t('main.gearBlock.puts_on_the_best_spare_piece'))}>${$t('main.gearBlock.wear_the_best_from_the_racks', { length: better.length })}</button>` : ''}
    ${pick}`;
}

// A piece in a few words, and what it would change for a man against what he wears now.
const itemGist = it => it.slot === 'weapon' ? $t('main.itemGist.dmg_damage', { dmg: piecePercent(itemStats(it).edge) }) : $t('main.itemGist.tofixed_off_a_blow', { toFixed: piecePercent(itemStats(it).ward) });
function itemDelta(it, g) {
  const cur = g.gear && g.gear[it.slot], a = itemStats(it), b = cur ? itemStats(cur) : null;
  // (in points of a hundred: of the blow he strikes for a weapon, of what is taken off a blow against him for armour)
  const d = 100 * (it.slot === 'weapon' ? a.edge - (b ? b.edge : 0) : a.ward - (b ? b.ward : 0)), unit = it.slot === 'weapon' ? 'damage' : $t('main.itemDelta.unit.off_a_blow');
  const n = +Math.abs(d).toFixed(1);
  return { d, short: Math.abs(d) < 0.05 ? '=' : `${d > 0 ? '+' : '&minus;'}${n}%`, text: Math.abs(d) < 0.05 ? $t('main.itemDelta.text.no_change') : `${d > 0 ? '+' : '&minus;'}${n}% ${unit}` };
}

// The highlighted piece also lights up on the smith's wall.
const smithOffer = it => Math.round(itemPrice(it) / 2);
function smithList(list, stock) {
  const rows = list.map(it => {
    const usable = G.roster.filter(g => fits(it, g)), better = usable.filter(g => itemDelta(it, g).d > 0.05);
    const price = stock ? buyPrice(it) : smithOffer(it);
    const note = better.length ? `<span class="good">${$t('main.smith.gain', { n: better.length })}</span>` : usable.length ? itemGist(it) : $t('main.viewSmith.row.no_one_can_use_it');
    return lrow('isel', it.id, `<span data-cmp="${it.id}" ${stock ? 'class="smithicon"' : tileLook(it, 'smithicon')}>${itemArt(it, 48)}</span>
      <div class="grow"><span class="t">${itemTag(it)}</span><small>${note}${it.pride ? ` · <b class="gold">${$t('main.smith.discount')}</b>` : ''}</small></div>
      <b class="${stock && price > G.denarii ? 'bad' : 'gold'}">${price}</b>`);
  }).join('');
  const label = stock ? $t('main.viewMarket.for_sale') : $t('main.viewSmith.your_armoury');
  return `<section class="smithlist"><h3>${label}<small>${stock ? $t('main.smith.price') : $t('main.smith.offer')}</small></h3>
    <div class="pane" data-pane="smith"><div data-pg="${stock ? 'stock' : 'racks'}" data-pg-name="${label}" data-pg-min="1">${rows}</div></div>
    ${stock ? '' : smithSurplus()}</section>`;
}

// Keep all six slots visible, even when a fighter has nothing in them.
function smithKit() {
  const rows = G.roster.map(g => {
    const gs = gearStats(g);
    const chosen = SLOTS.some(k => g.gear && g.gear[k] && g.gear[k].id === ui.isel);
    return `<div class="smithkit" data-w="${g.id}"${chosen ? ' aria-current="true"' : ''}><div><b>${esc(g.name)}</b>
      <small class="${gs.full ? 'gold' : ''}"${gs.full ? tip(gs.full === 2 ? $t('main.viewSmith.kit.a_full_harness_all_of_one_grade') : $t('main.viewSmith.kit.a_full_harness_8_more_protection')) : ''}>${$t('main.viewSmith.kit.tofixed_dmg_tofixed2_off_v', { toFixed: piecePercent(gs.edge), toFixed2: piecePercent(Math.min(WARD_MOST, gs.ward)), v: gs.full === 2 ? '+' : '' })}</small></div>
      <div class="smithslots">${SLOTS.map(k => {
        const it = g.gear && g.gear[k], name = SLOT_INFO[k].name;
        return it ? `<button class="${ui.isel === it.id ? 'on' : ''}" data-act="rowsel" data-v="isel" data-w="${it.id}" data-cmp="${it.id}" aria-label="${esc(g.name + ' · ' + name + ' · ' + itemName(it))}">${itemArt(it, 36)}</button>`
          : `<span${tip(name)}>${ic('slot-' + k)}<span class="sr">${name} · ${$t('main.gearBlock.slotBox.nothing')}</span></span>`;
      }).join('')}</div></div>`;
  }).join('');
  return `<section class="smithlist"><h3>${$t('main.viewSmith.what_your_men_wear')}</h3>
    <div class="pane" data-pane="smith"><div data-pg="kit" data-pg-name="${$t('main.viewSmith.what_your_men_wear')}" data-pg-min="1">${rows}</div></div></section>`;
}

function smithCurrent(g, slot) {
  return g.gear[slot] ? itemTag(g.gear[slot]) : slot === 'weapon' ? $t('main.gearBlock.slotBox.a_practice_weapon_names', { WEAPON_NAMES: WEAPON_NAMES[g.cls] }) : $t('main.smith.empty');
}

function smithPiece(it, stock, wearer, g) {
  const price = buyPrice(it), short = stock && price > G.denarii;
  const slot = it.slot === 'weapon' ? CLASSES[it.cls].name : SLOT_INFO[it.slot].name;
  const now = g ? `<div class="smithvs">${$t('main.smith.current', { name: esc(g.name), slot: SLOT_INFO[it.slot].name })} <b>${smithCurrent(g, it.slot)}</b></div>` : '';
  const info = [it.pride ? $t('main.viewSmith.row.the_smith_is_proudest_of_this') : '', it.relic ? RELICS[it.relic].note : '',
    it.mw ? $t('main.cmpCard.notes.master_wrought_better_than_its') : '', it.fit ? FITS[it.fit].what : ''].filter(Boolean);
  return `<section class="smithpiece">
    <div class="smithface"${tip(itemEffect(it))}>${itemArt(it, 72)}<div>
      <small>${slot} · ${wearer ? $t('main.smith.wornBy', { name: esc(wearer.name) }) : stock ? $t('main.viewMarket.for_sale') : $t('main.viewSmith.forge.racks')}</small>
      <h4>${itemTag(it)}</h4><b>${itemGist(it)}</b>
    </div></div>
    <div class="smithstats pane" data-pane="piece-${it.id}-${g ? g.id : 0}">
      ${now}${pieceComparison(it, g && g.gear[it.slot], !!g)}
      ${info.length ? `<p>${info.join(' ')}</p>` : ''}
    </div>
    <div class="smithpay">${stock ? `<button data-act="smithbuy" data-v="${it.id}" aria-keyshortcuts="B"${short ? ' disabled' : ''}>${$t('main.viewSmith.buy_for_the_racks_price', { price })} <span class="key">B</span></button>
      <small class="${short ? 'bad' : ''}">${short ? $t('sim.raiseBlock.you_are_v_denarii_short', { v: price - G.denarii }) : $t('main.market.left', { n: G.denarii - price })}</small>`
      : wearer ? `<button data-act="unequip" data-v="${wearer.id}" data-w="${it.slot}">${$t('main.smith.return')}</button>`
      : `<button data-act="smithsell" data-v="${it.id}">${$t('main.viewSmith.sell_back_v', { v: smithOffer(it) })}</button><small>${$t('main.viewSmith.he_buys_back_at_half_the_full')}</small>`}</div>
  </section>`;
}

function smithFighters(it, stock, men, g) {
  if (!g) return `<p class="smithnote">${it.slot === 'weapon' ? $t('main.viewSmith.only_a_name_can_use_it_and_you', { name: CLASSES[it.cls].name }) : $t('main.viewSmith.you_have_no_one_to_wear_it')}</p>`;
  const rows = men.map(m => {
    const dl = itemDelta(it, m);
    return lrow('smithman', m.id, `<canvas width="96" height="112" data-portrait="${m.id}"></canvas>
      <div class="grow"><span class="t">${esc(m.name)} <em>${CLASSES[m.cls].name}</em></span>
        <small>${smithCurrent(m, it.slot)}</small></div>
      <b class="${dl.d > 0.05 ? 'good' : dl.d < -0.05 ? 'bad' : 'dim'}">${dl.short}</b>`);
  }).join('');
  const price = buyPrice(it);
  return `<div class="pane" data-pane="smithmen-${it.id}"><div data-pg="wearers" data-pg-min="1" data-pg-name="${$t('main.smith.compare')}">${rows}</div></div>
    <div class="smithpay">${stock ? `<button class="primary" data-act="smithgive" data-v="${it.id}" data-w="${g.id}"${price > G.denarii ? ' disabled' : ''}>${$t('main.smith.buyFor', { name: esc(g.name), price })}</button>`
      : `<button class="primary" data-act="equip" data-v="${g.id}" data-w="${it.id}">${$t('main.smith.equip', { name: esc(g.name) })}</button>`}
    ${g.gear[it.slot] ? `<small>${$t('main.smith.swap', { piece: itemName(g.gear[it.slot]) })}</small>` : ''}</div>`;
}

// Show the change to this piece, including the weight saved by lightening it.
function smithFit(it, k) {
  const before = itemStats(it), after = itemStats({ ...it, fit: k });
  const diff = key => piecePercent(Math.abs(after[key] - before[key]));
  switch (k) {
    case 'weighted': return $t('main.smith.weighted', { edge: diff('edge'), dodge: diff('dodge') });
    case 'balanced': return $t('main.smith.balanced', { block: diff('block'), dodge: diff('dodge') });
    case 'quick': return $t('main.smith.quick', { speed: diff('speed'), edge: diff('edge') });
    case 'studded': return $t('main.smith.studded', { ward: diff('ward') });
    case 'padded': return $t('main.smith.padded', { stun: diff('stunRes'), crit: diff('critRes') });
    case 'braced': return $t('main.smith.braced', { resist: diff('hamRes') });
    case 'lined': return $t('main.smith.lined', { resist: diff('bleedRes') });
    case 'lightened': return $t('main.smith.lightened', { dodge: diff('dodge'), ward: diff('ward') });
    default: return FITS[k].what;
  }
}

function smithWork(it) {
  const why = reforgeBlock(it), work = Object.keys(FITS).filter(k => FITS[k].weapon === (it.slot === 'weapon'));
  const blocked = it.fit ? stripBlock(it) : fitBlock(it, work[0]);
  const refit = it.fit ? `<button data-act="strip" data-v="${it.id}"${blocked ? ` disabled${tip(blocked)}` : ''}>${$t('main.smith.remove', { name: FITS[it.fit].name, n: stripCost(it) })}</button>`
    : work.map(k => `<button data-act="fit" data-v="${it.id}" data-w="${k}"${blocked ? ' disabled' : ''}${tip(blocked || FITS[k].what)}><b>${FITS[k].name}</b><small>${smithFit(it, k)}</small></button>`).join('');
  const left = $t('main.smith.remaining', { n: reforgeLimit() - reforgesDone() });
  const odds = it.mw ? '' : $t('main.smith.odds', { chance: Math.round(masterChance('reforge') * 100) });
  return `<div class="smithwork pane" data-pane="smithwork-${it.id}">
    <button class="primary" data-act="reforge" data-v="${it.id}"${why ? ` disabled${tip(why)}` : ''}>${it.r < 6 ? $t('main.smith.up', { grade: RARITY[it.r + 1], n: reforgeCost(it) }) : $t('main.smith.reforge')}</button>
    <small class="${why ? 'bad' : ''}">${why || left + ' ' + odds}</small>
    <h4>${it.fit ? $t('main.smith.fitted') : $t('main.smith.chooseFit', { n: fitCost(it) })}</h4>
    ${blocked ? `<small class="bad">${blocked}</small>` : ''}${refit}
  </div>`;
}

function smithSurplus() {
  const spare = outclassed();
  return spare.length ? `<button class="smithclear" data-act="smithclear">${$t('main.smith.surplus', { count: spare.length, n: spare.reduce((sum, it) => sum + smithOffer(it), 0) })}</button>` : '';
}

// Confirm just the pieces shown, at the stated price. A change on the racks invalidates the offer.
function smithSale(id, confirm) {
  const all = id === 'all', list = all ? outclassed() : G.armoury.filter(it => it.id === +id);
  const total = list.reduce((sum, it) => sum + smithOffer(it), 0);
  const head = `<div class="marketdialog" data-sale="${id}-${list.map(it => it.id + '-' + smithOffer(it)).join('-')}">`;
  if (confirm) {
    if (!modalQueue[0] || !modalQueue[0].startsWith(head) || !list.length) return;
    closeModal();
    if (all) {
      const r = sellOutclassed();
      log($t('main.ACTIONS.smithclear.n_spare_piece_v_sold_back_to_the', { n: r.n, v: r.n === 1 ? '' : 's', sum: r.sum }));
    } else if (!sellItem(id)) return;
    SFX.ui('coin'); save(); render();
    return;
  }
  if (!list.length || modalQueue.length) return;
  showModal(`${head}<h2>${$t('main.market.sale_title')}</h2>
    <p>${all ? $t('main.smith.surplusHint') : $t('main.viewSmith.he_buys_back_at_half_the_full')}</p>
    <div class="smithsale">${list.map(it => `<div>${itemArt(it, 36)}<span>${itemTag(it)}</span><b>${smithOffer(it)}</b></div>`).join('')}</div>
    <p>${$t('main.market.after_sale', { n: G.denarii + total })}</p>
    <div class="lotactions"><button data-act="close">${$t('main.saveActions.cancel')} <span class="key">Esc</span></button>
      <button class="primary" data-act="smithconfirm" data-v="${id}">${$t('main.market.sell_now', { n: total })}</button></div></div>`);
  paintPortraits($('#modalBox'));
}

function smithForge() {
  const lv = G.smith.level, order = G.smith.order, top = lv === SMITH_COST.length, cost = SMITH_COST[lv];
  const range = n => {
    const grades = RARITY.filter((_, i) => SMITH_ODDS[n][i] > 0);
    return $t('main.smith.range', { count: 4 + n, low: grades[0], high: grades[grades.length - 1] });
  };
  const choice = (slot, cls) => {
    const price = orderItemCost(slot), why = orderItemBlock(slot);
    return `<button data-act="smithorder" data-v="${slot}"${cls ? ` data-w="${cls}"` : ''}${why ? ` disabled${tip(why)}` : ''}>
      ${ic('slot-' + slot)}<span>${cls ? WEAPON_NAMES[cls] : SLOT_INFO[slot].piece}${cls ? `<small>${CLASSES[cls].name}</small>` : ''}</span><b>${price}</b></button>`;
  };
  const styles = [...new Set(G.roster.map(g => g.cls))];
  return `<div class="schoolgrid smithforge">
    <section data-pane="improve"><h3>${campSign('temple')}${$t('main.viewSmith.the_forge')}</h3>
      <div class="smithlevel"><b>${SMITH_NAMES[lv]}</b><span class="pips">${'●'.repeat(lv)}${'○'.repeat(4 - lv)}</span>
        <p>${range(lv)}</p>
        ${top ? `<p class="gold">${$t('main.viewSmith.forge.there_is_no_finer_forge_in_the')}</p>` : `<div class="marketfit"><b>${SMITH_NAMES[lv + 1]}</b><p>${range(lv + 1)}</p></div>
          <button class="primary" data-act="smithup"${G.denarii < cost ? ' disabled' : ''}>${$t('main.viewSmith.forge.improve_the_forge_up', { up: cost })}</button>
          ${G.denarii < cost ? `<small class="bad">${$t('sim.raiseBlock.you_are_v_denarii_short', { v: cost - G.denarii })}</small>` : ''}`}
        ${smithSurplus()}</div>
    </section>
    <section data-pane="commission"><h3>${campSign('purse')}${$t('main.viewSmith.forge.commission')}</h3>
      ${order ? `<div class="smithorder">${itemArt(order, 72)}<div>${$t('main.viewSmith.forge.rarity_v_ready_on_the_next', { RARITY: RARITY[order.r], v: order.slot === 'weapon' ? WEAPON_NAMES[order.cls] : SLOT_INFO[order.slot].piece })}</div></div>`
        : `<p class="smithnote">${$t('main.smith.order', { grade: RARITY[forgeMax()], chance: Math.round(masterChance('order') * 100) })}</p>
          <div class="smithchoices">${styles.map(k => choice('weapon', k)).join('')}${ARMOR_SLOTS.map(k => choice(k)).join('')}</div>`}
    </section>
    ${schoolPost('faber')}
  </div>`;
}

function viewSmith() {
  noteItems();
  const stock = G.smith.stock, rack = G.armoury.slice().sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || b.r - a.r);
  const worn = G.roster.flatMap(g => SLOTS.map(k => g.gear && g.gear[k]).filter(Boolean));
  const side = ['racks', 'kit', 'forge'].includes(ui.sside) ? ui.sside : 'stock', buying = side === 'stock';
  const tabs = [['stock', $t('main.smith.stock'), stock.length], ['racks', $t('main.viewSmith.forge.racks'), rack.length], ['kit', $t('main.smith.worn'), worn.length], ['forge', $t('main.smith.forge')]];
  const weeks = daysToMarket() || MARKET_EVERY;
  const bar = `<div class="marketbar"><h2>${titleCrest()}${TAB_NAMES.smith}</h2>
    <span${tip('denarii')}>${campSign('purse')}<b>${$t('main.market.denarii', { n: G.denarii })}</b></span>
    <span${tip($t('main.viewSmith.the_smith_lays_out_new_pieces'))}>${weeks === 1 ? $t('main.market.stock_one') : $t('main.market.stock', { n: weeks })}</span>
    <span${tip('rarity')}>${$t('main.viewSmith.grades_join', { join: RARITY.map((r, k) => `<span class="rar r${k}">${r}</span>`).join('') })}</span>
    ${paneTabs('sside', tabs)}</div>`;
  if (side === 'forge') return `<div class="fill one"><div class="trade smithdesk">${bar}${smithForge()}</div></div>`;
  const list = buying ? stock : side === 'racks' ? rack : worn, it = keepSel('isel', list);
  const left = side === 'kit' ? smithKit() : smithList(list, buying);
  let detail;
  if (it) {
    const wearer = side === 'kit' ? findItem(it.id).g : null;
    const men = wearer ? [] : G.roster.filter(g => fits(it, g)).sort((a, b) => itemDelta(it, b).d - itemDelta(it, a).d);
    const g = keepSel('smithman', men);
    const work = !!wearer || (!buying && ui.smithtool === 'work');
    const compare = $t('main.smith.compare'), craft = $t('main.viewSmith.smiths_work');
    const head = buying || wearer ? `<h3>${wearer ? craft : compare}</h3>` : paneTabs('smithtool', [['give', compare], ['work', craft]]);
    detail = `${smithPiece(it, buying, wearer, g)}
      <section class="smithtools">${head}${work ? smithWork(it) : smithFighters(it, buying, men, g)}</section>`;
  } else {
    const empty = buying ? $t('main.viewSmith.stock.he_has_sold_everything_he_had') : side === 'racks' ? $t('main.viewSmith.racks.the_racks_are_empty_a_piece_you') : $t('main.smith.unarmed');
    detail = `<section class="smithempty">${campSign('purse')}<p>${empty}</p></section>`;
  }
  return `<div class="fill one"><div class="trade smithdesk">${bar}<div class="smithfloor">${left}${detail}</div></div></div>`;
}

// ---------- the dynasty ----------

const cap1 = t => t[0].toUpperCase() + t.slice(1);

// What the family holds, for the Chronicle.
function dynastyPanel() {
  const D = G.dynasty;
  const boons = D.boons.map(k => `<div><b>${BOONS[k].name}</b>${BOONS[k].desc}</div>`).join('');
  const tree = Object.entries(LEGACY_TREE).map(([k, item]) => {
    const level = D.tree[k] || 0, cost = legacyCost(k);
    const benefit = level ? item.desc(level) : $t('main.annals.firstLevel', { effect: item.desc(1) });
    return `<div class="legacyrow${level ? ' held' : ''}">
      <div><b>${item.name}</b> <span class="num">${level}/${item.cost.length}</span><div>${benefit}</div></div>
      <span>${cost === null ? $t('main.annals.full') : $t('main.annals.next', { cost })}</span>
    </div>`;
  }).join('');
  const past = D.history.slice().reverse().map(h => `<li>
    <div><b>${$t('main.savesModal.cap1_generation', { cap1: cap1(ordinal(h.gen)) })}</b> · ${esc(h.tier)}
      <div>${campWeeks(h.days)} · ${$t('main.ledger.fame', { n: h.fame })} · ${annalsWins(h.wins)}</div></div>
    <span>${$t('main.annals.earnedLegacy', { n: h.earned })}</span></li>`).join('');
  return `<div class="heirhead">${campSign('oak')}<b>${$t('main.savesModal.cap1_generation', { cap1: cap1(ordinal(D.gen)) })}</b>
      <span>${$t('main.annals.unspent', { n: D.points })}</span></div>
    <h3 class="rollhead">${$t('main.annals.boons')}</h3>
    ${boons ? `<div class="boonlist">${boons}</div>` : `<div class="rollnote">${$t('main.dynastyPanel.boons.no_boons_yet')}</div>`}
    <h3 class="rollhead">${$t('main.dynastyPanel.what_the_house_has_learned')}</h3>
    <div class="rollnote">${$t('main.annals.succession')}</div>${tree}
    ${past ? `<h3 class="rollhead">${$t('main.annals.generations')} <small>${D.history.length}</small></h3><ol class="lineage">${past}</ol>` : ''}`;
}

// Keep the step numbers of a succession saved partway through. A house with no men or no boons left to
// draw goes straight past that choice, in either direction. Only the last page can begin a new house.
function heirSteps() {
  return [0, ...(G.roster.length ? [1] : []), ...(G.ruin.offers.length ? [2] : []), 3, 4];
}

function heirFighter(g, review) {
  return `<canvas width="48" height="56" data-portrait="${g.id}" aria-hidden="true"></canvas>
    <span><strong>${esc(g.name)}</strong>${RANKS[g.rank].name} · ${CLASSES[g.cls].name}
      <span>${review ? $t('main.heir.unarmed') : `${annalsWins(g.wins)} · ${$t('main.booking.might')} ${Math.round(power(g))}`}</span></span>`;
}

function heirLedger() {
  const D = G.dynasty;
  return Object.entries(LEGACY_TREE).map(([k, item]) => {
    const level = D.tree[k] || 0, cost = legacyCost(k);
    const effect = level ? `<div>${item.desc(level)}</div>` : '';
    const next = cost === null ? '' : `<div>${$t('main.heir.next', { effect: item.desc(level + 1) })}</div>`;
    return `<div class="heirentry"><div id="inherit-${k}"><strong>${item.name}</strong> <span class="num">${level}/${item.cost.length}</span>${effect}${next}</div>
      ${cost === null ? `<em>${$t('main.ruinModal.rows.complete')}</em>` : `<button data-act="ruinbuy" data-v="${k}" aria-describedby="inherit-${k}"${D.points < cost ? ' disabled' : ''}>
        ${$t('main.heir.spend', { cost })}</button>`}</div>`;
  }).join('');
}

// Show the family's holdings both before the seal is set and when the new yard opens.
function heirHoldings(boons) {
  const kept = boons.map(b => `<div><strong>${BOONS[b].name}</strong>${BOONS[b].desc}</div>`).join('');
  const tree = Object.entries(LEGACY_TREE).map(([k, item]) => {
    const level = G.dynasty.tree[k];
    return level ? `<div><strong>${item.name}</strong>${item.desc(level)}</div>` : '';
  }).join('');
  return kept || tree ? `<div class="heirkept">${kept}${tree}</div>` : '';
}

function ruinModal() {
  const R = G.ruin, D = G.dynasty, path = heirSteps(), at = path.indexOf(R.step);
  const labels = [$t('main.heir.fall'), $t('main.heir.fighter'), $t('main.heir.boon'), $t('main.menuStats.legacy'), $t('main.heir.confirm')];
  const signs = ['arch', 'swords', 'oak', 'purse', 'book'];
  const steps = path.map((step, i) => `<li${i === at ? ' aria-current="step"' : ''}>${campSign(signs[step])}<span>${labels[step]}</span></li>`).join('');
  const back = at > 0 ? `<button data-act="ruinstep" data-v="${path[at - 1]}">${$t('main.renderTutor.back')}</button>` : '';
  const advance = R.step === 4 ? `<button class="primary" data-act="ruinstart">${$t('main.ruinModal.begin_as_the_heir')}</button>`
    : `<button class="primary" data-act="ruinstep" data-v="${path[at + 1]}"${R.step === 2 && !R.boon ? ' disabled' : ''}>${
      R.step === 0 ? $t('main.ruinModal.send_for_your_heir') : R.step === 3 ? $t('main.heir.review') : $t('main.okBtn.continue')}</button>`;
  const page = (body, note = '') => `<div class="inheritance"><ol class="heirsteps">${steps}</ol>
    <div class="heirbody">${body}</div><div class="heirfoot">${back}<span role="status">${note}</span>${advance}</div></div>`;
  const balance = $t('main.annals.unspent', { n: D.points });
  if (R.step === 0) {
    const h = D.history[D.history.length - 1];
    const [scene, title, fall] = R.why === 'field'
      ? ['cine_road', $t('main.ruinModal.fall.nobody_comes_home'), $t('main.ruinModal.fall.the_last_of_the_men_you_marched')]
      : R.why === 'empty'
      ? ['cine_gate_empty', $t('main.ruinModal.fall.the_gates_are_chained'), $t('main.ruinModal.fall.your_cells_are_empty_and_your')]
      : ['cine_gate_debt', $t('main.ruinModal.fall.the_creditors_come'), $t('main.ruinModal.fall.the_weeks_of_grace_are_spent_and')];
    return page(`${journalView(scene, $t('main.savesModal.cap1_generation', { cap1: cap1(ordinal(h.gen)) }), title)}
      <p>${fall}</p><div class="heirtally"><strong>${esc(h.tier)}</strong><span>${campWeeks(h.days)}</span>
        <span>${$t('main.ledger.fame', { n: h.fame })}</span><span>${annalsWins(h.wins)}</span></div>
      <p>${$t('main.ruinModal.but_a_house_is_more_than_its')}</p>`, $t('main.annals.earnedLegacy', { n: R.earned }) + ' · ' + balance);
  }
  const fighter = R.fighter && byId(R.fighter);
  if (R.step === 1) {
    const men = G.roster.map(g => `<button data-toggle data-act="ruinpick" data-v="${g.id}" aria-pressed="${g === fighter}">${heirFighter(g)}</button>`).join('');
    return page(`<h2>${$t('main.heir.send')}</h2><p>${$t('main.heir.road')}</p>
      <div class="heirmen">${men}<button data-toggle data-act="ruinpick" data-v="0" aria-pressed="${!fighter}">${campSign('route')}
        <strong>${$t('main.ruinModal.send_no_one')}</strong></button></div>`, fighter ? esc(fighter.name) : $t('main.heir.alone'));
  }
  if (R.step === 2) {
    const rarity = ['', $t('main.ruinModal.cards.common'), $t('main.ruinModal.cards.uncommon'), $t('main.ruinModal.cards.rare')];
    const cards = R.offers.map(b => `<button data-toggle data-act="ruinboon" data-v="${b}" aria-pressed="${R.boon === b}">
      <em>${rarity[BOONS[b].tier]}</em><strong>${BOONS[b].name}</strong><span>${BOONS[b].desc}</span>
      <em>${R.boon === b ? $t('main.ruinModal.cards.chosen') : $t('main.ruinModal.cards.keep_this')}</em></button>`).join('');
    return page(`<h2>${$t('main.ruinModal.what_the_family_keeps')}</h2><p>${$t('main.heir.keep')}</p>
      <div class="heirboons">${cards}</div>`, R.boon ? BOONS[R.boon].name : $t('main.heir.choose'));
  }
  if (R.step === 3) {
    return page(`<h2>${$t('main.ruinModal.the_family_ledger')}</h2><p>${$t('main.heir.purchases')}</p>
      <div class="heirgrid">${heirLedger()}</div>`, balance);
  }
  return page(`<h2>${$t('main.heir.seal', { ordinal: ordinal(D.gen + 1) })}</h2>
    <p>${$t('main.heir.final')}</p>
    <div class="heirreview"><div>${fighter ? heirFighter(fighter, true) : campSign('route') + $t('main.heir.alone')}</div>
      <div>${campSign('oak')}<span>${R.boon ? `<strong>${BOONS[R.boon].name}</strong>${BOONS[R.boon].desc}` : $t('main.heir.all')}</span></div></div>
    ${heirHoldings(D.boons)}`, balance);
}
// The journal written again where it stands, with its faces.
function journalPaint() {
  if (!journalUp()) return;
  const list = $('#modalBox .qlist'), top = list ? list.scrollTop : 0;
  modalQueue[0] = journalModal(); paintModal(); journalFit(top);
}
// Paint after layout and keep the selected quest or discovery in view when the list is redrawn.
function journalFit(top = 0) {
  const box = $('#modalBox'); if (!box) return;
  paintPortraits(box);
  const list = box.querySelector('.qlist'), pick = box.querySelector('.qcard[aria-pressed="true"]');
  if (list && pick) {
    list.scrollTop = top;
    if (pick.offsetTop < list.scrollTop) list.scrollTop = pick.offsetTop;
    else if (pick.offsetTop + pick.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = pick.offsetTop + pick.offsetHeight - list.clientHeight;
  }
}
function refreshRuin(turn) {
  const top = turn ? 0 : $('#modalBox .heirbody').scrollTop;
  modalQueue[0] = ruinModal(); paintModal();
  $('#modalBox .heirbody').scrollTop = top;
  if (turn) $('#modalBox').focus({ preventScroll: true });
}

function heirIntro() {
  const D = G.dynasty, man = D.fell && D.fell.man;
  showModal(`<div class="inheritance"><div class="heirbody">
    ${journalView('ludus', $t('main.heir.newYard'), $t('main.heirIntro.the_ordinal_generation', { ordinal: ordinal(D.gen) }))}
    <p>${man ? $t('main.heir.arrived', { name: esc(man) }) : $t('main.heir.welcome')}</p>
    <div class="heirtally"><strong>${$t('main.boutCard.sendTip.size_fighters', { size: G.roster.length })}</strong>
      <span>${$t('main.market.denarii', { n: G.denarii })}</span><span>${$t('main.ledger.fame', { n: G.fame })}</span>
      <span>${$t('main.annals.unspent', { n: D.points })}</span></div>
    ${heirHoldings(D.boons)}</div><div class="heirfoot">${okBtn($t('main.heirIntro.open_the_gates'))}</div></div>`);
}

function provincePanel() {
  const M = wildMap(), relics = M.relics.map(k => RELICS[k].name).join(', '), lead = eagleLead();
  if (!M.cleared && !M.story && wildExplored() < 0.005) return '';
  return `<section class="recordnote">
    <h3>${campSign('route')}${$t('main.ledger.province')}</h3>
    <div>${$t('main.ledger.travel', { percent: Math.round(wildExplored() * 100), n: M.cleared })}</div>
    ${relics ? `<div>${$t('main.ledger.found', { relics })}</div>` : ''}
    ${lead ? `<div>${$t('main.provincePanel.the_eagle_of_the_seventeenth', { lead })}</div>` : ''}
  </section>`;
}

// The main story as the house has written it down: a line for each chapter told, the uncle's note, and what is waited for.
function sagaPanel() {
  const J = typeof sagaJournal === 'function' && sagaJournal();
  if (!J) return '';
  const owed = J.note.state === 'owed';
  const note = owed ? $t('main.ledger.owed', { sum: J.note.sum.toLocaleString('en') }) : J.note.state === 'paid' ? $t('main.sagaPanel.the_note_is_paid') : $t('main.sagaPanel.the_note_is_void');
  return `<section class="recordnote">
    <h3>${campSign('purse')}${$t('main.ledger.note')}<button data-act="journal" data-v="story"${tip($t('main.sagaPanel.the_whole_story_so_far_act_by'))}>${$t('main.sagaPanel.journal')}</button></h3>
    <div class="${owed ? 'gold' : 'good'}">${note}</div>
    ${J.lines.map(x => `<div><b>${$t('main.assignment.week', { n: x.d })}</b> · ${x.t}</div>`).join('')}
    <div>${J.next}</div>
  </section>`;
}

// ---------- the journal: the quests, the main story and what has been learned, in one window ----------
// Three pages, each a tab: what the school has been asked to do and what it has finished with (questsPage,
// province.js), the story of what the uncle owed act by act with those it has brought to the door, and the lore the
// house has gathered out in the province. Q opens it at its quests, J where it was left; either shuts it.
const JOURNAL_TABS = ['quests', 'story', 'lore'];
const journalUp = () => modalQueue.length > 0 && modalQueue[0].startsWith('<div class="quests">');
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
function journalModal() {
  const at = JOURNAL_TABS.includes(ui.jtab) ? ui.jtab : 'quests', F = G.field;
  const J = typeof sagaJournal === 'function' && sagaJournal(), lore = journalLore(at === 'lore');
  const n = { quests: at !== 'quests' && typeof questsInHand === 'function' ? questsInHand() : 0, story: J ? J.lines.length : 0, lore: lore.n };
  const names = { quests: $t('main.journalModal.names.quests'), story: $t('main.journalModal.names.the_story'), lore: $t('main.journalModal.names.lore') };
  const tabs = JOURNAL_TABS.map(k => `<button class="${k === at ? 'on' : ''}" data-act="jtab" data-v="${k}" role="tab" aria-selected="${k === at}">${names[k]}${n[k] ? ` <span class="num">${n[k]}</span>` : ''}</button>`).join('');
  const where = at === 'quests' ? `<small>${F ? $t('main.journalModal.where.from_where_the_column_stands') : $t('main.journalModal.where.from_the_town_gate')}</small>` : at === 'story' ? `<small>${$t('main.journalModal.where.what_my_uncle_owed')}</small>` : `<small>${$t('main.journalModal.where.what_the_house_has_learned_of')}</small>`;
  const page = at === 'quests' ? (typeof questsPage === 'function' ? questsPage() : '') : at === 'story' ? journalStory(J) : lore.html;
  const close = `<button class="primary" data-act="close">${$t('main.journalModal.close_j')}</button>`;
  return `<div class="quests"><div class="jhead">${titleCrest()}<h2>${$t('main.journalModal.journal_where', { where })}</h2><div class="jtabs" role="tablist">${tabs}</div>${close}</div>
    <div class="jpage ${at === 'story' ? 'jpstory' : at === 'lore' ? 'jplore' : 'jpquests'}">${page}</div></div>`;
}
// The same illustration frame for a chapter and a discovery. Only the open entry asks for a picture.
function journalView(scene, heading, title, relic) {
  return `<div class="qview"><canvas aria-hidden="true" data-evart="${scene}" width="590" height="190"></canvas>
    <div class="qcaption"><div>${heading}</div><h3>${title}</h3></div>
    ${relic ? `<div class="jrelic">${itemArt({ ...RELICS[relic], relic }, 112)}</div>` : ''}</div>`;
}
function journalEmpty(scene, title, hint) {
  return `<div class="qempty qdetail jempty">${journalView(scene, '', title)}<p>${hint}</p></div>`;
}
// Each act opens on its own timeline. The arena is known from the start, the name of the act only when it begins.
function journalStory(J) {
  if (!J) {
    const hint = G.tally.wins + G.tally.losses > 0 ? $t('main.journalStory.hint.word_of_our_first_bout_is') : $t('main.journalStory.nothing_of_my_uncles_affairs_has');
    return journalEmpty('ludus', $t('main.journalModal.names.the_story'), hint);
  }
  const at = J.lines.some(x => x.act === ui.jact) ? ui.jact : J.act;
  const acts = SAGA_ACTS.map((A, i) => {
    const arena = TIERS[A.tier].name, shut = i !== J.act && !J.lines.some(x => x.act === i);
    const wait = shut ? (tier() < A.tier ? $t('main.journalStory.acts.it_waits_until_the_school_is', { arena: arena.replace(/^The /, '') }) : $t('main.journalStory.acts.its_time_has_not_yet_come')) : '';
    return `<button class="jact${shut ? ' shut' : i === J.act && !J.done ? ' now' : ''}${i === at ? ' on' : ''}" data-act="jact" data-v="${i}" aria-pressed="${i === at}"${shut ? ' disabled' + tip(wait) : ''}>
      ${$t('main.journalStory.acts.act_roman_arena', { ROMAN: ROMAN[i], arena })}</button>`;
  }).join('');
  const lines = J.lines.filter(x => x.act === at);
  const chapters = lines.map(x => `<li><div class="jchh">${$t('main.journalStory.acts.v_week_d', { v: x.title || $t('main.journalStory.acts.chapter_ch', { ch: x.ch }), d: x.d })}</div><p>${x.t}</p></li>`).join('');
  // Use the setting of the last chapter actually told, including the chapters played out at landmarks.
  const last = sagaOf().told.filter(x => sagaAct(x.ch) === at).pop(), id = last && last.id;
  const mark = id === 'sagaTemple' ? TALES.brennus.steps[0].mark : id === 'sagaCauseway' ? TALES.glycon.steps[0].mark : id === 'sagaVault' ? SAGA_VAULT : '';
  const place = mark && LAND_SCENES[mark], scene = place ? place.key : (EVENTS[id] && eventScene(id)) || 'chronicle';
  const N = J.note, note = N.state === 'owed' ? $t('main.journalStory.note.tolocalestring_denarii_owed_to', { toLocaleString: N.sum.toLocaleString('en') }) : N.state === 'paid' ? `<b class="good">${$t('main.journalStory.note.the_note_is_paid')}</b>` : N.state === 'void' ? `<b class="good">${$t('main.journalStory.note.the_note_is_void')}</b>` : `<b class="bad">${$t('main.journalStory.note.the_note_was_called_in')}</b>`;
  const cast = sagaCast().map(c => `<div class="jwho"><canvas class="portrait" width="96" height="112" data-folk="${c.folk}" aria-hidden="true"></canvas><div><b>${c.name()}</b><small>${c.note()}</small></div></div>`).join('');
  const lead = at === J.act ? `<div class="jnext${J.done ? ' end' : ''}"><b>${J.done ? $t('main.journalStory.outcome') : $t('main.journalStory.next')}</b> ${J.next}</div>` : '';
  return `<div class="qtabs jacts">${acts}</div>
    <div class="jbook">
      <section class="qdetail">${journalView(scene, $t('main.journalStory.act', { n: ROMAN[at] }), SAGA_ACTS[at].name)}
        ${lead}<ol class="jtimeline" tabindex="0">${chapters}</ol></section>
      <aside class="jside"><div class="jnote">${campSign('purse')}<div><b>${$t('main.journalStory.the_note')}</b>${note}</div></div>
        <h3>${$t('main.journalStory.those_it_has_brought_to_my_door')}</h3>
        <div class="jcast" tabindex="0">${cast}</div></aside>
    </div>`;
}

// Build the index only from the school's discoveries. A story supplies its actual ending, and a place
// whose story has ended speaks of what changed there. Nothing here adds to the map or the campaign.
function journalLore(open = true) {
  if (typeof wildMap !== 'function' || !G.dynasty) return { html: '', n: 0 };
  const M = wildMap(), B = M.tales || {}, entries = [];
  const told = Object.keys(TALES).filter(id => B[id] && typeof B[id].done === 'number').sort((a, b) => B[a].done - B[b].done);
  for (const id of told) {
    const T = TALES[id], L = (T.lore && T.lore[B[id].end]) || {}, first = T.steps[0];
    const text = Object.keys(L).map(k => `<i>${k}.</i> ${L[k]}`).join(' ') || $t('main.journalLore.it_began_at_lower_with_lower2', { lower: lower(first.mark), lower2: lower(first.who) });
    entries.push({ key: 't_' + id, group: 'tales', title: T.name, sub: $t('main.journalLore.ended_week_done', { done: B[id].done }), text, icon: 'book', mark: first.mark });
  }
  if (M.story) entries.push({ key: 'eagle', group: 'eagle', title: $t('main.journalLore.the_eagle_of_the_seventeenth'), icon: 'temple',
    sub: M.story < 6 ? $t('main.journalLore.step_min_of_5', { min: Math.min(5, M.story) }) : $t('main.journalLore.the_hunt_is_over'), text: eagleLead() });
  for (const k of M.relics) {
    const R = RELICS[k];
    if (R) entries.push({ key: 'r_' + k, group: 'relics', title: R.name, text: R.note, relic: k });
  }
  LANDMARKS.forEach((mark, i) => {
    const p = landmarkAt(mark);
    if (!p || !wildSeen(p.x, p.y)) return;
    const changed = taleLore(mark), text = changed || LORE[mark];
    if (text) entries.push({ key: 'm' + i, group: 'places', title: mark, mark, icon: changed ? 'oak' : 'pin', text,
      sub: changed ? $t('main.journalLore.since_the_story_ended_there') : wildRegion(p.x, p.y) });
  });
  const n = entries.length;
  if (!open) return { n };
  if (!n) return { n, html: journalEmpty('chronicle', $t('main.journalModal.names.lore'), $t('main.journalLore.html.nothing_has_been_learned_of_the')) };

  const tabs = { all: $t('province.questsPage.all'), tales: $t('province.questsPage.tales'), eagle: $t('main.journalLore.the_lost_eagle'),
    relics: $t('main.journalLore.relics'), places: $t('main.journalLore.landmarks') };
  const at = entries.some(r => r.group === ui.loretab) ? ui.loretab : 'all';
  const rows = at === 'all' ? entries : entries.filter(r => r.group === at);
  const pos = Math.max(0, rows.findIndex(r => r.key === ui.lorepick)), pick = rows[pos];
  const counts = { all: n, tales: 0, eagle: 0, relics: 0, places: 0 };
  for (const r of entries) counts[r.group]++;
  const filters = Object.keys(tabs).map(k => {
    const count = counts[k];
    return `<button class="${k === at ? 'on' : ''}" data-act="loretab" data-v="${k}" aria-pressed="${k === at}"${count ? '' : ' disabled'}>${tabs[k]}${k === 'eagle' ? '' : ` <span class="num">${count}</span>`}</button>`;
  }).join('');
  const list = rows.map(r => `<button class="qcard${r === pick ? ' on' : ''}" data-act="lorepick" data-v="${r.key}" aria-pressed="${r === pick}">
    ${r.relic ? itemArt({ ...RELICS[r.relic], relic: r.relic }, 38) : `<span class="qseal">${campSign(r.icon)}</span>`}
    <span class="jbrief"><b>${r.title}</b><small>${r.text}</small></span></button>`).join('');
  const heading = pick.group === 'tales' ? $t('main.journalLore.stories_of_the_province_length', { length: counts.tales, length2: Object.keys(TALES).length })
    : pick.group === 'relics' ? $t('main.journalLore.relics_length_of_length2_found', { length: counts.relics, length2: Object.keys(RELICS).length })
    : pick.group === 'places' ? $t('main.journalLore.landmarks_length_of_length2_seen', { length: counts.places, length2: LANDMARKS.length }) : tabs.eagle;
  const turn = (row, label) => `<button data-act="lorepick"${row ? ` data-v="${row.key}"` : ' disabled'}>${label}</button>`;
  const pages = rows.length > 1 ? `<div class="jturn">${turn(rows[pos - 1], $t('main.journalLore.previous'))}
    <small>${$t('main.journalLore.position', { index: pos + 1, total: rows.length })}</small>${turn(rows[pos + 1], $t('main.journalLore.next'))}</div>` : '';
  const place = pick.mark && LAND_SCENES[pick.mark];
  return { n, html: `<div class="qtabs jfilters">${filters}</div>
    <div class="qboard"><div class="qlist">${list}</div>
      <article class="qdetail" aria-live="polite">${journalView(place ? place.key : 'chronicle', heading, pick.title, pick.relic)}
        ${pick.sub ? `<div class="qsub">${pick.sub}</div>` : ''}<div class="qbody">${pick.text}</div>${pages}
      </article></div>` };
}

const LOG_FILTERS = [['all', $t('main.LOG_FILTERS.everything')], ['gold', $t('main.LOG_FILTERS.great_weeks')], ['good', $t('main.LOG_FILTERS.good_news')], ['bad', $t('main.LOG_FILTERS.bad_news')]];
const LOG_ABOUT = [['all', $t('main.LOG_ABOUT.any_matter')], ['sand', $t('main.HELP_TABS.the_sand')], ['road', $t('main.LOG_ABOUT.the_road')], ['house', $t('main.viewFacilities.the_house')], ['men', $t('main.viewLudus.flip.the_men')]];
// Each row of filters counts only entries that match the other row.
function chronicleSelection() {
  const f = LOG_FILTERS.some(x => x[0] === ui.lfilter) ? ui.lfilter : 'all';
  const topic = LOG_ABOUT.some(x => x[0] === ui.ltopic) ? ui.ltopic : 'all';
  const news = G.log.filter(e => f === 'all' || e.k === f);
  const subject = G.log.filter(e => logTopic(e, topic));
  const shown = news.filter(e => logTopic(e, topic));
  return { f, topic, shown, news, subject };
}

// Keep page boundaries steady when the window changes size or a long entry wraps.
const LOG_PAGE = 10;
function chronicleWeek(day) {
  const ago = G.day - day, P = G.dayPurse || {};
  const net = P[day] !== undefined && P[day - 1] !== undefined ? P[day] - P[day - 1] : null;
  const age = !ago ? $t('main.calendar.this_week') : ago === 1 ? $t('main.viewChronicle.last_week') : $t('main.viewChronicle.ago_weeks_ago', { ago });
  const games = gamesOn(day) ? $t('main.viewChronicle.a_games_week') : '';
  const market = day > 0 && day % MARKET_EVERY === 0 ? $t('main.viewChronicle.market_week') : '';
  const purse = net === null ? '' : `<span class="weekpurse ${net < 0 ? 'bad' : net > 0 ? 'good' : ''}"${tip($t('main.viewChronicle.what_the_purse_gained_or_lost'))}>${campSign('purse')}${$t('main.market.denarii', { n: net > 0 ? '+' + net : net })}</span>`;
  return `<div class="dayhead"><b>${$t('main.assignment.week', { n: day })}</b><span>${age}${games}${market}</span>${purse}</div>`;
}

function chroniclePages() {
  const { f, topic, shown, news, subject } = chronicleSelection();
  const pages = Math.max(1, Math.ceil(shown.length / LOG_PAGE));
  const pg = ui.lpage = clamp(ui.lpage || 0, 0, pages - 1);
  const end = shown.length - pg * LOG_PAGE;
  let rows = '', day = null;
  const marks = { gold: '★', good: '+', bad: '−' };
  for (const e of shown.slice(Math.max(0, end - LOG_PAGE), end).reverse()) {
    if (day !== e.d) { day = e.d; rows += chronicleWeek(day); }
    rows += `<div class="entry ${e.k}"><span aria-hidden="true">${marks[e.k] || '·'}</span><div>${e.t}</div></div>`;
  }
  const filters = LOG_FILTERS.map(([k, n]) => {
    const total = k === 'all' ? subject.length : subject.filter(e => e.k === k).length;
    return `<button class="${f === k ? 'on' : ''}" data-act="lfilter" data-v="${k}" aria-pressed="${f === k}">${n} <span>${total}</span></button>`;
  }).join('');
  const abouts = LOG_ABOUT.map(([k, n]) => {
    const total = k === 'all' ? news.length : news.filter(e => logTopic(e, k)).length;
    const hint = k === 'all' ? '' : tip($t('main.viewChronicle.abouts.only_what_concerns_n_picked_out', { n: n.toLowerCase() }));
    return `<button class="${topic === k ? 'on' : ''}" data-act="ltopic" data-v="${k}" aria-pressed="${topic === k}"${hint}>${n} <span>${total}</span></button>`;
  }).join('');
  const pager = pages > 1 ? `<div class="pager">
    <button data-act="lpage" data-v="first"${pg ? '' : ' disabled'} aria-label="${$t('main.ledger.newest')}">&laquo;</button>
    <button data-act="lpage" data-v="-1"${pg ? '' : ' disabled'}>${$t('main.viewChronicle.pager.newer')}</button>
    <span role="status">${$t('main.ledger.page', { n: pg + 1, pages })}</span>
    <button data-act="lpage" data-v="1"${pg < pages - 1 ? '' : ' disabled'}>${$t('main.viewChronicle.pager.older')}</button>
    <button data-act="lpage" data-v="last"${pg < pages - 1 ? '' : ' disabled'} aria-label="${$t('main.ledger.oldest')}">&raquo;</button>
  </div>` : '';
  const empty = `<div class="logempty">${$t('main.viewChronicle.nothing_of_that_kind_has')}
    ${f !== 'all' || topic !== 'all' ? `<button data-act="lclear">${$t('main.ledger.clear')}</button>` : ''}</div>`;
  return `<section class="recordleaf newsleaf">
    <div class="recordhead"><h2>${campSign('book')}${TAB_NAMES.chronicle}</h2>
      <span role="status">${$t('main.ledger.entries', { n: shown.length, total: G.log.length })}</span>
      <button data-act="lcopy" aria-live="polite"${shown.length ? '' : ' disabled'}${tip($t('main.viewChronicle.copies_what_is_listed_here_every'))}>${$t('main.viewChronicle.copy')}</button>
    </div>
    <div class="recordtabs" role="group" aria-label="${$t('main.ledger.news')}">${filters}</div>
    <div class="recordtabs topics" role="group" aria-label="${$t('main.ledger.subject')}">${abouts}</div>
    <div class="pane log" data-pane="log-${f}-${topic}-${pg}" aria-label="${TAB_NAMES.chronicle}">${rows || empty}</div>
    ${pager}
  </section>`;
}

// All saved market weeks can be read, including the ones before the most recent run of bars.
function annalsYears() {
  const A = G.annals || [];
  if (!A.length) return `<div class="firstmarket">${$t('main.ledger.firstMarket', { n: G.day + MARKET_EVERY - G.day % MARKET_EVERY })}</div>`;
  const picked = A.find(x => x.d === ui.recordWeek) || A[A.length - 1];
  const size = 10, end = A.length - size * Math.floor((A.length - 1 - A.indexOf(picked)) / size);
  const start = Math.max(0, end - size), weeks = A.slice(start, end);
  const top = Math.max(1, ...A.map(x => x.f));
  const label = x => $t('main.viewChronicle.years.week_d_f_fame_w_won_and_l_lost_c', { d: x.d, f: x.f, w: x.w, l: x.l, c: x.c });
  const turn = (week, title, arrow) => `<button data-act="recordweek" data-v="${week ? week.d : ''}" aria-label="${title}"${week ? '' : ' disabled'}>${arrow}</button>`;
  const bars = weeks.map(x => `<button class="${picked === x ? 'on' : ''}" data-act="recordweek" data-v="${x.d}" aria-label="${label(x)}" aria-pressed="${picked === x}"${tip(label(x))}>
    <i style="height:${Math.max(4, Math.round(x.f / top * 100))}%"></i><span>${x.d}</span></button>`).join('');
  const lines = TIERS.filter(x => x.fame > 0 && x.fame < top).map(x => `<u style="bottom:${Math.round(x.fame / top * 100)}%"></u>`).join('');
  return `<section class="yearsbox">
    <div class="yearshead"><h3>${$t('main.ledger.years')}</h3><span${tip($t('main.ledger.marks'))}>${$t('main.ledger.marketFame')}</span>
      ${A.length > size ? turn(A[start - 1], $t('main.ledger.earlier'), '&lsaquo;') + turn(A[end], $t('main.ledger.later'), '&rsaquo;') : ''}
    </div>
    <div class="yearplot" role="group" aria-label="${$t('main.ledger.marketFame')}">${bars}${lines}</div>
    <div class="yearread" role="status">${label(picked)}</div>
  </section>`;
}

function houseAnnals() {
  const t = tier(), nextFame = t < TIERS.length - 1 ? TIERS[t + 1].fame : FINAL_FAME, base = TIERS[t].fame;
  const T = G.tally, fought = T.wins + T.losses, place = G.houses.filter(H => H.prestige > G.fame).length + 1;
  const next = G.won ? $t('main.viewChronicle.standing.the_great_arena_is_won') : t < TIERS.length - 1 ? $t('main.viewChronicle.standing.v_more_fame_opens_the_name', { v: nextFame - G.fame, name: TIERS[t + 1].name }) : $t('main.viewChronicle.standing.max_more_fame_brings_the_final', { max: Math.max(0, nextFame - G.fame) });
  return `<div class="housestand">
      <div>${$t('main.viewChronicle.standing.week_day_v', { day: G.day, v: G.dynasty.gen > 1 ? $t('main.renderTop.ordinal_generation', { ordinal: ordinal(G.dynasty.gen) }) : $t('main.viewChronicle.standing.of_this_ludus') })}</div>
      <div>${$t('main.viewChronicle.standing.bouts_wins_losses_v', { wins: T.wins, losses: T.losses, v: fought ? $t('main.viewChronicle.standing.v_won', { v: Math.round(T.wins / fought * 100) }) : $t('main.viewChronicle.standing.none_fought_yet') })}</div>
      <div>${$t('main.viewChronicle.standing.standing_cap1_of_v_schools', { cap1: cap1(ordinal(place)), v: G.houses.length + 1 })}</div>
      <div><span>${$t('main.savesModal.state.fallen')}</span><b class="num ${G.fallen.length ? 'bad' : ''}">${G.fallen.length}</b><small>${$t('main.viewChronicle.standing.length_in_the_cells_now', { length: G.roster.length })}</small></div>
    </div>
    <div class="housefame"${tip('fame')}>
      <div class="famerow"><b>${TIERS[t].name}</b>${bar('prog', G.fame - base, nextFame - base)}<b>${$t('main.ledger.fame', { n: G.fame })}</b></div>
      <div>${next}</div>
    </div>
    ${annalsYears()}${sagaPanel()}${provincePanel()}
    <div class="annacts"><button data-act="tutstart"${canBeginTutorial() ? '' : ' disabled'}${tip('steward')}>${$t('main.helpModal.restart_the_tutorial')}</button>
      <button data-act="askreset">${$t('main.viewChronicle.abandon_this_ludus_and_start')}</button></div>`;
}

function rollFilters(label, action, selected, choices) {
  const buttons = choices.map(([k, name, n]) => `<button class="${selected === k ? 'on' : ''}" data-act="${action}" data-v="${k}" aria-pressed="${selected === k}">${name} <span>${n}</span></button>`).join('');
  return `<div class="recordtabs topics" role="group" aria-label="${label}">${buttons}</div>`;
}

function deedRoll() {
  const deeds = G.deeds || {}, earned = DEEDS.filter(d => deeds[d.id]).length;
  const filter = ui.deedFilter || 'all';
  const controls = rollFilters($t('main.viewChronicle.deeds'), 'deedfilter', filter, [
    ['all', $t('main.annals.all'), DEEDS.length], ['open', $t('main.annals.open'), DEEDS.length - earned], ['earned', $t('main.annals.earned'), earned]
  ]);
  const rows = DEEDS.map(d => {
    const day = deeds[d.id];
    if ((filter === 'open' && day) || (filter === 'earned' && !day)) return '';
    const at = !day && d.at && d.at();
    const status = day ? $t('main.annals.earnedWeek', { n: day }) : at ? `${clamp(at[0], 0, at[1])}/${at[1]}` : $t('main.annals.pending');
    return `<li class="deed${day ? ' done' : ''}">
      <div><b>${d.name}</b><div>${d.what}</div></div>
      <span>${status}${at ? bar('prog', at[0], at[1]) : ''}</span></li>`;
  }).join('');
  const empty = filter === 'earned' ? $t('main.annals.noDeeds') : $t('main.annals.allDeeds');
  return { filter, controls, content: `<div class="rollnote">${$t('main.viewChronicle.each_deed_can_be_earned_once_if')}</div>
    ${rows ? `<ul class="deeds">${rows}</ul>` : `<div class="logempty">${empty}</div>`}` };
}

function recordRoll() {
  const R = G.records || {};
  const rec = (label, k, fmt) => {
    const x = R[k];
    const detail = x ? $t('main.viewChronicle.rec.who_against_v_on_week_day', { who: esc(x.who), v: x.vs ? esc(x.vs) : $t('main.viewChronicle.rec.the_field'), day: x.day })
      : k === 'wager' ? $t('main.viewChronicle.no_wager_won_yet') : k === 'quick' ? $t('main.annals.noFinish') : $t('main.viewChronicle.no_bout_won_yet');
    return `<div><dt>${label}</dt><dd>${x ? `<b class="num">${fmt(x.v)}</b>` : ''}<div>${detail}</div></dd></div>`;
  };
  const count = (label, v, sub) => `<div><dt>${label}</dt><dd><b class="num">${v || 0}</b> ${sub}</dd></div>`;
  const title = G.title && G.title.house === null ? G.title : null;
  const coin = n => $t('main.market.denarii', { n }), time = n => $t('main.annals.seconds', { n });
  return `<h3 class="rollhead">${$t('main.viewChronicle.the_best_of_the_house_in_a')}</h3>
    <dl class="boutbests">
      ${rec($t('main.viewChronicle.richest_purse'), 'purse', coin)}
      ${rec($t('main.viewChronicle.most_fame'), 'fame', v => '+' + v)}
      ${rec($t('main.viewChronicle.biggest_wager_won'), 'wager', coin)}
      ${rec($t('main.viewChronicle.quickest_win'), 'quick', time)}
      ${rec($t('main.viewChronicle.longest_fight_won'), 'long', time)}
      ${rec($t('main.viewChronicle.loudest_crowd'), 'crowd', v => v + '%')}
    </dl>
    <h3 class="rollhead">${$t('main.viewChronicle.the_tally')}</h3>
    <dl class="housetally">
      ${count($t('main.viewChronicle.longest_run'), G.bestStreak, $t('main.viewChronicle.victories_in_a_row'))}
      ${count($t('main.viewChronicle.clean_sweeps'), G.sweeps, $t('main.viewChronicle.whole_cards_won'))}
      ${count($t('main.viewChronicle.festival_crowns'), trophies(), $t('main.viewChronicle.held_by_the_house'))}
      ${count($t('main.viewChronicle.laurels'), (G.laurels || []).filter(x => !x.hid).length, $t('main.viewChronicle.tournaments_won'))}
      ${count($t('main.viewChronicle.title_defences'), title && title.defences, title ? $t('main.viewChronicle.name_holds_it', { name: esc(title.name) }) : $t('main.viewChronicle.the_title_is_not_yours'))}
      ${count($t('main.viewChronicle.bounties'), wildMap().bounties, $t('main.viewChronicle.taken_in_the_province'))}
      ${count($t('main.viewChronicle.places_dealt_with'), wildMap().cleared, $t('main.viewChronicle.out_in_the_country'))}
      ${count($t('main.viewChronicle.regions_safe'), safeRegions().length, $t('main.viewChronicle.of_length', { length: Object.keys(regionTally()).length }))}
      ${count($t('main.viewChronicle.deeds'), deedCount(), $t('main.viewChronicle.of_length', { length: DEEDS.length }))}
    </dl>`;
}

const annalsWins = n => n === 1 ? $t('main.annals.win') : $t('main.annals.wins', { n });
const annalsKills = n => n === 1 ? $t('main.annals.kill') : $t('main.annals.kills', { n });

function menRoll() {
  // Everyone sharing a lead is named. Only men still at the school have a page to open.
  const honour = (label, key, fmt) => {
    const best = Math.max(0, ...G.roster.map(g => g[key] || 0));
    if (!best) return '';
    const men = G.roster.filter(g => g[key] === best).map(g => `<button data-act="manopen" data-v="${g.id}">${contractPortrait(g)}${esc(g.name)}</button>`).join('');
    return `<div class="honour"><div>${label}<b>${fmt(best)}</b></div><div>${men}</div></div>`;
  };
  const honours = honour($t('main.viewChronicle.honours.most_victories'), 'wins', annalsWins)
    + honour($t('main.viewChronicle.honours.most_kills'), 'kills', annalsKills)
    + honour($t('main.viewChronicle.honours.most_famous'), 'fame', n => $t('main.ledger.fame', { n }));
  const fallen = G.fallen, gone = G.alumni || [], filter = ui.menFilter || 'all';
  const controls = rollFilters($t('main.annals.roll'), 'menfilter', filter, [
    ['all', $t('main.annals.all'), fallen.length + gone.length], ['fallen', $t('main.annals.fallen'), fallen.length], ['left', $t('main.annals.left'), gone.length]
  ]);
  const why = { freed: $t('main.viewChronicle.gone.given_his_freedom'), sold: $t('main.viewChronicle.gone.sold'), deserted: $t('main.assignment.deserted') };
  const men = filter === 'fallen' ? fallen.slice() : filter === 'left' ? gone.slice() : fallen.concat(gone);
  const rows = men.reverse().sort((a, b) => b.day - a.day).map(x => {
    const end = x.why ? why[x.why] : x.by ? $t('main.annals.killed', { by: esc(x.by) }) : $t('main.annals.died');
    const kind = CLASSES[x.cls];
    return `<li><div><b>${esc(x.name)}</b>${kind ? ` · ${kind.name}` : ''}
      <div>${annalsWins(x.wins)}${x.kills == null ? '' : ` · ${annalsKills(x.kills)}`}</div></div>
      <div><b class="${x.why === 'freed' ? 'good' : x.why ? '' : 'bad'}">${end}</b><div>${$t('main.assignment.week', { n: x.day })}</div></div></li>`;
  }).join('');
  const empty = filter === 'left' ? $t('main.viewChronicle.nobody_has_been_sold_freed_or') : filter === 'fallen' ? $t('main.viewChronicle.no_fighter_of_this_house_has') : $t('main.annals.noMen');
  return { filter, controls, content: `<h3 class="rollhead">${$t('main.viewChronicle.honours_of_the_men_you_have_now')}</h3>
    ${honours || `<div class="rollnote">${$t('main.annals.noHonours')}</div>`}
    <h3 class="rollhead">${$t('main.annals.roll')} <small>${men.length}</small></h3>
    ${rows ? `<ul class="menroll">${rows}</ul>` : `<div class="rollnote">${empty}</div>`}` };
}

function viewChronicle() {
  const dyn = G.dynasty.gen > 1 || G.dynasty.history.length;
  const tabs = [['house', $t('main.viewFacilities.the_house')], ['deeds', `${$t('main.viewChronicle.deeds')} <span class="num">${deedCount()}/${DEEDS.length}</span>`], ['records', $t('main.viewChronicle.tabs.records')], ['men', `${$t('main.viewChronicle.tabs.the_men_v', { v: G.fallen.length + (G.alumni || []).length })}`]].concat(dyn ? [['dynasty', $t('main.viewChronicle.tabs.dynasty')]] : []);
  const ct = tabs.some(x => x[0] === ui.ctab) ? ui.ctab : 'house';
  const roll = ct === 'deeds' ? deedRoll() : ct === 'men' ? menRoll() : null;
  const right = roll ? roll.content : ct === 'records' ? recordRoll() : ct === 'dynasty' ? dynastyPanel() : houseAnnals();

  const nav = tabs.map(([k, n]) => `<button class="${ct === k ? 'on' : ''}" data-act="ctab" data-v="${k}" aria-pressed="${ct === k}"${k === 'deeds' ? tip($t('main.viewChronicle.achievements_of_the_house_each')) : ''}>${n}</button>`).join('');
  return `<div class="fill one"><div class="archive">
    <div class="recordleaves">
      ${chroniclePages()}
      <section class="recordleaf houseleaf">
        <div class="recordhead"><h2>${titleCrest()}${$t('main.viewChronicle.annals')}</h2><span>${esc(houseName())}</span></div>
        <div class="recordtabs" role="group" aria-label="${$t('main.viewChronicle.annals')}">${nav}</div>
        ${roll ? roll.controls : ''}
        <div class="pane" data-pane="annals-${ct}${roll ? '-' + roll.filter : ''}" aria-label="${$t('main.viewChronicle.annals')}">${right}</div>
      </section>
    </div>
  </div></div>`;
}

// The whole man on his plinth, in his own kit and the colours of his school. The encyclopedia gives
// a beast a wider niche. The smaller window in the mod maker still has room for the whole crest.
function paintFigure(cv, g, house) {
  if (!cv.dots) cv.dots = [cv.width / 4, cv.height / 4];      // (it is written into the page four pixels to the dot, and then fitted to the place it has there: dotFit in art.js)
  const [w, h] = cv.dots, k = dotPlace(cv) ? dotFit(cv, w, h) : cv.width / w, ctx = cv.getContext('2d');
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.imageSmoothingEnabled = false;
  const col = house ? house.col : TEAM_COL[0], colD = house ? house.colD : TEAM_DARK[0];
  figureNiche((x, y, a, b, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, a, b); }, w, h, g.beast ? null : col, colD);
  // Leave room for the tail as well as the muzzle. A man needs more space before him for a long weapon.
  const box = g.beast && beastBox(g);
  const shift = box ? Math.round((box.rear - box.fore) / 2) : g.cls === 'murmillo' ? 0 : g.cls === 'thraex' ? -1 : g.cls === 'dimachaerus' ? -4 : -6;
  drawSprite(ctx, { x: w / 2 + shift, y: h - 7, facing: 1, g, team: house ? 1 : 0, col, colD,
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
  R.querySelectorAll('[data-opponent]').forEach(cv => {
    const [id, gid] = cv.dataset.opponent.split(':'), b = (G.bouts || []).find(x => x.id === +id);
    const g = b && boutEnemies(b).find(x => x.id === +gid);
    if (g) drawPortrait(cv, g, 1);
  });
  R.querySelectorAll('[data-mportrait]').forEach(cv => { const g = G.market.find(m => m.id === +cv.dataset.mportrait) || (G.auction && G.auction.g.id === +cv.dataset.mportrait ? G.auction.g : null); if (g) drawPortrait(cv, g, 0); });
  R.querySelectorAll('[data-folk]').forEach(cv => { const who = folkSaid(cv.dataset.folk); if (who) drawPortrait(cv, who[0], 1, who[1], who[2]); });
}
// Whose face a canvas asks for, of those who are no fighters ("house:" and the name of a house, "patron:" and which,
// "post:" and the post, "hire:" and the number of one who asks for a post, "saga:" and one of the main story), as the campaign has him this week → the
// stand-in for him that the portrait painter takes, and the two colours of his house. The lanista of a house in an
// open feud with yours scowls; a patron who trusts you is pleased; and a post that nobody holds is its wall, with the
// tool of the post on it.
function folkSaid(said) {
  const [kind, key] = said.split(':');
  if (kind === 'house') { const d = houseDef(key), H = houseOf(key); return d && FOLK[key] ? [folkMan(FOLK[key], d.lanista, 0, H && H.grudge >= 40 ? 'angry' : ''), d.col, d.colD] : null; }
  if (kind === 'patron') return PATRONS[key] && FOLK[key] ? [folkMan(FOLK[key], PATRONS[key].name, 0, G.patrons[key] >= 60 ? 'proud' : '')] : null;
  if (kind === 'post') { const st = G.staff[key]; return FOLK_POST[key] ? [st ? folkMan(st.saga && FOLK_SAGA[st.saga] ? FOLK_SAGA[st.saga] : folkFace(st.name, key), st.name, st.skill) : folkMan(folkVacant(key))] : null; }      // (one of the main story who holds a post has his own face: saga.js)
  if (kind === 'hire') { const h = G.hires.find(x => x.id === +key); return h ? [folkMan(folkFace(h.name, h.role), h.name, h.skill)] : null; }
  if (kind === 'saga') { const P = typeof SAGA_PEOPLE !== 'undefined' && SAGA_PEOPLE[key], d = P && (P.house ? houseDef(P.house) : P); return P && FOLK_SAGA[key] ? [folkMan(FOLK_SAGA[key], P.name), d && d.col, d && d.colD] : null; }
  return null;
}

// ---------- events and end states ----------

// ---- a matter that wants an answer ----
// Where each kind of thing happens, for the picture over it: the yard unless it is somewhere else.
const EVENT_SCENE = {
  market: ['volunteer', 'merchant', 'fugitive', 'cargo', 'coins', 'hound', 'thief'],
  smith: ['smithCart', 'dig'],
  facilities: ['healer', 'masseur', 'fever', 'meat', 'rats', 'tax', 'sagaStrongbox'],
  patrons: ['feast', 'dinner', 'vigil', 'omen', 'rites', 'sponsor', 'fix', 'foundersDay', 'noble', 'widow', 'sagaPyre', 'sagaFeast'],
  arena: ['gift', 'graffiti', 'poet', 'sculptor', 'admirers', 'tout'],
  rivals: ['poach', 'poison', 'truce', 'sparring', 'boast', 'spy', 'slander', 'editorsEar', 'defector', 'sagaDis'],
};
function eventScene(id) {
  const E = EVENTS[id];
  if (E.wild) return 'fields';
  if (E.field) return 'contracts';
  if (E.mod) return E.scene;      // (an event of a mod says where it happens: mods.js)
  for (const k in EVENT_SCENE) if (EVENT_SCENE[k].includes(id)) return k;
  return 'ludus';
}
// What is laid before the school with a question. The first thing is nearest the eye.
// A matter that takes place at a landmark has its own picture there instead.
const EVENT_TABLE = {
  // The temple and its patrons
  feast: 'cup.crown', dinner: 'cup.wine', fix: 'coin.blade', vigil: 'lamp.crown', sponsor: 'helm.coin', foundersDay: 'crown.helm',
  widow: 'wine.crown', noble: 'helm.blade', omen: 'lamp.bone', rites: 'cup.lamp', sagaPyre: 'torch.crown', sagaFeast: 'wine.helm',

  // In the school
  trainer: 'helm.crown', brawl: 'bread.cup', kinship: 'cup.wine', rivalry: 'blade.helm', rematch: 'blade.crown', freedom: 'chain.rudis',
  promiseDue: 'rudis.scroll', leave: 'wine.dice', arson: 'torch.grain', roof: 'hammer.rain', rain: 'rain.grain', heat: 'jug.lamp',
  diceGame: 'dice.coin', stray: 'bone.bread', mentor: 'blade.scroll', runaway: 'chain.helm', nightmare: 'lamp.blade', tremor: 'hammer.jug',
  veteran: 'helm.bread', letter: 'scroll.coin', quest: 'scroll.quill', questBrother: 'hammer.chain', questVillage: 'blade.chain',
  questShrine: 'lamp.herb', questMaster: 'helm.scroll', questGrave: 'lamp.crown', questBeast: 'bone.blade', questChild: 'scroll.bread',
  questBetrayer: 'blade.coin', errandOffer: 'scroll.blade', errandThanks: 'coin.scroll', magistrateHoney: 'jug.coin',
  wallName: 'quill.helm', gateDog: 'bread.bone', lostBet: 'dice.blade', versifier: 'quill.crown', ratCatcher: 'grain.coin',
  boyRuns: 'helm.dice', physician: 'herb.jug', hotDay: 'jug.herb', taxMan: 'coin.quill', songbird: 'quill.bread', wineGift: 'wine.scroll',
  sleepless: 'lamp.jug', rivalOffer: 'coin.helm', oldArmour: 'chest.helm', bathhouse: 'jug.crown', cookQuits: 'bread.blade',
  omenBirds: 'quill.lamp', apprentice: 'hammer.helm', sagaScroll: 'scroll.lamp', sagaBribe: 'coin.cup', sagaMarsh: 'scroll.fish',
  sagaGlycon: 'cup.venom', sagaAccount: 'scroll.chest', sagaTable: 'cup.scroll', sagaReckon: 'chest.coin', sagaRider: 'helm.quill',
  sagaHeirNote: 'scroll.crown',

  // The household
  fever: 'herb.lamp', rats: 'grain.bone', meat: 'bread.bone', tax: 'coin.scroll', healer: 'herb.scroll', masseur: 'jug.herb',
  sagaStrongbox: 'chest.rudis',

  // The market
  volunteer: 'helm.coin', merchant: 'grain.coin', coins: 'coin.dice', cargo: 'wine.fish', fugitive: 'chain.grain', hound: 'bone.coin',
  thief: 'bread.coin',

  // The arena
  gift: 'wine.cup', graffiti: 'quill.crown', poet: 'quill.scroll', sculptor: 'hammer.crown', admirers: 'crown.scroll', tout: 'coin.quill',

  // The tavern
  poach: 'coin.helm', poison: 'venom.cup', truce: 'cup.crown', slander: 'quill.coin', editorsEar: 'coin.scroll', defector: 'helm.chain',
  sparring: 'rudis.coin', boast: 'helm.wine', spy: 'lamp.scroll', sagaDis: 'coin.lamp',

  // The forge
  dig: 'gear.chest', smithCart: 'gear.hammer',

  // Away on a contract
  ambush: 'blade.coin', bribe: 'coin.cup', insult: 'blade.scroll', wound: 'herb.blade', dice: 'dice.cup', rivals: 'blade.helm',
  homesick: 'scroll.lamp', windfall: 'crown.coin', crowd: 'helm.crown', shortpay: 'wine.coin', sickness: 'venom.jug',
  stranger: 'bread.jug', sidebout: 'blade.crown', admirer: 'scroll.crown', jobThief: 'coin.bread', washout: 'rain.jug', oldfoe: 'cup.helm',
  jobOmen: 'lamp.bone', staylonger: 'coin.scroll', jobBrawl: 'wine.blade',

  // On the road
  wShrine: 'lamp.crown', wHermit: 'helm.bread', wHamlet: 'chain.bread', wHealer: 'herb.lamp', wMerchant: 'grain.coin',
  wCache: 'chest.coin', wHerb: 'herb.jug', wDeserter: 'helm.blade', wBattlefield: 'blade.helm', eagleHome: 'crown.helm',
  wJourney: 'torch.scroll', wCaptive: 'chain.blade', wFireside: 'torch.cup', wErrandFight: 'blade.scroll', wErrandFetch: 'chest.quill',
  wErrandGive: 'scroll.coin', wErrandClue: 'scroll.quill', wAfter_wolves: 'bone.grain', wAfter_bandits: 'chest.wine',
  wAfter_champion: 'helm.blade', wAfter_ledger: 'chest.scroll', wAfter_supplies: 'bread.helm', wAfter_rescue: 'chain.scroll',
  wTale: 'scroll.lamp', wPlace: 'lamp.jug', wPedlar: 'jug.coin', wTraveller: 'jug.herb', wFind: 'chest.grain', wStorm: 'rain.lamp',
  wShepherdBoy: 'scroll.grain', wDeadMule: 'grain.bone', wOldSoldier: 'helm.scroll', wWedding: 'cup.crown', wSpring: 'jug.herb',
  wToll: 'blade.coin', wLetter: 'scroll.helm', wFuneral: 'torch.crown', wPlayers: 'crown.quill', wTaxCart: 'coin.grain',
  wCoffle: 'chain.coin', wShells: 'cup.dice', wSurgeon: 'herb.wine', wPhilosopher: 'scroll.cup', wWoodenSword: 'rudis.crown',
  wLostChild: 'lamp.bread', wBride: 'crown.chain', wBoundary: 'hammer.grain', wCourier: 'scroll.crown', wBeggars: 'bread.coin',
  wGrainCarts: 'grain.scroll', wBundle: 'blade.grain', wBoysPlay: 'helm.dice', wReader: 'lamp.quill', wRivalWell: 'jug.helm',
  wRivalCart: 'helm.grain', wPatrol: 'helm.blade', wMapSeller: 'scroll.quill', wCharcoal: 'torch.bread', wBees: 'jug.crown',
  wSnare: 'chain.bone', wStag: 'blade.bone', wOfferings: 'crown.lamp', wLostWood: 'torch.scroll', wTied: 'chain.blade',
  wRockfall: 'hammer.blade', wBlock: 'hammer.coin', wCleft: 'bone.hammer', wCave: 'lamp.torch', wHighPlace: 'crown.scroll',
  wSnowPass: 'rain.helm', wFever: 'venom.herb', wEelmen: 'fish.jug', wBogBody: 'bone.crown', wSinking: 'grain.chain', wLights: 'lamp.fish',
  wWreck: 'chest.fish', wNets: 'fish.bread', wStrangeShip: 'wine.fish', wSwim: 'jug.crown', wFlood: 'rain.grain', wDrowning: 'jug.chain',
  wWasherwomen: 'jug.wine', wHerd: 'grain.herb', wHarvest: 'rain.grain', wBull: 'helm.bone', wBreaker: 'chain.crown', wFlora: 'crown.cup',
  wDryWell: 'jug.grain', wVintage: 'wine.grain', wSaturnalia: 'cup.dice', wFrozen: 'lamp.rain', wWinterWolves: 'torch.bone',
  wBurntFarm: 'torch.grain', wGraveThieves: 'lamp.chest', wChieftain: 'crown.blade', wDeserters: 'helm.chain', wCountryman: 'cup.scroll',
  wSitDown: 'bread.jug', wBlisters: 'herb.chain', wLedge: 'chain.jug', wOldQuarrel: 'blade.cup', wNovice: 'scroll.helm',
  wCantKeepUp: 'herb.bread', wInn: 'wine.bread', wHuntParty: 'blade.crown', wGoddess: 'lamp.crown', wGuildMan: 'coin.helm',
  wRunaway: 'chain.grain', wRunawayBack: 'scroll.chain', wSeedCorn: 'grain.coin', wSeedPaid: 'coin.grain', wPup: 'bone.bread',
  wPupBarks: 'bone.torch', wRobberHurt: 'herb.blade', wRedScarf: 'blade.wine', landSunset: 'jug.lamp',
};
let evFaces = [], evReplyFaces = [];
// Who speaks to you in an event from outside the school: the lanista of the house it names, or one of the three powers.
const EVENT_SPEAKS = { poach: 'house', truce: 'house', slander: 'house', sparring: 'house', boast: 'house', dinner: 'patron:magistrate', vigil: 'patron:temple', sponsor: 'patron:guild' };
// Whoever it concerns, with his face: whoever speaks in it (as folkSaid has him, with how he stands towards you),
// the men named in it, or the stranger at the gate.
function eventPeople(c, id) {
  evFaces = [];
  const sp = EVENT_SPEAKS[id] || (EVENTS[id] && EVENTS[id].speaks) || '';      // (an event of the main story says who speaks in it as it is written: saga.js)
  const said = sp === 'house' ? (c && c.h && houseDef(c.h) ? 'house:' + c.h : '') : sp, who = said && folkSaid(said);
  if (who) { const [kind, k] = said.split(':'), f = G.patrons[k]; evFaces.push({ speaks: who, note: kind === 'saga' ? SAGA_PEOPLE[k].note : f === undefined ? `${houseDef(k).name} &middot; ${feudWord(houseOf(k).grudge).toLowerCase()}` : $t('main.eventPeople.note.find_favour_f', { find: STANDING.find(([m]) => f >= m)[1], f: Math.round(f) }) }); }
  for (const k of ['g', 'a', 'b']) { const v = c && c[k], g = typeof v === 'number' ? byId(v) : v && v.stats && v.name ? v : null; if (g && !evFaces.includes(g)) evFaces.push(g); }
  if (c && c.h && c.r) { const H = houseOf(c.h), g = H && H.roster.find(x => x.id === c.r); if (g) evFaces.push(g); }
  if (!evFaces.length) return '';
  const gauge = (key, value, top, hint) => `<span${tip(hint)}><span class="evvalue" aria-hidden="true">${BAR_NAMES[key]} ${pct(value, top)}%</span>${bar(key, value, top)}</span>`;
  const face = (g, i) => {
    const cv = `<canvas width="96" height="112" aria-hidden="true" data-evface="${i}"></canvas>`;
    if (g.speaks) return `<div>${cv}<div><b>${esc(g.speaks[0].name)}</b><small>${g.note}</small></div></div>`;
    const ours = G.roster.includes(g), style = CLASSES[g.cls];
    const record = ours ? $t('main.events.record', { wins: g.wins, losses: g.losses }) : $t('main.eventPeople.a_stranger');
    const bars = ours ? `<div class="evbars">${gauge('hp', g.hp, maxHp(g), 'health')}${gauge('fat', g.fatigue, 100, 'fatigue')}${gauge('mor', g.morale, 100, 'morale')}</div>` : '';
    return `<div>${cv}<div><b>${esc(g.name)}</b><small>${style ? style.name + ' &middot; ' : ''}${$t('main.manPage.power')} ${rating(g)}${record}</small>${bars}</div></div>`;
  };
  return `<div class="evwho">${evFaces.map(face).join('')}</div>`;
}
function eventArt({ id, c }, reply) {
  const scene = eventScene(id), y = $('#yard');
  if (!scene) return '';
  const offer = (id === 'smithCart' || id === 'dig') && c && c.slot ? ` data-offer="${esc([c.slot, c.r, c.cls].join(':'))}"` : '';
  return `<canvas class="evart" aria-hidden="true" data-evart="${scene}" data-matter="${esc(id)}"${offer}${reply ? ' data-reply="1"' : ''} width="${y && y.width > 100 ? y.width : 1180}" height="${y && y.width > 100 ? y.height : 380}"></canvas>`;
}
function paintEventArt() {
  document.querySelectorAll('[data-evface]').forEach(cv => { const g = evFaces[+cv.dataset.evface]; if (g) try { if (g.speaks) drawPortrait(cv, g.speaks[0], 1, g.speaks[1], g.speaks[2]); else drawPortrait(cv, g, 0); } catch (e) { cv.style.display = 'none'; } });
  document.querySelectorAll('[data-evart]').forEach(cv => {
    try {
      const T = performance.now() / 1000, scene = cv.dataset.evart, id = cv.dataset.matter;
      if (scene === 'ludus') drawYard(cv, T, !!id);
      else if (scene === 'fields') {
        // The season picture shows open country without consulting a landmark or creating a province map.
        const c = cv.getContext('2d'), scale = cv.width / 118;
        c.save(); c.setTransform(-scale, 0, 0, scale, cv.width, 0);
        sidePic(c, 'day', 118, 38, T, sideState(T).day);
        c.restore();
      }
      else if (scene === 'square') {
        // Frame the fountain using the still layer. Drawing the live village would also move its people.
        const town = villageLayer(), scale = town.width / VILLAGE.W, c = cv.getContext('2d');
        c.imageSmoothingEnabled = false;
        c.drawImage(town, 148 * scale, 72 * scale, 295 * scale, 95 * scale, 0, 0, cv.width, cv.height);
      } else drawPlace(cv, T, scene, !!id);
      sceneShade(cv, cv.width / 590, true);
      if (id) {
        const faces = cv.dataset.reply ? evReplyFaces : evFaces;
        if (eventIllustration(cv, EVENT_TABLE[id], faces)) cv.dataset.solo = '1';
      }
    } catch (e) { cv.style.display = 'none'; }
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
  if (G.denarii !== b.den) add($t('main.eventDiff.sg_denarii', { sg: sg(G.denarii - b.den) }), G.denarii > b.den ? 'gold' : 'red');
  if (G.fame !== b.fame) add($t('main.eventDiff.fame_sg', { sg: sg(G.fame - b.fame) }), G.fame > b.fame ? 'gold' : 'red');
  for (const k in b.pat) if (Math.round(G.patrons[k] - b.pat[k])) add(`${PATRONS[k].name.replace(/^The /, '')} ${sg(G.patrons[k] - b.pat[k])}`, G.patrons[k] > b.pat[k] ? 'good' : 'red');
  for (const H of G.houses) { const d = Math.round(H.grudge - (b.feud[H.id] || 0)); if (d) add($t('main.eventDiff.feud_with_name_sg', { name: houseDef(H.id).name, sg: sg(d) }), d > 0 ? 'red' : 'good'); }
  if (G.armoury.length > b.arm) add($t('main.eventDiff.v_piece_v2_for_the_racks', { v: G.armoury.length - b.arm, v2: G.armoury.length - b.arm === 1 ? '' : 's' }), 'gold');
  for (const g of G.roster) if (!b.men[g.id]) add($t('main.eventDiff.name_joins_the_ludus', { name: g.name }), 'gold');
  for (const id in b.men) if (!G.roster.some(g => g.id === +id)) add($t('main.eventDiff.name_is_gone', { name: b.men[id].name }), 'red');
  // what it did to each man; the same thing done to several is said once
  const per = [];
  for (const g of G.roster) {
    const o = b.men[g.id]; if (!o) continue;
    const bits = [];
    for (const k of STATS) if (g.stats[k] !== o[k]) bits.push([`${STAT_NAMES[k]} ${sg(g.stats[k] - o[k])}`, g.stats[k] > o[k] ? 1 : -1]);
    for (const t of g.traits) if (!o.traits.includes(t) && TRAITS[t]) bits.push([$t('main.eventDiff.now_name', { name: TRAITS[t].name }), TRAITS[t].good ? 1 : -1]);
    if (g.injury > o.injury) bits.push([$t('main.eventDiff.laid_up_injury_week_v', { injury: g.injury, v: g.injury === 1 ? '' : 's' }), -1]);
    else if (g.injury < o.injury) bits.push([g.injury ? $t('main.events.mending', { time: campWeeks(g.injury) }) : $t('main.events.healed'), 1]);
    if (Math.round(g.hp - o.hp)) bits.push([$t('main.eventDiff.health_sg', { sg: sg(g.hp - o.hp) }), g.hp > o.hp ? 1 : -1]);
    if (Math.round(g.morale - o.morale)) bits.push([$t('main.eventDiff.morale_sg', { sg: sg(g.morale - o.morale) }), g.morale > o.morale ? 1 : -1]);
    if (Math.round(g.fatigue - o.fatigue)) bits.push([$t('main.eventDiff.fatigue_sg', { sg: sg(g.fatigue - o.fatigue) }), g.fatigue < o.fatigue ? 1 : -1]);
    if ((g.xp || 0) !== o.xp) bits.push([$t('main.events.experience', { n: sg((g.xp || 0) - o.xp) }), (g.xp || 0) > o.xp ? 1 : -1]);
    for (const [t, good] of bits) { let e = per.find(x => x.t === t); if (!e) per.push(e = { t, good, who: [] }); e.who.push(g.name); }
  }
  for (const e of per) add(`${e.who.length >= 3 && e.who.length === G.roster.length ? $t('main.eventDiff.every_man') : e.who.length > 3 ? $t('main.visitorRows.length_men', { length: e.who.length }) : e.who.join(', ')}: ${e.t}`, e.good > 0 ? 'good' : 'red');
  return out.length ? `<div class="evfx">${$t('main.eventDiff.what_changed_join', { join: out.join('') })}</div>` : '';
}

// The price or risk is often given in brackets. Keep the words of the choice intact, even for a mod
// with a different way of saying it. Only the event itself decides whether an answer can be given.
function eventChoices(pe) {
  return EVENTS[pe.id].opts.map((o, i) => {
    const ok = !o.ok || o.ok(pe.c);
    const label = o.label(pe.c).replace(/^([^<>]+?) (\([^()<>]+\))$/, '$1 <small>$2</small>');
    return `<button class="evopt" data-act="evopt" data-v="${i}"${i < 9 ? ` aria-keyshortcuts="${i + 1}"` : ''}${ok ? '' : ' disabled'}>
      <span class="k">${i + 1}</span><span>${label}${ok ? '' : `<strong>${$t('main.events.unavailable')}</strong>`}</span>
    </button>`;
  }).join('');
}

function eventPurse(den) {
  const previous = den !== undefined && den !== G.denarii ? `<span>${$t('main.events.before', { n: den })}</span>` : '';
  return `<div class="evpurse">${campSign('purse')}<span>${$t('main.market.purse')}</span>${previous}
    <b class="num${G.denarii < 0 ? ' bad' : ''}">${$t('main.market.denarii', { n: G.denarii })}</b></div>`;
}
function eventAnswers(pe, title) {
  const E = EVENTS[pe.id];
  const keys = E.opts.length === 1 ? '1' : '1–' + Math.min(9, E.opts.length);
  return `<h3>${title || $t('main.events.choose')}<span>${$t('main.events.keys', { keys })}</span></h3><div class="evopts">${eventChoices(pe)}</div>`;
}

// A decision and its reply share the same place, title and purse. Remember the words chosen before
// the answer changes the school, and show the actual changes separately from what was offered.
function eventWindow(pe, text, answer, before) {
  const E = EVENTS[pe.id], reply = !!before;
  // Another question can take the place of this one while its answer is still being read.
  if (reply) evReplyFaces = evFaces;
  const purse = eventPurse(reply ? before.den : undefined);
  let panel;
  if (reply) {
    const next = modalQueue.length === 1 && G.pendingEvent && EVENTS[G.pendingEvent.id];
    panel = `<h3>${$t('main.events.answer')}</h3><div class="evchosen">${answer}</div>
      ${eventDiff(before)}
      <div class="evcontinue">${next ? `<div>${$t('main.events.next', { title: next.title })}</div>` : ''}
        <button class="primary" data-act="close" aria-keyshortcuts="Enter">${$t('main.ACTIONS.evopt.continue_enter')}</button></div>`;
  } else panel = eventAnswers(pe);
  return `<div class="ev">
    <header><h2>${E.title}</h2><span>${$t('main.assignment.week', { n: G.day })}</span></header>
    <div class="evstory">${eventArt(pe, reply)}${reply ? '' : eventPeople(pe.c, pe.id)}<div class="evtext">${text}</div></div>
    <div class="evpanel">${purse}${panel}</div>
  </div>`;
}

function showEvent() {
  const pe = G.pendingEvent;
  if (pe && pe.c && pe.c.job !== undefined && { thief: 1, omen: 1, brawl: 1 }[pe.id]) pe.id = 'job' + pe.id[0].toUpperCase() + pe.id.slice(1);      // a save from when three events of the road went by the names of three at the school
  if (!pe || !EVENTS[pe.id]) { G.pendingEvent = null; return; }
  const E = EVENTS[pe.id];
  if (typeof landStage === 'function' && landStage(pe)) return;      // the story or the quest of a place that has a picture: told there, beside it, and not in a window (lands.js)
  showModal(eventWindow(pe, E.text(pe.c)));
  SFX.ui('scroll');
}

// The result on the sand belongs to the bout. This is the victory of the house, after leaving the arena.
// Keep its pages in one place in the queue, even if the Games also brought another notice.
function triumphPage(body, buttons) {
  return `<div class="triumph"><div class="triumphbody">${body}</div><div class="triumphfoot">${buttons}</div></div>`;
}
function turnTriumph(html, picking) {
  const top = picking ? $('#modalBox .triumphbody').scrollTop : 0;
  modalQueue[0] = html; paintModal();
  $('#modalBox .triumphbody').scrollTop = top;
  if (!picking) $('#modalBox').focus({ preventScroll: true });
}
const triumphReturn = () => okBtn($t('main.finishFight.return_to_the_ludus'));
const triumphLast = E => E && E.last ? `<p class="triumphlast">${E.last}</p>` : '';

function gamesVictory() {
  const E = typeof sagaEnding === 'function' && sagaEnding(), offered = E && E.boons.length;
  const final = (G.bouts || []).find(b => b.final && b.res && b.res.win);
  const names = final && final.res.men ? final.res.men.map(esc).join(' · ') : '';
  const story = E ? `<div class="triumphnote">${campSign('book')}<div><strong>${$t('main.triumph.record')}</strong>${E.said}</div></div>` : '';
  return triumphPage(`${journalView('arena', $t('main.triumph.victory'), $t('main.checkEnd.ave_lanista'))}
    <div class="triumphroll">${titleCrest()}<div>${names ? `<strong>${names}</strong>` : ''}
      ${$t('main.savesModal.cap1_generation', { cap1: cap1(ordinal(G.dynasty.gen)) })} · ${annalsWins(G.tally.wins)} · ${$t('main.ledger.fame', { n: G.fame })}</div></div>
    <p>${$t('main.checkEnd.your_fighters_stand_alone_on_the')}</p>
    <p>${$t('main.checkEnd.you_have_won_the_emperors_games', { day: G.day })}</p>
    ${story}${offered ? '' : triumphLast(E)}`,
    offered ? `<button class="primary" data-act="sagareward">${$t('main.triumph.approach')}</button>` : triumphReturn());
}

// The whole offer is legible without hovering. Choosing a card only previews a request.
function gamesOffer(boons, picked) {
  const marks = { name: 'book', free: 'home', purse: 'purse' };
  const cards = boons.map(k => {
    const B = SAGA_BOONS[k];
    return `<button data-act="sagareward" data-v="${k}" data-toggle aria-pressed="${picked === k}">
      ${campSign(marks[k])}<strong>${B.label}</strong><span>${B.what()}</span>
      <em>${picked === k ? $t('main.ruinModal.cards.chosen') : $t('main.triumph.choose')}</em></button>`;
  }).join('');
  return triumphPage(`<div class="triumphask">${titleCrest()}<div><h2>${$t('main.triumph.boon')}</h2>
      <p>${$t('main.sagaBoonRow.the_emperor_beckons_you_up_to')}</p></div></div>
    <div class="triumphgifts">${cards}</div>`,
    `<button data-act="sagavictory">${$t('main.renderTutor.back')}</button>
      <span role="status">${picked ? SAGA_BOONS[picked].label : $t('main.triumph.one')}</span>
      <button class="primary" data-act="sagaboon"${picked ? ` data-v="${picked}"` : ' disabled'}>${$t('main.triumph.ask')}</button>`);
}

function gamesReward(k) {
  const B = SAGA_BOONS[k], scene = { name: 'chronicle', free: 'fields', purse: 'cine_letter_rome' }[k];
  return triumphPage(`${journalView(scene, $t('main.triumph.granted'), B.label)}
    <p>${$t('main.ACTIONS.sagaboon.it_is_done_says_the_emperor_what', { what: B.what() })}</p>
    ${triumphLast(sagaEnding())}`, triumphReturn());
}

// A terminal campaign is a fallback for old games. The ordinary fall of a house goes to the heir.
// Show the record first. The Chronicle comes straight to the question, with a way to keep playing.
function restartModal(asking) {
  const ended = !!G.over, name = G.label || G.dynasty.house;
  const place = slot ? cap1($t('main.savesModal.slot_slot', { slot })) : $t('main.restart.unsaved');
  const title = !asking ? $t('main.checkEnd.the_ludus_falls') : ended ? $t('main.restart.newHouse') : $t('main.ACTIONS.askreset.abandon_the_ludus');
  const scene = !asking ? 'cine_gate_empty' : ended ? 'cine_road' : 'ludus';
  const heading = name ? `${place} · ${esc(name)}` : place;
  const record = `<div class="restartrecord">${campSign('book')}<div>
    <strong>${$t('main.savesModal.cap1_generation', { cap1: cap1(ordinal(G.dynasty.gen)) })} · ${esc(TIERS[tier()].name)}</strong>
    <div>${$t('main.saveCard.brief.week_day', { day: G.day })} · ${annalsWins(G.tally.wins)} · ${$t('main.ledger.fame', { n: G.fame })}</div></div></div>`;
  const content = asking ? `<div class="restartwarning"><strong>${slot ? $t('main.restart.replace', { slot }) : $t('main.ACTIONS.askreset.your_current_game_will_be_lost')}</strong>
      <p>${$t('main.restart.fresh')}</p></div>`
    : `<p>${houseEmpty() || G.over === 'empty' ? $t('main.checkEnd.why.your_cells_are_empty_and_your') : $t('main.restart.ended')}</p>`;
  const cancel = ended ? `<button class="restartsafe" data-act="resetback">${$t('main.renderTutor.back')}</button>`
    : `<button class="restartsafe" data-act="close">${$t('main.ACTIONS.askreset.keep_playing')}</button>`;
  const actions = asking ? `${cancel}<button class="danger" data-act="reset">${$t('main.ACTIONS.askreset.start_anew')}</button>`
    : `<button class="primary" data-act="askreset">${$t('main.checkEnd.begin_again')}</button>`;
  return `<div class="restart"><div class="restartbody">${journalView(scene, heading, title)}${record}${content}</div>
    <div class="restartfoot">${actions}</div></div>`;
}

function checkEnd() {
  if (titleOn()) return;      // (not over the main menu: it is said when the player goes on)
  if (G.ruin && modalQueue.some(isAssignmentReport)) return;      // let the player read how the last men were lost
  if (G.ruin && !ui.ruinShown) { ui.ruinShown = true; modalQueue.length = 0; showModal(ruinModal()); return; }
  if (G.over && !G.ruin && !ui.overShown) { ui.overShown = true; showModal(restartModal(false)); }
  if (G.won && !G.over && !G.ruin && !modalQueue.some(isTriumph)) {
    if (!G.wonShown) {
      G.wonShown = true; save(); playtestSaw('games won');
      showModal(gamesVictory());
    } else if (typeof sagaBoons === 'function') {
      // The campaign may have been closed after the victory was recorded but before a boon was granted.
      const offers = sagaBoons();
      if (offers.length) showModal(gamesOffer(offers));
    }
  }
}

// ---------- what has just been raised, improved or unlocked ----------
// Whatever is given a new look by being raised, improved or unlocked says so in one way, wherever its picture is: a square
// with a white line is drawn round the picture and for two seconds the picture goes back and forth between what it was
// and what it is. find() says where the picture is: its canvas, and (for a thing that is part of a larger picture) its
// box in that canvas as parts of the whole, [x0, y0, x1, y1]. It is asked before the change, when the picture as it was
// is kept, and again at every frame after it, since the page is written anew by the change. change() is the rule that
// does the thing and says whether it was done (sim.js). The square is laid over the page and is no part of any picture,
// so nothing that paints one need know of it; where less movement is asked for, the square is shown and nothing blinks.
const UPSHOW = { beat: 320, beats: 6, wait: 600 };
function upgradeShow(find, change) {
  let was = null;
  try { const a = find(); if (a && a.cv && a.cv.width && a.cv.offsetWidth) { was = document.createElement('canvas'); was.width = a.cv.width; was.height = a.cv.height; was.getContext('2d').drawImage(a.cv, 0, 0); } } catch (e) { was = null; }
  const done = change();
  if (!done) return done;
  upgradeEnd();
  if (!was) return done;
  ui.upshow = { find, was, asked: performance.now(), t0: 0, el: null, old: null, still: motionOff(), tab: ui.tab, man: ui.man };
  ui.upshow.raf = requestAnimationFrame(upgradeStep);
  return done;
}
function upgradeEnd() {
  const u = ui.upshow; if (!u) return;
  cancelAnimationFrame(u.raf); u.el?.remove(); ui.upshow = null;
}
function upgradeStep() {
  const u = ui.upshow; if (!u) return;
  if (u.tab !== ui.tab || u.man !== ui.man) { upgradeEnd(); return; }
  const now = performance.now(); let a = null;
  try { a = u.find(); } catch (e) { a = null; }
  const there = a && a.cv && a.cv.offsetWidth > 0 && (a.box || !a.part);
  if (!there) { if (u.t0 || now - u.asked > UPSHOW.wait) upgradeEnd(); else u.raf = requestAnimationFrame(upgradeStep); return; }      // (its picture is not yet on the page again; or it has been taken off it)
  const b = a.box || [0, 0, 1, 1], r = a.cv.getBoundingClientRect();
  if (!u.el) {
    const sx = Math.round(b[0] * u.was.width), sy = Math.round(b[1] * u.was.height), sw = Math.max(1, Math.round((b[2] - b[0]) * u.was.width)), sh = Math.max(1, Math.round((b[3] - b[1]) * u.was.height));
    const old = document.createElement('canvas'); old.width = sw; old.height = sh; old.getContext('2d').drawImage(u.was, sx, sy, sw, sh, 0, 0, sw, sh);
    u.el = document.createElement('div'); u.el.className = 'upshow'; u.el.setAttribute('aria-hidden', 'true'); u.el.appendChild(old); document.body.appendChild(u.el); u.old = old;
    u.t0 = now;
  }
  const beat = Math.floor((now - u.t0) / UPSHOW.beat);
  if (beat >= UPSHOW.beats) { upgradeEnd(); return; }
  Object.assign(u.el.style, { left: r.left + b[0] * r.width + 'px', top: r.top + b[1] * r.height + 'px', width: (b[2] - b[0]) * r.width + 'px', height: (b[3] - b[1]) * r.height + 'px' });
  u.old.style.visibility = !u.still && beat % 2 === 0 ? 'visible' : 'hidden';      // what it was, then what it is, three times over; and it is left as it is
  u.raf = requestAnimationFrame(upgradeStep);
}
// Where in the picture of the screen each is that is not one of the buildings the yard has a box for: the tab it is on, and its box in
// the picture's own dots (x0, y0, x1, y1): the training ground's sand with its posts; the shrine, the granary and the forge, in the place of the town they are improved in.
const SCENE_LOOK = { ground: { tab: 'ludus', box: [196, 108, 500, 188] }, shrine: { tab: 'patrons', box: [412, 88, 476, 182] }, stores: { tab: 'facilities', box: [508, 106, 590, 182] }, smith: { tab: 'smith', box: [16, 14, 300, 150] } };
// Where the picture of a building of the school is, in the picture of the yard; and of the piece the smith has in hand.
function yardLook(k) {
  const cv = document.getElementById('yard'), h = typeof yardHits !== 'undefined' && yardHits.find(q => q.fac === (k === 'eagle' ? 'stables' : k));
  if (!cv) return null;
  const at = SCENE_LOOK[k];      // (what has no box of its own among the school's buildings: the sand of the training ground, and what is raised in a place of the town)
  if (at) return at.tab === ui.tab ? { cv, part: true, box: [at.box[0] / YARD.W, at.box[1] / YARD.H, at.box[2] / YARD.W, at.box[3] / YARD.H] } : null;
  return { cv, part: true, box: h ? [clamp((h.x0 - 5) / YARD.W, 0, 1), clamp((h.y0 - 5) / YARD.H, 0, 1), clamp((h.x1 + 5) / YARD.W, 0, 1), clamp((YARD.GY + 3) / YARD.H, 0, 1)] : null };
}
// The face of whoever holds a post of the household (hired or raised), and the figure of a man on the gear tab (what he is given to wear).
const postLook = k => () => { const cv = [...document.querySelectorAll('canvas[data-folk="post:' + k + '"]')].find(c => c.offsetWidth > 0); return cv ? { cv } : null; };
const dollLook = g => () => { const cv = document.querySelector((manOpen() ? '#man ' : '#view ') + 'canvas.dollfig[data-figure="' + g.id + '"]'); return cv ? { cv } : null; };
const pieceLook = () => { const cv = document.querySelector('.smithface canvas.itemart'); return cv ? { cv } : null; };

// ---------- arena overlay ----------

let fight = null;

// A practice bout, from a man's Orders page: the player fights as him, with blunted swords, against another man of the
// school (foeId, or whoever is nearest him in worth), or against his own likeness where he has the yard to himself. Both
// go out as copies of themselves, rested and whole, so that nothing done on the sand reaches the men: nobody is hurt,
// and nothing is won, lost or learned but by the player.
function startPractice(id, foeId, lesson) {
  const g = byId(id);
  if (!g || g.away || fight || G.over || G.field) return;
  const watch = lesson === 'watch';
  const others = G.roster.filter(o => o !== g && !o.away && !o.beast);
  const o = others.find(x => x.id === +foeId) || others.slice().sort((a, b) => Math.abs(power(a) - power(g)) - Math.abs(power(b) - power(g)))[0] || null;
  const whole = m => { const c = JSON.parse(JSON.stringify(m)); c.hp = maxHp(c); c.fatigue = 0; c.injury = 0; return c; };
  const a = whole(g), b = whole(o || g);
  if (!o) { b.id = -1; b.name = $t('main.startPractice.his_partner'); b.face = (g.face !== undefined ? g.face : g.id) + 13; }      // (his own likeness, with another man's face)
  const B = createBattle([a], [b], { hands: !watch, blunt: true, mercy: [0, 0], tier: 0, names: [$t('main.helpModal.pages.practice'), $t('main.startPractice.B.blunted_swords')] });
  openArena(B, { practice: g.id, lesson, foe: o ? o.id : 0 }, `<span style="color:${TEAM_COL[0]}">${g.name}</span> <span class="dim">${$t('main.startPractice.against')}</span> <span style="color:#6fa4e6">${o ? o.name : $t('main.startPractice.his_partner_2')}</span> ${$t('main.startPractice.practice_with_blunted_swords')}`);
  if (lesson === 'fight') fight.coach = { result: '', time: 0 };
}
// The arena is opened on a fight that has been made. (more: what the screen keeps of this fight besides the fight
// itself, as whose bout it is and what is staked on it; head: the line over the sand that says who meets whom.)
function openArena(B, more, head) {
  fightBegin(B);
  fight = Object.assign({ bout: null, B, speed: fightSpeed(B), wager: 0, pay: 0, last: 0, raf: 0, keys: {} }, more);
  $('#arenaHead').innerHTML = head;
  $('#arena').hidden = false;
  if (ui.tutAim) renderTutor();
  paintSpeed(); paintOrders(); paintHand(); paintFightLog(); fitArena();
  drawBattle($('#arenaCanvas').getContext('2d'), B);
  fight.raf = requestAnimationFrame(fightLoop);
}

function startFight(boutId, tourneyBout) {
  const b = tourneyBout || G.bouts.find(x => x.id === +boutId);
  if (!b || b.done) return;
  const picks = tourneyBout ? [byId(G.tourney.entrant)].filter(Boolean) : (ui.picks[b.id] || []).map(byId).filter(g => g && boutFit(b, g));
  if (picks.length !== b.size) return;
  const wager = boutStake(b);
  const odds = winOdds(picks, boutEnemies(b));
  G.denarii -= wager;
  const side = b.houseId ? houseDef(b.houseId) : b.visitId ? visitorOf(b.visitId) : null;      // whose colours the other side wears
  const B = createBattle(picks, boutEnemies(b), { hands: !ui.watch, death: b.death, mercy: [mercyBonus(), 0], tier: b.final ? 4 : tier(), names: [$t('main.viewRivals.rows.your_ludus'), b.hunt ? $t('main.startFight.B.the_beasts') : b.house], hunt: !!b.hunt,
    foeCol: side && side.col, foeColD: side && side.colD });
  openArena(B, { bout: b, wager, pay: odds.pay, wkind: (ui.wkind || {})[b.id] || 'win' }, `<span style="color:${TEAM_COL[0]}">${$t('main.viewRivals.rows.your_ludus')}</span> <span class="dim">${$t('main.startFight.vs')}</span> <span style="color:${side ? side.col : '#6fa4e6'}">${b.house}</span>${b.death ? ` ${$t('main.startFight.to_the_death')}` : ''}`);
}
// A fight out in the province: every fit man you have, against whatever was waiting (wilds.js sets it up). A trial
// (F.trial) is one man's: the one who was named for it (F.solo), with blunted swords, so that nobody dies of it.
function startWildFight() {
  const F = G.field && G.field.fight;
  if (!F) return;
  const all = fieldParty(), picks = F.solo ? [all.find(g => g.id === F.solo) || all[0]].filter(Boolean) : all;
  if (!picks.length) { G.field.fight = null; return; }
  for (const e of F.foes) if (!e.name) e.name = e.beast ? $t('main.startWildFight.the_great_beast') : $t('main.startWildFight.their_leader');      // nobody goes into a fight without a name to be called by
  const B = createBattle(picks, F.foes, { hands: !ui.watch, wild: F.backdrop, hunt: !F.trial, blunt: !!F.trial, mercy: [mercyBonus(), 0], names: [$t('main.startWildFight.B.your_school'), F.title] });
  openArena(B, { wild: true }, `<span style="color:${TEAM_COL[0]}">${$t('main.startWildFight.B.your_school')}</span> <span class="dim">${$t('main.startPractice.against')}</span> <span style="color:#6fa4e6">${F.title}</span>`);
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
}

// What every fight that is to be shown begins with: how it is to be seen, and, where the player is fighting with his
// own hands, the man he fights as. That is the man he fought as last, if he is one of these (ui.meId), and otherwise
// the first of them. Nothing is asked before the first blow.
function fightBegin(B) {
  B.cutins = B.duo ? true : !ui.noCut;        // abilities are announced with a band across the screen (in a match, in both games alike: net.js)
  B.fatalities = !B.duo && !ui.noFatal;
  B.askAb = !B.duo;                           // (and when his own man's charge is full the fight stops and asks him which ability: combat.js. Not in a match, where both games would wait)
  if (B.hands && !B.duo) { const last = myMen(B).find(f => f.g.id === ui.meId); if (last) fightAs(B, last); }
  SFX.init(); SFX.play('horn'); SFX.music('arena');
}
// A fight the player has his hands in is not run faster than it is fought: the speeds above 1 are for watching.
const fightSpeed = B => B.hands ? Math.min(1, ui.fspeed || 1) : ui.fspeed || 1;
// The keys his hands are on, by where they are on the keyboard (so that they stay put whatever alphabet it is set to),
// and what each does. Anything not here is left to the fight's other keys (the handler near the end of this file).
const HAND_CODES = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };      // (he strikes and answers a blow or an ability with the mouse: its two buttons)
// His hands are in it just now: a man of his is up, the fight is running, and nothing is holding it.
const handsLive = () => !!(fight && !fight.finished && !fight.paused && fight.B.me && !fight.B.over && fight.B.intro <= 0 && !fight.B.take && !fight.B.pick && !fight.B.kill && !fight.B.fatal && $('#modal').hidden);
// The fight has stopped for him to choose an ability.
const picking = () => !!(fight && !fight.finished && !fight.paused && fight.B.pick && !fight.B.over && $('#modal').hidden);
// Let go of everything: the fight has stopped for something, or the window has lost the keyboard.
function handsOff() { if (fight) { fight.keys = {}; fight.drag = null; fight.ward = null; handUp(fight.B); } }
// The order buttons: greyed while your voice recovers, with the seconds left on them.
// The fight can move on between presses. Never confirm a different man's surrender.
function confirmOrder(kind, man = null) {
  const now = performance.now();
  if (fight.armed === kind && fight.armMan === man && now - fight.armT <= 3000) {
    fight.armed = null;
    return true;
  }
  fight.armed = kind; fight.armMan = man; fight.armT = now;
  SFX.ui('warn'); paintOrders();
  return false;
}
function paintOrders() {
  if (!fight) return;
  const B = fight.B;
  // the cloth and the skip cannot be taken back, so each is armed by one press and done by a second within three seconds
  const can = canOrder(B, 'yield'), worst = can ? clothFighter(B) : null;
  if (fight.armed && (B.over || performance.now() - fight.armT > 3000 || (fight.armed === 'yield' && fight.armMan !== worst))) fight.armed = null;
  const sig = [can, worst ? worst.g.id : 0, fight.armed || '', B.towel, B.over].join();
  if (sig !== fight.armSig) {
    fight.armSig = sig;
    const y = $('#ordYield'), sk = $('#skipBtn');
    y.textContent = fight.armed === 'yield' ? $t('main.paintOrders.sure_v', { v: worst ? $t('main.paintOrders.name_yields', { name: worst.g.name }) : $t('main.paintOrders.yield') }) : worst && B.fighters.filter(x => x.team === 0).length > 1 ? $t('main.paintOrders.cloth_name', { name: worst.g.name }) : $t('main.paintOrders.throw_in_the_cloth');
    y.classList.toggle('armed', fight.armed === 'yield');
    y.dataset.tip = B.death ? $t('main.paintOrders.there_is_no_yielding_in_a_bout') : B.towel ? $t('main.paintOrders.the_cloth_has_been_thrown_once') : B.over ? $t('main.paintOrders.it_is_over')
      : $t('main.paintOrders.throw_in_the_cloth_your_worst');
    sk.textContent = fight.armed === 'skip' ? $t('main.paintOrders.sure_skip_it') : $t('main.paintOrders.skip_to_result');
    sk.classList.toggle('armed', fight.armed === 'skip');
  }
  const take = B.take && !B.over ? myMen(B) : null;      // his man is out of it, and the fight waits to hear whom he fights on as
  const pick = B.pick && !out(B.pick) && !take ? B.pick : null;      // his charge is full, and the fight waits to hear which ability
  const state = [pick ? 'pick' + B.fighters.indexOf(pick) + '.' + (pick.target ? B.fighters.indexOf(pick.target) : -1) : '', take ? 'take' + take.map(f => B.fighters.indexOf(f)).join('.') : '', canOrder(B, 'yield'), B.hands, B.me ? B.fighters.indexOf(B.me) : -1, B.over, !!ui.noCut].join();
  if (state === fight.ordState) return;
  fight.ordState = state;
  $('#arenaBar').classList.toggle('settled', !!B.over);
  $('#ordYield').disabled = !canOrder(B, 'yield');
  $('#ordYield').style.display = B.hunt ? 'none' : '';
  $('#handsBtn').textContent = B.hands ? $t('main.paintOrders.you_fighting') : $t('main.paintOrders.you_watching');
  $('#handsBtn').classList.toggle('on', !!B.hands);
  $('#cutBtn').classList.toggle('on', !ui.noCut);
  $('#cutBtn').textContent = ui.noCut ? $t('main.paintOrders.cut_ins_off') : $t('main.paintOrders.cut_ins_on');
  paintSpeed();
  // what lies across the foot of the picture while the fight waits: his abilities to choose from, or the men he may fight on as
  const el = $('#arenaPick');
  el.hidden = !take && !pick;
  el.classList.toggle('choosing', !!pick);
  const face = f => `<canvas width="96" height="112" data-rface="${B.fighters.indexOf(f)}"></canvas>`;
  const health = f => `<i class="bar hp"><i style="width:${Math.round(clamp(f.hp / f.maxHp, 0, 1) * 100)}%"></i></i>`;
  const side = (f, foe) => {
      const st = [];
      if (f.stun > 0.3) st.push($t('main.paintOrders.side.stunned')); else if (f.reel > 0) st.push($t('main.paintOrders.side.reeling')); if (f.snare > 0) st.push($t('main.paintOrders.side.netted')); if (f.hamstrung) st.push($t('main.paintOrders.side.hamstrung')); if (f.armWound) st.push($t('main.paintOrders.side.arm_wounded'));
      if (f.bleed > 0) st.push($t('main.paintOrders.side.bleeding')); if (f.target && backToWall(B, f, f.target)) st.push($t('main.paintOrders.side.back_to_the_wall')); if (f.open > 0) st.push($t('main.paintOrders.side.exposed')); if (f.weakT > 0) st.push($t('main.paintOrders.side.weakened')); if (f.buff) st.push($t('main.paintOrders.side.roused')); if (f.state === 'windup') st.push($t('main.paintOrders.side.winding_up'));
      return `<div class="pside${foe ? ' foe' : ''}">${face(f)}<div><b>${f.g.beast ? f.c.name : f.g.name}</b> ${f.g.beast ? '' : styleMark(f.g)}
        <small>${st.join(' · ') || (foe ? $t('main.paintOrders.side.his_mark') : $t('main.paintOrders.side.is_charged'))}</small>
        <span class="pickhp">${health(f)} ${Math.max(0, Math.round(f.hp))}/${f.maxHp}</span></div></div>`;
  };
  // His charge is full: his abilities, a card each, with what there is to say for and against each right now and
  // roughly what it would do to the man he faces; whom he faces, to change; and the choice of holding it.
  if (pick) {
    const tg = pick.target && !out(pick.target) ? pick.target : null, edge = tg ? styleEdge(pick.style, tg.style) : 1;
    const reads = pick.abl.map(a => abilityRead(B, pick, a)), bestI = reads.reduce((b, r, i) => r.score > reads[b].score ? i : b, 0);
    const foes = liveFoes(B, pick);
    const card = (a, i) => {
      const r = reads[i], sug = i === bestI && pick.abl.length > 1;
      return `<button data-act="abpick" data-v="${i}" class="${sug ? 'sug' : ''}" aria-describedby="moveDetail${i}" style="--sk:${a.skill ? STYLE_COL[a.skill] : '#e0aa3e'}">
        <span class="key">${i + 1}</span><b>${a.skill ? ic(a.skill) : ''}${a.name}</b>
        <span class="moveEffect">${sug ? `<span class="rib">${$t('main.paintOrders.card.suggested')}</span>` : ''}
        ${r.dmg ? $t('main.paintOrders.card.about_dmg_damage', { dmg: r.dmg }) : abilityTags(a, pick.g).slice(0, 2).join(' · ')}</span></button>`;
    };
    const detail = (a, i) => {
      const n = pick.used && pick.used[a.name];
      return `<div id="moveDetail${i}"><strong>${a.name}</strong> · ${a.desc}
        ${abilityTags(a, pick.g).join(' · ')}
        ${reads[i].notes.map(([t, good]) => `<span class="note ${good ? 'good' : 'bad'}">${good ? '&#9650;' : '&#9660;'} ${t}</span>`).join(' ')}
        ${n ? $t('main.paintOrders.card.used_v', { v: n === 1 ? $t('main.paintOrders.card.once') : n + ' times' }) : ''}</div>`;
    };
    const chips = foes.length < 2 ? '' : foes.map(o => { const nm = o.g.beast ? $t('main.paintOrders.the_name', { name: o.c.name.toLowerCase() }) : o.g.name, e = styleEdge(pick.style, o.style);
      return `<button class="tchip ${o === tg ? 'on' : ''}" aria-pressed="${o === tg}" data-act="abtarget" data-v="${B.fighters.indexOf(o)}"${tip(`${nm}: ${Math.max(0, Math.round(o.hp))} of ${o.maxHp} health.${o === tg ? $t('main.paintOrders.chips.the_ability_will_be_used_on_him') : $t('main.paintOrders.chips.click_to_face_him')}`)}>${o.g.beast ? '' : styleMark(o.g)}<b>${nm}</b>${health(o)}<span class="num">${Math.max(0, Math.round(o.hp))}/${o.maxHp}</span>${e > 1 ? '<em class="good">&#9650;</em>' : e < 1 ? '<em class="bad">&#9660;</em>' : ''}</button>`; }).join('');
    el.innerHTML = `<div class="phead">${side(pick)}<div class="pmid">${$t('main.paintOrders.choose_v', { v: tg ? (edge > 1 ? `<span class="good">${$t('main.paintOrders.his_style_gives_way_to_yours')}</span>` : edge < 1 ? `<span class="bad">${$t('main.paintOrders.his_style_beats_yours')}</span>` : `<span>${$t('main.paintOrders.neither_style_has_the_edge')}</span>`) : `<span>${$t('main.paintOrders.no_one_in_front_of_him')}</span>` })}</div>${tg ? side(tg, true) : '<div class="pside foe"></div>'}</div>
      ${chips ? `<div class="ptargets">${$t('main.paintOrders.use_it_on_chips', { chips })}</div>` : ''}
      <div class="moveDetails">${pick.abl.map(detail).join('')}</div>
      <div class="abrow">${pick.abl.map(card).join('')}</div>
      <div class="pfoot"><span>${$t('main.paintOrders.the_fight_waits_for_you_keys_1', { length: pick.abl.length, v: foes.length > 1 ? ` ${$t('main.paintOrders.tab_or_a_click_on_a_foe_changes')}` : '' })}</span>
        <button class="mini" data-act="abhold"${tip($t('main.paintOrders.hold_the_charge_he_fights_on'))}>${$t('main.paintOrders.hold_it_q')}</button></div>`;
    const cards = Array.from(el.querySelectorAll('.abrow button')), details = el.querySelector('.moveDetails').children;
    const preview = i => cards.forEach((button, j) => {
      button.classList.toggle('preview', i === j);
      details[j].style.visibility = i === j ? 'visible' : 'hidden';
    });
    let armed = null;
    cards.forEach((button, i) => {
      button.onfocus = () => preview(i);
      button.onpointerenter = e => { if (e.pointerType === 'mouse') preview(i); };
      button.onclick = e => {
        // Touch has no hover. The first tap reads the move, the second commits it.
        if (e.pointerType === 'touch' && armed !== i) {
          e.stopPropagation(); armed = i; preview(i);
          el.querySelector('.pfoot span').textContent = $t('main.paintOrders.tap_again');
        }
      };
    });
    preview(bestI);
    paintResultFaces();
  }
  // His man is out of it (or he has only now put his hands in), and more than one of his is still standing: whom he
  // fights as. The fight waits for it. (With one man left it is that man, unasked: stepBattle.)
  if (take) {
    el.innerHTML = `<div class="ptake">${$t('main.paintOrders.v_the_fight_waits_for_you_click', { v: B.fell ? $t('main.paintOrders.who_do_you_fight_on_as') : $t('main.paintOrders.who_do_you_fight_as') })}</div>
      <div class="pmen">${take.map((m, i) => `<button class="pman" data-act="fme" data-v="${B.fighters.indexOf(m)}"${tip($t('main.paintOrders.fight_on_as_name_from_where_he', { name: m.g.name }))}><span class="key">${i < 9 ? i + 1 : ''}</span>${face(m)}<span>${$t('main.paintOrders.name_v_max_of_maxhp_health_v2', { name: m.g.name, v: CLASSES[m.g.cls] ? CLASSES[m.g.cls].name : '', max: Math.max(0, Math.round(m.hp)), maxHp: m.maxHp, v2: m.charge >= 100 ? $t('main.paintOrders.charged') : '' })}${health(m)}</span></button>`).join('')}</div>
      <div class="pfoot"><span>${$t('main.paintOrders.he_takes_it_up_where_he_stands')}</span>
        <button class="mini" data-act="fme" data-v="watch"${tip($t('main.paintOrders.every_man_of_yours_fights_for'))}>${$t('main.paintOrders.let_them_fight_for_themselves')}</button></div>`;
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
  const B = fight.B, show = !!B.hands && B.intro <= 0 && !B.over;
  if (el.hidden === show) { el.hidden = !show; fight.handSig = fight.faceSig = ''; fitArena(); }
  if (!show) return;
  const f = B.me && !out(B.me) ? B.me : null, nm = q => q.g.beast ? $t('main.paintHand.nm.the_name', { name: q.c.name.toLowerCase() }) : q.g.name;
  if (!el.firstChild) el.innerHTML = '<div class="hme"></div><div class="hface"></div><div class="hkeys"></div>';
  const sig = [f ? B.fighters.indexOf(f) : -1, f ? f.abl.map(a => a.id).join('.') : '', !!B.take].join();
  if (sig !== fight.handSig) {
    fight.handSig = sig;
    el.querySelector('.hme').innerHTML = !f ? `<span class="gl">${B.take ? $t('main.paintHand.choose_your_man') : $t('main.paintHand.no_man_of_yours_to_fight_as')}</span>`
      : '';
    el.querySelector('.hkeys').innerHTML = B.duo ? `${$t('main.paintHand.w_a_s_d_move_click_strike_drag_2')}`      // (a match: there is no dome, and nothing stops for an ability: net.js)
      : `${$t('main.paintHand.w_a_s_d_move_click_strike_drag')}`;
  }
  const t = f && f.target && !out(f.target) ? f.target : null;
  const swap = maySwap(B) ? myMen(B).filter(m => m !== f) : [];
  const fsig = [swap.map(m => B.fighters.indexOf(m)).join('.'), f ? 1 : 0, t ? B.fighters.indexOf(t) : -1, !!(f && t && f.lock === t)].join();
  if (fsig !== fight.faceSig) {
    fight.faceSig = fsig;
    el.querySelector('.hface').innerHTML = !f ? '' : `${swap.length ? `${$t('main.paintHand.or_fight_as_join', { join: swap.map(m => `<button class="mini" data-act="fme" data-v="${B.fighters.indexOf(m)}"${tip($t('main.paintHand.fight_as_name_instead_only_for', { name: m.g.name }))}>${m.g.name}</button>`).join('') })}` : ''}<span class="gl">${t && f.lock === t ? $t('main.paintHand.set_on') : $t('main.paintHand.faces')}</span><b>${t ? nm(t) : $t('main.paintHand.no_one')}</b>`;
  }
}
// Use the same time, team colours and navigation on the sand and in the report.
function fightLogHtml(lines) {
  const tm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  return lines.map(l => `<div class="ll t${l.team} k-${l.kind}"><span class="tm">${tm(l.t)}</span><span>${l.str}</span></div>`).join('') || `<div class="dim">${$t('main.fightLogHtml.nothing_yet')}</div>`;
}
function fightLogPanel(B, live) {
  const title = live ? $t('main.paintFightLog.the_fight_so_far') : $t('main.report.log');
  return `<div class="battlelog">
    <div class="lh"><strong>${title}</strong>
      <button class="mini" data-act="logjump" data-v="first">${$t('main.report.start')}</button>
      <button class="mini" data-act="logjump" data-v="last">${$t('main.report.latest')}</button>
      ${live ? `<button class="mini" data-act="flog" aria-label="${$t('main.helpModal.close')}">&times;</button>` : ''}</div>
    <div class="lb" tabindex="0" role="region" aria-label="${title}">${fightLogHtml(B.log)}</div></div>`;
}
function paintFightLog() {
  const el = $('#arenaLog'), open = !!(fight && !fight.finished && ui.flog);
  if (el.hidden === open) {
    $('#logBtn').classList.toggle('on', open);
    $('#logBtn').setAttribute('aria-pressed', String(open));
    el.hidden = !open;
  }
  if (!open) return;
  const B = fight.B, n = B.log.length;
  if (fight.logCount === n) return;
  // Only append new lines. A reader who went back keeps both the scroll position and keyboard focus.
  if (fight.logCount == null || n < fight.logCount) {
    el.innerHTML = fightLogPanel(B, true);
    const list = el.querySelector('.lb');
    list.scrollTop = list.scrollHeight;
  } else {
    const list = el.querySelector('.lb'), following = list.scrollTop + list.clientHeight >= list.scrollHeight - 12;
    if (!fight.logCount) list.innerHTML = '';
    list.insertAdjacentHTML('beforeend', fightLogHtml(B.log.slice(fight.logCount)));
    if (following) list.scrollTop = list.scrollHeight;
  }
  fight.logCount = n;
}
function paintSpeed() {
  $('#muteBtn').textContent = SFX.muted ? $t('main.paintSpeed.sound_off') : $t('main.paintSpeed.sound_on');
  $('#muteBtn').classList.toggle('off', !!SFX.muted);
}
// Only the guided bout gives extra time, and only until the player turns a blow.
// The fight itself still judges the player's drag against the incoming swipe.
function blockLesson(f, dt) {
  const c = f.coach, B = f.B, el = $('#arenaCoach');
  if (!B.hands || !B.me || B.over) { c.blow = null; c.time = 0; el.hidden = true; return; }
  if (f.paused) return;
  const M = B.moment;
  if (c.blow && c.blow !== M) {
    blockResult(c, c.blow.blows[0].met ? 'blocked' : c.blow.said ? 'wrong' : 'late');
    c.blow = null;
  }
  if (M && M.mine && !M.said && c.blow !== M && c.result !== 'blocked') {
    c.blow = M;
    M.left = M.dur = 4;
    const from = M.blows[0].from;
    const way = [
      $t('main.blockLesson.way.drag_right'), $t('main.blockLesson.way.drag_up_and_right'), $t('main.blockLesson.way.drag_up'), $t('main.blockLesson.way.drag_up_and_left'),
      $t('main.blockLesson.way.drag_left'), $t('main.blockLesson.way.drag_down_and_left'), $t('main.blockLesson.way.drag_down'), $t('main.blockLesson.way.drag_down_and_right')
    ][Math.round(from / 45) % 8];
    el.classList.remove('turned');
    el.innerHTML = `<i aria-hidden="true" style="transform:rotate(${-from}deg)"></i><div>${$t('main.blockLesson.way_hold_the_right_mouse_button', { way })}</div>`;
  }
  if (c.blow) el.style.setProperty('--time', M.left / M.dur);
  else if (c.time > 0 && !B.pick) c.time -= dt;
  el.classList.toggle('incoming', !!c.blow);
  el.hidden = !!B.pick || (!c.blow && c.time <= 0);
}

function blockResult(c, result) {
  c.result = result; c.time = 2;
  const el = $('#arenaCoach');
  el.classList.toggle('turned', result === 'blocked');
  el.innerHTML = `<div>${blockFeedback(result)}</div>`;
}

function blockFeedback(result) {
  if (result === 'blocked') return $t('main.blockFeedback.blocked_click_to_strike_back_the');
  if (result === 'early') return $t('main.blockFeedback.too_early_wait_for_the_red_line');
  if (result === 'wrong') return $t('main.blockFeedback.wrong_direction_drag_toward_the');
  if (result === 'late') return $t('main.blockFeedback.time_ran_out_drag_as_soon_as_the');
  return $t('main.blockFeedback.try_a_block_when_the_red_line');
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
  if (f.net) {                                // a match: the fight goes at the pace of both games, and waits for nobody's window (net.js)
    f.paused = false; f.speed = 1;
    if (f.net.match) netFrame(f.net.match, dt);
    if (!f.net.match || f.net.match.off || netDone(f.net.match)) { finishFight(); return; }
  } else if (!f.paused) for (let i = 0; i < Math.max(1, f.speed); i++) stepBattle(f.B, f.speed < 1 ? dt * f.speed : dt);
  // Whoever the mouse is resting on (f.under). He gets a card saying what he is, except while the player's hands are
  // in the fight and it is running: then the mouse is for striking with, and a card would lie across the sand.
  { const V = f.B.view || { z: 1, ox: 0, oy: 0 }; f.hover = f.mouse ? { x: (f.mouse.u * 1280 - V.ox) / (WORLD * V.z), y: (f.mouse.v * 720 - V.oy) / (WORLD * V.z) } : null; }
  f.under = f.hover ? f.B.fighters.filter(q => Math.abs(q.x - f.hover.x) < 9 && f.hover.y > q.y - (out(q) ? 8 : 24) && f.hover.y < q.y + 4).sort((a, b) => (out(a) - out(b)) || Math.abs(a.x - f.hover.x) - Math.abs(b.x - f.hover.x))[0] || null : null;
  f.B.inspect = handsLive() ? null : f.under;
  for (const s of f.B.snd) SFX.play(s[0], s[1], s[2], s[3]);
  if (f.B.pick && f.askedOf !== f.B.pick) SFX.play('ready');          // the fight has stopped for his man: a call to say so
  f.askedOf = f.B.pick || null;
  SFX.hold(!!(f.B.take || f.B.pick || f.paused) && !f.B.over);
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
  if (f.coach) blockLesson(f, dt);
  paintOrders(); paintHand(); paintFightLog();
  drawBattle($('#arenaCanvas').getContext('2d'), f.B);
  if (f.B.over && f.B.outro > f.B.outroEnd) { finishFight(); return; }
  f.raf = requestAnimationFrame(fightLoop);
}
// After a fight: what each man gave, took and used.
// A match is over (net.js): its word is said in its own window, over the arena, and nothing comes of it here but a
// line in the record. One called off is over at once, wherever it had got to.
function netFinish(f) {
  const S = f.net, M = S.match, B = f.B, won = !!M && !M.off && B.winner === S.side;
  $('#arenaPick').hidden = true; $('#arenaLog').hidden = true; $('#arenaHand').hidden = true;
  SFX.quiet();
  if (M && !M.off) { SFX.play(won ? 'victory' : 'defeat'); log($t('main.netFinish.a_match_with_house_v_v2_v3_with', { house: S.them.house, v: S.me.g ? S.me.g.name : '', v2: won ? $t('main.netFinish.has_the_better_of') : $t('main.netFinish.is_put_down_by'), v3: S.them.g ? S.them.g.name : '' })); }
  SFX.music(null);
  netOver(S);
  while (modalQueue.length) closeModal();
  showModal(netModal());
}
// What is shown when a fight is done: the word of it and how it went, what it paid, each of your men with how he came
// out of it and what he did, the other side more briefly, and then whatever followed from it.
function fightReport(B, after = '') {
  const top = Math.max(1, ...B.fighters.map(f => f.dmgDealt)), mine = B.fighters.filter(f => f.team === 0);
  const foes = B.fighters.filter(f => f.team === 1).sort((a, b) => b.dmgDealt - a.dmgDealt);
  const best = mine.length > 1 ? mine.slice().sort((a, b) => b.dmgDealt - a.dmgDealt)[0] : null;
  const state = f => {
    const g = f.g;
    if (f.fate === 'dead') return [$t('main.report.dead'), 'red'];
    if (f.team === 1) return out(f) ? [f.yielded ? $t('main.fightReport.state.yielded') : $t('main.fightReport.state.down_spared'), ''] : [$t('main.viewRivals.standing'), ''];
    const days = g.injury > 0 ? ` &middot; ${g.injury === 1 ? $t('main.report.week') : $t('main.report.weeks', { n: g.injury })}` : '';
    if (f.fate) return [(f.yielded || f.hp > 0 ? $t('main.fightReport.state.yielded') : B.blunt ? $t('main.fightReport.state.put_down') : $t('main.fightReport.state.carried_off')) + days, 'red'];
    return g.injury > 0 ? [$t('main.fightReport.state.wounded') + days, 'red'] : [$t('main.fightReport.state.unhurt'), 'ok'];
  };
  const used = f => Object.entries(f.used).map(([n, c]) => `<span class="chip">${n}${c > 1 ? ' &times;' + c : ''}</span>`).join('');
  const card = f => {
    const [word, cls] = state(f), g = f.g, dead = f.fate === 'dead';
    const home = !f.team && !B.blunt && !dead, moves = used(f);
    const hp = dead ? 0 : Math.max(0, Math.round(home ? g.hp : f.hp)), full = home ? maxHp(g) : f.maxHp;
    const health = home
      ? $t('main.fightReport.man.health_after_the_fight_hp_of', { hp, maxHp: full })
      : dead ? $t('main.fightReport.man.he_did_not_leave_the_sand') : $t('main.report.health');
    return `<div class="resman${dead ? ' dead' : ''}">
      <canvas width="96" height="112" data-rface="${B.fighters.indexOf(f)}"></canvas>
      <div class="who"><b>${g.beast ? f.c.name : g.name}</b>${g.beast ? '' : `<small>${f.c.name}</small>`}
        ${f === best && f.dmgDealt > 0 ? `<span class="chip gold">${$t('main.fightReport.man.best_of_yours')}</span>` : ''}<span class="fate ${cls}">${word}</span></div>
      <div class="reshealth"${tip(health)}><i class="bar hp"><i style="width:${100 * clamp(hp / full, 0, 1)}%"></i></i><span class="num">${hp}/${full}</span></div>
      <div class="nums">${$t('main.fightReport.man.dmgdealt_dealt_dmgtaken_taken_v', { dmgDealt: Math.round(f.dmgDealt), dmgTaken: Math.round(f.dmgTaken), v: f.best ? Math.round(f.best) : '&ndash;' })}</div>
      <div class="bar dealt"><i style="width:${Math.round(f.dmgDealt / top * 100)}%"></i></div>
      ${moves ? `<div class="used">${moves}</div>` : ''}</div>`;
  };
  const team = (men, label) => `<section class="reportteam"><h3>${label} <span class="num">${men.length}</span></h3>${men.map(card).join('')}</section>`;
  return `<div class="reportgrid">
    <div class="reportmen">${team(mine, $t('main.booking.your_side'))}${team(foes, $t('main.booking.opposition'))}</div>
    <div class="reportnotes">${after}${fightLogPanel(B, false)}</div></div>`;
}
// The head of that screen, and the tiles of what it paid.
function resultHead(B, win, title, tiles) {
  const secs = Math.round(B.time), how = B.endWord ? B.endWord[0] + B.endWord.slice(1).toLowerCase() : '';
  return `<div class="verdict ${win ? 'won' : 'lost'}">${titleCrest()}<div><h2>${title}</h2>
      <p>${[how, $t('main.resultHead.v_padstart_on_the_v2', { v: Math.floor(secs / 60), padStart: String(secs % 60).padStart(2, '0'), v2: B.wild ? $t('main.resultHead.field') : $t('main.resultHead.sand') })].filter(Boolean).join(' &middot; ')}</p></div></div>
    <div class="restiles">${tiles.map(([k, v, note, cls]) => `<div class="${cls || ''}"><span>${k}</span><b class="num">${v}</b>${note ? `<small>${note}</small>` : ''}</div>`).join('')}</div>`;
}
function paintResultFaces() {
  if (typeof fight === 'undefined' || !fight || !fight.B) return;
  document.querySelectorAll('[data-rface]').forEach(cv => { const f = fight.B.fighters[+cv.dataset.rface]; if (f) drawPortrait(cv, f.g, f.team, fight.B.col[f.team], fight.B.colD[f.team]); });
}

function finishFight() {
  const f = fight;
  if (!f || f.finished) return;
  f.finished = true;
  $('#arenaCoach').hidden = true;
  cancelAnimationFrame(f.raf);
  if (f.net) { netFinish(f); return; }
  const hands = !!f.B.hands;
  setHands(f.B, false); f.B.cutins = f.B.fatalities = false;             // nobody's hands are in it, and nothing is announced, while the rest is played out unseen
  $('#arenaPick').hidden = true; $('#arenaLog').hidden = true; $('#arenaHand').hidden = true;
  let guard = 0;
  while ((!f.B.over || f.B.outro <= f.B.outroEnd) && guard++ < 20000) stepBattle(f.B, 1 / 30);
  f.B.snd.length = 0; SFX.quiet();
  drawBattle($('#arenaCanvas').getContext('2d'), f.B);
  const B = f.B, mine = B.fighters.filter(x => x.team === 0), foes = B.fighters.filter(x => x.team === 1), stood = !G.ruin;
  const fought = (kind, won, more) => playtestSaw('fight ended', Object.assign({ kind, won, how: f.skipped ? 'skipped' : hands ? 'fought' : 'watched', men: mine.length, dead: mine.filter(x => x.fate === 'dead').length, types: mine.map(x => x.g.cls || 'beast').join(' ') }, more));
  const standing = [$t('main.finishFight.standing.length_of_length2', { length: mine.filter(x => !out(x)).length, length2: mine.length }), mine.some(x => x.fate === 'dead') ? $t('main.finishFight.standing.length_dead', { length: mine.filter(x => x.fate === 'dead').length }) : $t('main.finishFight.standing.none_lost'), mine.some(x => x.fate === 'dead') ? 'bad' : ''];
  // What followed is read on the sheet without scrolling, so lines of one kind are told as one: everyone the crowd
  // spared, everyone slain, and every deed entered in the annals. The first of each kind keeps its place in the order.
  const told = lines => { const out = [], at = {}, list = a => a.length < 2 ? a[0] : $t('main.finishFight.told.join_and_a', { join: a.slice(0, -1).join(', '), a: a[a.length - 1] });
    const kinds = [[/^<span class="dim">The crowd spares (.+)\.<\/span>$/, n => `<span class="dim">${$t('main.finishFight.told.the_crowd_spares_list', { list: list(n) })}</span>`], [/^<span class="dim">(.+) is slain\.<\/span>$/, n => `<span class="dim">${$t('main.finishFight.told.list_v_slain', { list: list(n.map((x, i) => i ? x.replace(/^The /, 'the ') : x)), v: n.length > 1 ? $t('main.contractCard.are') : $t('main.contractCard.is') })}</span>`],
      [/^<span class="gold">A deed for the annals: (<b>.+<\/b>)\.<\/span>$/, n => `<span class="gold">${$t('main.finishFight.told.v_for_the_annals_list', { v: n.length > 1 ? $t('main.viewChronicle.deeds') : $t('main.finishFight.told.a_deed'), list: list(n) })}</span>`]];
    for (const l of lines) { const k = kinds.findIndex(([re]) => re.test(l)); if (k < 0) { out.push(l); continue; } const m = kinds[k][0].exec(l)[1]; if (at[k] === undefined) { at[k] = out.length; out.push([m]); } else out[at[k]].push(m); }
    return out.map((l, i) => Array.isArray(l) ? kinds[Object.keys(at).find(k => at[k] === i)][1](l) : l); };
  const then = raw => { const lines = told(raw || []); return lines.length ? `<div class="resthen"><h3>${$t('main.finishFight.then.what_followed')}</h3><ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul></div>` : ''; };
  if (f.practice) {                           // blunted swords in his own yard: it comes to nothing, and the sheet says so
    const me = B.meWas || (f.lesson && mine[0]), won = B.winner === 0;
    if (f.lesson) { G.tut.step = TUT.train; save(); }
    SFX.play(won ? 'victory' : 'defeat'); SFX.music(null); fought('practice', won);
    const pupil = me || mine[0], setup = pupil.abl.find(a => setsUp(pupil, a));
    const block = f.coach && (f.coach.result === 'blocked' ? $t('main.finishFight.block.you_blocked_an_attack_in_the') : blockFeedback(f.coach.result));
    const advice = setup ? $t('main.finishFight.combo', { first: setup.name, next: setsUp(pupil, setup).ab.name }) : '';
    const defence = [
      [$t('main.report.dodged'), pupil.dodges || 0],
      [$t('main.report.blocked'), pupil.turned || 0],
      [$t('main.finishFight.abilities_answered'), pupil.answers || 0]];
    const coaching = `<div class="resthen"><h3>${$t('main.finishFight.defence')}</h3>
      ${defence.map(([key, value]) => `<div class="defrow"><span>${key}</span><b class="num">${value}</b></div>`).join('')}
      ${block ? `<p class="nextMove">${block}</p>` : ''}
      ${advice ? `<p class="nextMove">${advice}</p>` : ''}
      <p class="dim">${$t('main.finishFight.blunted_swords_in_your_own_yard')}</p></div>`;
    showModal(`<div class="res practiceReport">${resultHead(B, won, won ? $t('main.finishFight.he_has_the_better_of_it', { name: pupil.g.name }) : $t('main.finishFight.he_is_put_down', { name: pupil.g.name }), [
        [$t('main.finishFight.damage_dealt'), Math.round(pupil.dmgDealt)],
        [$t('main.finishFight.damage_taken'), Math.round(pupil.dmgTaken)],
        [$t('combat.drawOutro.stats.best_blow'), Math.round(pupil.best || 0)]])}
      ${fightReport(B, coaching)}
      <div class="row">${f.lesson ? `<div class="tutnext">${tutorialHeading(TUT.train)}</div><button data-act="practice" data-v="${f.practice}" data-w="retry">${$t('main.finishFight.practise_blocking')}</button><button class="primary" data-act="leavearena">${$t('main.finishFight.choose_training')}</button>` : `<button data-act="practice" data-v="${f.practice}">${$t('main.finishFight.again')}</button><button class="primary" data-act="leavearena">${$t('main.finishFight.back_to_the_ludus')}</button>`}</div></div>`);
    return;
  }
  if (f.wild) {
    // Whatever goes wrong in the reckoning, the player is never left looking at the last frame of a fight with no way on.
    let w;
    try { w = applyWildResult(B); }
    catch (err) {
      console.error(err);
      if (G.field) G.field.fight = null;
      w = { win: B.winner === 0, lines: [`<span class="dim">${$t('main.finishFight.lines.something_went_wrong_working_out')}</span>`] };
      try { save(); } catch (e2) { /* nothing more to be done */ }
    }
    SFX.play(w.win ? 'victory' : 'defeat'); SFX.music(null); fought('province', w.win); if (stood && G.ruin) playtestSaw('school fell', { why: G.ruin.why });
    showModal(`<div class="res">${resultHead(B, w.win, w.win ? $t('main.finishFight.the_field_is_yours') : $t('main.finishFight.driven_off'), [
        [$t('main.finishFight.yours_standing'), standing[0], standing[1], standing[2]],
        [$t('main.finishFight.foes_felled'), $t('main.finishFight.standing.length_of_length2', { length: foes.filter(out).length, length2: foes.length }), $t('main.finishFight.standing.length_dead', { length: foes.filter(x => x.fate === 'dead').length })]])}
      ${fightReport(B, then(w.lines))}
      <div class="row"><button class="primary" data-act="leavearena">${$t('main.finishFight.back_to_the_column')}</button></div></div>`);
    return;
  }
  const r = applyBoutResult(f.bout, B, f.wager, f.pay, f.wkind);
  if (ui.bsel === f.bout.id) {
    const next = G.bouts.find(b => !b.done);
    if (next) ui.bsel = next.id;
  }
  fought(f.bout.death ? $t('main.finishFight.to_the_death') : f.bout.hunt ? 'hunt' : 'bout', r.win, { purse: r.purse, wager: r.wager, paid: r.wagerGain || 0 });
  SFX.play(r.win ? 'victory' : 'defeat'); SFX.music(null);          // the fanfare has the floor
  const mood = r.avgExc > 0.55 ? [$t('main.finishFight.mood.roaring'), $t('main.finishFight.mood.on_its_feet')] : r.avgExc > 0.3 ? [$t('main.finishFight.mood.pleased'), $t('main.finishFight.mood.a_good_showing')] : [$t('main.finishFight.mood.restless'), $t('main.finishFight.mood.it_wanted_more')];
  const tiles = [[$t('main.savesModal.purse'), r.purse ? `+${r.purse}` : '0', r.purse ? $t('main.viewChronicle.denarii') : $t('main.finishFight.tiles.you_leave_with_nothing'), r.purse ? $t('main.finishFight.tiles.gold') : '']];
  if (r.wager) tiles.push([$t('main.boutCard.wager'), r.wagerGain ? `+${r.wagerGain}` : `&minus;${r.wager}`, r.wagerGain ? $t('main.finishFight.it_pays') : r.win ? $t('main.finishFight.lost_not_name', { name: WAGER_KINDS[r.kind].name.toLowerCase() }) : $t('main.finishFight.lost'), r.wagerGain ? $t('main.finishFight.tiles.gold') : $t('main.finishFight.bad')]);
  tiles.push([$t('main.finishFight.fame'), r.fameGain ? `+${r.fameGain}` : '0', r.fameGain ? $t('main.finishFight.for_the_school') : $t('main.finishFight.none_for_losing')]);
  tiles.push([$t('main.PERK_KIND.showy.the_crowd'), mood[0], `<i class="meter"><i style="width:${Math.round(clamp(r.avgExc, 0, 1) * 100)}%"></i></i>${mood[1]}`]);
  if (mine.length > 1) tiles.push([$t('main.finishFight.yours_standing'), standing[0], standing[1], standing[2]]);
  showModal(`<div class="res">${resultHead(B, r.win, r.win ? $t('main.finishFight.victory') : $t('main.finishFight.defeat'), tiles)}
    ${B.decision ? `<p class="dim">${$t('main.finishFight.the_fight_dragged_on_and_the')}</p>` : ''}
    ${fightReport(B, then(r.lines))}
    <div class="row"><button class="primary" data-act="leavearena">${$t('main.finishFight.return_to_the_ludus')}</button></div></div>`);
}

// ---------- actions ----------

const ACTIONS = {
  village(v, w, el, e) { const k = villagePick(el, e); if (k) villageWalkTo(k); },
  yardlabels() {
    ui.yardLabels = !ui.yardLabels;
    try { localStorage.setItem('ludus-magnus-yard-labels', ui.yardLabels ? '1' : '0'); } catch (e) { /* this session only */ }
    renderTabs();
    const b = $('#yardOut [data-act=yardlabels]'); if (b) b.focus({ preventScroll: true });
  },
  yard(v, w, el, e) {                       // click a fighter to open his dossier, a building to go to its screen
    if (ui.tab === 'ludus' && typeof yardKick === 'function') { const p = scenePoint(el, e); if (yardKick(p.x, p.y)) return; }      // a hen of the school's: he goes over and kicks it, and nothing else
    const h = typeof yardPick === 'function' ? yardPick(el, e) : null;
    // nothing there to click, or only the open ground of the yard: you walk to the spot, if you are in the place
    if (!h || h.low) { const p = typeof scenePoint === 'function' ? scenePoint(el, e) : null; if (p && typeof sceneWalk === 'function' && sceneWalk(ui.tab, p.x, p.y)) { SFX.ui('tick'); return; } if (!h) return; }
    if (h.house) { SFX.ui('scroll'); ACTIONS.rowsel('hsel', h.house); return; }      // the shield on the tavern wall selects that house
    if (h.tavern) { ACTIONS[h.tavern === 'dice' ? 'tdice' : 'tbook'](); return; }                    // the dicers' corner, and the man with the book
    if (h.offer) { ui.cside = 'offers'; ui.csel = h.offer; SFX.ui('scroll'); render(); const row = document.querySelector('#view .lrow.sel'); if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' }); return; }      // a tablet on the board of work: that offer is the one read
    if (h.fighter) { ui.sel = h.fighter; ui.school = false; ui.schoolNext = false; villageWalkTo('ludus'); }
    else if (h.school) { if (ui.tab === 'ludus') ui.school = true; else ui.schoolNext = true; villageWalkTo('ludus'); }      // the school's own walls are seen to at the school
    else villageWalkTo(h.tab);       // he walks there; nothing opens until he arrives
    render();
  },
  activity(v, w, el) {
    const g = byId(v), t = G.tut;
    if (!g || el.classList.contains('off')) return;
    if (t.on && t.step === TUT.train && t.id === g.id && STATS.includes(w)) {
      t.step = TUT.games; ui.dtab = 'stats';
    }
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
  sel(v) {
    ui.sel = +v;
    const t = G.tut, g = byId(v);
    if (t.on && t.step <= TUT.practice && g && canTrainHere(g)) {
      t.id = g.id; t.step = TUT.practice; ui.dtab = 'orders'; keepGame();
    }
    render();
  },
  close() { closeModal(); checkEnd(); if (typeof cineFirst === 'function') cineFirst(); },      // (a notice gone: if the school's fame has just brought the Emperor's summons, that is shown now. intro.js)
  endday() {
    if (G.over) { checkEnd(); return; }
    const open = G.bouts ? G.bouts.filter(b => !b.done).length : 0;
    if (open && G.roster.some(canFight) && !ui.confirmSkip) {      // asked every time: to stay is not to have been asked (forceend is the answer that ends it)
      showModal(`<div class="leavegames"><h2>${campSign('swords')}${$t('main.ACTIONS.endday.leave_the_games')}</h2><p>${$t('main.ACTIONS.endday.there_v_to_be_fought_this_week', { v: open === 1 ? $t('main.ACTIONS.endday.is_still_a_bout') : $t('main.ACTIONS.endday.are_still_open_bouts', { open }) })}</p>
        <div class="row"><button data-act="close">${$t('main.ACTIONS.endday.stay')}</button><button class="primary" data-act="forceend">${$t('main.ACTIONS.endday.end_the_week')}</button></div></div>`);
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
    const pe = G.pendingEvent, E = pe && EVENTS[pe.id], option = E && E.opts[+v];
    if (!option || (option.ok && !option.ok(pe.c))) return;
    if (typeof roomWalks === 'function' && roomWalks(+v)) return;      // (in the room of a place he walks over to an opening before he takes it: rooms.js)
    const inLand = typeof landShows === 'function' && landShows(pe);      // answered beside the picture of a place, not in a window
    if (!inLand && !modalQueue[0]?.includes('data-act="evopt"')) return;      // the next question may still be behind a reply
    if (inLand && landOn().told) return;
    const room = inLand && roomOn();
    const before = eventSnap(), answer = option.label(pe.c);
    const res = option.run(pe.c);
    if (G.field && G.field.fight) { G.pendingEvent = null; save(); if (!inLand) closeModal(); startWildFight(); return; }       // it has come to blows
    log(`${E.title}: ${res}`);
    const title = E.title;
    G.pendingEvent = null; nextEvent(); save();
    if (inLand) {
      landTold(title, res, eventDiff(before), answer, before.den, pe, +v);
      render();
      // A room prepares its next opening immediately. At a landmark, Continue brings up the next question.
      if (G.pendingEvent && (room || !landOn())) showEvent();
      return;
    }
    modalQueue[0] = eventWindow(pe, res, answer, before);
    paintModal(); render();
    if (G.pendingEvent) showEvent();          // another matter is waiting behind this one
  },
  dossier(v) { if (manOpen()) return ACTIONS.manopen(v); ui.sel = +v; villageWalkTo('ludus'); render(); },      // (a friend or a rival clicked in a man's story: on his page, the page turns to that man)
  rowsel(v, w) {
    if (v === 'hsel') { ui.dealArm = ui.visitArm = null; ui.houseNews = false; }
    if (v === 'bsel' && String(ui.bsel) !== String(w)) { ui.stakeArm = null; ui.watchArm = false; }
    ui[v] = /^\d+$/.test(w) ? +w : w; render();
    if (['csel', 'roadJob', 'promise', 'hsel'].includes(v)) {
      const detail = $(v === 'hsel' ? '#view .rivalgrid > :nth-child(2)' : '#view .writdetail');
      if (detail && detail.parentElement && detail.offsetWidth === detail.parentElement.clientWidth) detail.scrollIntoView({ block: 'start' });
    }
    if (v === 'msel' || v === 'mseller' || v === 'isel') {
      const detail = $(v === 'isel' ? '#view .smithpiece' : '#view .marketdetail');
      if (detail && detail.parentElement && detail.offsetWidth === detail.parentElement.clientWidth) detail.scrollIntoView({ block: v === 'isel' ? 'start' : 'nearest' });
    }
  },
  dtab(v) {
    ui.dtab = v; render();
    // In a short window the whole dossier scrolls. Show the new page just below its tabs.
    const panel = $('#view .ludus .dossier');
    if (panel && panel.scrollHeight > panel.clientHeight) panel.scrollTop = panel.querySelector('.dhead').offsetHeight;
  },
  rtab(v) { ui.rtab = v; render(); },
  panetab(v, w) {
    if (v === 'sside' && ui.sside !== w) { ui.fireArm = null; ui.smithtool = 'give'; }
    ui[v] = w; render();
  },
  lfilter(v) { ui.lfilter = v; ui.lpage = 0; render(); },
  ltopic(v) { ui.ltopic = v; ui.lpage = 0; render(); },
  lclear() { ui.lfilter = ui.ltopic = 'all'; ui.lpage = 0; render(); },
  lpage(v) {
    ui.lpage = v === 'first' ? 0 : v === 'last' ? Math.ceil(chronicleSelection().shown.length / LOG_PAGE) - 1 : ui.lpage + (+v);
    render();
    const leaf = $('#view .newsleaf');
    if (leaf && leaf.getBoundingClientRect().top < 0) leaf.scrollIntoView({ block: 'start' });
  },
  lcopy() {
    const { shown } = chronicleSelection(), button = $('#view [data-act=lcopy]');
    if (!shown.length) return;
    const text = $t('main.ACTIONS.lcopy.ludus_magnus_the_chronicle_of', { day: G.day, logText: logText(shown) });
    // A different filter or campaign may have replaced this button before the clipboard answers.
    copyText(text, () => {
      if (!button.isConnected) return;
      button.textContent = $t('main.visitModal.copied'); SFX.ui('scroll');
    }, () => {
      if (!button.isConnected || modalQueue.length) return;
      showModal(`<div class="exchange logcopy">
        <div class="exchangehead">${titleCrest()}<h2>${TAB_NAMES.chronicle}</h2><button data-act="close">${$t('main.helpModal.close')}</button></div>
        <label for="logText">${$t('main.ledger.manual')}</label>
        <textarea readonly id="logText" rows="12" spellcheck="false">${esc(text)}</textarea>
      </div>`);
      $('#logText').focus(); $('#logText').select();
    });
  },
  // Set up a match or return to the two choices. A new attempt owns its own connection and codes.
  netopen(v) {
    if (!ui.net || v === 'new' || !ui.net.S || ui.net.S.stage === 'gone') {
      const S = ui.net && ui.net.S;
      if (S) S.link.close();
      netArenaShut(); clearHouseOffer(); ui.net = { step: 'start' };
    }
    if (atFriend()) refreshNet(); else showModal(netModal());
  },
  netback() {
    const N = ui.net, S = N.S;
    if (N.leaving) return ACTIONS.netstay();
    if (S && (S.stage === 'lobby' || S.stage === 'after')) {
      N.leaving = true;
      if (S.me.ready && S.stage === 'lobby') netSetReady(S, false); else refreshNet();
    } else if (N.step === 'start' || (S && S.stage === 'gone')) ACTIONS.netleave();
    else ACTIONS.netopen('new');
  },
  netstay() { ui.net.leaving = false; refreshNet(); },
  netinvite() { return makeInvitation(); },
  netanswer() { ui.net = { step: 'answer' }; refreshNet(); $('#netIn').focus(); },
  netclear() {
    const el = $('#netIn');
    el.value = ''; el.focus(); clearNetError(el);
  },
  netconnect() { return acceptAnswer(); },
  netmake() { return makeAnswer(); },
  netcopy() {
    const N = ui.net, out = $('#netOut');
    if (!N || !N.code || !out) return;
    function report(ok) {
      if (ui.net !== N || $('#netOut') !== out) return;
      $('#netCopied').textContent = ok ? $t('main.visitModal.copied') : $t('main.guest.manual');
      if (ok) SFX.ui('scroll'); else { out.focus(); out.select(); }
    }
    copyText(N.code, () => report(true), () => report(false));
  },
  netman(v) { const S = ui.net && ui.net.S, g = byId(v); if (S && !ui.net.leaving && g && g !== S.me.g && matchEligible(g) && netChoose(S, g)) SFX.ui('tick'); },
  netready() { const S = ui.net && ui.net.S; if (S && !ui.net.leaving && netSetReady(S, !S.me.ready)) SFX.ui(S.me.ready ? 'chime' : 'tick'); },
  netagain() { const S = ui.net && ui.net.S; if (S) netAgain(S, true); },
  netleave() {
    const S = ui.net && ui.net.S;
    if (S && S.stage !== 'gone') netLeave(S); else if (S) S.link.close();
    ui.net = null; netArenaShut();
    if (atFriend()) closeModal();
  },
  // Visiting houses. An admission always belongs to the exact code that was checked.
  visitopen(v) {
    clearHouseOffer();
    ui.visitTarget = visitorOf(v) ? v : null;
    ui.visitCheck = null;
    showModal(visitModal());
    if (ui.visitTarget && atExchange()) $('#modalBox .receiving').scrollIntoView({ block: 'start' });
  },
  visitcopy() {
    const out = $('#visitOut');
    if (!atExchange() || !out || !out.value) return;
    const code = out.value;
    function report(ok) {
      if (!atExchange() || $('#visitOut') !== out || out.value !== code) return;
      $('#visitCopyStatus').textContent = ok ? $t('main.visitModal.copied') : $t('main.guest.manual');
      if (ok) SFX.ui('scroll');
      else { out.focus(); out.select(); }
    }
    copyText(code, () => report(true), () => report(false));
  },
  visitcheck() {
    if (!atExchange()) return;
    const r = checkVisit($('#visitIn').value);
    showVisitCheck(r);
    SFX.ui(r.ok ? 'scroll' : 'thud');
  },
  visitclear() {
    const el = $('#visitIn');
    el.value = ''; showVisitCheck(null); el.focus();
  },
  visitadmit() {
    if (!atExchange() || !ui.visitCheck || !ui.visitCheck.house) return;
    const text = $('#visitIn').value;
    if (text !== ui.visitCheck.code) return ACTIONS.visitcheck();
    const r = admitHouse(text);
    if (!r.ok) { SFX.ui('thud'); showVisitCheck(r); return; }
    ui.hsel = r.id; ui.houseNews = false; ui.visitTarget = null;
    prunePicks(); SFX.ui('chime'); render();
    ui.visitCheck = r;
    modalQueue[0] = visitModal(); paintModal();
    const view = $('#visitResult button');
    if (view) view.focus();
  },
  visitview(v) {
    if (atExchange() && visitorOf(v)) { closeModal(); ACTIONS.rowsel('hsel', v); }
  },
  visitcancel() { ui.visitArm = null; render(); },
  visitgo(v) {
    if (ui.hsel !== v || !visitorOf(v)) return;
    if (!visitRemovalArmed(v)) { weekSaid('visitArm', { id: v }); SFX.ui('warn'); render(); return; }
    ui.visitArm = null;
    if (dismissVisitor(v)) { ui.hsel = G.visitors.length ? G.visitors[0].id : null; prunePicks(); SFX.ui('gate'); }
    render();
  },
  ctab(v) { ui.ctab = v; render(); },
  deedfilter(v) { ui.deedFilter = v; render(); },
  menfilter(v) { ui.menFilter = v; render(); },
  pgturn(v, w, el) {
    const l = [...document.querySelectorAll(`[data-pg="${v}"]`)].find(x => x._pages && (!el || x._pgbar?.contains(el)));
    if (l) pgTurn(+w, l);
  },
  recordweek(v) { ui.recordWeek = +v; render(); },
  // Changing tables never puts money down.
  tseat(v) { ({ book: bookModal, dice: diceModal, night: nightModal, word: wordModal })[v](); },
  tbook() { bookModal(); },
  bkpick(v, w) { bookModal(null, v, +w); },
  bkstake(v, w) { bookModal(null, w, +v); },
  bkbet(v, w) {
    if (!atTable('book') || !BOOK_STAKES.map(tavernStake).includes(+w)) return;
    const r = bookBet(v, +w); SFX.ui(r.ok ? 'coin' : 'thud'); save(); render(); bookModal(r);
  },
  tword() { wordModal(); },
  twbuy(v) { const s = siteById(v), ok = !!s && placeWord(s); SFX.ui(ok ? 'coin' : 'thud'); save(); render();
    wordModal(ok ? { sid: s.id, text: $t('main.ACTIONS.twbuy.he_draws_it_on_the_table_with_a', { n: placeShape(s).n }) } : { text: $t('main.ACTIONS.twbuy.he_has_nothing_to_tell_you_of') }); },
  tdice(v) {
    if (!v) { diceModal(); return; }
    if (!atTable('dice') || !DICE_STAKES.map(tavernStake).includes(+v)) return;
    const r = tavernDice(+v);
    if (r.ok) weekSaid('tavRoll', r);
    SFX.ui(!r.ok ? 'thud' : r.win ? 'coin' : 'warn'); save(); render(); diceModal(r);
  },
  tnight() {
    if (!atTable('night') || ui.nightOffer !== nightQuote() || nightBlock()) { nightModal(); return; }
    const r = tavernNight(); weekSaid('tavMsg', { ok: r.ok && r.kind !== 'brawl', text: r.text });
    SFX.ui(r.ok ? 'chime' : 'thud'); save(); render(); nightModal();
  },
  // A dealing with a house: those that cannot be taken back are asked twice.
  hpage(v, w) {
    if (v === 'visitors' && visitorOf(w)) ui.hsel = w;
    if (v === 'table' && visitorOf(ui.hsel)) ui.hsel = null;
    ui.houseNews = v === 'news'; ui.dealArm = ui.visitArm = null; render();
  },
  hcancel() { ui.dealArm = null; render(); },
  hdeal(v, w) {
    const H = houseOf(v); if (!H || ui.hsel !== v) return;
    const [kind, id] = w.split(':'), man = id && H.roster.find(g => g.id === +id);
    if (!['spar', 'gift', 'challenge', 'sabotage', 'buy'].includes(kind) || (kind === 'buy' && !man)) return;
    const cost = dealCost(kind, man);
    if (kind !== 'gift' && !dealBlock(H, kind, man) && !rivalArmed(H, w, cost)) {
      ui.dealArm = { house: v, action: w, week: G.day, cost }; SFX.ui('warn'); render();
      const offer = $('#view .houseoffer.armed');
      if (offer && offer.scrollIntoView) offer.scrollIntoView({ block: 'nearest' });
      return;
    }
    ui.dealArm = null;
    const r = houseDeal(H, kind, id ? +id : 0);
    // One reply per house. Speaking to another lanista does not erase the first answer.
    const prior = saidThisWeek('dealMsg'), replies = prior ? prior.replies : {};
    replies[v] = r;
    weekSaid('dealMsg', { hid: v, ok: r.ok, text: r.text, replies });
    SFX.ui(r.ok ? (kind === 'buy' ? 'coin' : 'chime') : 'thud');
    save(); render();
  },
  gearmore(v, w) { ui.gearOpen = v + ':' + w; render(); },
  cstory(v) { if (byId(v)) { ACTIONS.manopen(v); ACTIONS.manjump('past'); } },
  cpick(v, w) {
    const c = G.contracts.find(x => x.id === +v); if (!c) return;
    const id = +w; if (!canSend(byId(id))) return;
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
  csend(v) {
    if (!sendContract(v, ui.cpicks[v] || [], ui.cterms[v])) return;
    delete ui.cpicks[v]; delete ui.cterms[v];
    ui.cside = 'road'; ui.roadJob = G.jobs[G.jobs.length - 1].id; render();
  },
  cterms(v, w) { ui.cterms[v] = w; render(); },
  caround() { const c = askAround(); if (c) { ui.cside = 'offers'; ui.csel = c.id; SFX.ui('coin'); save(); render(); } },
  smithbuy(v) {
    if (!buyItem(v)) return;
    ui.isel = +v; ui.sside = 'racks'; ui.smithtool = 'give'; save(); render();
  },
  smithgive(v, w) {
    const g = byId(w), it = G.smith.stock.find(x => x.id === +v);
    if (!g || !g.gear || !it || !fits(it, g) || !buyItem(v)) return;
    upgradeShow(dollLook(g), () => equip(g, v));
    ui.isel = it.id; ui.sside = 'kit'; save(); render();
  },
  smithsell(v) { smithSale(v, false); },
  smithclear() { smithSale('all', false); },
  smithconfirm(v) { smithSale(v, true); },
  smithup() { if (upgradeShow(() => yardLook('smith'), upgradeSmith)) { (G.works = G.works || {}).smith = G.day; save(); render(); } },
  reforge(v) { if (upgradeShow(pieceLook, () => reforge(v))) { SFX.ui('gear'); save(); render(); } },
  fit(v, w) { if (upgradeShow(pieceLook, () => fitItem(v, w))) { SFX.ui('gear'); save(); render(); } },
  strip(v) { if (stripFit(v)) { SFX.ui('gear'); save(); render(); } },
  smithorder(v, w) { if (orderItem(v, w)) { SFX.ui('coin'); save(); render(); } },
  wearbest(v) { const g = byId(v); if (!g) return; upgradeShow(dollLook(g), () => { let n = 0; for (const it of bestSpares(g)) if (equip(g, it.id)) n++; return n > 0; }); save(); render(); },
  equip(v, w) {
    const g = byId(v), it = G.armoury.find(x => x.id === +w);
    if (g && it && upgradeShow(dollLook(g), () => equip(g, w))) {
      if (ui.tab === 'smith' && !manOpen()) { ui.sside = 'kit'; ui.isel = it.id; }
      ui.gearOpen = g.id + ':' + it.slot; save(); render();
    }
  },
  unequip(v, w) {
    const g = byId(v), it = g && g.gear && g.gear[w];
    if (!it || !unequip(g, w)) return;
    if (ui.tab === 'smith' && !manOpen()) { ui.sside = 'racks'; ui.isel = it.id; ui.smithtool = 'give'; }
    ui.gearOpen = g.id + ':' + w; save(); render();
  },
  // (What each of these does to the school is a rule, and is in sim.js: here are only the sounds and the screen.)
  sell(v) { const g = byId(v); if (!g) return; playtestSaw('man sold', { type: g.cls, price: sellMan(g), wins: g.wins }); save(); render(); },
  free(v) {
    const g = byId(v); if (!g || g.away || !canFree(g) || modalQueue.length) return;
    showFreedom(g, freedomWitnesses(g), g.gear && SLOTS.some(s => g.gear[s]));
  },
  grantfree(v) {
    const g = byId(v);
    if (!g || g.away || !canFree(g) || !modalQueue[0] || !modalQueue[0].startsWith(freedomHead(g.id))) return;
    const men = freedomWitnesses(g), armoury = G.armoury.length, gain = freeMan(g);
    playtestSaw('man freed', { type: g.cls, wins: g.wins });
    log($t('main.ACTIONS.free.name_is_given_the_wooden_sword', { name: g.name, gain }), 'gold');
    SFX.ui('chime'); save(); render();
    showFreedom(g, men, G.armoury.length > armoury, gain);
  },
  buy(v) {
    const g = G.market.find(m => m.id === +v), price = g && g.price;
    if (!buyMan(g)) return;
    playtestSaw('man bought', { type: g.cls, people: g.origin, price, power: Math.round(power(g)) });
    weekSaid('marketReceipt', { text: $t('main.market.bought', { name: esc(g.name), n: price }) });
    ui.sel = g.id; save(); render();
  },
  mhaggle(v) { const m = G.market.find(x => x.id === +v), r = haggle(m); if (r) { weekSaid('mktMsg', { id: +v, ok: r.ok, text: r.text }); SFX.ui(r.ok ? 'coin' : 'thud'); save(); render(); } },
  mhold(v) { if (holdMan(G.market.find(x => x.id === +v))) { SFX.ui('coin'); save(); render(); } },
  mtry(v) { const r = tryMan(G.market.find(x => x.id === +v)); if (r) { ui.rtab = 'stats'; weekSaid('mktMsg', { id: +v, ok: r.ok, text: r.text }); SFX.ui('thud'); save(); render(); } },
  mrequest() {
    if (modalQueue.length || G.marketOrder) return;
    const cost = orderCost(), short = cost - G.denarii;
    showModal(`<div class="marketdialog" data-order>
      <h2>${$t('main.market.request', { n: cost })}</h2>
      <p>${$t('main.viewMarket.orders.pay_the_dealer_ordercost_denarii', { orderCost: cost })}</p>
      ${short > 0 ? `<p class="bad">${$t('sim.raiseBlock.you_are_v_denarii_short', { v: short })}</p>` : ''}
      <div class="orderchoices">${Object.entries(CLASSES).map(([k, c]) => `<button data-act="morder" data-v="${k}"${short > 0 ? ' disabled' : ''}>
        ${c.name}<small>${c.desc}</small></button>`).join('')}</div>
      <div class="lotactions"><button data-act="close">${$t('main.saveActions.cancel')} <span class="key">Esc</span></button></div>
    </div>`);
  },
  morder(v) {
    if (!modalQueue[0] || !modalQueue[0].startsWith('<div class="marketdialog" data-order>') || !orderMan(v)) return;
    closeModal(); SFX.ui('coin'); save(); render();
  },
  msale(v) {
    const g = byId(v);
    if (modalQueue.length || !g || g.away) return;
    const price = sellPrice(g), last = G.roster.length === 1 ? ` <b class="bad">${$t('main.market.only')}</b>` : '';
    marketDialog(g, $t('main.market.sale_title'), $t('main.market.sale_terms') + last,
      [[$t('main.market.worth'), value(g)], [$t('main.market.offer'), price], [$t('main.market.balance'), G.denarii + price]],
      'mconfirmsale', price, $t('main.market.sell_now', { n: price }));
  },
  mconfirmsale(v, w) {
    if (!modalQueue[0] || !modalQueue[0].startsWith(marketReview('mconfirmsale', v, w))) return;
    closeModal();
    const g = byId(v);
    if (!g || g.away || sellPrice(g) !== +w) return;
    weekSaid('marketReceipt', { text: $t('main.market.sold', { name: esc(g.name), n: +w }) });
    SFX.ui('coin'); ACTIONS.sell(v);
  },
  mbid(v, w) {
    const A = G.auction, amount = +v;
    if (modalQueue.length || !A || A.g.id !== +w || !auctionBids(A).includes(amount) || auctionBlock(amount)) return;
    marketDialog(A.g, $t('main.market.bid_title'), $t('main.market.bid_terms', { house: houseDef(A.h).name }),
      [[$t('main.market.worth'), A.worth], [$t('main.market.your_bid'), amount], [$t('main.market.if_won'), G.denarii - amount]],
      'mplacebid', amount, $t('main.market.bid_now', { amount }));
  },
  mplacebid(v, w) {
    if (!modalQueue[0] || !modalQueue[0].startsWith(marketReview('mplacebid', v, w))) return;
    closeModal();
    const A = G.auction, amount = +w;
    if (!A || A.g.id !== +v || !auctionBids(A).includes(amount)) return;
    const r = auctionBid(amount);
    if (!r) return;
    SFX.ui(r.ok ? 'chime' : 'thud');
    ui.marketReceipt = null;
    if (r.ok) ui.sel = A.g.id;
    save(); render();
    marketDialog(A.g, r.ok ? $t('main.ACTIONS.mbid.sold_to_you') : $t('main.ACTIONS.mbid.outbid'), r.text,
      [[$t('main.market.your_bid'), amount], [$t('main.market.paid'), r.ok ? amount : 0], [$t('main.market.purse'), G.denarii]]);
  },
  msell(v) {                                   // from a fighter's orders: asked twice, since it cannot be undone
    if (ui.sellArm !== +v) { ui.sellArm = +v; render(); return; }
    ui.sellArm = null; SFX.ui('coin'); ACTIONS.sell(v);
  },
  school() { ui.school = !ui.school; render(); },
  build(v) { if (!upgradeShow(() => yardLook(v), () => buildUp(v))) return; playtestSaw('building raised', { building: v, level: G.fac[v] }); if (v === 'stables') SFX.ui('gate'); else if (v === 'eagle') SFX.ui('discover'); save(); render(); },
  ration(v) { G.ration = +v; save(); render(); },
  regimen(v) { G.regimen = clamp(+v, 0, REGIMENS.length - 1); log($t('main.ACTIONS.regimen.the_men_are_now_worked_on_a_name', { name: REGIMENS[G.regimen].name.toLowerCase() })); save(); render(); },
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
  hire(v) { const h = G.hires.find(x => x.id === +v); if (h && upgradeShow(postLook(h.role), () => hireStaff(h))) { ui.fireArm = null; playtestSaw('staff hired', { post: h.role, fee: h.fee }); save(); render(); } },
  raise(v) { if (upgradeShow(postLook(v), () => raiseStaff(v))) { ui.fireArm = null; SFX.ui('coin'); save(); render(); } },
  seek(v) { if (seekStaff(v)) { SFX.ui('coin'); save(); render(); } },
  keepstaff() { ui.fireArm = null; render(); },
  fire(v) {
    if (!G.staff[v]) return;
    if (ui.fireArm !== v) { ui.fireArm = v; render(); return; }      // asked twice: his fee does not come back
    ui.fireArm = null;
    dismissStaff(v); save(); render();
  },
  patron(v) { ui.petSel = v; ui.petArm = null; render(); },
  petcancel() { ui.petArm = null; render(); },
  // A petition spends favour, so it is asked twice.
  petition(v, w) {
    const P = (PETITIONS[v] || []).find(p => p.id === w);
    if (!P || petitionBlock(v, P)) { ui.petArm = null; return; }
    ui.petSel = v;
    if (!petitionArmed(v, w)) { weekSaid('petArm', { k: v, id: w, favor: G.patrons[v] }); SFX.ui('warn'); render(); return; }
    ui.petArm = null;
    const r = petition(v, w);
    weekSaid('petMsg', { k: v, ok: r.ok, text: r.text });
    SFX.ui(r.ok ? 'chime' : 'thud'); save(); render();
  },
  tithe() { if (payTithe()) { ui.petSel = ui.petSel || G.request.patron; ui.petArm = null; SFX.ui('coin'); save(); render(); } },
  gift(v) { if (sendGift(v)) { ui.petArm = null; save(); render(); } },
  perk(v) {
    const g = byId(v); if (!g || g.perkPending <= 0) return;
    perkOffer(g); save(); ui.perkArm = null;
    showModal(perkModal(g)); paintPortraits();
  },
  perkreroll(v) {
    const g = byId(v); if (!g || !rerollPerk(g)) return;
    ui.perkArm = null; SFX.ui('coin'); save(); render(); repaintPerks(g);
  },
  forget(v, w) {
    const g = byId(v); if (!g) return;
    if (ui.forgetArm !== v + ':' + w) { ui.forgetArm = v + ':' + w; render(); return; }
    ui.forgetArm = null;
    if (forgetPerk(g, w)) { SFX.ui('gear'); save(); }
    render();
  },
  // Only the second press on the same offer teaches it and plays the chime.
  pickperk(v, w) {
    const g = byId(v); if (!g) { closeModal(); return; }
    if (!g.perkPending || !g.perkOffer || !g.perkOffer.includes(w)) return;
    if (ui.perkArm !== v + ':' + w) { ui.perkArm = v + ':' + w; SFX.ui('tick'); repaintPerks(g); return; }
    ui.perkArm = null; choosePerk(g, w); save(); SFX.ui('chime');
    if (g.perkPending > 0) { perkOffer(g); save(); render(); repaintPerks(g); }
    else { closeModal(); render(); }
  },
  skipdays() {
    if (G.over) { checkEnd(); return; }
    const trainee = lessonTrainee();
    let n = 0;
    do { endDay(); n++; } while (n < GAMES_EVERY && !isMarketDay() && !isGamesDay() && !G.over && !G.pendingEvent && !G.reports.length &&
      !(trainee && trainee.activity !== 'rest' && daysToGames() === 2));
    ui.turnAt = performance.now();
    render();
    SFX.ui(G.ruin ? 'thud' : isGamesDay() ? 'herald' : 'day');
    showWhatCame();
  },
  tpick(v) { ui.watchArm = false; ui.tpick = +v; render(); },
  tenter() { if (enterTourney(ui.tpick)) { ui.tpick = null; render(); } },
  tbetpick(v) { ui.tbet = ui.tbet === v ? null : v; render(); },
  tbet(v) { if (ui.tbet && tourneyBet(ui.tbet, +v)) { ui.tbet = null; SFX.ui('coin'); save(); } render(); },
  ttend(v) { if (tendChampion(v)) { SFX.ui('gear'); save(); } render(); },
  twatch() { if (!ui.watchArm) { ui.watchArm = true; render(); return; } ui.watchArm = false; if (watchTourney()) { SFX.ui('gate'); save(); } render(); },
  tfight() { if (G.tourney && G.tourney.bout) startFight(null, G.tourney.bout); },
  saves() { ui.confirmSlot = null; ui.saveMsg = ''; ui.saveSel = 0; showModal(savesModal()); },
  slotcancel() {
    const old = ui.confirmSlot?.match(/^(del|copy|restore)(\d+)$/);
    ui.confirmSlot = null; refreshSaves();
    if (old) $(`#modalBox [data-act="slot${old[1]}"][data-v="${old[2]}"]`)?.focus();
  },
  slotpick(v) { ui.saveSel = +v; ui.confirmSlot = null; refreshSaves(); },
  help(v) {                                  // opened at the page for where you are, unless one is asked for
    if (modalQueue.length) return;
    ui.helpTab = v && HELP_TABS.some(t => t[0] === v) ? v : fight && !fight.finished ? 'fights' : G.field ? 'province' : ['market', 'smith', 'facilities', 'patrons', 'rivals', 'contracts'].includes(ui.tab) ? 'town' : ui.tab === 'arena' ? 'fights' : ui.helpTab || 'basics';
    if (fight && !fight.finished && !fight.B.over && !fight.paused) { fight.paused = true; paintSpeed(); }
    showModal(helpModal());
  },
  helptab(v) { ui.helpTab = v; if (modalQueue.length) { modalQueue[0] = helpModal(); paintModal(); } },

  slotload(v) { if (!titleFresh()) save(); if (loadSlot(+v)) afterLoad(); else refreshSaves($t('main.ACTIONS.slotload.that_campaign_could_not_be'), true); },
  slotcopy(v) {
    if (slotInfo(+v) && !confirmSlot('copy' + v)) return;
    const copied = copyToSlot(+v);
    refreshSaves(copied ? $t('main.ACTIONS.slotcopy.current_game_copied_to_slot_v', { v }) : $t('main.ACTIONS.slotcopy.there_is_no_room_left_to_store'), !copied);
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
        render(); titleWrite(); refreshSaves($t('main.ACTIONS.slotdel.slot_v_deleted', { v }));
        return;
      }
      if (n && loadSlot(n)) { afterLoad(); return; }
      newGame(); afterLoad(); intro(); return;
    }
    refreshSaves($t('main.ACTIONS.slotdel.slot_v_deleted', { v }));
  },
  slotrestore(v) {
    if (!confirmSlot('restore' + v)) return;
    const live = +v === slot && !titleFresh();
    const restored = live ? loadSlot(+v, true) : restoreSlot(+v);
    if (live && restored) { afterLoad(); return; }
    refreshSaves(restored ? $t('main.ACTIONS.slotrestore.slot_v_put_back_to_its_backup', { v }) : $t('main.ACTIONS.slotrestore.slot_v_could_not_be_put_back_to', { v }), !restored);
  },
  // A save written to a file. The campaign being played is written as it is now, kept or not, unless a fight is under way
  // (a fight is never kept in the middle: the file is then the campaign as it was last kept); any other as it is kept.
  slotexport(v) {
    const live = +v === slot && !titleFresh() && !(fight && !fight.finished);
    if (live) { save(); repaintMenu(); }
    const d = live ? G : readSlot(+v); if (!d) return;
    const a = document.createElement('a');
    try {
      a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }));
      a.download = `gladiator-debt-of-blood-slot${v}-week${d.day}.json`;
      document.body.appendChild(a); a.click();
    } catch (e) {
      const msg = $t('main.notice.export_failed');
      if (live && saveFailed) { ui.exportError = msg; unsavedPaint(); }
      refreshSaves(msg, true); SFX.ui('warn'); return;
    } finally {
      a.remove();
      if (a.href) setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    if (live) ui.exportError = '';
    if (live && saveFailed) { ui.unsavedOut = Date.now(); unsavedPaint(); refreshSaves($t('main.ACTIONS.slotexport.slot_v_exported_as_download_the', { v, download: a.download })); }
    else refreshSaves($t('main.ACTIONS.slotexport.slot_v_exported_as_download', { v, download: a.download }));
  },
  saveretry() {
    if (!saveFailed || !G || !slot || titleFresh() || (fight && !fight.finished)) return;
    if (!save()) {
      ui.saveTries = (ui.saveTries || 0) + 1;
      unsavedPaint(); SFX.ui('warn');
    } else if (!ui.updateBuild) {
      noticeWrite('saveok', $t('main.menusave.saved_to_slot_slot_just_now', { slot }));
      clearTimeout(ui.receiptTimer);
      ui.receiptTimer = setTimeout(() => noticeWrite('saveok', ''), 3000);
    }
    refreshSaves(); repaintMenu();
  },
  slotimport(v) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(t => {
        const err = importSave(t, +v);
        // The unstarted house on the title screen can no longer claim the slot we just filled.
        if (!err && titleFresh() && slot === +v) slot = 0;
        refreshSaves(err || $t('main.ACTIONS.slotimport.imported_into_slot_v_press_load', { v }), !!err);
      });
    };
    inp.click();
  },
  tutstart() { beginTutorial(); },
  tutback() {
    if (fight || !G.tut.on || G.tut.step !== TUT.practice) return;
    G.tut = tutorialState(true); save(); showLesson();
  },
  tutarena() {
    if (fight || !G.tut.on || G.tut.step !== TUT.arena || !isGamesDay()) return;
    villageWalkTo('arena');
  },
  tutoff() {
    if (fight || !G.tut.on) return;
    playtestSaw('tour left', { step: G.tut.step });
    G.tut = tutorialState(false); save(); render();
  },

  practicefoe(v, w) {
    (ui.pfoe = ui.pfoe || {})[v] = +w;
    render();
    const b = $(`${manOpen() ? '#man' : '#view'} [data-act=practicefoe][aria-pressed=true]`);
    if (b) b.focus({ preventScroll: true });
  },
  // a practice bout as this man (v), against the man chosen for it on his Orders page
  practice(v, w) {
    const retry = w === 'retry' && fight && fight.finished && fight.lesson && fight.practice === +v;
    if (modalQueue.length) closeModal();
    if (fight && fight.finished) { $('#arena').hidden = true; fight = null; }
    if (retry) { G.tut.step = TUT.practice; save(); }
    const lesson = guidedPractice(+v) ? (w === 'watch' ? 'watch' : 'fight') : null;
    startPractice(+v, (ui.pfoe || {})[+v], lesson);
  },
  ruinstep(v) {
    const path = heirSteps(), at = path.indexOf(G.ruin.step), to = path.indexOf(+v);
    if (to < 0 || Math.abs(to - at) !== 1 || (to > at && G.ruin.step === 2 && !G.ruin.boon)) return;
    G.ruin.step = +v; save(); refreshRuin(true);
  },
  ruinpick(v) { ruinFighter(+v || null); save(); refreshRuin(); },
  ruinboon(v) { ruinBoon(v); save(); refreshRuin(); },
  // On a short screen a double click can land on the next purchase or on the heir's seal.
  ruinbuy(v, w, el, e) {
    if (G.ruin && G.ruin.step === 3 && !(e && e.detail > 1) && buyLegacy(v)) { save(); refreshRuin(); }
  },
  ruinstart(v, w, el, e) {
    if (!G.ruin || G.ruin.step !== 4 || (G.ruin.offers.length && !G.ruin.boon) || (e && e.detail > 1)) return;
    // how it fell, and who was got out: kept with the family, for the pictures of it (intro.js)
    const got = G.ruin.fighter ? byId(G.ruin.fighter) : null;
    G.dynasty.fell = { why: G.ruin.why, man: got ? got.name : null };
    (G.dynasty.cines = G.dynasty.cines || {}).fall = 1;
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
    try { ui.devMsg = DEV[v](w); } catch (e) { ui.devMsg = $t('main.ACTIONS.dev.failed_message', { message: e.message }); console.error(e); }
    if (!G.ruin) save();
    render();
    if (G.pendingEvent && !modalQueue.length) showEvent();
    checkEnd();
    renderDev();
  },
  reload() {
    if (!ui.updateBuild || modalQueue.length || fight) return;
    // The house behind a fresh title has no save. Never write it into an empty slot.
    if (G && !titleFresh() && (saveFailed || !save())) { unsavedPaint(); SFX.ui('warn'); return; }
    location.reload();
  },
  updatelater() {
    if (!ui.updateBuild) return;
    ui.laterBuild = ui.updateBuild; ui.updateBuild = '';
    unsavedPaint();
    if (titleOn()) titleWrite(true);
  },
  mute() { SFX.toggle(); paintSpeed(); renderTop(); SFX.ui('click'); },
  speed(v) { if (fight && !fight.net && !(fight.B.hands && +v > 1)) { fight.speed = +v; ui.fspeed = +v; try { localStorage.setItem('ludus-magnus-fspeed', v); } catch (e) { /* storage unavailable */ } if (fight.paused) fight.paused = false; paintSpeed(); } },
  fstep() {                                   // stop it, or if it is stopped move it on a tenth of a second
    if (fight && fight.net) return;
    if (!fight || fight.finished || fight.B.over) return;
    if (!fight.paused) fight.paused = true; else for (let i = 0; i < 3; i++) stepBattle(fight.B, 1 / 30);
    paintSpeed();
  },
  order(v) { if (fight && fight.net) return;
    if (!fight || fight.finished || !canOrder(fight.B, v)) return;
    if (confirmOrder(v, clothFighter(fight.B)) && giveOrder(fight.B, v)) paintOrders();
  },
  flog() { ui.flog = !ui.flog; if (fight) fight.logCount = null; paintFightLog(); },
  logjump(v, w, el) {
    const list = el.closest('.battlelog').querySelector('.lb');
    list.scrollTop = v === 'first' ? 0 : list.scrollHeight;
  },
  // The man he fights as: one of his still standing (v, his place among the fighters), or nobody ('watch'). It is said
  // for this fight when the fight asks, or early in it while his man is untouched (maySwap); after that, while his man
  // stands, there is no changing him.
  fme(v) { if (fight && fight.net) return;
    const B = fight && !fight.finished ? fight.B : null; if (!B || B.over) return;
    if (v === 'watch') { setHands(B, false); handsOff(); }
    else {
      const m = B.fighters[+v]; if (!m || !myMen(B).includes(m) || m === B.me || (B.me && !B.take && !maySwap(B))) return;
      const asked = !!B.take || maySwap(B);
      setHands(B, true); fightAs(B, m); handsOff();
      if (asked) { B.slowmo = 0.5; feed(B, $t('main.ACTIONS.fme.you_fight_v_as_name', { v: B.fell ? $t('main.ACTIONS.fme.on') : '', name: m.g.name }), 0, 'note'); vfx(B, { k: 'ring', under: true, x: m.x, y: m.y, r: 15, col: '#ffd24a', dur: 0.5, fill: true }); }
    }
    SFX.ui('tick'); fight.speed = fightSpeed(B); fight.ordState = ''; paintOrders(); paintHand();
  },
  // His hands into the fight, or out of it: the standing choice, kept for the fights to come. Put back in, he is the
  // man he was if that man still stands, and otherwise the fight asks (stepBattle).
  fhands() { if (fight && fight.net) return;
    const on = fight && !fight.finished ? !fight.B.hands : !!ui.watch;
    ui.watch = !on; try { localStorage.setItem('ludus-magnus-watch', ui.watch ? '1' : '0'); } catch (e) { /* storage unavailable */ }
    if (fight && !fight.finished) { setHands(fight.B, on); handsOff(); fight.speed = fightSpeed(fight.B); fight.ordState = ''; paintOrders(); paintHand(); }
  },
  // the fight has stopped for his man's full charge: the ability he names, the foe he turns to, or the charge held
  abpick(v) { if (picking() && pickAbility(fight.B, +v)) { handsOff(); paintOrders(); } },
  abtarget(v) { if (picking() && faceFoe(fight.B, fight.B.fighters[+v])) { SFX.ui('tick'); paintOrders(); } },
  abhold() { if (picking() && holdCharge(fight.B)) { handsOff(); paintOrders(); } },
  // What the graphics card does to the pictures (shade.js): the corners taken off their stairs, the light that glows, the air and the water that bend, and the mood of the hour.
  smooth() { shadeFlip('smooth'); },
  glow() { shadeFlip('glow'); },
  bend() { shadeFlip('bend'); },
  mirror() { shadeFlip('mirror'); },
  mood() { shadeFlip('mood'); },
  playtest() { playtestFlip(); },
  fatalities() {
    if (fight && fight.net) return;
    ui.noFatal = !ui.noFatal;
    try { localStorage.setItem('ludus-magnus-fatalities', ui.noFatal ? '0' : '1'); } catch (e) { /* storage unavailable */ }
    if (fight && !fight.finished) fight.B.fatalities = !ui.noFatal;
  },
  cutins() { if (fight && fight.net) return; ui.noCut = !ui.noCut; try { localStorage.setItem('ludus-magnus-cutins', ui.noCut ? '0' : '1'); } catch (e) { /* storage unavailable */ } if (fight) { fight.B.cutins = !ui.noCut; fight.ordState = ''; paintOrders(); } },
  abil(v, w) { const g = byId(v); if (g && toggleAbility(g, w)) { save(); render(); } },
  absig(v, w) { const g = byId(v); if (g && setSignature(g, w)) { SFX.ui('tick'); save(); render(); } },
  skip() { if (fight && fight.net) return;
    if (!fight || fight.finished) return;
    if (!fight.B.over && !confirmOrder('skip')) return;
    fight.skipped = !fight.B.over;
    finishFight();
  },
  pause() { if (fight && fight.net) return; if (fight && !fight.finished && !fight.B.over) { fight.paused = !fight.paused; handsOff(); paintSpeed(); } },
  leavearena() {
    const lesson = fight && fight.lesson;
    SFX.stop(); SFX.music(G.field ? 'wild' : 'ludus'); $('#arena').hidden = true; fight = null; closeModal(); nextEvent(); render(); showWhatCame();
    if (lesson) showLesson();
  },
  wildclick(v, w, el, e) {
    provClick(el, e);
    campUpdate();
  },
  chartpick(v) {
    if (!G.field || !prov.big) return;
    const target = v === 'home' ? { ...WILD.TOWN, home: true } : siteById(v);
    if (!target || (!target.home && !siteKnown(target))) return;
    prov.plan = provOrder(G.field, target.x, target.y, target);
    campUpdate();
  },
  chartmarch() {
    if (!G.field || !prov.big || !prov.plan || !prov.plan.path) return;
    provMarch(prov.plan);
    ACTIONS.bigmap();
  },
  campturn(v) {
    const strip = $('#camp .campmen');
    if (!strip || strip.children.length <= 5) return;
    const end = strip.scrollWidth - strip.clientWidth, step = strip.children[5].offsetLeft - strip.children[0].offsetLeft;
    strip.scrollLeft = +v > 0 && strip.scrollLeft >= end - 1 ? 0 : +v < 0 && strip.scrollLeft < 1 ? end : strip.scrollLeft + step * +v;
  },
  quests(v) { ACTIONS.journal('quests', v === 'bounty' ? v : v && questDef(byId(v)) ? 'j' + v : null); },
  // the journal (journalModal): opened at a page, or where it was left; asked for again while it is up, it is shut
  journal(v, entry) {
    if (modalQueue.length) { if (journalUp()) closeModal(); return; }
    if (JOURNAL_TABS.includes(v)) ui.jtab = v;
    ui.jact = null; ui.loretab = 'all'; ui.lorepick = null;
    ui.qtab = 'all'; ui.qpick = entry || null; ui.dropArm = null; SFX.ui('scroll'); showModal(journalModal()); journalFit();
  },
  menujournal() { closeModal(); ACTIONS.journal(); },
  jtab(v) { ui.jtab = v; ui.dropArm = null; SFX.ui('tick'); journalPaint(); const b = $('#modalBox'); if (b) b.scrollTop = 0; },
  jact(v) { ui.jact = +v; journalPaint(); },
  loretab(v) { ui.loretab = v; ui.lorepick = null; journalPaint(); },
  lorepick(v) { ui.lorepick = v; journalPaint(); },
  questdrop(v) {
    if (ui.dropArm !== +v) { ui.dropArm = +v; SFX.ui('warn'); }
    else { ui.dropArm = null; if (errandDrop(+v)) { SFX.ui('thud'); save(); render(); } }
    journalPaint();
    if (ui.dropArm === +v) $('#modalBox [data-act=qcancel]')?.focus();
  },
  qtab(v) { ui.qtab = v; ui.qpick = null; ui.dropArm = null; SFX.ui('tick'); journalPaint(); },
  qpick(v) { ui.qpick = v; ui.dropArm = null; SFX.ui('tick'); journalPaint(); },
  qcancel() {
    const id = ui.dropArm;
    ui.dropArm = null; SFX.ui('tick'); journalPaint();
    $(`#modalBox [data-act=questdrop][data-v="${id}"]`)?.focus();
  },
  questgo(v) { if (modalQueue.length) closeModal(); if (ui.man) ACTIONS.manback(); ACTIONS.wildgo(v); },
  wildgo(v) {
    // A sending, as a click on the map is (provClick): to a landmark where whatever it is waits in the picture, and up to
    // it though the column has just come away from it; to anything else, and what is there is met again though the column
    // stands on it. Before, sent from the list to where it stood, it did nothing.
    const F = G.field; if (!F) return;
    const st = v === 'home' || outPlace(v) ? null : siteById(v), land = st && typeof landSiteHere === 'function' ? landSiteHere(st) : null;
    if (land && prov.scene && prov.scene.name === land) return;      // (sent to what waits in the picture that is open: it is here)
    if (prov.scene && !landLeave()) return;      // sent somewhere from a place that is being looked at: away from it first (unless something there waits on an answer)
    if (outPlace(v)) { provBound(v); if (prov.big) ACTIONS.bigmap(); return; }      // one of the places under the walls: to its door, and in
    const target = v === 'home' ? { ...WILD.TOWN, home: true } : st;
    if (!target) return;
    const order = provOrder(F, target.x, target.y, target);
    provMarch(order);
    if (order.path && prov.big) ACTIONS.bigmap(); else campUpdate();
  },
  bigmap() {
    if (!G.field || (prov.scene && !landLeave())) return;
    prov.big = !prov.big; prov.plan = prov.mouse = prov.listed = prov.peek = prov.labels = null;
    render();
    const button = $(prov.big ? '#camp [data-act=bigmap]' : '#mapOrder button');
    if (button && button.focus) button.focus({ preventScroll: true });
  },
  scout() { if (!G.field || placeNow()) return;
    if (prov.scene && landNeedsAnswer()) return;
    prov.big = false; prov.night = performance.now(); campScout(); SFX.ui('discover'); fieldDayDone();
  },
  makecamp() { if (!G.field || placeNow()) return;
    if (prov.scene && landNeedsAnswer()) return;
    prov.big = false; prov.night = performance.now(); G.field.march = 0; fieldDay('camp'); SFX.ui('camp'); fieldDayDone();
  },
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
  manjump(v) {
    const part = $(`#man [data-section="${v}"]`);
    if (part) { part.focus({ preventScroll: true }); part.scrollIntoView({ block: 'start' }); }
  },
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
    ACTIONS.saves(); refreshSaves($t('main.ACTIONS.titlenew.every_slot_is_in_use_to_begin_a'), true);
  },
  titlenews() { showModal(titleNews()); },
  titleset() { ui.menuPage = 'settings'; ui.menuMsg = ''; ui.exitArm = false; showModal(menuModal()); },
  titleexit() { window.close(); },      // (the exe: everything was saved before the menu came up)
  titlereport() { window.open(REPORT_URL, '_blank', 'noopener'); },      // (the page where a player writes down a bug or an idea, opened beside the game)
  titlelink(v) { if (SOCIAL[v]) window.open(SOCIAL[v][0], '_blank', 'noopener'); },      // (one of the game's places elsewhere, beside the game)
  // the Mods window (mods): its switches, a folder added, one taken away, and the page loaded again for them to take effect
  mods() { if (!modalQueue.length) showModal(modsModal()); },
  modadd() { const p = $('#modPick'); if (p) p.click(); },
  modturn(key, i) {
    if (!modsOpen()) return;
    const off = modsOff(), at = off.indexOf(key);
    if (at >= 0) off.splice(at, 1); else off.push(key);
    try { localStorage.setItem(MODS_OFF_KEY, JSON.stringify(off)); } catch (e) { modsPaint($t('main.mods.failed')); return; }
    modsPaint();
    const button = $(`.modacts [data-act=modturn][data-w="${i}"]`);
    if (button) button.scrollIntoView({ block: 'nearest' });
  },
  modcancel(i, act) {
    if (!modsOpen()) return;
    modsPaint();
    const back = $(`.modacts [data-act="${act}"][data-w="${i}"]`);
    if (back) back.focus();
  },
  modremove(key, i, el, e) {
    if (!modsOpen() || (e && e.detail > 1)) return;
    const kept = modsKept(), at = kept.findIndex(k => readMod(k).id + ':added' === key);
    if (at < 0) return;
    if (ui.modAsk !== 'remove:' + key) { modsPaint('', 'remove:' + key); return; }
    const M = readMod(kept.splice(at, 1)[0]);
    modsPaint(modsStore(kept, [M.id]) || $t('main.mods.removed', { name: esc(M.name) }));
  },
  modsreload(v, w, el, e) {
    if (makerOpen() && makerAt().temporary && makerAt().D.dirty && makerAsk('modsreload', e)) return;
    if (G && !titleFresh()) save();
    location.reload();
  },
  modshelp() { window.open(MODDING_URL, '_blank', 'noopener'); },      // (the guide for those who make them, modding/README.md, opened beside the game)
  // The maker takes the place of the Mods window. Ask before putting aside a draft with unsaved changes.
  modmake() { if (!modsOpen()) return; makerAt().msg = ''; modalQueue[0] = makerModal(); paintModal(); makerPics(); },
  modedit(key, i, el, e) {
    if (!modsOpen() || (e && e.detail > 1)) return;
    const src = modSources()[i], M = src && readMod(src);
    if (!M || M.bad || M.id + ':' + M.from !== key) return;
    if (makerAt().D.dirty && ui.modAsk !== 'edit:' + i) { modsPaint('', 'edit:' + i); return; }
    makerTake(src, $t('main.ACTIONS.modedit.name_is_open_in_the_maker_put_it', { name: esc(M.name) }));
    modalQueue[0] = makerModal(); paintModal(); makerPics();
  },
  makerback() { if (!makerOpen()) return; makerAt().arm = ''; makerAt().reading = null; modalQueue[0] = modsModal(); paintModal(); },
  makertab(k) { const M = makerAt(); M.tab = k; M.msg = ''; makerPaint(`[data-act=makertab][data-v="${k}"]`); },
  makerpick(i) {
    const M = makerAt();
    M.at[M.tab] = +i; M.msg = '';
    if (M.tab === 'events') makerEventStart(M);
    makerPaint(M.tab === 'origins' ? '#makerForm input' : '.mksections [aria-pressed=true]');
  },
  makersection(page) {
    const M = makerAt();
    if (M.tab === 'events') M.eventPage = page; else M.fighterPage = page;
    M.msg = '';
    makerPaint('.mksections [aria-pressed=true]');
  },
  makeradd() {
    const M = makerAt();
    if (M.tab === 'origins' && M.D.origins.length >= MOD_LIMIT.origins) return;
    if (M.tab === 'gladiators') {
      if (M.D.gladiators.length >= MOD_LIMIT.men) return;
      M.fighterPage = 'profile';
    }
    if (M.tab === 'events') {
      if (M.D.events.length >= MOD_LIMIT.events) return;
      makerEventStart(M);
    }
    M.at[M.tab] = makerAdd(M.D, M.tab); M.D.dirty = true; makerKeep();
    makerPaint('#makerForm input');
  },
  makercancel() {
    const M = makerAt(), act = M.arm;
    if (!act) return;
    M.arm = ''; makerPaint(`[data-act="${act}"]`);
  },
  makerdrop(v, w, el, e) {
    const M = makerAt();
    if (!makerNow() || makerAsk('makerdrop', e)) return;
    if (M.tab === 'events') makerEventStart(M);
    M.D[M.tab].splice(M.at[M.tab], 1); M.D.dirty = true; makerKeep();
    makerPaint(M.D[M.tab].length ? '.mkitem.on' : '[data-act=makeradd]');
  },
  makerclear(path) {
    const M = makerAt();
    makerSet(M.D, path, undefined); M.D.dirty = true; makerKeep();
    if (M.tab === 'gladiators') makerPaint(/\.portrait(Bare)?$/.test(path) ? `[data-act=makerpic][data-v="${path}"]` : `[data-mk="${path}"]`);
    else makerPaint(path.endsWith('.skin') ? '.mkskin input' : '[data-act=makerhair]');
  },
  makerhair(path) {
    const M = makerAt(), L = makerGet(M.D, path), hair = Array.isArray(L) ? L : [];
    if (hair.length >= 8) return;
    makerSet(M.D, path, hair.concat('#5a3a22')); M.D.dirty = true; makerKeep();
    makerPaint(`[data-mk="${path}.${hair.length}"]`);
  },
  makerfaceroll() { const M = makerAt(), now = makerNow(); if (!now) return; now.d.face = ((modNum(now.d.face, 0, 96) ? Math.round(now.d.face) : 0) + rint(1, 96)) % 97; M.D.dirty = true; makerKeep(); makerPaint('[data-act=makerfaceroll]'); },
  makerface(v) {
    const now = makerNow();
    if (!now) return;
    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 56;
    drawBust(cv.getContext('2d'), makerMan(now.d, true), TEAM_COL[0], undefined, null, { alone: true, bare: v === 'bare' });
    cv.toBlob(b => { if (b) makerDownload(b, `${modSlug(now.d.id) || 'portrait'}${v ? '-bare' : ''}.png`); });
  },
  makerpic(path) { makerAt().picFor = path; const p = $('#makerPicPick'); if (p) p.click(); },
  makertoken(k) {
    const el = $('#makerForm textarea');
    el.setRangeText(makerSays(k), el.selectionStart, el.selectionEnd, 'end');
    makerField(el); makerFresh(el.dataset.mk); el.focus();
  },
  makeranswer(i) {
    const M = makerAt();
    M.answer = +i; M.failed = false; M.msg = '';
    makerPaint('.mkanswers [aria-pressed=true]');
  },
  makeroutcome(v) {
    makerAt().failed = v === 'no';
    makerPaint('.mkoutcomes [aria-pressed=true]');
  },
  makerjump(v) {
    const selectors = { answer: '.mkanswers [aria-pressed=true]', school: '[data-mk$=".effects.denarii"]',
      recruit: '[name$=".recruit"]:checked', man: '[data-mk$=".effects.manMorale"]' };
    const target = $(selectors[v]) || $('[name$=".recruit"]');
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: v === 'answer' ? 'start' : 'center' });
  },
  makeropt() {
    const M = makerAt(), d = makerNow().d;
    if (!Array.isArray(d.options)) d.options = [];
    if (d.options.length >= MOD_LIMIT.opts) return;
    makerOption(M.D, M.at.events);
    M.answer = d.options.length - 1; M.failed = false;
    M.D.dirty = true; makerKeep(); makerPaint('#makerForm input');
  },
  makerremove(v, w, el, e) {
    const M = makerAt(), opts = makerNow().d.options, i = M.answer || 0;
    if (opts.length <= 1 || makerAsk('makerremove', e)) return;
    makerOption(M.D, M.at.events, i);
    M.answer = Math.min(i, opts.length - 1); M.failed = false;
    M.D.dirty = true; makerKeep(); makerPaint('.mkanswers [aria-pressed=true]');
  },
  makergamble(v, w, el, e) {
    const M = makerAt(), i = M.answer || 0, opts = makerNow().d.options;
    if (!opts[i] || typeof opts[i] !== 'object') opts[i] = {};
    const o = opts[i];
    if (o.odds === undefined) o.odds = 0.5;
    else {
      if (makerAsk('makergamble', e)) return;
      delete o.odds; delete o.otherwise;
    }
    M.failed = false; M.D.dirty = true; makerKeep(); makerPaint('[data-act=makergamble]');
  },
  makergame(v, w, el, e) {
    const M = makerAt(), src = makerSource(M.D), R = readMod(src);
    if (modsKept().some(s => readMod(s).id === R.id) && makerAsk('makergame', e)) return;
    M.arm = '';
    const no = modsKeep(src);
    if (!no) { M.D.dirty = false; makerKeep(); }
    M.msg = no || $t('main.project.installed', { name: esc(R.name) });
    makerPaint('#makerNote');
  },
  makerzip() {
    const M = makerAt(), src = makerSource(M.D);
    makerDownload(new Blob([makerZip(src)], { type: 'application/zip' }), src.dir + '.zip');
    M.D.dirty = false; makerKeep();
    M.msg = $t('main.project.exported', { dir: esc(src.dir) });
    makerPaint('#makerNote');
  },
  makerload(v, w, el, e) {
    if (makerAt().D.dirty && makerAsk('makerload', e)) return;
    makerPaint('[data-act=makerload]');
    $('#makerDirPick').click();
  },
  makernew(v, w, el, e) {
    if (makerAt().D.dirty && makerAsk('makernew', e)) return;
    makerTake({ files: { 'mod.json': JSON.stringify(makerBlank().head) } }, '');
    makerPaint('[data-mk="head.name"]');
  },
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
  codexpick(v) { codexAt().id = v; codexPaint(); },
  // a name in a page: on to that thing's own page, and the page left is remembered for Back
  codexgo(v) {
    const C = codexAt(), to = C.all.find(e => e.id === v), now = codexNow();
    if (!to) return;
    if (now && now !== to) { C.back.push({ id: now.id, find: C.find }); if (C.back.length > 40) C.back.shift(); }
    codexTo(to);
  },
  codexback() { const C = codexAt(), prev = C.back.pop(), to = prev && C.all.find(e => e.id === prev.id); if (to) codexTo(to, prev.find); },
  askreset() {
    if (G.ruin || (G.over ? !isRestart(modalQueue[0]) : modalQueue.length)) return;
    const html = restartModal(true);
    ui.restart = { game: G, slot, html };
    if (G.over) { modalQueue[0] = html; paintModal(); } else showModal(html);
  },
  resetback() {
    if (!G.over || !isRestart(modalQueue[0])) return;
    ui.restart = null; modalQueue[0] = restartModal(false); paintModal();
  },
  reset(v, w, el, e) {
    // Only the campaign named on this question can be replaced.
    const r = ui.restart;
    if (!r || r.game !== G || r.slot !== slot || r.html !== modalQueue[0] || G.ruin || (e && e.detail > 1)) return;
    newGame(); afterLoad(); intro();
  },
  sagavictory() { if (isTriumph(modalQueue[0])) turnTriumph(gamesVictory()); },
  sagareward(v) {
    if (!isTriumph(modalQueue[0])) return;
    const offers = sagaBoons();
    if (offers.length && (!v || offers.includes(v))) turnTriumph(gamesOffer(offers, v), !!v);
  },
  sagaboon(v, w, el, e) {
    if (!isTriumph(modalQueue[0]) || (e && e.detail > 1) || !sagaBoon(v)) return;
    save();
    turnTriumph(gamesReward(v)); render();
  },
};

const CHANGES = {
  wager(v, val) { ui.wagers[v] = +val; },
  autorest(v, val, el) { G.autoRest = el.checked; save(); },
  slotname(v, val, el) {
    // Update just the text. Redrawing would swallow the click that ended the edit.
    nameSlot(+v, el.value);
    const i = slotInfo(+v), label = $(`#modalBox .savetile[data-v="${v}"] .st b`);
    if (i && label) { el.value = i.label; label.textContent = el.placeholder = saveName(i, +v); }
  },
  housename(v, val, el) {
    nameHouse(el.value); el.value = G.dynasty.house;
    const out = $('#visitOut');
    if (out) { out.value = houseCode(); $('#visitCopyStatus').textContent = $t('main.guest.changed'); }
  },
};

// What each kind of click sounds like. Anything not named here makes the plain click; '' is silent
// (it makes its own sound, or the thing it starts does).
const CLICK_SOUND = {
  makersection: 'tick', makeranswer: 'tick', makeroutcome: 'tick', makerjump: 'tick', makertoken: 'tick', makerremove: 'warn',
  jact: 'scroll', loretab: 'tick', lorepick: 'tick',
  cinenext: 'scroll', cineback: 'scroll', cineskip: 'tick', cinereplay: 'scroll',
  titlego: 'gate', titlenew: 'scroll', titlenews: 'scroll', titleset: 'scroll', titleexit: 'tick', titlereport: 'tick', titlelink: 'tick', mods: 'scroll', modadd: 'tick', modturn: 'tick', modremove: 'tick', modsreload: 'gate', modshelp: 'tick', menutitle: 'scroll', titlewalk: 'tick',
  sagaboon: 'gate', codex: 'scroll', menucodex: 'scroll', codexsec: 'tick', codexpick: 'tick', pgturn: 'scroll', panetab: 'tick', codexgo: 'tick', codexback: 'tick',
  visitcopy: '', visitcheck: '', visitadmit: '', visitgo: '',
  netcopy: '', netconnect: '', netmake: '', netman: '', netready: '',
  village: '', school: 'tick', regimen: 'tick', keepstaff: 'tick', sel: 'tick', rowsel: 'tick', dtab: 'tick', rtab: 'tick', dossier: 'tick', manjump: 'tick', pick: 'tick', cpick: 'tick', cstory: 'scroll', cterms: 'tick', tpick: 'tick', activity: 'tick', yard: 'tick', yardlabels: 'tick', practicefoe: 'tick', speed: 'tick',
  mbid: 'warn', mplacebid: '', msale: 'warn', mconfirmsale: '', mhold: '', mhaggle: '', mtry: '', morder: '',
  buy: 'coin', smithbuy: 'coin', smithgive: 'coin', smithsell: 'warn', smithclear: 'warn', smithconfirm: '', smithup: 'coin', smithorder: '', reforge: '', fit: '', strip: '', hire: 'coin', build: 'coin', gift: 'coin', sell: 'coin', tenter: 'coin',
  equip: 'gear', unequip: 'gear', pickperk: '', perkreroll: '', free: 'tick', grantfree: '', csend: 'gate',
  saveretry: 'tick', endday: '', forceend: '', makecamp: '', landuse: '', wildclick: '', landclick: '', landspot: '', landleave: '', landenter: '', landcont: 'tick', bigmap: 'scroll', campturn: 'scroll', wildgo: 'tick', chartpick: 'tick', chartmarch: 'scroll', manopen: 'tick', manback: 'tick', manturn: 'tick', skipdays: '', fight: '', tfight: '', order: '', pause: 'tick', actall: 'click', rsort: 'tick', help: 'scroll', bbest: 'tick', bfill: 'tick', bclear: 'tick', wagerset: 'tick', lfilter: 'tick', cbest: 'tick', msell: 'warn', fire: 'warn', slotcancel: 'tick', slotdel: 'warn', slotcopy: 'tick', slotrestore: 'warn', slotload: 'chime', fme: '', fhands: 'click', cutins: 'click', abil: 'tick', mute: '', tutarena: 'tick', evopt: 'scroll', skip: '', leavearena: 'tick',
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
  const cv = $('#wildCanvas'), row = e.target.closest && e.target.closest('#placeList .place');
  prov.listed = row ? row.dataset.v : null;      // (a place in the list beside the map, which the map then points out)
  if (e.target !== cv) { prov.mouse = null; return; }
  const r = cv.getBoundingClientRect();
  prov.mouse = { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height };
});
// A click on the sand while an ability is being announced cuts the announcement short.
document.addEventListener('click', e => {
  if (!fight || !fight.B || e.target.id !== 'arenaCanvas') return;
  const B = fight.B;
  if (B.kill) return;
  if (B.fatal) { if (B.fatal.t > B.fatal.second + 0.12) B.fatal.t = B.fatal.dur; return; }
  if (!B.hands && !B.over && !B.cut && B.intro <= 0 && !fight.finished) {
    const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) * 320 / r.width, y = (e.clientY - r.top) * 180 / r.height;
    const row = (B.hudRows || []).find(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    if (row) { B.watching = B.watching === row.f ? null : row.f; return; }
  }
  if (fight.B.pick && !fight.finished) { const o = fight.under; if (o && o.team !== 0 && !out(o)) ACTIONS.abtarget(fight.B.fighters.indexOf(o)); return; }      // choosing an ability: a click on a foe turns his man to face him
  if (fight.B.take && !fight.finished) { const o = fight.under; if (o && myMen(fight.B).includes(o)) ACTIONS.fme(fight.B.fighters.indexOf(o)); return; }      // the fight is asking whom he fights on as: a click on one of his own is the answer
  if (fight.B.cut) fight.B.cut.t = fight.B.cut.dur;
  else if (fight.B.intro > 0.5) fight.B.intro = 0.5;               // and one during the entrance sends the card away
  else if (fight.B.over && fight.B.outro > (fight.B.hands ? 1.6 : 0.8)) fight.B.outro = fight.B.outroEnd;      // and one when it is over goes on to the result (not the last blow of a man still striking)
});
// The mouse on the sand, while his hands are in the fight: the left button strikes for as long as it is held (and,
// pressed on one of theirs, sets his man to face that one); the right button, held and the mouse flicked, is his
// answer to a blow that is held over him (wardAim). While an ability is coming at him the same two are his answer to
// that (handDown, in combat.js).
// The sword that is the pointer is thrust forward on a click, and strikes sparks off its tip.
let swordJab = 0;
document.addEventListener('mousedown', e => {
  if (e.button !== 0 || e.defaultPrevented || motionOff() || e.target.closest?.('button:disabled, [aria-disabled="true"], .tipreason, [inert]')) return;
  const root = document.documentElement, at = ++swordJab;
  [['jab1', 0], ['jab2', 60], ['jab3', 120]].forEach(([c, t]) => setTimeout(() => { if (at === swordJab) { root.classList.remove('jab1', 'jab2', 'jab3'); root.classList.add(c); } }, t));
  setTimeout(() => { if (at === swordJab) root.classList.remove('jab1', 'jab2', 'jab3'); }, 200);
  const sp = document.createElement('div'); sp.className = 'tipspark'; sp.setAttribute('aria-hidden', 'true'); sp.style.left = e.clientX + 'px'; sp.style.top = e.clientY + 'px';
  for (let k = 0; k < 7; k++) { const a = -Math.PI * 0.75 + (k - 3) * 0.55, r = 10 + (k % 3) * 5, d = document.createElement('i'); d.style.setProperty('--dx', Math.round(Math.cos(a) * r) + 'px'); d.style.setProperty('--dy', Math.round(Math.sin(a) * r) + 'px'); sp.appendChild(d); }
  document.body.appendChild(sp); setTimeout(() => sp.remove(), 400);
});
document.addEventListener('mousedown', e => {
  if (!fight || fight.finished || e.target.id !== 'arenaCanvas' || (e.button !== 0 && e.button !== 2) || !handsLive()) return;
  e.preventDefault();
  if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
  const B = fight.B, o = fight.under;
  // early in a fight, the button pressed on another man of his own: he fights as that man instead (and strikes at nothing, which would settle it)
  if (e.button === 0 && o && o !== B.me && maySwap(B) && myMen(B).includes(o)) { SFX.ui('tick'); ACTIONS.fme(B.fighters.indexOf(o)); return; }
  if (e.button === 0) { if (o && o.team !== 0 && !out(o) && B.me.lock !== o && faceFoe(B, o)) SFX.ui('tick'); handDown(B, 'strike'); const r = e.target.getBoundingClientRect(); fight.drag = { x: e.clientX, y: e.clientY, w: r.width, up: 0, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }], path: [[0, 0]] }; handRose(B, { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, r: AIM_DRAG }); }
  else { const r = e.target.getBoundingClientRect(); fight.ward = { x: e.clientX, y: e.clientY, mx: e.clientX, my: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height, m: B.moment }; handRose(B, { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height, r: AIM_DRAG, ward: true }); }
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
  const dx = D.mx - D.x, dy = D.my - D.y;
  if (Math.hypot(dx, dy) < D.w * AIM_DRAG) return;
  if (M && !M.said && handWard(B, mouseWay(dx, dy))) SFX.ui('tick');
  else if (!M && f.coach && !D.warned && f.coach.result !== 'blocked' && f.coach.time <= 0) {
    D.warned = true; blockResult(f.coach, 'early');
  }
}
// Where the mouse is over the sand, in the fight's own units, so that a man can be looked at.
document.addEventListener('mousemove', e => {
  if (!fight) return;
  const cv = $('#arenaCanvas'), r = cv.getBoundingClientRect();
  fight.mouse = e.target === cv ? { u: (e.clientX - r.left) / r.width, v: (e.clientY - r.top) / r.height } : null;
  if (fight.drag && !fight.finished) { const D = fight.drag, P = D.pts, now = performance.now(); P.push({ x: e.clientX, y: e.clientY, t: now }); while (P.length > 2 && now - P[0].t > AIM_SPAN) P.shift(); if (!D.up && D.path.length < 60) D.path.push([(e.clientX - D.x) / D.w, (e.clientY - D.y) / D.w]); }      // (where it has been lately, and the whole line of it: dragAim)
  if (fight.ward) {
    fight.ward.mx = e.clientX; fight.ward.my = e.clientY;
    if (fight.coach && handsLive()) wardAim(fight);      // a quick flick may be over before the next frame
  }
});
// The sliders for sound and music: heard as they are moved, and a note struck when one is let go, to judge it by.
document.addEventListener('input', e => { const el = e.target.closest && e.target.closest('input[data-vol]'); if (el) setVol(el.dataset.vol, +el.value, el); });
document.addEventListener('input', e => { if (e.target.id === 'visitIn' && ui.visitCheck) showVisitCheck(null); });
document.addEventListener('change', e => {
  const sl = e.target.closest('input[data-vol]');
  if (sl) { SFX.init(); if (!ui.musicBegun) { ui.musicBegun = true; if (!fight) SFX.music(G && G.field ? 'wild' : 'ludus'); } setVol(sl.dataset.vol, +sl.value, sl); if (sl.dataset.vol !== 'music') SFX.ui('tick'); return; }
  const el = e.target.closest('[data-chg]');
  if (el && CHANGES[el.dataset.chg]) { CHANGES[el.dataset.chg](el.dataset.v, el.value, el); renderTutor(); }
});

// A house newly founded is shown how it came to you (the opening: intro.js), and then told the trade.
function intro() { if (typeof cinePlay === 'function' && G.dynasty.gen === 1) cinePlay('opening', introNotice); else introNotice(); }
function showLesson() {
  const t = G.tut;
  if (!t || !t.on || t.step >= TUT.games || fight || G.field || modalQueue.length) return;
  if (!canBeginTutorial()) { t.on = false; save(); return; }
  // Start and resume at the school, with the saved fighter and the relevant controls in view.
  ui.man = null; ui.tab = 'ludus'; ui.school = ui.schoolNext = false;
  const g = byId(t.id);
  ui.sel = g && canTrainHere(g) ? g.id : G.roster.find(canTrainHere).id;
  ui.dtab = guidedPractice(ui.sel) ? 'orders' : 'stats';
  if (ui.pgSel) delete ui.pgSel.roster;
  villagePlace('ludus'); render();
}
function introNotice() {
  showModal(`<section class="tourstart">
    <canvas aria-hidden="true" data-evart="ludus" width="1180" height="380"></canvas>
    <header><small>${$t('main.introNotice.welcome')}</small><h2>${esc(G.dynasty.house || G.label || '') || $t('main.introNotice.ludus_magnus')}</h2></header>
    <p>${$t('main.introNotice.basics')}</p>
    <ol>${tutorialSteps().map(([sign, title]) => `<li>${sign}${title}</li>`).join('')}</ol>
    <div class="row lessonstart"><button class="primary" data-act="tutstart">${$t('main.introNotice.start')}</button><button data-act="close">${$t('main.introNotice.skip')}</button></div>
    <footer>${campSign('help')}${$t('main.introNotice.replay')}</footer>
  </section>`);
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
    return $t('main.DEV.fame.fame_is_now_fame_name', { fame: G.fame, name: TIERS[tier()].name });
  },
  days: v => {
    let n = 0;
    const stop = () => v === 'games' ? isGamesDay() : v === 'festival' ? G.festival.day === G.day : n >= +v;
    do { if (G.denarii < 0) G.denarii = 0; endDay(); G.pendingEvent = null; n++; } while (!stop() && !G.over && !G.ruin && n < 40);
    return $t('main.DEV.days.advanced_n_week_v_to_week_day', { n, v: n === 1 ? '' : 's', day: G.day });
  },
  heal: () => { G.roster.forEach(g => { g.hp = maxHp(g); g.fatigue = 0; g.injury = 0; g.morale = 85; g.foughtDay = -1; }); return $t('main.DEV.heal.everyone_is_healed_rested'); },
  stats: v => { const g = devSel(); if (!g) return $t('main.DEV.stats.no_fighter'); STATS.forEach(k => { g.stats[k] = clamp(g.stats[k] + +v, 2, STAT_CAP); }); g.hp = maxHp(g); return $t('main.DEV.stats.name_every_stat_v_v2', { name: g.name, v: +v >= 0 ? '+' : '', v2: v }); },
  rank: () => { const g = devSel(); if (!g) return $t('main.DEV.stats.no_fighter'); if (g.rank >= RANKS.length - 1) return $t('main.DEV.rank.name_is_already_a_name2', { name: g.name, name2: RANKS[RANKS.length - 1].name }); g.xp = RANKS[g.rank + 1].xp; checkRank(g); return $t('main.DEV.rank.name_is_now_a_name2_with_a_perk', { name: g.name, name2: RANKS[g.rank].name }); },
  wins: () => { const g = devSel(); if (!g) return $t('main.DEV.stats.no_fighter'); g.wins += 3; G.tally.wins += 3; return $t('main.DEV.wins.name_has_wins_victories', { name: g.name, wins: g.wins }); },
  recruit: v => {
    const g = welcome(makeGladiator(v === 'champion' ? FINAL_BUDGET : ENEMY_BUDGET[tier()] + 2));
    if (v === 'champion') { g.rank = 3; g.xp = RANKS[3].xp; g.wins = 12; SLOTS.forEach(sl => { g.gear[sl] = makeItem(sl, 5, g.cls); }); g.hp = maxHp(g); }
    addStory(g, $t('main.DEV.recruit.appeared_out_of_nowhere')); G.roster.push(g); ui.sel = g.id;
    return `${g.name} the ${CLASSES[g.cls].name} joins${G.roster.length > capacity() ? $t('main.DEV.recruit.over_the_barracks_limit') : ''}.`;
  },
  remove: () => { const g = devSel(); if (!g) return $t('main.DEV.stats.no_fighter'); G.roster = G.roster.filter(x => x !== g); departed(g, 'sold'); return $t('main.DEV.remove.name_is_gone_his_gear_is_in_the', { name: g.name }); },
  hurt: () => { const g = devSel(); if (!g) return $t('main.DEV.stats.no_fighter'); g.injury = 4; g.hp = Math.round(maxHp(g) * 0.2); g.fatigue = 90; return $t('main.DEV.hurt.name_is_injured_for_4_weeks_and', { name: g.name }); },
  bond: v => { const a = G.roster[0], b = G.roster[1]; if (!a || !b) return $t('main.DEV.bond.needs_two_fighters'); return makeBond(a, b, v) ? `${a.name} and ${b.name}: ${v === 'friend' ? $t('main.DEV.bond.sworn_friends') : $t('main.DEV.bond.bitter_rivals')}.` : $t('main.DEV.bond.those_two_cannot_bond_already'); },
  kit: v => { const g = devSel(); if (!g) return $t('main.DEV.stats.no_fighter'); stripGear(g); SLOTS.forEach(sl => { g.gear[sl] = makeItem(sl, +v, g.cls); }); return $t('main.DEV.kit.name_wears_a_full_rarity_set', { name: g.name, RARITY: RARITY[+v] }); },
  loot: () => { for (let i = 0; i < 6; i++) { const sl = pick(SLOTS); G.armoury.push(makeItem(sl, rint(0, 6), pick(G.roster.length ? G.roster.map(g => g.cls) : Object.keys(CLASSES)))); } return $t('main.DEV.loot.six_random_pieces_added_to_the'); },
  smith: v => { if (v === 'restock') { genSmith(); return $t('main.DEV.smith.the_blacksmith_has_new_stock'); } G.smith.level = clamp(G.smith.level + 1, 0, 4); genSmith(); return $t('main.DEV.smith.blacksmith_is_now_a_smith_names', { SMITH_NAMES: SMITH_NAMES[G.smith.level].toLowerCase() }); },
  fac: v => { Object.keys(G.fac).forEach(k => { G.fac[k] = v === 'max' ? facMax(k) : v === 'zero' ? 0 : clamp(G.fac[k] + 1, 0, facMax(k)); }); return $t('main.DEV.fac.facilities') + Object.entries(G.fac).map(([k, l]) => k + ' ' + l).join(', ') + '.'; },
  staff: v => { if (v === 'none') { G.staff = {}; return $t('main.DEV.staff.all_staff_dismissed'); } Object.keys(STAFF_ROLES).forEach(r => { G.staff[r] = { name: pick(STAFF_NAMES), skill: 3, wage: 0 }; }); return $t('main.DEV.staff.a_master_of_every_trade_is_hired'); },
  ration: v => { G.ration = +v; return `Rations: ${RATIONS[G.ration].name}.`; },
  favour: v => { Object.keys(G.patrons).forEach(k => favor(k, +v)); return $t('main.DEV.favour.patron_favour_join', { join: Object.entries(G.patrons).map(([k, f]) => k + ' ' + f).join(', ') }); },
  feud: () => { const H = pick(G.houses); feud(H, 50); return $t('main.DEV.feud.feud_with_name_is_now_grudge', { name: houseDef(H.id).name, grudge: H.grudge }); },
  games: v => {
    if (v) G.festival = { day: G.day, type: v };
    genBouts(); ui.tab = 'arena'; villagePlace('arena');
    return v ? $t('main.DEV.games.held_this_week_name', { name: FESTIVALS[G.festival.shown || v].name }) : $t('main.DEV.games.ordinary_games_are_held_this');
  },
  event: v => {
    const E = EVENTS[v];
    if (!E.can()) return $t('main.DEV.event.title_is_not_possible_right_now', { title: E.title });
    if (modalQueue.length) return $t('main.DEV.event.close_the_open_dialog_first');
    G.pendingEvent = { id: v, c: E.make() };
    return `Event: ${E.title}.`;
  },
  legacy: v => { G.dynasty.points += +v; return $t('main.DEV.legacy.the_house_holds_points_legacy', { points: G.dynasty.points }); },
  boon: () => { const left = Object.keys(BOONS).filter(b => !G.dynasty.boons.includes(b)); if (!left.length) return $t('main.DEV.boon.the_house_already_holds_every'); const b = pick(left); G.dynasty.boons.push(b); return $t('main.DEV.boon.boon_gained_name_it_applies_from', { name: BOONS[b].name }); },
  ruin: () => { if (G.ruin) return $t('main.DEV.ruin.the_succession_is_already_under'); if (modalQueue.length) return $t('main.DEV.event.close_the_open_dialog_first'); G.denarii = Math.min(G.denarii, -1); beginRuin(); return $t('main.DEV.ruin.the_creditors_come'); },
  fight: v => {
    if (!fight || fight.finished) return $t('main.DEV.fight.no_fight_is_in_progress');
    fight.B.fighters.filter(f => f.team === (v === 'win' ? 1 : 0) && !f.down && !f.yielded).forEach(f => { f.hp = 1; });
    return v === 'win' ? $t('main.DEV.fight.the_opposition_is_on_its_last') : $t('main.DEV.fight.your_side_is_on_its_last_legs');
  },
  tutorial: () => { beginTutorial(); return $t('main.DEV.tutorial.the_steward_is_back_at_step_one'); },
};

function devPanel() {
  const b = (label, cmd, arg, title) => `<button data-act="dev" data-v="${cmd}" data-w="${arg === undefined ? '' : arg}"${title ? $t('main.devPanel.b.title_title', { title }) : ''}>${label}</button>`;
  const g = devSel();
  const sec = (name, html) => `<h4>${name}</h4><div>${html}</div>`;
  return `<div class="row" style="margin-bottom:4px"><b class="gold" style="flex:1;letter-spacing:.1em">${$t('main.devPanel.dev_tools')}</b><button data-act="devclose">${$t('main.devPanel.close_shift_y')}</button></div>
    <div class="dim">${$t('main.devPanel.week_day_denarii_den_fame_fame', { day: G.day, denarii: G.denarii, fame: G.fame, name: TIERS[tier()].name, debtDays: G.debtDays, graceDays: graceDays(), ordinal: ordinal(G.dynasty.gen), v: isGamesDay() ? $t('main.calendar.this_week') : $t('main.devPanel.in_daystogames', { daysToGames: daysToGames() }), replace: FESTIVALS[G.festival.type].name.replace('The ', ''), day2: G.festival.day })}</div>
    ${ui.devMsg ? `<div class="devmsg">${ui.devMsg}</div>` : ''}
    ${sec($t('main.helpModal.pages.money'), b('+100', 'money', 100) + b('+1,000', 'money', 1000) + b('+10,000', 'money', 10000) + b('-300', 'money', -300))}
    ${sec($t('main.finishFight.fame'), b('+50', 'fame', 50) + b('+250', 'fame', 250) + b($t('main.devPanel.next_arena'), 'fame', 'tier') + b($t('main.devPanel.emperors_summons'), 'fame', 'final'))}
    ${sec($t('main.helpModal.pages.time'), b('+1 week', 'days', 1) + b('+5 weeks', 'days', 5) + b($t('main.devPanel.to_games'), 'days', 'games') + b($t('main.devPanel.to_festival'), 'days', 'festival'))}
    ${sec($t('main.devPanel.selected_fighter_v', { v: g ? ': ' + g.name : '' }), b('Stats +3', 'stats', 3) + b('Stats -3', 'stats', -3) + b($t('main.devPanel.rank_up'), 'rank') + b('+3 wins', 'wins') + b($t('main.devPanel.injure'), 'hurt') + b($t('main.devPanel.remove'), 'remove')
      + '<br>' + [0, 2, 4, 6].map(r => b($t('main.devPanel.rarity_kit', { RARITY: RARITY[r] }), 'kit', r)).join(''))}
    ${sec($t('main.devPanel.roster'), b($t('main.devPanel.heal_all'), 'heal') + b($t('main.devPanel.add_recruit'), 'recruit') + b($t('main.devPanel.add_champion'), 'recruit', 'champion') + b($t('main.devPanel.befriend_first_two'), 'bond', 'friend') + b($t('main.devPanel.rival_first_two'), 'bond', 'rival'))}
    ${sec($t('main.TAB_NAMES.ludus.ludus'), b('Facilities +1', 'fac', 'up') + b($t('main.devPanel.max'), 'fac', 'max') + b($t('main.devPanel.reset'), 'fac', 'zero') + b($t('main.devPanel.hire_all_staff'), 'staff', 'all') + b($t('main.devPanel.dismiss_staff'), 'staff', 'none')
      + '<br>' + RATIONS.map((r, i) => b(r.name, 'ration', i)).join(''))}
    ${sec($t('main.TAB_NAMES.smith.blacksmith'), b('Level +1', 'smith', 'up') + b($t('main.devPanel.restock'), 'smith', 'restock') + b($t('main.devPanel.6_random_pieces'), 'loot'))}
    ${sec($t('main.devPanel.patrons_and_rivals'), b('Favour +30', 'favour', 30) + b('Favour -30', 'favour', -30) + b($t('main.devPanel.start_a_feud'), 'feud'))}
    ${sec($t('main.devPanel.games_this_week'), b($t('main.devPanel.ordinary'), 'games', '') + Object.keys(FESTIVALS).map(k => b(FESTIVALS[k].name.replace('The ', ''), 'games', k)).join(''))}
    ${sec($t('main.devPanel.fight_in_progress'), b($t('main.devPanel.win_it'), 'fight', 'win') + b($t('main.devPanel.lose_it'), 'fight', 'lose'))}
    ${sec($t('main.devPanel.events'), Object.keys(EVENTS).map(id => `<button class="${EVENTS[id].can() ? '' : 'off'}" data-act="dev" data-v="event" data-w="${id}" title="${esc(EVENTS[id].title)}">${id}</button>`).join(''))}
    ${sec($t('main.viewChronicle.tabs.dynasty'), b('+50 legacy', 'legacy', 50) + b($t('main.devPanel.random_boon'), 'boon') + b($t('main.devPanel.send_the_creditors'), 'ruin'))}
    ${sec($t('main.devPanel.other'), b($t('main.devPanel.restart_tutorial'), 'tutorial'))}`;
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
// alone: 1 to 5 for his abilities. Then the fight's own: the numbers while an ability or a man is chosen (and Q to
// hold the charge), C for the cloth, P to pause (and Space, for whoever is only
// watching), L for the log, the full stop to step it on, the square brackets for its speed.
const fightKeysOn = () => !!(fight && !fight.finished && $('#modal').hidden && !$('#arena').hidden);
// A button has the keyboard because he is going about the buttons with it (and not because he clicked one a while ago).
const onButton = () => !!(document.activeElement && document.activeElement.matches('button, .tipreason, #arenaLog [tabindex]') && document.documentElement.classList.contains('tabbing'));
// Tab is the next foe along (with Shift, the one before) while his hands are in a running fight and he is not going
// about the buttons with the keyboard. It is taken before anything else hears it, so that the page does not take it for
// the start of that (a11y.js); paused, or while the fight waits on him, Tab is the browser's again.
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || e.target === $('#arena') || !fightKeysOn() || !(handsLive() || picking()) || onButton()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
  if (!e.repeat && faceNext(fight.B, e.shiftKey ? -1 : 1)) { SFX.ui('tick'); if (fight.B.pick) paintOrders(); }
}, true);
document.addEventListener('keydown', e => {
  if (!fight || fight.finished || e.ctrlKey || e.altKey || e.metaKey || $('#arena').hidden) return;
  if (!$('#modal').hidden) {                  // the book is open over the fight: Esc or Enter shuts it, and nothing else reaches the sand
    if (e.key === 'Enter' && document.activeElement && document.activeElement.matches('button, [role=button], input, select, textarea, summary')) return;
    if (!e.repeat && (e.key === 'Escape' || e.key === 'Enter') && $('#modalBox [data-act=close]')) { e.preventDefault(); $('#modalBox [data-act=close]').click(); }
    return;
  }
  const B = fight.B, hand = HAND_CODES[e.code], mine = !!(B.hands && B.me && !B.over && B.intro <= 0 && !B.take && !B.pick);
  if (hand && mine) {      // his own man's keys
    e.preventDefault();
    if (e.repeat || fight.paused) return;
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();      // (a button clicked a while ago does not keep the keyboard)
    fight.keys[hand] = true;
    return;
  }
  if (e.repeat && e.key !== '.') return;      // a key held down repeats itself: that steps the fight on, and does nothing else (held, C would throw in the cloth and answer its own "sure?")
  if (e.key === 'F1' || e.key === 'h' || e.key === 'H') { e.preventDefault(); ACTIONS.help(); return; }      // (H lies beside the strike key: while he is striking, the book is F1)
  if (B.take && /^[1-9]$/.test(e.key)) { const m = myMen(B)[+e.key - 1]; if (m) { e.preventDefault(); ACTIONS.fme(B.fighters.indexOf(m)); } }
  else if (B.pick && /^[1-5]$/.test(e.key)) { e.preventDefault(); ACTIONS.abpick(+e.key - 1); }
  else if (B.pick && (e.key === 'q' || e.key === 'Q')) { e.preventDefault(); ACTIONS.abhold(); }
  else if (mine && /^[1-5]$/.test(e.key)) { e.preventDefault(); if (!fight.paused && B.me.abl[+e.key - 1]) handDown(B, 'cast', +e.key - 1); }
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
  fight.keys[hand] = false;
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
  if (e.key === 'Escape' && !e.isComposing && makerOpen()) {
    e.preventDefault();
    if (!e.repeat) { if (makerAt().arm) ACTIONS.makercancel(); else ACTIONS.makerback(); }
    return;
  }
  if (e.key === 'Escape' && !e.isComposing && atFriend()) {
    e.preventDefault(); ACTIONS.netback(); return;
  }
  if (e.key === 'Escape' && !e.isComposing && (atExchange() || at.id === 'logText') && /^(INPUT|TEXTAREA)$/.test(at.tagName)) {
    e.preventDefault(); at.blur(); closeModal(); return;
  }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) && at.type !== 'checkbox') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const press = el => { if (el && !el.disabled) { e.preventDefault(); el.click(); } };
  // A key held down repeats itself. That walks the lanista and runs down a list, and nothing else: a day is not ended
  // twice, nor a second man bought, nor a notice sent away unread, because a finger rested on the key.
  const held = e.repeat && !/^Arrow/.test(k);
  if (!$('#modal').hidden) {
    if (k === ' ' && at.matches('.heirbody, .triumphbody, .restartbody, .modsbody')) return;
    if (held) {
      if (k === 'Enter' && at.closest('.perkbox, .freedom, .marketdialog, .assignment, .taproom, .exchange, .inheritance, .triumph, .restart, .mods, .maker, .ev')) e.preventDefault();      // Enter also presses a focused button by default
      return;
    }
    if (k === 'Escape' && modsOpen() && ui.modAsk) { press($('.modask [data-act=modcancel]')); return; }
    if (k === 'Escape' && !e.isComposing) {
      const back = $('#modalBox [data-act=slotcancel], #modalBox [data-act=qcancel], #modalBox .res [data-act=leavearena]');
      if (back) { press(back); return; }
    }
    // A lone Begin again button must never be pressed by a key meant to dismiss a notice.
    if (isRestart(modalQueue[0])) {
      if (k === 'Escape') press($('#modalBox .restartsafe'));
      return;
    }
    const btns = [...document.querySelectorAll('#modalBox button:not(:disabled)')], opts = [...document.querySelectorAll('#modalBox [data-act=evopt]')];
    if ((k === 'q' || k === 'j') && journalUp()) { e.preventDefault(); closeModal(); }
    else if ((k === 'Enter' || k === ' ') && at.tagName !== 'BUTTON' && !at.closest('.lb') && $('#modalBox .res:not(.practiceReport)')) press($('#modalBox [data-act=leavearena]'));
    else if ((k === 'Enter' || k === ' ') && !opts.length && btns.length === 1 && btns[0].dataset.act === 'close' && at.tagName !== 'BUTTON' && at.tagName !== 'SUMMARY') press(btns[0]);
    else if (k === 'Escape') press($('#modalBox [data-act=close]'));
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
  if (held && k === 'Enter' && at.closest('.powers, .rivalsdesk')) { e.preventDefault(); return; }
  if (villageKey(e, true)) { e.preventDefault(); return; }
  if (held) return;
  if (k === 'h' || k === 'F1') { e.preventDefault(); SFX.ui('scroll'); ACTIONS.help(); return; }
  if (k === 'j') { e.preventDefault(); ACTIONS.journal(); return; }
  if (G.field) { if (k === 'q') { e.preventDefault(); ACTIONS.quests(); } else if (k === 'e') press($('#camp [data-act=makecamp]')); else if (k === 'f') press($('#wilds [data-act=landuse]')); else if (k === 'v') press($('#camp [data-act=landenter]')); else if (prov.scene && /^[1-9]$/.test(k)) press(document.querySelectorAll('#landPanel [data-act=evopt]')[+k - 1]); else if (prov.scene && (k === 'Enter' || k === ' ') && at.tagName !== 'BUTTON') press($('#landPanel [data-act=landcont]')); else if (prov.scene && k === 'Escape') press($('#landOut [data-act=landleave]')); else if (k === 'm') { e.preventDefault(); SFX.ui('scroll'); ACTIONS.bigmap(); } else if (k === 'r') { e.preventDefault(); SFX.ui('tick'); if (prov.big) ACTIONS.chartpick('home'); else ACTIONS.wildgo('home'); } else if (k === 'Escape' && prov.big) ACTIONS.bigmap(); return; }           // out in the country, E makes camp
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
  if (ui.tab === 'arena' && k === 'Enter' && at.tagName !== 'BUTTON') return press($('#view [data-act=fight], #view [data-act=tfight]'));
  if (k === 'b' && ui.tab === 'market') return press($('#view [data-act=buy]'));
  if (k === 'b' && ui.tab === 'smith') return press($('#view [data-act=smithbuy]'));
  if (k === 'b' && ui.tab === 'contracts') return press($('#view [data-act=cbest]'));
  if (/^[1-5]$/.test(k) && ui.tab === 'ludus') return press($(`#view .lrow.sel .acts button:nth-child(${k})`));
  if (k === 'f' && ui.tab === 'ludus') return press($('#view .dossier [data-act=manopen]'));
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && ui.tab === 'ludus' && !ui.school && !onStreet()) {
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
  const at = document.activeElement || document.body;
  if (e.defaultPrevented || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) || at.closest('#codexPage, #notices, [contenteditable]')) return;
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
const MODDING_URL = 'https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/main/modding/README.md';      // how to make a mod
// Where the game is followed, talked of and sold: each its address and its mark (an SVG path on 24 by 24), a small button at
// the foot of the main menu. The addresses are those of the sites themselves until the game has its own place on each (a
// mock-up); the marks are Simple Icons' (CC0).
const NEWS_VERSION = '0.1.0', NEWS_DAY = '20 December 2026';      // the update shown on the main menu (titleNews)
const SOCIAL = {
  site: ['https://cheesuscrustboymillionare.github.io/ludus-magnus/', 'M12 1.5 23 7.5H1zM2 8.5h20v2.2H2zM3.7 11.7h2.6v7.6H3.7zM8.37 11.7h2.6v7.6H8.37zM13.03 11.7h2.6v7.6h-2.6zM17.7 11.7h2.6v7.6h-2.6zM1.5 20.3h21v2.2h-21z'],      // the game's own website (for now where the game is published; its mark is a temple's front, drawn for it)
  discord: ['https://discord.com/', 'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z'],
  steam: ['https://store.steampowered.com/', 'M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z'],
  x: ['https://x.com/', 'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z'],
  bluesky: ['https://bsky.app/', 'M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026'],
  youtube: ['https://www.youtube.com/', 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z'],
  tiktok: ['https://www.tiktok.com/', 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z'],
  reddit: ['https://www.reddit.com/', 'M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z'],
};
const canFull = () => !DESKTOP && !!(document.documentElement.requestFullscreen && document.fullscreenEnabled);
const isFull = () => !!document.fullscreenElement;
// In a browser's full screen Escape belongs to the browser: it leaves full screen, and never reaches the game.
const escFree = () => DESKTOP || !isFull();
function escHints() { document.querySelectorAll('[data-key="Esc"], [data-nokey="Esc"]').forEach(b => { if (escFree()) { b.dataset.key = 'Esc'; delete b.dataset.nokey; } else { b.dataset.nokey = 'Esc'; delete b.dataset.key; } }); }
const menuOpen = () => modalQueue.length > 0 && modalQueue[0].startsWith('<div class="menu">');
function menuStats() {
  const rows = [], add = (a, b) => rows.push([a, b]), num = n => (+n || 0).toLocaleString('en');
  const w = G.tally.wins, l = G.tally.losses, men = G.roster, best = men.slice().sort((a, b) => b.wins - a.wins)[0];
  add($t('main.menuStats.week'), num(G.day) + (G.dynasty.gen > 1 ? $t('main.menuStats.ordinal_generation', { ordinal: ordinal(G.dynasty.gen) }) : ''));
  add($t('main.viewRivals.standing'), $t('main.menuStats.name_num_fame', { name: TIERS[tier()].name, num: num(G.fame) }));
  add($t('main.savesModal.purse'), $t('main.menuStats.num_denarii', { num: num(G.denarii) }));
  add($t('main.menuStats.bouts_won_and_lost'), $t('main.menuStats.num_and_num2_v', { num: num(w), num2: num(l), v: w + l ? $t('main.menuStats.v_won', { v: Math.round(100 * w / (w + l)) }) : '' }));
  add($t('main.menuStats.fighters_in_the_school'), $t('main.menuStats.length_of_capacity', { length: men.length, capacity: capacity() }));
  add($t('main.menuStats.kills_by_the_men_you_have_now'), num(men.reduce((n, g) => n + (g.kills || 0), 0)));
  if (best && best.wins) add($t('main.viewChronicle.honours.most_victories'), `${esc(best.name)}, ${best.wins}`);
  add($t('main.menuStats.men_lost_on_the_sand'), num((G.fallen || []).length));
  add($t('main.menuStats.quests_done_for_the_town'), num(G.questsDone || 0));
  add($t('main.menuStats.journeys_seen_through'), num(men.filter(g => QUESTS[g.questDone]).length));
  try { const M = wildMap(); add($t('main.menuStats.places_dealt_with_in_the'), num(M.cleared || 0)); add($t('main.menuStats.regions_made_safe'), num(Object.keys(M.safe || {}).length)); add($t('main.menuStats.unique_pieces_found'), num((M.relics || []).length)); } catch (e) { /* no map yet */ }
  try { add($t('main.menuStats.legacy'), num(legacyScore())); } catch (e) { /* not reckoned yet */ }
  return `<table class="mstats">${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
}
// Gilt marks beside the actions. The campaign, archive and replay pages share the same buttons.
function menuSign(kind) {
  const lines = {
    resume: 'M6 3L20 12 6 21Z',
    save: 'M3 3H17L21 7V21H3ZM8 3V10H16V3M8 21V15H16V21',
    saves: 'M3 6H21V12H3ZM3 15H21V21H3ZM7 9H9M7 18H9M5 3H19',
    settings: 'M2 6H7M11 6H22M2 12H14M18 12H22M2 18H6M10 18H22M7 4H11V8H7ZM14 10H18V14H14ZM6 16H10V20H6Z',
    stats: 'M2 21H22M4 18V12H7V18M10.5 18V4H13.5V18M17 18V8H20V18',
    back: 'M11 5L4 12 11 19M4 12H21',
    exit: 'M12 4H4V20H12M10 12H22M17 7L22 12 17 17',
    sound: 'M3 9H7L12 4V20L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
  };
  return lines[kind] ? `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${lines[kind]}"/></svg>` : campSign(kind);
}
const menuHands = () => fight && !fight.finished ? !!fight.B.hands : !ui.watch;
function menuModal() {
  const page = ui.menuPage || 'main', inFight = !!(fight && !fight.finished);
  const item = (act, label, note, o = {}) => `<button class="mitem${o.cls ? ' ' + o.cls : ''}" data-act="${act}"${o.v ? ` data-v="${o.v}"` : ''}${o.w ? ` data-w="${o.w}"` : ''}${o.off ? ' disabled' : ''}${o.pressed !== undefined ? ` data-toggle aria-pressed="${!!o.pressed}"` : ''}>
    ${act === 'cinereplay' ? `<canvas class="cinepic" data-story="${o.v}" width="96" height="48" aria-hidden="true"></canvas>` : o.icon ? menuSign(o.icon) : ''}<span><b>${label}</b>${note ? `<small>${note}</small>` : ''}</span>${o.key ? `<kbd>${o.key}</kbd>` : ''}</button>`;
  const back = item('menupage', $t('main.renderTutor.back'), '', { v: 'main', icon: 'back' });
  const bar = name => `<div class="mbar">${titleCrest()}<h2>${name}</h2>${back}</div>`;
  if (page === 'settings') {
    const net = !!(fight && fight.net), hands = menuHands();
    const sw = (act, label, on, yes, no) => {
      const lock = net && (act === 'cutins' || act === 'fatalities') ? ' disabled=""' : '';
      return `<button class="mswitch" data-act="menuset" data-v="${act}" data-toggle aria-pressed="${!!on}"${lock}>
        <span><b>${label}</b>${yes ? `<small>${on ? yes : no}</small>` : ''}</span>
        <i aria-hidden="true">${on ? $t('main.menuModal.sw.on') : $t('main.menuModal.sw.off')}</i></button>`;
    };
    return `<div class="menu">${bar($t('main.menuModal.settings'))}
      <h3 class="mhead">${$t('main.menuModal.menusign_audio', { menuSign: menuSign('sound') })}</h3>
      <div class="maudio">${volSlider('sound')}${volSlider('music')}</div>
      <div class="mcolumns msettings">
        <section><h3 class="mhead">${campSign('swords')}${$t('main.menuModal.play')}</h3><div class="mlist">
          ${item('menuset', $t('main.menuModal.language'), LANGS[LANG], { v: 'lang', cls: 'mlang', off: inFight || Object.keys(LANGS).length < 2 })}
          <div class="mmode" role="group" aria-labelledby="modeLabel"><b id="modeLabel">${$t('main.helpModal.pages.in_a_fight')}</b>
            ${item('menuset', $t('main.menuModal.fight'), '', { v: 'fhands', cls: 'mchoice', w: 'fight', pressed: hands, off: net })}
            ${item('menuset', $t('main.tutorial.watch'), '', { v: 'fhands', cls: 'mchoice', w: 'watch', pressed: !hands, off: net })}</div>
          ${sw('cutins', $t('main.menuModal.cut_ins_when_an_ability_is_used'), !ui.noCut)}
          ${sw('fatalities', $t('main.menuModal.fatality_close_ups'), !ui.noFatal)}
          ${canFull() ? sw('fullscreen', $t('main.renderTop.full_screen'), isFull()) : ''}
          ${PLAYTEST.key ? sw('playtest', $t('main.menuModal.playtest_counts'), !playtest.off, $t('main.menuModal.on_what_is_done_in_the_game_is'), $t('main.menuModal.off_nothing_is_sent')) : ''}
        </div></section>
        <section><h3 class="mhead">${campSign('eye')}${$t('main.menuModal.pictures')}</h3><div class="mlist">
          ${sw('glow', $t('main.menuModal.light_that_glows_in_the_pictures'), shadeOn.glow, $t('main.menuModal.on_a_flame_lights_the_air_round'), $t('main.menuModal.off_light_stays_where_it_is'))}
          ${sw('bend', $t('main.menuModal.heat_and_water_that_move'), shadeOn.bend, $t('main.menuModal.on_the_air_swims_over_a_fire'), $t('main.menuModal.off_the_picture_holds_still'))}
          ${sw('mirror', $t('main.menuModal.water_that_mirrors'), shadeOn.mirror, $t('main.menuModal.on_what_stands_in_water_or_by_it'), $t('main.menuModal.off_water_as_it_is_painted'))}
          ${sw('mood', $t('main.menuModal.the_colour_of_the_hour'), shadeOn.mood, $t('main.menuModal.on_colours_turn_with_the_hour'), $t('main.menuModal.off_colours_as_they_are_painted'))}
          ${sw('smooth', $t('main.menuModal.smoothed_edges_in_the_pictures'), shadeOn.smooth, $t('main.menuModal.on_slopes_are_drawn_as_lines'), $t('main.menuModal.off_every_dot_is_square'))}
        </div></section>
      </div>
      <p class="mnote">${$t('main.menuModal.these_are_kept_on_this_v_for', { v: DESKTOP ? $t('main.menuModal.computer') : $t('main.menuModal.browser') })}</p></div>`;
  }
  if (page === 'shown') {
    const seen = (G.dynasty && G.dynasty.cines) || {};
    return `<div class="menu">${bar($t('main.menuModal.what_you_were_shown'))}<div class="mlist mreplays">
      ${item('cinereplay', $t('main.menuModal.the_opening'), $t('main.menuModal.how_the_school_came_to_you'), { v: 'opening' })}
      ${seen.arena ? item('cinereplay', $t('main.menuModal.the_arena'), $t('main.menuModal.the_first_sight_of_it'), { v: 'arena' }) : ''}
      ${seen.summons ? item('cinereplay', $t('main.menuModal.the_summons'), $t('main.menuModal.the_emperor_sends_for_the_school'), { v: 'summons' }) : ''}
      ${seen.loss ? item('cinereplay', $t('main.menuModal.the_first_man_you_lost'), G.dynasty.lost ? esc(G.dynasty.lost.name) : '', { v: 'loss' }) : ''}
      ${seen.fall ? item('cinereplay', $t('main.menuModal.the_fall_of_the_house'), $t('main.menuModal.and_the_heir_who_began_again'), { v: 'fall' }) : ''}
      </div></div>`;
  }
  if (page === 'stats') return `<div class="menu">${bar($t('main.menuModal.the_house_in_figures'))}${menuStats()}</div>`;
  const locked = inFight ? $t('main.menuModal.not_while_a_fight_is_on') : '';
  const paused = inFight && !fight.net && fight.paused;
  const saved = saveFailed ? unsavedSince() : ui.menuMsg || $t('main.menuModal.slot_slot_v_kept_at_every_step', { slot });
  return `<div class="menu">
    <div class="mhero"><canvas width="152" height="42" aria-hidden="true"></canvas>${titleCrest()}
      <div><small>${paused ? $t('main.menuModal.fight_paused') : $t('main.menuModal.game_menu')}</small>
        <h2>${esc(G.label || '') || $t('main.introNotice.ludus_magnus')}</h2>
        <span>${$t('main.menuModal.week_day_name_fame_fame', { day: G.day, name: TIERS[tier()].name, fame: G.fame })}</span></div></div>
    <div class="mcolumns">
      <section><h3 class="mhead">${$t('main.menuModal.campaign')}</h3><div class="mlist">
        ${item('close', $t('main.menuModal.back_to_the_game'), paused ? $t('main.menuModal.press_p_on_the_sand_to_resume') : '', { icon: 'resume', cls: 'primary', key: escFree() ? 'Esc' : '' })}
        ${item('menusave', $t('main.menuModal.save_now'), locked || saved, { icon: 'save', off: inFight, cls: saveFailed ? 'warn' : '' })}
        ${item('menusaves', $t('main.renderTop.saves'), locked || $t('main.menuModal.load_copy_or_begin_another'), { icon: 'saves', off: inFight })}
        ${item('menupage', $t('main.menuModal.settings'), $t('main.menuModal.sound_music_how_fights_are_shown'), { v: 'settings', icon: 'settings' })}
      </div></section>
      <section><h3 class="mhead">${$t('main.viewChronicle.tabs.records')}</h3><div class="mlist">
        ${item('menujournal', $t('main.sagaPanel.journal'), $t('main.menuModal.quests_the_story_so_far_and_what'), { icon: 'book', key: 'J' })}
        ${item('menupage', $t('main.menuModal.the_house_in_figures'), $t('main.menuModal.week_day_wins_won', { wins: G.tally.wins, losses: G.tally.losses }), { v: 'stats', icon: 'stats' })}
        ${item('menucodex', $t('main.menuModal.encyclopedia'), $t('main.menuModal.styles_abilities_traits_and_gear'), { icon: 'temple' })}
        ${typeof cinePlay === 'function' ? item('menupage', $t('main.menuModal.what_you_were_shown'), locked || $t('main.menuModal.the_opening_and_the_rest_again'), { v: 'shown', icon: 'eye', off: inFight }) : ''}
      </div></section>
    </div>
    <div class="mfoot">
      ${item('menuhelp', $t('main.menuModal.help_and_keys'), '', { icon: 'help', key: 'H' })}
      ${item('menutitle', $t('main.menuModal.main_menu'), locked || $t('main.menuModal.your_campaign_is_saved_first'), { icon: 'arch', off: inFight })}
      ${DESKTOP ? item('menuexit', ui.exitArm ? $t('main.menuModal.press_again_to_leave') : $t('main.menuModal.exit_the_game'), ui.exitArm ? (inFight ? $t('main.menuModal.this_fight_will_be_lost_as_it') : $t('main.menuModal.your_campaign_is_saved_first')) : '', { icon: 'exit', cls: ui.exitArm ? 'warn' : '' }) : ''}
    </div></div>`;
}
function repaintMenu() {
  if (!menuOpen()) return;
  const at = document.activeElement;
  modalQueue[0] = menuModal(); paintModal();
  // Arrow keys work even before Tab has been used. Keep the active setting through a redraw.
  if (at && at.dataset && at.dataset.act === 'menuset') {
    const b = $(`#modalBox [data-act="menuset"][data-v="${at.dataset.v}"]${at.dataset.w ? `[data-w="${at.dataset.w}"]` : ''}`);
    if (b && !b.disabled) b.focus({ preventScroll: true });
  }
}
Object.assign(ACTIONS, {
  menu() {
    if (modalQueue.length) return;
    ui.menuPage = 'main'; ui.menuMsg = ''; ui.exitArm = false;
    if (fight && !fight.net && !fight.finished && !fight.B.over && !fight.paused) { fight.paused = true; paintSpeed(); }      // the sand waits
    SFX.ui('scroll'); showModal(menuModal());
  },
  menupage(v) { if (v === 'main' && titleOn()) { closeModal(); return; } ui.menuPage = v; ui.exitArm = false; repaintMenu(); $('#modalBox').scrollTop = 0; },      // (Settings opened from the main menu has only that to go back to)
  menuset(v, w) {
    // Fight and Watch both use the existing switch. Choosing the current mode leaves it alone.
    if (v === 'fhands' && w && (w === 'fight') === menuHands()) return;
    if (ACTIONS[v]) ACTIONS[v]();
    repaintMenu();
  },
  // the next language there are words for; the page is loaded again in it (never in the middle of a fight, which is not kept)
  lang() { if (fight && !fight.finished) return; const all = Object.keys(LANGS); langSet(all[(all.indexOf(LANG) + 1) % all.length]); },
  // out in the province: the surroundings, in words (a11y.js listens for this and says them)
  lookabout() { document.dispatchEvent(new CustomEvent('lookabout')); },
  // the list of places, for a keyboard: he walks there as he would for a click on the building
  goto(v, w, el) {
    if (el && el.closest('#places')) $('#view').focus({ preventScroll: true });
    // Apply the steward's shortcut on arrival. Changing course on the way cancels it.
    if (v === 'ludus' && w === 'school') villageWalkTo(v, () => { ui.schoolNext = true; });
    else if (v === 'smith' && w === 'forge') villageWalkTo(v, () => { ui.sside = 'forge'; });
    else villageWalkTo(v);
  },
  menusave() {
    if (fight && !fight.finished) return;
    const kept = save();
    ui.menuMsg = kept ? $t('main.menusave.saved_to_slot_slot_just_now', { slot }) : '';
    ui.exitArm = false; SFX.ui(kept ? 'coin' : 'warn'); repaintMenu();
  },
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
  if (!$('#tip').hidden) hideTip();
  if (menuOpen()) {                           // in the menu, Esc goes back a page, and from the first page back to the game
    e.preventDefault(); e.stopPropagation();
    if (ui.menuPage && ui.menuPage !== 'main') ACTIONS.menupage('main'); else ACTIONS.close();
    return;
  }
  if (!$('#modal').hidden || modalQueue.length || titleOn()) return;      // (the main menu is not left by Esc, and has no menu over it)
  if (manOpen() && $('#arena').hidden) return;      // a man's page is up: Esc shuts it
  if (!G.field && $('#arena').hidden && $('#view [data-act=visitcancel]')) {
    e.preventDefault(); e.stopPropagation(); ACTIONS.visitcancel(); return;
  }
  if (!G.field && $('#arena').hidden && $('#view [data-act=hcancel]')) {
    e.preventDefault(); e.stopPropagation(); ACTIONS.hcancel(); return;
  }
  if (!G.field && $('#arena').hidden && $('#view [data-act=petcancel]')) {
    e.preventDefault(); e.stopPropagation(); ACTIONS.petcancel(); return;
  }
  if (G.field && $('#arena').hidden && typeof prov !== 'undefined' && prov.big) return;      // the whole map is up: Esc folds it
  if (G.field && $('#arena').hidden && typeof landIdle === 'function' && (landIdle() || (landOn() && !roomOn()))) return;      // in a landmark Esc follows the return button, including when an answer is needed
  e.preventDefault(); e.stopPropagation();
  ACTIONS.menu();
}, true);

// In the menu the arrows go up and down its buttons and sliders, round from the last to the first; left and right are left to a slider.
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || !menuOpen()) return;
  const key = e.key.toLowerCase();
  if (ui.menuPage === 'main' && (key === 'j' || key === 'h')) {
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) { if (key === 'j') ACTIONS.menujournal(); else ACTIONS.menuhelp(); }
    return;
  }
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  const all = [...document.querySelectorAll('#modalBox .menu button:not(:disabled), #modalBox .menu input[type=range]')];
  if (!all.length) return;
  e.preventDefault(); e.stopPropagation();
  const i = all.indexOf(document.activeElement), step = e.key === 'ArrowDown' ? 1 : -1;
  all[i < 0 ? (step > 0 ? 0 : all.length - 1) : (i + step + all.length) % all.length].focus();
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
// Search the open book only (a relic still to be found has no page). Prefer a full title, then the start
// of one, then a title with all the words in any order. Ties keep their place in the book.
const codexFold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function codexShown() {
  const C = codexAt(), query = codexFold(C.find).trim().replace(/\s+/g, ' ');
  if (!query) return C.all.filter(e => e.sec === C.sec);
  const words = query.split(' '), ranks = [[], [], [], []];
  for (const e of C.all) {
    const text = codexFold(e.words);
    if (!words.every(w => text.includes(w))) continue;
    const name = codexFold(e.name);
    ranks[name === query ? 0 : name.startsWith(query) ? 1 : words.every(w => name.includes(w)) ? 2 : 3].push(e);
  }
  return ranks.flat();
}
// The page that is open: the one chosen, if the list holds it, and otherwise the first of the list.
function codexNow(L = codexShown()) { const C = codexAt(); return L.find(e => e.id === C.id) || L[0] || null; }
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
  const g = { id: 0, name: '', origin: o.name, cls: k, beast: !!BEASTS[k], stats: { str: 10, agi: 10, skl: 10 }, traits: [], hp: 0, fatigue: 0, morale: 60, injury: 0, weapon: 2, armor: 2, gear: null, scars: [], look: { skin: o.skin, hair: o.hair[0] } };
  g.hp = maxHp(g);
  return g;
}
// The book has its own pane with stacked rows. Measure them once per search, including the section
// heading again at each page break. Trying each fit in turn takes hundreds of layouts on a small screen.
function codexRanges(list, items) {
  const room = list.clientHeight - list._pgbar.offsetHeight, ranges = [];
  let start = 0, used = 0, heading = 0;
  items.forEach((row, i) => {
    const prev = row.previousElementSibling, group = prev && prev.matches('h4');
    if (group) heading = prev.offsetHeight;
    const height = row.offsetHeight;
    if (i > start && used + height + (group ? heading : 0) > room) {
      ranges.push([start, i]); start = i; used = 0;
    }
    used += height + (group || i === start ? heading : 0);
  });
  ranges.push([start, items.length]);
  return ranges;
}
function codexPics() {
  if (ui.pgSel) delete ui.pgSel.codex;      // find the chosen row again after a search or a change of window size
  pageFit($('#codexList'));
  document.querySelectorAll('#codexPage [data-item]').forEach(paintItem);
  paintHelpMarks();
  document.querySelectorAll('[data-codexfig]').forEach(cv => {      // (a rival house's man is one of each way of fighting in turn, in the colours of his house)
    const n = HOUSES.findIndex(h => h.id === cv.dataset.house), H = HOUSES[n];
    try { paintFigure(cv, codexMan(H ? Object.keys(CLASSES)[n % 5] : cv.dataset.codexfig), H); } catch (e) { /* the fight's code is not loaded */ }
  });
}
function codexList(L, now) {
  if (!L.length) return `<p role="status">${$t('main.codexList.no_page_of_the_encyclopedia_says')}</p>`;
  const finding = !!codexAt().find.trim();
  let last = null, html = finding ? `<h4 role="status">${$t('main.codexList.html.length_page_v_found', { length: L.length, v: L.length === 1 ? '' : 's' })}</h4>` : '';
  for (const e of L) {
    if (!finding && e.group !== last) { html += `<h4>${e.group}</h4>`; last = e.group; }
    html += `<button class="citem${e === now ? ' on' : ''}" data-act="codexpick" data-v="${e.id}"${e === now ? ' aria-current="true"' : ''}><b>${e.name}</b>${finding ? `<small>${codexSec(e.sec)}</small>` : ''}</button>`;
  }
  return html;
}
function codexPage(e) {
  if (!e) return journalView('chronicle', '', $t('main.codexPage.try_another_word_or_choose_a'));
  const scene = e.id.startsWith('job.') ? 'contracts' : GUIDE_ART[e.sec][1];
  return `<div class="chd">${journalView(scene, `${codexSec(e.sec)} &middot; ${e.tag}`, e.name)}${codexPic(e.pic)}</div>
    <div class="guidetext">${e.html}</div>`;
}
function codexParts() {
  const C = codexAt(), L = codexShown(), now = codexNow(L);
  return { tabs: guideTopics(CODEX_SECTIONS, 'codexsec', C.find.trim() ? '' : C.sec), list: codexList(L, now), page: codexPage(now) };
}
function codexModal(parts = codexParts()) {
  const C = codexAt();
  const search = `<label class="csearch">${campSign('eye')}<input type="search" id="codexFind" value="${esc(C.find)}" placeholder="${$t('main.codexModal.look_for_a_word')}" aria-label="${$t('main.codexModal.look_for_a_word_in_every_page')}" autocomplete="off" spellcheck="false"></label>`;
  return `<div class="codex">${guideHead($t('main.menuModal.encyclopedia'), search)}
    <div class="ctabs qtabs" id="codexTabs">${parts.tabs}</div>
    <div class="cbody">
      <div class="clist" id="codexList" role="group" aria-label="${$t('main.codexModal.the_pages')}" data-pg="codex" data-pg-items=".citem" data-pg-heads="h4" data-pg-min="1" data-pg-name="${$t('main.codexModal.the_pages')}">${parts.list}</div>
      <article class="cpage qdetail" id="codexPage" tabindex="0" aria-label="${$t('main.codexModal.the_page')}">${parts.page}</article>
    </div>
    <div class="guidefoot"><button id="codexBack" data-act="codexback"${C.back.length ? '' : ' disabled'}${tip($t('main.codexModal.back_to_the_page_you_came_from'))}>${$t('main.renderTutor.back')}</button>
      ${titleScreen ? '' : `<button data-act="menuhelp">${$t('main.renderTop.help')}</button>`}
      <small>${$t('main.codexModal.length_pages_up_and_down_go', { length: C.all.length })}</small></div></div>`;
}
// Mark only the page's words. A search must never change a link's destination or be read as markup.
function codexHighlight(page) {
  const words = codexFold(codexAt().find).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return;
  const nodes = [...page.childNodes];
  for (const node of nodes) {
    if (node.nodeType !== 3) { nodes.push(...node.childNodes); continue; }
    const text = node.data, lower = codexFold(text);
    let from = 0;
    while (from < text.length) {
      let start = text.length, end = start;
      for (const w of words) {
        const i = lower.indexOf(w, from);
        if (i >= 0 && (i < start || (i === start && i + w.length > end))) { start = i; end = i + w.length; }
      }
      if (start === text.length) break;
      const mark = document.createElement('mark');
      mark.textContent = text.slice(start, end);
      node.before(text.slice(from, start), mark);
      from = end;
    }
    if (from) node.data = text.slice(from);
  }
}
// Keep the search field and its caret in place, and reuse the painted scene while reading the same section.
function codexPaint() {
  if (!codexOpen()) return;
  const parts = codexParts();
  modalQueue[0] = codexModal(parts);
  const list = $('#codexList'), page = $('#codexPage');
  if (!list || !page) { paintModal(); codexPics(); return; }
  const old = page.querySelector('[data-evart]');
  $('#codexTabs').innerHTML = parts.tabs;
  list.innerHTML = parts.list; page.innerHTML = parts.page; page.scrollTop = 0;
  $('#codexBack').disabled = !codexAt().back.length;
  const scene = page.querySelector('[data-evart]');
  if (old && scene && old.dataset.evart && old.dataset.evart === scene.dataset.evart) scene.replaceWith(old);
  else paintEventArt();
  codexHighlight(page);
  codexPics();
}
// Back also restores the search which led to the link.
function codexTo(e, find = '') {
  const C = codexAt(), box = $('#codexFind');
  C.sec = e.sec; C.id = e.id; C.find = find; if (box) box.value = find;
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
    const L = codexShown(), to = L[L.indexOf(codexNow(L)) + (e.key === 'ArrowDown' ? 1 : -1)];
    took();
    if (to) { C.id = to.id; codexPaint(); }
  } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !typing) {
    const i = CODEX_SECTIONS.findIndex(s => s[0] === C.sec), n = CODEX_SECTIONS.length;
    took(); SFX.ui('tick'); ACTIONS.codexsec(CODEX_SECTIONS[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n][0]);
  } else if (e.key === 'Escape' && typing) {      // (the keys of a window leave a box that is being typed in alone)
    took();
    if (e.repeat) return;
    if (C.find) { box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true })); } else ACTIONS.close();
  } else if (e.key === 'Enter' && typing) took();      // (and Enter in the box is not "close", as it is for a window over a fight)
}, true);

// ---------- mods ----------
// The Mods window, from the main menu: every mod there is (mods.js), what it adds and what is wrong with it, with a
// switch for each. In a browser, where there is no mods folder, a folder of the player's is read and kept in its storage
// (modsAdd). What is changed here is so once the page is loaded again, which the window offers to do.
function modAdds(M) {
  return [
    M.men.length && (M.men.length === 1 ? $t('main.mods.man') : $t('main.mods.men', { n: M.men.length })),
    M.events.length && (M.events.length === 1 ? $t('main.mods.event') : $t('main.mods.events', { n: M.events.length })),
    M.origins.length && (M.origins.length === 1 ? $t('main.mods.origin') : $t('main.mods.origins', { n: M.origins.length }))
  ].filter(Boolean).join(' &middot; ');
}
function modsModal(msg = '', ask = '') {
  ui.modAsk = ask;
  const off = modsOff(), taken = new Set();
  let changed = !!ui.modsChanged;
  const rows = modSources().map((src, i) => {
    const M = readMod(src), key = M.id + ':' + M.from, local = M.from === 'added';
    // Folder order is fixed at launch. A local copy may have moved, changed or replaced one with the same id.
    const loaded = local ? MODS.find(x => x.id === M.id && x.from === M.from) : MODS[i];
    const was = loaded && loaded.id === M.id && loaded.from === M.from ? loaded : null;
    const updated = local && ui.modsChanged && ui.modsChanged.has(M.id), now = !!was && was.on;
    const want = !M.bad && !off.includes(key), clash = want && taken.has(M.id);
    if (want) taken.add(M.id);
    if ((want && !clash) !== now) changed = true;
    // modLay puts an id conflict first. Recheck it against the switches for the next launch.
    const problems = was && !updated ? was.problems.slice(was.clash ? 1 : 0) : M.problems.slice();
    if (clash) problems.unshift($t('mods.modLay.another_mod_already_has_the_id', { id: M.id }));
    const state = M.bad ? $t('main.mods.unreadable') : clash ? $t('main.mods.conflict') :
      now && !want ? $t('main.mods.turningOff') : !now && want ? $t('main.mods.turningOn') :
      now && updated ? $t('main.mods.replacing') : now ? $t('main.modsModal.rows.in_play') : $t('main.modsModal.rows.off');
    const adds = modAdds(M);
    const tone = M.bad || clash ? 'missed' : now && want && !updated ? 'playing' : want || now ? 'pending' : '';
    const meta = [M.version && esc(M.version), M.author && $t('main.mods.by', { author: esc(M.author) }),
      local ? $t('main.mods.copy') : $t('main.mods.folder', { dir: esc(M.dir) })].filter(Boolean);
    return `<article aria-labelledby="modname${i}">
      <div class="modhead"><h4 id="modname${i}">${esc(M.name)}</h4><span class="modstate ${tone}">${state}</span></div>
      <div class="modmeta">${meta.join(' &middot; ')}</div>
      ${M.about ? `<p>${esc(M.about)}</p>` : ''}
      ${adds ? `<div class="modadds">${adds}</div>` : ''}
      ${problems.length ? `<details class="modbad" data-mod="${key}:${i}"><summary>${problems.length === 1 ? $t('main.mods.problem') : $t('main.mods.problems', { n: problems.length })}</summary>
        <ul>${problems.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}
      ${modControls(M, key, i, want, ask)}
    </article>`;
  });
  return `<div class="mods"><div class="modsbody">
    <div class="modtools">${journalView('smith', '', $t('main.modsModal.mods'))}
      <input type="file" id="modPick" webkitdirectory multiple hidden>
      <button class="primary" data-act="modadd">${$t('main.modsModal.add_a_mod_folder')}</button>
      <p>${DESKTOP ? $t('main.mods.desktop') : $t('main.mods.browser')}</p>
      <button data-act="modmake" title="${esc($t('main.modsModal.make_a_mod_of_your_own_in_the'))}">${$t('main.modsModal.make_a_mod')}</button>
      <button data-act="modshelp">${campSign('book')}${$t('main.modsModal.how_to_make_a_mod')} <span aria-hidden="true">↗</span></button>
    </div>
    <section class="modlist"><header><h4>${$t('main.mods.installed', { n: rows.length })}</h4><span>${$t('main.mods.active', { n: MODS.filter(M => M.on).length })}</span></header>
      ${msg ? `<div class="modsmsg" role="status" tabindex="-1">${msg}</div>` : ''}
      ${rows.join('') || `<div class="modempty">${titleCrest()}<h4>${$t('main.modsModal.no_mods_yet')}</h4><p>${$t('main.mods.empty')}</p></div>`}
    </section></div>
    <div class="modsfoot"><span role="status">${changed ? $t('main.mods.pending') : $t('main.mods.data')}</span>
      ${changed ? `<button class="primary" data-act="modsreload">${$t('main.modsModal.load_the_game_again_to_apply')}</button>` : ''}
      <button data-act="close">${$t('main.helpModal.close')}</button></div></div>`;
}
function modControls(M, key, i, want, ask) {
  const name = esc(M.name), editing = ask === 'edit:' + i;
  if (editing || ask === 'remove:' + key) {
    const act = editing ? 'modedit' : 'modremove';
    return `<div class="modask"><p id="modquestion">${editing ? $t('main.mods.replaceDraft', { name }) : $t('main.mods.removeCopy', { name })}</p>
      <button data-act="modcancel" data-v="${i}" data-w="${act}" aria-describedby="modquestion">${$t('main.saveActions.cancel')}</button>
      <button class="danger" data-act="${act}" data-v="${key}" data-w="${i}" aria-describedby="modquestion">${editing ? $t('main.mods.replace') : $t('main.mods.remove')}</button></div>`;
  }
  if (M.bad && M.from !== 'added') return '';
  return `<div class="modacts">
    ${M.bad ? '' : `<button data-act="modturn" data-v="${key}" data-w="${i}" data-toggle aria-pressed="${want}" aria-label="${$t('main.mods.enable', { name })}">${want ? $t('main.modsModal.rows.on') : $t('main.modsModal.rows.off')}</button>
    <button data-act="modedit" data-v="${key}" data-w="${i}" aria-describedby="modname${i}" title="${esc($t('main.modsModal.rows.opens_it_in_the_mod_maker_to'))}">${$t('main.modsModal.rows.edit')}</button>`}
    ${M.from === 'added' ? `<button data-act="modremove" data-v="${key}" data-w="${i}" aria-describedby="modname${i}">${$t('main.devPanel.remove')}</button>` : ''}</div>`;
}
const modsOpen = () => modalQueue.length > 0 && modalQueue[0].startsWith('<div class="mods">');
function modsPaint(msg, ask) {
  if (!modsOpen()) return;
  const top = $('.modsbody').scrollTop;
  const open = [...document.querySelectorAll('.modbad[open]')].map(el => el.dataset.mod);
  modalQueue[0] = modsModal(msg, ask); paintModal();
  for (const el of document.querySelectorAll('.modbad')) el.open = open.includes(el.dataset.mod);
  $('.modsbody').scrollTop = top;
  const to = ask ? $('.modask button') : msg ? $('.modsmsg') : null;
  if (to) { to.focus({ preventScroll: true }); (to.closest('.modask') || to).scrollIntoView({ block: 'nearest' }); }
}
// A folder the player picked, read as the exe reads its mods folder: each folder in it with a mod.json is a mod, its
// JSON files as text and its PNG pictures as they are (each { dir, files, pics }). The Mods window adds them, and the mod
// maker opens one.
async function modsRead(list) {
  const files = Array.from(list || []), path = f => f.webkitRelativePath || f.name;
  const roots = files.filter(f => /(^|\/)mod\.json$/i.test(path(f))).map(f => path(f).slice(0, -'mod.json'.length));
  const read = (f, url) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); if (url) r.readAsDataURL(f); else r.readAsText(f); });
  const out = [];
  for (const root of roots) {
    const src = { dir: root.replace(/\/$/, '').split('/').pop() || 'mod', files: {}, pics: {} };
    for (const f of files) {
      const p = path(f);
      if (!p.startsWith(root) || roots.some(r => r !== root && r.startsWith(root) && p.startsWith(r))) continue;      // (a mod's own files, and not those of a mod inside it)
      const rel = p.slice(root.length);
      if (MOD_FILES.includes(rel.toLowerCase())) src.files[rel.toLowerCase()] = await read(f);
      else if (/\.png$/i.test(rel) && f.size <= MOD_LIMIT.pic) src.pics[rel] = await read(f, true);
    }
    out.push(src);
  }
  return out;
}
// The mods this browser keeps, written down again: nothing is said if they were, and otherwise what stopped it.
function modsStore(kept, ids) {
  const text = JSON.stringify(kept);
  if (text.length > MOD_LIMIT.kept) return $t('main.modsAdd.that_is_more_than_this_browser', { v: Math.round(MOD_LIMIT.kept / 1048576) });
  try { localStorage.setItem(MODS_KEY, text); } catch (e) { return $t('main.mods.storage'); }
  if (!ui.modsChanged) ui.modsChanged = new Set();
  ids.forEach(id => ui.modsChanged.add(id));
  return '';
}
// A mod kept in this browser in the place of the one of its id there, or with the others: '' if it is, or what stopped it.
function modsKeep(src) {
  const kept = modsKept(), id = readMod(src).id, at = kept.findIndex(k => readMod(k).id === id);
  if (at >= 0) kept[at] = src; else kept.push(src);
  return modsStore(kept, [id]);
}
// The folders picked in the Mods window, kept in the browser's storage if they can be read and there is room.
async function modsAdd(list) {
  const srcs = await modsRead(list);
  if (!srcs.length) { modsPaint($t('main.modsAdd.there_is_no_mod_json_in_that')); return; }
  const kept = modsKept(), said = [], ids = [];
  for (const src of srcs) {
    const M = readMod(Object.assign({ from: 'added' }, src));
    if (M.bad) { said.push(`${esc(src.dir)} — ${esc(M.problems[0])}`); continue; }
    ids.push(M.id);
    const at = kept.findIndex(k => readMod(k).id === M.id);
    if (at >= 0) kept[at] = src; else kept.push(src);
    const name = esc(M.name);
    said.push(at >= 0 ? $t('main.mods.updated', { name }) : $t('main.mods.added', { name }));
  }
  const no = ids.length && modsStore(kept, ids);
  modsPaint(no || said.join('<br>'));
}
addEventListener('change', e => {
  if (!e.target || e.target.id !== 'modPick') return;
  if (!e.target.files.length) return;
  modsAdd(e.target.files).catch(err => modsPaint($t('main.top.that_folder_could_not_be_read_v', { v: esc(String(err && err.message || err)) })));
  e.target.value = '';
});

// ---------- the mod maker ----------
// The window a mod is made in, instead of writing its files by hand (the draft, and what is done to it: modmaker.js). It
// is opened from the Mods window, in its place, and goes back to it. Its tabs are what the mod is and its three lists: a
// list has its things down the left and the one chosen beside them, and every field writes straight into the draft as it
// is typed. A gladiator is shown as the game paints him, with the portrait the mod gives him where it has one. Under the
// tabs is what the game makes of the mod as it stands (readMod), and the ways on: into this browser's game, out as a .zip
// of its folder, or another mod opened. The draft is kept in the browser, so that a mod half made is there the next time.
const makerOpen = () => modalQueue.length > 0 && modalQueue[0].startsWith('<div class="maker">');
function makerAt() {
  if (!ui.maker) {
    let D = null;
    try { D = JSON.parse(localStorage.getItem(MAKER_KEY) || 'null'); } catch (e) { /* nothing kept, or nothing that can be read */ }
    ui.maker = { D: Object.assign(makerBlank(), D && D.head ? D : {}), tab: 'head', at: { gladiators: 0, origins: 0, events: 0 }, msg: '', arm: '' };
  }
  return ui.maker;
}
function makerKeep() {
  const M = makerAt();
  M.msg = ''; M.reading = null;
  try { localStorage.setItem(MAKER_KEY, JSON.stringify(M.D)); M.temporary = false; }
  catch (e) { M.temporary = true; }
}
// The thing of the open list that is chosen, and where it is in the draft.
function makerNow() {
  const M = makerAt(), L = M.D[M.tab];
  if (!Array.isArray(L)) return null;
  M.at[M.tab] = Math.max(0, Math.min(M.at[M.tab], L.length - 1));
  return L.length ? { d: L[M.at[M.tab]], path: M.tab + '.' + M.at[M.tab] } : null;
}

// ---- its fields ----
// A box for what is at a path of the draft, under its label. as: how what is typed is read (makerField).
function makerBox(path, label, as, o) {
  const v = makerGet(makerAt().D, path), x = o || {};
  const val = v === undefined || v === null ? '' : as === 'pct' && typeof v === 'number' ? Math.round(v * 100) : as === 'names' && Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? '' : v;
  const at = [['min', x.min], ['max', x.max], ['placeholder', x.ph]].filter(a => a[1] !== undefined).map(([k, n]) => ` ${k}="${esc(String(n))}"`).join('');
  const box = as === 'long' || as === 'names' ? `<textarea data-mk="${path}" data-mk-as="${as}" rows="${x.rows || 3}"${at} spellcheck="${as === 'long'}">${esc(String(val))}</textarea>`
    : `<input type="${as === 'num' || as === 'pct' ? 'number' : 'text'}" data-mk="${path}" data-mk-as="${as || 'text'}" value="${esc(String(val))}"${at} autocomplete="off" spellcheck="false">`;
  return `<label class="mkf${x.wide ? ' wide' : ''}"><span>${label}</span>${box}</label>`;
}
// What a mod's text says to be filled in as the event is told ({man}).
const makerSays = k => '{' + k + '}';
// A box to tick: the field is true while it is ticked. no: it is false while it is ticked (a field the game takes as true unless told).
function makerTick(path, label, no) {
  const v = makerGet(makerAt().D, path);
  return `<label class="mkt"><input type="checkbox" data-mk="${path}" data-mk-as="${no ? 'no' : 'bool'}"${(no ? v === false : v) ? ' checked' : ''}><span>${label}</span></label>`;
}
// What typing into a field does to the draft: it is read as its field asks, and written at its path. What cannot be read as
// what the field asks for (a word where a number goes) is kept as it was typed, and the check under the tabs says so.
function makerField(el) {
  const D = makerAt().D, as = el.dataset.mkAs || 'text', s = el.value.trim();
  let path = el.dataset.mk, v;
  if (as === 'bool') v = el.checked || undefined;
  else if (as === 'no') v = el.checked ? false : undefined;
  else if (as === 'each') { const L = (Array.isArray(makerGet(D, path)) ? makerGet(D, path) : []).filter(x => x !== el.value); if (el.checked) L.push(el.value); v = L; }
  else if (s === '') v = undefined;
  else if (as === 'num') v = Number.isFinite(+s) ? +s : s;
  else if (as === 'pct') v = Number.isFinite(+s) ? Math.round(+s) / 100 : s;
  else if (as === 'cost') v = /^-?cost$/i.test(s) ? s.toLowerCase() : Number.isFinite(+s) ? +s : s;
  else if (as === 'names') v = s.split(',').map(x => x.trim()).filter(Boolean);
  else v = s;
  if (/\.cost\.[01]$/.test(path)) {      // (an event's cost is two numbers, the second 0 unless said: one taken away takes the cost away)
    const at = path.slice(0, -2);
    if (path.endsWith('.0') && v === undefined) { path = at; } else if (!Array.isArray(makerGet(D, at))) makerSet(D, at, [0, 0]);
    if (path.endsWith('.1') && v === undefined) v = 0;
  }
  makerSet(D, path, v);
  D.dirty = true;
  makerKeep();
}

// ---- its tabs ----
function makerPreview(R) {
  const meta = [R.version && esc(R.version), R.author && $t('main.mods.by', { author: esc(R.author) })].filter(Boolean);
  return `<h4>${esc(R.name)}</h4>${meta.length ? `<div>${meta.join(' &middot; ')}</div>` : ''}
    <p>${esc(R.about) || $t('main.project.describe')}</p>
    <code>${esc(R.id)}.zip</code>`;
}
function makerHead(R) {
  return `<section class="mkproject">
    <div class="mkgrid">
      ${makerBox('head.name', $t('main.makerHead.name'), 'text', { wide: true, ph: $t('main.makerHead.ph.the_sons_of_scythia') })}
      ${makerBox('head.author', $t('main.makerHead.author'), 'text')}${makerBox('head.version', $t('main.makerHead.version'), 'text')}
      ${makerBox('head.id', $t('main.project.id'), 'text', { wide: true })}
      <p class="wide">${$t('main.project.identity')}</p>
      ${makerBox('head.about', $t('main.project.description'), 'long', { wide: true, rows: 4, ph: $t('main.makerHead.ph.one_or_two_sentences_shown_in') })}
    </div>
    <aside>${journalView('chronicle', '', $t('main.project.preview'))}<div id="makerPreview">${makerPreview(R)}</div></aside>
  </section>`;
}
// The roster and event list share a selection. Only the roster needs portrait canvases.
function makerList() {
  const M = makerAt(), L = M.D[M.tab], at = M.at[M.tab];
  const name = d => modWord(M.tab === 'gladiators' ? d.name : d.title) || String(d.id || '?');
  return L.map((d, i) => `<button class="mkitem${i === at ? ' on' : ''}" data-act="makerpick" data-v="${i}"${i === at ? ' aria-current="true"' : ''}>${M.tab === 'gladiators' ? `<canvas width="48" height="56" data-mkman="${i}" aria-hidden="true"></canvas>` : ''}<b>${esc(name(d))}</b></button>`).join('');
}
// Radio groups write the chosen value at the field's path. Empty omits the key. Weapon grade 0 is a real choice.
function makerChoices(path, label, choices, value, num) {
  return `<fieldset class="mkchoices"><legend>${label}</legend><div>${choices.map(([k, text, hint]) =>
    `<label title="${esc(hint || text)}"><input type="radio" name="${path}" data-mk="${path}" data-mk-as="${num ? 'num' : 'text'}" value="${esc(String(k))}"${k === value ? ' checked' : ''}><span>${esc(text)}</span></label>`).join('')}</div></fieldset>`;
}
function makerStyle(value) {
  const style = typeof value === 'string' && value.toLowerCase();
  return Object.keys(CLASSES).find(k => k === style || CLASSES[k].name.toLowerCase() === style);
}
function makerProfile({ d, path }) {
  const styles = Object.keys(CLASSES).map(k => [k, CLASSES[k].name, CLASSES[k].desc]);
  const names = ORIGINS.map(o => o.name).concat(makerAt().D.origins.map(o => cleanName(modWord(o.name), 24))).filter(Boolean);
  const origins = [...new Set(names)].map(n => [n, n]);
  return `<div class="mkgrid">
      ${makerBox(path + '.name', $t('main.makerHead.name'), 'text', { ph: $t('main.makerGladiator.ph.up_to_20_letters') })}
      ${makerBox(path + '.id', $t('main.fighter.id'), 'text')}
      <p class="wide">${$t('main.fighter.unique')}</p>
    </div>
    ${makerChoices(path + '.style', $t('main.helpModal.pages.style'), [['', $t('main.makerGladiator.any')], ...styles], d.style === undefined ? '' : makerStyle(d.style))}
    ${makerChoices(path + '.origin', $t('main.makerGladiator.origin'), [['', $t('main.fighter.anyOrigin')], ...origins], modWord(d.origin))}
    ${makerBox(path + '.story', $t('main.makerGladiator.the_first_line_of_his_story'), 'long', { rows: 2 })}`;
}
function makerAppearance({ d, path }) {
  const g = makerMan(d);
  const main = !!makerAt().D.pics[d.portrait];
  const colour = (k, label) => `<div><label>${label}<input type="color" data-mk="${path}.${k}" value="${g.look[k]}"></label>
    ${d[k] !== undefined ? `<button data-act="makerclear" data-v="${path}.${k}" aria-label="${$t('main.fighter.resetColour', { label })}">${$t('main.fighter.reset')}</button>` : `<span>${$t('main.fighter.inherit')}</span>`}</div>`;
  const pic = (k, label, bare) => `<fieldset class="mkpicture"><legend>${label}</legend>
    <canvas width="48" height="56" data-mkbust="${k}" aria-hidden="true"></canvas>
    <div>${d[k] ? `<b>${esc(String(d[k]))}</b>` : bare && main ? $t('main.fighter.samePicture') : $t('main.fighter.drawn')}
      ${bare && d[k] && !main ? $t('main.fighter.needsPortrait') : ''}
      <button data-act="makerpic" data-v="${path}.${k}" aria-label="${$t('main.fighter.choose', { label })}">${$t('main.fighter.png')}</button>
      ${d[k] ? `<button data-act="makerclear" data-v="${path}.${k}" aria-label="${$t('main.fighter.remove', { label })}">${$t('main.devPanel.remove')}</button>` : ''}</div>
    <button data-act="makerface" data-v="${bare ? 'bare' : ''}">${bare ? $t('main.fighter.saveBare') : $t('main.makerGladiator.save_his_face')}</button></fieldset>`;
  return `<div class="mkface"><label><span>${$t('main.top.face_value_of_96', { value: g.face })}</span>
    <input type="range" min="0" max="96" data-mk="${path}.face" data-mk-as="num" value="${g.face}" aria-label="${$t('main.makerGladiator.his_face_hair_and_beard')}"></label>
    <button data-act="makerfaceroll">${$t('main.makerGladiator.another_face')}</button></div>
    <div class="mkcolours">${colour('skin', $t('main.makerGladiator.skin'))}${colour('hair', $t('main.makerGladiator.hair'))}</div>
    <div class="mkimages">${pic('portrait', $t('main.makerGladiator.portrait'), false)}${pic('portraitBare', $t('main.makerGladiator.without_his_helmet'), true)}</div>
    <p>${$t('main.fighter.templates')}</p>`;
}
function makerSkills({ d, path }) {
  const scores = (key, label, max) => `<fieldset><legend>${label}</legend><div class="mkscores">${STATS.map(k =>
    makerBox(`${path}.${key}.${k}`, STAT_NAMES[k], 'num', { min: 1, max })).join('')}</div></fieldset>`;
  const has = Array.isArray(d.traits) ? d.traits : [];
  return `<div class="mkabilities">${scores('stats', $t('main.fighter.stats', { max: STAT_CAP }), STAT_CAP)}${scores('potential', $t('main.fighter.learning'), 5)}</div>
    <fieldset><legend>${$t('main.makerGladiator.traits_he_is_born_with')}</legend>
      <div class="mktraits">${Object.entries(TRAITS).filter(([, t]) => !t.special).map(([k, t]) => `<label>
        <input type="checkbox" data-mk="${path}.traits" data-mk-as="each" value="${k}"${has.includes(k) ? ' checked' : ''}>
        <span><b>${t.name}</b>${t.desc}</span></label>`).join('')}</div></fieldset>`;
}
function makerMarket({ d, path }) {
  const grades = RARITY.map((r, i) => [i, `${i} · ${r}`]), tiers = TIERS.map((t, i) => [i || '', t.name]);
  return `${makerChoices(path + '.weapon', $t('main.fighter.weapon'), [['', $t('main.fighter.market')], ...grades], d.weapon === undefined ? '' : d.weapon, true)}
    ${makerChoices(path + '.tier', $t('main.fighter.tier'), tiers, d.tier || '', true)}
    <div class="mkgrid">
      ${makerBox(path + '.chance', $t('main.makerGladiator.chance_at_each_market'), 'pct', { min: 0, max: 100, ph: '25' })}
      ${makerBox(path + '.week', $t('main.makerGladiator.first_week_he_can_come'), 'num', { min: 1, max: 10000, ph: '1' })}
      ${makerBox(path + '.price', $t('main.makerGladiator.price_denarii'), 'num', { min: 5, max: 1000000, ph: $t('main.makerGladiator.ph.as_the_market_prices_him') })}
      ${makerTick(path + '.start', $t('main.makerGladiator.he_joins_every_new_campaign_on'))}
    </div><p>${$t('main.fighter.chance')}</p>`;
}
function makerPages(now, parts, page) {
  return `<div class="mksections">${parts.map(([id, label]) => `<button data-act="makersection" data-v="${id}" data-toggle aria-pressed="${id === page}">${label}</button>`).join('')}</div>
      <div class="mkfields">${parts.find(([id]) => id === page)[2](now)}</div>`;
}
function makerGladiators(now) {
  const M = makerAt(), i = M.at.gladiators, n = M.D.gladiators.length, page = M.fighterPage || 'profile';
  const parts = [['profile', $t('main.fighter.profile'), makerProfile], ['appearance', $t('main.fighter.appearance'), makerAppearance],
    ['skills', $t('main.fighter.skills'), makerSkills], ['market', $t('main.fighter.market'), makerMarket]];
  return `<section class="mkeditor mkfighters"><aside>
    ${now ? `<div class="mkmodel"><canvas width="144" height="168" data-mkman="${i}" aria-hidden="true"></canvas>
      <canvas width="200" height="240" data-mkfig="${i}" aria-hidden="true"></canvas></div>` : ''}
    <div class="mkroster"><button data-act="makeradd"${n >= MOD_LIMIT.men ? ' disabled' : ''}>+ ${$t('main.makerList.add.add_a_gladiator')}</button>
      <span>${$t('main.fighter.count', { n, max: MOD_LIMIT.men })}</span>
      <div id="makerList" class="mklist">${makerList()}</div>
      ${now ? `<button class="mkremove" data-act="makerdrop">${$t('main.fighter.drop')}</button>` : ''}</div></aside>
    <div id="makerForm">${now ? makerPages(now, parts, page)
      : `<div class="mkempty">${campSign('swords')}<h4>${$t('main.fighter.empty')}</h4><p>${$t('main.fighter.begin')}</p></div>`}</div></section>`;
}
function makerOriginList() {
  const M = makerAt();
  return M.D.origins.map((o, i) => {
    const selected = i === M.at.origins, name = modWord(o.name) || $t('main.project.unnamed');
    return `<button class="mkitem${selected ? ' on' : ''}" data-act="makerpick" data-v="${i}"${selected ? ' aria-current="true"' : ''}>
      <span>${i + 1}</span><b>${esc(name)}</b></button>`;
  }).join('');
}
function makerSkin({ d, path }) {
  const name = cleanName(modWord(d.name), 24);
  if (ORIGINS.some(o => !o.mod && o.name === name)) return `<p>${$t('main.project.extend', { name: esc(name) })}</p>`;
  const has = modHex(d.skin);
  return `<label>${$t('main.makerGladiator.skin')}<input type="color" data-mk="${path}.skin" value="${has ? d.skin : '#c89a74'}"></label>
    ${has ? `<button class="mkx" data-act="makerclear" data-v="${path}.skin" aria-label="${$t('main.project.clearSkin')}">&times;</button>` : `<span>${$t('main.project.chooseSkin')}</span>`}`;
}
function makerOrigin(n) {
  const { d, path } = n, hair = Array.isArray(d.hair) ? d.hair : [];
  return `<div class="mkgrid">
    ${makerBox(path + '.name', $t('main.project.originName'), 'text', { ph: $t('main.makerOrigin.ph.scythia') })}
    <div class="mkskin" id="makerSkin">${makerSkin(n)}</div>
    <fieldset class="mkhairs"><legend>${$t('main.project.colours', { n: hair.length })}</legend>
      ${hair.map((h, i) => `<div><input type="color" data-mk="${path}.hair.${i}" value="${modHex(h) ? h : '#000000'}" aria-label="${$t('main.makerOrigin.hair_colour_v', { v: i + 1 })}">
        <button class="mkx" data-act="makerclear" data-v="${path}.hair.${i}" aria-label="${$t('main.project.clearHair', { n: i + 1 })}">&times;</button></div>`).join('')}
      ${hair.length < 8 ? `<button data-act="makerhair" data-v="${path}.hair">${$t('main.project.addColour')}</button>` : ''}</fieldset>
    ${makerBox(path + '.names', $t('main.project.names'), 'names', { wide: true, rows: 3, ph: $t('main.makerOrigin.ph.skilouros_palakos_saulios') })}
    <p class="wide">${$t('main.project.originHint')}</p>
    </div><button class="mkremove" data-act="makerdrop">${$t('main.project.removeOrigin')}</button>`;
}
function makerOriginsPage(now) {
  const n = makerAt().D.origins.length;
  return `<section class="mkorigins">
    <aside><button data-act="makeradd"${n >= MOD_LIMIT.origins ? ' disabled' : ''}>+ ${$t('main.makerList.add.add_an_origin')}</button>
      <span>${$t('main.project.capacity', { n, max: MOD_LIMIT.origins })}</span>
      <div id="makerList" class="mklist">${makerOriginList()}</div></aside>
    <div id="makerForm">${now ? makerOrigin(now) : `<div class="mkempty">${campSign('map')}<h4>${$t('main.project.noOrigins')}</h4><p>${$t('main.project.originsIntro')}</p></div>`}</div>
    </section>`;
}
// The event, its selected answer and the branch being edited. Only the draft is saved.
function makerEventStart(M) {
  M.eventPage = 'story'; M.answer = 0; M.failed = false;
}
function makerStory({ d, path }) {
  const tokens = ['man', 'cost', 'house', 'lanista', 'school'];
  return `<div class="mkgrid">
      ${makerBox(path + '.title', $t('main.makerEvent.title'), 'text')}
      ${makerBox(path + '.id', $t('main.editor.id'), 'text')}
    </div>
    ${makerBox(path + '.text', $t('main.makerEvent.what_happens'), 'long', { rows: 4 })}
    <div class="mktokens"><span>${$t('main.editor.insert')}</span>${tokens.map(k => `<button data-act="makertoken" data-v="${k}">${makerSays(k)}</button>`).join('')}</div>
    <p>${$t('main.editor.bold')}</p>
    <fieldset class="mkstory"><legend>${$t('main.editor.preview')}</legend><div>${modEsc(modWord(d.text))}</div></fieldset>`;
}
function makerCast({ d, path }) {
  const subjects = [['', $t('main.makerEffects.nobody')], ['fit', $t('main.editor.fit')], ['best', $t('main.editor.best')],
    ['home', $t('main.editor.home')], ['any', $t('main.editor.any')]];
  const speakers = [['', $t('main.makerEvent.nobodys_face')], ['house', $t('main.makerEvent.the_rival_lanista')],
    ...Object.keys(PATRONS).map(k => ['patron:' + k, PATRONS[k].name])];
  return `${makerChoices(path + '.scene', $t('main.editor.scene'), MOD_SCENES.map(k => [k, TAB_NAMES[k]]), d.scene === undefined ? 'ludus' : d.scene)}
    ${makerChoices(path + '.man', $t('main.editor.subject', { man: makerSays('man') }), subjects, d.man || '')}
    ${makerChoices(path + '.speaks', $t('main.makerEvent.who_speaks'), speakers, d.speaks || '')}
    ${makerTick(path + '.house', $t('main.makerEvent.it_names_a_rival_school_as', { makerSays: makerSays('house'), makerSays2: makerSays('lanista') }))}
    <p>${$t('main.editor.rival')}</p>`;
}
function makerFavours(path) {
  return Object.keys(PATRONS).map(k => makerBox(`${path}.favour.${k}`, $t('main.makerEffects.favour_name', { name: PATRONS[k].name }), 'num', { min: -100, max: 100 })).join('');
}
function makerWhen({ path }) {
  const limits = [['week', $t('main.makerEvent.when.from_week')], ['denarii', $t('main.makerEvent.when.denarii_at_least')],
    ['fame', $t('main.makerEvent.when.fame_at_least')], ['tier', $t('main.makerEvent.when.arena_reached_at_least')],
    ['men', $t('main.makerEvent.when.fit_men_at_least')], ['feud', $t('main.makerEvent.when.a_rivals_grudge_at_least')]];
  return `<div class="mkgrid">
      ${makerBox(path + '.chance', $t('main.editor.chance'), 'pct', { min: 0, max: 100, ph: '100' })}
      ${makerTick(path + '.once', $t('main.makerEvent.once_a_campaign_at_most'))}
      ${makerBox(path + '.cost.0', $t('main.editor.cost', { cost: makerSays('cost') }), 'num', { min: 0, max: 1e6 })}
      ${makerBox(path + '.cost.1', $t('main.makerEvent.more_for_each_arena_reached'), 'num', { min: 0, max: 1e6 })}
    </div>
    <fieldset><legend>${$t('main.makerEvent.it_can_happen_only_when')}</legend>
      <div class="mknumbers">${limits.map(([k, label]) => makerBox(`${path}.when.${k}`, label, 'num', { min: 0 })).join('')}${makerFavours(path + '.when')}</div>
    </fieldset><p>${$t('main.editor.minimum')}</p>`;
}
// Keep a broken reference visible so it can still be cleared if the man or house was removed.
function makerEffects(e, path, answer) {
  const D = makerAt().D, fx = makerGet(D, path) || {};
  const house = e.house || e.speaks === 'house' || (e.when && e.when.feud !== undefined);
  const box = (k, label, as) => makerBox(`${path}.${k}`, label, as || 'num');
  const men = e.man || Object.keys(fx).some(k => k.startsWith('man') || k === 'story');
  const traits = [['', $t('main.booking.none')], ...Object.entries(TRAITS).map(([k, t]) => [k, t.name, t.desc])];
  const recruits = D.gladiators.filter(g => modSlug(g.id)).map(g => {
    const id = modSlug(g.id), name = modWord(g.name);
    return [id, !name ? id : modSlug(name) === id ? name : `${name} · ${id}`, id];
  });
  const recruit = recruits.length || fx.recruit !== undefined;
  return `<div class="mkeffectnav">
      <button data-act="makerjump" data-v="answer">&uarr; ${answer}</button>
      <button data-act="makerjump" data-v="school">${$t('main.editor.schoolLink')}</button>
      ${recruit ? `<button data-act="makerjump" data-v="recruit">${$t('main.editor.recruitLink')}</button>` : ''}
      ${men ? `<button data-act="makerjump" data-v="man">${$t('main.tutorial.gladiator')}</button>` : ''}
    </div>
    <fieldset><legend>${$t('main.editor.school')}</legend>
      <div class="mknumbers">${box('denarii', $t('main.manPage.denarii'), 'cost')}${box('fame', $t('main.finishFight.fame'))}
        ${box('morale', $t('main.makerEffects.morale_of_all'))}${box('fatigue', $t('main.makerEffects.fatigue_of_all'))}
        ${house || fx.feud !== undefined ? box('feud', $t('main.makerEffects.grudge_of_the_rival')) : ''}${makerFavours(path)}</div>
    </fieldset><p>${$t('main.editor.delta')}</p>
    ${recruit ? makerChoices(path + '.recruit', $t('main.makerEffects.joins_the_school'), [['', $t('main.makerEffects.nobody')], ...recruits], fx.recruit === undefined ? '' : modSlug(fx.recruit) || null) : ''}
    ${men ? `<fieldset><legend>${$t('main.editor.manEffects')}</legend>
      <div class="mknumbers">${box('manMorale', $t('main.makerEffects.men.his_morale'))}${box('manFatigue', $t('main.makerEffects.men.his_fatigue'))}
        ${box('manXp', $t('main.makerEffects.men.his_experience'))}${box('manFame', $t('main.makerEffects.men.his_fame'))}${box('manInjury', $t('main.makerEffects.men.weeks_laid_up'))}
        ${STATS.map(k => makerBox(`${path}.manTrain.${k}`, $t('main.makerEffects.men.practice_stat_names', { STAT_NAMES: STAT_NAMES[k] }), 'num', { min: -10, max: 10 })).join('')}</div>
      </fieldset>
      ${makerChoices(path + '.manTrait', $t('main.makerEffects.men.a_trait_for_him'), traits, fx.manTrait || '')}
      ${makerBox(path + '.story', $t('main.makerEffects.men.a_line_for_his_story'), 'text')}` : `<p>${$t('main.editor.pickMan')}</p>`}`;
}
function makerAnswers({ d, path }) {
  const M = makerAt(), opts = Array.isArray(d.options) ? d.options : [], i = M.answer || 0;
  const p = `${path}.options.${i}`, o = opts[i] || {}, gamble = o.odds !== undefined, failed = gamble && M.failed;
  const branch = failed ? p + '.otherwise' : p;
  const answer = $t('main.makerEvent.opt.answer_v', { v: i + 1 });
  const nav = `<div class="mkanswers">${opts.map((opt, j) =>
    `<button data-act="makeranswer" data-v="${j}" data-toggle aria-pressed="${i === j}"><b>${j + 1}</b><span>${esc(modWord(opt && opt.label) || $t('main.project.unnamed'))}</span></button>`).join('')}
    <button data-act="makeropt"${opts.length >= MOD_LIMIT.opts ? ' disabled' : ''}>${$t('main.editor.add')}</button></div>`;
  if (!opts.length) return nav + `<p>${$t('main.editor.needAnswer')}</p>`;
  return `${nav}
    <div class="mkgrid">
      ${makerBox(p + '.label', answer, 'text')}
      ${makerBox(p + '.pay', $t('main.editor.pay'), 'cost')}
      ${makerTick(p + '.summary', $t('main.editor.hide'), true)}
      <div class="mktools"><button data-act="makergamble">${gamble ? $t('main.editor.certain') : $t('main.makerEvent.opt.make_it_a_gamble')}</button>
        ${opts.length > 1 ? `<button class="mkremove" data-act="makerremove">${$t('main.editor.remove')}</button>` : ''}</div>
    </div>
    ${gamble ? `<div class="mkgrid">
      ${makerBox(p + '.odds', $t('main.makerEvent.opt.the_chance_it_goes_well'), 'pct', { min: 0, max: 100 })}
      <div class="mkoutcomes"><button data-act="makeroutcome" data-v="yes" data-toggle aria-pressed="${!failed}">${$t('main.contracts.success')}</button>
        <button data-act="makeroutcome" data-v="no" data-toggle aria-pressed="${!!failed}">${$t('main.contracts.failure')}</button></div></div>` : ''}
    ${makerBox(branch + '.result', !gamble ? $t('main.makerEvent.opt.what_is_said_afterwards') : failed ? $t('main.makerEvent.opt.what_is_said_if_it_goes_badly') : $t('main.makerEvent.opt.what_is_said_if_it_goes_well'), 'long', { rows: 2 })}
    ${makerEffects(d, branch + '.effects', answer + (gamble ? ' · ' + (failed ? $t('main.contracts.failure') : $t('main.contracts.success')) : ''))}`;
}
function makerEvents(now) {
  const M = makerAt(), n = M.D.events.length, page = M.eventPage || 'story', d = now && now.d;
  const parts = [['story', $t('main.DTABS.story'), makerStory], ['cast', $t('main.editor.cast'), makerCast],
    ['when', $t('main.editor.when'), makerWhen], ['answers', $t('main.editor.answers', { n: d && Array.isArray(d.options) ? d.options.length : 0 }), makerAnswers]];
  const scene = d && MOD_SCENES.includes(d.scene) ? d.scene : 'ludus';
  return `<section class="mkeditor mkevents"><aside>
    ${d ? journalView(scene, TAB_NAMES[scene], esc(modWord(d.title) || $t('main.project.unnamed'))) : ''}
    <div class="mkroster"><button data-act="makeradd"${n >= MOD_LIMIT.events ? ' disabled' : ''}>+ ${$t('main.makerList.add.add_an_event')}</button>
      <span>${$t('main.editor.count', { n, max: MOD_LIMIT.events })}</span>
      <div id="makerList" class="mklist">${makerList()}</div>
      ${d ? `<button class="mkremove" data-act="makerdrop">${$t('main.editor.drop')}</button>` : ''}</div></aside>
    <div id="makerForm">${d ? makerPages(now, parts, page)
      : `<div class="mkempty">${campSign('temple')}<h4>${$t('main.editor.empty')}</h4><p>${$t('main.editor.begin')}</p></div>`}</div></section>`;
}
// The check uses the same reader as the installed list. Keep an expanded report open while a field changes.
function makerCheck(R, open) {
  if (R.problems.length) {
    const D = makerAt().D, empty = !D.gladiators.length && !D.origins.length && !D.events.length, n = R.problems.length;
    const summary = empty ? $t('main.project.start') : n === 1 ? $t('main.mods.problem') : $t('main.mods.problems', { n });
    return `<details class="${empty ? 'mkstart' : 'modbad'}"${(open === undefined ? !empty && n <= 3 : open) ? ' open' : ''}><summary>${summary}</summary>
      <ul>${R.problems.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>`;
  }
  return `<p class="mkready">${$t('main.project.ready', { adds: modAdds(R) })}</p>`;
}
// Confirm a particular change with the keyboard on Cancel. Nothing in the draft is editable behind the question.
function makerAsk(act, e) {
  const M = makerAt();
  if (e && e.detail > 1) return true;
  if (M.arm === act) { M.arm = ''; return false; }
  M.arm = act; makerPaint('[data-act=makercancel]'); return true;
}
function makerQuestion(M, R, now) {
  const name = esc(R.name), item = now && esc(modWord(now.d.name || now.d.title) || $t('main.project.unnamed'));
  const [question, detail, yes] = {
    makernew: [$t('main.project.newQuestion'), $t('main.project.lose', { name }), $t('main.makerModal.new_mod')],
    makerload: [$t('main.project.openQuestion'), $t('main.project.lose', { name }), $t('main.project.choose')],
    makerremove: [$t('main.editor.removePrompt', { n: (M.answer || 0) + 1 }), $t('main.editor.removeDetail'), $t('main.editor.remove')],
    makergamble: [$t('main.editor.gamblePrompt', { n: (M.answer || 0) + 1 }), $t('main.editor.gambleDetail'), $t('main.editor.certain')],
    makerdrop: [$t('main.project.removeQuestion', { item }), $t('main.project.onlyDraft'), $t('main.devPanel.remove')],
    makergame: [$t('main.project.overwrite'), $t('main.project.sameId', { name, id: esc(R.id) }), $t('main.project.replace')],
    modsreload: [$t('main.project.reloadQuestion'), $t('main.project.temporary'), $t('main.project.reload')]
  }[M.arm];
  return `<div class="maker"><section class="mkask"><h2>${question}</h2><p id="makerWarning">${detail}</p>
    <div><button data-act="makercancel" aria-describedby="makerWarning">${$t('main.saveActions.cancel')}</button>
    <button class="danger" data-act="${M.arm}" aria-describedby="makerWarning">${yes}</button></div></section></div>`;
}
function makerTitle(M, R) {
  const note = M.temporary ? $t('main.project.temporary') : M.D.dirty ? $t('main.project.saved') : '';
  return `<strong>${esc(R.name)}</strong>${note ? ' &middot; ' + note : ''}`;
}
function makerModal(R = makerRead(makerAt().D)) {
  const M = makerAt(), D = M.D, now = makerNow();
  if (M.arm) return makerQuestion(M, R, now);
  const tabs = [['head', 'book', $t('main.makerModal.tabs.the_mod')], ['gladiators', 'swords', $t('main.makerModal.tabs.gladiators_length', { length: D.gladiators.length })],
    ['origins', 'map', $t('main.makerModal.tabs.origins_length', { length: D.origins.length })], ['events', 'temple', $t('main.makerModal.tabs.events_length', { length: D.events.length })]];
  const body = M.tab === 'head' ? makerHead(R) : M.tab === 'origins' ? makerOriginsPage(now) : M.tab === 'gladiators' ? makerGladiators(now)
    : makerEvents(now);
  return `<div class="maker"><div class="mkpages">
    <header class="mktop">${titleCrest()}<div><h2>${$t('main.project.maker')}</h2><div id="makerTitle">${makerTitle(M, R)}</div></div>
      <button data-act="makerload" title="${esc($t('main.makerModal.opens_a_mods_folder_in_the_maker'))}">${$t('main.makerModal.open_a_mod')}</button>
      <button data-act="makernew">${$t('main.makerModal.new_mod')}</button></header>
    <div class="mktabs">${tabs.map(([k, icon, label]) => `<button data-act="makertab" data-v="${k}" data-toggle aria-pressed="${M.tab === k}">${campSign(icon)}${label}</button>`).join('')}</div>
    ${body}</div>
    <div class="mkcheck" role="status" tabindex="0"><div id="makerNote" tabindex="-1"${M.msg ? '' : ' hidden'}>${M.msg}</div><div id="makerCheck">${makerCheck(R)}</div></div>
    <input type="file" id="makerPicPick" accept="image/png,.png" hidden><input type="file" id="makerDirPick" webkitdirectory multiple hidden>
    <div class="mkfoot"><button data-act="makerback">${$t('main.makerModal.back_to_the_mods')}</button>
      <button data-act="makerzip" title="${esc($t('main.makerModal.saves_the_mods_folder_as_a_zip'))}">${$t('main.makerModal.save_as_a_zip')}</button>
      <button class="primary" data-act="makergame" title="${esc($t('main.makerModal.keeps_it_in_this_browser_as_the'))}">${$t('main.makerModal.put_it_in_the_game')}</button>
      ${ui.modsChanged ? `<button data-act="modsreload">${$t('main.project.reload')}</button>` : ''}</div></div>`;
}
function makerPaint(focus) {
  if (!makerOpen()) return;
  const pages = $('.mkpages'), list = $('#makerList');
  const top = pages && pages.scrollTop, left = list && list.scrollTop;
  modalQueue[0] = makerModal(); paintModal();
  if (!makerAt().arm) {
    if (top && !focus) $('.mkpages').scrollTop = top;
    if (left && $('#makerList')) $('#makerList').scrollTop = left;
    const pick = $('.mkorigins .mkitem.on, .mkeditor .mkitem.on');
    if (pick) pick.scrollIntoView({ block: 'nearest' });
    makerPics();
  }
  const target = focus && $(`#modalBox ${focus}`);
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: focus === '#makerForm input' ? 'center' : focus === '.mksections [aria-pressed=true]' ? 'start' : 'nearest' });
  }
}
// Only refresh the preview, list and check while typing. Keep the field and its text selection in place.
function makerFresh(path) {
  const M = makerAt(), R = makerRead(M.D), list = $('#makerList'), report = $('#makerCheck details');
  modalQueue[0] = makerModal(R);
  $('#makerTitle').innerHTML = makerTitle(M, R);
  $('#makerNote').hidden = true;
  $('#makerCheck').innerHTML = makerCheck(R, report ? report.open : undefined);
  if (M.tab === 'head') $('#makerPreview').innerHTML = makerPreview(R);
  else if (M.tab === 'gladiators') {
    // The other portraits and the controls under the keyboard have not changed.
    const d = makerNow().d;
    $('.mkfighters .mkitem.on b').textContent = modWord(d.name) || String(d.id || '?');
  } else if (M.tab === 'events') {
    const { d } = makerNow(), opts = d.options;
    if (path.endsWith('.title') || path.endsWith('.id')) {
      $('.mkevents .mkitem.on b').textContent = modWord(d.title) || String(d.id || '?');
      $('.mkevents .qcaption h3').textContent = modWord(d.title) || $t('main.project.unnamed');
    }
    if (path.endsWith('.text')) $('.mkstory div').innerHTML = modEsc(modWord(d.text));
    if (path.endsWith('.label')) $('.mkanswers [aria-pressed=true] span').textContent = modWord(opts[M.answer || 0].label) || $t('main.project.unnamed');
    if (path.endsWith('.scene')) {
      $('.mkevents [data-evart]').dataset.evart = d.scene;
      $('.mkevents .qcaption div').textContent = TAB_NAMES[d.scene];
      paintEventArt();
    }
    if (path.endsWith('.cost.0') && !d.cost) $('.mkfields [data-mk$=".cost.1"]').value = '';
    if (path.endsWith('.cost.1') && d.cost) $('.mkfields [data-mk$=".cost.0"]').value = d.cost[0];
  } else if (list) {
    const top = list.scrollTop;
    list.innerHTML = makerOriginList();
    list.scrollTop = top;
    if (path.endsWith('.name')) $('#makerSkin').innerHTML = makerSkin(makerNow());
  }
  makerPics(M.tab === 'gladiators' ? M.at.gladiators : undefined);
}
// A gladiator of the draft as the game would paint him: he is nobody's, and is not kept. bare: he is painted without the
// portrait his mod gives him, as the game would paint him with none.
function makerMan(d, bare) {
  const D = makerAt().D, origin = modWord(d.origin);
  const own = D.origins.find(o => cleanName(modWord(o.name), 24) === origin && modHex(o.skin));
  const o = ORIGINS.find(x => x.name === origin) || own || ORIGINS[0];
  const s = d.stats && typeof d.stats === 'object' ? d.stats : {}, st = k => modNum(s[k], 1, STAT_CAP) ? Math.round(s[k]) : 8;
  const hair = (Array.isArray(o.hair) ? o.hair : []).find(modHex) || '#3a2618';
  const g = { id: 0, name: modWord(d.name), origin: modWord(o.name), cls: makerStyle(d.style) || 'murmillo', stats: { str: st('str'), agi: st('agi'), skl: st('skl') },
    traits: (Array.isArray(d.traits) ? d.traits : []).filter(t => TRAITS[t]), hp: 0, fatigue: 0, morale: 60, injury: 0, weapon: 0, armor: 0, gear: null, scars: [],
    look: { skin: modHex(d.skin) ? d.skin : modHex(o.skin) ? o.skin : '#c89a74', hair: modHex(d.hair) ? d.hair : hair }, face: modNum(d.face, 0, 96) ? Math.round(d.face) : 0 };
  g.hp = maxHp(g);
  const pic = !bare && makerImg(D.pics[d.portrait]);
  if (pic) { g.art = 'maker:' + d.portrait; MOD_ART[g.art] = { pic, bare: makerImg(D.pics[d.portraitBare]) }; }
  return g;
}
// A picture of the draft, made once; once it has come the window's pictures are painted again.
const makerImgs = new Map();
function makerImg(url) {
  if (typeof url !== 'string') return null;
  if (!makerImgs.has(url)) { const p = new Image(); p.onload = () => { if (makerOpen()) makerPics(); }; p.src = url; makerImgs.set(url, p); }
  return makerImgs.get(url);
}
function makerPics(only) {
  const L = makerAt().D.gladiators;
  document.querySelectorAll('#modalBox [data-mkman]').forEach(cv => { const i = +cv.dataset.mkman, d = L[i]; if (d && (only === undefined || only === i)) drawPortrait(cv, makerMan(d), 0); });
  document.querySelectorAll('#modalBox [data-mkbust]').forEach(cv => {
    const g = makerMan(L[makerAt().at.gladiators]), ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawBust(ctx, g, TEAM_COL[0], undefined, null, { bare: cv.dataset.mkbust === 'portraitBare' });
  });
  document.querySelectorAll('#modalBox [data-mkfig]').forEach(cv => { const d = L[+cv.dataset.mkfig]; if (d) { try { paintFigure(cv, makerMan(d)); } catch (e) { /* the fight's code is not loaded */ } } });
}
// A file handed to the player to keep (the browser's own way of saving what is downloaded).
function makerDownload(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// A mod opened in the maker in the place of the draft; one with changes that are not kept anywhere asks first (arm).
function makerTake(src, said) {
  const M = makerAt();
  M.D = makerDraft(src); M.tab = 'head'; makerEventStart(M); M.fighterPage = 'profile'; M.at = { gladiators: 0, origins: 0, events: 0 }; M.arm = '';
  const msg = said + (M.D.lost ? $t('main.makerTake.join_could_not_be_read_it_is_not', { join: esc(M.D.lost.join(', ')) }) : '');
  delete M.D.lost;
  makerKeep(); M.msg = msg;
}
// A portrait picked for a gladiator (makerpic): a PNG of the size a portrait is, kept in the draft beside his id.
async function makerPicAdd(file) {
  const M = makerAt(), path = M.picFor, d = path && makerGet(M.D, path.split('.').slice(0, 2).join('.'));
  if (!file || !d) return;
  if (!/\.png$/i.test(file.name) && file.type !== 'image/png') { M.msg = $t('main.makerPicAdd.a_portrait_must_be_a_png_picture'); makerPaint(); return; }
  if (file.size > MOD_LIMIT.pic) { M.msg = $t('main.makerPicAdd.that_picture_is_too_big_a', { v: MOD_LIMIT.pic / 1024 }); makerPaint(); return; }
  const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(file); });
  const p = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
  if (!makerOpen() || M.arm || M.picFor !== path || M.tab !== 'gladiators' || !makerNow() || makerNow().d !== d) return;
  if (!p) { M.msg = $t('main.makerPicAdd.that_picture_could_not_be_read'); makerPaint(); return; }
  const bare = path.endsWith('Bare'), stem = `art/${modSlug(d.id) || 'man'}${bare ? '-bare' : ''}`;
  // Two men can still share an id while a draft is unfinished. Keep each portrait separate.
  const used = new Set(M.D.gladiators.flatMap(g => g === d ? [bare ? g.portrait : g.portraitBare] : [g.portrait, g.portraitBare]));
  let at = stem + '.png';
  for (let i = 2; used.has(at); i++) at = stem + '-' + i + '.png';
  M.D.pics[at] = url; makerSet(M.D, path, at); M.D.dirty = true; makerKeep();
  M.msg = p.width * 56 === p.height * 48 ? (p.width === 48 ? '' : $t('main.makerPicAdd.it_is_width_by_height_the_game', { width: p.width, height: p.height }))
    : $t('main.makerPicAdd.it_is_width_by_height_not_the', { width: p.width, height: p.height });
  makerPaint(`[data-act=makerpic][data-v="${path}"]`);
}
addEventListener('input', e => {
  const el = e.target;
  if (!el || !el.dataset || el.dataset.mk === undefined || el.type === 'checkbox' || el.type === 'radio' || !makerOpen()) return;
  makerField(el);
  if (el.type === 'range') { const s = el.closest('label').querySelector('span'); if (s) s.textContent = $t('main.top.face_value_of_96', { value: el.value }); }
  makerFresh(el.dataset.mk);
});
addEventListener('change', e => {
  const el = e.target;
  if (!el || !makerOpen()) return;
  if (el.id === 'makerPicPick') { makerPicAdd(el.files && el.files[0]).catch(err => { makerAt().msg = esc(String(err && err.message || err)); makerPaint(); }); el.value = ''; return; }
  if (el.id === 'makerDirPick') {
    if (!el.files.length) return;
    // Keep the current draft until a readable folder arrives. Editing in the meantime cancels the request.
    const M = makerAt(), reading = M.reading = modsRead(el.files);
    reading.then(srcs => {
      if (M.reading !== reading || !makerOpen() || M.arm) return;
      const R = srcs.length && readMod(srcs[0]);
      if (!R) M.msg = $t('main.modsAdd.there_is_no_mod_json_in_that');
      else if (R.bad) M.msg = esc(R.problems[0]);
      else makerTake(srcs[0], $t('main.top.name_is_open_in_the_maker_v', { name: esc(R.name), v: srcs.length > 1 ? $t('main.top.that_folder_holds_length_mods', { length: srcs.length }) : '' }));
      makerPaint('#makerNote');
    }).catch(err => {
      if (M.reading !== reading || !makerOpen() || M.arm) return;
      M.msg = $t('main.top.that_folder_could_not_be_read_v', { v: esc(String(err && err.message || err)) }); makerPaint('#makerNote');
    });
    el.value = ''; return;
  }
  if (el.dataset.mk === undefined) return;
  if (el.type === 'radio' || el.type === 'checkbox') {
    makerField(el); makerFresh(el.dataset.mk);
  } else if (el.type === 'color') makerPaint(`[data-mk="${el.dataset.mk}"]`);
});

// ---------- the main menu ----------
// The first thing on the screen when the game is opened, and where "Main menu" in the menu leads. The campaign last
// played is already loaded under it. Its own yard stands at dusk behind the name, with two of its men sparring.
// Nothing of the game is said or asked (a report, an event, a fight still to be fought) until the player goes on.

let titleScreen = null;      // the main menu, while it is up: its element, its canvas, whether the house behind it has yet been begun, and when it was last saved
const titleOn = () => !!titleScreen;
// With no campaign kept, the house behind it is one founded only so that there is something to show: it is not kept until it is begun.
const titleFresh = () => !!titleScreen && titleScreen.fresh;      // (unbegunHouse, in sim.js, founds it)
// The notice at the foot of the menu opens the notes of the last update, with a way to the full list.
function titleNews() {
  const notes = [
    [$t('main.titleNews.notes.two_players_one_sand'), $t('main.titleNews.notes.fight_a_friends_gladiator_from')],
    [$t('main.titleNews.notes.mods_and_the_mod_maker'), $t('main.titleNews.notes.new_gladiators_origins_events')],
    [$t('main.titleNews.notes.the_uncles_debts'), $t('main.titleNews.notes.the_main_story_goes_on_out_in')],
    [$t('main.titleNews.notes.steam_cloud_and_achievements'), $t('main.titleNews.notes.campaigns_follow_you_between')],
  ];
  return `<div class="tnews" role="region" aria-label="${$t('main.titleNews.news_of_the_latest_update')}">
    <h2>${$t('main.titleNews.acta_diurna_what_is_new')}</h2>
    <ul>${notes.map(([head, line]) => `<li><b>${head}</b><span>${line}</span></li>`).join('')}</ul>
    <p class="dim">${$t('main.titleNews.version_news_version_news_day', { NEWS_VERSION, NEWS_DAY })}</p>
    <div class="row"><button class="primary" data-act="close">${$t('main.helpModal.close')}</button>
      <button data-act="titlelink" data-v="site">${$t('main.titleNews.all_the_notes_on_the_website')}</button></div>
  </div>`;
}
// What it offers. With every slot in use a new game has no room, and is sent to the saves to make some.
function titleMenu() {
  const fresh = titleScreen.fresh, item = (act, label, note) => `<button class="titem" data-act="${act}"${note ? tip(note) : ''}>${label}</button>`;
  let kept = 0, free = 0;
  for (let n = SLOT_COUNT; n >= 1; n--) { if (slotInfo(n)) kept++; else free = n; }
  // (a campaign that would not open is still kept: the menu says so, and what may be done about it)
  const shut = loadFailed && slotInfo(loadFailed) ? `<p class="tnote" role="status">${$t('main.titleMenu.shut.the_campaign_in_slot_loadfailed', { loadFailed })}</p>` : '';
  const say = { site: $t('main.titleMenu.say.website_the_home_of_ludus_magnus'), discord: $t('main.titleMenu.say.discord_join_the_players_ask_and'), steam: $t('main.titleMenu.say.steam_wishlist_the_game_or_leave'), x: $t('main.titleMenu.say.x_news_of_the_game_as_it_is_made'), bluesky: $t('main.titleMenu.say.bluesky_news_of_the_game_as_it'), youtube: $t('main.titleMenu.say.youtube_trailers_and_devlogs'), tiktok: $t('main.titleMenu.say.tiktok_short_clips_from_the'), reddit: $t('main.titleMenu.say.reddit_the_subreddit_for_stories') };      // (what each of the game's places elsewhere is for: SOCIAL)
  const start = fresh && slot ? $t('main.titleMenu.a_school_two_men_and_a_leaking') : free ? $t('main.titleMenu.a_new_house_in_slot_free', { free }) : $t('main.titleMenu.every_slot_is_in_use');
  const note = fresh ? start : $t('main.titleMenu.v_week_day_name_saved_ago', { v: G.label ? esc(G.label) + ' &middot; ' : '', day: G.day, name: TIERS[tier()].name, ago: ago(titleScreen.at || G.savedAt) });
  return `${shut}<p id="titleNote">${note}</p>
    <button class="titem primary" data-act="${fresh ? 'titlenew' : 'titlego'}" aria-describedby="titleNote">${fresh ? $t('main.savesModal.free.new_game') : $t('main.okBtn.continue')}</button>
    <div class="tways">
      ${fresh ? '' : item('titlenew', $t('main.savesModal.free.new_game'), start)}
      ${item('saves', $t('main.renderTop.saves'), fresh ? (kept ? $t('main.titleMenu.load_one_or_bring_one_in_from_a') : $t('main.titleMenu.bring_a_campaign_in_from_a_file')) : kept > 1 ? $t('main.titleMenu.kept_campaigns_kept', { kept }) : $t('main.titleMenu.copy_export_or_bring_one_in_from'))}
      ${item('titleset', $t('main.menuModal.settings'), $t('main.menuModal.sound_music_how_fights_are_shown'))}
      ${item('codex', $t('main.menuModal.encyclopedia'), $t('main.menuModal.styles_abilities_traits_and_gear'))}
      ${item('mods', $t('main.modsModal.mods'), MODS.some(M => M.on) ? $t('main.titleMenu.length_on_join', { length: MODS.filter(M => M.on).length, join: MODS.filter(M => M.on).map(M => M.name).join(', ') }) : $t('main.titleMenu.gladiators_events_and_portraits'))}
    </div>
    <div class="tfoot">
      <button class="titem tnotice" data-act="titlenews">${$t('main.titleNews.acta_diurna_what_is_new')}<span>${$t('main.titleNews.version_news_version_news_day', { NEWS_VERSION, NEWS_DAY })}</span></button>
      <div class="tsocial">${Object.keys(SOCIAL).map(k => `<button class="titem tsoc" data-act="titlelink" data-v="${k}" aria-label="${say[k]}" data-tip="${say[k]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SOCIAL[k][1]}"/></svg></button>`).join('')}</div>
      <div class="tlow">${item('titlereport', $t('main.titleMenu.report_a_bug_or_idea'))}
        ${canFull() ? item('fullscreen', isFull() ? $t('main.renderTop.leave_full_screen') : $t('main.renderTop.full_screen')) : ''}
        ${DESKTOP ? item('titleexit', $t('main.menuModal.exit_the_game')) : ''}</div>
    </div>`;
}
// The buttons are written again when what they say has changed; the keyboard stays on the one it was on, and when the menu comes up it is on the first.
function titleWrite(first) {
  if (!titleScreen) return;
  const box = titleScreen.el.querySelector('.titlemenu'), at = document.activeElement, was = at && box.contains(at) ? `[data-act="${at.dataset.act}"]${at.dataset.v ? `[data-v="${at.dataset.v}"]` : ''}` : '';      // (the social marks are one act, told apart by data-v)
  box.innerHTML = titleMenu();
  const to = (was && box.querySelector(was)) || (first || was ? box.querySelector('button') : null);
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
  try { drawYard(cv, ts / 1000); sceneShade(cv, cv.width / 590, true); }
  catch (e) { console.error(e); cancelAnimationFrame(T.raf); }      // a picture that cannot be painted leaves the menu standing over the dark
}
// One spray of laurel, reflected about the sword.
function titleCrest() {
  const spray = `<path d="M47 62 Q1 48 20 12" stroke="#bd9150" stroke-width="1.5" fill="none"/><path d="M19 16 Q18 8 26 3 Q26 12 19 16"/>
    ${[[15, 25, 2], [15, 34, -14], [18, 43, -35], [24, 50, -55], [32, 56, -67], [41, 60, -79]].map(([x, y, angle]) => `<g transform="translate(${x} ${y}) rotate(${angle})"><path d="M0 0 Q-8 -3 -8 -13 Q-1 -8 0 0" fill="#d7a557"/><path d="M0 0 Q0 -7 8 -12 Q7 -4 0 0"/></g>`).join('')}`;
  return `<svg viewBox="0 0 88 66" fill="#edc17b" aria-hidden="true">${spray}<g transform="translate(88 0) scale(-1 1)">${spray}</g>
    <path d="M40 18 L48 18 48 37 44 49 40 37Z" fill="#ffe8ac"/><path d="M44 18 L48 18 48 37 44 49Z" fill="#be8444"/>
    <path d="M34 17L37 14H51L54 17V19H34Z M42 13V5H46V13Z"/><circle cx="44" cy="4" r="3.5"/></svg>`;
}
// at: when the campaign behind it was last saved, where that is not what the campaign itself says (loading a campaign saves it again).
function titleShow(fresh, at) {
  if (titleScreen) return;
  const old = document.getElementById('title'); if (old) old.remove();      // (one still fading from a moment ago)
  const el = document.createElement('div');
  el.id = 'title'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', $t('main.titleShow.ludus_magnus_the_main_menu'));
  el.className = 'dark';
  el.innerHTML = `<div class="titlehero">
      <div class="titlestage" data-act="titlewalk" role="img" aria-label="${$t('main.titleShow.the_yard_of_your_school_as_it')}">
        <canvas id="titleCanvas" width="1180" height="380" aria-hidden="true"></canvas>
      </div>
      <div class="titlename" aria-hidden="true"><i>${titleCrest()}</i><b>${$t('main.titleShow.ludus_magnus')}</b></div>
    </div>
    <div class="titlemenu"></div>`;
  document.body.appendChild(el);
  hideTip();
  titleScreen = { el, cv: el.querySelector('#titleCanvas'), fresh: !!fresh, at: at || 0, last: 0, raf: 0 };
  unsavedPaint();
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
  unsavedPaint();
  setTimeout(() => T.el.remove(), 500);
  if (typeof startYard === 'function') startYard();
}
// The game goes on from where it was left: what was waiting to be shown, told or asked is brought out now.
function resume() {
  if (typeof cineFirst === 'function') cineFirst();
  showReports();
  if (G.pendingEvent) showEvent();
  else if (G.field && G.field.fight && !fight) startWildFight();      // the game was closed with a fight out in the province still to be fought: fight it
  checkEnd(); showLesson();
}
// While it is up and nothing is open over it, the keys are its own: Tab and the arrows go round what it offers, Enter and
// Space take the one the keyboard is on, and nothing reaches the game under it.
document.addEventListener('keydown', e => {
  if (!titleScreen || modalQueue.length) return;
  if (e.key === 'Tab') e.stopPropagation(); else e.stopImmediatePropagation();      // (Tab is still heard by a11y.js, which notes that the keyboard is in use)
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const btns = [...titleScreen.el.querySelectorAll('button:not(:disabled)'), ...document.querySelectorAll('#notices button:not(:disabled)')], i = btns.indexOf(document.activeElement);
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
    if (theirs) showUpdateBar(theirs === mine ? '' : theirs);
  }).catch(() => { /* offline, or served from inside the exe: nothing to do */ });
}
// Only one notice at a time. A new build can wait behind a failed save, including
// a save that failed when the player asked to reload. Never reload on recovery.
function showUpdateBar(build = 'new') {
  ui.updateBuild = build !== ui.laterBuild ? build : '';
  unsavedPaint();
}
function noticeWrite(id, html) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el.hidden !== !html) el.hidden = !html;
  if (html !== el.said) { el.said = html; el.innerHTML = html; }      // keep focus and quiet live regions through repaints
}
function noticeSign(kind) {
  const path = {
    warning: 'M12 2L23 21H1ZM12 9V14M12 17V17.5',
    retry: 'M4 4V10H10M4 10A9 9 0 1 1 5 18',
    export: 'M12 2V15M6 9L12 15L18 9M3 15V21H21V15',
    update: 'M12 16V3M5 10L12 3L19 10M4 21H20',
    later: 'M21 12A9 9 0 1 1 3 12A9 9 0 0 1 21 12M12 7V12L16 14',
  }[kind];
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
}
// save() tells us when a write first fails and when one succeeds again. Render
// keeps the slot and week current even if every write since then has failed.
function unsavedPaint() {
  const failed = !!saveFailed && !!G && !!slot && !titleFresh();
  // A retry count or the time of a file copy belongs only to this campaign.
  if (!failed || ui.failedSlot !== slot) {
    ui.failedSlot = failed ? slot : 0;
    ui.unsavedOut = ui.saveTries = 0; ui.exportError = '';
  }
  let warning = '', update = '';
  if (failed) {
    const exported = ui.unsavedOut ? $t('main.unsavedPaint.html.it_was_exported_to_a_file_at', { clockAt: clockAt(ui.unsavedOut) }) : '';
    const detail = ui.exportError || exported || $t('main.notice.keep_copy');
    warning = `<div class="noticeRow">
      <div class="noticeHead">${noticeSign('warning')}<div><b>${ui.saveTries ? $t('main.notice.retry_failed', { count: ui.saveTries }) : $t('main.notice.failed')}</b>
        <small>${$t('main.notice.slot', { slot, week: G.day })}</small></div></div>
      <div class="noticeText">${unsavedSince()}<small>${detail}${ui.updateBuild ? ` <strong>${$t('main.notice.waiting')}</strong>` : ''}</small></div>
      <div class="noticeActions"><button class="primary" data-act="saveretry">${noticeSign('retry')}${$t('main.unsavedPaint.html.try_again')}</button>
        <button data-act="slotexport" data-v="${slot}">${noticeSign('export')}${$t('main.unsavedPaint.html.export_to_a_file')}</button></div>
    </div>`;
  } else {
    if (ui.updateBuild) {
      update = `<div class="noticeRow">
        <div class="noticeHead">${noticeSign('update')}<b>${$t('main.notice.ready')}</b></div>
        <div class="noticeText">${$t('main.showUpdateBar.a_newer_version_of_ludus_magnus')}${!titleFresh() && G && slot ? `<small>${$t('main.notice.before_reload', { slot })}</small>` : ''}</div>
        <div class="noticeActions"><button class="primary" data-act="reload">${noticeSign('retry')}${$t('main.showUpdateBar.reload_now')}</button>
          <button data-act="updatelater">${noticeSign('later')}${$t('main.showUpdateBar.later')}</button></div>
      </div>`;
    }
  }
  if (warning || update) noticeWrite('saveok', '');
  noticeWrite('unsaved', warning);
  noticeWrite('updatebar', update);
}
const clockAt = t => new Date(t).toLocaleTimeString([], { timeStyle: 'short' });
// Since when the campaign being played has gone unsaved, said for the bar and for the saves window.
function unsavedSince() {
  return G.savedAt ? $t('main.unsavedSince.nothing_done_since_clockat_is', { clockAt: clockAt(G.savedAt) }) : $t('main.unsavedSince.nothing_of_this_campaign_is_kept');
}

// Make room above the game even when the words wrap or the interface is enlarged.
// The bar is out of the way during combat and cinematics, and comes back afterwards.
if (typeof ResizeObserver === 'function' && $('#notices')) {
  new ResizeObserver(() => {
    const height = Math.ceil($('#notices').getBoundingClientRect().height / (ui.z || 1));
    if (height === (ui.noticeHeight || 0)) return;
    ui.noticeHeight = height;
    document.documentElement.style.setProperty('--notice-h', height + 'px');
    sceneOutPlace();
    for (const q of ['#view', '#man', '#codexList']) pageFit($(q));
  }).observe($('#notices'));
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
