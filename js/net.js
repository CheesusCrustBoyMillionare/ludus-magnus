'use strict';
// A match between two players, each at his own game: a man of each school on the sand of the arena, blunted swords,
// each player fighting as his own man with his own hands. Nothing is won or lost by it: both men go out as copies of
// themselves, rested and whole, as they do to practice, and nothing done on the sand reaches either campaign.
//
// The two games are joined straight to each other (netInvite, netAnswer: a WebRTC channel, opened by two codes that
// the players pass each other by any means they like), and talk in lines of JSON (netSession). Neither game is the
// other's master. Each makes the same fight from the same dice (netDice: the fight's own, set as Math.random while it
// is made and while it steps) and steps it at the same rate, NET.TICK at a time (netMatch). What each player's hands do
// is sent to the other game and done in both on the same step, NET.LEAD steps after it was done, so that it has time to
// get there; a game that has not yet heard what the other's hands did on a step waits for it. So the two fights are the
// same fight. Every NET.CHECK steps each game sends what its fight has come to (netSum), and should the two ever differ
// the match is called off, as the two games no longer show the same thing.
//
// Both games must have the same rules for that (netRules: the fingerprints of the scripts that make a fight, which
// tools/stamp.js writes on the page), and the same men: each man goes as a house code of one man (houseCode in
// sim.js), and both games make both men out of the codes, the player's own as well as the other's.
const NET = { VERSION: 1, TICK: 1 / 60, LEAD: 8, CHECK: 60, WAIT: 15, PATH: 40 };

// Dice of the fight's own (sfc32): the same seed gives the same throws in every game. roll is what Math.random is
// while the fight is made and stepped (diced).
function netDice(seed) {
  const s = (Array.isArray(seed) ? seed : [seed]).map(v => v >>> 0);
  const D = { a: s[0] | 0, b: (s[1] === undefined ? 0x9e3779b9 : s[1]) | 0, c: (s[2] === undefined ? 0x243f6a88 : s[2]) | 0, d: (s[3] === undefined ? 1 : s[3]) | 0 };
  D.roll = () => {
    const t = (D.a + D.b | 0) + D.d | 0;
    D.d = D.d + 1 | 0; D.a = D.b ^ D.b >>> 9; D.b = D.c + (D.c << 3) | 0; D.c = D.c << 21 | D.c >>> 11; D.c = D.c + t | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 15; i++) D.roll();
  return D;
}
function diced(D, fn) {
  const was = Math.random;
  Math.random = D.roll;
  try { return fn(); } finally { Math.random = was; }
}
// Four words of dice for a new match: the inviting game throws them and sends them.
const netSeed = () => [0, 1, 2, 3].map(() => Math.floor(Math.random() * 4294967296));

// What the scripts that make a fight are, by the fingerprints the page carries for them: two games whose fingerprints
// differ do not make the same fight, and are not matched. Away from a page (the tests) there are none.
const NET_RULES = ['data', 'sim', 'combat', 'abilities', 'net'];
function netRules() {
  if (typeof document === 'undefined') return '';
  return NET_RULES.map(n => { const el = document.querySelector(`script[src^="js/${n}.js"]`), m = el && /\?v=([0-9a-f]+)/.exec(el.getAttribute('src')); return m ? m[1] : '?'; }).join('.');
}

// One man as a code, and back: the code of a house of one man (houseCode), read as any house code is read (readHouseCode,
// which trusts nothing in it). Reading it numbers him in the campaign, which a match does not touch: the number is put back.
const netManCode = g => houseCode([g]);
function netReadMan(code) {
  const id = G.nextId;
  try { const r = typeof code === 'string' && code.length <= 4000 ? readHouseCode(code) : null; return r && r.ok && r.house.men.length === 1 ? r.house.men[0] : null; } finally { G.nextId = id; }
}

// What a player's hands may be told to do (as combat.js hears it: duoHear), each made safe to do: the other game may
// say anything at all. Nothing is let through that is not a hand's.
const netNum = (v, a, b) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : 0);
const NET_HANDS = {
  handDown: a => (a[0] === 'strike' ? ['strike'] : a[0] === 'cast' ? ['cast', whole(a[1], 0, 4)] : null),
  handUp: a => [a[0] === 'strike' ? 'strike' : null],
  handMove: a => [netNum(a[0], -1, 1), netNum(a[1], -1, 1)],
  handAim: a => [a[0] === null || a[0] === undefined ? null : netNum(a[0], -720, 720), !!a[1],
    Array.isArray(a[2]) ? a[2].slice(0, NET.PATH).filter(p => Array.isArray(p)).map(p => [netNum(p[0], -2, 2), netNum(p[1], -2, 2)]) : null],
  faceNext: a => [a[0] < 0 ? -1 : 1],
};
function netHand(what, a) {
  const clean = typeof what === 'string' && Object.prototype.hasOwnProperty.call(NET_HANDS, what) && Array.isArray(a) ? NET_HANDS[what](a) : null;
  return clean ? [what, clean] : null;
}

