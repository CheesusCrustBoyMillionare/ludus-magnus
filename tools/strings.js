// Moves the words the player reads out of the scripts and into the English string file, js/lang_en.js, so that the
// game can be put into another language by writing that file again (lang.js says how a language is chosen).
//
//   node tools/strings.js            moves any text still written in js/*.js or index.html into js/lang_en.js
//   node tools/strings.js --check    changes nothing; exit 1 if there is text to move, or a key the file and the
//                                    scripts do not agree on (the test suite runs this)
//   node tools/strings.js --report   lists every piece of text it would move, and where, without moving it
//
// Write text in the scripts as before, in English, and run this: each piece becomes $t('key') (or $t('key', { n })
// where it had ${n} in it), and its words go into js/lang_en.js under that key. What it does not take for text it
// leaves alone: names in the code, classes, selectors, colours, fonts, keys of the storage, and what a comparison
// asks for. A string of markup keeps its markup in the script and gives up only the words in it (a run of words
// with its <b> and <small> in it, and the words of a tip or a label). The English the game shows is the same to
// the letter either way: the file holds each piece whole, and $t puts back what was put in its {braces}.
//
// It reads the scripts with the parser that Node carries inside itself, as tools/unused.js does.
let acorn;
try { acorn = require('internal/deps/acorn/acorn/dist/acorn'); }
catch (e) {
  if (process.execArgv.includes('--expose-internals')) { console.log('strings: this Node does not lend its parser; nothing was checked'); process.exit(0); }
  const r = require('child_process').spawnSync(process.execPath, ['--expose-internals', __filename].concat(process.argv.slice(2)), { stdio: 'inherit' });
  process.exit(r.status === null ? 1 : r.status);
}
const fs = require('fs'), path = require('path');

const root = path.join(__dirname, '..');
const CHECK = process.argv.includes('--check'), REPORT = process.argv.includes('--report');
const EN = path.join(root, 'js', 'lang_en.js');
// The scripts in the order the page loads them, so that the string file follows the game; lang.js and the
// string files themselves are not looked in.
const html0 = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// steam.js and playtest.js talk to Steam and to the counting of play, and say nothing to the player.
const FILES = [...html0.matchAll(/<script src="js\/([\w-]+)\.js/g)].map(m => m[1]).filter(f => f !== 'lang' && !f.startsWith('lang_') && f !== 'steam' && f !== 'playtest');

// Attributes of markup whose value is read by the player (or said by a screen reader).
const TEXT_ATTRS = new Set(['data-tip', 'title', 'aria-label', 'alt', 'placeholder', 'aria-description', 'aria-valuetext', 'aria-roledescription']);
// Tags that sit inside a line of words, and so stay with them in the string file.
const INLINE = new Set(['b', 'i', 'em', 'strong', 'small', 'u', 's', 'sub', 'sup', 'br', 'span', 'kbd', 'abbr', 'q', 'code', 'mark', 'wbr']);
// Calls whose strings are names in the code, never words: their arguments are left alone.
const CODE_CALLS = new Set(['querySelector', 'querySelectorAll', 'getElementById', 'getElementsByClassName', 'getElementsByTagName', 'closest', 'matches',
  'createElement', 'createElementNS', 'addEventListener', 'removeEventListener', 'getItem', 'setItem', 'removeItem', 'getAttribute', 'removeAttribute',
  'hasAttribute', 'toggleAttribute', 'require', 'RegExp', 'getContext', 'fetch', 'toDataURL', 'split', 'replace', 'replaceAll', 'startsWith', 'endsWith',
  'indexOf', 'lastIndexOf', 'search', 'match', 'matchAll', 'padStart', 'padEnd', 'Event', 'CustomEvent', 'dispatchEvent', 'createLinearGradient',
  'playtestSaw', 'postMessage', 'Error', 'TypeError', 'play', 'music', 'snd', 'sfx']);
// Helpers of the interface whose one-word strings (a ? 'on' : 'off') are words, though nothing else shows it.
const WORDS_IN = new Set(['sw']);
const CLASS_CALLS = new Set(['add', 'remove', 'toggle', 'contains', 'replace']);
// Properties whose strings are settings of the page or the canvas.
const CODE_PROPS = new Set(['font', 'fillStyle', 'strokeStyle', 'shadowColor', 'globalCompositeOperation', 'textAlign', 'textBaseline', 'lineCap', 'lineJoin',
  'className', 'id', 'cursor', 'filter', 'direction', 'imageSmoothingQuality', 'type', 'href', 'src', 'role', 'cssText', 'display', 'transform', 'background',
  'color', 'width', 'height', 'left', 'top', 'right', 'bottom', 'opacity', 'visibility', 'fontKerning', 'letterSpacing', 'wordSpacing']);
// Words that are said in styles and fonts, and are not words to the player.
const CSS_WORDS = new Set(['px', 'em', 'rem', 'rgb', 'rgba', 'hsl', 'hsla', 'translate', 'translatex', 'translatey', 'scale', 'rotate', 'url', 'deg', 'ms',
  'vh', 'vw', 'var', 'calc', 'solid', 'dashed', 'none', 'auto', 'inherit', 'transparent', 'bold', 'italic', 'normal', 'serif', 'sans', 'monospace',
  'georgia', 'palatino', 'times', 'arial', 'helvetica', 'system', 'ui', 'cursive', 'small', 'caps', 'inset', 'blur', 'drop', 'shadow', 'linear', 'gradient',
  'radial', 'to', 'top', 'bottom', 'left', 'right', 'center', 'middle', 'alphabetic', 'hanging', 'ideographic', 'round', 'butt', 'square', 'miter', 'bevel',
  'pointer', 'default', 'grab', 'grabbing', 'block', 'flex', 'grid', 'inline', 'hidden', 'visible', 'absolute', 'relative', 'fixed', 'sticky', 'nowrap']);
// Names of keys on the keyboard, which the code compares with.
const KEY_NAMES = new Set(['Enter', 'Escape', 'Tab', 'Space', 'Shift', 'Control', 'Alt', 'Meta', 'Home', 'End', 'Delete', 'Backspace', 'Insert', 'PageUp',
  'PageDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Spacebar', 'Esc', 'Left', 'Right', 'Up', 'Down', 'Digit', 'Key', 'Numpad', 'F1', 'Dead']);
// Strings that look like words to the rules below and are names in the code: each with where and why.
const KEPT = new Set([
  'twoup dense',      // province.js, renderWilds: the classes of the list of the men in the camp
  '(prefers-reduced-motion: reduce)', // main.js, the sword's jab: a media query
]);

// ---- reading the scripts ----
const parse = src => acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true });
const kids = n => {
  const out = [];
  for (const k in n) {
    if (k === 'type' || k === 'start' || k === 'end' || k === 'loc' || k === 'range') continue;
    const v = n[k];
    if (Array.isArray(v)) { for (const x of v) if (x && typeof x.type === 'string') out.push(x); }
    else if (v && typeof v.type === 'string') out.push(v);
  }
  // a shorthand { a } has its key and its value at the same place: take it once
  const seen = new Set();
  return out.filter(x => { const id = x.start + ':' + x.end; if (seen.has(id)) return false; seen.add(id); return true; }).sort((a, b) => a.start - b.start);
};
const isStr = n => n && n.type === 'Literal' && typeof n.value === 'string';
const isTpl = n => n && n.type === 'TemplateLiteral';
const nameOf = n => !n ? '' : n.type === 'Identifier' ? n.name : n.type === 'PrivateIdentifier' ? n.name : isStr(n) ? n.value : n.type === 'Literal' ? String(n.value) : '';
const calleeName = c => c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && !c.computed ? c.property.name : '';

