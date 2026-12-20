// Headless duels in kit: what the armour and weapons of each grade do for each fighting style.
// usage (from the project folder): node tools/kit.js [fights a pairing, 80]
// For each grade of kit, with the budget a man has by the time the smith sells it, every style meets every other, both men
// in a full kit of that grade (a weapon of his style and every piece of armour his style wears: STYLE_KIT in data.js), and then
// each style in that kit meets himself with none, which says what the kit is worth to him. Last, the men of the arenas,
// whose kit is a level (0 to 3) and no pieces, meet each other at the levels each arena gives them.
const vm = require('vm');
const N = +process.argv[2] || 80;
const ctx = { console, Math, localStorage: { getItem: () => null, setItem() {} } };
vm.createContext(ctx);
const src = require('./rules').rulesSource(null, require('path').join(__dirname, '..'));
vm.runInContext(src + `
newGame();
const N = ${N};
function duel(a, b) { const B = createBattle(a, b, {}); let n = 0; while (!B.over && n++ < 20000) stepBattle(B, 1/30); return B; }
function kitted(budget, cls, r) {
  const g = makeGladiator(budget, { cls }); g.gear = emptyGear();
  if (r >= 0) { g.gear.weapon = makeItem('weapon', r, cls); STYLE_KIT[cls].forEach(sl => { g.gear[sl] = makeItem(sl, r); }); }
  g.hp = maxHp(g); return g;
}
const cls = Object.keys(CLASSES), res = {};
const pct = (w, n) => Math.round(w / n * 100);
for (const [budget, r] of [[22, 0], [30, 2], [40, 3], [55, 4], [66, 5], [72, 6]]) {
  const wins = {}, worth = {}; cls.forEach(c => wins[c] = 0); let T = 0, n = 0;
  for (const a of cls) for (const b of cls) { if (a >= b) continue;
    for (let i = 0; i < N; i++) { const B = duel([kitted(budget, a, r)], [kitted(budget, b, r)]); wins[B.winner === 0 ? a : b]++; T += B.time; n++; } }
  for (const c of cls) { let w = 0; for (let i = 0; i < N; i++) if (duel([kitted(budget, c, r)], [kitted(budget, c, -1)]).winner === 0) w++; worth[c] = pct(w, N); }
  const row = {}; cls.forEach(c => row[c] = pct(wins[c], N * (cls.length - 1)));
  res[RARITY[r] + '@' + budget] = { styles: row, kitWins: worth, avgTime: +(T / n).toFixed(1) };
}
for (const t of [0, 1, 2, 3]) {
  const wins = {}; cls.forEach(c => wins[c] = 0);
  for (const a of cls) for (const b of cls) { if (a >= b) continue;
    for (let i = 0; i < N; i++) { const B = duel([makeEnemy(ENEMY_BUDGET[t], t, { cls: a })], [makeEnemy(ENEMY_BUDGET[t], t, { cls: b })]); wins[B.winner === 0 ? a : b]++; } }
  const row = {}; cls.forEach(c => row[c] = pct(wins[c], N * (cls.length - 1)));
  res['arena' + t] = row;
}
for (const k in res) console.log(k.padEnd(8), JSON.stringify(res[k]));
`, ctx);
