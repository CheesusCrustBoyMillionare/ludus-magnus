// Serves the project folder for development, and tells the browser to keep nothing.
//
//   node tools/serve.js [port, default 8137]
//
// An ordinary file server lets the browser reuse what it fetched a moment ago, so an edited script is not seen until
// the page is stamped again and fetched past the cache. Here every answer says "no-store": a plain reload always
// shows the files as they are on disk. (The stamps in index.html are still needed for the published game, where the
// host does cache: run tools/stamp.js before committing.)
const http = require('http'), fs = require('fs'), path = require('path');

const root = path.join(__dirname, '..');
const port = +process.argv[2] || 8137;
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
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  });
}).listen(port, '127.0.0.1', () => console.log(`Ludus Magnus on http://localhost:${port}/ (nothing cached)`));