// ---- the string file as it stands ----
const table = new Map();          // key -> text
if (fs.existsSync(EN)) {
  const src = fs.readFileSync(EN, 'utf8'), ast = parse(src);
  for (const st of ast.body) {
    const c = st.expression;
    if (!c || c.type !== 'CallExpression' || calleeName(c.callee) !== 'langAdd') continue;
    for (const p of c.arguments[1].properties) table.set(nameOf(p.key), p.value.value);
  }
}
// the same words in the same script are one key (and a key is named for the script it is in: 'sim.', 'main.', 'page.')
const byText = new Map();         // script + text -> key
const textId = (file, text) => file + '\u0000' + text;
for (const [k, s] of table) { const id = textId(k.split('.')[0], s); if (!byText.has(id)) byText.set(id, k); }
const used = new Map();           // key -> { file, pos, args } for each key the scripts ask for, in the order they ask
const problems = [], moved = [];

// ---- what is text ----
const PH = '\u0000';               // stands for a placeholder while a piece is judged
const skeleton = s => s.split(PH).join(' ').replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ');
const wordsIn = s => (s.match(/[A-Za-z][A-Za-z']*[A-Za-z]/g) || []).filter(w => !CSS_WORDS.has(w.toLowerCase()));
// how: 'plain' for a string by itself; 'run' for words among markup or with placeholders; 'slot' for a string that is
// one of the choices put into a line of words (a ? 'man' : 'men')
function looksText(text, how) {
  if (KEPT.has(text)) return false;
  const sk = skeleton(text), t = sk.trim(), words = wordsIn(sk);
  if (!words.length) return false;
  if (/\d(px|em|rem|vh|vw|ms|deg)\b|^#[0-9a-f]{3,8}$|^(rgba?|hsla?)\(|^url\(|^[a-z-]+:[^ ]|^[.#\[][\w-]|^\w+[.#\[][\w-]+[^ ]*$|^\s*(data|aria)-[\w-]+/i.test(t)) return false;
  if (/^[Mm][\d.]/.test(t) && /^[MmLlHhVvCcSsQqTtAaZz\d.,\s-]+$/.test(t)) return false;   // the path of an SVG mark (SOCIAL in main.js)
  if (/^[\w$-]+(\.[\w$-]+)+$/.test(t)) return false;                   // a.b.c: a path in the code
  if (/^[a-z][a-z0-9]*([A-Z][a-z0-9]*)+$/.test(t)) return false;        // camelCase
  if (/^[a-z0-9]+([-_][a-z0-9]+)+$/.test(t)) return false;              // kebab-case and snake_case
  const multi = /[A-Za-z][^\s]*\s+[^\s]*[A-Za-z]/.test(t);
  // a name in the code made of pieces: job.{j}, slot-{n}, keep|{k}|{v}, room_{kind}
  const z = text.split(PH).join('\u0001');
  if (/[._|:\/=-]\u0001|\u0001[._|:\/=-]|[A-Za-z0-9][_|\/=][A-Za-z0-9]|[a-z]\.[a-z]|[a-z]:[a-z]/.test(z) && !/[a-z]{2,} [a-z]{2,}/i.test(skeleton(text))) return false;
  if (multi) {
    if (/\n/.test(t) && words.length <= 1) return false;
    return true;
  }
  if (KEY_NAMES.has(t)) return false;
  // one word run into a placeholder is a name in the code (step{n}, pair{i}{j}), but for an ordinal ({n}th)
  if (/[a-z]\u0001|\u0001[a-z]/.test(z) && !/^\u0001(st|nd|rd|th)$/.test(z.trim())) return false;
  if (/\n/.test(text) && !/[A-Z]/.test(t)) return false;
  if (/^[A-Z][a-z]+[a-z'!?.,:;]*$/.test(t) || /^[A-Z][a-z]+'?s?[!?.,:;]*$/.test(t)) return true;  // One capitalised word
  if (/^[A-Z]{2,}[!?.]*$/.test(t)) return how !== 'plain';                // A WORD IN CAPITALS
  if (how !== 'plain' && /[a-z]{2,}/.test(t) && /^[a-z'.,!?:;()\s-]+$/i.test(t)) return true;
  if (how === 'run' && /[A-Za-z]{2,}/.test(t)) return true;
  return false;
}

// ---- where a string stands in the code ----
// anc: the nodes above, nearest last. Says why a string there is not words, or '' if it may be.
function codePlace(node, anc) {
  const p = anc[anc.length - 1], g = anc[anc.length - 2];
  if (!p) return 'top';
  if (p.type === 'ExpressionStatement' && p.directive) return 'directive';
  if (p.type === 'Property' && p.key === node) return 'key';
  if (p.type === 'PropertyDefinition' && p.key === node) return 'key';
  if (p.type === 'MethodDefinition' && p.key === node) return 'key';
  if (p.type === 'MemberExpression' && p.property === node) return 'member';
  if (p.type === 'TaggedTemplateExpression') return 'tagged';
  if (p.type === 'BinaryExpression' && p.operator === 'in' && p.left === node) return 'in';
  if (p.type === 'BinaryExpression' && /^[!=]==?$/.test(p.operator)) return 'compare';
  if (p.type === 'SwitchCase' && p.test === node) return 'compare';
  if (p.type === 'UnaryExpression' && p.operator === 'typeof') return 'typeof';
  if ((p.type === 'CallExpression' || p.type === 'NewExpression') && p.callee !== node) {
    const c = calleeName(p.callee);
    if (c === '$t' || c === 'langAdd') return 'lang';
    if (p.callee.type === 'MemberExpression' && nameOf(p.callee.object) === 'console') return 'console';
    if (CODE_CALLS.has(c)) return 'call:' + c;
    if (CLASS_CALLS.has(c) && p.callee.type === 'MemberExpression' && nameOf(p.callee.object.property || p.callee.object) === 'classList') return 'class';
    if (c === 'setAttribute') { if (p.arguments[0] === node) return 'attr'; if (!TEXT_ATTRS.has(nameOf(p.arguments[0]))) return 'attr'; }
    if (c === 'includes' && p.callee.type === 'MemberExpression') return 'compare';
  }
  if (p.type === 'AssignmentExpression' && p.right === node && p.left.type === 'MemberExpression') {
    const k = p.left.computed ? nameOf(p.left.property) : p.left.property.name;
    if (CODE_PROPS.has(k)) return 'prop:' + k;
    const o = p.left.object;
    if (o.type === 'MemberExpression' && !o.computed && (o.property.name === 'style' || o.property.name === 'dataset')) return 'style';
  }
  if (p.type === 'Property' && p.value === node && !p.computed) {
    const k = nameOf(p.key);
    if (['font', 'cls', 'class', 'className', 'css', 'style', 'act', 'sound', 'sfx', 'id', 'kind', 'icon', 'fill', 'stroke', 'col', 'color', 'colour'].includes(k)) return 'prop:' + k;
  }
  if (p.type === 'ArrayExpression' && g && g.type === 'CallExpression' && CODE_CALLS.has(calleeName(g.callee))) return 'call';
  return '';
}

// ---- making a key ----
function contextName(anc) {
  const names = [];
  for (const a of anc) {
    if (a.type === 'FunctionDeclaration' && a.id) names.push(a.id.name);
    else if (a.type === 'VariableDeclarator' && a.id.type === 'Identifier') names.push(a.id.name);
    else if ((a.type === 'Property' || a.type === 'MethodDefinition' || a.type === 'PropertyDefinition') && !a.computed) names.push(nameOf(a.key));
    else if (a.type === 'ClassDeclaration' && a.id) names.push(a.id.name);
  }
  return names.filter(n => /^[A-Za-z_$][\w$]*$/.test(n) && n !== '$t').slice(0, 2).map(n => n.replace(/\$/g, '')).join('.') || 'top';
}
const slugOf = text => {
  const w = skeleton(text).toLowerCase().replace(/'/g, '').match(/[a-z0-9]+/g) || [];
  let s = '';
  for (const x of w) { if (s && (s + '_' + x).length > 32) break; s = s ? s + '_' + x : x; }
  return s || 'text';
};
function keyFor(text, file, anc) {
  if (byText.has(textId(file, text))) return byText.get(textId(file, text));
  const base = file + '.' + contextName(anc) + '.' + slugOf(text);
  let k = base, i = 2;
  while (table.has(k)) k = base + '_' + i++;
  table.set(k, text); byText.set(textId(file, text), k);
  return k;
}

// ---- placeholders ----
const PURE = n => n.type === 'Identifier' || n.type === 'ThisExpression' || (n.type === 'MemberExpression' && !n.computed && PURE(n.object)) ||
  (n.type === 'MemberExpression' && n.computed && n.property.type === 'Literal' && PURE(n.object));
const WRAPS = new Set(['esc', 'escape', 'String', 'round', 'floor', 'ceil', 'abs', 'trunc', 'toLowerCase', 'toUpperCase', 'trim']);
function phName(e) {
  if (e.type === 'ChainExpression') return phName(e.expression);
  if (e.type === 'Identifier') return e.name;
  if (e.type === 'MemberExpression') return e.computed ? (isStr(e.property) ? e.property.value : phName(e.object)) : e.property.name;
  if (e.type === 'CallExpression') {
    const c = calleeName(e.callee);
    if (WRAPS.has(c)) return e.arguments.length === 1 ? phName(e.arguments[0]) : e.callee.type === 'MemberExpression' ? phName(e.callee.object) : c;
    if (c === 'gn') return 'name';
    return c || 'v';
  }
  return 'v';
}

// ---- the rewriting of one script ----
function rewriteFile(file, src) {
  const ast = parse(src);
  const slots = new WeakSet();     // strings that are one of the choices put into a line of words
  const tplEsc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\r/g, '\\r').replace(/[\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16));
  const q = s => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

  // marks the strings that an expression put into words may come out as
  const markSlots = e => {
    if (!e) return;
    if (isStr(e)) slots.add(e);
    else if (e.type === 'ConditionalExpression') { markSlots(e.consequent); markSlots(e.alternate); }
    else if (e.type === 'LogicalExpression') { markSlots(e.left); markSlots(e.right); }
    else if (e.type === 'SequenceExpression') markSlots(e.expressions[e.expressions.length - 1]);
  };

  // every choice of words in a helper of WORDS_IN
  const markAll = n => { if (!n || typeof n !== 'object') return; if (n.type === 'ConditionalExpression' || n.type === 'LogicalExpression') markSlots(n); for (const c of kids(n)) markAll(c); };
  function emit(node, anc) {
    const r = unit(node, anc);
    if (r !== null) return r;
    return plain(node, anc);
  }
  function plain(node, anc) {
    // a row of a table that has words in it: the choices in it are words too (['Turned on his dome', n, n === 1 ? 'blow' : 'blows'])
    if (node.type === 'ArrayExpression' && node.elements.some(e => isStr(e) && looksText(e.value, 'plain') === true)) for (const e of node.elements) if (e && (e.type === 'ConditionalExpression' || e.type === 'LogicalExpression')) markSlots(e);
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && WORDS_IN.has(node.id.name)) markAll(node.init);
    const ch = kids(node);
    if (!ch.length) return src.slice(node.start, node.end);
    let out = '', at = node.start;
    const a2 = anc.concat([node]);
    for (const c of ch) { out += src.slice(at, c.start) + emit(c, a2); at = c.end; }
    return out + src.slice(at, node.end);
  }

  // the $t call for a run of parts ({ s } words, { e } expressions); null when its words cannot be held as they are
  function tCall(parts, anc) {
    let text = '';
    const args = [], byExpr = new Map(), names = new Set();
    for (const pt of parts) {
      if (pt.s !== undefined) { if (/\{\w+\}/.test(pt.s)) return null; text += pt.s; continue; }
      const code = src.slice(pt.e.start, pt.e.end);
      if (PURE(pt.e) && byExpr.has(code)) { text += '{' + byExpr.get(code) + '}'; continue; }
      let n = phName(pt.e).replace(/[^\w]/g, '') || 'v';
      if (/^\d/.test(n)) n = 'v' + n;
      let m = n, i = 2;
      while (names.has(m)) m = n + i++;
      names.add(m); byExpr.set(code, m);
      markSlots(pt.e);
      args.push([m, pt.e]);
      text += '{' + m + '}';
    }
    const key = keyFor(text, file, anc);
    noteUse(key, file, anc, args.map(a => a[0]));
    moved.push({ file, line: lineOf(anc), key, text });
    if (!args.length) return `$t(${q(key)})`;
    const body = args.map(([m, e]) => { const c = emit(e, anc); return c === m ? m : `${m}: ${c}`; }).join(', ');
    return `$t(${q(key)}, { ${body} })`;
  }
  const lineOf = anc => { const n = anc[anc.length - 1]; return n ? src.slice(0, n.start).split('\n').length : 0; };

  // a string, a template or a chain of + that may be words
  function unit(node, anc) {
    let parts = null, wasTpl = false;
    const p = anc[anc.length - 1];
    if (isStr(node)) parts = [{ s: node.value }];
    else if (isTpl(node) && !(p && p.type === 'TaggedTemplateExpression')) {
      parts = []; wasTpl = true;
      node.quasis.forEach((qq, i) => { if (qq.value.cooked) parts.push({ s: qq.value.cooked }); if (i < node.expressions.length) parts.push({ e: node.expressions[i] }); });
      if (node.quasis.some(qq => qq.value.cooked === null)) return null;
    } else if (node.type === 'BinaryExpression' && node.operator === '+' && !(p && p.type === 'BinaryExpression' && p.operator === '+' && p.left === node)) {
      const items = [], spine = [];
      let n = node;
      while (n.type === 'BinaryExpression' && n.operator === '+') { items.unshift(n.right); spine.unshift(n); n = n.left; }
      items.unshift(n);
      const first = items.findIndex(x => isStr(x) || isTpl(x));
      if (first < 0) return null;
      if (!items.some(x => (isStr(x) && looksText(x.value, 'run')) || (isTpl(x) && looksText(x.quasis.map(qq => qq.value.cooked).join(PH), 'run')))) return null;
      parts = [];
      // what comes before the first string is added up as numbers would be: it stays one expression
      if (first >= 2) parts.push({ e: spine[first - 2], group: true });
      else if (first === 1) parts.push({ e: items[0] });
      for (const x of items.slice(Math.max(first, 0))) {
        if (isStr(x)) parts.push({ s: x.value });
        else if (isTpl(x)) x.quasis.forEach((qq, i) => { if (qq.value.cooked) parts.push({ s: qq.value.cooked }); if (i < x.expressions.length) parts.push({ e: x.expressions[i] }); });
        else parts.push({ e: x });
      }
      wasTpl = true;
    } else return null;
    const why = codePlace(node, anc);
    if (why) return null;
    const a2 = anc.concat([node]);
    const out = words(parts, a2, isStr(node) ? (slots.has(node) ? 'slot' : 'plain') : 'run');
    if (out === null) return null;
    // a + chain that became a template must keep its expressions whole: a group is put in brackets
    return out;
  }

  // splits parts into markup and words; returns the code that makes the same string, or null if it is not words
  function words(parts, anc, how) {
    // a stream of characters and expressions
    const toks = [];
    for (const pt of parts) { if (pt.s !== undefined) for (const ch of pt.s) toks.push(ch); else toks.push(pt); }
    const hasTag = toks.some((t, i) => t === '<' && (typeof toks[i + 1] === 'object' || /[A-Za-z\/!]/.test(toks[i + 1] || '')));
    if (!hasTag) {
      const text = parts.map(pt => pt.s !== undefined ? pt.s : PH).join('');
      const is = looksText(text, parts.some(pt => pt.e) ? 'run' : how);
      if (is !== true) { if (is === 'maybe') problems.push(`${file}:${lineOf(anc)} not taken for words (lower case, few words): ${JSON.stringify(text)}`); return null; }
      const merged = mergeParts(parts);
      return tCall(merged, anc);
    }
    // markup: read the tags, and the words of their text attributes
    const segs = [];   // { tag: [items], inline, hasExpr } | { s } | { e }
    for (let i = 0; i < toks.length;) {
      const t = toks[i];
      if (t === '<' && (typeof toks[i + 1] === 'object' || /[A-Za-z\/!]/.test(toks[i + 1] || ''))) {
        const items = []; let j = i, name = '', quote = null, attr = '', cur = '', hasExpr = false, attrItems = null;
        // the tag's name
        let k = i + 1; if (toks[k] === '/') k++;
        while (typeof toks[k] === 'string' && /[A-Za-z0-9!-]/.test(toks[k])) name += toks[k++];
        for (; j < toks.length; j++) {
          const c = toks[j];
          if (typeof c === 'object') { hasExpr = true; if (attrItems) attrItems.push(c); else items.push(c); continue; }
          if (quote) {
            if (c === quote) { quote = null; if (attrItems) { items.push({ attr, items: attrItems }); attrItems = null; } items.push(c); continue; }
            if (attrItems) attrItems.push(c); else items.push(c);
            continue;
          }
          items.push(c);
          if (c === '"' || c === "'") {
            quote = c;
            const m = items.join('').match(/([\w-]+)\s*=\s*["']$/);
            attr = m ? m[1] : '';
            if (TEXT_ATTRS.has(attr)) attrItems = [];
            continue;
          }
          if (c === '>') break;
        }
        // an inline tag with a style of its own is laid out by the script, and stays markup
        segs.push({ tag: items, name: name.toLowerCase(), inline: INLINE.has(name.toLowerCase()) && !/\sstyle=/.test(items.filter(x => typeof x === 'string').join('')) });
        segs[segs.length - 1].hasExpr = hasExpr;
        i = j + 1;
      } else { segs.push(typeof t === 'object' ? t : { s: t }); i++; }
    }
    // runs of words: characters, expressions and inline tags with nothing computed in them
    let out = '', run = [], made = false;
    const tagStr = items => items.map(it => typeof it === 'string' ? it : it.attr !== undefined ? it.items.join('') : PH).join('');
    const flush = () => {
      if (!run.length) return;
      // a tag in the run that opens or closes something outside it cuts the run in two
      const cut = run.findIndex((x, i) => x.tag && pairOf(run, i) === -1);
      if (cut >= 0) { const all = run; run = all.slice(0, cut); flush(); out += segCode(all[cut]); run = all.slice(cut + 1); flush(); return; }
      // what is put among the words of an element is shown, so a choice of one word there is a word
      for (const x of run) if (x.e) markSlots(x.e);
      // the edges: spaces, and tags that wrap the run or close what was opened before it, stay markup
      let a = 0, b = run.length;
      const ws = x => x.s !== undefined && /^\s$/.test(x.s);
      for (;;) {
        let moved1 = false;
        while (a < b && ws(run[a])) { a++; moved1 = true; }
        while (b > a && ws(run[b - 1])) { b--; moved1 = true; }
        if (a < b && run[a].tag && run[b - 1].tag && pairOf(run, a) === b - 1) { a++; b--; moved1 = true; }
        else if (a < b && run[a].tag && pairOf(run, a) < 0) { a++; moved1 = true; }
        else if (b > a && run[b - 1].tag && pairOf(run, b - 1) < 0) { b--; moved1 = true; }
        if (!moved1) break;
      }
      const mid = run.slice(a, b);
      const text = mid.map(x => x.tag ? tagStr(x.tag) : x.e ? PH : x.s).join('');
      const is = mid.length && looksText(text, 'run') === true && !/\{\w+\}/.test(text);
      const code = is ? tCall(mergeParts(mid.map(x => x.tag ? { s: tagStr(x.tag) } : x)), anc) : null;
      if (code) made = true;
      out += run.slice(0, a).map(segCode).join('') + (code ? '${' + code + '}' : mid.map(segCode).join('')) + run.slice(b).map(segCode).join('');
      run = [];
    };
    const segCode = x => x.tag ? tagCode(x) : x.e ? '${' + emit(x.e, anc) + '}' : tplEsc(x.s);
    const tagCode = x => x.tag.map(it => typeof it === 'string' ? tplEsc(it) : it.attr !== undefined ? attrCode(it) : '${' + emit(it.e, anc) + '}').join('');
    const attrCode = it => {
      const ps = mergeParts(it.items.map(c => typeof c === 'string' ? { s: c } : c));
      const text = ps.map(pt => pt.s !== undefined ? pt.s : PH).join('');
      if (looksText(text, 'run') === true && !/\{\w+\}/.test(text)) { const c = tCall(ps, anc); if (c) { made = true; return '${' + c + '}'; } }
      return ps.map(pt => pt.s !== undefined ? tplEsc(pt.s) : '${' + emit(pt.e, anc) + '}').join('');
    };
    for (const sg of segs) {
      if (sg.tag && !(sg.inline && !sg.hasExpr)) { flush(); out += tagCode(sg); }
      else run.push(sg);
    }
    flush();
    // nothing became words: leave the string as it was written
    if (!made) return null;
    return '`' + out + '`';
  }
  // for a tag at i in a run: the place of the tag that closes or opens with it, or -1
  function pairOf(run, i) {
    const t = run[i], nm = t.name, close = t.tag[1] === '/';
    if (!INLINE.has(nm) || nm === 'br' || nm === 'wbr') return -2;      // a tag that stands alone has no pair, and is no edge to cut
    let depth = 0;
    if (!close) {
      for (let j = i + 1; j < run.length; j++) { const u = run[j]; if (!u.tag || u.name !== nm) continue; if (u.tag[1] === '/') { if (depth === 0) return j; depth--; } else depth++; }
    } else {
      for (let j = i - 1; j >= 0; j--) { const u = run[j]; if (!u.tag || u.name !== nm) continue; if (u.tag[1] !== '/') { if (depth === 0) return j; depth--; } else depth++; }
    }
    return -1;
  }
  const mergeParts = ps => {
    const out = [];
    for (const pt of ps) { if (pt.s !== undefined && out.length && out[out.length - 1].s !== undefined) out[out.length - 1] = { s: out[out.length - 1].s + pt.s }; else out.push(pt); }
    return out;
  };

  const out = emit(ast, []);
  // the keys the script already asks for
  let ast2;
  try { ast2 = out === src ? ast : parse(out); }
  catch (e) { const at = e.pos || 0; console.error(`strings: what was made of js/${file}.js does not read (${e.message}):\n${out.slice(Math.max(0, at - 300), at)}<<HERE>>${out.slice(at, at + 200)}`); process.exit(2); }
  return { out, ast: ast2 };
}

function noteUse(key, file, anc, args) { if (!used.has(key)) used.set(key, { file, args: new Set(args) }); }

// the keys a script asks for with $t, and with which placeholders
function collectUses(file, src, ast) {
  const visit = (n) => {
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === '$t') {
      const k = n.arguments[0];
      if (!isStr(k)) problems.push(`${file}: $t is asked for a key that is not written out: ${src.slice(n.start, n.end).slice(0, 80)}`);
      else {
        const args = n.arguments[1] && n.arguments[1].type === 'ObjectExpression' ? n.arguments[1].properties.map(p => nameOf(p.key)) : [];
        if (!used.has(k.value)) used.set(k.value, { file, args: new Set(args) });
        if (!table.has(k.value)) problems.push(`${file}: $t('${k.value}') is not in js/lang_en.js`);
        else {
          const want = new Set([...table.get(k.value).matchAll(/\{(\w+)\}/g)].map(m => m[1]));
          const got = new Set(args);
          if (!(n.arguments[1] && n.arguments[1].type !== 'ObjectExpression') && ([...want].some(w => !got.has(w)) || [...got].some(g => !want.has(g)))) problems.push(`${file}: $t('${k.value}') is given { ${[...got].join(', ')} } and its text has { ${[...want].join(', ')} }`);
        }
      }
    }
    for (const c of kids(n)) visit(c);
  };
  visit(ast);
}

// ---- index.html: its words keep their English in the page, and say their keys for the other languages ----
function rewriteHtml(html) {
  const file = 'page';
  return html.replace(/<(button|nav|div|canvas|section|aside|span|label|h[1-6]|p|a|main|header|footer)\b([^>]*)>([^<]*)/g, (m, tag, attrs, text) => {
    let a = attrs;
    for (const at of TEXT_ATTRS) {
      const re = new RegExp(`\\s${at}="([^"]*)"`);
      const mm = a.match(re);
      if (!mm || a.includes(`data-t-${at}=`)) continue;
      const v = mm[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
      if (looksText(v, 'run') !== true) continue;
      const key = keyFor(v, file, [{ type: 'VariableDeclarator', id: { type: 'Identifier', name: (a.match(/\sid="([\w-]+)"/) || a.match(/data-act="([\w-]+)"/) || [0, tag])[1] } }]);
      noteUse(key, file, [], []);
      moved.push({ file: 'index.html', line: 0, key, text: v });
      a = a.replace(re, x => x + ` data-t-${at}="${key}"`);
    }
    const t = text.trim();
    if (t && looksText(t, 'run') === true && !/\sdata-t="/.test(a) && tag !== 'title') {
      const v = t.replace(/&amp;/g, '&');
      const key = keyFor(v, file, [{ type: 'VariableDeclarator', id: { type: 'Identifier', name: (a.match(/\sid="([\w-]+)"/) || a.match(/data-act="([\w-]+)"/) || [0, tag])[1] } }]);
      noteUse(key, file, [], []);
      moved.push({ file: 'index.html', line: 0, key, text: v });
      a += ` data-t="${key}"`;
    }
    return `<${tag}${a}>${text}`;
  });
}
function collectHtmlUses(html) {
  for (const m of html.matchAll(/\sdata-t(?:-[\w-]+)?="([\w.]+)"/g)) {
    if (!used.has(m[1])) used.set(m[1], { file: 'page', args: new Set() });
    if (!table.has(m[1])) problems.push(`index.html: data-t "${m[1]}" is not in js/lang_en.js`);
  }
  // the English written in the page is the English of the file
  for (const m of html.matchAll(/<\w+\b([^>]*)>([^<]*)/g)) {
    const attrs = m[1];
    const tk = attrs.match(/\sdata-t="([\w.]+)"/);
    if (tk && table.has(tk[1]) && m[2].trim().replace(/&amp;/g, '&') !== table.get(tk[1])) problems.push(`index.html: the words of data-t="${tk[1]}" are not those of js/lang_en.js`);
    for (const am of attrs.matchAll(/\sdata-t-([\w-]+)="([\w.]+)"/g)) {
      const v = attrs.match(new RegExp(`\\s${am[1]}="([^"]*)"`));
      if (v && table.has(am[2]) && v[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') !== table.get(am[2])) problems.push(`index.html: the ${am[1]} of data-t-${am[1]}="${am[2]}" is not that of js/lang_en.js`);
    }
  }
}

// ---- run ----
const changed = [];
for (const f of FILES) {
  const p = path.join(root, 'js', f + '.js'), src = fs.readFileSync(p, 'utf8');
  const { out, ast } = rewriteFile(f, src);
  if (out !== src) changed.push([p, out]);
}
const html1 = rewriteHtml(html0);
if (html1 !== html0) changed.push([path.join(root, 'index.html'), html1]);
// what the scripts ask for once moved (a fresh count, so that keys nobody asks for any more are dropped)
used.clear();
for (const f of FILES) {
  const p = path.join(root, 'js', f + '.js');
  const done = changed.find(c => c[0] === p), src = done ? done[1] : fs.readFileSync(p, 'utf8');
  collectUses(f, src, parse(src));
}
collectHtmlUses(html1);
// the string file: the keys in the order the game first asks for them, under the script that asks
function enFile() {
  const q = s => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16)) + "'";
  let s = `// The words of the game in English, by key. The scripts ask for them with $t (js/lang.js); a language other than English
// is a file like this one with the same keys (js/lang_de.js: langAdd('de', { ... })), and a key it leaves out is shown in English.
// A {name} in the words is put there by the script: a translation keeps each of them, in whatever place its own grammar wants.
// The words keep the markup they are shown with (<b>, <small>, &middot;). This file is written by tools/strings.js, which
// moves new text here out of the scripts: change the words here, and run that tool to add or drop keys.
'use strict';
langAdd('en', {
`;
  let last = null;
  for (const [k, u] of used) {
    if (!table.has(k)) continue;
    if (u.file !== last) { s += `// ${u.file === 'page' ? 'index.html' : 'js/' + u.file + '.js'}\n`; last = u.file; }
    s += `${q(k)}: ${q(table.get(k))},\n`;
  }
  return s + '});\n';
}
const en1 = enFile(), en0 = fs.existsSync(EN) ? fs.readFileSync(EN, 'utf8') : '';
if (en1 !== en0) changed.push([EN, en1]);

if (REPORT) {
  for (const m of moved) console.log(`${m.file}:${m.line}  ${m.key}  ${JSON.stringify(m.text).slice(0, 160)}`);
  for (const p of problems) console.log('! ' + p);
  console.log(`strings: ${moved.length} pieces of text to move, ${problems.length} remarks`);
  process.exit(0);
}
const hard = problems.filter(p => !p.includes('not taken for words'));
if (CHECK) {
  if (changed.length) {
    console.error(`strings: there is text to move, or keys to add or drop, in ${changed.map(c => path.relative(root, c[0])).join(', ')}. Run: node tools/strings.js`);
    for (const m of moved.slice(0, 20)) console.error(`  ${m.file}:${m.line}  ${JSON.stringify(m.text).slice(0, 120)}`);
  }
  for (const p of hard) console.error('strings: ' + p);
  process.exit(changed.length || hard.length ? 1 : 0);
}
for (const [p, s] of changed) fs.writeFileSync(p, s);
for (const p of hard) console.error('strings: ' + p);
console.log(`strings: ${moved.length} pieces of text moved into js/lang_en.js (${table.size} keys${changed.length ? ', ' + changed.length + ' files written' : ''})`);
process.exit(hard.length ? 1 : 0);
