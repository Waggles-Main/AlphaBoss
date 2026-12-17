# AlphaBoss: the road to 1.0

Written 2026-12-17 against `main` at `7f4a9dd`, the two remote branches, the
AlphaBoss design sheet (all 15 tabs), and the Balatro source on the Desktop.
No game code was changed to write this.

**Every behavior claim carries a tag:**

- **[played]** I saw it happen on `python -m http.server 4321` in the browser.
- **[code]** I read it in the source (file:line).
- **[not verified]** I could not check it. Treat it as a lead, not a fact.

To reach late-game states fast I edited the run in localStorage (money 200,
rounds 4, 8 and 9, stage targets of 1 and 9,999). Those are test runs. I did not
play a natural run from round 1 to round 8.

## Status at 1.0 (2026-12-17, branch `release-1.0`)

Everything below this section is the plan as written before the work. This
table is what happened. "Played" means seen in the browser on
`python -m http.server 4321`; "tested" means a `node --test` case covers it.

| Item | Status | How it was checked |
|---|---|---|
| B1 Sound | Done. The duplicate `const sounds` is gone | Tested (no duplicate top-level names per page); played |
| B2 Dev tools | Done. Only with `?dev=1`; using them marks the run and stats skip it | Tested (panels start hidden); played |
| B3 GAME OVER | Done. Real score/target, words used, boss name, then a recap | Played (round 7 loss to The Red Pen) |
| B4 Double-tap | Done. Input is locked while a word scores | Played |
| B5 Save | Done. Versioned slots, a v0→v1 migration, a status | Tested |
| B6 Win | Done. Final Exam ends the run in a recap | Tested (40-step arc ends `won`); played |
| B7 Loss | Done. A loss is final; every page bounces to the recap | Tested; played |
| B8 Rewards | Done. One payout table, shown line by line | Tested (card = payout); played ($3 + $4 words + interest) |
| B9 Bosses | Done. Seeded per run, 11 bosses, each does what it says | Tested (handlers, blot rate, Shredder, Late Fee); played |
| B10 Shop | Done. Stock saved, reroll +$1, no empty bags, slot cap holds | Tested; played (reload keeps stock and the open pack) |
| B11 Tile bag | Done. Discards reshuffle; nothing is minted | Tested |
| B12 Menu | Done. Daily, free play, continue, stats, how to play | Played |
| B13 Names | Done. See NAMES.md | Tested (every item listed) |
| C1 Final boss | Done. Writer's Block or Stuck Key in round 8 | Tested; played |
| C2 Fair events | Done. Common-word answers; Skip is on the event page | Tested (answers, puzzles); played |
| C3 Word glyphs | Done | Tested (hooks) |
| C4 Slots, names | Done. Wide Margin, Wordy, Verbose (length shift) | Tested |
| C5 Bosses | Done. 9 regular + 2 final | Tested |
| C6 Rarity | Done. 70/25/5 Common/Uncommon/Rare | Code |
| C7 Hooks | Done. Glyph memory lives in run state | Tested |
| C8 Economy glyphs | Done. 36 glyphs in all | Tested (Gilt Edge, Royalties, IOU…) |
| C9 Interest | Done. $1 per $5, cap $5; Savings Bond raises it | Tested |
| C10 Definition event | **Not done** (optional) | |
| I1, I2 Tests | Done. 47 tests, `node --test` | |
| I3 Seeds | Done. Daily = same seed for everyone; reloads replay | Tested |
| I4 Odds config | Done. `TILE_MODIFIER_ODDS`, blanks never roll | Tested |
| I5 Dictionary | **Changed.** Not committed (it's a third-party list); fetched once, kept in the Cache API, looked up in a Set. A failed load shows a retry, never a fake list | Played |
| I6 Simulator | Done. Targets kept as they were on purpose; see AGENTS.md | `tools/simulate.mjs` |
| I7 Cleanup | Done | Code |
| I8 AGENTS.md | Done. Rewritten from the code | |
| I9 Input, a11y | Done. Keyboard play, tile labels, focus rings, reduced motion, phone layout fits 375 × 812 | Played |
| I10 Public face | Done. README rewritten, manifest fixed, font credits | |
| I11 CI | Done. `.github/workflows/tests.yml` | |

Added beyond the plan: the daily mode, the recap with AlphaBot, Skill and Luck,
daily stats, the share grid, and `?v=` cache-busting for releases.

## The short version

AlphaBoss is closer to 1.0 than the sheet makes it look. The core loop works
[played]: menu, round card, spell words, victory, shop, events, exam. What's
missing is the two ends of a run, and honest numbers on screen.

- **You can't win.** Beating the round 8 Final Exam drops you into round 9 [played].
- **You can't really lose.** Reloading GAME OVER puts you back in the stage with all your words [played].
- **Sound is dead** on every game screen because of a SyntaxError [played].
- **The screen lies in places:** `{$3}` placeholders, "Words played 5 / 5" after six words, "+$8" on a Wordle that pays anywhere from −$5 to +$100 [played].
- **Free money and free rerolls** are one evening of poking away [played].

That's 13 blockers, most of them one sitting or less. Then 8 content sessions to
reach a content floor, and the improvements that stop it breaking silently.
About 30 sittings to 1.0, several of them short.

**Suggested order** (each step is one sitting unless marked):

1. B1 Sound · B2 Dev tools · B3 GAME OVER · B4 Double-tap (the first four are short)
2. I8 AGENTS.md fixes (half) · I1 Tests, part 1
3. B5 Save · B6 Win · B7 Loss and reload · B8 Rewards · B9 Bosses · B10 Shop
4. I2 Tests, part 2 · I3 Seeded randomness · I4 Odds config · B11 Tile bag · B12 Menu
5. B13 Names · I5 Dictionary · C1 to C8 · I6 Simulator and targets (1 to 2)
6. Optional C9, C10 · I7 Cleanup · I9 Input · I10 Public face · optional I11 CI

---

## 1. What 1.0 means

A player must be able to:

1. **Start** a run from the main menu, or continue the one in progress.
2. **Play the full arc**: 8 rounds of Quiz, Event, Test, Event, Exam. That's 40 stages in order, with no player-visible way to skip one.
3. **Win**: beating the round 8 Final Exam ends the run on a win screen, and the run is over.
4. **Lose**: running out of words below target ends the run. Reload, the back button and the menu don't bring it back.
5. **Trust the screen**: every number shown is the number used (targets, rewards, prices, counters). No placeholder text. Nothing for sale that does nothing. A boss does what its card says and stays the same boss on every visit. Sound plays.
6. **Do all of it on the live site**: GitHub Pages (case-sensitive paths), in a desktop browser and on a 375-px-wide phone.

**Assumptions I made, so you can overrule them:**

- **A1. Eight rounds, not endless.** The code (`ROUND_TARGETS` has 8 entries; the round 8 card says FINAL EXAM) and the sheet (Levels: "8 (Final Round)") agree. The how-to-play line "SURVIVE AS MANY ROUNDS AS POSSIBLE" (`gameplay.html:228`) is the outlier, and I treat it as stale. Endless after a win is post-1.0, the way Balatro does it.
- **A2. "Intentional" means the difficulty curve was set on purpose and checked** by a simulator and a few full human runs. It does not mean tuned to a particular win rate.
- **A3. Content floor: about 30 glyphs, 9 regular bosses plus 1 final boss, the 2 existing events, and every grab bag on sale opens something real.** Why 30: the shop opens after every won gameplay stage (3 per round, 24 per run) and shows 2 glyphs each time [code], so with 10 glyphs a player sees each one about five times per run.
- **A4. Arcana is not in 1.0.** It's the most expensive designed system (3 sessions) and no condition above needs it. The two empty bags leave the shop until it ships (B10).
- **A5. A session is one 2 to 3 hour sitting** that ends with the game playable and one feature changed (AGENTS.md rule 4), checked by playing a round (rule 5) and, once tests exist, by `node --test tests/`.
- **A6. A public 1.0 uses your own names and card text.** Mechanics adapted to words stay. See B13.

---

## 2. Where things stand (main @ 7f4a9dd)

| Thing | In code | State |
|---|---|---|
| Glyphs | 10 | 5 × "+3 Mult per vowel", 5 × "+20 points per vowel". All Common at $6; the sheet prices them $5 [code] |
| Bosses | 5 | The Wall works [played]. The Hook and The Water I only read. The Wheel does nothing [played]. The Elbow nearly nothing [played] |
| Upgrades | 8 | Overstock/+, Clearance Sale/+, Verbose/+, Refresh/+ [code]. Verbose gives +1 word [played] |
| Grab bags | 10 | 4 glyph bags and 4 tile bags work [code; Mega Glyph played]. Arcana and Spectral take your money and open empty [played Spectral; code Arcana] |
| Consumables | 0 | `TarotTile` and `PlanetTile` are stubs [code] |
| Events | 2 + Skip | Wordle, Word Scramble [played] |
| Tile modifiers | 2 | Booster: +10 points. Multiplier: ×2 on the whole word [played] |

**Reachable from the main menu** [played]: PLAY → Between Rounds → Gameplay
(Quiz, Test, Exam; with How to Play, Options and Bag modals) → Victory → Shop →
Between Rounds. Between Rounds → Event → Wordle, Word Scramble or Skip. Gameplay
→ GAME OVER → New Run or Main Menu.

**Not reachable:** the main menu's OPTIONS and STATS buttons have no handlers
(`index.html:32-33`) [played]. **Dead files:** no HTML page loads `main-menu.js`
or `event.js` [code].

### The branches

Neither branch exists locally, only as `origin/Sandbox-Glyph` and
`origin/ludonarritative`.

**`origin/Sandbox-Glyph`: keep it as a parts bin. Don't merge it.** It has
10 commits from Nov 1 to 3, 2025 (+11,591/−1,061).

- **Its main game is broken** [played]. On the first Quiz the board stopped drawing partway (8 tiles on screen, 5 of 14 grid entries null). Round Score read 50 before any word. The target read 450 where its round card said 20. The console shows `TypeError: Cannot read properties of null (reading 'dataset')` at `shared.js:111` inside `generateGrid`. The branch's own commit message says as much.
- **105 glyph classes, 13 with behavior.** Only 13 define `onScoring`, and none define any other hook [code], so 92 do nothing. 96 of the sheet's 97 vetted glyphs are there by name; Magnifying glass is missing.
- **Worth porting by hand, one system per change:** the 22 Tarot data objects (`definitions.js:2338`) and their 22 handlers in `consumables-sandbox.js`, written against a mock grid (`handleTheMagician` is declared twice); `WordScoreCalculator.js` as a starting point for enhancements (its Mirror does nothing because `applyEnhancement` receives primitives); the 7-way modifier roll, Bronze/Silver/Gold rarity and gem definitions as design data; the sandbox pages as a dev harness.
- **Leave behind:** `glyphs.test.js` (needs Jest and a package.json), the branch's `gameplay.js`, and its `CNAME`. Main deleted `CNAME` today (`da9c11a`). A real merge keeps that deletion, but copying files across would bring it back.
- I didn't open the 40 glyph images in `images/glyphs/` or check where the art came from [not verified].

**`origin/ludonarritative`: a design doc, post-1.0.** One commit (`c7fcc02`,
Oct 27 2025) adds `Docs/ludonarrative_structure.md` (773 lines, v0.2). The
premise: the player is a trapped consciousness copy, an AI runs nuclear weapons,
and the phone's camera opens for an AR reveal when you try to quit. Some
questions are marked answered; player identity and multiple endings are still
listed as open. Merging it into `main` would publish the twist on the live site,
because Pages serves every file in the repo. If the
GitHub repo is public, the branch is readable there already [not verified: I
didn't check the repo's visibility].

---

## 3. Sheet vs code

"Both" means designed in the sheet and built in main. "Sheet only" means
designed and not built. "Code only" means built in main but not vetted in the
sheet.

| Area | Both | Sheet only | Code only |
|---|---|---|---|
| Glyphs (97 vetted) | the 10 vowel glyphs (sheet "Big A", "Little a"… = code "A Glyph", "a Glyph"…) | 87, named below | — |
| Bosses (8 vetted) | The Wall, The Water | The Manacle, The Needle, The Tooth, The Flint; finals Crimson Heart, Cerulean Bell | The Elbow, The Hook, The Wheel (the sheet lists them, unvetted) |
| Arcana (22) | — | all 22 | — |
| Tile enhancements | Booster +10. The sheet's nearest is the Bonus Tile: +30, or +5/+10/+20 by tile rarity | everything else, named below | Multiplier ×2 on the whole word. No exact sheet twin; the closest is Glass ×2 without the break |
| Special tiles | the blank `_` | Anchor #, Mirror \|\|, Wildcard \*, Exclamation !, Plus + | — |
| Upgrades | Overstock/+. Reroll/+ (code calls it Clearance Sale, $8 vs the sheet's $10). Wasteful/+ (code: Refresh, $8 vs $10). Wordy/+ (code calls it Verbose) | Glyph and Glyph Plus (+1/+2 glyph slots, $10). The sheet's real Verbose (length bonus starts one slot earlier, $20). 23 unnamed ideas, among them: an extra row of tiles; top row, corners or middle worth more; 25% and 50% off; +1 consumable slot; more Tarot and Planet tiles in the shop; interest cap $10/$20; playing tiles for sale; −1 ante; boss reroll | — |
| Grab bags | — | — | all 10. No sheet tab lists them; Arcana and Spectral are sold empty |
| Events | Wordle, Word Scramble | Roulette, Memory, Definition | — |
| Levels | 8 rounds, base 20 → 3,000, ×1 / ×1.5 / ×2 by stage | — | — |
| Tile distribution | 100 tiles, same counts and values | Bronze/Silver/Gold tile rarity | — |
| Stage rewards | — | Quiz $3, Test $4, Exam $5, Final $8 | a flat $3 plus $2 per word left, on every stage |

**Neither** (1.0 needs these and no one designed them): a run-won screen, a
final loss, a versioned save, saving mid-stage, seeded randomness, tests, a
credits line.

### On paper, not in the game

**87 vetted glyphs.** 62 are Balatro joker names verbatim and 11 more are a
Balatro joker name with "Joker" swapped for "Glyph" (see B13).

- *Not Balatro names (a few may come from Bookworm Adventures):* Cédille, Micro µ, Magnifying glass, Bow of Zyx, Wooden Parrot, Kanji, Fourth Tile, Second Tile, Free Reroll, Vowel Start, Vowel End, Collector, Seventh Gold, Sixth Emerald.
- *"Joker" swapped for "Glyph":* Sly, Clever, Devious, Glyph Stencil, Abstract, Space, Blue, Green, Square, Golden, Glass.
- *Balatro joker names verbatim:* Mime, Credit Card, Ceremonial Dagger, Banner, Mystic Summit, Loyalty Card, Misprint, Dusk, Raised Fist, Chaos the Clown, Delayed Gratification, Gros Michel, Egg, Burglar, Ice Cream, Hiker, To Do List, Cavendish, Card Sharp, Red Card, Madness, Riff-Raff, Vampire, Hologram, Vagabond, Rocket, Midas Mask, Luchador, Gift Card, Turtle Bean, To the Moon, Drunkard, Lucky Cat, Baseball Card, Bull, Diet Cola, Trading Card, Popcorn, Ramen, Seltzer, Golden Ticket, Mr. Bones, Acrobat, Sock and Buskin, Troubadour, Hanging Chad, Rough Gem, Bloodstone, Arrowhead, Onyx Agate, Flower Pot, Blueprint, Merry Andy, Oops! All 6s, The Duo, The Trio, Stuntman, Brainstorm, Driver's License, Bootstraps, Yorick, Chicot.

**Bosses.** Six vetted ones are missing (listed in the table). Beyond those: 18
unvetted rows, mostly Balatro names (Ox, House, Arm, Oh, Fish, Psychic, Goad,
Window, Eye, Mouth, Plant, Serpent, Pillar, Head, Mark, Amber Acorn, Verdant
Leaf, Violet Vessel). There are also 10 unnamed native ideas: submit at most 4
tiles, rising; special tiles don't trigger; the top 4 are locked for 4
submissions; a letter must be a vowel or it's destroyed; tiles refresh after
every submission; vowels score 0; include the highlighted tile or lose 2 plays;
words cost 2 plays; words under 6 tiles score 0; and "picks a random debuffed
letter (not on grid) to start word".

**22 Arcana:** The Fool, The Magician, The High Priestess, The Empress, The
Emperor, The Hierophant, The Lovers, The Chariot, Justice, The Hermit, Wheel of
Fortune, Strength, The Hanged Man, Death, Temperance, The Devil, The Tower, The
Star, The Moon, The Sun, Judgement, The World. Each has an effect type and JSON
in the sheet. In the Enhancements tab, The Moon, The Sun and The World still
convert tiles to Clubs, Hearts and Spades, which tiles don't have.

**Enhancements, editions, stamps and gems** (main has only Booster and Multiplier):

- *Enhancements:* Italics (+3 Mult), Bold (retrigger), Underline (×1.5), Bonus Tile (+30; +5/+10/+20 by rarity), Mult Tile (+2/+4/+8 by rarity), Glass (×2, 1 in 4 breaks), Steel (×1.2 while on the grid), Stone (+50, not a letter), Gold ($3 if on the grid at round end), Lucky (1 in 5 for +20 Mult, 1 in 15 for $20), "S" (red, ×2 as the last letter), DIAMOND (gains +5 each play it sits unused), Super lucky (1 in 4 to score ×5), GOLDEN (the word × the number of Golden tiles in it).
- *Editions:* Foil (+50), Holographic (+10 Mult), Polychrome (×1.5), Negative.
- *Stamps:* Gold ($3), Red (retrigger), Blue (length bonus), Purple (tarot on refresh), Black (×2 on the last letter).
- *Length gems, as the sheet writes them:* Amethyst 5 / 15%, Emerald 6 / 20%, Garnet 7 / 30%, Sapphire 8 / 25%, Ruby 9 / 35%, Crystal 10 / 50%, Diamond 11+ / 100%.

**3 events:** Roulette, Memory, Definition.

### The sheet's To-do tab, mapped

33 rows, 10 marked done. One of the done rows didn't hold: "Fix bosses rotating
through rounds" is ticked, but the boss still re-rolls on every visit (B9,
[played]). The 23 open rows:

| Open to-do (the sheet's wording, shortened) | Lands in |
|---|---|
| Game over screen not counting upgrades into scoring (bug) | **B3**, verified and the cause found |
| Fix persistent options menu in gameplay/index (bug) | B12 |
| Word rarity/frequency (avoid archaic words like OOTID) | C2 |
| Wordle skip/fail; Word Scramble skip/fail | C2 |
| Heuristic/accessibility checks; mobile responsiveness s/m/l/xl | I9 |
| Lifetime stats | B12 hides STATS; the stats are post-1.0 |
| Remaining tiles visible | the game already shows a "Tiles remaining" count (`gameplay.html:117`) [code]; more is post-1.0 |
| Tile animation/effects; "Juice it or lose it" round 1; music in scale | post-1.0 |
| Reracks cost $$$ | post-1.0, after the simulator (I6) |
| Explore pathing as decks; companions; new word games; word search/category event | post-1.0 |
| Hold ability; discard option; row/column expansion slots; bigrams/trigrams; bag filter/sort; bonus power-up tiles for long words | post-1.0 |

---

## 4. BLOCKERS

Ordered by dependency. B1 to B4 stand alone. Everything from B6 on needs B5.

### B1. Sound plays at all

- **Now.** `shared.js:9` and `sound.js:6` both declare a top-level `const sounds`. The second throws `SyntaxError: Identifier 'sounds' has already been declared` [played on gameplay, wordle and word-scramble], so `sound.js` never runs: `sounds` stays `{}` and `playSound` is undefined [played]. `sound.js` also loads `sounds/...` while the folder is `Sounds/`. GitHub Pages is case-sensitive, so those requests will 404 once the SyntaxError is gone [not verified: my local server runs on Windows, which ignores case]. And `gameplay.js:1667` sets SFX to 0.7 whenever a saved volume exists, which ignores the saved value [code].
- **Done when.** No console errors on any page, a tile click makes a sound on the live site, and the saved SFX volume survives a reload.
- **Scoring impact.** None.

### B2. Developer tools out of the player's path

- **Now.** Word Scramble shows DEV CONTROLS to every player, with Auto Win, Auto Lose and the full answer list (NITRO, INTRO, NOIR, TIN, ROT, RIN in my game) [played]. `word-scramble.css:353` never hides the panel, unlike `gameplay.css:1195` [code]. Auto Win pays every time it's clicked: two clicks paid $16 and jumped from stage 1 to stage 3, skipping the Test [played]. The in-game OPTIONS modal also offers a DEV CONTROLS checkbox to anyone [played].
- **Done when.** Dev UI appears only behind one explicit switch on every page (a `?dev=1` query param read in `shared.js` is enough), and Auto Win can't fire twice.
- **Scoring impact.** None. It removes an unlimited money and stage-skip path.

### B3. GAME OVER tells the truth (the sheet's open bug)

- **Now.** With Verbose (6 words) I played six words and lost, and GAME OVER said "Words played 5 / 5" [played]. The cause is `gameplay.js:453`, which hardcodes `${5 - state.wordsRemaining} / 5`. On the same screen, "Defeated by: Out of words" is hardcoded (`gameplay.js:455`) even when a boss is up. The screen never shows the score against the target either; mine was 1,088 of 9,999 [played].
- **Done when.** The counter uses the run's real words per stage ("6 / 6" with Verbose), and the screen shows score / target and names the boss on an Exam.
- **Scoring impact.** None.

### B4. PLAY can't be pressed twice

- **Now.** Two quick clicks on PLAY spent two words and scored once: words went 6 → 4, and +140 landed once [played]. `playWord` (`gameplay.js:330`) awaits the chip animation with no guard, so the second call scores the selection the first call already cleared [code]. Double-taps on a phone will hit this.
- **Done when.** A second press during the animation does nothing, and the button stays disabled until the board repopulates.
- **Scoring impact.** None. It stops a word being burned for 0.

> **Do I1 (tests, part 1) here**, before anything that touches money or scoring.

### B5. One save, with a version and a status

- **Now.** Two `getRunState()` functions disagree. The `shared.js` default includes `glyphs: []`; the copy at `gameplay.js:1603` has no `glyphs` and adds `stageTarget: 20` [code]. Pages write six more fields: `currentBossId` and `stageTarget` (`between-rounds.js:37, 92`), and `wordsPerRound`, `refreshesPerRound`, `shopItemSlots` and `rerollCostModifier` from upgrades (`definitions.js:272-335`) [code]. The `shared.js` default lists none of the six; the gameplay copy lists only `stageTarget`. There's no version and no run status.
- **Done when.** One load/save/defaults module in `shared.js` serves every page. Every field any page writes is in the default. The save has `version: 1` and `status: 'active' | 'won' | 'lost'`. An old save is migrated, or cleared with a message.
- **Scoring impact.** None. This is the foundation for B6 to B12. The architecture verdict behind it is I3.

### B6. Winning ends the run

- **Now.** Beating the round 8 Final Exam showed the ordinary stage VICTORY ("BOSS BEATEN +$3", +$2 per word) and saved round 9 [played]. Round 9's card reads Quiz 3,000 / Test 4,500 / Exam 6,000, which are round 8's numbers again because the target index clamps [played]. The how-to-play still says "survive as many rounds as possible".
- **Done when.** The round 8 Exam win sets `status: 'won'` and shows a run-won screen (rounds, best word, money, glyphs owned). Round 9 is unreachable, and the how-to-play states the goal.
- **Balatro.** `state_events.lua:111` sets `game_won` when the ante equals `win_ante` and the boss is beaten; `win_ante = 8` is set at `game.lua:1884`.
- **Needs.** B5.

### B7. Losing is final, and a reload changes nothing

- **Now.** Reloading the GAME OVER screen put me back in the same Exam with 6 words, score 0 and my money [played]. A reload mid-stage also resets the stage: score 8 → 0, words 4 → 5, and a fresh board [played]. So reload is both an undo button and a free board reroll.
- **Done when.** A loss sets `status: 'lost'` before the overlay shows, and gameplay refuses a lost run. Score, words, refreshes, board and bag are saved after every word and refresh, and restored exactly on reload. Main Menu from GAME OVER doesn't leave a playable run behind.
- **Balatro.** `save_run()` (`misc_functions.lua:1452`) snapshots the whole game at state boundaries (`game.lua:3066, 3171, 3265, 3313`).
- **Needs.** B5.

### B8. Rewards: one table, and the screen shows it

- **Now.**
  - The round card shows `{$3}`, `{$4}`, `{$5}` and two `{EVENT}` cards literally (`between-rounds.html:24, 35, 62`) [played].
  - Every won stage, Quiz included, pays "BOSS BEATEN +$3" plus $2 per word left (`gameplay.js:485`) [played]. The sheet designs $3 / $4 / $5 / $8 for Quiz / Test / Exam / Final.
  - Both event buttons promise "+$8" (`event.html:17-18`), while Wordle's own screen shows +$100 / +$50 / +$20 / +$10 / $0 / −$5 (`wordle.js:6`) [played]. A first-guess Wordle pays about nine stage wins.
  - My Wordle loss cost $5, and the header kept showing the old total [played]. Nothing stops money going below zero there (`wordle.js:235`) [code].
  - Victory adds the winnings to `state.money` twice (`gameplay.js:490, 503`): the save held $15 while the page held $26 [played]. It's display only.
- **Done when.** One reward table (stage type → $) drives the round card, the victory modal and the payout. Event buttons show the real ladder. You've decided whether a $100 Wordle is intended. Money has a floor ($0, or −$20 once the sheet's Credit Card glyph exists).
- **Scoring impact.** Economy only. Write down income per round before and after.
- **Balatro.** End-of-round money is the blind reward, plus $1 per unused hand, plus interest (`state_events.lua:1165-1205`).

### B9. Bosses stay put and do what they say

- **Now.**
  - The boss is re-rolled with `Math.random()` on every load of the round card (`between-rounds.js:34`) and saved only on Continue [code]. Five loads of round 4 showed The Wall, The Elbow three times, then The Water [played]. The Wall's target is double (1,200 vs 600), so a reload dodges it.
  - The Wheel does nothing. No code handles `DebuffDrawnTiles` [code], and the board drawn under it had no Stone tiles [played].
  - The Elbow's lock only stops you deselecting that tile from the grid. The tile is never pre-selected, and CLEAR removes it [played].
  - The Final Exam draws from the same random pool; round 8 gave me The Wall at 12,000 [played].
  - Dead branches: `ForceDiscardHand` (`gameplay.js:355`) and `state.upgrades.topRow` (`gameplay.js:192, 241, 1536`) [code].
  - The Hook and The Water I only read [not verified in play].
- **Done when.** The boss is picked once per round, saved, and shown the same on every visit. Every boss effect type has a handler, enforced by a test in I2. The Elbow's rule is written down and enforced (for example: the tile starts selected and can't leave the word).
- **Balatro.** `reset_blinds()` picks the boss once per ante (`common_events.lua:2326-2335`). `get_new_boss()` prefers the least-used boss and saves showdown bosses for the final ante (`2338-2356`).
- **Needs.** B5.

