// Finds what has been left lying about: things in js/ and css/ that nothing refers to any more.
//
//   node tools/unused.js          lists them; exit 1 if there are any (the test suite runs this)
//
// It reads the scripts with the parser that Node carries inside itself, so nothing needs installing. What it looks for:
//   - a global (function, const, let) that no script uses, or that only other unused globals use
//   - a local variable or inner function that its own function never uses
//   - a handler in ACTIONS (main.js) that no button, key or script calls, and a CLICK_SOUND for a handler that is gone
//   - a class or id in the stylesheet that no script writes and the page does not have
// A name that is kept on purpose is listed in KEPT below, with the reason.
let acorn, walk;
try { acorn = require('internal/deps/acorn/acorn/dist/acorn'); walk = require('internal/deps/acorn/acorn-walk/dist/walk'); }
catch (e) {
  // Node only hands over its parser when asked: run again with the flag, once
  if (process.execArgv.includes('--expose-internals')) { console.log('unused: this Node does not lend its parser; nothing was checked'); process.exit(0); }
  const r = require('child_process').spawnSync(process.execPath, ['--expose-internals', __filename].concat(process.argv.slice(2)), { stdio: 'inherit' });
  process.exit(r.status === null ? 1 : r.status);
}
const fs = require('fs'), path = require('path');

const KEPT = {
  packText: 'the tests write a house code with it; the game only reads them (unpackText)',
  placeWord: 'word of a place can be bought by the rules already, and the tests buy it; nobody in the town sells it until the chart of a place is built',
  placeWordCost: 'the price of that word: see placeWord',
};

const root = path.join(__dirname, '..');
const files = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).sort();
const src = {}, ast = {};
for (const f of files) { src[f] = fs.readFileSync(path.join(root, 'js', f), 'utf8'); ast[f] = acorn.parse(src[f], { ecmaVersion: 'latest', sourceType: 'script', locations: true }); }
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const found = [];
const say = (f, line, what) => found.push(`${f}:${line}  ${what}`);

// ---- what is declared at the top of each script
const globals = new Map();            // name -> { f, line, start, end, kind }
const names = p => !p ? [] : p.type === 'Identifier' ? [p.name] : p.type === 'ObjectPattern' ? p.properties.flatMap(q => names(q.value || q.argument))
  : p.type === 'ArrayPattern' ? p.elements.flatMap(names) : p.type === 'AssignmentPattern' ? names(p.left) : p.type === 'RestElement' ? names(p.argument) : [];
for (const f of files) for (const n of ast[f].body) {
  if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') globals.set(n.id.name, { f, line: n.loc.start.line, start: n.start, end: n.end, kind: 'function' });
  else if (n.type === 'VariableDeclaration') for (const d of n.declarations) for (const nm of names(d.id)) globals.set(nm, { f, line: d.loc.start.line, start: d.start, end: d.end, kind: n.kind });
}

// ---- every use of a name, every string, and every ACTIONS.x
const uses = new Map();               // name -> [{ f, pos }]
const strings = [];                   // { text, open }: open when something is joined on after it (a template piece before ${, or 'k-' + x)
const called = new Set();             // x of every ACTIONS.x
for (const f of files) walk.fullAncestor(ast[f], (n, st, anc) => {
  const up = anc[anc.length - 2];
  if (n.type === 'Identifier') {
    if (!up) return;
    if ((up.type === 'FunctionDeclaration' || up.type === 'FunctionExpression' || up.type === 'ClassDeclaration') && up.id === n) return;
    if (up.type === 'VariableDeclarator' && up.id === n) return;
    if (up.type === 'LabeledStatement' || up.type === 'BreakStatement' || up.type === 'ContinueStatement') return;
    if (!uses.has(n.name)) uses.set(n.name, []);
    uses.get(n.name).push({ f, pos: n.start });
  } else if (n.type === 'Literal' && typeof n.value === 'string') strings.push({ text: n.value, open: !!up && up.type === 'BinaryExpression' && up.left === n });
  else if (n.type === 'TemplateElement') strings.push({ text: n.value.cooked || '', open: !n.tail });
  else if (n.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && n.object.name === 'ACTIONS') called.add(n.property.name);
});

