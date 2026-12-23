# To do

What is still to be done to the game, as its owner wrote it down. A thing that is done is ticked and says where.

## Game notes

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
- [ ] Model a place after Blackreach in Skyrim, or the caves of Avowed.
- [x] A gladiator's journey marked on the map led to a landmark with nothing of the journey in it (PR 7).
- [x] Find and fix the other bugs with going into locations (PR 44: every place of the province, the town's places outside
      the walls and home were gone into by a click, from the list and by the landmark's button, left and gone into again;
      the list did nothing when sent to where the column stood, and the cellar under the colossus skipped its picture).
- [x] Rework the equipment: revise the stats of armour and weapons now that combat has changed, and have each kind of
      gladiator wear only the kinds of armour his kind normally wears (PR 51).

## Roadmap

- [x] Tutorial rework (PR 72: choose a gladiator, fight or watch a safe bout, set training and follow the steward to the games).
- [x] Fatality rework (PR 81: finishing moves on the sand, with a separate switch for close-ups).
- [x] Balance the weapons: dual blades very fast with a short reach, spears slow with a long reach and high damage (PR 13;
      the styles evened out at high budgets in PR 28)
- [x] Province UI (PR 88 for the map and PR 89 for the expedition panel)
- [x] Save menu overhaul (PR 93)
- [x] The village's various UI: clean up, and move each to the most sensible place (PR 92)
- [ ] Content
- [x] Main quest (PR 14)
- [ ] Combat
- [x] Menus (PR 85 for the title screen, PR 93 for saves and PR 94 for the pause menu and settings)
- [x] Maybe expand the map (PR 49: the silver mine, the posting station and the smugglers' cove, and the story that joins two of them)
- [ ] Graphics
- [x] Steam SDK: achievements and Steam Cloud saves (PR 16), and the WebView2 runtime shipped with the game (PR 27)
- [ ] Multiplayer (begun: a live match between two players, joined by codes, in `js/net.js`; not yet through Steam)
- [x] Mods: gladiators, origins, events and portraits from mod folders, with a guide in `modding/` (PR 25)
- [ ] A tool for making mods
- [ ] Improve where wandering enemies stand and the paths they take
- [ ] Cutscenes
- [x] Combat UI (PR 87: house standards and portraits at the entrance, team panels and a crowd gauge during the fight, and a salute to the victor).
- [x] Lore and story journal (PR 97)
- [x] Quest log rework (PR 95)

## Recommended remaining roadmap

The remaining UI work is listed in priority order.

- [x] **1. Arena booking** — Bout selection, wagers, tournaments, standings ([PR 100](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/100))
- [ ] **2. Combat reports** — Victory, defeat, practice results, combat logs
- [ ] **3. Gladiator profiles** — Stats, abilities, equipment, history, perks
- [ ] **4. School management** — Buildings, staffing, training intensity
- [ ] **5. Trade and contracts** — Market, auctions, blacksmith, forge, assignments
- [ ] **6. Patrons and rivals** — Favours, rival houses, tavern, gambling
- [ ] **7. Chronicle** — Annals, achievements, records, fallen fighters, dynasty
- [ ] **8. Events** — Story decisions, dialogue, consequences and rewards
- [ ] **9. Expedition interiors** — Landmarks, ruins, exploration controls, expanded map
- [ ] **10. Campaign progression** — Tutorial, cinematics, succession, defeat and victory
- [ ] **11. Multiplayer** — Visiting houses, invitations, matchmaking
- [ ] **12. Mods** — Mod management and Mod Maker
- [ ] **13. Shared interface** — Sidebar, tooltips, notifications and confirmations
- [ ] **14. Final consistency pass** — Typography, spacing, colours, navigation and accessibility
