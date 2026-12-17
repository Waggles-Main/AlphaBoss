# AlphaBoss — read this before touching anything

A browser roguelike word game. Vanilla JS, no build step, no framework, no
bundler, no package.json. GitHub Pages serves these files exactly as they sit.
Live at https://www.daddywaggles.com/AlphaBoss/

**The README is stale. Do not build from it.** It describes a 4x4 Boggle board
with 60-second timed rounds and a coin shop selling "Time Boost" and "Score
Multiplier." None of that is the current game. Everything below was read out of
the source on 2026-12-17. When this file and the README disagree, this file is
right and the README should be fixed.

## What the game actually is

A Balatro-shaped word game. You draw letter tiles from a bag into a rack, spell
words, and try to beat a score target before running out of hands. Between
rounds you spend money in a shop on Glyphs (passive scoring modifiers, the
"jokers"), Upgrades, and Grab Bags. Every few rounds you face a Boss with a
rule-breaking effect for the duration.

## File map

```
  index.html + main-menu.js + menu.css      title screen
  gameplay.html + gameplay.js + .css        THE GAME. 1,746 lines. The hot spot.
  between-rounds.html + .js + .css          post-round screen
  shop.html + shop.js + shop.css            buy glyphs, upgrades, grab bags
  event.html + event.js + event.css         event nodes
  wordle.html / word-scramble.html          side minigames, self-contained
  shared.js                                 run state read/write, options modal,
                                            glyph tooltip + sell interaction
  game-objects.js                           Glyph, Consumable, TarotTile,
                                            PlanetTile, GrabBag, Tile, Boss,
                                            TileModifier. Base classes + the
                                            tile distribution and values.
  definitions.js                            every concrete Glyph, Upgrade,
                                            GrabBag and Boss. 575 lines.
  tooltips.js  sound.js                     shared helpers
  Fonts/ Sounds/ Reference/                 assets
```

Branches: `main`, plus `Sandbox-Glyph` and `ludonarritative`, both unmerged.

## The rules, as the code actually implements them

Change any of these only on purpose. If you change one, say so out loud.

### Scoring

```
  finalScore = round( (baseScore + glyphBonusScore)
                      * (tileMultiplier + glyphBonusMult)
                      * lengthMultiplier )

  baseScore       sum of (tile.value + tile.mult) over played tiles
  tileMultiplier  product of tile.mult_mult, starts at 1
  lengthMultiplier  from WORD_LENGTH_MULTIPLIERS, DEFAULTS TO 1
```

`WORD_LENGTH_MULTIPLIERS` is Fibonacci from length 5 up, and **has no entries
below 5**, so every word of 1 to 4 letters scores at multiplier 1:

```
  5:1  6:2  7:3  8:5  9:8  10:13  11:21  12:34  13:55  14:89  15:144  16:233
```

The comment above it says "this is now an additive bonus, not a multiplier."
That comment is wrong. It is used as a multiplier. Do not act on the comment.

### Tiles

```
  TILE_DISTRIBUTION   100 tiles: 12 E, 9 A, 9 I, 8 O, 6 N, 6 R, 6 T, 4 D,
                      4 L, 4 S, 4 U, 3 G, 2 each BCFHMPVWY, 1 each JKQXZ,
                      2 blanks (_)
  TILE_VALUES         A E I L N O R S T U = 1 · D G = 2 · B C M P = 3
                      F H V W Y = 4 · K = 5 · J X = 8 · Q Z = 10 · _ = 0
```

Every `new Tile()` rolls its own modifier: **15% chance Booster (+10 to that
tile's contribution), next 10% chance Multiplier (x2 on that tile)**. That is
25% of all tiles carrying an enhancement. This is in the Tile constructor, not
in a config, and it is labelled a placeholder.

### Word validation

- Dictionary is NWL2020 Scrabble, loaded into the `dictionary` array.
- **`Q` is automatically expanded to `QU` before lookup.** A played `Q` tile
  counts as the two letters QU.
- A blank `_` becomes a regex `[A-Z]` and the code returns **the first
  dictionary word that matches**. The player does not choose what the blank
  becomes; dictionary order does. Know this before changing blank behavior.
- Stone tiles, from the boss The Wheel, contribute nothing: the scoring loop
  `return`s on them before adding value or multiplier.

### Round targets

```
  ROUND_TARGETS = [20, 50, 125, 300, 650, 1200, 2100, 3000]
```

### Run state

One localStorage key, `alphaBossRun`, holding:

```js
{ round: 1, stageIndex: 0, money: 4, upgrades: {}, glyphs: [], masterTileSet: null }
```

Other keys: `alphaBossMusicVolume`, `alphaBossSfxVolume`, `alphaBossPlayedBefore`,
`alphaBossDevControlsEnabled`.

**This is the architecture's weak point and the thing most likely to break.**
Every screen is its own HTML page. State is serialized to localStorage on the
way out and parsed on the way in. Consequences a change must respect:

- Glyphs come back from storage as **plain objects, not class instances**.
  `calculateWordScore` rehydrates them through `GLYPH_MAP[glyphData.id]` and
  constructs a fresh instance every scoring pass. Any glyph that needs to
  remember something across hands must store it in run state, not on `this`.
- Adding a field to run state means updating the default in `getRunState()` in
  `shared.js`, or every existing save silently gets `undefined`.
- There is no migration or versioning. A shape change breaks saves in progress.

## Rules for working here

1. **Never add a build step, a framework, or a package.json** without being
   asked. Pages serves this directory raw. A build step means the live site
   and the repo stop matching.
2. **Never edit the README to match a change.** Fix this file first; the README
   is already wrong and should be rewritten from this file, once.
3. **State the scoring impact of every change.** If an edit touches
   `calculateWordScore`, `TILE_VALUES`, `TILE_DISTRIBUTION`,
   `WORD_LENGTH_MULTIPLIERS`, `ROUND_TARGETS`, the Tile constructor's modifier
   roll, or any `onScoring`, say what the change does to scoring before and
   after. Silent balance changes are the failure mode this file exists to stop.
4. **One feature per change.** This repo has no tests. A one-shot that touches
   four systems cannot be reviewed by playing one round.
5. **Verify by playing, until there are tests.** `python -m http.server 4321`
   in this directory, then open the preview. Reaching the shop and scoring one
   word exercises most of the state path.
6. `gameplay.js` is 1,746 lines. Read the specific function before editing it.
   Do not reformat the file.

## Known problems, not yet fixed

- No automated checks of any kind. Scoring, validation and the shop economy can
  all break silently.
- The README describes a different game.
- The modifier roll in the Tile constructor is marked a placeholder and is
  hardcoded rather than configured.
- The "additive bonus, not a multiplier" comment above
  `WORD_LENGTH_MULTIPLIERS` contradicts the code.
- Two unmerged branches, `Sandbox-Glyph` and `ludonarritative`, state unknown.
- `shuffleArray` is defined in both `shared.js` and `gameplay.js`.
