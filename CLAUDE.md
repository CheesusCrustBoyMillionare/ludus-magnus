# Gladiator: Debt of Blood

A gladiator-school management game that runs in the browser. Plain scripts, no build step, no dependencies:
`index.html` loads `css/style.css` and the scripts in `js/` in order. `desktop/build.ps1` wraps the same files
into `dist/LudusMagnus.exe` (WebView2), and puts Microsoft's Fixed Version WebView2 runtime beside it in `dist/WebView2`
(its version, address and SHA-256 are pinned at the top of the script; the download is kept in `desktop/runtime`). The exe
runs on the runtime Windows has and on its own where there is none (`Browser` in `desktop/Program.cs`); `dist/` with Valve's
`steam_api64.dll` added is the Steam depot. Pushing `main` publishes the game on GitHub Pages.

## Where things are

Scripts are loaded in this order, and each can use anything declared at the top of an earlier one (there are no modules).

| File | What it holds |
| --- | --- |
| `js/lang.js` | The language the game is shown in (`LANG`, chosen in the settings and kept by the browser; `LANGS` names those there are words for) and the asking for words by key (`$t`); loaded before everything else |
| `js/lang_en.js` | The words of the game in English, by key: everything the player reads. Written by `tools/strings.js`; a translation is a file like it (`js/lang_de.js`) |
| `js/data.js` | Static data: styles, origins, traits, gear, facilities |
| `js/sim.js` | Game state `G`, saving, days, economy, bouts, events |
| `js/jobs.js` | Contracts and journeys away from the school |
| `js/wilds.js` | The province: rules only (land, sites, quests, stories) |
| `js/road.js` | What stops the column on the road out in the province (`ROAD_EVENTS`): each event says beside its words the land (`on`, `by`, `off`: names of `roadLand`; one whose words tell of a road says `by: 'road'`), the season (`se`), the distance (`deep`, `near`) and whatever else (`when`) it needs, how likely it is (`odds`), or the earlier one it comes of (`after`, kept with `roadKeep`); which of them comes next is `roadEventId` (none again within `ROAD_REST` weeks, nor before the rest that may happen there have), and what winning a fight begun by one brings is `ROAD_WON`. The test of the road holds what an answer says it changed against what it changed, so an answer names each number it moves |
| `js/saga.js` | The main story, what the uncle owed: its chapters (`SAGA`), raised one at a time by `sagaTick`, and what the family has learned (`G.dynasty.saga`); a chapter met out in the province is a story of a place (`TALES`, with `saga:` the chapter it stands open at) or a place with a way through it (`sagaSites`, `PLACE_MADE.vault`, its cellar `room_vault` in `rooms.js`) |
| `js/combat.js` | The fight: rules and its pixel rendering |
| `js/abilities.js` | Styles and abilities |
| `js/show.js`, `js/sfx.js` | Arena crowd and effects; synthesized sound |
| `js/shade.js` | What the graphics card does to a finished picture (WebGL, `sceneShade`): smoothed edges, air and water that bend, water that mirrors, glow, the mood of the hour; and their switches |
| `js/yard.js`, `js/places.js`, `js/village.js` | The school picture, the town's places, the walkable town |
| `js/province.js` | The province map screen (draws what `wilds.js` rules) |
| `js/lands.js` | Landmark scenes (`LAND_SCENES`), painted like the town's places |
| `js/rooms.js` | The inside of a place (lair, camp, ruin, tomb): the chart of its nodes and the picture of each room (`ROOMS`), staged like a landmark scene |
| `js/intro.js`, `js/art.js` | The opening pictures; icons, item art, portraits, the small pictures over the four figures of the side bar (`sidePic`), and the fitting of a small picture to its place on the page (`dotFit`) |
| `js/codex.js` | The encyclopedia's pages, written out of the tables of the rules (`codexEntries`); its window is `codexModal` in `main.js` |
| `js/steam.js` | The game played from Steam: what the exe says of Steam as the page loads (`steamSaid`), the campaigns kept in the files Steam Cloud carries (`steamStore`, handed out by `saveStore` in `sim.js`), and the deeds told to Steam as achievements (`steamDeeds`). Its other half is class `Steam` in `desktop/Program.cs`, which calls Valve's `steam_api64.dll` when it is beside the exe (in the Steam depot only, never built into the exe) |
| `js/net.js` | A match between two players, each at his own game, each fighting as his own man: the line between the two games (a WebRTC channel opened by two codes the players pass each other: `netInvite`, `netAnswer`), what they say to each other (`netSession`: the lobby, the man each brings as a house code of one man, the word that he is ready) and the fight both step alike (`netMatch`, `netFrame`): the same dice (`netDice`, set as `Math.random` while the fight is made and stepped) and the same hands, done in both games on the same step (`B.duo` in `combat.js`: a man and hands for each side; `duoHear`), with a check of the two every second (`netSum`). Its window is `netModal` in `main.js` |
| `js/mods.js` | Mods that players make: data only (JSON and PNG portraits, never scripts), read from what the exe writes into the page (`modsSaid`, class `Mods` in `desktop/Program.cs`) and from what the browser keeps (the Mods window, `modsModal` in `main.js`), checked (`readMod`, which says what is wrong as `problems`) and laid into the rules as the page loads: origins into `ORIGINS`, gladiators into `MOD_MEN` (the market: `modMarket`; the first day: `modStart`), events into `EVENTS`, portraits into `MOD_ART` (`modBust`, which `drawBust` asks). The guide for those who make them and an example mod are in `modding/` |
| `js/modmaker.js` | The mod maker: a mod made in a window of the game instead of written by hand, held as its files will say it (a draft: `makerDraft` from a mod's files, `makerSource` back to them, checked by `readMod` as any mod is), and written out as a .zip of its folder (`makerZip`). Its window is `makerModal` in `main.js`, opened from the Mods window |
| `js/playtest.js` | What players do, counted and sent to PostHog (`playtestSaw`, called from `ACTIONS`); its key and host (`PLAYTEST`), and its switch |
| `js/main.js` | The interface: the main menu the game opens on, screens, modals, the arena overlay, `ACTIONS` |
| `js/a11y.js` | Keyboard and screen-reader support |

The first ten are the rules and run without a page (`tools/rules.js` names them); the tools and tests play the game through them in Node.

## How the code is written

- Lines are long (often 300+ characters) and the big files are 100 to 900 KB. Do not read a file whole: search for the
  name and read the lines round it (`grep -n -o -E ".{0,100}name.{0,100}"`).
- The words the player reads are not written in the scripts: a script asks for them by key, `$t('sim.importSave.that_file_is_not_a_ludus_magnus')`,
  or `$t('sim.sellMan.name_is_sold_for_p_denarii', { name: g.name, p })` where they have `{name}` and `{p}` in them, and the English is in
  `js/lang_en.js`. Write new text in English where it goes, as before, and run `node tools/strings.js`: it moves each piece into
  that file under a key named for the script and the function it is in, and puts the `$t` call in its place (a string of markup
  keeps its tags in the script and gives up only its words: a run of them with its `<b>` and `<small>`, and the words of a tip or
  a label). Words already there are changed in `js/lang_en.js`. The test suite fails while there is text to move. The tool takes
  for words what reads as words; a one-word string that is shown (`n === 1 ? 'blow' : 'blows'`) is taken where it is put among
  other words or into an element, and a string the tool takes wrongly for words goes in its `KEPT` list. The words in
  `index.html` stay English there and carry their keys (`data-t`, `data-t-title`), which `lang.js` puts into another language.
  A test that reads a script reads it with its English put back (`read` in `tools/test.js`; `readRaw` reads it as it is).
- A button is `<button data-act="name" data-v="...">`; one click listener calls `ACTIONS[name](v, w, el, e)` in
  `main.js`. A sound for it goes in `CLICK_SOUND`.
- What a click does to the game is a rule in `sim.js`, which does the thing whole or not at all and says which (`buyMan`, `sellMan`,
  `freeMan`, `buildUp`, `hireStaff`, `dismissStaff`, `sendGift`); its handler in `ACTIONS` asks the rule and keeps the sound and the
  screen. So a test or a tool can do what the player does. The campaign is written down with `keepGame()`, never in the middle of a fight.
- Whatever is given a new look by being raised, improved or unlocked shows it in one way: its handler in `ACTIONS` asks the rule
  through `upgradeShow(find, change)` (`main.js`), which lays a square with a white line over the thing's picture and for two
  seconds shows the picture as it was and as it is by turns. `find` says where the picture is (its canvas, and its box in a larger
  picture: `yardLook` for a building of the school, `pieceLook` for the piece the smith has in hand); a new kind of thing is given
  such a finder and nothing else.
- An event is put into the table with `addEvents(lot, flags)` (`sim.js`), which refuses a name given twice.
- Screens are rebuilt as HTML strings by `render()`; pictures are canvases painted every frame by their own loops.
- A small picture of the interface (a face, a man as he stands on the sand, a piece of kit) is fitted to the place it has
  on the page as it is painted (`dotFit` in `art.js`): its canvas is given a whole number of its own pixels to the dot for
  the screen it is on, with hard edges from a pixel and a half to the dot and shrunk smoothly under that. So such a canvas
  has a size in the styles or written into it, a line outside (`box-shadow`) and no border where that size is to be all
  picture, and is painted once it is on the page: a window paints its faces after it is shown (`paintModal`). A place too
  small for the whole bust shows the head (`faceWindow`), a whole number of the page's pixels to the dot.
- Where a fight shows a man close (the card before it, a cut-in, the reckoning, the plates, the card beside him) it shows the
  same portrait, cut out of its wall: `closeUp(B, f)` in `combat.js` keeps it for him with its shape in white and in black
  (`drawBust` with its last word, in `art.js`), and `layBust` lays it on the picture a whole number of the canvas's pixels to
  the dot. A beast has a head of its own in the place of a man's bust (`beastBust`, the same 48 dots by 56 with its eyes on
  the rows his are on, and a second with its teeth showing), so whatever shows a man's portrait shows a beast's; a small
  window on it is let down to its muzzle (`faceWindow` with whose face it is). A man with no face of his own has no likeness
  and is the figure of the sand; so is every fight without a page.
