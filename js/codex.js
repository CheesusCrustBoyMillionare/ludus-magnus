'use strict';
// The encyclopedia: a page for everything the game has a name for (a skill, a way of fighting, an ability, a trait, a
// grade of steel, a building, a festival, a beast, a patron, a rival house, a contract, a kind of place), written out
// of the game's own tables, so that a page cannot say other than the rules do. This script is the pages only, as
// words: the window that shows them, their pictures and the search are in main.js (codexModal).
//
// An entry: id (its own name, which a link to it carries), sec (the section it is filed in, CODEX_SECTIONS), group
// (the heading it stands under in that section's list), name, tag (a few words on what kind of thing it is), pic (what
// is painted beside it, if anything: main.js paints it), html (the page) and words (all it says, in small letters, for
// the search). Nothing here needs a page, so the tests read every entry in Node.

const CODEX_SECTIONS = [['trade', 'The trade'], ['styles', 'Fighting styles'], ['abil', 'Abilities'], ['traits', 'Traits'], ['gear', 'Gear'],
  ['school', 'The school'], ['arena', 'The arena'], ['town', 'The town'], ['prov', 'The province'], ['house', 'The house']];

// A link to another page: a button, which the window answers (codexgo, main.js).
const codexLink = (id, label) => `<button class="clink" data-act="codexgo" data-v="${id}">${label}</button>`;
// A table of two columns: what, and how much.
const codexRows = rows => { const r = rows.filter(Boolean); return r.length ? `<table class="ctab">${r.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>` : ''; };
const codexNum = v => String(+(+v).toFixed(2));

// What an ability does, in numbers: a line for each thing its effect names (the list is at the top of abilities.js).
function codexFx(x) {
  const out = [], b = x.buff;
  if (x.mult) out.push(x.n ? `${x.n} blows, each at ${pc(x.mult)} of his usual damage` : `A blow at ${pc(x.mult)} of his usual damage`);
  if (x.lunge) out.push('He comes from far off to do it');
  if (x.back) out.push('He steps away first');
  if (x.aoe) out.push('Strikes every foe close by his man');
  if (x.stun) out.push(`Stuns for ${codexNum(x.stun)} seconds`);
  if (x.kb) out.push('Throws the foe back');
  if (x.net) out.push(`Snares the foe for ${codexNum(x.net)} seconds, if the throw lands`);
  if (x.bleed) out.push('Opens a vein: the foe bleeds');
  if (x.ham) out.push('Cuts the leg: the foe is hamstrung');
  if (x.weak) out.push(`The foe hits ${pc(x.weak.amt)} softer for ${codexNum(x.weak.t)} seconds`);
  if (x.expose) out.push(`Leaves the foe exposed for ${codexNum(x.expose)} seconds`);
  if (x.pierce) out.push('Ignores armour');
  if (x.unblockable) out.push('Cannot be blocked');
  if (x.nodge) out.push('Cannot be dodged, and does not miss');
  if (x.crit) out.push('Always a critical hit');
  if (x.exec) out.push(`${codexNum(x.exec)} times as hard on a foe below 40% of his health`);
  if (x.vs) for (const s in x.vs) out.push(`${codexNum(x.vs[s])} times as hard on a foe who is ${VS_NAMES[s]}`);
  if (x.heal) out.push(`Gives him back ${pc(x.heal)} of his health`);
  if (x.cleanse) out.push('Shakes off bleeding, nets and weakness');
  if (b) {
    const parts = [];
    if (b.dodge) parts.push(`dodges ${pc(b.dodge)} more`);
    if (b.block) parts.push(`blocks ${pc(b.block)} more`);
    if (b.dr) parts.push(`takes ${pc(b.dr)} less damage`);
    if (b.dmg) parts.push(`hits ${pc(b.dmg)} harder`);
    if (b.haste) parts.push(`strikes ${pc(1 - b.haste)} faster`);
    out.push(`For ${codexNum(b.t)} seconds he ${parts.join(', ')}`);
  }
  return out;
}

// What a point of a skill is worth on the sand: the same man is made twice, the second with five more of it, and
// what differs is shared out over the five. So the page says what the fight will do, whatever the fight is changed to.
function codexSkillGain(s) {
  try {
    const man = () => ({ id: 0, name: '', cls: 'murmillo', stats: { str: 8, agi: 8, skl: 8 }, traits: [], hp: 1, fatigue: 0, morale: 60, injury: 0, tactic: 'balanced', weapon: 0, armor: 0, gear: null });
    const a = man(), b = man(); b.stats[s] += 5;
    const A = makeFighter(a, 0, 0, 1), B = makeFighter(b, 0, 0, 1), out = [], d = k => (B[k] - A[k]) / 5, some = v => Math.abs(v) > 1e-6;
    if (some(d('dmg'))) out.push(`${codexNum(d('dmg'))} more damage on every blow`);
    if (some(d('atkTime'))) out.push(`his blows come ${(-d('atkTime') / A.atkTime * 100).toFixed(1)}% sooner`);
    if (some(d('dodge'))) out.push(`${(d('dodge') * 100).toFixed(2)}% more dodge`);
    if (some(d('block'))) out.push(`${(d('block') * 100).toFixed(2)}% more block, behind a shield`);
    if (some(d('acc'))) out.push(`${(d('acc') * 100).toFixed(2)}% more of his blows land`);
    if (some(d('crit'))) out.push(`${(d('crit') * 100).toFixed(2)}% more critical hits`);
    if (s === 'str') out.push(`${codexHealth()} more health, as a point of any skill is`);
    return out;
  } catch (e) { return []; }
}

