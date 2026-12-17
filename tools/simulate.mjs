// Balance simulator. Plays seeded stages with bots of three strengths and
// reports what they score against the targets, plus the board-luck table.
//
//   node tools/simulate.mjs <path-to-NWL2020.txt> [runs]
//
// The word list isn't in the repo (see AGENTS.md); download it from the URL in
// shared.js. No dependencies: it loads the game's own rules through node:vm.
import fs from 'node:fs';
import { loadGame } from '../tests/helpers.mjs';

const [, , wordPath, runsArg] = process.argv;
if (!wordPath) { console.error('usage: node tools/simulate.mjs <NWL2020.txt> [runs]'); process.exit(1); }
const RUNS = parseInt(runsArg || '40', 10);
const { g } = loadGame();
const dict = g('buildDictionary')(g('parseWordList')(fs.readFileSync(wordPath, 'utf8')));
const scoreWord = g('scoreWord');
const analyzeBoard = g('analyzeBoard');
const createRun = g('createRun');
const startStage = g('startStage');
const boardTiles = g('boardTiles');
const stageScoreContext = g('stageScoreContext');
const STAGES = g('STAGES');
const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };

// --- 1. Board luck: best raw score on fresh 16-tile boards --------------------
function luckTable(samples) {
    const raw = (tiles, w) => scoreWord(tiles, { word: w }).finalScore;
    const bests = [];
    for (let i = 0; i < samples; i++) {
        const run = createRun({ mode: 'free', seed: `luck-${i}` });
        const stage = startStage(run);
        const tiles = boardTiles(run, stage).filter(Boolean);
        bests.push(analyzeBoard(tiles, dict, raw).best?.score || 0);
    }
    return Array.from({ length: 21 }, (_, k) => k === 20 ? Math.max(...bests) : pct(bests, k / 20));
}

// --- 2. Stages played by bots -------------------------------------------------
// casual: best word of up to 5 tiles. strong: up to 7. bot: anything.
const BOTS = { casual: 5, strong: 7, bot: 16 };
// A plausible build by round: glyph ids owned going into that round.
const SCORING_GLYPHS = ['glyph_e', 'glyph_a_points', 'glyph_micro', 'glyph_ditto', 'glyph_dagger', 'glyph_o', 'glyph_e_points', 'glyph_pentameter'];
const BUILD = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 5, 8: 5 };

function playStage(run, maxTiles) {
    const stage = startStage(run);
    const ctx = stageScoreContext(run, stage);
    while (stage.wordsLeft > 0 && stage.score < stage.target) {
        const tiles = boardTiles(run, stage);
        const live = tiles.filter(Boolean);
        const fn = (ts, w) => scoreWord(ts, { ...ctx, word: w }).finalScore;
        const a = analyzeBoard(live, dict, fn, { maxTiles, firstTile: stage.capital || undefined });
        if (!a.best) break;
        const ids = a.best.tiles.filter(t => t.id !== 'capital').map(t => t.id);
        const slots = ids.map(id => stage.board.indexOf(id));
        g('playStageWord')(run, stage, slots, a.best.word, { finalScore: a.best.score }, null);
    }
    return { score: stage.score, target: stage.target, won: stage.score >= stage.target };
}

function simulate(botName) {
    const maxTiles = BOTS[botName];
    const rows = {};
    for (let i = 0; i < RUNS; i++) {
        for (let round = 1; round <= 8; round++) {
            for (const stageIndex of [0, 2, 4]) {
                const run = createRun({ mode: 'free', seed: `sim-${i}` });
                run.round = round; run.stageIndex = stageIndex;
                SCORING_GLYPHS.slice(0, BUILD[round]).forEach(id => g('addGlyph')(run, id));
                const r = playStage(run, maxTiles);
                const key = `${round}-${STAGES[stageIndex].label}`;
                (rows[key] = rows[key] || { scores: [], wins: 0, target: r.target }).scores.push(r.score);
                if (r.won) rows[key].wins++;
            }
        }
    }
    return rows;
}

const t0 = Date.now();
console.log('Board luck quantiles (best raw score, 5% steps):');
console.log(JSON.stringify(luckTable(Math.max(2000, RUNS * 10))));
for (const bot of Object.keys(BOTS)) {
    const rows = simulate(bot);
    console.log(`\n${bot} (best word of up to ${BOTS[bot]} tiles, glyphs ${JSON.stringify(BUILD)}), ${RUNS} runs:`);
    console.log('stage        target   median   p25    win%');
    for (const [k, r] of Object.entries(rows)) {
        console.log(`${k.padEnd(12)} ${String(r.target).padStart(6)} ${String(pct(r.scores, 0.5)).padStart(8)} ${String(pct(r.scores, 0.25)).padStart(6)} ${String(Math.round(100 * r.wins / r.scores.length)).padStart(6)}%`);
    }
}
console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)}s`);
