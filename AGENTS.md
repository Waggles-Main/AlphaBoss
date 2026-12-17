# AlphaBoss — read this before touching anything

A daily word roguelike. Vanilla JS, no build step, no framework, no bundler, no
package.json. GitHub Pages serves these files exactly as they sit.
Live at https://www.daddywaggles.com/AlphaBoss/

Everything below was read out of the source for 1.0 (2026-12-17). When this
file and the code disagree, the code is right and this file gets fixed first.
The README is written from this file.

## What the game is

Draw letter tiles from your bag onto a 4×4 board, spell words, beat a score
target before your words run out. Eight rounds. Each round is five stages:

```
  Quiz  →  Event  →  Test  →  Event  →  Exam (boss)
  ×1 target         ×1.5              ×2, the boss can change it
```

Between play stages you shop for Glyphs (passive scoring rules, the "jokers"),
Upgrades and Grab Bags. Events are a choice of Wordle, Word Scramble or skip.
Round 8's Exam is the Final Exam. Beat it and the run is won.

Two modes:

- **Daily.** Everyone gets the same seed for the date (`daily-YYYY-MM-DD`, local
  date). Daily #1 is 2026-12-17. One attempt; the first finish is the record.
  Ends in a recap with a shareable emoji grid and stats like NYT games.
- **Free play.** A random seed, same rules, same recap, no stats.

## File map

```
  index.html  menu.js  menu.css        title screen: daily, free play, stats
  between-rounds.html/.js/.css         the round map (5 stage cards)
  gameplay.html/.js/.css               a Quiz, Test or Exam. UI only
  shop.html/.js/.css                   glyphs, upgrades, grab bags, reroll
  event.html/.js/.css                  pick Wordle, Scramble or skip
  wordle.html/.js/.css                 event: seeded Wordle
  word-scramble.html/.js/.css          event: seeded 6-word scramble
  recap.html/.js/.css                  end of run: grid, ratings, AlphaBot
  common.css                           shared UI: toasts, loading, focus, a11y

  rules.js        THE GAME. No DOM. RNG, run shape, stages, scoring, words,
                  AlphaBot, bosses, shop, events, recap and stats. Every
                  number in the rules section below lives here.
  game-objects.js base classes (Glyph, Tile, Boss, GrabBag…), TILE_VALUES,
                  TILE_DISTRIBUTION, the tile modifier roll
  definitions.js  every concrete glyph, upgrade, grab bag and boss
  words.js        common 3/4/5-letter lists for Wordle answers and Scramble
  shared.js       save slots, routing, dictionary loader, options modal,
                  glyph tray and sell dialog, bag viewer, toasts
  tooltips.js  sound.js                helpers
  icon.svg  manifest.json  Fonts/  Sounds/  Reference/

  tests/          node --test. Rules, run arc, events, static page checks
  .github/workflows/tests.yml  runs node --test on every push
  tools/simulate.mjs  bot runs for balance + the board-luck table
  NAMES.md        every item's name, old name and why
  ROADMAP-1.0.md  what 1.0 set out to fix
```

Script order on every page: game-objects, definitions, (words), rules, shared,
(tooltips, sound), then the page script. Classic scripts share one global
scope, so **a top-level name declared in two scripts kills the page**. A test
checks this.

## The rules, as the code implements them

Change any of these only on purpose, and say so out loud.

### Scoring (`scoreWord` in rules.js)

```
  points = Σ (tile.value + tile.mult + tile.bonus)  over live tiles
           + glyph Points
  mult   = (Π tile.mult_mult + glyph Mult) × glyph xMult
  The Red Pen: points ÷ 2, mult ÷ 2 (never below 1)
  score  = round( points × mult × lengthMult(tiles + lengthShift) )
```

`tile.mult` is a flat point bonus (a Booster tile has `mult: 10`), despite the
name. Blotted tiles (The Blot) add nothing and trigger nothing.

`WORD_LENGTH_MULTIPLIERS` is Fibonacci from 5 tiles and has no entry below 5,
so 3 and 4 tile words multiply by 1. A Q tile counts as one tile.

```
  5:1  6:2  7:3  8:5  9:8  10:13  11:21  12:34  13:55  14:89  15:144  16:233
```

The Verbose upgrade adds `lengthShift` 1 (Verbose+ 2): a word scores the length
bonus of a word that many tiles longer.

### Tiles

```
  TILE_DISTRIBUTION   100 tiles: 12 E, 9 A, 9 I, 8 O, 6 N, 6 R, 6 T, 4 D,
                      4 L, 4 S, 4 U, 3 G, 2 each BCFHMPVWY, 1 each JKQXZ,
                      2 blanks (_)
  TILE_VALUES         A E I L N O R S T U = 1 · D G = 2 · B C M P = 3
                      F H V W Y = 4 · K = 5 · J X = 8 · Q Z = 10 · _ = 0
  TILE_MODIFIER_ODDS  starting bag: 15% Booster (+10 points), 10% Multiplier (×2)
                      shop tiles:   30% Booster, 20% Multiplier
                      blanks never roll
```

The board holds 16 tiles. Played and refreshed tiles go to a discard pile; when
the bag runs dry the discards are shuffled back in. No tile is ever created
mid-stage.

### Words

- Dictionary: NWL2020, fetched at runtime from the scrabblewords GitHub repo and
  kept in the Cache API (`alphaboss-words-v1`). It is not committed. A failed
  load shows a retry card; there is no fallback list.