- Whoever is no fighter (the lanista of another school, one of the three powers of the town, a man of the household or
  one who asks for a post in it) has a face by the hand that paints the fighters: a stand-in for a man (`folkMan` in
  `art.js`) whose `folk` says of him what a fighter's number, his people and his kit say of a fighter. The eight who are
  designed are in `FOLK` by the name of their house or power; a man of the household has the face of his name and his post
  (`folkFace`, dressed by `FOLK_POST`, with what a name says of a man in `FOLK_NAMED`), and a post that nobody holds is its
  wall with the tool of the post on it (`folkVacant`). A page asks for one with a canvas that says whose
  (`data-folk="house:…"`, `patron:`, `post:`, `hire:`; `folkSaid` in `main.js`), and an event in which one of them speaks
  names him in `EVENT_SPEAKS`. A new house, power or post is given its face there: the test of those who are no fighters
  fails without it. Whoever speaks in the main story and is nobody else's is in `FOLK_SAGA`, named in `SAGA_PEOPLE`
  (`saga.js`; `saga:` in `folkSaid`), and an event of the story says who speaks in it as it is written (`speaks`).
- A man on the sand (`spriteRects` in `combat.js`) is the man of his portrait. Each piece of his kit is painted of the stuff
  of the item that fills its slot (`slotMat` in `sim.js`, which reads `ITEM_MAT` in `data.js`, as his portrait and the smith's
  pictures do); what he has not bought is his school's (`MAT_SCHOOL`) or plain (`MAT_PLAIN`). Only his shape has the dark line:
  what is laid on it (a light, a seam, a strap) goes through the brush with no line (`A`; a band across a limb through the
  `marks` of `limb`, which keep it within the limb), and the test of the men on the sand fails on any that sticks out of him.
  His colours are written as hex (`hexShade`, `mixHex`), so that a man who is struck flushes all over. His helmet is
  `helmRects`, which paints it again where it lies once it is struck off (what lies there keeps its stuff, school and side).
