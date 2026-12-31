// Serves the project folder for development, and tells the browser to keep nothing.
//
//   node tools/serve.js [port, default 8137] [--mods folder]
//
// An ordinary file server lets the browser reuse what it fetched a moment ago, so an edited script is not seen until
// the page is stamped again and fetched past the cache. Here every answer says "no-store": a plain reload always
// shows the files as they are on disk. (The stamps in index.html are still needed for the published game, where the
// host does cache: run tools/stamp.js before committing.)
// With --mods, the page is told of the mods in that folder as the exe tells it of those in its own (modsSaid: see
// desktop/Program.cs and js/mods.js), so that a mod can be tried in a browser as it is being made.
const http = require('http'), fs = require('fs'), path = require('path');

const root = path.join(__dirname, '..');
const argv = process.argv.slice(2), modsAt = argv.includes('--mods') ? path.resolve(argv[argv.indexOf('--mods') + 1] || 'mods') : null;
const port = +argv.find(a => /^\d+$/.test(a)) || 8137;
// The mods of the folder, read afresh each time the page is: each folder in it with a mod.json, its JSON as text and its PNGs as data.
const MOD_FILES = ['mod.json', 'gladiators.json', 'events.json', 'origins.json'];
function modsSaid() {
  if (!modsAt || !fs.existsSync(modsAt)) return '';
  const pngs = (dir, rel) => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => e.isDirectory() ? pngs(dir, path.join(rel, e.name)) : /\.png$/i.test(e.name) ? [path.join(rel, e.name)] : []);
  const mods = fs.readdirSync(modsAt, { withFileTypes: true }).filter(e => e.isDirectory() && fs.existsSync(path.join(modsAt, e.name, 'mod.json'))).map(e => {
    const dir = path.join(modsAt, e.name), files = {}, pics = {};
    for (const f of MOD_FILES) if (fs.existsSync(path.join(dir, f))) files[f] = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const p of pngs(dir, '')) { const b = fs.readFileSync(path.join(dir, p)); if (b.length <= 256 * 1024) pics[p.split(path.sep).join('/')] = 'data:image/png;base64,' + b.toString('base64'); }
    return { dir: e.name, files, pics };
  });
  return mods.length ? '<script>window.modsSaid = ' + JSON.stringify(mods).replace(/</g, '\\u003c') + ';</script>\n' : '';
}
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

http.createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(req.url.split('?')[0]); } catch (e) { rel = '/'; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  // nothing outside the project folder, and nothing of the repository's own
  if (!file.startsWith(root + path.sep) || rel.split('/').includes('.git')) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    if (file === path.join(root, 'index.html')) { const html = body.toString('utf8'), at = html.indexOf('<script'); body = html.slice(0, at) + modsSaid() + html.slice(at); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  });
}).listen(port, '127.0.0.1', () => console.log(`Gladiator: Debt of Blood on http://localhost:${port}/ (nothing cached)${modsAt ? ', with the mods in ' + modsAt : ''}`));