// The health a point of any skill is worth: two men twenty points apart, so that the rounding of a man's health is lost.
function codexHealth() {
  const man = n => ({ cls: 'murmillo', stats: { str: n, agi: 2, skl: 2 }, traits: [] });
  return ((maxHp(man(22)) - maxHp(man(2))) / 20).toFixed(1);
}

// The states a man can be put in on the sand: its mark (drawMark, combat.js), its name, what it does to him, and which
// abilities leave a man so. (Reeling has no mark of its own; an arm is wounded by a blow and by no ability.)
const CODEX_STATES = [
  ['bleed', 'Bleeding', 'Loses health as he fights.', x => !!x.bleed, 'A thrust from the man you fight as may open one too.'],
  ['ham', 'Hamstrung', 'Slowed, and dodges half as well.', x => !!x.ham, 'A low cut from the man you fight as may do it too.'],
  ['arm', 'Arm wounded', 'Hits softer.', null, 'A rising cut from the man you fight as may do it.'],
  ['net', 'Netted', 'Cannot dodge or block.', x => !!x.net, ''],
  ['stun', 'Stunned', 'Cannot act.', x => !!x.stun, 'An overhead blow from the man you fight as may daze his man.'],
  ['reel', 'Reeling', '', x => leavesIn(x).reel, ''],
  ['weak', 'Weakened', 'Hits softer for a time.', x => !!x.weak, ''],
  ['open', 'Exposed', 'Every blow on him lands harder.', x => !!x.expose, ''],
  ['buff', 'Roused', 'Guarding, hasty or in a fury: an ability of his own has made him better for a few seconds.', x => !!x.buff, ''],
];