- A beast on the sand is painted a dot at a time on a sheet of its own, in the tones of its coats (`beastRects` in `combat.js`
  with the brushes over it, `bsPut` … `bsMap`), and handed on a row at a time, its body with the dark line and its claws
  without. How it is built is in `BEAST_FORM` and its head, shut and open, is rows of letters in `BEAST_HEAD`; what a fight
  asks about it (how tall for its bar, where its muzzle is for its breath and a net) is read off `BEAST_ART`, so a beast made
  longer or taller says so there, and the test of the beasts on the sand holds the two together. Its marks are its
  portrait's, by the same number (`faceSeed`: `beastMarks`, `beastTorn`).
- Those who watch a fight are painted in the dots of its picture, as the men on the sand are. Each of the crowd has a place
  of his own in the seats, five dots by nine, which he does not come out of as he sits (`drawSpectator` in `combat.js`); who
  he is by his row is `CROWD_SEATS` (`crowdSeat`), and his tones are in the light of his seat (`crowdTones`; `crowdLight` has
  the two lights of an awning). The stands with nobody in them are kept (`B._bare`), and whoever is not sitting still is taken
  out of his seat by them and laid on from the sheet of what he is at (`crowdPose`: the whole crowd painted once in each way of
  `CROWD_POSE`, every one in a cell of eleven dots by fifteen): a new way for the crowd to move is a line there, and keeps within
  the cell. The editor and those about him are drawn dot for dot in `SHOW_FIG` (`show.js`: rows of letters laid with their
  colours by `showFig`, and the dark line round them by `showLay`); whoever of them does not move is kept (`showBoxFolk`). The
  test of the people who watch a fight holds all of it.
