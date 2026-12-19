'use strict';
// The main story: what the uncle owed. Thirty-one years ago the old Emperor sent for the uncle's school, and on the
// morning of the final its champion, Brennus the Gaul, did not walk out. Rome never sent again, the school sank, and
// when the uncle (Mamercus) was burned, the only men at his pyre were the three he owed: the steward of Senator Aquila
// with the note of his debts, the master of the Grain Guild, who had fought for him, and Charun of the Sons of Dis.
// The story is told in four acts, one to each arena. Rules only: the record house shows where it stands (main.js).
//
// G.dynasty.saga  what the family has learned and decided, kept for an heir as the eagle's trail is:
//   ch     how far it has been told (0: nothing yet): the number of the last chapter, and 7 once the Senator's money,
//          the second half of the sixth, has been answered
//   at     the week it was told
//   said   the answer given in each chapter, by its id
//   note   the uncle's note of debt: its sum, and whether it is owed, paid or voided
//   sword  where Brennus's wooden sword is: 'yard', 'man' (with the id of the man who has it) or 'sold'
//   clues  what has been found out besides, by name
//   told   what the record house shows, one line to each answer: { ch, d, t }
//   brennus  'home' once Brennus has come home to the school (murmillones train faster: trainRate, sim.js)
//   bought   the Senator's money was taken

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
  // Act II, once the school's fame has opened the provincial arena: Charun at the tavern sends the school to the white
  // temple, where Brennus is (a story of the place, TALES.brennus, open while the chapter stands at 4); then the feast,
  // and the Senator's money.
  { id: 'sagaDis', when: S => S.ch === 3 && tier() >= 1 && G.day >= S.at + 2 },
  { id: 'sagaFeast', when: S => S.ch === 5 && G.day >= S.at + 2 },
  { id: 'sagaBribe', when: S => S.ch === 6 && G.day >= S.at + 1 },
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
  // ---- 4. what the god below was owed ----
  sagaDis: { title: 'What the god below was owed', speaks: 'house:dis', can: () => true, make: () => ({}),
    text: () => `The tavern goes quiet when <b>Charun</b> comes in, as it always does. The priest of the Sons of Dis sits down across from you without being asked, and the ash round his eyes makes them look very pale. He was the third man at your uncle's pyre. "Mamercus promised the god below the body of his champion," he says. "It is the custom, for a man who dies the night before his greatest fight. I went to fetch Brennus at dawn, thirty-one years ago, and the women of the Temple of Nemesis had taken him before I came. The god is still owed." He folds his hands. "Your school is known now beyond the village pits. What will you give me for the rest of the story?"`,
    opts: [
      { label: () => 'Let the Sons of Dis call you out at the games (feud with them, at least 45)', run: () => {
        const H = houseOf('dis'); H.grudge = Math.max(H.grudge, 45);
        sagaSent('sand');
        return `"The sand, then," says Charun, and he almost smiles. "The god likes that better than money." His best man will call out yours at the next games. Then he tells you the rest: <b>Brennus did not die.</b> The women of Nemesis carried him out of the school alive, and he is at the <b>white temple</b> in the Quarry Hills to this day. <span class="gold">The white temple is marked on your map.</span>`; } },
      { label: () => 'Pay the god below 200 denarii', ok: () => G.denarii >= 200, run: () => {
        G.denarii -= 200; sagaSent('paid');
        return `You count out the coins. Charun sweeps them into his sleeve without looking at them. "Brennus did not die," he says. "The women of Nemesis carried him out alive, and the goddess has kept him ever since, at the <b>white temple</b> in the Quarry Hills. Go and look at what Mamercus owed me." <b class="num">-200</b> denarii. <span class="gold">The white temple is marked on your map.</span>`; } },
      { label: () => 'Ask the priestess of Nemesis instead (Temple favour +3)', run: () => {
        favor('temple', 3); sagaSent('temple');
        return `You leave Charun at his table and go up to the Temple of Nemesis. The priestess listens without lifting her veil. "Yes," she says at last. "We took him. He was not dead, and the god below does not get the living. He is at our <b>white temple</b> in the Quarry Hills. Go and see him, if you must. Do not expect him to know you." Temple favour +3. <span class="gold">The white temple is marked on your map.</span>`; } },
    ] },
  // ---- 6. the feast ----
  sagaFeast: { title: 'The feast before the final', speaks: 'patron:guild', can: () => true, make: () => ({}),
    text: () => {
      const S = sagaOf(), seen = S.said.sagaTemple === 'home' ? 'You brought Brennus home. I went to your yard and saw him, and he knew my step before I spoke.' : 'You have been to the white temple. I have known for thirty years that he was there, and I never once went.';
      return `The master of the Grain Guild sends for you, and this time he meets you in his own counting house with the door shut. "${seen} So I owe you the rest." He tells it plainly. The night before the old Emperor's final, the young <b>Marcus Aquila</b>, the Senator's son as he was then, gave a feast for the schools of the province. His family's men were the Emperor's champions, and he had wagered a fortune on them through the Guild's own bookmakers. "His house physician poured for Brennus himself. A Greek called <b>Glycon</b>. Brennus was carried out at dawn. Glycon left the province that same month, and nobody has seen him since."`;
    },
    opts: [
      { label: () => 'Ask where Glycon went', run: () => {
        sagaClue('blackmere');
        sagaTell('sagaFeast', 6, 'where', 'The night before the final, young Marcus Aquila gave a feast and wagered a fortune on the Emperor\'s men. His physician Glycon poured for Brennus himself, then left the province. The Guild master has heard that a Greek physician lives out past the causeway in Blackmere.');
        return '"Nobody has seen him," he says again. Then, more quietly: "But the eel-men who come in from Blackmere say there is a Greek past the causeway who sets their bones and will not give his name." He looks at you. "I did not tell you that."'; } },
      { label: () => 'Ask why he kept quiet for thirty years (Guild favour +3)', run: () => {
        favor('guild', 3);
        sagaTell('sagaFeast', 6, 'why', 'The night before the final, young Marcus Aquila gave a feast and wagered a fortune on the Emperor\'s men. His physician Glycon poured for Brennus himself, then left the province. The Guild master kept quiet for thirty years because half the grain he sells is Aquila\'s.');
        return '"Because half the grain I sell comes off Aquila land," he says, "and I have three hundred families who eat because I sell it. Mamercus understood that. He never once asked me to speak." He pours two cups of wine and pushes one across to you. Guild favour +3.'; } },
      { label: () => 'Ask him to say it before the Magistrate (Guild favour -3)', run: () => {
        favor('guild', -3); sagaClue('witness');
        sagaTell('sagaFeast', 6, 'magistrate', 'The night before the final, young Marcus Aquila gave a feast and wagered a fortune on the Emperor\'s men. His physician Glycon poured for Brennus himself, then left the province. The Guild master will not say it before the Magistrate. The Magistrate will want proof, not memories.');
        return '"Before the Magistrate?" He laughs, without any pleasure. "An old freedman\'s memory of a feast, against a senator. He would thank me for my trouble and fine me for slander. If you want the Magistrate, bring him something he can hold in his hand." Guild favour -3.'; } },
    ] },
  // ---- 6, its second half: the Senator's money ----
  sagaBribe: { title: 'A gift from the Senator', speaks: 'saga:phileros', can: () => true, make: () => ({}),
    text: () => `Phileros is at your gate again, in the same blue cloak, with two slaves behind him this time and a strongbox between them. He does not unroll anything. "My master hears that you have been asking about old men," he says pleasantly. "Old men should be let rest. He sends you <b class="num">1,000</b> denarii, as a friend of the house, and asks nothing for it." He waits. "Nothing at all."`,
    opts: [
      { label: () => 'Take the money (1,000 denarii; feud with House Aquila -10)', run: () => {
        const S = sagaOf(); S.bought = true; G.denarii += 1000; feud(houseOf('aquila'), -10);
        sagaTell('sagaBribe', 7, 'took', 'Phileros brought 1,000 denarii from Senator Aquila, to let old men rest. I took it. He thinks I can be bought.');
        return 'The slaves set the strongbox down in your yard and go. Phileros bows a little lower than he did the first time. "My master will be pleased," he says. <b class="gold num">+1,000</b> denarii. House Aquila thinks the better of you: feud -10.'; } },
      { label: () => 'Refuse it', run: () => {
        sagaTell('sagaBribe', 7, 'refused', 'Phileros brought 1,000 denarii from Senator Aquila, to let old men rest. I sent it back.');
        return 'You tell him the school is not short of money. He does not believe you, and does not argue. The slaves pick the strongbox up again. "My master will be sorry," says Phileros. It does not sound like a threat. It sounds like a man writing something down.'; } },
      { label: () => 'Refuse it in the forum, where everyone can hear (fame +15; feud with House Aquila +20)', run: () => {
        G.fame += 15; feud(houseOf('aquila'), 20);
        sagaTell('sagaBribe', 7, 'forum', 'Phileros brought 1,000 denarii from Senator Aquila, to let old men rest. I sent it back across the forum, in front of half the town.');
        return 'You walk Phileros and his strongbox down to the forum, and there, in front of the money-changers and half the town, you thank the Senator for his kindness and send it back. By evening everybody knows that Aquila tried to buy your school and could not. Fame +15. House Aquila will not forget it: feud +20.'; } },
    ] },
}, { auto: true, saga: true });

