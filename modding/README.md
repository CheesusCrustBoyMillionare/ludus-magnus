# Making mods for Gladiator: Debt of Blood

A mod adds things to the game: **gladiators** who turn up at the slave market (with portraits of their own if you
like), new **origins** for the men of the market to come from, and **events** that ask you a question and do what
your answer says.

A mod is only data, JSON files and PNG pictures. It can't run code, so you can share it freely and play anyone
else's without worrying about it.

The folder `example-mod` next to this guide uses everything described here. The quickest way to start is to copy it,
rename it and change it.

## The mod maker

You don't have to write the files by hand. On the main menu choose **Mods**, then **Make a mod**: the mod maker has a
tab for what the mod is and one each for its gladiators, origins and events, with a field for everything this guide
describes. A gladiator is shown as the game paints him as you change him, and the box under the tabs says what the
game makes of the mod as it stands, and anything wrong with it.

- **Save his face** saves the game's own portrait of a gladiator as a 48 by 56 PNG, without the wall behind him, ready
  to paint over. **Choose a picture** gives him the portrait you painted.
- **Put it in the game** keeps the mod in the game as **Add a mod folder** does. Load the game again to play with it.
- **Save as a .zip** saves the mod's folder. Unpack it into a mods folder (see below), or hand it on.
- **Edit**, beside any mod in the Mods window, or **Open a mod** in the maker, opens a mod already made, such as
  `example-mod`, to change it or to start your own from it. Change its `id` if you make a new mod from someone else's.

The mod you are making is kept between visits. Whatever the maker makes is a mod like any other, made of the files
described below, so you can open them and change them by hand as well.

## Where mods go

| Where you play | How to add a mod |
| --- | --- |
| The desktop game (and Steam) | Put the mod's folder in a `mods` folder next to `LudusMagnus.exe`, or in `%LOCALAPPDATA%\LudusMagnus\mods` (the game creates that one). |
| The browser | On the main menu choose **Mods**, then **Add a mod folder**, and pick the mod's folder (or a folder that holds several mods). The browser keeps a copy, so the folder isn't needed afterwards. |

Mods are read when the game loads. After adding, removing or switching a mod on or off, use **Load the game again to
apply** in the Mods window (or restart the game). The Mods window lists every mod it found, what each adds, and
anything wrong with one. A mistake never stops the game: the broken part is left out and the window tells you why.

### Trying a mod while you make it

If you have the game's source, `node tools/serve.js --mods path/to/your/mods` serves the game on
http://localhost:8137/ as if those mods were in the desktop game's mods folder. Reload the page to see each change.

## The files of a mod

```
my-mod/
  mod.json          what the mod is (required)
  gladiators.json   its gladiators (optional)
  events.json       its events (optional)
  origins.json      its origins (optional)
  art/...png        its portraits (any names and subfolders you like)
```

Instead of the three optional files you can put `"gladiators"`, `"events"` and `"origins"` lists straight into
`mod.json`.

### mod.json

```json
{
  "id": "sons-of-scythia",
  "name": "The Sons of Scythia",
  "version": "1.0",
  "author": "Your name",
  "about": "One or two sentences shown in the Mods window."
}
```

`id` is the mod's name for the game: lowercase letters, numbers and dashes. Two mods with the same id can't both be
on. Change the id when you copy the example.

### Text in other languages

Any piece of text (a name, a title, a line of an event) can be a plain string or one string per language:

```json
"title": { "en": "An old gladiator at the gate", "de": "Ein alter Gladiator am Tor" }
```

The game picks the language it's played in, and falls back to `en`.

In an event's text, `**words**` are shown in bold. Nothing else is read as markup.

## Gladiators

`gladiators.json` is a list. Only `id` and `name` are required. Anything you leave out is made the way the market
makes any man.

