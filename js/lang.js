'use strict';
// The language the game is shown in, and the words of it. The words are kept out of the scripts, by key, in a file for
// each language (js/lang_en.js; tools/strings.js moves new text there), and the scripts ask for them with $t. This
// script comes first of all, so that the tables of the rules are written in the chosen language as they are made.

// The languages there are words for, by their code, each named in its own words. A language is added by writing its
// file (js/lang_xx.js, the keys of lang_en.js with its own words) and naming it here.
const LANGS = { en: 'English' };
// The language chosen in the settings (kept by the browser, not by a campaign). It is read once, as the page loads:
// choosing another loads the page again (langSet), so it never changes while the game is running.
const LANG = (() => {
  try { const l = localStorage.getItem('ludus-magnus-lang'); if (l && LANGS[l]) return l; } catch (e) { /* storage unavailable: English */ }
  return 'en';
})();
// The words of LANG by key, with English under them for any key its file leaves out.
const LANG_WORDS = {};
// Called by each language's file with its words. English fills only what the chosen language has not.
function langAdd(lang, words) {
  if (lang === LANG) Object.assign(LANG_WORDS, words);
  else if (lang === 'en') for (const k in words) if (!(k in LANG_WORDS)) LANG_WORDS[k] = words[k];
}
// The words for a key, with each {name} in them given its value from args. A key with no words at all is shown as
// itself, so that it is seen and put right.
function $t(key, args) {
  const s = LANG_WORDS[key];
  if (s === undefined) return key;
  return args ? s.replace(/\{(\w+)\}/g, (m, n) => n in args ? args[n] : m) : s;
}
// Words given in more than one language at once (a mod's {"en": "...", "de": "..."}), or as one plain string: the
// chosen language's, else English, else the first there is.
function langPick(v) {
  if (v === null || typeof v !== 'object') return v;
  if (typeof v[LANG] === 'string') return v[LANG];
  if (typeof v.en === 'string') return v.en;
  for (const k in v) if (typeof v[k] === 'string') return v[k];
  return '';
}
// Chooses a language and loads the page again in it.
function langSet(lang) {
  if (!LANGS[lang] || lang === LANG) return;
  try { localStorage.setItem('ludus-magnus-lang', lang); } catch (e) { return; }
  location.reload();
}
// A language other than English: its file is loaded right after this script, and the words written into the page
// itself (index.html, which keeps its English) are put into it, by the keys the page gives them (data-t for the
// words of an element, data-t-title and the like for an attribute).
if (LANG !== 'en' && typeof document !== 'undefined') {
  document.write(`<script src="js/lang_${LANG}.js"></script>`);
  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.lang = LANG;
    for (const el of document.querySelectorAll('*')) {
      for (const a of [...el.attributes]) {
        if (a.name === 'data-t') el.textContent = $t(a.value);
        else if (a.name.startsWith('data-t-')) el.setAttribute(a.name.slice(7), $t(a.value));
      }
    }
  });
}