### B10. The shop can't be gamed and sells nothing empty

- **Now.**
  - Reloading the shop re-rolls the whole stock for free [played: new stock, money unchanged]. The paid $5 reroll only changes the 2 glyph slots (`shop.js:71-82`) [code], so reloading is the better deal.
  - Closing any grab bag re-rolls the whole shop (`shop.js:360`) [played], so a $3 Tile Bag is a cheaper reroll.
  - Arcana ($4) and Spectral ($5) take your money and open empty, because `generateLoot` only has a TODO for them (`shop.js:264`) [played Spectral, with CONFIRM stuck at 0/1; Arcana by code].
  - Grab-bag glyphs skip the 5-slot check that shop items get (`shop.js:150` vs `:344`). A Mega Glyph bag took me to 7 glyphs with the counter reading "7/5". Two glyphs were invisible, and an invisible one still scored (+20 on RED) [played].
- **Done when.** The stock is saved per visit. Buying a bag removes only that bag. Arcana and Spectral stay out of the pool until C11. The slot cap is checked in one function that every source calls.
- **Balatro.** A reroll costs $1 more each time within one shop visit (`common_events.lua:2263-2269`).
- **Needs.** B5.

### B11. An empty bag doesn't mint wildcards

- **Now.** Refresh throws the 16 tiles away; they don't go back in the bag [code]. In one stage, after two words and five refreshes, the pool hit 0 and the empty slots refilled with blanks the bag never held [played]. Once the pool is empty, `drawTile` returns `new Tile('_')` forever (`gameplay.js:155-162`), and each of those rolls the 25% modifier [code]. A blank matches the first dictionary word: `validateWord('___')` returned AAH and `'_E_'` returned BED [played], so any run of blanks is a valid word. The sheet's own glossary (Scratchpad tab) says refreshes return tiles to the bag.
- **Done when.** Refreshed tiles go back (or a discard pile reshuffles in), an empty bag says so instead of minting tiles, and you've decided whether players pick a blank's letter.
- **Scoring impact.** Removes free wildcards. Blanks still score 0 points.
- **Needs.** I1.

