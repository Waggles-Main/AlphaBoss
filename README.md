# AlphaBoss

A daily word roguelike. Spell words from a board of letter tiles, beat the
score target, buy glyphs that bend the rules, and get through eight rounds of
bosses. Everyone gets the same run each day.

**Play:** https://www.daddywaggles.com/AlphaBoss/

## How to play

- Pick tiles from the 4×4 board to spell a word of 3 or more letters, then
  press **PLAY**. You can also type: letters to pick, Enter to play, Backspace
  to undo, Escape to clear.
- A word scores **points × mult × length bonus**. Every tile has a point value;
  words of 5 tiles and up multiply (6 tiles ×2, 7 ×3, 8 ×5, then Fibonacci).
- A **Q** tile plays as QU. A **blank** can be any letter.
- Beat each stage's target before your words run out. **REFRESH** swaps the
  board for fresh tiles.

### A run

Eight rounds. Each round goes **Quiz → Event → Test → Event → Exam**. The Exam
has a boss that breaks a rule for that stage, like The Red Pen (points and mult
cut in half) or The Deadline (one word only). Round 8's Exam is the Final Exam.

After every stage you win, you're paid ($3 for a Quiz up to $8 for the Final
Exam, $1 for each word left, plus interest on what you hold) and the shop opens:

- **Glyphs**: rules that change how words score. You start with 5 slots.
- **Upgrades**: more words, more refreshes, more glyph slots, a bigger length bonus.
- **Grab bags**: pick new tiles for your bag, or a glyph.

Events are a choice: a quick **Wordle**, a two-minute **Word Scramble**, or skip.

### Daily and free play

- **Daily**: the same seed for everyone on a given date. One go. When it ends you
  get a recap: an emoji grid to share, your Skill and Luck, and every word you
  played next to the best word AlphaBot found on that board. Stats track your
  streak and how far you get.
- **Free play**: a random run, same rules, no stats.

## For developers

No build step, no framework, no dependencies. GitHub Pages serves this folder as is.

```
python -m http.server 4321      # then open http://127.0.0.1:4321/
node --test                     # the test suite (Node 22)
```

Read [AGENTS.md](AGENTS.md) before changing anything. It has the file map, every
rule and number as the code implements it, and how the save works.
[NAMES.md](NAMES.md) lists every glyph, upgrade, bag and boss.
[ROADMAP-1.0.md](ROADMAP-1.0.md) is how 1.0 got here.

Add `?dev=1` to the URL for developer controls. Runs that use them are marked
and left out of daily stats.

## Credits

- Game by Waggles.
- Fonts m3x6, m5x7 and m6x11plus by Daniel Linssen.
- Words: the NWL2020 list, loaded from the
  [scrabblewords](https://github.com/scrabblewords/scrabblewords) repository.
- Audio playback: [howler.js](https://howlerjs.com/).
