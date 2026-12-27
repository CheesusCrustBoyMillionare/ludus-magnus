# To do

What is still to be done to the game, as its owner wrote it down. See [Completed](#completed) for finished items and their pull requests.

## Game notes

- [ ] Model a place after Blackreach in Skyrim, or the caves of Avowed.

## Roadmap

- [ ] Content
- [ ] Combat
- [ ] Graphics
- [ ] Multiplayer (begun: a live match between two players, joined by codes, in `js/net.js`; not yet through Steam)
- [ ] A tool for making mods
- [ ] Improve where wandering enemies stand and the paths they take
- [ ] Cutscenes

## References

- [UI audit](docs/ui-audit.md) — Arena booking (01–03, PR 100), combat decisions and reports (04–06, PR 103), gladiator profiles (07–08, PR 105), school management (09, PR 106), rank-up and perks (10, PR 107), giving a fighter freedom (11, PR 108), market and auction (12, PR 109), blacksmith and forge (13, PR 110), contracts and journeys (14, PR 111), assignment returns (15, PR 112), patrons and favours (16, PR 113), rival houses (17, PR 114), tavern activities (18, PR 115), visiting houses (19, PR 116), a match with a friend (20, PR 117), Chronicle and Annals (21, PR 118), Deeds, Records, Men and Dynasty (22, PR 119), event choices and replies (23, PR 120), the full map and inset map (24, PR 121), local arrival and landmark panels (25, PR 122), room exploration (26, PR 124), the welcome and steward tour (27, PR 125), cinematic playback (28, PR 126), house collapse and inheritance (29, PR 127), victory and the Emperor’s reward (30, PR 128), final defeat and starting over (31, PR 129), installed mods (32, PR 130), Mod Maker projects and origins (33, PR 131), the gladiator editor (34, PR 132), the event and effect editor (35, PR 133), the persistent campaign sidebar (36, PR 134), tooltips and comparison cards (37, PR 135), navigation and focus (38, PR 136), save failure and update banners (39, PR 137) and reusable dialogs and feedback (40, PR 138) are complete.
- [Pixel art inventory](docs/art-checklist/Ludus-Magnus-Art.md) — 455 entries in 22 sections. Latest completed pass was the two watermills of the Long Meadows, their turning wheels and millraces (B13, [PR 208](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/208)).

## Completed

### Game notes

- [x] Cut the guide before a first fight down to the controls (PR 7).
- [x] Say how what that guide no longer explains is to be taught (the steward's fight hints in `FIGHT_HINTS`, `js/main.js`).
- [x] One animation for whatever is upgraded or unlocked and looks different after: a transparent square with a white
      line round its picture, which blinks between the old look and the new for a couple of seconds (PR 9: the school's
      buildings and a piece the smith reforges).
- [x] That animation on the training ground, the shrine, the granary and the forge (PR 15).
- [x] That animation on whoever is hired or raised in the household, a man given kit, and a piece fitted at the forge.
- [x] Work on a storyline (PR 14: the main story, Acts I to IV and its endings, in `js/saga.js`).
- [x] Look at the old battlefield scene for improvements, and give depth to where the debris lies.
- [x] A bounty is not posted on top of a place that can be gone into (PR 7).
- [x] Say in the game what a gathered heavy blow is (PR 10 took the heavy blow out of the fight).
- [x] A gladiator's journey marked on the map led to a landmark with nothing of the journey in it (PR 7).
- [x] Find and fix the other bugs with going into locations (PR 44: every place of the province, the town's places outside
      the walls and home were gone into by a click, from the list and by the landmark's button, left and gone into again;
      the list did nothing when sent to where the column stood, and the cellar under the colossus skipped its picture).
- [x] Rework the equipment: revise the stats of armour and weapons now that combat has changed, and have each kind of
      gladiator wear only the kinds of armour his kind normally wears (PR 51).

### Roadmap

- [x] Tutorial rework (PR 72: choose a gladiator, fight or watch a safe bout, set training and follow the steward to the games).
- [x] Fatality rework (PR 81: finishing moves on the sand, with a separate switch for close-ups).
- [x] Balance the weapons: dual blades very fast with a short reach, spears slow with a long reach and high damage (PR 13;
      the styles evened out at high budgets in PR 28)
- [x] Province UI (PR 88 for the map and PR 89 for the expedition panel)
- [x] Save menu overhaul (PR 93)
- [x] The village's various UI: clean up, and move each to the most sensible place (PR 92)
- [x] Main quest (PR 14)
- [x] Menus (PR 85 for the title screen, PR 93 for saves and PR 94 for the pause menu and settings)
- [x] Maybe expand the map (PR 49: the silver mine, the posting station and the smugglers' cove, and the story that joins two of them)
- [x] Steam SDK: achievements and Steam Cloud saves (PR 16), and the WebView2 runtime shipped with the game (PR 27)
- [x] Mods: gladiators, origins, events and portraits from mod folders, with a guide in `modding/` (PR 25)
- [x] Combat UI (PR 87: house standards and portraits at the entrance, team panels and a crowd gauge during the fight, and a salute to the victor).
- [x] Lore and story journal (PR 97)
- [x] Quest log rework (PR 95)
