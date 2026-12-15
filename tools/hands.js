// What the player's hands are worth. Scripted players fight as one man (B.me, in combat.js) against men who fight
// for themselves, and the win rates are set beside the same fights with nobody's hands in them.
//
//   node tools/hands.js [fights per class pairing, default 40] [budget, default 40] [players, comma separated]
//
// The players:
//   none     nobody: every man for himself (the figure the others are measured against)
//   sloppy   walks at his man and holds the strike key down, so that every blow of his is gathered into a heavy one;
//            uses whichever ability is first to hand; never answers a blow held over him, never steps aside, never
//            answers an ability
//   tapper   sloppy, but he touches the key and lets it go: plain blows, none of them gathered
//   clean    what a careful player does, with a player's limits: a blow held over his man (the moment) he answers
//            with a dome a third of a second in, give or take a tenth; one in seven he does not answer at all, and one
//            in ten of his answers is a quarter round from the blow, and the rest are off the line of it by as much
//            as thirty degrees either way, oftener less than more; he strikes otherwise, chooses his abilities well and answers
//            the heavy ones (his blows are plain ones: he touches the key)
//   quick    clean, answering in a sixth of a second and never wrongly: the best a hand can be
//   slow     clean, answering six tenths of a second in
//   step     clean, but his answer is a step aside, when he has one in him, and nothing when he has not
//   heavy    clean, holding the key down: every blow gathered        shover   clean, and he shoves whenever he can
//   opener   clean, but at a man who is thrown off, off his balance or stunned he holds the key down: plain blows at a
//            man who can answer him, and one gathered to the full in the opening
//   counter  clean, but he strikes only at a man who is thrown off, off his balance or stunned: he waits for the blow,
//            turns it, and hits in the opening
//   hook     clean, with every blow of his drawn round: begun downwards and brought in from the side
//   thrust, over, rise, low     clean, with every blow of his sent that one way (AIMS, in combat.js)
//   slant    clean, with every blow of his sent between two ways: down and towards his man, half a thrust and half an overhead blow
//   poker    keeps to the very end of his reach, strikes from there, and backs away between blows
//   runner   strikes until he is ahead, then keeps away for the rest of it
//
// The house rule these figures are held to: clean clearly over none but not by so much that a far better man is
// beaten; no one way of striking (heavy, opener, shover, counter, the sent blows) much over clean; and neither of the
// last two a way to win. A player who answers nothing (sloppy, tapper) is well under none, whichever way he strikes:
// a man fighting for himself has no blow of his turned on a dome, and this one has.
const vm = require('vm');
const N = +process.argv[2] || 40, BUDGET = +process.argv[3] || 40, WHO = (process.argv[4] || 'none,sloppy,tapper,clean,quick,slow,step,heavy,opener,shover,counter,hook,thrust,over,rise,low,slant,poker,runner').split(',');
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
  const DT = 1 / 60, REACT = 0.33, LAPSE = 0.15, WRONG = 0.1, OFF = 30, TALLY = { asked: 0, turned: 0, mine: 0, met: 0 };
  // the line of a hooked blow, as the mouse draws it (handAim's path): downwards, and then across towards his man
  const HOOK = [[0, 0], [0, 0.01], [0, 0.02], [0.004, 0.03], [0.012, 0.036], [0.025, 0.037], [0.04, 0.037], [0.055, 0.037]];
  // One scripted player.
  function player(kind) {
    const P = { kind, ahead: false, ansT: -1, mom: null };
    const careful = ['clean', 'quick', 'slow', 'step', 'heavy', 'opener', 'shover', 'counter', 'hook', 'slant'].includes(kind) || !!AIMS[kind], sends = !!AIMS[kind] || kind === 'hook' || kind === 'slant', taps = kind === 'tapper' || (careful && kind !== 'heavy' && kind !== 'opener');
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
      // a blow held over him: a careful player answers it, when he has seen which way it comes
      if (B.moment) {
        const M = B.moment;
        if (P.mom !== M) { P.mom = M; if (M.mine) TALLY.asked++; else { TALLY.mine++; if (domeMeets(M.said, M.blows[0].from)) TALLY.met++; }
          P.react = kind === 'quick' ? 0.17 : kind === 'slow' ? 0.6 : REACT + (Math.random() - 0.5) * 0.2; P.lapse = kind !== 'quick' && Math.random() < LAPSE; P.wrong = kind !== 'quick' && Math.random() < WRONG; }
        if (M.mine && careful && !M.said && !P.lapse && (P.react -= DT) <= 0) {
          if (kind === 'step') { handMove(B, -uy, ux); handDown(B, 'step'); P.lapse = true; }
          else { handWard(B, M.blows[0].from + (P.wrong ? 90 : 0) + (kind === 'quick' ? 0 : (Math.random() + Math.random() - 1) * OFF)); if (domeMeets(M.said, M.blows[0].from)) TALLY.turned++; }
        }
        return;
      }
      let mx = 0, my = 0, strike = false;
      if (kind === 'sloppy' || kind === 'tapper') {
        if (dist > f.reach * 0.9) { mx = ux; my = uy; }
        strike = dist <= f.reach * 1.3;
        if (f.charge >= 100) handDown(B, 'cast', Math.floor(Math.random() * f.abl.length));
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
        strike = dist <= f.reach * 1.3 && (kind !== 'counter' || (!!t && cannot(t)));
        if (f.charge >= 100) handDown(B, 'cast', f.abl.indexOf(aiPickAbility(B, f)));
        if (kind === 'shover' && t && dist <= SHOVE_REACH && !(f.shoveCd > 0) && f.state !== 'windup') handDown(B, 'shove');
      }
      handMove(B, mx, my);
      if (sends) B.inp.aimDone = false;      // (he sends every blow, and never lets the button up for it)
      if (AIMS[kind]) handAim(B, kind === 'rise' ? 90 : kind === 'over' ? 270 : (kind === 'thrust') === (f.facing > 0) ? 0 : 180);
      if (kind === 'slant') handAim(B, f.facing > 0 ? 315 : 225);
      if (kind === 'hook') handAim(B, f.facing > 0 ? 0 : 180, false, HOOK.map(p => [p[0] * f.facing, p[1]]));
      if (taps) { if (strike && sends) { B.inp.hitT = KEY_HOLD; B.inp.hitB = PRESS_KEEP; } else if (strike) { handDown(B, 'strike'); handUp(B, 'strike'); } }
      else if (kind === 'opener') { const hold = strike && !!t && cannot(t); if (hold) { if (!I.strike) handDown(B, 'strike'); } else { if (I.strike) handUp(B, 'strike'); if (strike) { handDown(B, 'strike'); handUp(B, 'strike'); } } }
      else if (strike && !I.strike) handDown(B, 'strike'); else if (!strike && I.strike) handUp(B, 'strike');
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
  for (const kind of WHO) rows[kind] = { win: 0, n: 0, time: 0, by: {}, strong: 0, sn: 0, weak: 0, wn: 0, asked: 0, turned: 0, mine: 0, met: 0 };
  for (const a of cls) for (const b of cls) for (let i = 0; i < N; i++) {
    // the same two men for every player, so that what differs is the hands and nothing else
    const g1 = makeGladiator(BUDGET, { cls: a }), g2 = makeGladiator(BUDGET, { cls: b }), up = makeGladiator(Math.round(BUDGET * 1.35), { cls: b }), dn = makeGladiator(Math.round(BUDGET * 0.74), { cls: b });
    for (const kind of WHO) {
      const R = rows[kind]; for (const k in TALLY) TALLY[k] = 0;
      const B = run(clone(g1), clone(g2), kind);
      R.n++; R.time += B.time; if (B.winner === 0) { R.win++; R.by[a] = (R.by[a] || 0) + 1; }
      for (const k in TALLY) R[k] += TALLY[k];
      if (i % 2 === 0) { const S = run(clone(g1), clone(up), kind); R.sn++; if (S.winner === 0) R.strong++; }
      else { const S = run(clone(g1), clone(dn), kind); R.wn++; if (S.winner === 0) R.weak++; }
    }
  }
  const pc = (w, n) => (n ? Math.round(w / n * 1000) / 10 : 0).toFixed(1).padStart(5) + '%';
  console.log(`budget ${BUDGET}, ${N} fights a pairing (${rows[WHO[0]].n} even fights each)\n`);
  // turned: of the blows held over his man in the even fights, how many his dome turned; met: of his own blows held, how many the man's dome turned
  console.log('player   even    v better  v worse   time   turned    met   ' + cls.map(c => c.slice(0, 6).padEnd(7)).join(''));
  for (const kind of WHO) { const R = rows[kind]; console.log(kind.padEnd(8) + pc(R.win, R.n) + '   ' + pc(R.strong, R.sn) + '   ' + pc(R.weak, R.wn) + '  ' + (R.time / R.n).toFixed(1).padStart(5) + '  ' + pc(R.turned, R.asked) + ' ' + pc(R.met, R.mine) + '   ' + cls.map(c => pc(R.by[c] || 0, R.n / cls.length)).join(' ')); }
}).toString() + ')()', ctx);
