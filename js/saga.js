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
//   hid      the eel-men were paid to hide Glycon until the school came
//   glycon   'found' (the school has him) or 'taken' (it left him to Aquila's men)
//   witness  where Glycon is kept, the living half of the proof: 'school' (he is the medicus), 'temple' or 'guild'
//   writ     the written half: 'tablets' (Glycon's account beside the Guild's copy of the wager tablets), 'account'
//            (the account alone) or 'burned'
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
// Who speaks in the story and is nobody else's: his name, the house whose colours he wears (or his own, col and colD), and what is said of him
// under his face. (His face is in FOLK_SAGA, art.js.)
const SAGA_PEOPLE = {
  phileros: { name: 'Phileros', house: 'aquila', note: 'Steward to Senator Aquila' },
  glycon: { name: 'Glycon', col: '#7d8a6a', colD: '#4e5a40', note: 'Physician, once of House Aquila' },      // (nobody's man now: the colours are his own)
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
  // Act III, once the school is known in the city: word of Glycon from the Blackmere, and the school goes for him (a
  // story of the place at the causeway, TALES.glycon, open while the chapter stands at 8); where Glycon is kept; the
  // cellar under the fallen colossus (a place with a way through it, open while the chapter stands at 10); and what is
  // done with the account found there. Aquila's men come for the school all the while (sagaPress).
  { id: 'sagaMarsh', when: S => S.ch === 7 && tier() >= 2 && G.day >= S.at + 2 },
  { id: 'sagaGlycon', when: S => S.ch === 9 && G.day >= S.at + 1 },
  { id: 'sagaAccount', when: S => S.ch === 11 && G.day >= S.at + 1 },
];
// Called at the end of each week (endDay, sim.js): the next chapter, if its moment has come and the school is at home
// with nothing else waiting on it.
function sagaTick() {
  if (G.over || G.ruin || G.won || G.field || G.pendingEvent || isGamesDay()) return false;
  const S = sagaOf(), C = SAGA.find(c => c.when(S));
  if (!C) return sagaPressing(S) && chance(SAGA_PRESS_ODDS) && sagaPress();
  raiseEvent(C.id, EVENTS[C.id].make());
  return true;
}
// ---- 7. Aquila moves ----
// While the third act lasts (and from the Senator's money on, if it was sent back), the Senator's men come for the
// school now and then as a rival house's do, and in his house's colours: a spy, lies in the taverns, poison, fire.
// They are the events a feud brings (sim.js), raised for House Aquila whatever the feuds stand at.
const SAGA_PRESS = ['spy', 'slander', 'poison', 'arson'], SAGA_PRESS_ODDS = 0.05;
const sagaPressing = S => S.note.state === 'owed' && (S.ch >= 8 ? S.ch < 12 : S.ch === 7 && S.said.sagaBribe !== 'took');
function sagaPress() {
  const ids = SAGA_PRESS.filter(id => EVENTS[id] && ((id !== 'spy' && id !== 'poison') || fit().length > 0));
  if (!ids.length) return false;
  const id = pick(ids);
  raiseEvent(id, Object.assign(EVENTS[id].make(), { h: 'aquila' }));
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

// ---- 8. the man in the marsh ----
// The Senator's hired men at the causeway: a leader of a grade above the country there, and his men (fewer if the
// school paid the eel-boy to hide Glycon until it came).
const glyconTier = id => clamp(taleTier(id) + 1, 2, 5);
const glyconFoes = id => { const t = glyconTier(id); return [questBoss(t, 'Vettius', { boost: 2 })].concat(wildMen(t, Math.max(1, wildCount(t) - (sagaOf().hid ? 3 : 2)))); };
// Glycon is with the school, or Aquila's men have him: the chapter is told, and what comes next is marked.
function glyconOut(end, line) {
  const S = sagaOf(); S.glycon = end === 'left' ? 'taken' : 'found';
  sagaTell('sagaCauseway', end === 'left' ? 10 : 9, end, line);
  if (end === 'left' && typeof wildMark === 'function') wildMark('vault', 'tale');
}
TALES.glycon = { name: 'The man in the marsh', saga: 8,
  lore: { saved: { 'The causeway': 'There is a hurdle nailed across the door of the Greek\'s hut. The eel-men leave it shut, and talk about the fight.' },
    bought: { 'The causeway': 'The Greek\'s hut stands empty. The eel-men say the men in blue went home richer than they came.' },
    left: { 'The causeway': 'The Greek\'s hut has been burned to the piles. Nobody on the causeway will say who did it.' } },
  steps: [
    { mark: 'The causeway', danger: true, who: 'A Greek, and the men who have come for him', title: 'The man in the marsh',
      text: (t, id, c) => `Past the last stone of the causeway there is a hut on piles, and an old Greek in a physician's cloak is being dragged out of it by two men in blue. Six more stand on the causeway, and their leader, a scarred man called <b>Vettius</b>, has a writ with Senator Aquila's seal. The Greek sees you and stops struggling. "You are the old school," he says. "I am <b>Glycon</b>. I poured the cup." <span class="bad">${skulls(glyconTier(id))}</span>${sizeUp(c, () => glyconFoes(id))}`,
      opts: [
        { label: () => 'Fight them for him', ok: canFightNow, go: 'end', run: (t, id) => wildFight('Aquila\'s men at the causeway', glyconFoes(id), 'camp', 'tale', { tier: glyconTier(id), day: true }),
          won: t => { t.end = 'saved'; glyconOut('saved', 'Aquila\'s men came for the Greek past the causeway on the same day as we did. We fought them for him. He is Glycon, who was physician to House Aquila, and he says he poured the cup.');
            return 'Vettius goes into the marsh with his writ, and does not come up. The rest run for the causeway. Glycon picks up his bag of instruments, looks at your men, and starts to bind their cuts without being asked. He will come with you.'; },
          lost: t => { t.wait = G.day + 6; return '<span class="dim">Aquila\'s men drive you back onto the causeway. In the confusion Glycon slips away into the reeds, where only the eel-men can follow. They say he will come back to his hut when it is safe, in a week or so.</span>'; } },
        { label: (t, id) => `Pay the hired men more than the Senator does (${100 * glyconTier(id)} denarii)`, ok: (t, id) => G.denarii >= 100 * glyconTier(id), go: 'end', run: (t, id) => {
          t.end = 'bought'; G.denarii -= 100 * glyconTier(id);
          glyconOut('bought', 'Aquila\'s men came for the Greek past the causeway on the same day as we did. I paid them more than the Senator does, and they went home. He is Glycon, who was physician to House Aquila, and he says he poured the cup.');
          return 'Vettius counts it twice. "The Senator pays by the day," he says, "and this is a great many days." He tears the writ in half and his men go back across the causeway. Glycon watches them go. "They will tell him," he says. "But not tonight." He will come with you.'; } },
        { label: () => 'Leave him to them (no witness)', go: 'end', run: t => {
          t.end = 'left';
          glyconOut('left', 'Aquila\'s men took the Greek past the causeway. As they dragged him off he shouted to me: "Under the Emperor\'s hand! Between the fingers!"');
          return 'You stand aside. Vettius nods to you, as one hired man to another. As they drag Glycon past you he twists round and shouts: "<b>Under the Emperor\'s hand! Between the fingers!</b>" Then somebody hits him, and he is quiet. The fallen colossus is marked on your map.'; } },
      ] },
  ] };

// ---- 9. where Glycon is kept, and what he hid ----
// The doctor's post filled by Glycon himself: a master of it, at a master's wage.
const SAGA_MEDICUS = { name: 'Glycon', skill: 3, wage: 7, saga: 'glycon' };
// Where Glycon is kept: the chapter is told, and the cellar under the colossus is marked.
function glyconKept(answer, line) {
  sagaOf().witness = answer;
  sagaTell('sagaGlycon', 10, answer, line);
  if (typeof wildMark === 'function') wildMark('vault', 'tale');
}
addEvents({
  // ---- 8. word from the Blackmere ----
  sagaMarsh: { title: 'Word from the Blackmere', can: () => true, make: () => ({}),
    text: () => `A boy from the eel-men of the Blackmere is at your gate, black with mud to the knee. He has walked two days with a message from a Greek who sets bones past the causeway, and he says it exactly as he was told it: "Tell the lanista of the old school that the Senator's men have been asking for me. If he wants to know what was in the cup, he must come before they do."${sagaOf().clues.includes('blackmere') ? ' It is the Greek the Guild master told you of.' : ''} The causeway is marked on your map.`,
    opts: [
      { label: () => 'Send the boy home: you are coming', run: () => { sagaOut('sent', 'A boy came from the Blackmere with word from a Greek past the causeway: Aquila\'s men are looking for him, and he knows what was in the cup. I sent word that I am coming.'); return 'The boy eats everything your cook gives him and sets off home before dark. "Come soon," he says. "They are not patient men."'; } },
      { label: () => 'Pay the boy to hide the Greek until you come (40 denarii)', ok: () => G.denarii >= 40, run: () => { G.denarii -= 40; sagaOf().hid = true; sagaOut('hid', 'A boy came from the Blackmere with word from a Greek past the causeway: Aquila\'s men are looking for him, and he knows what was in the cup. I paid the eel-men to hide him until I come.'); return 'The boy bites each coin. "The eel-men will hide him in the reeds," he says. "The Senator\'s men will not find more than a few of us to ask." Fewer of them will be waiting at the hut.'; } },
      { label: () => 'Ask the Guild master what he knows of the Blackmere (Guild favour +2)', run: () => { favor('guild', 2); sagaClue('blackmere'); sagaOut('guild', 'A boy came from the Blackmere with word from a Greek past the causeway: Aquila\'s men are looking for him, and he knows what was in the cup. The Guild master says the Greek is Glycon.'); return 'The Guild master hears you out and shuts his eyes. "Glycon," he says. "So he is alive. Go quickly. And go armed." Guild favour +2.'; } },
    ] },
  // ---- 9. Glycon ----
  sagaGlycon: { title: 'What was in the cup', speaks: 'saga:glycon', can: () => true, make: () => ({}),
    text: () => `Glycon will not sit down until he has seen every injury in the school, and then he sits by your fire and talks until it goes out. Thirty-one years ago young <b>Marcus Aquila</b> paid him to put poppy in Brennus's cup at the feast: not enough to kill him, only enough to stop him walking out. "He staggered at the gate, and they said it was fever. Then the women of Nemesis took him, and the Senator sent me away with a purse." He has written it all down, he says, with the names and the sums, and sealed it in lead. "I buried it where nobody digs. <b>Under the hand of the old Emperor's statue, between the fingers.</b> Aquila's men will be looking for it now." Then he asks where he is to live.`,
    opts: [
      { label: () => G.staff.medicus && G.staff.medicus.saga !== 'glycon' ? `Keep him at the school as your medicus (a master of the post; ${G.staff.medicus.name} goes)` : 'Keep him at the school as your medicus (a master of the post)', run: () => {
        const was = G.staff.medicus; G.staff.medicus = Object.assign({ since: G.day }, SAGA_MEDICUS);
        glyconKept('school', 'Glycon told me everything: young Marcus Aquila paid him to put poppy in Brennus\'s cup. He buried his account under the hand of the fallen colossus. He is our medicus now.');
        return `${was && was.saga !== 'glycon' ? `${was.name} packs his things with a good grace. ` : ''}Glycon moves into the infirmary and has it scrubbed out by nightfall. <b>He is your medicus, a master of the post.</b> The fallen colossus is marked on your map.`; } },
      { label: () => 'Lodge him with the Temple of Nemesis (Temple favour +6)', run: () => {
        favor('temple', 6);
        glyconKept('temple', 'Glycon told me everything: young Marcus Aquila paid him to put poppy in Brennus\'s cup. He buried his account under the hand of the fallen colossus. The women of Nemesis keep him safe.');
        return 'The priestess takes him in without a question. "The goddess has been waiting for this one," she says. Nobody will touch him in her temple. Temple favour +6. The fallen colossus is marked on your map.'; } },
      { label: () => 'Send him to the Guild master (Guild favour +6)', run: () => {
        favor('guild', 6);
        glyconKept('guild', 'Glycon told me everything: young Marcus Aquila paid him to put poppy in Brennus\'s cup. He buried his account under the hand of the fallen colossus. The Guild master keeps him in his own house.');
        return 'The two old men look at each other for a long time. Then the Guild master pours two cups of wine, and pushes one across. "You were at the feast," he says. "So was I." Guild favour +6. The fallen colossus is marked on your map.'; } },
    ] },
  // ---- 9, what was found under the hand ----
  sagaAccount: { title: 'The account in lead', can: () => true, make: () => ({}),
    text: () => `The lead box from under the colossus lies open on your table. Inside, in Glycon's small, careful hand, is the night before the old Emperor's final: who paid, how much, what was in the cup, and who was told to look the other way. Every page is signed. On its own it is the word of a runaway physician. Beside the Guild master's copy of the wager tablets, which shows young Aquila's fortune on the Emperor's men, it is a case a magistrate could not ignore.`,
    opts: [
      { label: () => 'Take it to the Guild master, to lie beside his copy of the tablets (Guild favour 50)', ok: () => G.patrons.guild >= 50, run: () => {
        sagaOf().writ = 'tablets';
        sagaTell('sagaAccount', 12, 'tablets', 'Glycon\'s account was under the hand of the colossus. The Guild master keeps it in his strongroom, beside his copy of the wager tablets: the written half of the proof, whole.');
        return 'The Guild master reads it standing up, then unlocks a chest that has not been opened in thirty years and lays the account beside the tablets. "Now," he says, "now it is a case." <b>You hold the written half of the proof, whole.</b>'; } },
      { label: () => 'Keep it in your own strongbox', run: () => {
        sagaOf().writ = 'account';
        sagaTell('sagaAccount', 12, 'account', 'Glycon\'s account was under the hand of the colossus. It is in my uncle\'s strongbox, with his ledger. Without the wager tablets it is half of half the proof.');
        return 'It goes into your uncle\'s strongbox, beside the ledger with the year cut out of it. Whatever else happens, it is yours. <b>Without the Guild master\'s tablets it is only part of the written proof.</b>'; } },
      { label: () => 'Burn it, and let the Senator hear that you did (feud with House Aquila -20)', run: () => {
        sagaOf().writ = 'burned'; feud(houseOf('aquila'), -20);
        sagaTell('sagaAccount', 12, 'burned', 'Glycon\'s account was under the hand of the colossus. I burned it, and made sure the Senator heard. The note is still owed.');
        return 'It burns slowly: lead-sealed paper does not like to catch. By morning Phileros knows, and by noon so does his master. Nobody comes to the gate to thank you, and the note of debt is still owed. House Aquila\'s feud with you eases: -20.'; } },
    ] },
}, { auto: true, saga: true });
// Chapter 8 told: the causeway is marked, and the story of the place there stands open.
function sagaOut(answer, line) {
  sagaTell('sagaMarsh', 8, answer, line);
  if (typeof wildMark === 'function') wildMark('t_glycon', 'tale');
}

// ---- 9. the cellar under the fallen colossus: a place with a way through it ----
// It stands at the colossus while the chapter stands at 10 (and is listed after, once broken open, as a place that is
// done): the gap between the fingers, the stair, where Aquila's lookouts wait, and the cellar, where Vettius's men are
// digging for the account. Its rooms are a ruin's, and the cellar is a room of its own (room_vault, rooms.js).
const SAGA_VAULT = 'The fallen colossus';
function sagaSites() {
  const S = typeof G !== 'undefined' && G && G.dynasty && G.dynasty.saga, p = S && (S.ch === 10 || wildMap().done.vault) && landmarkAt(SAGA_VAULT);
  return p ? [{ id: 'vault', kind: 'vault', x: p.x, y: p.y, tier: clamp(wildTier(p.x, p.y) + 1, 3, 5), name: 'The cellar under the colossus', fixed: true }] : [];
}
const vaultTier = () => { const s = sagaSites()[0]; return s ? s.tier : 3; };
PLACE_KIND.vault = 'vault';
PLACE_TITLE.vault = 'The cellar under the colossus';
SITE_EVENT.vault = 'wPlace';
PLACE_MADE.vault = { like: 'ruin', ground: 'ruin', look: [0, 1, 0],
  to: [[1], [2], []], way: [['the gap between the fingers'], ['the stair down'], []], row: [0, 0, 0],
  nodes: [
    { k: 'mouth', mouth: 'The great hand of the colossus lies open on the grass. Somebody has been digging between two of its fingers, and the hole goes down into the dark: a stair, cut in the rock under the statue, older than the statue. There are fresh boot-prints in the spoil, and they do not come back out.' },
    { k: 'fight', fight: 'Halfway down the stair, three of Aquila\'s men are waiting with a lamp shaded under a cloak. They were left to watch the way in.', on: 'The stair goes on down into the cold.', foes: () => wildMen(vaultTier(), 3) },
    { k: 'heart', heart: 'A cellar with a barrel roof, dry and cold, under the old Emperor\'s own feet. Aquila\'s men have been digging up the floor by lamplight, and their leader has a lead box under his arm. He puts it down carefully, and draws.',
      foes: () => { const t = vaultTier(); return [questBoss(t, 'Septimus', { boost: 3 })].concat(wildMen(t, Math.max(2, wildCount(t) - 2))); } },
  ] };
// The heart of it won: the account is the school's, and the next chapter is what is done with it.
PLACE_PRIZE.vault = s => {
  siteFinish(s.id);
  sagaTell('sagaVault', 11, 'found', 'Glycon\'s account was under the hand of the fallen colossus, in a lead box. Aquila\'s men had nearly dug it up. It is mine now.');
  const c = round5(coinFor(30, s.tier)); G.denarii += c;
  return [`The lead box is sealed, and heavy, and Glycon's seal is on it. <b>His account is yours.</b>`, `Aquila's men were well paid: their purses hold <b class="gold num">${c}</b> denarii.`];
};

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
    : S.ch === 7 ? 'To take this to the Magistrate I need proof he can hold in his hand. That will have to wait until the school is known in the city.'
    : S.ch === 8 ? 'A Greek who sets bones lives past the causeway, in the Blackmere. Aquila\'s men are looking for him too.'
    : S.ch === 9 ? 'Glycon is with us. He has not yet said all he knows.'
    : S.ch === 10 ? 'Glycon\'s account is buried under the hand of the fallen colossus. Aquila\'s men may be there before us.'
    : S.ch === 11 ? 'Glycon\'s account is on my table. I must decide what to do with it.'
    : 'The rest will be settled in the Great Arena, or in Rome.';
  return { lines: S.told.map(x => ({ d: x.d, t: x.t })), next, note: S.note };
}