- A fight out in the province is fought on one of four grounds (`WILD_GROUND` in `combat.js`: the wood, the crag, the camp,
  the old stones), which the rules name as they begin it (the third thing `wildFight` is given in `wilds.js`; `placeGround`
  for a place). A ground says its turf and its earth for the four seasons, how the two lie, what dust rises off each, and who
  paints it. Its painter is handed the brushes of the day (`P`, made in `wildNear`) and paints with those of the landmarks and
  the rooms, at the size of the men: the scripts they are in come later, so a painter runs only on a page. Whatever stands
  higher than a man's shin has its foot at the far edge of the ground (`WILD_FAR`), as far up the picture as anybody can stand,
  and what is out on the ground lies low. What lies flat (paving, ruts, shade) is painted before `P.floorDone()`; whatever is
  painted after it is a thing, on which no grass grows, no snow lies thin and off which no dust rises (`wildOpen`). Leaf goes
  through `P.leafR` or `P.leaf`, and the wind moves that and nothing else. Snow is the same painting done a second time with
  snow asked for (`wildNear(B, true)`; `renderWildSnow` takes whatever is other than it was): a thing takes it by `P.cap`
  along its top, or by the brush of the scenes it is painted with. What moves in a camp is not in its picture and says where
  it is in `WILD_CAMP`. The hills behind are known from the sky by the row they begin at (`B._crest`), not by their colour.
  The test of the grounds of a fight in the province holds all of it.
- What is written over a fight is laid out on the glass as the fight is drawn (`combat.js`), and nothing written there lies
  on anything else that is. The telling of the fight (`feed`: a line, and the side it is told of) stands under that side's
  plate (`hudTell`: as many lines as there is room for, the newest lowest, never across the middle of the stands, and faint
  while a man stands under them). A word over a man is raised with `fxText(B, f, str, col, how)` and is of one of five kinds
  by what it says and its `how` (a figure; a quiet word, of `FX_QUIET`; a word; `'strong'` for what tells in a fight; `true`
  for a yielding or a verdict). The plate of a move is a `banner` in `vfx`, one to a man. `hudWords` gives each its place:
  the great words first, then the plates, then the rest, each clear of those before it, of the interface (`B._hud`: the two
  plates and the lines) and of the picture's edge, no further from its man than its kind goes (`WORD_REACH`), leaning away
  from his neighbour (`wordSide`) and going with him; they are laid on in the other order, a great word over a plate and a
  plate over a word that is still moving off it. A word with no room waits or is left unsaid, a newer one takes the
  place of one that has been read (`WORD_SEEN`), and what is written of a man under the telling may lie on its lines, which
  have gone faint for him. What was laid out is kept (`B._words`). So a new thing written over the sand comes through one
  of the two (`fxText`, a `banner`) and is never written straight onto the canvas; the crowd's cries (`show.js`) keep off
  `B._hud`. The test of the writing over a fight holds all of it.
