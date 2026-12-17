# AlphaBoss names

Every glyph, upgrade, grab bag and boss that ships in 1.0, what it used to be
called, and why. This is roadmap item B13: the 0.x game shipped Balatro's boss,
voucher and pack names, and 1.0 is public on your domain.

The theme is the writing desk: typography, ink, school and publishing. Ids are
internal and never change, so old saves keep working. When this file and the
sheet disagree, this file is what the code says.

## Renamed

### Bosses

| Id | 0.x name | 1.0 name | From round | Rule in 1.0 | Change |
|---|---|---|---|---|---|
| `boss_the_hook` | The Hook | **The Shredder** | 3 | After every word, 4 random tiles on the board are shredded. | Name only |
| `boss_the_wall` | The Wall | **The Thesis** | 2 | Score at least 4× the round's base score, not 2×. | Name only |
| `boss_the_wheel` | The Wheel | **The Blot** | 3 | 1 in 7 tiles comes out blotted and scores nothing. | Name; blots are now drawn on the tile |
| `boss_the_water` | The Water | **Dry Ink** | 2 | No refreshes in this Exam. | Name only |
| `boss_the_elbow` | The Elbow | **The Capital** | 1 | Every word must start with the capital letter. | Rule reworked. "First tile is locked" became a seeded capital (one of B F G H M N O P R S W) pinned first in every word |

Rounds 1 to 7 each draw a different regular boss, seeded by the run. Round 8,
the Final Exam, draws one of the two final bosses below.

### Upgrades

| Id | 0.x name | 1.0 name | Effect in 1.0 |
|---|---|---|---|
| `upgrade_overstock` / `_plus` | Overstock / + | **Extra Shelf** / + | +1 glyph for sale in every shop, +1 more |
| `upgrade_clearance_sale` / `_plus` | Clearance Sale / + | **Coupon** / + | Rerolls cost $2 less, $2 less again |
| `upgrade_verbose` / `_plus` | Verbose / + | **Wordy** / + | +1 word in every stage, +1 more |
| `upgrade_refresh` / `_plus` | Refresh / + | **Fresh Page** / + | +1 refresh in every stage, +1 more |

Watch the name swap: **"Verbose" in 0.x meant +1 word. In 1.0 it is the length
upgrade** (below). That follows the sheet, which already called +1 word "Wordy"
and the length shift "Verbose". The sheet's "Reroll" and "Wasteful" were not
used: Wasteful is a Balatro voucher name, and Reroll reads as the shop button.

### Grab bags

| Id | 0.x name | 1.0 name | Contents |
|---|---|---|---|
| `grab_bag_tile` | Tile Bag | **Letter Bundle** | 3 random tiles straight into your bag |
| `grab_bag_tile_normal` | Normal Tile Grab Bag | **Tile Pouch** | Choose 1 of 3 tiles |
| `grab_bag_tile_jumbo` | Jumbo Tile Grab Bag | **Tile Sack** | Choose 1 of 5 tiles |
| `grab_bag_tile_mega` | Mega Tile Grab Bag | **Tile Trunk** | Choose 2 of 5 tiles |
| `grab_bag_glyph_normal` | Normal Glyph Grab Bag | **Glyph Pouch** | Choose 1 of 2 glyphs |
| `grab_bag_glyph_jumbo` | Jumbo Glyph Grab Bag | **Glyph Sack** | Choose 1 of 4 glyphs |
| `grab_bag_glyph_mega` | Mega Glyph Grab Bag | **Glyph Trunk** | Choose 2 of 4 glyphs |

### Vowel glyphs

| Id | 0.x name | 1.0 name | Effect (unchanged) |
|---|---|---|---|
| `glyph_a` … `glyph_u` | A Glyph … U Glyph | **Big A … Big U** | Played tiles with that vowel give +3 Mult |
| `glyph_a_points` … `glyph_u_points` | a Glyph … u Glyph | **Little a … Little u** | Played tiles with that vowel give +20 Points |

## Removed

| Id | 0.x name | Why |
|---|---|---|
| `grab_bag_arcana` | Arcana Grab Bag | Sold Tarot tiles, which 1.0 doesn't have. Pack name was Balatro's |
| `grab_bag_spectral` | Spectral Grab Bag | Same, for Spectral tiles |
| `grab_bag_glyph` | Glyph Grab Bag | Duplicated the Glyph Sack |

## New in 1.0

### Glyphs (26)

Cédille, Ditto, Guillemets, Abecedarian, Micro µ, Wooden Parrot, Drop Cap,
Dagger †, Section §, Ampersand &, Pentameter, Bouquet, Ligature,
Interrobang ‽, Coda, IOU, Gilt Edge, Inkwell, Royalties, Wet Ink,
Midnight Oil, Annotator, Assignment, Saved Draft, All-Nighter, Fleuron ❦.

Card text lives in `definitions.js`. None of these names is a Balatro joker,
voucher, boss or pack name (checked by hand against the base game's lists).

### Upgrades (6)

| Id | Name | Effect |
|---|---|---|
| `upgrade_glyph_slot` / `_plus` | **Wide Margin** / + | +1 glyph slot, +1 more |
| `upgrade_lengthen` / `_plus` | **Verbose** / + | Words score their length bonus as if 1 tile longer, 2 tiles longer |
| `upgrade_interest` / `_plus` | **Savings Bond** / + | Interest can pay up to $10, then $20, a stage |

### Bosses (6)

| Id | Name | From round | Rule |
|---|---|---|---|
| `boss_the_margin` | **The Margin** | 2 | The board loses a row: 12 tiles instead of 16. |
| `boss_the_deadline` | **The Deadline** | 1 | One word only. The target drops to 1× the base score. |
| `boss_late_fee` | **Late Fee** | 1 | Lose $1 for every tile you play. |
| `boss_red_pen` | **The Red Pen** | 2 | Points and Mult are cut in half. |
| `boss_writers_block` | **Writer's Block** | Final only | Before every word, one of your glyphs is blocked. |
| `boss_stuck_key` | **Stuck Key** | Final only | One tile is always in your word. |

## Still borrowed, on purpose

The structure is the genre's: blinds become Quiz, Test and Exam; jokers become
glyphs; packs become grab bags; Mult and Points keep their meaning. That's
normal for a deckbuilder roguelike. The names and card text are this game's own.
This is the practical line, not legal advice.
