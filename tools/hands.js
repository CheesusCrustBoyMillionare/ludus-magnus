// What the player's hands are worth. Scripted players fight as one man (B.me, in combat.js) against men who fight
// for themselves, and the win rates are set beside the same fights with nobody's hands in them.
//
//   node tools/hands.js [fights per class pairing, default 40] [budget, default 40] [players, comma separated]
//
// The players:
//   none     nobody: every man for himself (the figure the others are measured against)
//   sloppy   walks at his man and holds the strike key down, so that every blow of his is gathered into a heavy one;
//            uses whichever ability is first to hand; never guards, never steps aside, never answers an ability
//   tapper   sloppy, but he touches the key and lets it go: plain blows, none of them gathered
//   clean    what a careful player does, with a player's limits: he sees a blow begin a fifth of a second late and
//            now and then not at all; he steps out of it if he has a step in him, guards it if not, strikes otherwise,
//            chooses his abilities well and answers the heavy ones
//            (his blows are plain ones: he touches the key)
//   guard    clean, without the step aside        step     clean, without the guard
//   heavy    clean, holding the key down: every blow gathered        shover   clean, and he shoves whenever he can
//   parry    guard, but he puts it up for the gold of the ring, a twentieth of a second out either way, and gathers a
//            heavy blow after every parry he makes
//   thrust, over, rise, low     clean, with every blow of his sent that one way (AIMS, in combat.js)
//   turtle   never lowers his guard, and uses his abilities as they come
//   poker    keeps to the very end of his reach, strikes from there, and backs away between blows
//   runner   strikes until he is ahead, then keeps away for the rest of it
//
// The house rule these figures are held to: sloppy a little under none, clean clearly over it but not by so much
// that a far better man is beaten, and none of the last three a way to win.
const vm = require('vm');
const N = +process.argv[2] || 40, BUDGET = +process.argv[3] || 40, WHO = (process.argv[4] || 'none,sloppy,tapper,clean,heavy,shover,parry,thrust,over,rise,low,guard,step,turtle,poker,runner').split(',');
const ctx = { console, Math, N, BUDGET, WHO, localStorage: { getItem: () => null, setItem() {} } };
vm.createContext(ctx);
let src = require('./rules').rulesSource();
// To try other figures without touching the game: a fifth argument, NAME=value pairs with commas between (HERO_PASSIVE=0.8,STEP_REST=2.4).
for (const kv of (process.argv[5] || '').split(',').filter(Boolean)) {
  const [k, v] = kv.split('='), re = new RegExp('\\b' + k + ' = [-\\d.]+');
  if (!re.test(src)) { console.error('no such figure: ' + k); process.exit(1); }
  src = src.replace(re, k + ' = ' + v);
  console.log('trying ' + k + ' = ' + v);
}
vm.runInContext(src + '\n(' + (function () {
  const DT = 1 / 60, SEE = 0.2, LAPSE = 0.15, R_PARRY = { n: 0 };
  // One scripted player. see: how late he sees things; steps, guards: whether he uses them.
  function player(kind) {
    const P = { kind, hist: [], hold: 0, seen: new Map(), ahead: false, ansT: -1, was: 0 };
    const careful = kind === 'clean' || kind === 'guard' || kind === 'step' || kind === 'heavy' || kind === 'shover' || kind === 'parry' || !!AIMS[kind], taps = kind === 'tapper' || (careful && kind !== 'heavy');
    P.tick = B => {
      const f = B.me, I = B.inp;
      if (!f) return;
      // an ability coming at him: a careful player answers it as a man would for himself, after a moment to see it
      if (B.answer && B.answer.t === f) {
        if (!careful) return;
        if (P.ansT < 0) P.ansT = 0.4;
        P.ansT -= DT;
        if (P.ansT <= 0 && !B.answer.said) { const a = aiAnswer(B, B.answer.f, f, B.answer.ab); P.ansT = -1; if (a !== 'take') handDown(B, a === 'first' ? 'strike' : a === 'brace' ? 'guard' : 'step'); else B.answer.left = 0; handUp(B); }
        return;
      }
      P.ansT = -1;
      const t = f.target, dist = t ? Math.hypot(t.x - f.x, t.y - f.y) : 1e9, ux = t ? (t.x - f.x) / dist : 0, uy = t ? (t.y - f.y) / dist : 0;
      // what he saw a moment ago: every blow that was then on its way to him
      P.hist.push(B.fighters.filter(o => o.team !== f.team && !out(o) && o.state === 'windup' && o.target === f).map(o => ({ o, at: B.time + o.t })));
      const then = P.hist.length > SEE / DT ? P.hist.shift() : [];
      let mx = 0, my = 0, strike = false, guard = false;
      if (kind === 'sloppy' || kind === 'tapper') {
        if (dist > f.reach * 0.9) { mx = ux; my = uy; }
        strike = dist <= f.reach * 1.3;
        if (f.charge >= 100) handDown(B, 'cast', Math.floor(Math.random() * f.abl.length));
      } else if (kind === 'turtle') {
        guard = true; if (dist > f.reach * 0.9) { mx = ux; my = uy; }
        if (f.charge >= 100) { handUp(B, 'guard'); handDown(B, 'cast', f.abl.indexOf(aiPickAbility(B, f))); }
      } else if (kind === 'poker') {
        const want = f.reach * 1.3;
        if (dist > want) { mx = ux; my = uy; } else if (dist < want - 2) { mx = -ux; my = -uy; }
        strike = dist <= f.reach * 1.38;
        if (f.charge >= 100) handDown(B, 'cast', f.abl.indexOf(aiPickAbility(B, f)));
      } else if (kind === 'runner') {
        if (t && f.hp / f.maxHp > t.hp / t.maxHp + 0.08) P.ahead = true;
        if (P.ahead) { mx = -ux; my = f.y > 83 ? -1 : 1; if (f.x < 30 || f.x > 183) mx = ux * 0.2; }
        else { if (dist > f.reach * 0.9) { mx = ux; my = uy; } strike = dist <= f.reach * 1.3; if (f.charge >= 100) handDown(B, 'cast', f.abl.indexOf(aiPickAbility(B, f))); }
      } else if (careful) {
        if (dist > f.reach * 0.9) { mx = ux; my = uy; }
        strike = dist <= f.reach * 1.3;
        if (f.charge >= 100) handDown(B, 'cast', f.abl.indexOf(aiPickAbility(B, f)));
        for (const w of then) {
          if (w.at - (P.seen.get(w.o) || -9) < 0.15) continue;                      // (one blow is seen once)
          P.seen.set(w.o, w.at);
          if (Math.random() < LAPSE || w.at < B.time) continue;                      // he did not see it, or it has landed already
          if (kind !== 'guard' && f.sideCd <= 0 && f.snare <= 0 && f.state !== 'windup') { handDown(B, 'step'); handMove(B, -uy, ux); }
          else if (kind === 'parry') { P.at = w.at - w.o.t0 * counterArc(w.o, f) * 0.5 + (Math.random() - 0.5) * 0.1; P.until = w.at + 0.12; }
          else if (kind !== 'step') P.hold = Math.max(P.hold, w.at - B.time + 0.12);
        }
        if (kind === 'shover' && t && dist <= SHOVE_REACH && !(f.shoveCd > 0) && f.state !== 'windup') handDown(B, 'shove');
        if (kind === 'parry') {
          if (P.at !== undefined && B.time >= P.at) { P.hold = Math.max(P.hold, P.until - B.time); P.at = undefined; }
          if ((f.parries || 0) > (P.par || 0)) { P.par = f.parries; P.gather = 1.2; P.hold = 0; R_PARRY.n++; }
          if (P.gather > 0) { P.gather -= B.time - P.was; if (strike && !I.strike) handDown(B, 'strike'); if (f.heavies > (P.hv || 0)) { P.hv = f.heavies; P.gather = 0; } if (!(P.gather > 0) || !strike) handUp(B, 'strike'); strike = false; }
        }
        if (P.hold > 0) { P.hold -= B.time - P.was; guard = true; strike = false; }      // (held by the fight's clock, which runs slow while a blow is being told)
      }
      P.was = B.time;
      handMove(B, mx, my);
      if (AIMS[kind]) B.inp.aimDone = false;      // (he sends every blow, and never lets the button up for it)
      if (AIMS[kind]) handAim(B, kind === 'rise' ? 'up' : kind === 'over' ? 'down' : (kind === 'thrust') === (f.facing > 0) ? 'right' : 'left');
      if (taps) { if (strike && AIMS[kind]) { B.inp.hitT = KEY_HOLD; B.inp.hitB = PRESS_KEEP; } else if (strike) { handDown(B, 'strike'); handUp(B, 'strike'); } }
      else if (strike && !I.strike) handDown(B, 'strike'); else if (!strike && I.strike) handUp(B, 'strike');
      if (guard && !I.guard) handDown(B, 'guard'); else if (!guard && I.guard) handUp(B, 'guard');
    };
    return P;
  }
  function run(a, b, kind) {
    const B = createBattle([a], [b], { noIntro: true, mercy: [0, 0], hands: kind !== 'none' });
    const P = kind === 'none' ? null : player(kind);
    let n = 0;
    while (!B.over && n++ < 60000) { if (P) P.tick(B); stepBattle(B, DT); }
    return B;
  }
  newGame();
  const cls = Object.keys(CLASSES), clone = g => JSON.parse(JSON.stringify(g));
  const rows = {};
  for (const kind of WHO) rows[kind] = { win: 0, n: 0, time: 0, by: {}, strong: 0, sn: 0, weak: 0, wn: 0 };
  for (const a of cls) for (const b of cls) for (let i = 0; i < N; i++) {
    // the same two men for every player, so that what differs is the hands and nothing else
    const g1 = makeGladiator(BUDGET, { cls: a }), g2 = makeGladiator(BUDGET, { cls: b }), up = makeGladiator(Math.round(BUDGET * 1.35), { cls: b }), dn = makeGladiator(Math.round(BUDGET * 0.74), { cls: b });
    for (const kind of WHO) {
      const R = rows[kind], B = run(clone(g1), clone(g2), kind);
      R.n++; R.time += B.time; if (B.winner === 0) { R.win++; R.by[a] = (R.by[a] || 0) + 1; }
      if (i % 2 === 0) { const S = run(clone(g1), clone(up), kind); R.sn++; if (S.winner === 0) R.strong++; }
      else { const S = run(clone(g1), clone(dn), kind); R.wn++; if (S.winner === 0) R.weak++; }
    }
  }
  const pc = (w, n) => (n ? Math.round(w / n * 1000) / 10 : 0).toFixed(1).padStart(5) + '%';
  console.log(`budget ${BUDGET}, ${N} fights a pairing (${rows[WHO[0]].n} even fights each)\n`);
  console.log('player   even    v better  v worse   time   ' + cls.map(c => c.slice(0, 6).padEnd(7)).join(''));
  if (R_PARRY.n) console.log('(parries made: ' + R_PARRY.n + ')');
  for (const kind of WHO) { const R = rows[kind]; console.log(kind.padEnd(8) + pc(R.win, R.n) + '   ' + pc(R.strong, R.sn) + '   ' + pc(R.weak, R.wn) + '  ' + (R.time / R.n).toFixed(1).padStart(5) + '   ' + cls.map(c => pc(R.by[c] || 0, R.n / cls.length)).join(' ')); }
}).toString() + ')()', ctx);
