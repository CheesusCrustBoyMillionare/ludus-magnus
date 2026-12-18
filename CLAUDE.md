# Ludus Magnus

A gladiator-school management game that runs in the browser. Plain scripts, no build step, no dependencies:
`index.html` loads `css/style.css` and the scripts in `js/` in order. `desktop/build.ps1` wraps the same files
into `dist/LudusMagnus.exe` (WebView2). Pushing `main` publishes the game on GitHub Pages.

## Where things are

Scripts are loaded in this order, and each can use anything declared at the top of an earlier one (there are no modules).

| File | What it holds |
| --- | --- |
| `js/data.js` | Static data: styles, origins, traits, gear, facilities |
| `js/sim.js` | Game state `G`, saving, days, economy, bouts, events |
| `js/jobs.js` | Contracts and journeys away from the school |
| `js/wilds.js` | The province: rules only (land, sites, quests, stories) |
| `js/combat.js` | The fight: rules and its pixel rendering |
| `js/abilities.js` | Styles and abilities |
| `js/show.js`, `js/sfx.js` | Arena crowd and effects; synthesized sound |
| `js/shade.js` | What the graphics card does to a finished picture (WebGL, `sceneShade`): smoothed edges, air and water that bend, water that mirrors, glow, the mood of the hour; and their switches |
| `js/yard.js`, `js/places.js`, `js/village.js` | The school picture, the town's places, the walkable town |
| `js/province.js` | The province map screen (draws what `wilds.js` rules) |
| `js/lands.js` | Landmark scenes (`LAND_SCENES`), painted like the town's places |
| `js/rooms.js` | The inside of a place (lair, camp, ruin, tomb): the chart of its nodes and the picture of each room (`ROOMS`), staged like a landmark scene |
| `js/intro.js`, `js/art.js` | The opening pictures; icons and item art |
| `js/codex.js` | The encyclopedia's pages, written out of the tables of the rules (`codexEntries`); its window is `codexModal` in `main.js` |
| `js/main.js` | The interface: the main menu the game opens on, screens, modals, the arena overlay, `ACTIONS` |
| `js/a11y.js` | Keyboard and screen-reader support |

The first six are the rules and run without a page (`tools/rules.js` names them); the tools and tests play the game through them in Node.

## How the code is written

- Lines are long (often 300+ characters) and the big files are 100 to 900 KB. Do not read a file whole: search for the
  name and read the lines round it (`grep -n -o -E ".{0,100}name.{0,100}"`).
- A button is `<button data-act="name" data-v="...">`; one click listener calls `ACTIONS[name](v, w, el, e)` in
  `main.js`. A sound for it goes in `CLICK_SOUND`.
- What a click does to the game is a rule in `sim.js`, which does the thing whole or not at all and says which (`buyMan`, `sellMan`,
  `freeMan`, `buildUp`, `hireStaff`, `dismissStaff`, `sendGift`); its handler in `ACTIONS` asks the rule and keeps the sound and the
  screen. So a test or a tool can do what the player does. The campaign is written down with `keepGame()`, never in the middle of a fight.
- An event is put into the table with `addEvents(lot, flags)` (`sim.js`), which refuses a name given twice.
- Screens are rebuilt as HTML strings by `render()`; pictures are canvases painted every frame by their own loops.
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
- `node tools/scenes.js` paints every such scene, a landmark in every state of its story and a room with every look of its
  ways out, and lists a thing painted with no foot (it is walked over) or after somebody who stands nearer. The tests fail on
  any, so a thing added to a scene is given its foot until that tool has nothing to say of it.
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
- `typeof X !== 'undefined'` guards are there because tests load only some of the scripts. Keep them in the rules scripts.
- Comments are plain sentences saying what a thing is for. Match that.
- Saves are in `localStorage` and old saves are upgraded on load (`sim.js`); a change to the shape of `G` needs an upgrade step and a test.
- `tools/test.js` reads some source text directly (it cuts pieces out of scripts between two names). If a test fails after
  code was moved or renamed, look there first.
- A test of the interface plays the whole game on a stand-in page: every script, the real `ACTIONS` and `render()`
  (`wholeGame()` in `tools/test.js`; `drawingGame({ whole: true })` in `tools/page.js`).

## Working on it

```
node tools/serve.js                 # dev server on :8137 that caches nothing (also the "ludus-magnus" preview config)
node tools/test.js --only province  # only the checks with that in their names: a second or two
node tools/test.js --quick          # all rule checks: about half a minute
node tools/test.js                  # everything, with the balance campaigns and the exe: about two minutes
node tools/unused.js                # lists globals, locals, handlers and styles that nothing uses (part of the tests)
node tools/scenes.js market         # where a thing in that scene is walked through, painted over or shuts the ground behind it (part of the tests)
node tools/pictures.js market       # whether those pictures are painted as at the last commit, order for order (all 5,000 without a word: 20 seconds)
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
  shown dot for dot (as the test of the light on a body does).
- Other tools: `tools/autoplay.js` and `tools/race.js` play whole campaigns, `tools/duels.js` and `tools/hands.js` measure
  fights, `tools/a11y-audit.js` checks contrast in the browser. Each says how to run it at its top.
