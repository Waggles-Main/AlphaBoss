// The save, the run arc, bosses, money, the shop and the bag.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadGame } from './helpers.mjs';

const { g } = loadGame();
const createRun = g('createRun');
const STAGES = g('STAGES');

/** Play a stage to a win without words: set the score and settle. */
function winStage(run) {
    const stage = g('startStage')(run);
    stage.score = stage.target;
    stage.wordsLeft = 2;
    return g('settleStageWin')(run, stage);
}

test('save: one default holds every field an upgrade writes', () => {
    const run = createRun({ seed: 's' });
    const before = new Set(Object.keys(run));
    for (const u of g('ALL_UPGRADES')) u.onPurchase(run);
    assert.deepEqual(new Set(Object.keys(run)), before, 'an upgrade wrote a field with no default');
    for (const k of ['wordsPerRound', 'refreshesPerRound', 'shopItemSlots', 'rerollCostModifier', 'glyphSlots', 'lengthShift', 'interestCap']) {
        assert.ok(Number.isFinite(run[k]), `${k} is ${run[k]}`);
    }
    assert.equal(run.version, g('RUN_VERSION'));
    assert.equal(run.status, 'active');
});

test('save: a pre-1.0 save migrates to v1 and keeps its progress', () => {
    const v0 = {
        round: 3, stageIndex: 2, money: 17,
        upgrades: { upgrade_verbose: true, upgrade_overstock: true },
        glyphs: [{ id: 'glyph_a', name: 'A Glyph', sellValue: 3 }, { id: 'glyph_gone', name: 'Removed' }],
        masterTileSet: Array.from({ length: 100 }, (_, i) => ({ id: `old-${i}`, letter: 'E', value: 1, mult: 0, mult_mult: 1, modifier: null })),
        currentBossId: 'boss_the_wall', stageTarget: 250,
    };
    const run = g('migrateRun')(JSON.parse(JSON.stringify(v0)));
    assert.equal(run.version, 1);
    assert.equal(run.status, 'active');
    assert.equal(run.mode, 'free');
    assert.equal(run.round, 3);
    assert.equal(run.stageIndex, 2);
    assert.equal(run.money, 17);
    assert.deepEqual(run.glyphs.map(x => x.id), ['glyph_a']);
    assert.equal(run.wordsPerRound, g('BASE_WORDS') + 1);
    assert.equal(run.shopItemSlots, g('BASE_SHOP_GLYPHS') + 1);
    assert.equal(run.masterTileSet.length, 100);
    assert.equal(run.masterTileSet[5].id, 't5');
    assert.equal(g('migrateRun')(null), null);
    assert.equal(g('migrateRun')({ version: 99 }), null);
});

test('bosses: every effect type has a handler', () => {
    const rules = g('BOSS_EFFECT_RULES');
    for (const b of g('ALL_BOSSES')) assert.ok(rules[b.effect.type], `${b.name}: no handler for ${b.effect.type}`);
});

test('bosses: one per round, fixed by seed, no repeats, a final for round 8', () => {
    const pick = g('pickBosses');
    const bosses = g('ALL_BOSSES');
    for (let i = 0; i < 300; i++) {
        const seed = `boss-${i}`;
        const a = pick(seed);
        assert.deepEqual(a, pick(seed));
        const regular = [1, 2, 3, 4, 5, 6, 7].map(r => a[r]);
        assert.equal(new Set(regular).size, 7);
        regular.forEach((id, idx) => {
            const b = bosses.find(x => x.id === id);
            assert.ok(!b.final && b.minRound <= idx + 1, `${b.name} in round ${idx + 1}`);
        });
        assert.ok(bosses.find(x => x.id === a[8]).final);
    }
});

test('run arc: 8 rounds of 5 stages end in a win, never round 9', () => {
    const run = createRun({ seed: 'arc' });
    let steps = 0;
    while (run.status === 'active' && steps < 100) {
        steps++;
        if (STAGES[run.stageIndex].kind === 'play') winStage(run);
        else g('settleEvent')(run, 'skip', 'skip', 0);
        assert.ok(run.round <= 8, 'reached round 9');
    }
    assert.equal(steps, 40);
    assert.equal(run.status, 'won');
    assert.equal(run.screen, 'recap');
    assert.equal(run.round, 8);
    assert.equal(run.history.length, 40);
});

test('run arc: a loss is final', () => {
    const run = createRun({ seed: 'loss' });
    const stage = g('startStage')(run);
    stage.wordsLeft = 0;
    g('settleStageLoss')(run, stage);
    assert.equal(run.status, 'lost');
    assert.equal(run.screen, 'recap');
    const h = run.history.at(-1);
    assert.equal(h.result, 'loss');
    assert.equal(h.wordsUsed, h.words); // GAME OVER: words played = words per stage - words left
});