- Whoever is no fighter and is seen whole in a picture (the yard, a place of the town, a landmark, a room, an opening picture) is
  painted by `yardPerson` in `yard.js`, in the hand that paints the men on the sand: he is set down as they are (`_spr`) and laid on
  the picture line first (`personLay`). Only his shape has the dark line, which is the first brush (`P`; `U` for what is over his
  belt and rises as he breathes and strides); what is laid on his shape is the second (`A`, `V`) and keeps within him. Only what the
  picture is seen through (a veil, the string of a bow) may hang off him. Who he is besides is read off his colours while nothing else
  is said of him (`personKind`: one in four is a woman in her gown, and there are beards, bald heads, cloaks), so one the scene knows
  for a man says `staff: 1` and a woman `long: true`; one of the school's own says the number of his face (`seed: faceSeed(g)`) and
  has its hair, beard and scar; a statue says its `stone`. His head is `personHead`, which whoever sits on the ground, lies there
  or is in water to his shoulders has too (`landSitter`, `landLier`, `landBather` in `lands.js`). What a scene has on him or has
  him do is of him, and is said as he is asked for: where his hands are (`hand`, and `far` for the arm behind him), how he holds
  his head (`face: 'up'` or `'down'`, `shut`, `turn`), a rod or a line in his hand (`held`), and anything else through
  `on: (P, A, arm) => …` (the two brushes, and an arm of his own out to where it is told; `soldierKit`, `shieldOn` and `strawHat`
  are such). It is never painted over him afterwards: the brush of a place keeps that off him, and painted past the brush it has
  no line, stays where it was as he breathes, and is neither cut out for a sign nor lit with him. So a landmark tells its party what the school's men do there as each is asked for (`landParty`:
  `pose` for one at his work, `holds` for what one who sits has in his hand, `afoot` for one on his feet; `landSpade`, `landStick`,
  `landTablet`, `landBare` and `landSpar` are such), and what flies off anybody (a chip, a clod) is the place's and keeps a dot
  clear of him, or is his and is said in a colour the picture is seen through (water running off him). The test of the people of
  the town and the country paints every scene there is (`everyScene`, in the helpers of the tests: a landmark in every state of its
  story, and with whoever each quest sets waiting at one), walks the school into every landmark and puts it to each business there
  is there (`schoolAbout`), and fails on anything laid on anybody that sticks out of him, and on a small solid thing painted by hand
  on anybody or on his line while his turn of a place's painting lasts (a flame of `E.flame` is not looked at).
- Whatever goes on four legs and is seen whole in such a picture (a mule, a horse, a dog, a sheep, a goat, the pig, a cat, a fox,
  and the four that fight) is painted by `yardAnimal` in `yard.js`, in the hand of the beasts on the sand: a dot at a time on their
  sheet with their brushes, handed on a row at a time, and laid on the picture line first as a person is. So it has the people's
  line, their light and their shadow, and is cut out for a sign as they are. It is drawn to a man's measure (he stands 38 dots, and
  a mule's back comes to his chest). How each of the scenes' own is built is in `ANIMALS`, on the measures of `BEAST_FORM`, its
  head as rows of letters; the four that fight are the figures of the sand themselves, in another coat where one is asked for
  (`beastCoated`). What it does is said as it is asked for (`moving` and `walk`, `graze` and `over`, `low`, `lie` and `up`, `wag`),
  and so is what is on it (`load`, `rider`, `on: (P, A, back) => …`): nothing is painted over it afterwards. A scene asks through
  its brush, `E.animal(kind, x, y, d, o)`, which gives it its depth, its light and the ground under it: one that stands still is
  in the way as a person is (`open: true` for one that is walked through, `deep` for one that goes further back), one painted
  while a thing is painted is of that thing, and one up on a thing painted before it says that thing's `foot`. A place of the town
  with something standing where its cat would sit says where it sits instead (`cat: [x, y, d]`). The yard asks through its own
  `animal`. The scene check takes an animal for somebody. The test of the animals of the scenes paints every scene there is
  (`everyScene`) and fails on a kind that stands in none, on one painted past the brush, and on anything laid on one that sticks
  out of it.
