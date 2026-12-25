# Ludus Magnus · UI audit

**0 open** · [49 completed](#completed)

Checkmarks track work since the original audit after #99. The source links and gallery numbers refer to that snapshot.

All nine native dropdown field types from the audit now use visible choices in Mod Maker. The combat log and practice defence are now visible directly. Mod problems and project validation still use expandable sections.

[Dropdown generator](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5439) · [Fight log](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3675) · [Defence](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3731) · [Mod issues](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5331) · [Project validation](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5578)

Compared the game at 048352a with the merged UI changes from #85 through #99 and earlier work on training and reports. Each entry groups related decisions or views. An area can have bug fixes, new content or shared styling without a dedicated redesign.

The 78 captures show staged game states in Chromium at 1366 × 768 using isolated saves. Related variations share one entry. Multiplayer beyond setup, some endings, conditional choices, errors and rare variants were traced in source. There was no live match, Windows build or full campaign playthrough.

The art checklist from #91, developer panel, operating system file pickers, desktop startup errors and external links are outside the player UI count.

Source links point to [the audited revision](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/tree/048352addd653429dd3f208fe9a93d1204717f93). The numbers match the visual gallery.

## Scope references

[Art inventory](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/91) · [Developer screen](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4740) · [Desktop launcher](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/desktop/Program.cs#L45)

## Completed

### Arena and combat

- [x] **01 · The arena between games** — [PR 100](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/100)
  - Arena → a quiet week
  - The quiet week shows readiness and recent games beside the road to Rome, upcoming festivals and standings.
  - [main.js L1597](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1597) · [main.js L1526](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1526) · [main.js L1653](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1653) · [main.js L2284](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2284)

- [x] **02 · Bout selection and wagers** — [PR 100](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/100)
  - Arena → a games week
  - The weekly card compares both sides. Direct controls select fighters, stakes and wagers with the same bonuses used at settlement.
  - [main.js L1537](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1537) · [main.js L1620](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1620) · [main.js L3823](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3823)

- [x] **03 · Tournament bracket** — [PR 100](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/100)
  - Arena → The lists
  - The bracket shows the draw, prices, champion selection, round care and results.
  - [main.js L2302](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2302) · [main.js L1597](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1597)

- [x] **04 · Combat decisions and live log** — [PR 103](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/103)
  - During a fight → charge, take control or open log
  - The choice of move shows both fighters and their health. Choose a target or the next fighter directly. The live log keeps your place. Yield and skip require two presses.
  - [main.js L3402](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3402) · [main.js L3465](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3465) · [main.js L3493](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3493) · [main.js L3504](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3504) · [main.js L3533](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3533) · [#73](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/73) · [#87](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/87)

- [x] **05 · Arena and expedition results** — [PR 103](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/103)
  - Finish a bout or a fight on the road
  - The verdict and rewards sit above both teams, injuries, consequences and the fight log. Start and Latest jump to either end of the log.
  - [main.js L3645](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3645) · [main.js L3675](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3675) · [main.js L3749](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3749) · [main.js L3765](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3765) · [#83](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/83)

- [x] **06 · Practice debrief** — [PR 103](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/103)
  - School → Practice → finish
  - The practice report shows defensive actions and coaching alongside the fighters, with direct controls to retry or move on.
  - [main.js L3689](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3689) · [main.js L3725](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3725) · [main.js L3731](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3731) · [#83](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/83) · [#84](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/84)

### School and fighters

- [x] **07 · Fighter details in the roster** — [PR 105](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/105)
  - Ludus → select a fighter
  - All five tabs keep vitals and rank progress in view. Compare gear by slot, choose a signature, swap moves or give orders directly. Personal quests sit above bonds and the full history.
  - [main.js L1225](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1225) · [main.js L1172](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1172) · [main.js L1199](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1199) · [main.js L2643](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2643) · [main.js L2559](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2559) · [main.js L1499](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1499) · [#86](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/86)

- [x] **08 · Full fighter profile** — [PR 105](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/105)
  - Open a fighter from school or camp
  - Switch fighters by portrait or arrow key. Skills, abilities, gear and story share one page, with section shortcuts on small screens. The school offers training orders and camp offers directions to a quest.
  - [main.js L1277](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1277) · [main.js L1326](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1326) · [#86](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/86) · [#89](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/89)

- [x] **09 · The School management panel** — [PR 106](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/106)
  - Ludus → The School
  - Compare all six improvements, the doctore and applicants, and the three training intensities below the yard. The school shows fees, wages, upgrade requirements and the effect of each regimen before you choose.
  - [main.js L1814](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1814) · [main.js L1773](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1773) · [main.js L1785](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1785) · [#86](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/86) · [#92](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/92)

- [x] **10 · Rank-up and perks** — [PR 107](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/107)
  - Fighter → choose a perk
  - Compare the offered perks with the fighter’s rank, traits and stat changes in view. Select a card or its number twice to confirm, decide later or reroll once per choice. The cost, balance and any reason a reroll is unavailable are shown beside the controls.
  - [main.js L506](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L506) · [main.js L4071](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4071)

- [x] **11 · Giving a fighter freedom** — [PR 108](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/108)
  - Orders or full profile → award the wooden sword
  - Review the permanent departure, equipment return, school fame and individual morale changes. Cancel or grant freedom directly. The ceremony shows the departing fighter and the actual gains, including friendship bonuses and the morale cap.
  - [main.js L3987](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3987)

### Trade and assignments

- [x] **12 · Market and auction** — [PR 109](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/109)
  - Village → Market → buy or sell
  - Compare a recruit with the school, inspect his stats, past and abilities, request a style, pay for a trial, haggle, hold or buy. Review the fighter and purse before a sale or one of three bids. Wins and losses show the amount paid. All choices use tabs or buttons.
  - [main.js L1685](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1685) · [main.js L1734](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1734) · [main.js L4000](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4000) · [main.js L4010](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4010) · [style.css L3447](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/css/style.css#L3447) · [#92](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/92)

- [x] **13 · Blacksmith and forge** — [PR 110](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/110)
  - Village → Blacksmith
  - Browse stock, racks and worn equipment. Compare a piece with each eligible fighter’s current gear, buy or equip it, and review individual or surplus sales. Reforge pieces, add or remove fittings, commission equipment, upgrade the forge and manage the armourer with tabs and buttons.
  - [main.js L2687](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2687) · [main.js L2625](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2625) · [main.js L1802](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1802) · [style.css L3447](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/css/style.css#L3447) · [#92](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/92)

- [x] **14 · Contracts and journeys** — [PR 111](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/111)
  - Village → Contracts or a fighter’s journey
  - Compare named requests, terms, pay, risk and missed games. Pick fighters or the best team and follow dispatched parties on the road. Promised journeys link to the fighter’s story, quest log and travel controls in the province. All choices use tabs or direct buttons.
  - [main.js L1400](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1400) · [main.js L1452](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1452) · [main.js L1499](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1499) · [jobs.js L340](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/jobs.js#L340) · [#92](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/92)

- [x] **15 · Return from an assignment** — [PR 112](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/112)
  - A job ends → queued report
  - Read the outcome, pay on return, changes in favour, work reputation and fame, and each fighter’s condition without dropdowns. Step through simultaneous reports with Next report or Continue. Unread reports survive a reload and older reports keep their original text.
  - [main.js L1507](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1507) · [jobs.js L399](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/jobs.js#L399) · [jobs.js L479](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/jobs.js#L479)

### Patrons, rivals and friends

- [x] **16 · Patrons and favours** — [PR 113](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/113)
  - Temple of Nemesis → Patrons
  - Compare the three patrons by portrait. Check standing, benefits, stipends and the next loss of favour. Preview gifts and petitions with costs and lock reasons, confirm or cancel directly, and track requests, offerings, contracts and active boons without dropdowns.
  - [main.js L1922](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1922) · [main.js L1941](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1941)

- [x] **17 · Rival houses** — [PR 114](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/114)
  - The Crossed Swords → Standing
  - Switch between standings and news while studying a house’s form, feud, fighters and current bouts. Review buy offers, training, gifts, challenges and sabotage with prices, consequences and each house’s reply for the week. No dropdowns.
  - [main.js L2211](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2211) · [main.js L2241](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2241)

- [x] **18 · Tavern activities** — [PR 115](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/115)
  - The Crossed Swords → activities
  - Choose a table without dropdowns. Compare champions and wager returns, see both dice rolls and the weekly limit, preview a night out for the fit fighters, or buy a chart from the hunter. Costs, reset weeks and the reason for an empty map appear alongside the choices.
  - [main.js L2018](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2018) · [main.js L2029](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2029) · [main.js L2060](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2060) · [main.js L2047](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2047)

- [x] **19 · Visiting houses** — [PR 116](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/116)
  - The Crossed Swords → Exchange codes and Visitors
  - Name your house, copy its code and inspect a visiting team before admitting it. Direct buttons open each roster, check a replacement code or send the house home. Updates and departures warn about canceled bouts and explain what happens to the house record.
  - [main.js L2102](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2102) · [main.js L2076](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2076) · [main.js L3906](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3906)

- [x] **20 · A match with a friend** — [PR 117](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/117)
  - The Crossed Swords → Fight a friend now
  - Invite or answer with two code panels, compare both fighters and choose from the roster without dropdowns. See readiness, damage and the running score. Both players return to one lobby for a rematch. Leaving asks for confirmation, and a broken connection offers a fresh start.
  - [main.js L2130](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2130) · [main.js L2186](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2186) · [main.js L3633](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3633) · [main.js L3869](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3869)

### Record House

- [x] **21 · Chronicle and Annals** — [PR 118](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/118)
  - Record house → The House
  - Filter weekly news by kind and subject, turn pages and copy all matching entries. The House shows standings, arena progress, debt and province discoveries. Select any saved market week to read its fame, purse and bout record. All choices use direct buttons.
  - [main.js L2989](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2989) · [main.js L2854](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2854) · [main.js L2862](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2862) · [main.js L3921](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3921)

- [x] **22 · Deeds, Records, Men and Dynasty** — [PR 119](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/119)
  - Record house → Deeds, Records, The men or Dynasty
  - Filter deeds by progress or completion and see who set each bout record against which opponent. Honours link to every tied leader. The roll shows all saved deaths and departures, with separate filters for each. After succession, Dynasty shows boon effects, family upgrades and their costs, and every past generation.
  - [main.js L3029](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3029) · [main.js L3047](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3047) · [main.js L2769](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2769)

### Event choices and replies

- [x] **23 · Event choices and replies** — [PR 120](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/120)
  - Story, town, school or travel event → choose an answer → read the reply
  - The illustrated event window pairs the story and portraits with the purse, numbered answers, costs and unavailable choices. Replies show the answer taken, the resulting gains and losses, the balance and the next waiting question. The layout stacks on narrow screens.
  - [main.js L3141](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3141) · [main.js L3209](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3209) · [main.js L3183](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3183) · [main.js L3839](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3839)

### Province chart

- [x] **24 · Full map and inset map** — [PR 121](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/121)
  - Expedition → inset map → Whole map (M)
  - The chart puts the key, march allowance, explored ground and known places beside the map. Pick a place or a point to see the road, danger, arrival week and any warning about the Games. Set out confirms the order. Closing keeps the previous march. The inset follows the same road and shows the column, home, known places and visible bands. Drawn terrain is tracked separately.
  - [province.js L7199](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7199) · [province.js L7339](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7339) · [province.js L7425](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7425) · [province.js L7733](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7733) · [#88](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/88) · [#89](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/89)

### Landmark arrivals and interactions

- [x] **25 · Local arrival and landmark panels** — [PR 122](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/122)
  - Province → arrive at a landmark → Go up to it (V)
  - The arrival card and landmark show the same action, price, effects and wait. Each named point connects to its place in the picture. A question shows the purse and numbered choices. The reply keeps the chosen answer, changes and balance in view until Continue. The return to the road waits for an answer.
  - [province.js L7538](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7538) · [lands.js L134](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/lands.js#L134) · [lands.js L165](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/lands.js#L165) · [main.js L821](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L821) · [#89](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/89)

### Room exploration

- [x] **26 · Room exploration** — [PR 124](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/124)
  - Province → enter a ruin, camp, tomb or other interior
  - The room picture, route chart and choices share passage numbers. The chart shows where the party has been and which paths are still unknown. Carried finds stay separate from the purse until the party returns. The exit shows the time back, and the reply keeps the chosen order and its effects in view.
  - [rooms.js L141](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/rooms.js#L141) · [rooms.js L157](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/rooms.js#L157) · [rooms.js L172](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/rooms.js#L172)

### Welcome and steward tour

- [x] **27 · Welcome and steward tour** — [PR 125](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/125)
  - Start a school or replay the tutorial from Help
  - The welcome shows the school and five stops on the way to the games. The steward highlights the next control, explains blocking during practice and points from the report to the three training orders. The calendar shows time to the games, offers rest and guides the player to the arena.
  - [main.js L4666](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4666) · [main.js L349](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L349) · [main.js L419](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L419) · [main.js L3550](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3550) · [#74](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/74) · [#77](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/77) · [#80](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/80) · [#84](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/84)

### Cinematic playback

- [x] **28 · Cinematic playback** — [PR 126](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/126)
  - Opening, campaign milestones or replay from the pause menu
  - The player names each story and distinguishes a replay. Captions sit below the picture with a count and progress marks. Back, Continue and Skip stay clear of the artwork. The last button names the next campaign action or returns to the game after a replay.
  - [intro.js L571](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/intro.js#L571) · [intro.js L598](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/intro.js#L598)

### House collapse and inheritance

- [x] **29 · House collapse and inheritance** — [PR 127](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/127)
  - Lose the house in debt, with empty cells or in the field → continue as the heir
  - The fall shows the cause and the house record. Choose a surviving fighter and a family boon when available, spend legacy, then review the inheritance before taking the keys. The welcome shows the new yard, fighters, funds and lasting benefits.
  - [main.js L2780](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2780) · [main.js L2845](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2845) · [main.js L3224](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3224)

### Victory and the Emperor’s reward

- [x] **30 · Victory and the Emperor’s reward** — [PR 128](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/128)
  - Win the Emperor’s Games → hear the verdict and claim a boon if offered
  - The victory notice names the finalists and shows the house record and story. Compare the effects of eligible boons before asking for one. The grant includes the closing lines of the story. Reopening a save restores an outstanding offer and keeps a confirmed reward.
  - [main.js L3223](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3223) · [main.js L3233](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3233) · [main.js L4500](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4500)

### Final defeat and starting over

- [x] **31 · Final defeat and starting over** — [PR 129](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/129)
  - Terminal loss → begin again, or Chronicle → abandon the ludus
  - The terminal fallback shows the final record before asking about a fresh start. The Chronicle offers Keep playing instead. Both warnings identify the campaign and slot being replaced. A new dynasty starts in the same slot, separate from succession and save deletion.
  - [main.js L3229](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3229) · [main.js L4497](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4497)

### Installed mods

- [x] **32 · Installed mods** — [PR 130](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/130)
  - Title → Mods → manage installed folders
  - The folder picker, Mod Maker and authoring guide sit beside the installed list. Each entry shows its source, contents, problems and what will change on reload. Removing a local copy or replacing an unfinished draft takes confirmation.
  - [main.js L5318](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5318) · [main.js L5331](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5331)

### Mod project and origins

- [x] **33 · Mod project and origins** — [PR 131](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/131)
  - Title → Mods → Make a mod → The mod or Origins
  - The project previews the name, version, author, description and ZIP filename. The origins list edits names and colours with live validation. Draft replacement, entry removal and overwriting an installed copy have separate confirmations. Local install, ZIP export and reload remain distinct actions.
  - [main.js L5581](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5581) · [main.js L5524](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5524) · [main.js L5574](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5574)

### Gladiator editor

- [x] **34 · Gladiator editor** — [PR 132](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/132)
  - Title → Mods → Make a mod → Gladiators
  - A roster with live previews sits beside Profile, Portrait, Skills & traits and Market. Four groups of buttons replace the dropdowns for style, origin, weapon grade and arena tier. The portrait page shows both PNGs and inherited colours. Each trait lists its effect.
  - [main.js L5498](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5498) · [main.js L5511](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5511) · [main.js L5515](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5515) · [main.js L5516](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5516)

### Event and effect editor

- [x] **35 · Event and effect editor** — [PR 133](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/133)
  - Title → Mods → Make a mod → Events
  - The story has a live preview and buttons to insert names and prices. Scene, subject, speaker, trait and recruit use visible choices. Each answer keeps its own price, text and effects, with separate success and failure outcomes for gambles.
  - [main.js L5547](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5547) · [main.js L5563](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5563) · [main.js L5535](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5535) · [main.js L5545](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5545)

### Persistent campaign sidebar

- [x] **36 · Persistent campaign sidebar** — [PR 134](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/134)
  - Campaign → School or town → Right sidebar on wide screens, top bar on smaller screens
  - The week, season, purse, weekly balance, fame progress and games countdown share the same controls in school and town. End Week and skip show available keys. Short windows use two columns, and the journal, menu, help, saves, fullscreen and volume controls stay together.
  - [main.js L746](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L746) · [main.js L765](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L765) · [main.js L713](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L713) · [#89](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/89)

### Tooltips and comparison cards

- [x] **37 · Tooltips and comparison cards** — [PR 135](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/135)
  - School, yard, smith or arena → Hover or focus a fighter, item, ability or control
  - The yard and roster share a fighter card. Portraits explain mood and scars, classes show combat figures and favoured skills, and moves show effects and mastery. Equipment previews put worn and new bonuses beside the change. Tab reaches explanations for unavailable actions, Page Up and Page Down scroll long cards, and Escape dismisses keyboard help.
  - [main.js L124](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L124) · [main.js L251](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L251) · [main.js L282](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L282) · [main.js L1189](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1189) · [main.js L2625](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2625) · [yard.js L2210](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/yard.js#L2210) · [#86](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/86)

### Navigation and focus

- [x] **38 · Navigation and focus** — [PR 136](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/136)
  - Keyboard → Tab through town, scene exits, the province, combat and dialogs
  - Tab reaches Walk to in one stop. Arrow keys choose a destination, Enter walks there and Escape returns to the scene. Scene exits precede the controls. Describe where we are shows and announces the surroundings, march and route home. Dialogs keep focus inside, and leaving a profile, landmark or practice bout returns to its opener. Combat announces opening health, log entries and new fighter and ability choices.
  - [a11y.js L89](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/a11y.js#L89) · [a11y.js L115](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/a11y.js#L115) · [a11y.js L226](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/a11y.js#L226) · [a11y.js L249](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/a11y.js#L249) · [main.js L821](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L821) · [#92](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/92) · [#94](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/94)

### Save failure and update banners

- [x] **39 · Save failure and update banners** — [PR 137](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/137)
  - During play → storage warning, new version or both at once
  - Notices leave room for the game below. A failed save shows the slot, week, last successful save if any, retry and file export. The warning stays until a save succeeds. A new version waits behind it. Reload now saves first and stops if the write fails. Later defers that build for the session.
  - [main.js L5843](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5843) · [main.js L5857](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5857)

### Reusable dialogs and feedback

- [x] **40 · Reusable dialogs and feedback** — [PR 138](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/138)
  - Shared controls → dialogs, paged lists, choices and upgrade previews across routes
  - Notices fit short screens and queued dialogs start at the top. Escape cancels a save or quest confirmation before it closes the panel. Paged lists show the visible range, keep keyboard focus and announce changes. Status badges distinguish warnings and rewards. Money and fame changes stay legible with reduced motion. Disabled controls skip click sparks and upgrade previews end when the player changes screens.
  - [main.js L623](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L623) · [main.js L700](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L700) · [main.js L1000](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1000) · [main.js L1074](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1074) · [main.js L3250](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3250) · [main.js L4584](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4584) · [#86](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/86) · [#94](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/94) · [#99](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/99)

### Already redesigned

- [x] **41 · Title and news** — Covered
  - Launch the game
  - Dusk menu, crest, primary actions and version notes. Mods and the cinematic player have their own entries above.
  - [main.js L5720](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5720) · [main.js L5704](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5704) · [#85](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/85)

- [x] **42 · Roster, training and practice setup** — Covered
  - Ludus → roster
  - Fighter cards, sorting, group orders, weekly work, practice opponent and yard labels. Review deeper fighter details separately.
  - [main.js L1354](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1354) · [main.js L1099](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1099) · [main.js L1088](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1088) · [main.js L806](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L806) · [#86](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/86)

- [x] **43 · Live arena presentation** — Covered
  - Start or watch a fight
  - Fight entrance, fighter plates, crowd, gauges, timing, controls and on-sand finish. Selection and post-fight reports have separate entries.
  - [combat.js L3740](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/combat.js#L3740) · [combat.js L5500](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/combat.js#L5500) · [main.js L3544](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3544) · [main.js L3504](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L3504) · [#87](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/87)

- [x] **44 · Province travel and expedition panel** — Covered
  - East gate → travel
  - Landscape labels, travel, march progress, party, camp, known places and orders. The expanded chart and interiors are separate.
  - [province.js L6009](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L6009) · [province.js L7508](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7508) · [province.js L7739](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7739) · [#88](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/88) · [#89](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/89)

- [x] **45 · Village street and Household** — Covered
  - Walk outside or open Household
  - Street navigation, signs, destinations, staff and hiring, rations, works, weekly ledger and spending history.
  - [main.js L865](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L865) · [main.js L1832](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L1832) · [village.js L1394](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/village.js#L1394) · [#92](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/92)

- [x] **46 · Saved campaigns** — Covered
  - Menu or title → Saves
  - Slot list and detail, new and load, rename, import and export, copy, restore and destructive confirmations.
  - [main.js L2467](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2467) · [main.js L2382](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2382) · [#93](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/93)

- [x] **47 · Pause menu and settings** — Covered
  - Open the in-game menu
  - Campaign actions, statistics, replay selection and settings for audio, gameplay and visual effects.
  - [main.js L4969](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4969) · [main.js L4937](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L4937) · [#94](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/94)

- [x] **48 · Journal** — Covered
  - Journal → Quests, Story or Lore
  - Quest tracking, details, story chapters and lore reading. The record house and live choices remain separate.
  - [main.js L2878](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2878) · [province.js L7574](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/province.js#L7574) · [main.js L2900](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2900) · [main.js L2933](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L2933) · [#95](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/95) · [#97](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/97)

- [x] **49 · Help and Encyclopedia** — Covered
  - Open Help or the Encyclopedia
  - Help topics and pages, search, categories, entries, illustrations and reference links.
  - [main.js L545](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L545) · [main.js L5217](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5217) · [main.js L5227](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/blob/048352addd653429dd3f208fe9a93d1204717f93/js/main.js#L5227) · [#99](https://github.com/CheesusCrustBoyMillionare/ludus-magnus/pull/99)