test('money: the card reward is the payout, plus $1 a word left', () => {
    for (const [round, stageIndex, expected] of [[1, 0, 3], [1, 2, 4], [1, 4, 5], [8, 4, 8]]) {
        const run = createRun({ seed: `pay-${round}-${stageIndex}` });
        run.round = round; run.stageIndex = stageIndex; run.money = 0;
        const out = winStage(run);
        assert.equal(out.lines[0].amount, expected);
        assert.equal(g('stageBaseReward')(round, stageIndex), expected);
        assert.equal(out.lines[1].amount, 2); // 2 words left
        assert.equal(run.money, out.total);
    }
});

test('money: interest is $1 per $5, capped, and the floor holds', () => {
    const interest = g('interestFor');
    assert.equal(interest(4, 5), 0);
    assert.equal(interest(14, 5), 2);
    assert.equal(interest(100, 5), 5);
    assert.equal(interest(100, 20), 20);
    const run = createRun({ seed: 'floor' });
    run.money = 3;
    g('addMoney')(run, -10);
    assert.equal(run.money, 0);
    g('addGlyph')(run, 'glyph_iou');
    g('addMoney')(run, -50);
    assert.equal(run.money, -20);
});

test('shop: the stock survives a reload, rerolls cost $1 more each time', () => {
    const run = createRun({ seed: 'shop' });
    run.stageIndex = 1; run.money = 100;
    const a = JSON.parse(JSON.stringify(g('openShop')(run)));
    run.shop = JSON.parse(JSON.stringify(run.shop)); // as if reloaded from storage
    assert.deepEqual(g('openShop')(run), a);
    assert.equal(a.glyphs.length, 2);
    assert.equal(g('rerollCost')(run), 5);
    assert.ok(g('rerollShop')(run));
    assert.equal(g('rerollCost')(run), 6);
    assert.deepEqual(run.shop.upgrades, a.upgrades, 'a reroll changed the upgrades');
    assert.deepEqual(run.shop.bags, a.bags, 'a reroll changed the bags');
    run.rerollCostModifier = 10;
    assert.equal(g('rerollCost')(run), 1); // never below 0, plus this visit's rerolls
});

test('shop: glyphs never exceed the slots, by any path', () => {
    const run = createRun({ seed: 'cap' });
    const ids = g('ALL_GLYPHS').map(x => x.id);
    let added = 0;
    for (const id of ids) if (g('addGlyph')(run, id)) added++;
    assert.equal(added, run.glyphSlots);
    assert.equal(g('canAddGlyph')(run), false);
    run.stageIndex = 1;
    g('openShop')(run);
    const pack = g('openPack')(run, 'grab_bag_glyph_mega', 0);
    assert.equal(pack.picks, 0);
    run.glyphs.pop();
    assert.equal(g('openPack')(run, 'grab_bag_glyph_mega', 1).picks, 1);
});

test('shop: every bag on sale yields at least its picks', () => {
    for (const bag of g('ALL_GRAB_BAGS')) {
        for (let i = 0; i < 50; i++) {
            const run = createRun({ seed: `bag-${bag.id}-${i}` });
            run.stageIndex = 1;
            g('openShop')(run);
            const pack = g('openPack')(run, bag.id, 0);
            assert.ok(pack.items.length >= pack.picks && pack.picks >= 1, `${bag.name}: ${pack.items.length} items, ${pack.picks} picks`);
        }
    }
});

test('bag: refreshed and played tiles cycle back, nothing is minted', () => {
    const run = createRun({ seed: 'cycle' });
    run.refreshesPerRound = 50;
    const stage = g('startStage')(run);
    for (let i = 0; i < 20; i++) g('refreshStage')(run, stage);
    const ids = [...stage.board, ...stage.drawPile, ...stage.discard];
    assert.equal(ids.length, 100);
    assert.equal(new Set(ids).size, 100);
    assert.ok(ids.every(id => /^t\d+$/.test(id)));
    assert.ok(stage.reshuffles > 0);
});

test('a stage replays exactly from its seed', () => {
    const a = createRun({ mode: 'daily', date: '2027-01-05' });
    const b = createRun({ mode: 'daily', date: '2027-01-05' });
    assert.equal(a.seed, 'daily-2027-01-05');
    assert.deepEqual(a.masterTileSet, b.masterTileSet);
    assert.deepEqual(a.bosses, b.bosses);
    assert.deepEqual(g('startStage')(a).board, g('startStage')(b).board);
    assert.equal(a.dailyNumber, g('dailyNumber')('2027-01-05'));
    assert.equal(g('dailyNumber')(g('DAILY_EPOCH')), 1);
});

