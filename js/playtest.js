'use strict';
// What players do, counted, so that it can be seen where they stop playing, which men they buy and what they spend on
// (PostHog). The interface says what was done as it is done (playtestSaw, from ACTIONS in main.js), with the week, the
// purse and the fame it was done at; what was said waits here a few seconds and is sent together. Nothing that names a
// player is sent: he is a number made up on his browser, and PostHog is told to keep no profile of him. There is a
// switch for it in Settings (off at first for a player on Steam), and nothing is sent at all while PLAYTEST has no key, from a developer's own machine, or
// where there is no page.
const PLAYTEST = {
  key: 'phc_ygCi9wB9VMaNTSvYJJnTErR8gL3gijf4KV7vVH7bjQn3',                                // the project's key (phc_…), which is public: it can only write events
  host: 'https://us.i.posthog.com',       // https://eu.i.posthog.com for a project kept in the EU
};
const playtest = { off: false, who: '', visit: '', since: Date.now(), wait: [], timer: 0 };

// A number nobody else has, with the time it was made at its front (a UUID of the seventh kind, which PostHog wants for a visit).
function playtestId() {
  const t = Date.now().toString(16).padStart(12, '0'), b = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b); else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  const r = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${t.slice(0, 8)}-${t.slice(8)}-7${r.slice(0, 3)}-${(8 + (parseInt(r[3], 16) & 3)).toString(16)}${r.slice(4, 7)}-${r.slice(7, 19)}`;
}
// Whether anything is to be sent, as things stand.
function playtestOn() {
  const at = typeof location !== 'undefined' ? location.hostname || '' : '';
  return !!PLAYTEST.key && !playtest.off && typeof fetch === 'function' && !!at && at !== 'localhost' && at !== '127.0.0.1';
}
// What was chosen on this browser before, and who he is on it.
function playtestRead() {
  try {
    const was = localStorage.getItem('ludus-magnus-playtest');
    playtest.off = was === '0' || (was === null && typeof steamStore !== 'undefined' && !!steamStore);      // (played from Steam, nothing is sent until the switch is turned on)
    playtest.who = localStorage.getItem('ludus-magnus-player') || '';
    if (!playtest.who && playtestOn()) localStorage.setItem('ludus-magnus-player', playtest.who = playtestId());
  } catch (e) { /* storage unavailable */ }
  if (!playtest.who) playtest.who = playtestId();
  if (!playtest.visit) playtest.visit = playtestId();
}
// The switch in Settings is turned. Switched off, what was waiting to be sent is thrown away.
function playtestFlip() {
  playtest.off = !playtest.off;
  if (playtest.off) playtest.wait.length = 0;
  try { localStorage.setItem('ludus-magnus-playtest', playtest.off ? '0' : '1'); } catch (e) { /* storage unavailable */ }
}
// Something was done: its name, and what there is to say of it. How the school stood when it was done goes with it.
function playtestSaw(what, said) {
  if (!playtestOn()) return;
  if (!playtest.who) playtestRead();
  const p = { distinct_id: playtest.who, $session_id: playtest.visit, $process_person_profile: false, $lib: 'ludus-magnus',
    place: location.hostname === 'ludus.game' ? (typeof steamStore !== 'undefined' && steamStore ? 'steam' : 'exe') : 'web', build: (document.querySelector('meta[name="build"]') || {}).content || '' };
  if (typeof G !== 'undefined' && G && G.dynasty) Object.assign(p, { week: G.day, heir: G.dynasty.gen, denarii: G.denarii, fame: G.fame, men: G.roster.length, arena: tier() });
  playtest.wait.push({ event: what, properties: Object.assign(p, said), timestamp: new Date().toISOString() });
  if (playtest.wait.length >= 40) playtestSend();
  else if (!playtest.timer) playtest.timer = setTimeout(playtestSend, 8000);
}
// What is waiting is sent, all of it together. If it does not arrive it is lost: the game does not wait on it.
function playtestSend() {
  clearTimeout(playtest.timer); playtest.timer = 0;
  if (!playtest.wait.length || !playtestOn()) { playtest.wait.length = 0; return; }
  const body = JSON.stringify({ api_key: PLAYTEST.key, batch: playtest.wait.splice(0) });
  try { fetch(PLAYTEST.host + '/batch/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 60000 }).catch(() => { /* offline */ }); } catch (e) { /* no network here */ }
}

playtestRead();
playtestSaw('game opened', { wide: typeof innerWidth === 'number' ? innerWidth : 0, high: typeof innerHeight === 'number' ? innerHeight : 0 });
// When the page is put away what is waiting goes at once, and when it is left the last thing said is how long he stayed.
if (typeof addEventListener === 'function') {
  addEventListener('pagehide', () => { playtestSaw('game left', { minutes: Math.round((Date.now() - playtest.since) / 6000) / 10 }); playtestSend(); });
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') playtestSend(); });
}
