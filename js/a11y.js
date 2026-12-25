'use strict';
// Accessibility: the game played from a keyboard, and read out by a screen reader.
//
// The interface is rebuilt after everything the player does, which throws away whatever the keyboard was resting on,
// and a good deal of it is drawn on canvases that say nothing to a screen reader. So, after each rebuild, this file:
//   - gives every clickable thing that is not a real button the manners of one (a Tab stop, a role, Enter and Space);
//   - puts the keyboard back on the thing it was on, or the nearest thing to it;
//   - treats the dialog as a dialog: named, entered when it opens, and everything behind it out of reach;
//   - names what has only a picture, and says whether a switch is on;
//   - shows an explanation for whatever the keyboard rests on, as the mouse would;
//   - lists the places of the town as buttons, for whoever cannot click a picture of them;
//   - says aloud what changes without being asked: a new screen, the steward, a fight as it goes, the country
//     the column is marching through.
// Nothing here changes a rule of the game. It is all in one function so that it adds one name to the page.

(function () {
  const doc = document, root = doc.documentElement, q = s => doc.querySelector(s), qa = (s, el) => [...(el || doc).querySelectorAll(s)];
  const first = text => String(text || '').split('\n')[0];
  const st = { tabbing: false, last: null, lastEl: null, opener: null, modalWas: false, tab: null, steward: '', logN: 0, logB: null, order: '', back: {}, places: '', queued: false };

  // ---------- who is at the keyboard ----------
  // Tab says the player is finding his way by keyboard; a press of the mouse says he is not. Only for the first
  // is the keyboard put back after a rebuild: a player with a mouse expects Enter and Space to do what they always did.
  doc.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    st.tabbing = true; root.classList.add('tabbing');
    const box = q('#modalBox');
    if (q('#modal').hidden) return;
    // The save warning stays above a dialog. Its two actions follow the dialog's
    // own controls in the Tab order, even though it precedes the game in the page.
    const recovery = qa('#unsaved button').filter(usable);
    if (!box.contains(e.target) && !recovery.includes(e.target)) return;
    const stops = qa('[tabindex],button,input,select,textarea,summary,a[href]', box).filter(el => el.tabIndex >= 0 && usable(el));
    const first = stops[0], last = stops[stops.length - 1];
    let to;
    if (recovery.includes(e.target)) {
      if (e.shiftKey && e.target === recovery[0]) to = last || box;
      if (!e.shiftKey && e.target === recovery[recovery.length - 1]) to = first || box;
    } else if (!first || (e.shiftKey ? e.target === first || e.target === box : e.target === last)) {
      to = e.shiftKey ? recovery[recovery.length - 1] || last || box : recovery[0] || first || box;
    }
    if (to) { e.preventDefault(); putFocus(to); }
  }, true);
  doc.addEventListener('mousedown', () => { st.tabbing = false; root.classList.remove('tabbing'); }, true);

  // ---------- saying things ----------
  const live = doc.createElement('div');
  live.id = 'live'; live.className = 'sr'; live.setAttribute('aria-live', 'polite'); live.setAttribute('role', 'status'); live.setAttribute('aria-atomic', 'true');
  doc.body.appendChild(live);
  let sayT = 0, sayQ = [];
  function say(text) {
    text = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text || sayQ.includes(text)) return;
    sayQ.push(text);
    if (sayT) return;
    sayT = setTimeout(() => { sayT = 0; live.textContent = sayQ.splice(0).map(t => (/[.!?]$/.test(t) ? t : t + '.')).join(' '); }, 120);     // one breath for everything that changed together
  }

  doc.addEventListener('feedback', e => say(e.detail));

  // ---------- one thing the keyboard can be put back on ----------
  const HOSTS = '#modalBox, #arenaPick, #arenaLog, #arenaHand, #arenaBar, #camp, #mapOrder, #whereabouts, #landOut, #landPanel, #man, #title, #tutor, #yardOut, #places, #topbar, #sidefoot, #view, #dev, #updatebar, #unsaved';
  function keyOf(el) {
    if (!el || el === doc.body || !el.closest) return null;
    const reason = el.matches('.tipreason'), act = reason ? el.previousElementSibling : el.closest('[data-act]'), host = el.closest(HOSTS);
    return { reason, host: host ? host.id : '', act: act ? act.dataset.act : '', v: act ? act.dataset.v || '' : '', w: act ? act.dataset.w || '' : '', id: el.id || '', chg: el.dataset.chg || '', cv: el.dataset.chg ? el.dataset.v || '' : '', text: act ? '' : (el.textContent || '').trim().slice(0, 40) };
  }
  // what takes the keyboard for a clickable thing: itself, or the name inside it when it holds buttons of its own
  const handle = el => (el.matches('button, input, select, [tabindex]') ? el : el.querySelector('[role=button][tabindex]') || el);
  const usable = el => el && !el.disabled && el.getClientRects().length && !el.closest('[inert]');
  function findAgain(k) {
    if (!k) return null;
    const host = k.host ? doc.getElementById(k.host) : doc.body;
    if (!host) return null;
    if (k.id) { const el = doc.getElementById(k.id); if (usable(el)) return el; }
    if (k.chg) { const el = qa('[data-chg]', host).find(x => x.dataset.chg === k.chg && (x.dataset.v || '') === k.cv); if (usable(el)) return el; }
    if (k.act) {
      if (k.reason) {
        const b = qa('button:disabled[data-tip]', host).find(x => x.dataset.act === k.act && (x.dataset.v || '') === k.v && (x.dataset.w || '') === k.w);
        if (b && usable(b.nextElementSibling) && b.nextElementSibling.matches('.tipreason')) return b.nextElementSibling;
      }
      const all = qa('[data-act]', host).filter(x => x.dataset.act === k.act && usable(x));
      const el = all.find(x => (x.dataset.v || '') === k.v && (x.dataset.w || '') === k.w) || all.find(x => (x.dataset.v || '') === k.v) || (k.host === 'modalBox' ? null : all[0]);      // a new page of a dialog starts at its top
      if (el && usable(handle(el))) return handle(el);
    }
    if (k.text) { const el = qa('button,[tabindex="0"]', host).find(x => (x.textContent || '').trim().slice(0, 40) === k.text && usable(x)); if (el) return el; }
    return null;
  }
  function rememberFocus(el) {
    const modal = el.closest('#modalBox');
    if (modal && !st.modalWas && !st.opener) st.opener = st.last;
    st.lastEl = el;
    st.last = keyOf(el);
    if (el.matches('#places button')) walkFocus(el);
    showTipFor(el);
  }
  doc.addEventListener('focusin', e => rememberFocus(e.target));
  doc.addEventListener('focusout', e => {
    const box = q('#tip');
    if (box && box.dataset.by === 'key') hideTip();
    if (e.target.closest('#whereabouts') && !(e.relatedTarget && e.relatedTarget.closest('#whereabouts'))) closeDescription();
  });
  const lost = () => !doc.activeElement || doc.activeElement === doc.body || !usable(doc.activeElement);
  function putFocus(el) {
    if (!usable(el)) return;
    if (!el.matches('button, input, textarea, select, summary, [tabindex]')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
    if (el.matches('button, input, textarea, select, [tabindex="0"]')) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // Keep a return address for each layer. A practice fight can be opened on top of
  // a profile, and a report on top of the fight. A hidden button can still be connected.
  function restoreFocus() {
    let back = null, enteredLand = false;
    for (const id of ['man', 'land', 'arena']) {
      const layer = doc.getElementById(id), up = layer && !layer.hidden && (id !== 'land' || !q('#wilds').hidden);
      if (up && !(id in st.back)) {
        st.back[id] = st.last;
        if (id === 'land') enteredLand = true;
      }
      else if (!up && id in st.back) { back = st.back[id]; delete st.back[id]; }
    }
    if (!st.tabbing || !q('#modal').hidden || q('#cine')) return;
    if (lost() && st.last && (st.last.host === 'unsaved' || st.last.host === 'updatebar')) {
      const back = findAgain(st.last) || q('#unsaved [data-act=saveretry]') || q('#title:not(.gone) button');
      if (usable(back)) { putFocus(back); return; }
    }
    if (q('#title:not(.gone)')) return;
    if (enteredLand && usable(q('#landPanel'))) {
      putFocus([q('#landOut button'), q('#landPanel')].find(usable));
      return;
    }
    if (!lost()) return;
    if (!back && (!st.lastEl || usable(st.lastEl))) return;
    const front = ['arena', 'man', 'land', 'wilds', 'view'].map(id => doc.getElementById(id)).find(usable);
    if (!front) return;
    const host = st.last && st.last.host && doc.getElementById(st.last.host);
    const target = findAgain(back) || findAgain(st.last);
    if (target) putFocus(target);
    else if (host && usable(host) && front.contains(host)) putFocus(host);
    else putFocus(front);
  }

  // ---------- explanations for the keyboard ----------
  function showTipFor(el) {
    if (!st.tabbing || !el.closest) return;
    let src = el.closest(TIP_SOURCE);
    if (el.matches('.tipreason')) {
      src = el.previousElementSibling;
      if (src) src.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (!src && el.matches('.smithlist [data-act=rowsel]')) src = el.querySelector('[data-cmp]');
    keyTip(el, src);
  }

  // Keep native disabled buttons disabled. A separate stop lets a keyboard reader find
  // their explanations without making the action (or an enclosing clickable row) fire.
  function reasons() {
    for (const t of qa('.tipreason')) {
      const b = t.previousElementSibling;
      if (!b || !b.matches('button:disabled[data-tip]')) t.remove();
    }
    for (const b of qa('button:disabled[data-tip]')) {
      if (!b.dataset.tip || (b.nextElementSibling && b.nextElementSibling.matches('.tipreason'))) continue;
      const t = doc.createElement('span');
      t.className = 'tipreason'; t.tabIndex = 0;
      t.setAttribute('role', 'note');
      t.setAttribute('aria-label', b.getAttribute('aria-label') || b.textContent.trim() || $t('main.events.unavailable'));
      b.after(t);
    }
  }
  doc.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.tipreason')) {
      e.preventDefault(); e.stopImmediatePropagation();
    }
  }, true);

  // Holding Enter must not answer the confirmation that the first press just opened.
  window.addEventListener('keydown', e => {
    if (e.repeat && e.key === 'Enter' && e.target.matches && e.target.matches('button, [role=button]')) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);

  // ---------- Enter and Space on what is not a real button ----------
  doc.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || (e.key !== 'Enter' && e.key !== ' ')) return;
    const el = e.target;
    if (!el || !el.matches || !el.matches('[role=button]:not(button)')) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat && el.getAttribute('aria-disabled') !== 'true') el.click();
  }, true);

  // ---------- the dialog ----------
  function tendModal() {
    const m = q('#modal'), box = q('#modalBox');
    if (!m || !box) return;
    const open = !m.hidden, arena = q('#arena'), wilds = q('#wilds'), man = q('#man'), fightOn = arena && !arena.hidden, away = wilds && !wilds.hidden, manUp = !!man && !man.hidden;      // (man: a man's page, over the province: main.js)
    // what lies under something else cannot be reached, by Tab or by a screen reader
    const cineUp = !!doc.getElementById('cine');      // the opening (intro.js) is over everything
    const titleUp = !!doc.querySelector('#title:not(.gone)');      // the main menu (main.js) is over the game, and under a window opened from it
    const title = q('#title');
    if (title) { if (titleUp && !open) title.setAttribute('aria-owns', 'notices'); else title.removeAttribute('aria-owns'); }
    if (open) box.setAttribute('aria-owns', 'notices'); else box.removeAttribute('aria-owns');
    const behind = { app: open || fightOn || away || manUp || cineUp || titleUp, wilds: open || fightOn || manUp || cineUp || titleUp, man: open || fightOn || cineUp || titleUp, arena: open || cineUp || titleUp, tutor: open || fightOn || manUp || away || cineUp || titleUp, title: open || cineUp || !titleUp, dev: open || cineUp };
    for (const id in behind) { const el = doc.getElementById(id); if (el && el.inert !== behind[id]) el.inert = behind[id]; }
    if (open) {
      const h = box.querySelector('h2, h3, .who, b');
      if (h) { if (!h.id) h.id = 'modalTitle'; box.setAttribute('aria-labelledby', h.id); } else box.removeAttribute('aria-labelledby');
      if (!st.modalWas && !st.opener) st.opener = st.last;                 // where to go back to when it shuts
      if (!box.contains(doc.activeElement) && !(st.modalWas && q('#unsaved')?.contains(doc.activeElement))) {
        const again = !box._fresh && st.tabbing && st.last && (st.last.host === 'modalBox' || (st.modalWas && st.last.host === 'unsaved')) ? findAgain(st.last) : null;
        // Remember the Chronicle opener before placing the keyboard on Keep playing or Back.
        (box.querySelector('.restartsafe') || again || box).focus({ preventScroll: true });
      }
      box._fresh = false;
    } else if (st.modalWas) {
      const back = st.tabbing ? findAgain(st.opener) : null;
      st.opener = null;
      if (back) putFocus(back); else if (lost() && doc.activeElement && doc.activeElement !== doc.body) doc.activeElement.blur();
    }
    st.modalWas = open;
  }

  // One Tab stop for walking. The two columns follow the same geography as the street.
  function tendPlaces() {
    const nav = q('#places');
    if (!nav || !G || G.field || onStreet()) return;
    const marks = villageMarks(), folk = fountainFolk(), open = gateOpen(), here = vil.out || vil.inside || ui.tab;
    const dg = daysToGames(), visitors = folk.map((f, i) => ({
      key: 'giver' + i, name: f.q && f.q.giver ? f.q.giver.name : $t('a11y.tendPlaces.a_visitor'),
      note: f.owed ? $t('a11y.walk.collect') : $t('a11y.walk.offer'),
    }));
    const sig = JSON.stringify([here, open, visitors, marks, dg]);
    if (sig === st.places) return;
    st.places = sig;
    const gate = { key: 'gate', name: $t('main.viewStreet.door.east_gate'), note: open ? $t('a11y.walk.roads') : $t('a11y.walk.local') };
    const choice = p => {
      const current = p.key === here, mark = marks[p.key], info = PLACE_INFO[p.key] || '';
      const games = p.key === 'arena' ? dg ? $t('a11y.tendPlaces.note.games_in_daystogames_week_v', { daysToGames: dg, v: dg === 1 ? '' : 's' }) : $t('a11y.tendPlaces.note.games_this_week') : '';
      const detail = info.slice(info.indexOf(':') + 1).trim().toLowerCase();
      const note = [p.what && $t('a11y.walk.outside', { what: p.what }), p.note || detail.charAt(0).toUpperCase() + detail.slice(1), games,
        mark === '!' ? $t('a11y.tendPlaces.note.something_new_since_you_were') : mark ? $t('a11y.tendPlaces.note.marks_waiting', { marks: mark }) : ''].filter(Boolean).join(' · ');
      return `<button data-act="goto" data-v="${p.key}" tabindex="${current ? 0 : -1}"${current ? ' aria-current="location"' : ''}>
        ${esc(p.name)}${current || mark ? `<em aria-hidden="true">${current ? $t('a11y.walk.here') : esc(String(mark))}</em>` : ''}
        <span class="sr">${esc(note)}</span></button>`;
    };
    const group = (label, rows) => `<section role="group" aria-label="${esc(label)}"><strong aria-hidden="true">${label}</strong>${rows.map(choice).join('')}</section>`;
    nav.innerHTML = `<div class="walkhead"><b id="placesHead">${$t('a11y.walk.title')}</b><span id="walkKeys">${$t('a11y.walk.keys')}</span></div>
      <div class="walkdoors" role="toolbar" aria-labelledby="placesHead" aria-describedby="walkKeys">
        ${group($t('main.viewStreet.the_village'), PLACES.concat(visitors))}
        ${group($t('main.viewStreet.beyond_the_walls'), OUT_PLACES.concat(gate))}
      </div><div class="walknote" aria-hidden="true"></div>`;
  }

  function walkFocus(button) {
    const nav = q('#places');
    for (const b of qa('button', nav)) b.tabIndex = b === button ? 0 : -1;
    nav.querySelector('.walknote').textContent = button.querySelector('.sr').textContent;
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Intercept these keys before the roster, the village and the pause menu see them.
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !e.target.closest) return;
    const button = e.target.closest('#places button');
    if (!button) return;
    const all = qa('#places button'), i = all.indexOf(button);
    const group = button.closest('section'), other = group.nextElementSibling || group.previousElementSibling;
    let to;
    if (e.key === 'Escape') to = q('#view');
    else if (e.key === 'Home') to = all[0];
    else if (e.key === 'End') to = all[all.length - 1];
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') to = all[(i + (e.key === 'ArrowUp' ? -1 : 1) + all.length) % all.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const rows = qa('button', other);
      to = rows[Math.min(qa('button', group).indexOf(button), rows.length - 1)];
    } else return;
    e.preventDefault(); e.stopPropagation();
    to.focus({ preventScroll: true });
  }, true);

  // ---------- after every rebuild ----------
  function pass() {
    st.queued = false;
    if (typeof ui === 'undefined') return;
    tendPlaces();

    // clickable things that are not buttons
    for (const el of qa('[data-act]:not(button):not(canvas):not(input):not(select):not([data-a11y])')) {
      el.dataset.a11y = '1';
      const nested = el.querySelector('button, [data-act]');
      const t = nested ? el.querySelector('.t, .nm') : el;
      if (!t) continue;
      t.tabIndex = 0; t.setAttribute('role', 'button');
      if (el.matches('.pick, .sig, .ab')) t.setAttribute('aria-pressed', el.classList.contains('on'));
      else if (el.classList.contains('sel')) t.setAttribute('aria-current', 'true');
      // "3W 1L" is read letter by letter: a man's record is said in words
      { const txt = (t.textContent || '').replace(/\s+/g, ' ').trim(); if (/\b\d+W \d+L\b/.test(txt)) t.setAttribute('aria-label', txt.replace(/\b(\d+)W (\d+)L\b/g, '$1 won, $2 lost').replace(/ \u00b7 /g, ', ')); }
      if (!(t.textContent || '').trim() || el.matches('.sig, .kc')) {
        let name = '';
        if (el.dataset.cmp && typeof findItem === 'function') { try { const it = findItem(+el.dataset.cmp.split(':')[0]); if (it) name = itemName(it); } catch (err) { /* no such piece now */ } }
        t.setAttribute('aria-label', name || (el.matches('.sig') ? $t('a11y.pass.signature_ability') : first(el.dataset.tip) || $t('a11y.pass.choose')));
      }
    }
    // real buttons: one with only a picture on it is named by its explanation; one that is "on" says so; one that cannot be used says that
    // a key written on a button is not part of its name: it is said as the button's shortcut
    for (const k of qa('button .key:not([aria-hidden]), button .k:not([aria-hidden]), [role=button] .key:not([aria-hidden])')) { k.setAttribute('aria-hidden', 'true'); const b = k.closest('button, [role=button]'), key = (k.textContent || '').trim(); if (b && key && !b.hasAttribute('aria-keyshortcuts')) b.setAttribute('aria-keyshortcuts', key === 'Esc' ? 'Escape' : key); }
    for (const b of qa('button[data-key]:not([aria-keyshortcuts])')) b.setAttribute('aria-keyshortcuts', b.dataset.key === 'Esc' ? 'Escape' : b.dataset.key);
    // the three smallest buttons on a man's line say only a letter; their names say what they do
    const SHORT = { spar: $t('a11y.pass.SHORT.spar_at_all_three_skills'), teach: $t('a11y.pass.SHORT.teach'), auto: $t('a11y.pass.SHORT.auto_leave_it_to_the_doctore'), rest: $t('a11y.pass.SHORT.rest') };
    for (const b of qa('button[data-act=activity]:not([data-a11y]), button[data-act=actall]:not([data-a11y]), button[data-act=actauto]:not([data-a11y])')) { const w = b.dataset.act === 'actauto' ? 'auto' : b.dataset.w; if (SHORT[w] && (b.textContent || '').trim().length <= 4) b.setAttribute('aria-label', SHORT[w]); }
    for (const b of qa('button:not([data-a11y])')) {
      b.dataset.a11y = '1';
      if (!(b.textContent || '').trim() && !b.getAttribute('aria-label')) b.setAttribute('aria-label', first(b.dataset.tip).replace(/\.$/, '') || b.dataset.act || $t('a11y.pass.button'));
      if (b.classList.contains('off') && !b.hasAttribute('data-toggle') && !b.closest('#arenaBar')) b.setAttribute('aria-disabled', 'true');
    }
    for (const b of qa('button.on:not([data-toggle]), button[aria-pressed]:not([data-toggle])')) { const on = b.classList.contains('on'); if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', on); }
    for (const b of qa('button[aria-pressed="true"]:not([data-toggle])')) { const p = b.parentElement; if (p) for (const sib of p.children) if (sib !== b && sib.tagName === 'BUTTON' && !sib.hasAttribute('aria-pressed') && !sib.hasAttribute('data-toggle') && sib.dataset.act === b.dataset.act) sib.setAttribute('aria-pressed', 'false'); }
    // a row of buttons under a small label is a group with that label for a name
    for (const l of qa('.lbl:not([data-a11y]), .gl:not([data-a11y])')) { l.dataset.a11y = '1'; const p = l.parentElement, t = (l.textContent || '').trim(); if (p && t && !p.hasAttribute('role') && p.querySelector('button, [role=button], [data-act]')) { p.setAttribute('role', 'group'); p.setAttribute('aria-label', t); } }
    { const mb = q('#muteBtn'); if (mb) { const on = !mb.classList.contains('off'); if (mb.getAttribute('aria-pressed') !== String(on)) mb.setAttribute('aria-pressed', on); } }
    // pictures: a face beside its owner's name says nothing; an icon that stands alone for a word says the word
    for (const cv of qa('canvas:not(#yard):not(#village):not(#wildCanvas):not(#arenaCanvas):not(#wildMini):not([tabindex]):not([aria-hidden]), i.ic:not([aria-hidden])')) cv.setAttribute('aria-hidden', 'true');
    { const mm = doc.getElementById('wildMini'); if (mm && !mm.hasAttribute('role')) { mm.setAttribute('role', 'img'); mm.setAttribute('aria-label', $t('a11y.pass.a_small_map_of_the_province')); } }
    for (const el of qa('.stylemark:not([role]), .sk:not([role])')) { const t = first(el.dataset.tip); if (t) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', t); } }
    for (const el of qa('.pips:not([role])')) { const s = el.textContent || '', n = (s.match(/●/g) || []).length; el.setAttribute('role', 'img'); el.setAttribute('aria-label', $t('a11y.pass.n_of_length', { n, length: s.trim().length })); }
    for (const el of qa('.lrow.sel:not([aria-current])')) if (!el.hasAttribute('role')) el.setAttribute('aria-current', 'true');
    // the panes that scroll can be scrolled from the keyboard
    for (const p of qa('.pane:not([tabindex]), .log:not([tabindex]), #arenaLog .lb:not([tabindex])')) if (p.scrollHeight > p.clientHeight + 2) { p.tabIndex = 0; p.setAttribute('role', 'group'); if (!p.getAttribute('aria-label')) p.setAttribute('aria-label', (p.querySelector('h2') || {}).textContent || $t('a11y.pass.list')); }
    // explanations are read out with the buttons they belong to
    for (const el of qa('button[data-tip]:not([aria-description]), [role=button][data-tip]:not([aria-description])')) { const t = (el.dataset.tip || '').replace(/\n/g, ' '); if (t && t !== el.getAttribute('aria-label')) el.setAttribute('aria-description', t); }

    reasons();
    tendModal();

    restoreFocus();

    // a new screen says its name, and the page takes it for a title
    const tab = ui.shown === 'street' ? 'street' : ui.tab;
    const page = tab === 'street' ? $t('main.viewStreet.the_village') : (typeof TAB_NAMES !== 'undefined' && TAB_NAMES[tab]) || '';
    const view = q('#view');
    if (view && page && view.getAttribute('aria-label') !== page) view.setAttribute('aria-label', page);
    if (st.tab !== tab && typeof TAB_NAMES !== 'undefined') {
      if (st.tab !== null && G && !G.field) say(page || tab);
      st.tab = tab;
    }
    { const where = typeof fight !== 'undefined' && fight && !fight.finished ? $t('a11y.pass.where.the_arena') : typeof G !== 'undefined' && G && G.field ? $t('a11y.pass.where.the_province') : page, t = $t('a11y.pass.t.v_ludus_magnus', { v: where ? where + ' – ' : '' }); if (doc.title !== t) doc.title = t; }
    // the steward, when he has something new to say
    {
      const el = doc.getElementById('tutor'), p = el && !el.hidden ? el.querySelector('p') : null, text = p ? p.textContent.trim() : '';
      if (el && !el.hasAttribute('role')) { el.setAttribute('role', 'region'); el.setAttribute('aria-label', $t('a11y.pass.your_steward')); }
      if (text && text !== st.steward) say($t('a11y.pass.your_steward_text', { text }));
      st.steward = text;
    }
    tendOrders();
    { const dm = q('#dev .devmsg'); if (dm && dm.textContent !== st.devMsg) { st.devMsg = dm.textContent; say(st.devMsg); } }
  }
  function queue() { if (st.queued) return; st.queued = true; Promise.resolve().then(pass); }
  new MutationObserver(queue).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'disabled'] });

  // A fighter choice can turn straight into an ability choice without the strip closing.
  function tendOrders() {
    const panel = q('#arenaPick'), B = fight && !fight.finished && fight.B;
    if (!B || !panel || panel.hidden || !usable(panel)) { st.order = ''; return; }
    const pick = B.pick && !B.take ? B.pick : null;
    const order = pick ? 'move' + B.fighters.indexOf(pick) : 'take';
    if (st.order === order) return;
    st.order = order;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', pick ? $t('a11y.pass.choose_an_ability') : $t('a11y.pass.choose_the_man_you_fight_as'));
    if (pick) say($t('a11y.orders.move', { name: nameOf(pick), moves: pick.abl.map(a => a.name).join(', ') }));
    else say($t('a11y.pass.the_fight_waits_v_or_let_them', { v: B.fell ? $t('a11y.pass.your_man_is_out_of_it_choose_the') : $t('a11y.pass.choose_the_man_you_fight_as') }));
    if (st.tabbing && (panel === doc.activeElement || !panel.contains(doc.activeElement))) putFocus(panel.querySelector('[data-act=abpick], [data-act=fme]'));
  }

  // ---------- a fight, read out ----------
  // The sand is a picture. Two things are said of it. Each new line of its log (the same lines the Log button shows).
  // And how every man stands, whenever that has changed, which is what the bars at the top of the picture show.
  const nameOf = f => (f.g.beast ? $t('a11y.nameOf.the_name', { name: f.c.name }) : f.g.name);
  function standing(B) {
    const up = t => B.fighters.filter(f => f.team === t && !f.down && !f.yielded);
    if (B.fighters.length <= 4) return B.fighters.map(f => nameOf(f) + (f.down ? $t('a11y.standing.is_down') : f.yielded ? $t('a11y.standing.has_yielded') : $t('a11y.standing.max_of_maxhp', { max: Math.max(0, Math.ceil(f.hp)), maxHp: Math.round(f.maxHp) }))).join(', ');
    const side = t => { const all = B.fighters.filter(f => f.team === t), on = up(t); return $t('a11y.standing.side.length_of_length2_standing_at_v', { length: on.length, length2: all.length, v: Math.round(100 * on.reduce((s, f) => s + Math.max(0, f.hp), 0) / Math.max(1, all.reduce((s, f) => s + f.maxHp, 0))) }); };
    return $t('a11y.standing.yours') + side(0) + $t('a11y.orders.theirs') + side(1);
  }
  setInterval(() => {
    if (!fight || fight.finished || !fight.B || !fight.B.log) { st.logB = null; return; }
    const B = fight.B, now = Date.now();
    if (!usable(q('#arena')) || fight.paused) return;
    if (st.logB !== B) {
      st.logB = B; st.logN = 0; st.stoodAt = now; st.stood = standing(B);
      say(st.stood);
    }
    if (B.log.length > st.logN) { const fresh = B.log.slice(st.logN).slice(-4); st.logN = B.log.length; say(fresh.map(l => l.str).join('. ')); }
    const s = standing(B);
    if (s !== st.stood && now - st.stoodAt > 6000) { st.stood = s; st.stoodAt = now; say(s); }
  }, 900);

  // ---------- the province, in words ----------
  // The map is a picture too. What it shows of where the column stands is put into words: the country and the ground
  // underfoot, how dangerous it is, how much of the day is left, the way home and the nearest places known. It is said
  // when asked for (a button the keyboard reaches before the map), and the changes are said as they happen.
  const GROUND = [$t('a11y.GROUND.open_grass'), 'forest', $t('a11y.GROUND.hill_country'), 'marsh', 'sand', $t('a11y.GROUND.a_road'), $t('a11y.GROUND.a_bridge'), 'meadow', 'water', $t('a11y.GROUND.bare_rock')];
  const way = (x, y) => wayTo(x, y).replace(/^this week /, 'within the week, to the ').replace(/^(about \d+ weeks?) /, '$1 to the ');
  const ground = F => { try { return GROUND[wildTile(F.x, F.y)] || $t('a11y.ground.open_country'); } catch (e) { return $t('a11y.ground.open_country'); } };
  function whereabouts() {
    const F = G.field; if (!F) return '';
    const t = wildTier(F.x, F.y), left = Math.round(100 * Math.max(0, Math.min(1, 1 - (F.march || 0) / marchDay())));
    let rows = []; try { rows = placeRows().slice(0, 4); } catch (e) { /* none known */ }
    const here = (() => { try { return landmarkHere(); } catch (e) { return ''; } })();
    return $t('a11y.whereabouts.the_column_is_in_wildregion_on', { wildRegion: wildRegion(F.x, F.y), ground: ground(F), v: here ? $t('a11y.whereabouts.at_here', { here }) : '', v2: TIER_WORD[t - 1] ? $t('a11y.whereabouts.v_danger', { v: TIER_WORD[t - 1].charAt(0).toUpperCase() + TIER_WORD[t - 1].slice(1) }) : $t('a11y.whereabouts.no_danger'), left, way: way(WILD.TOWN.x, WILD.TOWN.y), v3: typeof homeGround === 'function' && homeGround(F.x, F.y) ? $t('a11y.whereabouts.under_the_walls_join_each_is_in', { join: OUT_PLACES.map(p => p.what + ', ' + way(p.x, p.y)).join('; ') }) : '', v4: rows.length ? $t('a11y.whereabouts.places_known_join', { join: rows.map(r => r.name + ', ' + way(r.st.x, r.st.y)).join('; ') }) : $t('a11y.whereabouts.no_place_is_known_yet') });
  }
  function closeDescription() {
    const text = q('#whereText');
    if (!text || text.hidden) return;
    text.hidden = true;
    q('#whereabouts button').setAttribute('aria-expanded', 'false');
  }
  doc.addEventListener('lookabout', () => {
    if (!G || !G.field) return;
    const text = q('#whereText'), words = whereabouts();
    text.textContent = words; text.hidden = false; text.scrollTop = 0;
    q('#whereabouts button').setAttribute('aria-expanded', 'true');
    live.textContent = '';
    say(words);
    st.described = G.field;
  });
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || !e.target.closest || !e.target.closest('#whereabouts')) return;
    const text = q('#whereText');
    if (text.hidden) return;
    if (e.key === 'Escape') {
      closeDescription();
      q('#whereabouts button').focus({ preventScroll: true });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown') {
      const delta = e.key.startsWith('Page') ? text.clientHeight - 20 : 36;
      text.scrollTop += e.key.endsWith('Up') ? -delta : delta;
    } else {
      if (/^[wasd]$/i.test(e.key)) closeDescription();
      return;
    }
    e.preventDefault(); e.stopPropagation();
  }, true);

  setInterval(() => {
    if (typeof G === 'undefined' || !G || !G.field || (typeof fight !== 'undefined' && fight && !fight.finished)) { st.prov = null; st.described = null; closeDescription(); return; }
    const F = G.field; if (!usable(q('#wilds'))) return;
    let known = []; try { known = placeRows().map(r => r.st.id); } catch (e) { /* none */ }
    const now = { region: wildRegion(F.x, F.y), ground: ground(F), here: (() => { try { return landmarkHere() || ''; } catch (e) { return ''; } })(), known, day: G.day, blocked: prov.hint > performance.now(), tied: prov.tied > performance.now() };
    const was = st.prov; st.prov = now;
    if (!was) { if (st.described !== F) say(whereabouts()); return; }
    if (now.day !== was.day) say($t('a11y.top.week') + now.day + '.');
    if (now.region !== was.region) say($t('a11y.top.into') + now.region + ': ' + (TIER_WORD[wildTier(F.x, F.y) - 1] || 'no') + ' danger.');
    if (now.ground !== was.ground) say($t('a11y.top.onto') + now.ground + '.');
    if (now.here && now.here !== was.here) { const el = q('#campHere'); say($t('a11y.top.at') + now.here + '. ' + (el ? el.textContent : '')); }
    if (now.blocked && !was.blocked) say($t('a11y.top.you_cannot_walk_there'));
    if (now.tied && !was.tied) say(typeof gateOpen === 'function' && !gateOpen() ? $t('a11y.top.the_gate_captain_lets_you_no') : $t('a11y.top.you_have_nobody_to_march_out'));
    const fresh = now.known.filter(id => !was.known.includes(id));
    if (fresh.length) { try { say($t('a11y.top.in_view_join', { join: placeRows().filter(r => fresh.includes(r.st.id)).slice(0, 3).map(r => r.name + ', ' + way(r.st.x, r.st.y)).join('; ') })); } catch (e) { /* gone again */ } }
  }, 1200);

  // ---------- the pictures themselves ----------
  const label = (id, text, extra) => { const el = doc.getElementById(id); if (!el) return; el.setAttribute('role', 'img'); el.setAttribute('aria-label', text); if (extra) for (const k in extra) el.setAttribute(k, extra[k]); };
  label('yard', $t('a11y.top.a_picture_of_the_place_you_are'));
  label('village', $t('a11y.top.a_map_of_the_town_shown_while'));
  label('wildCanvas', $t('a11y.top.the_map_of_the_province_the'));
  label('arenaCanvas', $t('a11y.top.the_fight_each_thing_that'));
  { const m = q('#modalBox'); if (m) { m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.tabIndex = -1; } }
  { const c = q('#camp'); if (c) c.setAttribute('aria-label', $t('a11y.top.the_camp')); const s = q('#side'); if (s) s.setAttribute('aria-label', $t('a11y.top.the_week_and_the_menu')); const b = q('#arenaBar'); if (b) { b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', $t('a11y.top.the_fight')); } }
  { const ah = q('#arenaHead'); if (ah) { ah.setAttribute('role', 'heading'); ah.setAttribute('aria-level', '1'); } }

  queue();
})();
