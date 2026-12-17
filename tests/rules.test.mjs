// Scoring, words, tiles and odds. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGame, fixtureDictionary, T, BOOST, X2 } from './helpers.mjs';

const { g } = loadGame();
const scoreWord = g('scoreWord');
const dict = fixtureDictionary(g);
const glyph = (id, state) => ({ id, state: state || new (g('GLYPH_MAP')[id])().initialState() });

test('formula: the three scores seen in play', () => {
    // TOES with one ×2 tile = 4 × 2 × 1
    assert.equal(scoreWord([T('T'), T('O', X2), T('E'), T('S')]).finalScore, 8);
    // COIN with two ×2 tiles = 6 × 4 × 1
    assert.equal(scoreWord([T('C', X2), T('O'), T('I', X2), T('N')]).finalScore, 24);
    // RED with a ×2 tile and Little e = (4 + 20) × 2
    const red = [T('R'), T('E', X2), T('D')];
    assert.equal(scoreWord(red, { word: 'RED', glyphs: [glyph('glyph_e_points')] }).finalScore, 48);
});

test('length table: ×1 up to 5 tiles, Fibonacci after, no entry below 5', () => {
    const table = g('WORD_LENGTH_MULTIPLIERS');
    assert.deepEqual(Object.keys(table).map(Number).sort((a, b) => a - b)[0], 5);
    const lm = g('lengthMultiplier');
    assert.equal(lm(3), 1); assert.equal(lm(4), 1); assert.equal(lm(5), 1);
    assert.equal(lm(6), 2); assert.equal(lm(8), 5); assert.equal(lm(16), 233);
    // Verbose shifts the table one slot: 5 tiles score ×2, 8 tiles ×8. Verbose+ two slots.
    assert.equal(lm(5, 1), 2); assert.equal(lm(8, 1), 8); assert.equal(lm(4, 2), 2);
});

test('tiles: a Booster adds 10, a Multiplier doubles the word, a blot adds nothing', () => {
    assert.equal(scoreWord([T('C'), T('A', BOOST), T('T')]).finalScore, 15);
    assert.equal(scoreWord([T('C'), T('A', X2), T('T')]).finalScore, 10);
    assert.equal(scoreWord([T('C'), T('A', { ...X2, blotted: true }), T('T')]).finalScore, 4);
    // Glyphs don't see a blotted tile: Big A gives nothing for it.
    const r = scoreWord([T('C'), T('A', { blotted: true }), T('T')], { word: 'CAT', glyphs: [glyph('glyph_a')] });
    assert.equal(r.glyphBonusMult, 0);
    // Permanent tile bonus (Annotator, Coda) counts as points.
    assert.equal(scoreWord([T('C', { bonus: 5 }), T('A'), T('T')]).finalScore, 10);
});

test('the Red Pen halves points and Mult, Mult never below 1', () => {
    const tiles = [T('C', X2), T('O', X2), T('I'), T('N')]; // 6 points, ×4
    assert.equal(scoreWord(tiles).finalScore, 24);
    assert.equal(scoreWord(tiles, { halve: true }).finalScore, 6); // 3 × 2
    assert.equal(scoreWord([T('C'), T('A'), T('T')], { halve: true }).finalScore, 3); // 2.5 × 1, rounded
});

test('×Mult glyphs multiply after + Mult', () => {
    // BEDS: 7 points, mult (1 + 3 from Big E) × 2 from Ligature? BEDS has no repeat, so no Ligature.
    const tiles = [T('B'), T('E'), T('E'), T('D')]; // BEED is not a word but scoring doesn't care
    const r = scoreWord(tiles, { word: 'BEED', glyphs: [glyph('glyph_e'), glyph('glyph_ligature')] });
    assert.equal(r.glyphBonusMult, 6);
    assert.equal(r.glyphXMult, 2);
    assert.equal(r.finalScore, Math.round(7 * (1 + 6) * 2));
});

test('bag: 100 tiles, 2 blanks, every letter has a value', () => {
    const bag = g('TILE_DISTRIBUTION');
    const values = g('TILE_VALUES');
    assert.equal(bag.length, 100);
    assert.equal(bag.filter(l => l === '_').length, 2);
    bag.forEach(l => assert.ok(l in values, `no value for ${l}`));
});