- In the picture of a place, a thing that can be walked behind says where its foot is as it is painted (`E.stands(y)` … `E.stands()`;
  `E.at(y, fn)` for one painted late; a list of people goes through `E.byDepth`), and whoever stands further up the picture is then
  painted behind it. The map of the town does the same in `villageLayer` (`foot = …`), and the land of the province in
  `provLandSteps` (`house(foot)` … `house()`; a tree or a tower is kept in `overs` instead). A new thing without its foot is walked over.
- In a place of the town, a landmark or a room that foot is also where nobody may walk: the ground under the thing, as wide
  as what of it comes down to its foot and three dots back. Nothing else is written for the walker. `E.stands(y, { deep: n })`
  for a thing that goes further back or stands against the wall, `{ open: true }` for one that is walked through (a cat),
  `E.shut(x0, y0, x1, y1)` for ground shut with nothing standing on it (water, a bed of herbs); whoever stands still is in the
  way by himself. One of a list painted by `E.byDepth` says the same in a third place (`[y, fn, { deep: n }]`). What lies flat
  on the ground is painted in `E.bare`.
- Whoever stands in such a picture is before whatever the place paints after him, unless that says a foot as near as his or
  nearer: the brush of a place (`R`, and all that paints through it) keeps what it paints off the dots of whoever was painted
  before it, his dark line too. So which of a man and a thing a scene happens to paint first does not decide which is in front,
  and what says no foot (the ground, a wall and what hangs on it, anything in `E.bare`) is behind everybody. One who stands
  behind what the place goes on to paint says so as he is asked for (`behind: true`: a keeper behind his counter, a sentry
  behind a palisade, a lion behind its bars); what hangs in the air before whoever is there is painted in `E.air(() => …)` (a
  spark, bees, the mark over a spot). Of two things the later is still over the earlier, and what a helper paints straight onto
  the canvas is kept off nobody: the scene check lists that.
- `node tools/scenes.js` paints every such scene, a landmark in every state of its story, a room with every look of its ways
  out, and the places of the town in the first forty weeks of a campaign the auto-player plays (`--campaign`: in every week of
  it, as the full run of the tests does): who stands in a place of the town and what is set up in it goes by the week, a queue
  on a day of games, the lot of an auction, and a week nobody painted is a week nobody looked at. It lists a thing painted with
  no foot (it is walked over) or something painted on somebody who stands nearer. The tests fail on any, so a thing added to a
  scene is given its foot until that tool has nothing to say of it.
- A picture is painted on a 2D canvas and then handed to the graphics card (`sceneShade(cv, unit, smooth)`, as the last thing its
  frame does; in a fight, before the interface is written over it). What the card needs to know is said while the picture is painted:
  its hour and weather (`shadeMood`), and in a place, a landmark or a room its fires and its water. A flame painted with `E.flame`
  heats the air by itself; a fire painted by hand says `E.heat(x, y, w, h, k)`. Water says `E.water(x, y, w, h)` (`{ round: true }` for
  a pond) once the last of it is painted: whatever is painted over it afterwards, or comes to stand in it, is not water and stays still,
  and is seen in the water upside down, as is whoever stands behind it (by the foot he said). `{ far: true }` for water that goes back
  to the end of the ground (a sea, a marsh, a river seen across), so that the far shore and the hills are seen in it too.
  Elsewhere the same is said with `shadeHeat`, `shadeWater` and `shadeRing` (a blow's ring: the `push` of `vfx` in combat.js).
  The map of the province hands over a sheet of its water instead (`shadeWash`): the land keeps it (`prov.wash`), read off the land
  once it is painted, a dot being water if it is the colour of water (`provWet`) on or beside a tile of water. So a thing painted on
  the land's water in any other colour holds still by itself, and one painted in water's colours moves with it. A dark plate
  written on the glass over the map (a name, the dial, a line at the foot) says `provDry(ctx, x, y, w, h)` as it is filled, or it
  swims with the sea under it.
- What every landmark's scene says the same way is said once, over `landMarks` in `lands.js` (`landHere`, `landStory`, `landFolk`,
  `landUsed`, `landWayOut`, `landBand`, `landShown`). A landmark's picture on the map is in `provMarks` (and what is added to it in
  `provAvenue`, `provDress`, `provGreater`), over `provLandSteps` in `province.js`, which hands them its brushes.
