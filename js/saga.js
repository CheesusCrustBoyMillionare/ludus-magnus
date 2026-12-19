'use strict';
// The main story: what the uncle owed. Thirty-one years ago the old Emperor sent for the uncle's school, and on the
// morning of the final its champion, Brennus the Gaul, did not walk out. Rome never sent again, the school sank, and
// when the uncle (Mamercus) was burned, the only men at his pyre were the three he owed: the steward of Senator Aquila
// with the note of his debts, the master of the Grain Guild, who had fought for him, and Charun of the Sons of Dis.
// The story is told in four acts, one to each arena. Rules only: the record house shows where it stands (main.js).
//
// G.dynasty.saga  what the family has learned and decided, kept for an heir as the eagle's trail is:
//   ch     the last chapter told (0: none yet)
//   at     the week it was told
//   said   the answer given in each chapter, by its id
//   note   the uncle's note of debt: its sum, and whether it is owed, paid or voided
//   sword  where Brennus's wooden sword is: 'yard', 'man' (with the id of the man who has it) or 'sold'
//   clues  what has been found out besides, by name
//   told   what the record house shows, one line to a chapter: { ch, d, t }

// The sum Senator Aquila holds against the house, payable on the day the school is next summoned to Rome.
const SAGA_NOTE = 6000;
const newSaga = () => ({ ch: 0, at: 0, said: {}, note: { sum: SAGA_NOTE, state: 'owed' }, sword: null, clues: [], told: [] });
const sagaOf = () => G.dynasty.saga || (G.dynasty.saga = newSaga());
// The chapter told, its answer kept, and its line written in the record house.
function sagaTell(id, ch, answer, line) {
  const S = sagaOf();
  if (id === 'sagaPyre' && S.sword === 'sold') S.sword = 'yard';
  S.ch = ch; S.at = G.day; S.said[id] = answer;
  S.told.push({ ch, d: G.day, t: line });
  log(`What the uncle owed: ${line}`, 'gold');
}
// Who speaks in the story and is nobody else's: his name, the house whose colours he wears, and what is said of him
// under his face. (His face is in FOLK_SAGA, art.js.)
const SAGA_PEOPLE = {
  phileros: { name: 'Phileros', house: 'aquila', note: 'Steward to Senator Aquila' },
};
const sagaClue = k => { const S = sagaOf(); if (!S.clues.includes(k)) S.clues.push(k); };

// The chapters, in order. Each says when it may be told (when: the story as it stands, and the week), and is an event
// raised by sagaTick, never drawn by chance. Act I is the village pits; the acts after it wait for their arenas.
const SAGA = [
  { id: 'sagaScroll', when: S => S.ch === 0 && G.tally.wins + G.tally.losses > 0 },
  { id: 'sagaStrongbox', when: S => S.ch === 1 && G.day >= S.at + 3 },
  { id: 'sagaPyre', when: S => S.ch === 2 && G.day >= S.at + 4 && (G.patrons.guild >= 20 || G.day >= S.at + 26) },
];
// Called at the end of each week (endDay, sim.js): the next chapter, if its moment has come and the school is at home
// with nothing else waiting on it.
function sagaTick() {
  if (G.over || G.ruin || G.won || G.field || G.pendingEvent || isGamesDay()) return false;
  const S = sagaOf(), C = SAGA.find(c => c.when(S));
  if (!C) return false;
  raiseEvent(C.id, EVENTS[C.id].make());
  return true;
}
// The man of the school who stands highest, to be given something.
const sagaBest = () => G.roster.filter(g => !g.away).sort((a, b) => rating(b) - rating(a) || a.id - b.id)[0] || null;