test('words: Q plays as QU, fewer than 3 tiles is no word', () => {
    const resolve = g('resolveWord');
    assert.equal(resolve([T('Q'), T('I'), T('T')], dict), 'QUIT');
    assert.equal(resolve([T('Q'), T('E'), T('E'), T('N')], dict), 'QUEEN');
    assert.equal(resolve([T('Q'), T('A')], dict), null); // QUA is a word, but it's 2 tiles
    assert.equal(resolve([T('C'), T('A'), T('T')], dict), 'CAT');
    assert.equal(resolve([T('C'), T('A'), T('X')], dict), null);
});

test('words: a blank becomes the best-scoring fit, not the first one', () => {
    const resolve = g('resolveWord');
    const tiles = [T('C'), T('_'), T('T')]; // CAT, COT, CUT all fit
    assert.equal(resolve(tiles, dict), 'CAT'); // no scorer: first in the list
    // Big U makes CUT worth more? No: glyphs read tiles, and the blank's letter is '_'.
    // A word glyph reads the resolved word, so Abecedarian (C,O,T in order) picks COT.
    const ctx = { glyphs: [glyph('glyph_abecedarian')] };
    const best = resolve(tiles, dict, w => scoreWord(tiles, { ...ctx, word: w }).finalScore);
    assert.equal(best, 'COT');
});

test('word glyphs', () => {
    const s = (word, id, tiles) => scoreWord(tiles || word.split('').map(c => T(c)), { word, glyphs: [glyph(id)] });
    assert.equal(s('LATE', 'glyph_cedille').glyphBonusScore, 89);
    assert.equal(s('LEAN', 'glyph_cedille').glyphBonusScore, 89);
    assert.equal(s('NOTE', 'glyph_cedille').glyphBonusScore, 0);
    assert.equal(s('TOES', 'glyph_ditto').glyphBonusScore, 0);
    assert.equal(s('TOOT', 'glyph_ditto').glyphBonusScore, 50);
    assert.equal(s('TOOT', 'glyph_guillemets').glyphBonusScore, 80);
    assert.equal(s('TOOL', 'glyph_guillemets').glyphBonusScore, 0);
    assert.equal(s('BOX', 'glyph_abecedarian').glyphBonusScore, 100);
    assert.equal(s('BEFIT', 'glyph_abecedarian').glyphBonusScore, 100);
    assert.equal(s('TOE', 'glyph_abecedarian').glyphBonusScore, 0);
    assert.equal(s('SAND', 'glyph_ampersand').glyphBonusScore, 50);
    assert.equal(s('NOTES', 'glyph_pentameter').glyphBonusScore, 100);
    assert.equal(s('NOTE', 'glyph_pentameter').glyphBonusScore, 0);
    assert.equal(s('NOTE', 'glyph_micro').glyphBonusMult, 4);
    assert.equal(s('STONES', 'glyph_micro').glyphBonusMult, 4);
    assert.equal(s('ABOUTS', 'glyph_bouquet').glyphXMult, 1);
    assert.equal(s('EUOUAE', 'glyph_bouquet').glyphXMult, 3);
    assert.equal(s('EERIE', 'glyph_interrobang').glyphXMult, 3);
});

test('position glyphs multiply one tile\'s points', () => {
    // Dagger: second tile ×3. HAND: H4 A1 N1 D2. A boosted A is 11 points, so +22.
    const hand = [T('H'), T('A', BOOST), T('N'), T('D')];
    assert.equal(scoreWord(hand, { word: 'HAND', glyphs: [glyph('glyph_dagger')] }).glyphBonusScore, 22);
    // Section: fourth tile ×3 → D is 2, so +4.
    assert.equal(scoreWord(hand, { word: 'HAND', glyphs: [glyph('glyph_section')] }).glyphBonusScore, 4);
    // Drop Cap: a vowel first tile ×5 → EAT's E is 1, so +4. CAT gets nothing.
    assert.equal(scoreWord([T('E'), T('A'), T('T')], { word: 'EAT', glyphs: [glyph('glyph_drop_cap')] }).glyphBonusScore, 4);
    assert.equal(scoreWord([T('C'), T('A'), T('T')], { word: 'CAT', glyphs: [glyph('glyph_drop_cap')] }).glyphBonusScore, 0);
    // Wooden Parrot: R tiles double.
    assert.equal(scoreWord([T('R'), T('E'), T('D')], { word: 'RED', glyphs: [glyph('glyph_wooden_parrot')] }).glyphBonusScore, 1);
});