- Minimum 3 tiles.
- **A Q tile always plays as QU.**
- A blank can be any letter. When several words fit, the highest-scoring one
  wins; ties go to the earliest in the list.

### Stages and targets

```
  ROUND_TARGETS = [20, 50, 125, 300, 650, 1200, 2100, 3000]
  target = ROUND_TARGETS[round-1] × 1 (Quiz), 1.5 (Test), 2 (Exam)
  5 words and 5 refreshes per stage (Wordy and Fresh Page add more)
```

Bosses (see NAMES.md for every rule): rounds 1–7 each draw a different regular
boss from the run's seed, respecting each boss's first round. Round 8 draws
Writer's Block or Stuck Key.

### Money

```
  start $4
  win a stage   Quiz $3 · Test $4 · Exam $5 · Final Exam $8
                + $1 per word left
                + interest: $1 per $5 held before the payout, cap $5
                  (Savings Bond $10, Savings Bond+ $20)
  reroll        $5, +$1 for each reroll in the same visit, Coupon −$2 each
  Wordle        solved in 1–2: $8 · 3: $6 · 4: $5 · 5: $4 · 6: $3 · miss: $0
  Scramble      $1 a word, $8 for all six, 2 minutes
  debt          money never goes below $0, or −$20 with the IOU glyph
```

### AlphaBot, Skill and Luck (the recap)

After every word, `analyzeBoard` finds every playable word on that board (about
3,500 on an average board, about 26 ms) and scores each one as you would have.

- **Skill** for a word is the share of the board's playable words it beat:
  100 only for the best word on the board, otherwise capped at 99. A run's
  Skill is the mean.
- **Luck** for a board is where its best possible word falls in
  `BOARD_LUCK_QUANTILES`, a table from 2,000 random boards
  (`node tools/simulate.mjs <NWL2020.txt>` rebuilds it).

### Run state

Three localStorage slots and a pointer, all versioned (`RUN_VERSION = 1`):

```
  alphaBossRun         free-play run
  alphaBossDailyRun    today's daily
  alphaBossActiveSlot  'free' or 'daily'
  alphaBossDaily       { version, records: { 'YYYY-MM-DD': record } }
```

Other keys: `alphaBossMusicVolume`, `alphaBossSfxVolume`, `alphaBossPlayedBefore`.
sessionStorage: `alphaBossDev`, `alphaBossSaveCleared`.

Every screen is its own page; the run is saved on the way out and loaded on the
way in. `run.screen` says which page the run belongs on, and each page calls
`requireScreen(...)` to bounce you to the right one. What a change must respect:

- **Settle before you show.** Rewards, losses and purchases are saved before any
  modal appears, so a reload can never pay twice or lose a result.
- Glyphs come back from storage as plain objects and are rebuilt from
  `GLYPH_MAP` on every scoring pass. A glyph that remembers anything keeps it
  in `run.glyphs[i].state`, never on `this`.
- A new run-state field needs a default in `createRun`, and a step in
  `migrateRun` if old saves must change shape. A test fails if an upgrade
  writes a field with no default.
- Anything random that must match for everyone on a daily goes through
  `randomFor(seed, ...)` or `makeRng(seed, ...)`, never `Math.random()`.

## Rules for working here

1. **Never add a build step, a framework, or a package.json** without being
   asked. Pages serves this directory raw.
2. **Run the tests.** `node --test` from the repo root (Node 22; `node --test
   tests/` does not work there). Add `ALPHABOSS_NWL=<path to NWL2020.txt>` to
   check the event puzzles against the real dictionary.
3. **State the scoring impact of every change.** If an edit touches
   `scoreWord`, `TILE_VALUES`, `TILE_DISTRIBUTION`, `TILE_MODIFIER_ODDS`,
   `WORD_LENGTH_MULTIPLIERS`, `ROUND_TARGETS`, stage rewards, or any glyph or
   boss hook, say what it does to scoring before and after.
4. **One feature per commit.**
5. **Verify by playing.** `python -m http.server 4321` here, then open
   `http://127.0.0.1:4321/`. Add `?dev=1` for the dev panel; using it marks the
   run and daily stats skip it.
6. **Bump the `?v=` tag on every release.** Every script and stylesheet link
   carries `?v=1.0.0`. GitHub Pages caches for 10 minutes, so without a bump a
   returning player can get a new page with an old `rules.js`. A test checks
   that every page uses the same tag.
7. **New content gets a name in NAMES.md.** A test fails if an item is missing.
8. `gameplay.css` is also loaded by `wordle.html`. Check Wordle after layout
   changes there.

## Known gaps after 1.0

- The tile modifier odds are a first guess, not tuned.
- Tarot, Planet and Spectral tiles exist only as base classes; nothing sells them.
- Branches `Sandbox-Glyph` and `ludonarritative` are unmerged; their glyph ideas
  were mined for the sheet (see ROADMAP-1.0.md).
- Balance is checked one stage at a time, not as whole runs. `tools/simulate.mjs`
  (30 seeds a stage, a fixed glyph build, no refreshes, 2026-12-17): a bot
  playing its best word of up to 5 tiles passes every stage through round 5 at
  least 90% of the time and never passed the Final Exam; at up to 7 tiles it
  passed the Final Exam 83% of the time. Real players refresh and choose
  glyphs, so read these as floors.