// ---- globals: unused when every use lies inside its own body or the body of another unused global
{
  const dead = new Set(), inside = (u, g) => u.f === g.f && u.pos >= g.start && u.pos < g.end;
  for (let again = true; again;) {
    again = false;
    for (const [name, g] of globals) {
      if (dead.has(name) || KEPT[name]) continue;
      if ((uses.get(name) || []).some(u => !inside(u, g) && ![...dead].some(d => inside(u, globals.get(d))))) continue;
      dead.add(name); again = true;
    }
  }
  for (const name of dead) { const g = globals.get(name); say('js/' + g.f, g.line, `${g.kind} ${name} is never used`); }
}

// ---- locals: declared in a function and never used inside it
for (const f of files) walk.full(ast[f], n => {
  if (!/Function/.test(n.type) || n.body.type !== 'BlockStatement') return;
  const mine = new Map();
  (function scan(node, top) {
    if (!node || typeof node.type !== 'string') return;
    if (!top && /Function/.test(node.type)) { if (node.type === 'FunctionDeclaration') mine.set(node.id.name, node.loc.start.line); return; }
    if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.type === 'Identifier') mine.set(d.id.name, d.loc.start.line);
    for (const k in node) { const v = node[k]; if (Array.isArray(v)) v.forEach(x => scan(x, false)); else if (v && typeof v.type === 'string') scan(v, false); }
  })(n.body, true);
  for (const [name, line] of mine) if (!(uses.get(name) || []).some(u => u.f === f && u.pos >= n.start && u.pos < n.end)) say('js/' + f, line, `local ${name} is never used`);
});

// ---- handlers: one that no data-act names, no script calls (ACTIONS.x) and no helper is given by name ('x')
{
  const table = name => { for (const n of ast['main.js'].body) if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.name === name && d.init.type === 'ObjectExpression') return d.init.properties.map(p => ({ name: p.key.name || p.key.value, line: p.loc.start.line })); return []; };
  const acts = table('ACTIONS'), all = strings.map(s => s.text).join('\n') + '\n' + html;
  const byButton = new Set([...all.matchAll(/data-act=\\?["']?([A-Za-z_]\w*)/g)].map(m => m[1])), byName = new Set(strings.map(s => s.text));
  for (const a of acts) if (!byButton.has(a.name) && !called.has(a.name) && !byName.has(a.name)) say('js/main.js', a.line, `handler ${a.name} has no button and is never called`);
  for (const s of table('CLICK_SOUND')) if (!acts.some(a => a.name === s.name)) say('js/main.js', s.line, `CLICK_SOUND has ${s.name}, which is no handler`);
}

// ---- styles: a class or id that no string in a script holds and the page does not have. A name may be put together
// (`r${it.r}`, 'k-' + kind): then a string that stops just short of it, with digits or a hyphened word to follow, will do.
{
  const words = new Set(html.match(/[A-Za-z_][\w-]*/g) || []), stems = new Set();
  for (const s of strings) {
    for (const w of s.text.match(/[A-Za-z_][\w-]*/g) || []) words.add(w);
    if (s.open) { const m = /(?:^|[^\w-])([A-Za-z_][\w-]*)$/.exec(s.text); if (m) stems.add(m[1]); }
  }
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')), seen = new Set();
  for (const m of bare.matchAll(/([^{}]+)\{/g)) {
    if (m[1].trim().startsWith('@')) continue;
    for (const t of m[1].matchAll(/[.#]([A-Za-z_][\w-]*)/g)) {
      const name = t[1];
      if (seen.has(t[0]) || words.has(name)) continue;
      seen.add(t[0]);
      const digits = /^([A-Za-z_-]+?)\d+$/.exec(name), hy = name.lastIndexOf('-');
      if ((digits && stems.has(digits[1])) || [...stems].some(p => p.endsWith('-') && name.startsWith(p)) || (hy > 0 && stems.has(name.slice(0, hy + 1)))) continue;
      say('css/style.css', bare.slice(0, m.index + t.index).split('\n').length, `${t[0]} is styled, and nothing has it`);
    }
  }
}

if (found.length) { console.log(found.join('\n')); console.log(`unused: ${found.length} left lying about`); process.exit(1); }
console.log(`unused: nothing (${globals.size} globals, ${files.length} scripts, the handlers and the stylesheet looked over)`);