test('bosses do what they say', () => {
    const run = createRun({ seed: 'bosses' });
    run.stageIndex = 4;
    const at = (id) => { run.bosses[run.round] = id; return g('startStage')(run); };
    assert.equal(at('boss_the_water').refreshes, 0);
    assert.equal(at('boss_the_margin').board.length, 12);
    const dl = at('boss_the_deadline');
    assert.equal(dl.words, 1);
    assert.equal(dl.target, g('baseTarget')(run.round));
    assert.equal(at('boss_the_wall').target, g('baseTarget')(run.round) * 4);
    const cap = at('boss_the_elbow');
    assert.ok('BFGHMNOPRSW'.includes(cap.capital.letter));
    run.refreshesPerRound = 80;
    const blot = at('boss_the_wheel');
    let blotted = 0, seen = 0;
    for (let i = 0; i < 60; i++) {
        g('refreshStage')(run, blot);
        assert.ok(Object.keys(blot.blotted).every(id => blot.board.includes(id)), 'a blot outlived its tile');
        blotted += blot.board.filter(id => blot.blotted[id]).length;
        seen += blot.board.length;
    }
    assert.ok(Math.abs(blotted / seen - 1 / 7) < 0.04, `blot rate ${blotted / seen}`);
    run.round = 8;
    g('addGlyph')(run, 'glyph_a'); g('addGlyph')(run, 'glyph_e');
    const wb = at('boss_writers_block');
    assert.ok(wb.blockedGlyph === 0 || wb.blockedGlyph === 1);
    const sk = at('boss_stuck_key');
    assert.ok(sk.board.includes(sk.forcedTileId));
});

test('The Shredder discards 4 tiles after a word; Late Fee charges per tile', () => {
    const run = createRun({ seed: 'shred' });
    run.stageIndex = 4;
    run.bosses[1] = 'boss_the_hook';
    const stage = g('startStage')(run);
    const before = stage.board.slice();
    const out = g('playStageWord')(run, stage, [0, 1, 2], 'XXX', { finalScore: 1 }, null);
    assert.equal(out.shredded.length, 4);
    const changed = stage.board.filter((id, i) => id !== before[i]).length;
    assert.equal(changed, 7);
    const run2 = createRun({ seed: 'fee' });
    run2.stageIndex = 4; run2.bosses[1] = 'boss_late_fee'; run2.money = 10;
    const s2 = g('startStage')(run2);
    g('playStageWord')(run2, s2, [0, 1, 2, 3], 'XXXX', { finalScore: 1 }, null);
    assert.equal(run2.money, 6);
});

test('glyph hooks fire at their moments and keep state in the run', () => {
    const run = createRun({ seed: 'hooks' });
    run.stageIndex = 0;
    ['glyph_wet_ink', 'glyph_annotator', 'glyph_gilt_edge', 'glyph_royalties', 'glyph_all_nighter'].forEach(id => g('addGlyph')(run, id));
    const stage = g('startStage')(run);
    const firstId = stage.board[0];
    g('playStageWord')(run, stage, [0, 1, 2], 'XXX', { finalScore: 5 }, null);
    assert.equal(run.glyphs.find(x => x.id === 'glyph_wet_ink').state.points, 95);
    assert.equal(run.masterTileSet.find(t => t.id === firstId).bonus, 5);
    g('refreshStage')(run, stage);
    assert.equal(run.glyphs.find(x => x.id === 'glyph_all_nighter').state.x, 1.75);
    run.money = 0;
    stage.score = stage.target;
    const out = g('settleStageWin')(run, stage);
    assert.ok(out.lines.some(l => l.label === 'GILT EDGE' && l.amount === 4));
    assert.ok(out.lines.some(l => l.label === 'ROYALTIES' && l.amount === 1));
    // Saved data is plain JSON: a reload loses nothing.
    const reloaded = JSON.parse(JSON.stringify(run));
    assert.equal(reloaded.glyphs.find(x => x.id === 'glyph_wet_ink').state.points, 95);
});

test('daily stats: win %, streaks and the distribution', () => {
    const rec = (date, result, round) => ({ date, result, round });
    const records = {
        a: rec('2027-01-01', 'lost', 3), b: rec('2027-01-02', 'won', 8),
        c: rec('2027-01-03', 'lost', 5), d: rec('2027-01-05', 'lost', 5),
        e: rec('2027-01-06', 'won', 8), f: { ...rec('2027-01-07', 'won', 8), dev: true },
    };
    const s = g('dailyStats')(records, '2027-01-07');
    assert.equal(s.played, 5);
    assert.equal(s.wins, 2);
    assert.equal(s.winPct, 40);
    assert.equal(s.maxStreak, 3);
    assert.equal(s.currentStreak, 2); // the 5th and 6th; the 7th was a dev run and doesn't count
    assert.equal(s.distribution[5], 2);
    assert.equal(s.distribution.won, 2);
});

test('share text: title, grid, and no words that would spoil the daily', () => {
    const run = createRun({ mode: 'daily', date: '2027-01-05' });
    winStage(run);
    g('settleEvent')(run, 'wordle', 'win', 6);
    const stage = g('startStage')(run);
    g('settleStageLoss')(run, stage);
    run.words.push({ round: 1, stageIndex: 0, word: 'ZYMURGY', score: 999, rank: 1, pct: 100, luck: 50 });
    const text = g('shareText')(run, 'https://example.com/');
    assert.ok(run.words.length > 0);
    const lines = text.split('\n');
    assert.match(lines[0], /^AlphaBoss Daily #\d+ Round 1\/8$/);
    assert.equal(lines.at(-2), '1 🟩🟪🟥');
    assert.equal(lines.at(-1), 'https://example.com/');
    for (const w of run.words) assert.ok(!text.includes(w.word), `share text leaks ${w.word}`);
});