// Chapter 4 told: the white temple is marked, and the story of the place there stands open.
function sagaSent(answer) {
  sagaTell('sagaDis', 4, answer, answer === 'temple' ? 'The priestess of Nemesis says her temple took Brennus out of the school alive, thirty-one years ago. He is at the white temple in the Quarry Hills.' : 'Charun, priest of Dis, came for Brennus\'s body at dawn and found the women of Nemesis had taken him. Brennus did not die. He is at the white temple in the Quarry Hills.');
  if (typeof wildMark === 'function') wildMark('t_brennus', 'tale');
}

// ---- 5. the white temple: a story of the place, open only while the main story stands at its fourth chapter ----
// (saga: the chapter it stands open at, so that taleSites (wilds.js) shows it then and at no other time.)
TALES.brennus = { name: 'The man on the temple steps', saga: 4,
  lore: { vigil: { 'The white temple': 'Brennus still sweeps the steps. He knows the tread of your men now, and stops sweeping when they come.' },
    home: { 'The white temple': 'Somebody else sweeps the steps now. The priest asks after Brennus every time.' },
    asked: { 'The white temple': 'Brennus sweeps the steps, and waits for his name to be written back where it was scraped away.' } },
  steps: [
    { mark: 'The white temple', who: 'An old man sweeping the steps', title: 'The man on the temple steps',
      text: () => `An old man in the grey of the temple's servants is sweeping the steps, slowly, feeling for each one with his foot. One of his eyes is white. On his forearm is the brand of a gladiator school, and it is your uncle's mark. The priest says he was carried in by the women of Nemesis thirty-one years ago, and has never spoken since. When you say the name <b>Brennus</b>, the old man stops sweeping. He kneels, and with one finger he draws in the dust of the step: a cup, and over it a bird with its wings spread. An eagle.`,
      opts: [
        { label: () => 'Keep a week\'s vigil with him at the altar (tiring; Temple favour +8)', go: 'end', run: t => {
          t.end = 'vigil'; taleTire(8); favor('temple', 8); sagaClue('cup');
          sagaTell('sagaTemple', 5, 'vigil', 'Brennus is alive, half-blind and silent, at the white temple. When I said his name he drew a cup in the dust, and an eagle over it. My men kept a week\'s vigil with him at the altar.');
          return 'Your men sit with him before the altar for a week, and the priests let them. Brennus does not speak, but on the last night he puts his hand on the shoulder of each man in turn, as a doctore does before a fight. Your men are tired, and very quiet on the road home. Temple favour +8.'; } },
        { label: () => 'Ask him to come home to the school (Temple favour 30)', ok: () => G.patrons.temple >= 30, go: 'end', run: t => {
          t.end = 'home'; const S = sagaOf(); S.brennus = 'home';
          sagaTell('sagaTemple', 5, 'home', 'Brennus is alive, half-blind and silent, at the white temple. When I said his name he drew a cup in the dust, and an eagle over it. The temple let him come home with us, and he sits in the yard and watches the murmillones train.');
          return 'The priest asks the goddess, and the goddess, it seems, agrees. Brennus walks home with your men, a hand on the shoulder of whoever is beside him. In the yard he sits by the practice posts and listens. He fought as a murmillo, and when a man with a big shield gets his feet wrong, Brennus taps his stick on the ground until he gets them right. <b>Your murmillones train 10% faster while he is in the school.</b>'; } },
        { label: () => 'Ask the priest what the goddess wants', go: 'end', run: t => {
          t.end = 'asked'; sagaClue('name');
          sagaTell('sagaTemple', 5, 'asked', 'Brennus is alive, half-blind and silent, at the white temple. When I said his name he drew a cup in the dust, and an eagle over it. The priest says the goddess wants his name written back where it was scraped away.');
          return '"Nemesis keeps accounts," the priest says. "She took him because the account was wrong. She will give him back when it is right: when his name is written back in the roll, where it was scraped away." He goes back to his altar. Brennus goes back to his sweeping.'; } },
      ] },
  ] };

// Where the story stands, for the record house: each chapter's line, oldest first, and what is waited for now.
function sagaJournal() {
  const S = sagaOf();
  if (!S.ch) return null;
  const next = S.ch === 1 ? 'Somewhere in the house there must be something of my uncle\'s that he did not sell.'
    : S.ch === 2 ? 'The master of the Grain Guild was at the pyre. He may know who Brennus was.'
    : S.ch === 3 ? 'The rest of it will have to wait until the school is known beyond the village pits.'
    : S.ch === 4 ? 'Brennus is at the white temple in the Quarry Hills. The school must march there.'
    : S.ch === 5 ? 'The master of the Grain Guild said he owed me the rest. He will send for me.'
    : S.ch === 6 ? 'Aquila will have heard by now that I have been asking.'
    : 'To take this to the Magistrate I need proof he can hold in his hand. That will have to wait until the school is known in the city.';
  return { lines: S.told.map(x => ({ d: x.d, t: x.t })), next, note: S.note };
}
