// Event puzzles: the Wordle answer and the Scramble must always exist, and
// must come out the same for everyone playing the same daily.
//
// Set ALPHABOSS_NWL to a copy of NWL2020.txt to also check them against the
// real dictionary (the game filters scramble words through it):
//   ALPHABOSS_NWL=/path/to/nwl2020.txt node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadGame } from './helpers.mjs';

const { g } = loadGame();
const createRun = g('createRun');
const scramblePuzzle = g('scramblePuzzle');
const wordleAnswer = g('wordleAnswer');
const COMMON_5 = g('COMMON_WORDS_5');

const nwlPath = process.env.ALPHABOSS_NWL;
const nwl = nwlPath && fs.existsSync(nwlPath)
    ? g('buildDictionary')(g('parseWordList')(fs.readFileSync(nwlPath, 'utf8')))
    : null;

function atEvent(seed, round, stageIndex) {
    const run = createRun({ seed });
    run.round = round;
    run.stageIndex = stageIndex;
    return run;
}

function letterCounts(word) {
    const c = {};
    for (const ch of word) c[ch] = (c[ch] || 0) + 1;
    return c;
}

function fits(word, letters) {
    const have = letterCounts(letters.join(''));
    return Object.entries(letterCounts(word)).every(([ch, n]) => (have[ch] || 0) >= n);
}

test('scramble: a puzzle exists for every event of two months of dailies', () => {
    for (let day = 0; day < 60; day++) {
        const date = new Date(Date.UTC(2026, 11, 17 + day)).toISOString().slice(0, 10);
        for (let round = 1; round <= 8; round++) {
            for (const stageIndex of [1, 3]) {
                const p = scramblePuzzle(atEvent(`daily-${date}`, round, stageIndex), nwl, 6);
                assert.ok(p, `no puzzle for ${date} ${round}-${stageIndex}`);
                assert.equal(p.words.length, 6);
                assert.equal(new Set(p.words).size, 6, 'a word repeats');
                assert.equal(p.letters.length, 5);
                for (const w of p.words) {
                    assert.ok(w.length >= 3, `${w} is too short`);
                    assert.ok(fits(w, p.letters), `${w} can't be spelled from ${p.letters.join('')}`);
                    if (nwl) assert.ok(nwl.set.has(w), `${w} isn't in NWL2020`);
                }
            }
        }
    }
});

test('scramble: the seed has room to vary, so dailies don\'t repeat a puzzle', () => {
    const seen = new Set();
    for (let i = 0; i < 200; i++) seen.add(scramblePuzzle(atEvent(`variety-${i}`, 1, 1), nwl, 6).main);
    assert.ok(seen.size >= 50, `only ${seen.size} different puzzles across 200 runs`);
});

test('scramble and wordle: the same daily gets the same puzzle', () => {
    const a = atEvent('daily-2027-02-01', 3, 1);
    const b = atEvent('daily-2027-02-01', 3, 1);
    assert.deepEqual(scramblePuzzle(a, nwl, 6), scramblePuzzle(b, nwl, 6));
    assert.equal(wordleAnswer(a), wordleAnswer(b));
    const c = atEvent('daily-2027-02-02', 3, 1);
    assert.notDeepEqual(scramblePuzzle(a, nwl, 6), scramblePuzzle(c, nwl, 6));
});

test('wordle: the answer is always a common five-letter word', () => {
    const answers = new Set();
    for (let i = 0; i < 500; i++) {
        const w = wordleAnswer(atEvent(`wordle-${i}`, 1 + (i % 8), i % 2 ? 1 : 3));
        assert.match(w, /^[A-Z]{5}$/);
        assert.ok(COMMON_5.includes(w));
        if (nwl) assert.ok(nwl.set.has(w), `${w} isn't in NWL2020`);
        answers.add(w);
    }
    assert.ok(answers.size > 200, `only ${answers.size} different answers in 500 runs`);
});