- A match between two players (`net.js`) is the same fight in two games, so whatever a step of a fight does must come out
  the same in both: nothing in the rules of a fight may read what is only one game's (the campaign, the settings, the
  weather or hour it is painted in, anything the picture keeps), or ask after `B.me` and `B.inp` other than as the man
  being moved (in a match they are each side's in turn: `duoAs`). The test of a match between two players plays one through.
- `typeof X !== 'undefined'` guards are there because tests load only some of the scripts. Keep them in the rules scripts.
- Comments are plain sentences saying what a thing is for. Match that.
- Saves are in `localStorage` (through `saveStore()`, which is Steam's files when the game is played from Steam) and old saves are upgraded on load (`sim.js`); a change to the shape of `G` needs an upgrade step and a test.
- `tools/test.js` reads some source text directly (it cuts pieces out of scripts between two names). If a test fails after
  code was moved or renamed, look there first.
- A test of the interface plays the whole game on a stand-in page: every script, the real `ACTIONS` and `render()`
  (`wholeGame()` in `tools/test.js`; `drawingGame({ whole: true })` in `tools/page.js`).

## Working on it

```
node tools/serve.js                 # dev server on :8137 that caches nothing (also the "ludus-magnus" preview config)
node tools/serve.js --mods modding  # the same, with the mods in that folder as the exe would have them (modding/example-mod)
node tools/test.js --only province  # only the checks with that in their names: a second or two
node tools/test.js --quick          # all rule checks: about half a minute
node tools/test.js                  # everything, with the balance campaigns and the exe: about two minutes
node tools/strings.js               # moves new text out of the scripts into js/lang_en.js (--check: whether there is any; part of the tests)
node tools/unused.js                # lists globals, locals, handlers and styles that nothing uses (part of the tests)
node tools/scenes.js market         # where a thing in that scene is walked through, painted over, shuts the ground behind it or is painted on somebody (part of the tests)
node tools/pictures.js market       # whether those pictures are painted as at the last commit, order for order (all 5,000 without a word: 20 seconds)
node tools/frames.js --from main    # what a frame of the busiest scenes costs in a real browser, now and at that commit (needs Playwright)
node tools/frames.js --dots --from HEAD   # whether every canvas of those scenes is the same as at that commit, dot for dot
node tools/stamp.js                 # writes file fingerprints into index.html: run last, before committing
powershell -ExecutionPolicy Bypass -File desktop\build.ps1   # rebuild the exe after game files change
```

- The full suite fails while `index.html` is unstamped or the exe is older than the game files. Order: edit, test with
  `--only` or `--quick`, stamp, build the exe, run the full suite.
- A successful exe build does not show that the exe works: the full suite (or `node tools/check-exe.js`) launches it.
- When something is replaced, delete what it replaced, with its styles and its test. `tools/unused.js` fails the suite otherwise;
  a name kept on purpose goes in its `KEPT` list with the reason.
- A change that is to leave the pictures alone (painting code tidied, moved or shared out) is shown to with `tools/pictures.js`: it
  ends with 1 if any order given to any canvas is other than it was. `--keep f.json` before a change and `--with f.json` after it
  compare two states of the scripts as they stand. A change that paints the same dots in fewer blocks it cannot pass: that is
  shown dot for dot (as the test of the light on a body does), and in the browser with `tools/frames.js --dots`.
- What a frame costs is mostly how many blocks it lays: on a machine that paints without a graphics card a block of one dot
  costs about what a big one does. So what is the same from one frame to the next is painted on a sheet once and laid
  whole (`sceneKeep`, `sceneLay`), and what is worked out afresh in many blocks may be worked out as dots on a sheet and
  laid at once (the sky, `skyStrips`), where the canvas says it may be (`sceneKeeps` in `yard.js`: a canvas of the page's
  own, in whole pixels to the unit, with no shadow, no filter and no brush of a place over its fillRect). The stand-in
  page the tests paint on is still told every block, so what the checks read off the blocks is as it was.
- Other tools: `tools/autoplay.js` and `tools/race.js` play whole campaigns, `tools/duels.js` and `tools/hands.js` measure
  fights, `tools/kit.js` what each grade of armour and weapons does for each style, `tools/a11y-audit.js` checks contrast in the browser, `tools/frames.js` times the busiest scenes in a browser. Each says how to run it at its top.