### B12. The main menu works

- **Now.** OPTIONS and STATS do nothing (`index.html:32-33` has no handlers) [played]. `main-menu.js` exists but no page loads it [code]. The in-game OPTIONS works: music, sounds, the dev checkbox, "v0.0.1" [played]. There's no way to continue a run, because PLAY always wipes it (`index.html:38-45`) [code].
- **Done when.** OPTIONS opens the shared modal, STATS is hidden until lifetime stats exist, and CONTINUE appears when there's an active run.
- **Needs.** B5, B7.

### B13. Your names, your words

- **Now.**
  - 73 of the 97 vetted glyph names come from Balatro's joker list: 62 verbatim and 11 with "Joker" swapped for "Glyph" [code: compared with Balatro's `localization/en-us.lua`].
  - All 8 vetted bosses are Balatro boss names, and so are 4 of the 5 live today (Hook, Wall, Wheel, Water; The Elbow is yours).
  - The live upgrades Overstock, Overstock+ and Clearance Sale are Balatro voucher names, and the bag names follow its pack names (Arcana, Spectral, Jumbo, Mega).
  - The branch's glyph text still says things like "Boss Blind" and "poker word" [code].
  - Some glyph rows read like Bookworm Adventures text. Bow of Zyx talks about "damage" and "adjusted word length", neither of which exists here [not verified against Bookworm]. The Word Play tab is a transcription of another game's perk guide.
  - The sheet's planet upgrades still say "poker word". Its Scratchpad announcer list reuses Halo's multikill medal names (Killtacular, Killimanjaro…) [not verified against Halo].
