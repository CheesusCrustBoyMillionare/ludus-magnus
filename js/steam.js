'use strict';
// The game played from Steam. The exe (desktop/Program.cs) writes what Steam says into the page before any script runs
// (steamSaid): whether Steam is on, and the campaigns kept for this Steam account, one file to a slot, which Steam Cloud
// carries from one computer to another. While Steam is on the campaigns are kept there and not in the browser's storage
// (steamStore, which saveStore in sim.js hands out), and each deed of the annals that is done is the Steam achievement of
// its id. Anywhere else (a browser, the exe away from Steam) there is no steamStore, and nothing here does anything.
// What the page tells the exe is a line of words: what is to be done, and what to do it with ('keep', 'drop', 'deed').
const steamStore = (() => {
  const said = typeof window !== 'undefined' ? window.steamSaid : null, web = typeof window !== 'undefined' && window.chrome ? window.chrome.webview : null;
  if (!said || !said.on || !web) return null;
  const kept = Object.assign(Object.create(null), said.saves || {});
  const tell = s => { try { web.postMessage(s); } catch (e) { /* the window is closing */ } };
  const store = {
    getItem: k => (k in kept ? kept[k] : null),
    setItem(k, v) { v = String(v); if (kept[k] === v) return; kept[k] = v; tell('keep\n' + k + '\n' + v); },
    removeItem(k) { if (!(k in kept)) return; delete kept[k]; tell('drop\n' + k); },
    tell,
  };
  // The first time this account plays on this computer, the campaigns this browser kept before are brought in.
  if (said.fresh) {
    try {
      for (const k of [SAVE_KEY, CURRENT_KEY].concat(...Array.from({ length: SLOT_COUNT }, (x, i) => [slotKey(i + 1), slotKey(i + 1) + '-backup']))) {
        const v = localStorage.getItem(k);
        if (v !== null) store.setItem(k, v);
      }
    } catch (e) { /* storage unavailable: nothing to bring */ }
  }
  return store;
})();
// Deeds that are done, by their ids: Steam marks each as an achievement, for good (one already marked is left as it is).
function steamDeeds(ids) { if (steamStore && ids.length) steamStore.tell('deed\n' + ids.join(' ')); }