addEvents({
  // ---- 1. the man with the scroll ----
  sagaScroll: { title: 'The man with the scroll', speaks: 'saga:phileros', can: () => true, make: () => ({}),
    text: () => `A neat man in a blue cloak is waiting at your gate, with a slave behind him holding a lamp in daylight. He bows exactly as low as he needs to. He is <b>Phileros</b>, steward to <b>Senator Marcus Aquila</b>, and you have seen him before: he was the man with the scroll at your uncle's pyre. "My master was sorry to hear of Mamercus. They had known each other for thirty years." He unrolls the scroll on your table. It is your uncle's last note of debt, written to the Senator and sealed by the Magistrate: <b class="num">${SAGA_NOTE.toLocaleString('en')}</b> denarii, <b>payable in full on the day this school is next summoned to Rome</b>. Until then it asks nothing, not even interest.`,
    opts: [
      { label: () => 'Put your mark beside your uncle\'s', run: () => {
        sagaTell('sagaScroll', 1, 'mark', 'Phileros, steward to Senator Aquila, brought my uncle\'s note of debt: 6,000 denarii, payable on the day this school is next summoned to Rome. I put my mark beside my uncle\'s.');
        return 'You sign it. Phileros dusts the ink with sand from a little box he has brought for the purpose, rolls the scroll up and takes it away with him. "My master is in no hurry," he says at the gate. "He never is."'; } },
      { label: () => 'Ask why a debt is written to fall due on such a day', run: () => {
        sagaClue('why');
        sagaTell('sagaScroll', 1, 'asked', 'Phileros brought my uncle\'s note of debt to Senator Aquila: 6,000 denarii, payable on the day this school is next summoned to Rome. I asked why it was written so. He said only that his master is a patient man.');
        return 'Phileros looks at you for a long moment, as if he is deciding how much you are worth. "My master is a patient man," he says. "Your uncle was summoned once. Perhaps my master thought it would not happen twice." He rolls up the scroll. On the way out he stops in the yard and looks at the old practice posts, and you have the feeling he has stood there before.'; } },
      { label: () => 'Show him the gate (feud with House Aquila +10)', run: () => {
        feud(houseOf('aquila'), 10);
        sagaTell('sagaScroll', 1, 'gate', 'Phileros, steward to Senator Aquila, brought my uncle\'s note of debt: 6,000 denarii, payable on the day this school is next summoned to Rome. I showed him the gate. The note stands all the same.');
        return 'You tell him to take his scroll and go. He does not argue. He rolls it up and bows again, no lower than before. "The Magistrate has sealed it," he says. "It will keep." House Aquila will remember the gate: their feud with you is 10 worse.'; } },
    ] },
  // ---- 2. the strongbox ----
  sagaStrongbox: { title: 'Your uncle\'s strongbox', can: () => true, make: () => ({}),
    text: () => `Clearing out the back room of the house, your men find your uncle's strongbox under a pile of old harness. There is no money in it. There is his ledger, thirty years of it, with every denarius written down in his small hand, except that the pages for one year have been cut out with a knife. There is a bone token from the old Emperor's Games, the kind that let a school's men in at the gate of the Great Arena. And at the bottom there is a wooden sword, the kind given to a gladiator when he is set free, never used. Someone has scratched a name into its grip: <b>BRENNUS</b>.`,
    opts: [
      { label: () => 'Hang the wooden sword in the yard (morale +4 for every man)', run: () => {
        const S = sagaOf(); S.sword = 'yard';
        G.roster.forEach(g => evMor(g, 4));
        sagaTell('sagaStrongbox', 2, 'yard', 'In my uncle\'s strongbox: his ledger with one year cut out of it, a token from the old Emperor\'s Games, and a wooden sword never given, with BRENNUS cut into the grip. It hangs in the yard now.');
        return 'You hang the wooden sword on the wall of the yard, where the men pass it every morning. Nobody knows who Brennus was, but the men decide he must have been somebody. Morale +4 for every man.'; } },
      { label: () => { const g = sagaBest(); return g ? `Give it to ${g.name} (morale, skill practice)` : 'Give it to your best man'; }, ok: () => !!sagaBest(), run: () => {
        const S = sagaOf(), g = sagaBest();
        S.sword = 'man'; S.swordMan = g.id;
        evMor(g, 15); addProg(g, 'skl', 2);
        sagaTell('sagaStrongbox', 2, 'man', `In my uncle's strongbox: his ledger with one year cut out of it, a token from the old Emperor's Games, and a wooden sword never given, with BRENNUS cut into the grip. I gave it to ${g.name}.`);
        return `You give the wooden sword to <b>${g.name}</b>. He turns it over, reads the name, and asks who Brennus was. You do not know. He trains with it all week instead of his own, and says it is better balanced. Morale +15, and skill practice.`; } },
      { label: () => 'Sell it to a dealer in old arena things (40 denarii)', run: () => {
        const S = sagaOf(); S.sword = 'sold';
        G.denarii += 40;
        sagaTell('sagaStrongbox', 2, 'sold', 'In my uncle\'s strongbox: his ledger with one year cut out of it, a token from the old Emperor\'s Games, and a wooden sword never given, with BRENNUS cut into the grip. I sold the sword.');
        return 'A dealer in the market gives you 40 denarii for it. He reads the name on the grip and raises his eyebrows, but says nothing. <b class="gold num">+40</b> denarii.'; } },
    ] },
  // ---- 3. who came to the pyre ----
  // (a sword that was sold is brought back, whatever the answer, and hangs in the yard)
  sagaPyre: { title: 'Who came to the pyre', speaks: 'patron:guild', can: () => true, make: () => ({}),
    text: () => {
      const S = sagaOf();
      return `In the court of the temple the master of the Grain Guild takes you by the arm and walks you out of earshot of the priests. He was the second man at your uncle's pyre. "I fought for Mamercus for nine years, and he gave me the wooden sword. Everything I have, I have because of that." ${S.sword === 'sold' ? 'He takes something wrapped in cloth from under his arm. It is the wooden sword with BRENNUS on the grip. "I bought it back from the dealer for four times what you were paid. Keep it this time."' : S.sword ? '"I hear you found Brennus\'s sword. Mamercus could never bring himself to give it away."' : ''} He lowers his voice. "Brennus was my brother of the sword. The record house will tell you he was taken ill the night before the Emperor's final, and died of a fever. He did not." Then he looks round at the priests, and at the men of the Senator's household waiting by the gate, and says no more. Half the grain in this town is Aquila's, and so is half the Guild's business.`;
    },
    opts: [
      { label: () => 'Press him for the rest (Guild favour -5)', run: () => {
        sagaClue('feast'); favor('guild', -5);
        sagaTell('sagaPyre', 3, 'pressed', 'The master of the Grain Guild fought for my uncle and was freed by him. He says Brennus was my uncle\'s champion, and did not die of a fever the night before the old Emperor\'s final. When I pressed him he let slip that there was a feast that night, given by a senator\'s son.');
        return 'You keep at him. At last, angrily, he says: "There was a feast that night, for the schools of the province. A senator\'s son paid for it. Brennus drank from his cup. Now let go of my arm." He walks away. Guild favour -5.'; } },
      { label: () => 'Let him be (Guild favour +5)', run: () => {
        favor('guild', 5);
        sagaTell('sagaPyre', 3, 'spared', 'The master of the Grain Guild fought for my uncle and was freed by him. He says Brennus was my uncle\'s champion, and did not die of a fever the night before the old Emperor\'s final. He would not say more where Aquila\'s men could see.');
        return '"Not here," you say, and he lets out his breath. "Not here," he agrees. "But when the school is known beyond the village, come and find me again." Guild favour +5.'; } },
      { label: () => 'Pay the clerk of the record house for the old copy (60 denarii)', ok: () => G.denarii >= 60, run: () => {
        G.denarii -= 60; sagaClue('charun');
        sagaTell('sagaPyre', 3, 'copy', 'My uncle\'s champion was Brennus the Gaul. The roll says he died of a fever the night before the old Emperor\'s final, but that year\'s entry has been scraped off and written again. The clerk\'s old copy says Brennus was carried out at dawn, and that the priest of Dis came for his body and was sent away.');
        return 'The master of the Guild will say no more, so you go to the record house. The entry for that year has been scraped off and written again in another hand. The old clerk finds you the copy he made at the time, for 60 denarii. It says that Brennus the Gaul was carried out of the school at dawn on the day of the final, and that <b>Charun, the priest of Dis</b>, came for the body and was sent away. It does not say who sent him. <b class="num">-60</b> denarii.'; } },
    ] },
}, { auto: true, saga: true });

// Where the story stands, for the record house: each chapter's line, oldest first, and what is waited for now.
function sagaJournal() {
  const S = sagaOf();
  if (!S.ch) return null;
  const next = S.ch === 1 ? 'Somewhere in the house there must be something of my uncle\'s that he did not sell.'
    : S.ch === 2 ? 'The master of the Grain Guild was at the pyre. He may know who Brennus was.'
    : 'The rest of it will have to wait until the school is known beyond the village pits.';
  return { lines: S.told.map(x => ({ d: x.d, t: x.t })), next, note: S.note };
}