- **Done when.** A rename table in the sheet covers every glyph, boss, upgrade and bag you plan to ship, with new card text, and all content work uses the new names. You already have an original naming vein in the sheet: the typographic marks (Pilcrow ¶, Em dash, Double dagger, Superscript, ∞, ±) and the 10 native boss ideas.
- **Why it blocks.** 1.0 is public on your domain. Borrowing structure is normal for the genre. Shipping another game's names and card text isn't. That's the practical line, not legal advice.
- **Needs.** Nothing. Do it before C1, C3, C5 and C8.

---

## 5. CONTENT GAP

Designed in the sheet, not in main, ranked by payoff per hour. C1 to C8 are in
1.0 (assumption A3), C9 and C10 are optional, and everything under the line is
post-1.0. All of it uses B13's names.

| # | Item | Sessions | Payoff | Needs | 1.0 |
|---|---|---|---|---|---|
| C1 | Final Exam boss | 1 | The win feels like a finale | B6, B9, B13 | Yes |
| C2 | Event words people know, plus Skip | 1 | Fair events | I5 | Yes |
| C3 | 10 word-native scoring glyphs | 1 | Biggest content jump per hour | I1, B10, B13 | Yes |
| C4 | Glyph slots and honest upgrade names | 1 | The classic build lever | B10 | Yes |
| C5 | 4 regular bosses | 1 | Boss variety goes from 5 to 9 | B9, B13 | Yes |
| C6 | Rarity tiers in the shop | 1 | 20+ glyphs feel like a range | C3 | Yes |
| C7 | Glyph lifecycle hooks | 1 | Unlocks economy and scaling glyphs | B5 | Yes |
| C8 | 10 economy and scaling glyphs | 1 | Glyph count reaches ~30 | C7, B13 | Yes |
| C9 | Interest | 1 | Rewards saving money | I6 | Optional |
| C10 | Definition event | 1 | A third event | — | Optional |
| | **1.0 line** | | | | |
| C11-13 | Arcana (22 cards) in three sittings | 3 | A second build axis | B10, C7 | Post |
| C14-15 | Enhancements, editions, stamps, gems | 2 | Tile-level builds | I1, I4 | Post |
| C16 | Special tiles | 1-2 | Board puzzles | C14 | Post |
| C17 | Roulette and Memory events | 2 | Variety | — | Post |
| C18 | The remaining ~67 vetted glyphs | many | Depth | B13, C7 | Post |