test('a blocked glyph (Writer\'s Block) scores nothing', () => {
    const tiles = [T('C'), T('A'), T('T')];
    const glyphs = [glyph('glyph_a'), glyph('glyph_a_points')];
    const all = scoreWord(tiles, { word: 'CAT', glyphs });
    const blocked = scoreWord(tiles, { word: 'CAT', glyphs, blockedGlyphIndex: 1 });
    assert.equal(all.glyphBonusScore, 20);
    assert.equal(blocked.glyphBonusScore, 0);
    assert.equal(blocked.glyphBonusMult, 3);
});

test('odds: the modifier roll is config, and seeded rolls are exact', () => {
    const odds = g('TILE_MODIFIER_ODDS');
    assert.deepEqual({ ...odds.start }, { booster: 0.15, multiplier: 0.10 });
    const Tile = g('Tile');
    assert.equal(new Tile('E', null, { roll: 0.14 }).modifier, 'booster');
    assert.equal(new Tile('E', null, { roll: 0.15 }).modifier, 'multiplier');
    assert.equal(new Tile('E', null, { roll: 0.249 }).modifier, 'multiplier');
    assert.equal(new Tile('E', null, { roll: 0.25 }).modifier, null);
    assert.equal(new Tile('_', null, { roll: 0 }).modifier, null); // blanks never roll
    assert.equal(new Tile('E', null, { roll: 0.5, odds: { booster: 0, multiplier: 0 } }).modifier, null);

    // The same seed builds the same bag, tile for tile.
    const build = g('buildStartingBag');
    assert.deepEqual(build('seed-a'), build('seed-a'));
    assert.notDeepEqual(build('seed-a'), build('seed-b'));
    // Over 2,000 bags the share stays within a point of the odds.
    let boosters = 0, mults = 0, total = 0;
    for (let i = 0; i < 2000; i++) {
        build(`odds-${i}`).forEach(t => { if (t.letter === '_') return; total++; if (t.modifier === 'booster') boosters++; if (t.modifier === 'multiplier') mults++; });
    }
    assert.ok(Math.abs(boosters / total - 0.15) < 0.01, `boosters ${boosters / total}`);
    assert.ok(Math.abs(mults / total - 0.10) < 0.01, `multipliers ${mults / total}`);
});

test('AlphaBot finds the best word, respects the Capital and Stuck Key', () => {
    const analyze = g('analyzeBoard');
    const board = [T('N'), T('O'), T('T'), T('E'), T('S', X2), T('C'), T('A'), T('Z'), T('P')];
    const fn = (tiles, w) => scoreWord(tiles, { word: w }).finalScore;
    const a = analyze(board, dict, fn);
    // STONES needs two S; NOTES/TONES/STONE: 5 tiles, 6 points × 2 = 12. ZAP is 14 × 1.
    assert.equal(a.best.word, 'ZAP');
    assert.equal(a.best.score, 14);
    assert.ok(a.count >= 8);
    assert.equal(g('rankOf')(14, a.scores), 1);
    // The Capital: every word starts with the pinned letter.
    const capital = T('B', { id: 'capital' });
    const withCap = analyze(board.filter(t => t.letter !== 'Z'), dict, fn, { firstTile: capital });
    assert.ok(withCap.best.word.startsWith('B'));
    // Stuck Key: the required tile must be in the word.
    const c = board.find(t => t.letter === 'C');
    const stuck = analyze(board, dict, fn, { requiredTileId: c.id });
    assert.ok(stuck.best.word.includes('C'), stuck.best.word);
});

test('luck: a board\'s percentile among fresh boards', () => {
    const luck = g('boardLuck');
    assert.equal(luck(0), 0);
    assert.equal(luck(1638), 50); // the median board
    assert.ok(luck(600) > 10 && luck(600) < 20);
    assert.equal(luck(1e9), 100);
});

test('skill: a word is graded by the share of the board\'s words it beat', () => {
    const pct = g('wordPercentile');
    assert.equal(pct(1, 500), 100);
    assert.equal(pct(500, 500), 0);
    assert.equal(pct(251, 501), 50);
    assert.equal(pct(1, 1), 100);
    assert.equal(pct(2, 15000), 99, 'second best never rounds up to 100');
    const run = g('createRun')({ seed: 'skill' });
    run.words = [
        { word: 'CAT', score: 10, rank: 1, pct: 100, luck: 40 },
        { word: 'DOG', score: 30, rank: 5, pct: 80, luck: 60 },
    ];
    const s = g('runSummary')(run);
    assert.equal(s.skill, 90);
    assert.equal(s.luck, 50);
    assert.equal(s.perfectWords, 1);
    assert.deepEqual({ ...s.bestWord }, { word: 'DOG', score: 30 });
});
