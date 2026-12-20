// Launches dist/LudusMagnus.exe, asks the page inside it whether the game booted (the main menu is up and painted, with the game under it), then closes it.
// Where the exe has the graphics card, it is also asked whether the hills are seen in the sea at the beacon: the one check of the water's looking-glass
// that is made on a card, since the tests have none.
// With --bundled the exe is asked to run on the WebView2 runtime it ships with (dist/WebView2) even where Windows has one,
// and the browser it opened must be of the version desktop/build.ps1 put there.
// usage (from the project folder): node tools/check-exe.js [--bundled]
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const exe = path.join(__dirname, '..', 'dist', 'LudusMagnus.exe');
const bundled = process.argv.includes('--bundled');
const PORT = 9333;
const want = bundled ? /\$wvVersion = '([\d.]+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'desktop', 'build.ps1'), 'utf8'))[1] : null;
if (bundled && !fs.existsSync(path.join(__dirname, '..', 'dist', 'WebView2', 'msedgewebview2.exe'))) { console.log('EXE BROKEN dist\\WebView2 is missing; run desktop\\build.ps1'); process.exit(1); }
const child = spawn(exe, bundled ? ['--bundled-webview'] : [], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` }, detached: true, stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let page = null;
  for (let i = 0; i < 40 && !page; i++) {
    await sleep(500);
    try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(p => p.type === 'page'); } catch (e) { /* not up yet */ }
  }
  let ok = false, report = 'the exe never opened a page';
  if (page) {
    await sleep(3000);
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));
    const expr = `(() => { try { return JSON.stringify({ href: location.href, day: G.day, slot, village: (() => { const v = document.querySelector('#village'); return !!v && v.getContext('2d').getImageData(300, 300, 1, 1).data[3] > 0; })(), font: [...document.fonts].some(f => f.family.includes('Cinzel') && f.status === 'loaded'), yard: (() => { const y = document.querySelector('#yard'); return !!y && y.getContext('2d').getImageData(300, 300, 1, 1).data[3] > 0; })(),
      title: (() => { const c = document.querySelector('#titleCanvas'); return !!c && !!document.querySelector('#title button') && c.getContext('2d').getImageData(300, 300, 1, 1).data[3] > 0; })(),
      portrait: (() => { const c = document.querySelector('[data-portrait]'); return !!c && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v !== 0); })(),
      shade: typeof shadeGL === 'undefined' ? 'no script' : shadeGL ? (shadeGL.soft ? 'in software' : 'on the card') : shadeGL === false ? 'no card' : 'not asked for',      // (said, not required: a machine with no graphics card shows the pictures as they are painted)
      // the beacon is painted twice on a canvas of its own, with nothing done to it and then with the mirror alone: the sea (rows 97 to 123, two pixels to a dot) is not the same, and nothing else has changed
      mirror: (() => { if (typeof shadeGL === 'undefined' || !shadeGL || shadeGL.soft) return 'not tried';
        const cv = document.createElement('canvas'), was = [yardForce, shadeOn.mirror, shadeOn.glow, shadeOn.bend, shadeOn.mood, shadeOn.smooth]; cv.width = 1180; cv.height = 380; Object.defineProperty(cv, 'offsetWidth', { value: 1180 });
        const look = on => { shadeOn.mirror = on; drawPlace(cv, 1000.3, 'land_beacon'); sceneShade(cv, 2, true); return cv.getContext('2d').getImageData(0, 0, 1180, 380).data; };
        let a, b; try { yardForce = { weather: 'clear', u: 0.3 }; shadeOn.glow = shadeOn.bend = shadeOn.mood = shadeOn.smooth = false; a = look(false); b = look(true); } finally { [yardForce, shadeOn.mirror, shadeOn.glow, shadeOn.bend, shadeOn.mood, shadeOn.smooth] = was; }
        let sea = 0, rest = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) { const y = Math.floor(i / 4 / 1180); if (y >= 194 && y < 248) sea++; else rest++; }
        return sea > 5000 && rest < sea / 50 ? 'seen' : 'not seen: ' + sea + ' pixels of the sea changed, and ' + rest + ' of the rest'; })() }); }
      catch (e) { return JSON.stringify({ href: location.href, error: String(e), body: document.body ? document.body.innerText.slice(0, 160) : '' }); } })()`;
    report = await new Promise(res => {
      ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.id === 1) res(d.result.result.value); });
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr } }));
    });
    ws.close();
    const r = JSON.parse(report);
    let browser = '';
    try { browser = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).Browser || ''; } catch (e) { /* said as missing */ }
    report += ' on ' + (browser || 'a browser that did not say which');
    ok = (!want || browser.endsWith('/' + want)) && !r.error && (r.village || r.yard) && r.portrait && r.title && r.font && (r.mirror === 'seen' || r.mirror === 'not tried');      // (one picture at a time: the place the house is in, or the map of the town)
  }
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" }); } catch (e) { /* already gone */ }
  console.log(ok ? 'EXE OK' : 'EXE BROKEN', report);
  process.exit(ok ? 0 : 1);
})();