**C1. Final Exam boss.** The sheet vets two finals: Crimson Heart (a random glyph is
disabled each word, $8) and Cerulean Bell (one tile is always selected, $8).
Build one and always use it at round 8. Balatro only offers showdown bosses on
the final ante (`common_events.lua:2353-2356`).

**C2. Event words people know.** My Wordle answer was WAULS [played], and the
sheet's to-do names OOTID. Answers come from every NWL five-letter word
(`wordle.js:53`) [code]. Add a common-word answer list as a static file, keep NWL
for guesses, and add Skip inside Wordle and Word Scramble (both are sheet to-dos).

**C3. Ten word-native scoring glyphs.** Pick ones that only need `onScoring`,
which the game already calls. From the vetted list: Cédille (+89 for words
starting LE or LA); Sly, Clever and Devious (+50 for a pair of letters, +80 for
two pairs, +100 when the letters run in alphabetical order); Micro µ (+4 Mult
for 6 letters or fewer); Wooden Parrot (R tiles count double); Vowel Start (a
vowel first tile scores ×5); Second Tile and Fourth Tile (that tile scores ×3).
Add the branch's Ampersand (+50 for words containing AND), which the sheet
doesn't list, and keep its Pentagram (+100 for exactly 5 tiles) as a spare. The
branch's Cédille pays +40, not +89, so pick one. Vowel End waits for C7 because
it changes a tile permanently. Each glyph gets a test (I1) and a stated scoring
impact.