function codexEntries() {
  const out = [], link = codexLink, rows = codexRows, p = t => `<p>${t}</p>`, h = t => `<h4>${t}</h4>`;
  const add = (sec, group, id, name, tag, html, pic) => out.push({ id, sec, group, name, tag, html, pic: pic || null });
  const classes = Object.keys(CLASSES), abilsOf = k => STATS.flatMap(s => ABILITIES[k][s]);
  const abLink = a => link('abil.' + a.id, a.name), trLink = t => link('trait.' + t, TRAITS[t].name), clLink = k => link('style.' + k, CLASSES[k].name), skLink = s => link('skill.' + s, STAT_NAMES[s]);
  const list = a => a.join(', '), den = n => `${(+n).toLocaleString('en')} denarii`;
  // the abilities of every way of fighting that pass a test, a row to each way of fighting
  const byClass = test => classes.map(k => { const l = abilsOf(k).filter(a => test(a.fx)); return l.length ? [clLink(k), list(l.map(abLink))] : null; });

  // ---------- the trade ----------
  for (const s of STATS) {
    const beats = STYLE_BEATS[s], loses = STATS.find(k => STYLE_BEATS[k] === s), gain = codexSkillGain(s);
    add('trade', 'The three skills', 'skill.' + s, STAT_NAMES[s], 'A skill',
      p({ str: 'The weight of a blow.', agi: 'The speed of a blow, and of his feet.', skl: 'His aim and his guard.' }[s]) + rows([
        gain.length ? ['Each point', list(gain) + '.'] : null,
        ['As a style', `A man whose highest skill this is has the edge over a man of ${skLink(beats)}: he deals ${pc(STYLE_EDGE)} more to him and takes ${pc(STYLE_EDGE)} less. A man of ${skLink(loses)} has the same edge over him. See ${link('trade.style', 'Style')}.`],
        ['It teaches', `An ability at ${list(ABILITY_AT.map(String))}, a different one for each way of fighting. See ${link('trade.abilities', 'Abilities and the charge')}.`],
        ['How high', `A skill is trained as high as ${STAT_CAP}. A man who is bought, hired or met on the sand has none above ${MADE_CAP}, unless he is one of the Emperor's own.`],
      ]), { ic: s });
  }
  add('trade', 'The three skills', 'trade.style', 'Style', 'How the skills beat one another',
    p(`A man's highest skill is his style, and the styles beat one another in a ring: ${list(STATS.map(s => `${skLink(s)} beats ${skLink(STYLE_BEATS[s])}`))}.`)
    + p(`Against the style his own beats, a man deals ${pc(STYLE_EDGE)} more and takes ${pc(STYLE_EDGE)} less. If his two highest skills are equal he has no style: no edge and no weakness.`));
  add('trade', 'The three skills', 'trade.power', 'Power and might', 'How a man is measured',
    p(`<b>Power</b> is his three skills added together. Every point of it is worth ${codexHealth()} health.`)
    + p('<b>Might</b> is how dangerous he is this week, counting his gear, his wounds and his fatigue. The odds of a bout are worked out from it.'));
  add('trade', 'A man', 'trade.ranks', 'Ranks', 'What the arena makes of him',
    p(`Fights give experience, and experience raises his rank. Each new rank lets you choose a ${link('trade.perks', 'perk')} for him.`)
    + rows(RANKS.map((r, i) => [r.name, i ? `${r.xp} experience` : 'As he arrives']))
    + p(`A ${RANKS[TEACH_RANK].name} or better can teach: men training a skill he is clearly better at learn it faster. The craft of a man's own way of fighting is offered from ${RANKS[2].name} up.`));
  add('trade', 'A man', 'trade.perks', 'Perks and traits', 'What he is, and what he becomes',
    p('The traits a man arrives with, good and bad, are permanent. Each time he rises in rank he is offered three perks, and the one chosen is his for good. Another three can be asked for, once for each choice, at a price.')
    + p(`Every trait there is has a page under <b>Traits</b>: the ${link('trait.brute', 'perks')}, the ${link('trait.lazy', 'flaws')}, the ${link('trait.testudo', 'crafts')} and those that are ${link('trait.laureate', 'earned')}.`));
  add('trade', 'A man', 'trade.potential', 'Potential', 'How fast he learns',
    p('The stars beside a skill are how fast he learns it. Train a skill and its bar fills; when the bar is full the skill goes up by one. With high morale a man sometimes has a great week and learns far more.')
    + p(`A ${link('staff.scout', 'scout')} shows a recruit's potential before you pay for him.`));
  add('trade', 'A man', 'trade.fatigue', 'Fatigue', 'What training costs him',
    p('Training tires him. A tired man trains worse and fights worse, and an exhausted one must rest.')
    + p(`The ${link('fac.baths', 'baths')} and an ${link('staff.unctor', 'unctor')} shed it faster, and the ${link('regimen.0', 'regimen')} says how hard the men are worked.`));
  add('trade', 'A man', 'trade.morale', 'Morale', 'His spirits',
    p('Low morale makes a man worse at everything.')
    + p(`Where it settles is a matter of what he is fed (${link('ration.0', 'rations')}), how hard he is worked (${link('regimen.0', 'regimen')}), the ${link('fac.shrine', 'shrine')}, the ${link('staff.cook', 'cook')} and the ${link('patron.temple', 'Temple')}'s favour.`));
  add('trade', 'A man', 'trade.wounds', 'Wounds and death', 'What the sand takes',
    p(`Wounds keep a man out for weeks: an ${link('fac.infirmary', 'infirmary')} and a ${link('staff.medicus', 'medicus')} shorten that.`)
    + p('A man is beaten when he goes down or yields. The crowd then judges him: a good show, or yielding, makes mercy far more likely. In a bout to the death nobody can yield or be spared. Out in the province there is no crowd and no mercy, and beasts never spare anyone.'));
  add('trade', 'A man', 'trade.bonds', 'Bonds', 'Friends and rivals',
    p('Men make friends and rivals. A man grieves when a friend dies, and may swear revenge.'));
  add('trade', 'A man', 'trade.freedom', 'Freedom', 'The wooden sword',
    p('After eight victories you may free a man by granting him the wooden sword. He leaves, the school gains fame, and every man left in the yard gains morale. If you promise a man his freedom, keep the promise.'));
  add('trade', 'On the sand', 'trade.abilities', 'Abilities and the charge', 'What a full charge buys',
    p(`Each skill teaches an ability at ${list(ABILITY_AT.map(String))}, and what it teaches depends on how he fights: fifteen for each of the five ways of fighting. He carries ${ABILITY_CARRY} into a fight.`)
    + p(`As he fights a charge builds, slowly by itself and faster with every blow given or taken. Full, it buys one ability. The man you fight as holds his until you say which; everyone else chooses for himself. A man who has learned none yet uses the ${link('abil.blow', BLOW.name)}.`)
    + rows(classes.map(k => [clLink(k), list(abilsOf(k).filter(a => a.tier === 0).map(abLink)) + ', and twelve more'])));
  add('trade', 'On the sand', 'trade.mastery', 'Mastery', 'An ability grows with use',
    p(`Every time he uses an ability in a fight, and now and then when he spars, it counts. At ${list(MAST_AT.map(String))} uses it is ${list(MAST_NAMES.slice(1))}, and each of those makes it ${pc(MAST_STEP)} stronger: more damage, longer stuns, nets, guards and furies, more health back.`)
    + p(`A ${trLink('quickstudy')} learns it in half the uses.`));
  add('trade', 'On the sand', 'trade.setup', 'Setting a man up', 'One ability opens the way for another',
    p(`Some abilities leave a foe in a state: ${list(Object.keys(VS_NAMES).map(s => link('state.' + s, VS_NAMES[s])))}. Others hit harder against a man in one of those states, however he came to be in it.`)
    + p(`A man who carries both halves sees his own opening: when his ability puts a foe into a state that another he carries is waiting for, his charge starts again at ${SETUP_CHARGE}, so that the second comes while the first still holds.`));
  for (const [k, name, what, test, hand] of CODEX_STATES) {
    const left = test ? rows(byClass(test)) : '', paid = VS_NAMES[k] ? rows(byClass(x => !!(x.vs && x.vs[k]))) : '';
    add('trade', 'States on the sand', 'state.' + k, name, 'A state a man is put in',
      p(k === 'reel' ? `Stunned or thrown back hard by an ability. It lasts ${REEL_TIME} seconds, longer than the stun itself.` : what) + (hand ? p(hand) : '')
      + (left ? h(k === 'buff' ? 'Abilities that rouse him' : 'Abilities that leave a man so') + left : '') + (paid ? h('Abilities that hit harder on a man so') + paid : ''), k === 'reel' ? null : { mark: k });
  }
  for (const k in TACTICS) add('trade', 'Orders', 'order.' + k, TACTICS[k].name, 'A standing order', p(TACTICS[k].desc) + p(`A man fights under one standing order, and his ${link('trade.plan', 'plan')} may take him from it for a while.`));
  add('trade', 'Orders', 'trade.plan', 'A plan for the fight', 'What he changes to, and whom he goes for',
    p('Each line of a plan is one choice, and the first of each is no order at all. Being badly hurt counts before having his man failing, and that before the opening.')
    + Object.keys(PLAN).map(k => h(`${PLAN[k].name} <small>${PLAN[k].sub}</small>`) + rows(Object.keys(PLAN[k].opts).map(o => PLAN[k].opts[o]))).join(''));
  add('trade', 'The year', 'trade.calendar', 'The calendar', 'Weeks, markets, games',
    p('Nothing happens until you end the week. Each week every man trains one skill, spars or rests, and you pay for food and wages.')
    + rows([
      [`Every ${ordinal(MARKET_EVERY)} week`, 'Market week: the market, the smith, the hiring hall and the contract board all get new stock.'],
      [`Every ${ordinal(GAMES_EVERY)} week`, `Games at the ${link('tier.0', 'arena')}, once a season, unless the arena is shut.`],
      [`Every ${FESTIVAL_EVERY} weeks`, `The games are a ${link('fest.hunt', 'festival')}.`],
      ['The year', `${SEASONS.length} seasons of ${SEASON} weeks, beginning in ${SEASONS[0].toLowerCase()}.`],
      ['A greater arena', `Each time the school's fame reaches one, the arena is shut for ${MONTH} weeks from the next week while it is built: no bouts, no purses and no festivals, though the town carries on.`],
    ]));

  // ---------- the ways of fighting ----------
  for (const k of classes) {
    const c = CLASSES[k], craft = Object.keys(TRAITS).find(t => TRAITS[t].cls === k), share = STATS.reduce((n, s) => n + c.bias[s], 0);
    add('styles', 'The five', 'style.' + k, c.name, 'A way of fighting',
      p(c.desc) + rows([
        ['Weapon', `${link('slot.weapon', WEAPON_NAMES[k])}${c.net ? ' and a net' : ''}`],
        ['Shield', c.shield === 'big' ? 'A great shield' : c.shield ? 'A small shield' : 'None: he cannot block'],
        ['Damage a blow', codexNum(c.dmg)], ['Seconds between blows', codexNum(c.atkTime)], ['Reach', codexNum(c.reach)], ['Speed on the sand', '&times;' + codexNum(c.speed)],
        ['Block', pc(c.block)], ['Dodge', pc(c.dodge)], ['Critical hits', pc(c.crit || 0.05)], ['Armour', codexNum(c.armor) + ' off every blow'],
      ]) + p('<small>These are what the way of fighting gives by itself, before his skills, his kit and his traits are counted.</small>')
      + rows([
        ['A new man', `Of every ${share} points he is made with, ${list(STATS.map(s => `${c.bias[s]} to ${STAT_NAMES[s]}`))}.`],
        craft ? ['Its craft', `${trLink(craft)}: ${TRAITS[craft].desc.replace(/^[^:]*: /, '')}`] : null,
      ]) + h('What it teaches') + rows(STATS.map(s => [skLink(s), list(ABILITIES[k][s].map(a => `${abLink(a)} <small>${a.at}</small>`))])), { fig: k });
  }

  // ---------- abilities ----------
  for (const k of classes) for (const s of STATS) for (const a of ABILITIES[k][s]) {
    const leaves = leavesIn(a.fx), others = abilsOf(k).filter(o => o !== a);
    const opens = others.filter(o => o.fx.vs && Object.keys(o.fx.vs).some(st => leaves[st])), after = a.fx.vs ? others.filter(o => Object.keys(a.fx.vs).some(st => leavesIn(o.fx)[st])) : [];
    add('abil', CLASSES[k].name, 'abil.' + a.id, a.name, `${CLASSES[k].name}, ${STAT_NAMES[s]} ${a.at}`,
      p(a.desc) + rows([
        ['Learned', `By a ${clLink(k)} when his ${skLink(s)} reaches ${a.at}.`],
        ['In numbers', codexFx(a.fx).join('. ') + '.'],
        opens.length ? ['It opens the way for', list(opens.map(abLink))] : null,
        after.length ? ['It is best after', list(after.map(abLink))] : null,
      ]) + p(`<small>As it is first learned: ${link('trade.mastery', 'mastery')} makes it stronger.</small>`), { ic: s });
  }
  add('abil', 'Any man', 'abil.blow', BLOW.name, 'Before he has learned an ability',
    p(BLOW.desc) + rows([['Used', `By a man with a full charge and no ability yet: none of his skills has reached ${ABILITY_AT[0]}.`], ['In numbers', codexFx(BLOW.fx).join('. ') + '.']]));

  // ---------- traits ----------
  const jobsWith = (key, t) => Object.keys(CONTRACTS).filter(j => (CONTRACTS[j][key] || []).includes(t)).map(j => link('job.' + j, CONTRACTS[j].name));
  for (const t in TRAITS) {
    const T = TRAITS[t], kind = typeof PERK_KIND !== 'undefined' && PERK_KIND[t], suits = typeof PERK_SUITS !== 'undefined' ? STATS.filter(s => PERK_SUITS[s].includes(t)) : [];
    const taught = Object.keys(CONTRACTS).filter(j => CONTRACTS[j].trait === t).map(j => link('job.' + j, CONTRACTS[j].name)), bg = Object.keys(BACKGROUNDS).filter(b => String(BACKGROUNDS[b].make || '').includes(`traits.push('${t}')`)).map(b => link('bg.' + b, BACKGROUNDS[b].name));      // (what a man's past gives him is written in what makes him)
    const group = T.cls ? 'Crafts' : T.special ? 'Earned' : T.good ? 'Perks' : 'Flaws';
    const how = T.cls ? `Offered as a perk only to a ${clLink(T.cls)}, from ${RANKS[2].name} up.`
      : T.special ? (taught.length ? `It may be learned on a contract: ${list(taught)}.` : 'It is not chosen. It comes of what a man does, or of what happens to him.')
        : T.good ? `A man may arrive with it, or be offered it as a ${link('trade.perks', 'perk')} when he rises in rank.` : 'A man arrives with it, and it is permanent.';
    const likes = jobsWith('likes', t), hates = jobsWith('hates', t);
    add('traits', group, 'trait.' + t, T.name, T.cls ? `The ${CLASSES[T.cls].name}'s craft` : T.special ? 'Earned' : T.good ? (kind ? 'Perk: ' + kind.toLowerCase() : 'Perk') : 'Flaw',
      p(T.desc) + rows([
        ['How it is come by', how + (bg.length ? ` Some men are sold with it: ${list(bg)}.` : '')],
        suits.length ? ['Suits', `A man of ${list(suits.map(skLink))}.`] : null,
        likes.length ? ['Wanted for', list(likes)] : null,
        hates.length ? ['Unwanted for', list(hates)] : null,
      ]));
  }

  // ---------- gear ----------
  RARITY.forEach((r, i) => {
    const smiths = SMITH_NAMES.map((n, l) => SMITH_ODDS[l][i] ? `${n} (${SMITH_ODDS[l][i]} in 100)` : '').filter(Boolean);
    add('gear', 'Grades of steel', 'grade.' + i, `${r}: ${MATERIAL[i]}`, 'A grade of steel',
      p(`Every piece has a grade, from ${RARITY[0]} (${MATERIAL[0].toLowerCase()}) to ${RARITY[RARITY.length - 1]} (${MATERIAL[MATERIAL.length - 1].toLowerCase()}). This is the ${ordinal(i + 1)} of the ${RARITY.length}.`) + rows([
        ['A weapon of it', `${codexNum(WEAPON_DMG[i])} more damage on every blow`],
        ['A full set of armour', `${codexNum(ARMOR_TOTAL[i])} off every blow, shared among its ${ARMOR_SLOTS.length} pieces`],
        ['Price', `About ${den(ITEM_PRICE[i])} for a cuirass; other pieces by their share of it`],
        ['On the racks of', smiths.length ? list(smiths) : 'No smith: it is found, won or made to order'],
      ]), { item: { slot: 'chest', r: i } });
  });
  for (const k of SLOTS) {
    const S = SLOT_INFO[k], wpn = k === 'weapon';
    add('gear', 'Pieces', 'slot.' + k, wpn ? 'Weapon' : `${S.name}: the ${S.piece}`, wpn ? 'What he strikes with' : 'A piece of armour',
      (wpn ? p('A weapon adds damage to every blow. Each fits one way of fighting and no other.') + rows(classes.map(c => [clLink(c), WEAPON_NAMES[c]]))
        : p('Armour takes damage off every blow, but its weight costs a little dodge. Armour fits anyone.') + rows([['Protection', `${pc(S.share)} of what a full set of its grade takes off a blow`]]))
      + rows([['Price', `${codexNum(S.price)} times the price of its ${link('grade.3', 'grade')}`], ['Fittings', list(Object.keys(FITS).filter(f => FITS[f].weapon === wpn).map(f => link('fit.' + f, FITS[f].name)))]]),
      { item: { slot: k, r: 3, cls: wpn ? classes[0] : '' } });
  }
  add('gear', 'The forge', 'gear.smith', 'The blacksmith', 'Who makes it',
    p('The forge is improved for better stock, and its racks are filled again every market week. A piece of yours can be reforged a grade better, or one made to order.')
    + rows(SMITH_NAMES.map((n, l) => [n, `${l ? den(SMITH_COST[l - 1]) + ' to reach. ' : ''}Stocks ${list(RARITY.filter((r, i) => SMITH_ODDS[l][i]).map(r => link('grade.' + RARITY.indexOf(r), r)))}.`])));
  add('gear', 'The forge', 'gear.master', 'Master-wrought', 'Better than the smith meant',
    p('Now and then a piece that is reforged, or made to order, comes out better than the smith had any right to expect.')
    + rows([['A weapon', `A further ${codexNum(MASTER_DMG)} damage on every blow`], ['Armour', `${pc(MASTER_ARMOR - 1)} more protection`], ['Price', 'A quarter more']]));
  for (const f in FITS) add('gear', 'Fittings', 'fit.' + f, FITS[f].name, FITS[f].weapon ? 'A fitting for a weapon' : 'A fitting for armour',
    p(FITS[f].what) + rows([['Where', `Done at the ${link('gear.smith', 'blacksmith')}, once the forge is better than a village smith's, for about a third of the piece's price.`], ['One to a piece', 'A piece that has been worked on takes no second fitting, and a unique piece none at all.']]));
  {
    // the unique pieces: each is named once the house has found it, and not before
    let have = []; try { have = (wildMap().relics || []).filter(r => RELICS[r]); } catch (e) { /* no house yet */ }
    add('gear', 'Unique pieces', 'gear.relics', 'Unique pieces', 'One of each, and no smith can alter them',
      p('Out in the province there are pieces of which there is only one: found in the wild, or lying where somebody will send the school to fetch them. Each is as good as its grade and does something more besides.')
      + rows([['Found by this house', `${have.length} of ${Object.keys(RELICS).length}`], have.length ? ['They are', list(have.map(r => link('relic.' + r, RELICS[r].name)))] : null]));
    for (const r of have) add('gear', 'Unique pieces', 'relic.' + r, RELICS[r].name, `Unique: ${SLOT_INFO[RELICS[r].slot].name.toLowerCase()}, grade ${RARITY[RELICS[r].r]}`,
      p(RELICS[r].note) + rows([['Worn', RELICS[r].slot === 'weapon' ? 'As a weapon' : `As the ${SLOT_INFO[RELICS[r].slot].piece}`], ['Grade', link('grade.' + RELICS[r].r, `${RARITY[RELICS[r].r]}: ${MATERIAL[RELICS[r].r]}`)]]),
      { item: { slot: RELICS[r].slot, r: RELICS[r].r, cls: RELICS[r].slot === 'weapon' ? classes[0] : '', relic: r } });
  }

  // ---------- the school ----------
  for (const k in FACILITIES) {
    const F = FACILITIES[k], lv = []; for (let l = 0; l <= facMax(k); l++) lv.push([l ? `Level ${l} <small>${den(FAC_COST[l - 1])}</small>` : 'Unbuilt', F.effect(l) + '.']);
    add('school', 'Buildings', 'fac.' + k, F.name, 'A building of the school', p(F.desc) + rows(lv));
  }
  for (const k in STAFF_ROLES) {
    const R = STAFF_ROLES[k], lv = [];
    for (let s = 1; s <= staffMax(k); s++) lv.push([STAFF_GRADES[s], R.desc(s) + (s < staffMax(k) ? ` <small>Raised to ${STAFF_GRADES[s + 1].toLowerCase()} after ${raiseDays({ skill: s })} weeks in the post, for ${den(raiseCost({ skill: s }))}.</small>` : '')]);
    add('school', 'Staff', 'staff.' + k, R.name, 'One of the household', p('Staff are paid by the week. A man who has served long enough in his post can be raised a grade, for less than a new man of that grade would cost to hire.') + rows(lv));
  }
  REGIMENS.forEach((R, i) => add('school', 'Regimen', 'regimen.' + i, R.name, 'How hard the men are worked',
    p(R.what) + rows([['Training', R.rate === 1 ? 'At the usual speed' : `${pc(Math.abs(R.rate - 1))} ${R.rate > 1 ? 'faster' : 'slower'}`], ['Fatigue', R.tire === 1 ? 'As usual' : `${pc(Math.abs(R.tire - 1))} ${R.tire > 1 ? 'more' : 'less'} from a week of drill`], ['Morale', R.morale ? `Settles ${Math.abs(R.morale)} ${R.morale > 0 ? 'higher' : 'lower'}` : 'As it would be']])));
  RATIONS.forEach((R, i) => add('school', 'Rations', 'ration.' + i, R.name, 'What the men are fed',
    rows([['Cost', `${den(R.cost)} a man each week`], ['Morale', `Settles towards ${R.morale}`]]) + p(`The ${link('fac.stores', 'granary')} and a ${link('staff.dispensator', 'dispensator')} make food cheaper.`)));

  // ---------- the arena ----------
  TIERS.forEach((T, i) => add('arena', 'Arenas', 'tier.' + i, T.name, 'An arena',
    rows([['Reached at', T.fame ? `${T.fame} fame` : 'The start'], ['After it', TIERS[i + 1] ? `${link('tier.' + (i + 1), TIERS[i + 1].name)}, at ${TIERS[i + 1].fame} fame` : `${link('arena.final', 'The Emperor\'s games')}, at ${FINAL_FAME} fame`]])
    + p(`Win bouts for purses and fame. Fame opens greater arenas, and each time one is reached the arena is shut for ${MONTH} weeks while it is built.`)
    + (TIERS[i + 1] ? p(`The men of the other houses here are the better as the school's name grows: by the time its fame opens the ${TIERS[i + 1].name}, they are as good as the men there.`) : '')));
  add('arena', 'Arenas', 'arena.final', 'The Emperor\'s games', 'What the school is for',
    p(`At ${FINAL_FAME} fame the Emperor sends for the school.`)
    + p(`To be beaten before him is not forgotten: the summons is withdrawn, ${FINAL_LOSS} fame is lost, and it is ${FINAL_WAIT} weeks before Rome will send again.`));
  for (const k in FESTIVALS) add('arena', 'Festivals', 'fest.' + k, FESTIVALS[k].name, 'A festival',
    p(FESTIVALS[k].blurb) + rows([
      ['Its crown', FEST_CROWN[k] ? `Win ${FEST_CROWN[k] === 1 ? 'its bout' : FEST_CROWN[k] + ' of its bouts'} on the day and the house keeps its crown, which adds a little fame to every later bout.` : 'The crown is the laurel itself: it goes to the house whose man is the last standing.'],
      ['Sponsoring it', 'Sponsor a festival in its last five weeks and its bouts earn more fame.'],
    ]));
  for (const k in BEASTS) {
    const b = BEASTS[k], mv = BEAST_MOVES[k];
    add('arena', 'Beasts', 'beast.' + k, b.name, 'A beast',
      p('Beasts never yield and never spare a man, and the crowd adores a man who kills one.') + rows([
        ['It fights with', b.weapon], ['Damage a blow', codexNum(b.dmg)], ['Seconds between blows', codexNum(b.atkTime)], ['Speed on the sand', '&times;' + codexNum(b.speed)],
        ['Dodge', pc(b.dodge)], b.armor ? ['Hide', codexNum(b.armor) + ' off every blow'] : null, b.hpMult !== 1 ? ['Health', `${pc(b.hpMult - 1)} more than a man of the same skills`] : null,
        mv ? ['With a full charge', `<b>${mv.name}</b>: ${list(codexFx(mv.fx)).toLowerCase()}.`] : ['With a full charge', `A ${BLOW.name.toLowerCase()}: ${list(codexFx(BLOW.fx)).toLowerCase()}.`],
        ['Against it', `A ${trLink('beastslayer')} deals a fifth more.`],
      ]), { fig: k });
  }
  for (const k in WAGER_KINDS) add('arena', 'Wagers', 'wager.' + k, WAGER_KINDS[k].name, 'A way to bet', p(WAGER_KINDS[k].what) + p(`The odds are worked out from the ${link('trade.power', 'might')} of the two sides.`));

  // ---------- the town ----------
  if (typeof PLACES !== 'undefined' && typeof PLACE_INFO !== 'undefined') {
    const said = k => { const t = PLACE_INFO[k] || '', s = t.slice(t.indexOf(':') + 2).toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1) + '.'; };
    for (const P of PLACES) add('town', 'Places', 'place.' + P.key, P.name, 'A place inside the walls', p(said(P.key)));
    for (const P of OUT_PLACES) add('town', 'Places', 'place.' + P.key, P.name, 'A place outside the east gate', p(said(P.key)) + p(`It is ${P.what}, a bowshot from the walls: go out at the gate and click it, and you walk to its door and go in. Going there costs no time.`));
  }
  for (const k in PATRONS) {
    let now = ''; try { now = PATRONS[k].perk(G.patrons[k]); } catch (e) { /* no house yet */ }
    add('town', 'Patrons', 'patron.' + k, PATRONS[k].name, 'A patron',
      p(PATRONS[k].desc) + rows([now ? ['For this house now', now + '.'] : null, ['Favour', 'Gifts, and the right choices in events, win it. It runs from 0 to 100.'],
        ['Work it offers', list(Object.keys(CONTRACTS).filter(j => CONTRACTS[j].patron === k).map(j => link('job.' + j, CONTRACTS[j].name)))]]));
  }
  for (const H of HOUSES) add('town', 'Rival houses', 'house.' + H.id, H.name, 'A rival school',
    p(H.blurb) + rows([['Its lanista', H.lanista]]) + p('A feud grows when you kill a house\'s men or they kill yours. When it is bad enough the house challenges you to a grudge match: fight it and the feud cools, refuse and it costs you.'), { house: H.id });
  for (const j in CONTRACTS) {
    const C = CONTRACTS[j];
    add('town', 'Contracts', 'job.' + j, C.name, 'Paid work away from the ludus',
      rows([
        ['For', link('patron.' + C.patron, PATRONS[C.patron].name)],
        ['Offered', C.tier ? `Once the school has reached the ${link('tier.' + C.tier, TIERS[C.tier].name)}` : 'From the start'],
        ['Men', String(C.size)], ['Weeks away', `${C.days[0]} to ${C.days[1]}${C.travel ? ', on the road' : ''}`], ['Danger', DANGER_WORD(C.danger)],
        C.cls.length ? ['Suits', list(C.cls.map(clLink))] : null,
        C.likes.length ? ['Better done by', list(C.likes.map(trLink))] : null,
        C.hates.length ? ['Worse done by', list(C.hates.map(trLink))] : null,
        C.trait ? ['A man may come home', trLink(C.trait)] : null,
      ]) + p('A man you send is away until the work is over, and some come home changed.'));
  }
  for (const b in BACKGROUNDS) {
    const B = BACKGROUNDS[b]; if (!B.name) continue;
    const brings = Object.keys(TRAITS).filter(t => String(B.make || '').includes(`traits.push('${t}')`));      // (what his past gives him is written in what makes him)
    add('town', 'Men for sale', 'bg.' + b, B.name, 'Where a man came from', p(B.desc) + rows([brings.length ? ['He comes with', list(brings.map(trLink))] : null, B.price ? ['Price', `${pc(Math.abs(B.price - 1))} ${B.price > 1 ? 'dearer' : 'cheaper'} than another man of his worth`] : null]));
  }
  add('town', 'Men for sale', 'town.origins', 'The lands men come from', 'Eight of them',
    p(`The men of the market are brought from ${list(ORIGINS.map(o => o.name))}. A man's land gives him his name and his look, and nothing else: no land fights better than another.`));

  // ---------- the province ----------
  add('prov', 'The land', 'prov.regions', 'The countries of the province', WILD_REGIONS.length + ' of them',
    p(list(WILD_REGIONS.map(r => r.name)) + '.')
    + p(`When no lair and no outlaw camp is left in a country, its roads are safe: the carters pay ${den(SAFE_TOLL)} a week for them, and it is worth 10 fame.`));
  add('prov', 'The land', 'prov.march', 'The march', 'Time on the road',
    p('Weeks pass as you march. Every step into a place takes a week, and so does making camp. Before you set out, the map shows how many weeks away any spot is.')
    + p(`${link('fac.stables', 'Stables')} let the column go further in a week, and an ${link('fac.eagle', 'eagle')} sees further ahead of it. While the arena is open, games are still held every ${GAMES_EVERY} weeks, and you miss them if you are not back at its door.`));
  for (const k of ['lair', 'camp', 'ruin']) {
    add('prov', 'Places', 'site.' + k, PLACE_TITLE[k], 'A place of several rooms',
      p(`By its skulls, one to five: ${list(SITE_NAMES[k])}. The farther from town, the harder and the richer.`)
      + rows(PLACE_NODES.map(([a, b], i) => [`${i + 1} skull${i ? 's' : ''}`, `${a} to ${b} rooms, the mouth and the heart among them`]))
      + p(`See ${link('prov.inside', 'Inside a place')}.`));
  }
  add('prov', 'Places', 'prov.inside', 'Inside a place', 'Rooms, openings, the heart',
    p('A lair, a camp or a ruin is several rooms deep. The school goes in at the mouth and on through its openings to the heart, a week a room, and only deeper or out. On the way there are smaller fights, finds, things to settle, bad going and places to rest, and wounds are carried from one room to the next.')
    + p('The chart of a place shows only what has been seen. An old hunter at the tavern sells word of what is inside one that is on your map. Each place can be done only once.'));
  add('prov', 'Places', 'prov.quiet', 'Quiet places', 'Where nobody bars the way',
    p(list(Object.keys(SITE_NAMES).filter(k => !Array.isArray(SITE_NAMES[k])).map(k => SITE_NAMES[k])) + '.') + p('Nothing there has to be fought.'));
  add('prov', 'Places', 'prov.landmarks', 'Landmarks', LANDMARKS.length + ' of them',
    p('The landmarks of the province are where the people of the town send the school: some mornings somebody is waiting by the fountain with work that is not the Guild\'s or the Magistrate\'s.')
    + p(list(LANDMARKS) + '.'));
  add('prov', 'Places', 'prov.fights', 'Fights in the wild', 'No crowd and no mercy',
    p('Whether a man who goes down lives or dies depends on luck and your medicus. Beasts never spare anyone.')
    + p(`A ${trLink('reaver')} hits harder in any fight outside the arena, and a ${trLink('gravewise')} finds more in ruins and tombs.`));

  // ---------- the house ----------
  add('house', 'The family', 'house.debt', 'Debt and heirs', 'How a house falls, and goes on',
    p(`When your money falls below zero the creditors allow ${GRACE_DAYS} weeks of grace, and then take the ludus. The same happens if you lose every man and cannot afford another.`)
    + p(`That is not the end: an heir starts again with whatever the family managed to keep. Legacy points buy a better start (${link('legacy.purse', 'what they buy')}), and one ${link('boon.doctore', 'boon')} of three is chosen and kept for good.`));
  for (const k in LEGACY_TREE) {
    const L = LEGACY_TREE[k];
    add('house', 'Bought with legacy', 'legacy.' + k, L.name, 'Bought at a succession', rows(L.cost.map((c, i) => [`${L.cost.length > 1 ? 'Level ' + (i + 1) + ' ' : ''}<small>${c} points</small>`, L.desc(i + 1)])));
  }
  for (const k in BOONS) add('house', `Boons of the ${ordinal(BOONS[k].tier)} rank`, 'boon.' + k, BOONS[k].name, 'A boon, kept for good',
    p(BOONS[k].desc) + p('One of three is offered at each succession. The better ones are offered to houses that got further.'));

  for (const e of out) e.words = (e.name + ' ' + e.tag + ' ' + e.group + ' ' + e.html.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ')).toLowerCase().replace(/\s+/g, ' ');
  return out;
}