```json
{
  "id": "skilouros",
  "name": "Skilouros",
  "style": "thraex",
  "origin": "Scythia",
  "stats": { "str": 9, "agi": 14, "skl": 11 },
  "potential": { "str": 3, "agi": 5, "skl": 4 },
  "traits": ["quick", "keen"],
  "hair": "#a8742e",
  "face": 41,
  "weapon": 2,
  "story": "A horse-archer of the steppe, sold south after a raid that went wrong.",
  "portrait": "art/skilouros.png",
  "portraitBare": "art/skilouros-bare.png",
  "chance": 0.35,
  "week": 3
}
```

| Field | What it does |
| --- | --- |
| `id` | His name in the mod, used by events (`recruit`). Unique in the mod. |
| `name` | Up to 20 letters, numbers, spaces, dots and dashes. |
| `style` | `murmillo`, `thraex`, `retiarius`, `hoplomachus` or `dimachaerus`. |
| `origin` | One of the game's origins (`Gaul`, `Thrace`, `Numidia`, `Germania`, `Hispania`, `Greece`, `Britannia`, `Syria`) or one a mod adds. |
| `stats` | Strength, agility and skill, 1 to 30 each, as `{ "str", "agi", "skl" }` or `[str, agi, skl]`. The men at the first markets have about 15 to 25 in all; each skill can grow to 30. |
| `potential` | How fast he learns, 1 to 5 stars: one number, or one for each skill. |
| `traits` | Traits he is born with, by their ids in `js/data.js` (`TRAITS`), such as `brute`, `quick`, `ironhide`, `showy`, `keen`, `disciplined`, `tireless`, `lionheart`, `steady`, `duelist`, `teacher`, `lazy`, `frail`, `nervous`. Traits that are earned in the game (the ones marked `special`) can't be given. |
| `skin`, `hair` | His colours, as `#rrggbb`. By default they come from his origin. |
| `face` | 0 to 96: picks the face, hair and beard the game draws for him (try a few). |
| `weapon` | The quality of the weapon he comes with, 0 (worn) to 6 (the best). |
| `story` | The first line of his story in his dossier. |
| `portrait`, `portraitBare` | His portrait, and how he looks with his helmet struck off in a fight (optional). See [Portraits](#portraits). |
| `price` | His price at the market in denarii. By default it's worked out like anyone else's. |
| `chance` | 0 to 1: the chance he is at each week's market once he can be (default 0.25). Use 0 for a man who only comes through an event. |
| `week` | The first week he can turn up (default 1). |
| `tier` | The arena the school must have reached first: 0 is the Village Pits (the default), 1 the Provincial Arena, 2 the City Amphitheatre, 3 the Great Arena. |
| `start` | `true`: he joins every new campaign on its first day, if there's a cell for him. |

A mod's gladiator comes to the market until he joins a school, and never again in that campaign after that.

## Portraits

A portrait is a PNG of **48 by 56 pixels**, the same size the game paints its own portraits. Give it a transparent
background: the game puts its own wall behind it (and leaves the wall out where a fight shows him on a card of its
own). Bigger pictures in the same shape, such as 96 by 112, are shrunk to fit, but pixel art looks best at exactly 48
by 56. Each picture can be up to 256 KB, though a portrait is usually 1 or 2 KB.

`portrait-template.png` next to this guide is one of the game's own portraits on a transparent background. Paint over
it so that his head sits where the game expects: the small views of a portrait (the lists, the bar at the side) zoom
in on his face, with his eyes on row 23.

The portrait is used everywhere he is shown close up: the market, his dossier, the lists, events, and in a fight. On
the sand he is still the game's small figure, in his own colours (`skin`, `hair`, `face`).

## Origins

`origins.json` adds origins the market draws its men from, or adds names and hair colours to one the game has.

```json
[
  { "name": "Scythia", "skin": "#e6bc96", "hair": ["#a8742e", "#6e4422"], "names": ["Skilouros", "Palakos", "Saulios"] },
  { "name": "Thrace", "names": ["Seuthes", "Rhoemetalces"] }
]
```

A new origin needs `skin`, at least one `hair` colour and some `names` (give it eight or so, or men will share names).
It's then as common at the market as each of the game's own.

## Events

Every few weeks something happens at the school and you're asked what to do about it. `events.json` adds to what can
happen.

```json
{
  "id": "rider",
  "title": "A rider from the steppe",
  "text": "A Scythian offers to race **{man}** round the yard, his horse against your man, for {cost} denarii a side.",
  "scene": "ludus",
  "man": "best",
  "cost": [30, 20],
  "when": { "week": 2, "denarii": 30 },
  "chance": 0.5,
  "options": [
    {
      "label": "Take the bet",
      "pay": "cost",
      "odds": 0.4,
      "effects": { "denarii": 60, "manMorale": 12, "manTrain": { "agi": 2 } },
      "result": "{man} wins by a stride.",
      "otherwise": { "effects": { "manMorale": -6 }, "result": "The pony wins easily." }
    },
    { "label": "Close the gate on him", "result": "He rides on to the next school." }
  ]
}
```

| Field | What it does |
| --- | --- |
| `id`, `title`, `text` | Required. |
| `man` | Who the event is about, as `{man}` in its text: `fit` (a man fit to fight), `best` (the strongest of them), `home` (any man at the school) or `any`. Needed for the `man…` effects. |
| `house` | `true`: the event names a rival school, as `{house}` and `{lanista}`. Needed for `feud`. |
| `cost` | A sum of money, as `{cost}`: denarii, or `[denarii, more for each arena reached]`. |
| `when` | What must be so for it to happen: `week`, `denarii`, `fame`, `tier`, `men` (at least this many fit men), `feud` (a rival's grudge at least this high: that rival is the one named), `favour` (`{ "temple": 30 }`). |
| `chance` | 0 to 1: even when it could happen, how often it's put in the draw (default 1). |
| `once` | `true`: it happens at most once a campaign. |
| `scene` | The picture over it: `ludus`, `market`, `smith`, `facilities`, `patrons`, `arena` or `rivals`. |
| `speaks` | Whose face is shown as the one speaking: `house` (the rival lanista), `patron:magistrate`, `patron:guild` or `patron:temple`. |
| `options` | One to four answers. |

Text can use `{man}`, `{cost}`, `{house}`, `{lanista}` and `{school}` (the player's school).

### Answers

| Field | What it does |
| --- | --- |
| `label` | The button. Unless you set `"summary": false`, the game adds what it costs and does, in brackets, as its own events do. |
| `pay` | Denarii it costs, or `"cost"`. The answer can't be chosen without the money. |
| `effects` | What it does (below). |
| `result` | What is said afterwards. The game also lists everything that changed. |
| `odds` and `otherwise` | A gamble: with the chance `odds` (0 to 1) it does `effects` and says `result`; if not, it does and says what `otherwise` holds. |

### Effects

| Effect | What it does |
| --- | --- |
| `denarii` | Money, + or - (or `"cost"` / `"-cost"`). |
| `fame` | The school's fame. |
| `morale` | Every man's morale. |
| `fatigue` | Every fit man's fatigue (negative rests them). |
| `favour` | The patrons' favour: `{ "magistrate": 3, "guild": -2, "temple": 5 }`. |
| `feud` | The named rival's grudge against you. |
| `manMorale`, `manFatigue`, `manXp`, `manFame` | The same, for the man the event is about. |
| `manInjury` | Lays him up for this many weeks. |
| `manTrain` | Practice in his skills: `{ "str": 1, "agi": 2 }`. |
| `manTrait` | Gives him a trait, by its id. |
| `story` | A line added to his story. |
| `recruit` | The id of one of the mod's gladiators, who joins the school (if there's a free cell and he hasn't joined before). |

## Saves

A campaign keeps what a mod gave it. A gladiator who joined stays in the school, with his stats and his story, even
if the mod is later removed (he's then drawn by the game, without his portrait). An event of a removed mod simply
doesn't happen any more.