**C4. Glyph slots and honest upgrade names.** The sheet's Glyph and Glyph Plus
(+1/+2 slots, $10) don't exist, and the 5 is hardcoded in the shop (`shop.js:87,
150`) [code]. Code's "Verbose" (+1 word) is the sheet's "Wordy", so rename
it. The sheet's real Verbose shifts the length table one slot for $20 (5 letters
×2, 6 ×3, 7 ×5, 8 ×8; Verbose+ starts at 4). That's a big scoring change, so ship
it only with the simulator (I6).

**C5. Four regular bosses** (vetted): The Manacle (−1 word size), The Needle (one
word only, target ×1), The Tooth (lose $1 per letter played), The Flint (halve
base points and Mult). Each is a few lines in B9's handler table.

**C6. Rarity tiers.** The sheet gives nearly every vetted glyph a rarity and a
price ($1 to $20). Main has all 10 Common at $6. The glyph bags carry weights
(75% Common, 20% Uncommon, 5% Rare) that no code reads [code]. Balatro rolls 70% Common, 25% Uncommon, 5% Rare (`common_events.lua:1970`).

**C7. Glyph lifecycle hooks.** The `Glyph` base class declares `onTilePlayed`,
`onHandPlayed`, `onBlindComplete`, `onRoundStart`, `onTilePurchased`,
`onTileSold` and `onDestroy` (`game-objects.js`) [code]. The game calls only
`onScoring` [code], and no branch glyph defines any of the others [code]. Call
each one at its moment and keep glyph memory in run state (AGENTS.md). Balatro
has about 40 trigger contexts in `card.lua`; these seven are plenty for 1.0.

**C8. Ten economy and scaling glyphs** from the vetted list, renamed. Candidates
by the sheet's names: Credit Card, Golden Glyph, Egg, Rocket, Ice Cream, Popcorn,
Hiker, To Do List, Delayed Gratification, Ramen.

**C9. Interest.** The sheet's upgrade ideas raise an interest cap ($10 / $20),
but the code has no interest at all [code]. Balatro pays $1 per $5 held, up to
$5 (`interest_amount = 1`, `interest_cap = 25`, `game.lua:1909-1910`). It's an
economy change, so it needs the simulator (I6).

**C10. Definition event.** The sheet lists it. It's word-native and fits the
Wordle page pattern.

**C11 to C13. Arcana.** Sitting one: a consumable slot in run state, a use button
in gameplay, and the first 7 cards. Sittings two and three: the other 15, then
Spectral. Start from the branch's data and the `consumables-sandbox.js` handlers.

**C14 and C15. Tile enhancements.** Start from the branch's `WordScoreCalculator.js`
and fix its Mirror. Before adding retriggers (Bold, the Red stamp), adopt
Balatro's fixed scoring order. `evaluate_play` (`state_events.lua:571`) runs
"before" effects, then each played card with its repetitions (669-695), then held
cards (802-823), then jokers (905), then joker-on-joker (920), then chips × mult
(1031-1049), then "after" effects (1070). AlphaBoss has one glyph pass today.

**C16. Special tiles.** The branch has all five in `ALL_SPECIAL_TILES`.

**C17.** Roulette and Memory. **C18.** The rest of the vetted glyphs, once renamed.

---

## 6. IMPROVEMENTS

### I1. Tests, part 1: scoring and words (1 sitting, right after B4)

This needs zero dependencies and no package.json. Node 22 ships `node:test` and
`node:vm`, which can load the game's classic scripts unchanged. I checked
[played, in Node]:

- `game-objects.js` and `definitions.js` load in a `vm` context with no DOM.
- A glyph's `onScoring` ran headless and returned +20 for R-E-D.
- 100,000 rolled tiles came out 14.8% booster and 10.2% multiplier.
- `gameplay.js` won't load (`ReferenceError: document is not defined`).

So the first move is to lift `calculateWordScore`, `validateWord`,
`WORD_LENGTH_MULTIPLIERS`, `ROUND_TARGETS` and the stage-target math into a
DOM-free `rules.js`, loaded by `gameplay.html` before `gameplay.js`. That's one
more script tag and no build step.

Tests live in `tests/*.test.mjs` and run with `node --test tests/`. They assert:

- **Formula:** TOES with one ×2 tile = 4 × 2 × 1 = 8. COIN with two ×2 tiles = 6 × 4 × 1 = 24. RED with the e Glyph = (4 + 20) × 2 = 48. I saw all three in play.
- **Length table:** 3 and 4 letters ×1, 5 ×1, 6 ×2, 8 ×5, 16 ×233, and no entry below 5.
- **Tiles:** a Booster adds 10 to base; a Multiplier doubles the whole word's multiplier; Stone adds nothing. Decide and assert whether glyphs see Stone.
- **Bag:** `TILE_DISTRIBUTION` has 100 tiles and 2 blanks, and every letter has a value.
- **Words:** Q plays as QU (QIT → QUIT, QEEN → QUEEN), blanks resolve the way B11 decides, and fewer than 3 letters is rejected.
- **Odds:** with seeded randomness (I3) the modifier roll gives exact counts. Unseeded, it stays within a point of the configured odds.

### I2. Tests, part 2: the things that broke silently (1 sitting, after B5)

- **Static checks**, as a Node script that reads the HTML and JS files: every `src` and `href` resolves with exact case (catches `sounds/` vs `Sounds/`); no two scripts on one page declare the same top-level name (catches B1); no `{$` or `{EVENT}` in shipped HTML; no dev panel visible without the dev switch.
- **Save:** the default holds every field any page writes, and `migrate()` turns a v0 save into v1.
- **Shop:** glyphs never exceed the slot cap by any path; every bag in the pool yields at least `picks` items; buying a bag changes no other slot; reroll cost never drops below 0.
- **Bosses:** every boss effect type has a handler (this would have caught The Wheel), and a round's boss is identical across loads.
- **Run arc:** walking 8 × 5 stages ends with `status: 'won'` and never reaches round 9. A loss ends with `status: 'lost'`.
- **Money:** the reward on the card equals the payout for every stage type.
- **GAME OVER:** words played = words per stage − words left.

### I3. Architecture: keep the pages, fix the save (verdict, plus 1 sitting)

**Verdict: the multi-page + localStorage design survives 1.0.** Each page works
today, Pages serves it raw, and a single-page rewrite would take several sittings
with nothing a player would notice. Balatro handles the same problem by saving
the whole run at every state boundary. What fails here is the save, not the
pages: two defaults (B5), no version (B5), nothing saved mid-stage (B7) or
mid-shop (B10), and randomness that a reload re-rolls (B7, B9, B10).

B5 fixes the first two. This sitting adds **seeded randomness**: store a seed and
draw counters in run state, and route every roll (board draws, the modifier roll,
shop stock, the boss pick) through one seeded function. Then a reload replays the
same result and tests are reproducible. Balatro does this with `pseudoseed` and
`pseudorandom` (`misc_functions.lua:298, 315`). Revisit the architecture after
1.0 only if you want animation across screens.

### I4. The 15/10 modifier roll becomes config (1 sitting, with or after I1)

**Yes, make it config.** A plain object such as
`TILE_MODIFIER_ODDS = { booster: 0.15, multiplier: 0.10 }` in `game-objects.js`
needs no build step. Give it per-source overrides for the starting bag, shop and
bag tiles, and minted tiles. Why:

- It's the strongest scoring lever in the game, and it's invisible. One Multiplier doubles the whole word and two make ×4: COIN went from 6 points to 24 [played].
- It's rolled once per run when the 100-tile bag is created, and the bag persists, so each run's power is fixed at the start and varies a lot. My run got 15 boosters and 15 multipliers, 30% enhanced against 25% nominal [played].
- The sheet plans 7+ enhancement types with Bronze/Silver/Gold, and the branch already grew the roll to 7 types and 55% enhanced. An if/else ladder (`game-objects.js:197-202`) won't carry that.
- Tests need to set the odds to 0.

**Scoring impact:** none if the defaults stay 0.15 and 0.10. While you're there,
decide whether tiles minted from an empty bag roll at all. B11 makes that moot if
the bag never mints.

### I5. Ship the dictionary (1 sitting)

The word list is fetched at load from raw.githubusercontent.com [code] (191,851
words [played]) into an array searched with `includes` [code]. If the fetch
fails, the fallback list (`gameplay.js:151`, 245 words) takes over. I checked
95 of its entries against NWL and 67 aren't words (WOG, ZID, PON…) [played]. Commit the list
as a static file, look words up in a `Set`, index by length for blank matching,
and add the common-word list C2 needs. That also removes a third-party dependency
at play time.

### I6. A balance simulator, then targets set on purpose (1 to 2 sittings, needs I1 and I4)

What I have is anecdote. One 4-letter word (COIN, 24) cleared round 1's Quiz
alone. With 7 glyphs bought on test money, six 3-letter words made 1,088, about a
third of round 8's Quiz target of 3,000 [played]. Whether the curve is too easy
over a natural run is [not verified].

Build a Node script that plays greedy best-word on seeded random boards with a
given glyph set, over a few thousand runs, and reports where runs die. For shape:
Balatro's base targets go 300 → 50,000 over 8 antes, ×167
(`misc_functions.lua:919`); AlphaBoss goes 20 → 3,000, ×150. Set `ROUND_TARGETS`
from the results and record the before and after in AGENTS.md (rule 3).

### I7. Dead code and duplicates (1 sitting, after I2)

- Delete `main-menu.js` and `event.js`, which no page loads.
- Keep one copy each of `shuffleArray` (`shared.js:91`, `gameplay.js:117`, `shop.js:484`), `getRunState`/`saveRunState` (`shared.js:69`, `gameplay.js:1603`), `ROUND_TARGETS` (also in `between-rounds.js:3`), and `openOptionsModal`/`closeOptionsModal` (`shared.js:12`, `gameplay.js:1002`).
- Remove the `ForceDiscardHand` and `topRow` branches.
- Fix two wrong comments: "additive bonus, not a multiplier" (`gameplay.js:44`) and "All 84 tiles" (`gameplay.js:104`; it's 100).

### I8. AGENTS.md corrections (half a sitting)

- "Multiplier (x2 on that tile)" should say it doubles the whole word's multiplier (COIN = 6 × 4) [played].
- The run state also carries `currentBossId`, `stageTarget`, `wordsPerRound`, `refreshesPerRound`, `shopItemSlots` and `rerollCostModifier`. Until B5 lands, none of them is in the `shared.js` default.
- The modifier roll happens once per run (the bag persists). It also runs on every tile from a tile bag and on every blank minted from an empty pool.
- The two branches exist only as `origin/Sandbox-Glyph` and `origin/ludonarritative`.
- Add the verified blockers to Known problems.

### I9. Input and accessibility (1 sitting)

Tile buttons have no `aria-label`. Their only text is the letter and its value
("H" then "14"), and a booster or multiplier shows only as a CSS class
[played]. Add proper labels, keyboard play (type letters to select, Enter to
play, Backspace to remove) and a visible focus. The phone layout fits at 375 × 812
with no sideways scroll [played]. The sheet's s/m/l/xl sizes are [not verified].

### I10. The public face (1 sitting, last before release)

- Rewrite the README once, from AGENTS.md. It still describes a 4×4 Boggle game with timed rounds.
- `manifest.json` also says "Boggle" and points at `images/icon-192x192.png` and `images/icon-512x512.png`, which don't exist [code].
- Add a credits line for the fonts (m3x6, m5x7, m6x11plus). I didn't check their license [not verified]. The repo's `m6x11plus.ttf` is not Balatro's copy; the bytes differ [code].

### I11. Optional: run the tests on every push (half a sitting)

A GitHub Actions workflow that runs `node --test tests/`. This isn't a build step:
Pages still serves the files exactly as committed (AGENTS.md rule 1).

---

## 7. POST-1.0

None of this is in 1.0:

- **Endless mode** after a win. Past ante 8, Balatro's target formula keeps growing (`misc_functions.lua:927-930`).
- **Content below the line:** Arcana, Spectral and planets (C11 to C13); enhancements, editions, stamps and gems (C14, C15); special tiles (C16); Roulette and Memory (C17); the rest of the glyphs (C18); the unvetted bosses and the 10 native boss ideas.
- **The ludonarrative layer** (`origin/ludonarritative`). Keep it off the served tree until it's ready to be found.
- **Meta systems:** lifetime stats behind STATS, decks or "pathing as decks", stakes, companions.
- **From the to-do list:** hold, discard, row/column expansion, bigrams/trigrams, bag filter/sort, bonus power-up tiles for long words, tile animation and juice, music in scale, rerolls that cost money, word search/category and other new word games.
- **Glyphs tab rows 99 to 337:** un-vetted Balatro jokers, bigram/trigram and Bookworm treasure ideas, typographic name ideas, Word Play modifiers. Mine them for ideas, under B13's rule.

---

## 8. Balatro: where to look

Paths are under `Desktop\balatro\Balatro\`. Take ideas and structure from here,
not names or text (B13).

| Pattern | Where | Used in |
|---|---|---|
| Win at ante 8, then optional endless | `functions/state_events.lua:111`; `game.lua:1884` | B6 |
| Target curve | `functions/misc_functions.lua:919` (300 … 50,000) | I6 |
| End-of-round money and interest | `functions/state_events.lua:1165-1205`; `game.lua:1909-1910` | B8, C9 |
| One boss per ante, least-used first, a showdown boss at the end | `functions/common_events.lua:2326-2356` | B9, C1 |
| Reroll cost grows within one shop visit | `functions/common_events.lua:2263-2269` | B10 |
| Save at state boundaries | `functions/misc_functions.lua:1452`; `game.lua:3066, 3171, 3265, 3313` | B7, I3 |
| Seeded randomness | `functions/misc_functions.lua:206, 253, 298, 315` | I3 |
| Rarity roll 70 / 25 / 5 | `functions/common_events.lua:1970` | C6 |
| Scoring order with retriggers | `functions/state_events.lua:571-1070` | C14 |
| About 40 joker trigger contexts | `card.lua` | C7 |

---

## 9. What I did not read or verify

These are known gaps, so they're decisions and not surprises:

- **Natural play.** I never played round 1 to round 8 without editing the save. Late-game states came from localStorage edits.
- **Not play-tested:** The Hook, The Water, buying a tile bag, Overstock, Clearance Sale, Refresh, Word Scramble played for real (I only used Auto Win), the options sliders, touch input on a real phone, browsers other than the app's built-in one, and performance.
- **The live site.** I didn't open https://www.daddywaggles.com/AlphaBoss/, so the `Sounds/` case 404 is [not verified], and so is whether the site serves the same commit as `main`. `main` is one commit ahead of `origin/main` (the AGENTS.md commit).
- **CSS.** I read only the rules I searched for (the dev panel, the lock). I didn't read `gameplay.css` (1,952 lines) or the other stylesheets in full. The Elbow's padlock icon shows in play, but I didn't find where it's styled.
- **gameplay.js.** I read the game-logic functions (init, draw, refresh, select, play, score, victory, defeat, dev controls) and skimmed the rendering and animation code.
- **Reference/**: the 7 mockup PNGs are unopened.
- **Fonts:** license not checked.
- **Sandbox-Glyph.** I ran only its main game. I didn't run its 12 sandbox pages, read every sandbox script, or open its 40 glyph images.
- **The sheet.** I read cell values on all 15 tabs, but not cell comments, notes, formulas, colors or hidden columns. I skimmed Glyphs rows 99 to 337 rather than diffing them one by one. The 62/11 Balatro counts compare names only; I didn't compare card text word for word. The Bookworm and Word Play sources are inferred from the sheet's own wording.
- **Balatro.** I read it by search, not in full. I read the run loop, win check, scoring order, money, boss selection, rerolls, saves, randomness, rarity, and the names in `en-us.lua`. I didn't read the UI, decks, stakes, challenges or most card definitions. Your note said to ignore `Balatro/Balatro`, but in this copy the Lua source exists only at `Desktop\balatro\Balatro\`. The duplicated folders are `localization/` and `resources/`, which appear at both levels. So I read `Desktop\balatro\Balatro\`.
- **The repo.** I didn't check whether the GitHub repo is public, or the Pages settings (Jekyll, custom domain).
- **No balance simulation was run.** I6 is a proposal.