// The match: the fight both games step (o.side: which of the two this game's player is, 0 for the one who invited;
// o.men: the two men, made out of their codes; o.names: the two houses; o.seed: the dice; o.send: how a line goes to the
// other game). M.ops holds what each side's hands did, by the step it is to be done on; M.sent is the last step this
// game has said all its own for, and M.heard the last the other game has.
function netMatch(o) {
  const D = netDice(o.seed);
  const men = o.men.map((g, i) => Object.assign(JSON.parse(JSON.stringify(g)), { id: i + 1 }));      // (numbered alike in both games: a man's number says which of his blows comes first)
  const B = diced(D, () => createBattle([men[0]], [men[1]], { duo: { side: o.side }, blunt: true, mercy: [0, 0], tier: 0, calm: true, names: o.names }));
  B.cutins = true;
  const M = { B, D, side: o.side, tick: 0, acc: 0, mine: [], ops: {}, sent: NET.LEAD - 1, heard: NET.LEAD - 1, sums: [{}, {}], waited: 0, off: null, send: o.send, last: {} };
  B.duo.hold = (what, a) => { netKeep(M, what, a); return true; };
  return M;
}
// A thing the player's own hands did: kept to go out with the next step this game says it is done with. The same
// thing said again (his keys held as they were) is not said twice.
function netKeep(M, what, a) {
  const op = netHand(what, a);
  if (!op) return;
  const said = JSON.stringify(op[1]);
  if ((what === 'handMove' || what === 'handAim') && M.last[what] === said) return;
  M.last[what] = said;
  M.mine.push(JSON.parse(JSON.stringify(op)));      // (as the other game will have it, having read it out of a line)
}
function netOps(M, side, at, list) {
  const at0 = M.ops[at] || (M.ops[at] = [[], []]);
  for (const x of Array.isArray(list) ? list.slice(0, 200) : []) { const op = Array.isArray(x) ? netHand(x[0], x[1]) : null; if (op) at0[side].push(op); }
}
// What the fight has come to, as a short word: the time, the dice and every man where he stands, as he stands.
function netSum(M) {
  const B = M.B, D = M.D;
  let s = [B.time, B.over ? 1 : 0, B.winner, D.a, D.b, D.c, D.d].join();
  for (const f of B.fighters) s += '|' + [f.x, f.y, f.hp, f.charge, f.cd, f.state, f.stun, f.fate].join();
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
function netCheck(M, t) {
  const a = M.sums[0][t], b = M.sums[1][t];
  if (a === undefined || b === undefined) return;
  if (a !== b && !M.off) M.off = 'step';
  delete M.sums[0][t]; delete M.sums[1][t];
}
// One step of the fight, the same in both games: what the two players' hands did on it (the one who invited first), and the step.
function netTick(M) {
  const t = M.tick, ops = M.ops[t], B = M.B;
  delete M.ops[t];
  diced(M.D, () => {
    if (ops) for (const side of [0, 1]) for (const op of ops[side]) duoHear(B, side, op[0], op[1]);
    stepBattle(B, NET.TICK);
  });
  M.tick++;
  if (M.tick % NET.CHECK === 0) { const h = netSum(M); M.sums[M.side][M.tick] = h; M.send({ k: 'sum', t: M.tick, h }); netCheck(M, M.tick); }
}
// A frame of this game's (dt seconds of it): what the player's hands did since the last goes out for the step NET.LEAD
// on, and the fight is stepped as far as the time and the other game's hands allow. Waiting on the other game for
// longer than NET.WAIT seconds, the match is off.
function netFrame(M, dt) {
  if (M.off) return;
  const at = M.tick + NET.LEAD;
  if (at > M.sent) { const ops = M.mine.splice(0); netOps(M, M.side, at, ops); M.send({ k: 'in', to: at, o: ops }); M.sent = at; }
  M.acc = Math.min(M.acc + dt, NET.TICK * 8);
  for (let n = 0; n < 8 && M.acc >= NET.TICK && M.tick <= M.heard && M.tick <= M.sent; n++) { netTick(M); M.acc -= NET.TICK; }
  M.waited = M.tick > M.heard ? M.waited + dt : 0;
  if (M.waited > NET.WAIT) M.off = 'gone';
}
// A line from the other game, in the middle of a fight.
function netHear(M, msg) {
  const other = 1 - M.side;
  if (msg.k === 'in') {
    const to = whole(msg.to, 0, 1e9);
    if (to <= M.heard) return;
    netOps(M, other, to, msg.o); M.heard = to;
  } else if (msg.k === 'sum' && typeof msg.h === 'string') { const t = whole(msg.t, 0, 1e9); M.sums[other][t] = msg.h.slice(0, 16); netCheck(M, t); }
}
// The fight is done with, in both games alike: the gate has shut behind the last man.
const netDone = M => M.B.over && M.B.outro > M.B.outroEnd;

// ---------- the two players ----------
// What a match is between the two games, from the first line to the last (S.stage):
//   'hello'   the line is open: each game says what it is ({ k: 'hello', v, rules, house }), and a game unlike this one is refused
//   'lobby'   each player chooses his man ({ k: 'man', code }) and says he is ready ({ k: 'ready', on }); with both
//             ready, the game that invited throws the dice ({ k: 'go', seed }) and both go out onto the sand
//   'fight'   the match (netMatch): what the hands did ({ k: 'in' }) and what the fight has come to ({ k: 'sum' })
//   'after'   the fight is done; either may ask for another ({ k: 'again' }), which takes both back to the lobby
//   'gone'    the other game has gone, or was refused (S.why says which)
// S.told is called whenever anything changes, for the screen to be drawn again.
function netSession(link, host) {
  const S = { link, host, side: host ? 0 : 1, open: false, stage: 'hello', why: '', me: { g: null, code: '', ready: false }, them: { house: '', g: null, code: '', ready: false }, match: null, won: [0, 0], told: () => {} };
  const send = o => { try { link.send(JSON.stringify(o)); } catch (e) { /* the line has gone: link.closed says so */ } };
  S.send = send;
  S.gone = why => { if (S.stage === 'gone') return; S.stage = 'gone'; S.why = why; if (S.match && !S.match.off) S.match.off = 'gone'; S.told(); };
  link.closed = () => S.gone('closed');
  link.heard = line => {
    let msg = null;
    try { msg = typeof line === 'string' && line.length < 64000 ? JSON.parse(line) : null; } catch (e) { msg = null; }
    if (!msg || typeof msg !== 'object') return;
    if (S.stage === 'fight' && S.match && (msg.k === 'in' || msg.k === 'sum')) return netHear(S.match, msg);
    if (msg.k === 'bye') return S.gone('left');
    if (msg.k === 'hello') {
      if (msg.v !== NET.VERSION || msg.rules !== netRules()) { send({ k: 'bye' }); return S.gone('version'); }
      S.them.house = cleanName(msg.house, VISIT.NAME) || $t('sim.houseName.a_distant_ludus');
      if (S.stage === 'hello') S.stage = 'lobby';
    } else if (msg.k === 'man') {
      const g = netReadMan(msg.code);
      S.them.g = g; S.them.code = g ? msg.code : ''; S.them.ready = false;
    } else if (msg.k === 'ready') S.them.ready = !!msg.on && !!S.them.g;
    else if (msg.k === 'go' && !S.host && S.stage === 'lobby' && Array.isArray(msg.seed)) netGo(S, msg.seed.slice(0, 4).map(v => whole(v, 0, 4294967295)));
    else if (msg.k === 'again' && S.stage === 'after') netAgain(S, false);
    netReady(S);
    S.told();
  };
  link.opened = () => { S.open = true; send({ k: 'hello', v: NET.VERSION, rules: netRules(), house: houseName() }); S.told(); };
  return S;
}
// The player brings this man of his to the match (a man of the school who is home and no beast), or nobody.
function netChoose(S, g) {
  if (S.stage !== 'lobby') return false;
  S.me.g = g || null; S.me.code = g ? netManCode(g) : ''; S.me.ready = false;
  S.send({ k: 'man', code: S.me.code }); S.send({ k: 'ready', on: false });
  S.told();
  return true;
}
function netSetReady(S, on) {
  if (S.stage !== 'lobby' || !S.me.g) return false;
  S.me.ready = !!on;
  S.send({ k: 'ready', on: S.me.ready });
  netReady(S);
  S.told();
  return true;
}
// Both ready, each with a man: the game that invited throws the dice and both go out.
function netReady(S) {
  if (!S.host || S.stage !== 'lobby' || !S.me.ready || !S.them.ready || !S.me.g || !S.them.g) return;
  const seed = netSeed();
  S.send({ k: 'go', seed });
  netGo(S, seed);
}
function netGo(S, seed) {
  const codes = S.host ? [S.me.code, S.them.code] : [S.them.code, S.me.code], men = codes.map(netReadMan);
  if (!men[0] || !men[1]) return;
  const houses = S.host ? [houseName(), S.them.house] : [S.them.house, houseName()];
  S.match = netMatch({ side: S.side, seed, men, names: houses, send: S.send });
  S.stage = 'fight';
  S.told();
}
// The fight is over: the score is kept for as long as the two are joined.
function netOver(S) {
  if (S.stage !== 'fight' || !S.match) return;
  const B = S.match.B;
  if (!S.match.off && B.over) S.won[B.winner === S.side ? 0 : 1]++;
  S.stage = S.match.off === 'gone' ? 'gone' : 'after';
  if (S.match.off === 'step') S.why = 'step';
  if (S.match.off === 'gone' && !S.why) { S.why = 'closed'; S.send({ k: 'bye' }); try { S.link.close(); } catch (e) { /* already shut */ } }      // (waited on too long: the line is given up)
  S.told();
}
// Another bout: back to the lobby, each with the man he had, neither ready.
function netAgain(S, ask) {
  if (S.stage !== 'after') return false;
  if (ask) S.send({ k: 'again' });
  S.stage = 'lobby'; S.match = null; S.me.ready = false; S.them.ready = false;
  S.told();
  return true;
}
function netLeave(S) {
  if (!S) return;
  S.send({ k: 'bye' });
  S.stage = 'gone'; S.why = 'left';
  try { S.link.close(); } catch (e) { /* already shut */ }
}

// ---------- the line between the two games ----------
// A WebRTC channel, opened by two codes: the invitation (made by the game that invites: netInvite) and the answer
// (made from it by the game that is invited: netAnswer), each what that game says of where it can be reached. The
// players pass them to each other by any means they like; once the invitation has had its answer the two games talk
// straight to each other. A public STUN server tells each game how it is seen from outside its own network. There
// is no relay: a few networks will not let two games meet like this at all, and then the line is never opened.
// A code is 'LMM1.', the description in the web-safe base64 with the two bytes that catch a damaged one (codeSum,
// as the house codes have them), and a full stop.
const NET_ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
function netCode(kind, sdp) { const by = textBytes(JSON.stringify({ t: kind, s: sdp })); return 'LMM1.' + packBytes(by.concat(codeSum(by))) + '.'; }
// A pasted code back into what it says, if it is a code of that kind ('o' an invitation, 'a' an answer): or null.
function readNetCode(text, kind) {
  const m = /LMM1\.([A-Za-z0-9_\-\s]+)\./.exec(typeof text === 'string' ? text.slice(0, 20000) : '');
  const by = m ? unpackBytes(m[1].replace(/\s+/g, '')) : null;
  if (!by || by.length < 3) return null;
  const body = by.slice(0, -2), sum = codeSum(body);
  if (sum[0] !== by[by.length - 2] || sum[1] !== by[by.length - 1]) return null;
  let o = null;
  try { o = JSON.parse(bytesText(body) || 'null'); } catch (e) { return null; }
  return o && o.t === kind && typeof o.s === 'string' && /^v=0/.test(o.s) ? o.s : null;
}
// The line as the rest of this file has it: send a line, close it, and what it calls (opened, heard, closed).
function rtcLink(pc) {
  const L = { pc, ch: null, opened: () => {}, heard: () => {}, closed: () => {}, shut: false };
  L.hold = ch => {
    L.ch = ch;
    ch.onopen = () => L.opened();
    ch.onmessage = e => L.heard(e.data);
    ch.onclose = () => { if (!L.shut) { L.shut = true; L.closed(); } };
  };
  L.send = s => { if (L.ch && L.ch.readyState === 'open') L.ch.send(s); };
  L.close = () => { L.shut = true; try { if (L.ch) L.ch.close(); pc.close(); } catch (e) { /* already shut */ } };
  pc.onconnectionstatechange = () => { if ((pc.connectionState === 'failed' || pc.connectionState === 'closed') && !L.shut) { L.shut = true; L.closed(); } };
  return L;
}
// The description once every way of reaching this game has been found (or after four seconds, with those found by then).
async function rtcGathered(pc) {
  if (pc.iceGatheringState !== 'complete') await new Promise(done => { const t = setTimeout(done, 4000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } }); });
  return pc.localDescription.sdp;
}
// The game that invites: its line, its invitation, and what it does with the answer (true if the answer was one).
async function netInvite() {
  const pc = new RTCPeerConnection({ iceServers: NET_ICE }), L = rtcLink(pc);
  L.hold(pc.createDataChannel('match', { ordered: true }));
  await pc.setLocalDescription(await pc.createOffer());
  const code = netCode('o', await rtcGathered(pc));
  return { link: L, code, answer: async text => { const sdp = readNetCode(text, 'a'); if (!sdp) return false; await pc.setRemoteDescription({ type: 'answer', sdp }); return true; } };
}
// The game that is invited: its line and its answer, or null if that was no invitation.
async function netAnswer(text) {
  const sdp = readNetCode(text, 'o');
  if (!sdp) return null;
  const pc = new RTCPeerConnection({ iceServers: NET_ICE }), L = rtcLink(pc);
  pc.ondatachannel = e => L.hold(e.channel);
  await pc.setRemoteDescription({ type: 'offer', sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  return { link: L, code: netCode('a', await rtcGathered(pc)) };
}
