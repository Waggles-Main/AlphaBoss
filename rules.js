/**
 * =============================================================================
 * RULES
 * Everything that decides a number: seeded randomness, the run's shape, stage
 * targets, rewards, scoring, word checks, bosses, the shop's stock and the
 * AlphaBot that grades a finished run.
 *
 * No DOM and no storage in this file. Pages load it after game-objects.js and
 * definitions.js; tests load the same three files into node:vm unchanged.
 * Change a number here and you change the game: say so (AGENTS.md rule 3).
 * =============================================================================
 */

// --- RANDOMNESS --------------------------------------------------------------
// Every roll in a run comes from (seed, purpose, ...keys), so the same seed
// gives the same bag, bosses, shop and events, and a reload replays a roll
// instead of re-rolling it.

function hashString(str) {
    let h = 2166136261 >>> 0; // FNV-1a
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    h ^= h >>> 16; h = Math.imul(h, 2246822507);
    h ^= h >>> 13; h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
}

function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A repeatable stream of numbers in [0, 1) for one purpose. */
function makeRng(...parts) { return mulberry32(hashString(parts.join('|'))); }

/** One repeatable number in [0, 1). */
function randomFor(...parts) { return makeRng(...parts)(); }

/** A shuffled copy. The input array is left alone. */
function seededShuffle(array, rng) {
    const a = array.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/** Fisher-Yates in place, unseeded. For cosmetic shuffles only, never for game rolls. */
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

// --- DATES & THE DAILY -------------------------------------------------------

const DAILY_EPOCH = '2026-12-17'; // Daily #1

function dateKey(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function dayIndex(key) {
    const [y, m, d] = key.split('-').map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

function dailyNumber(key) { return dayIndex(key) - dayIndex(DAILY_EPOCH) + 1; }
function dailySeed(key) { return `daily-${key}`; }

function msUntilNextDay(now = new Date()) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return next - now;
}

// --- THE RUN'S SHAPE ---------------------------------------------------------

const RUN_VERSION = 1;
const FINAL_ROUND = 8;
const BOARD_SIZE = 16;
const MIN_WORD_TILES = 3;
const STARTING_MONEY = 4;
const BASE_WORDS = 5;
const BASE_REFRESHES = 5;
const BASE_GLYPH_SLOTS = 5;
const BASE_SHOP_GLYPHS = 2;
const BASE_REROLL_COST = 5;
const DEBT_LIMIT = -20; // with the IOU glyph

// Base score per round. Quiz ×1, Test ×1.5, Exam ×2 (bosses can change the Exam).
const ROUND_TARGETS = [20, 50, 125, 300, 650, 1200, 2100, 3000];

// Word-length MULTIPLIER, by tiles played. Fibonacci from 5 tiles. There is no
// entry below 5, so 3 and 4 tile words multiply by 1.
const WORD_LENGTH_MULTIPLIERS = {
    5: 1, 6: 2, 7: 3, 8: 5,
    9: 8, 10: 13, 11: 21, 12: 34,
    13: 55, 14: 89, 15: 144, 16: 233,
};

const STAGES = [
    { index: 0, key: 'quiz', kind: 'play', label: 'Quiz', targetMult: 1, reward: 3 },
    { index: 1, key: 'event1', kind: 'event', label: 'Event' },
    { index: 2, key: 'test', kind: 'play', label: 'Test', targetMult: 1.5, reward: 4 },
    { index: 3, key: 'event2', kind: 'event', label: 'Event' },
    { index: 4, key: 'exam', kind: 'play', label: 'Exam', targetMult: 2, reward: 5, boss: true },
];
const FINAL_EXAM_REWARD = 8;
const WORD_LEFT_REWARD = 1;              // $ per unused word when a stage is won
const INTEREST = { per: 5, amount: 1, baseCap: 5 }; // $1 per $5 held, up to $5

const WORDLE_REWARDS = { 1: 8, 2: 8, 3: 6, 4: 5, 5: 4, 6: 3 }; // a miss pays $0
const SCRAMBLE_REWARD_PER_WORD = 1;
const SCRAMBLE_REWARD_ALL = 8;

function stageInfo(stageIndex) { return STAGES[stageIndex]; }
function stageKey(run) { return `${run.round}-${run.stageIndex}`; }
function isFinalExam(round, stageIndex) { return round === FINAL_ROUND && stageIndex === 4; }

function baseTarget(round) {
    return ROUND_TARGETS[Math.min(Math.max(round, 1), ROUND_TARGETS.length) - 1];
}

function stageTarget(round, stageIndex, bossId) {
    const stage = STAGES[stageIndex];
    if (!stage || stage.kind !== 'play') return 0;
    let mult = stage.targetMult;
    if (stage.boss) {
        const br = bossRules(bossId);
        if (typeof br.targetMult === 'number') mult = br.targetMult;
    }
    return Math.round(baseTarget(round) * mult);
}

function stageBaseReward(round, stageIndex) {
    if (isFinalExam(round, stageIndex)) return FINAL_EXAM_REWARD;
    return STAGES[stageIndex].reward || 0;
}

function interestFor(money, cap) {
    if (money <= 0) return 0;
    return Math.min(cap, Math.floor(money / INTEREST.per) * INTEREST.amount);
}

function lengthMultiplier(tileCount, shift = 0) {
    return WORD_LENGTH_MULTIPLIERS[tileCount + shift] || 1;
}

// --- BOSSES ------------------------------------------------------------------

const BOSS_EFFECT_RULES = {
    ForceDiscardGrid: d => ({ shredAfterWord: d.count }),
    ModifyScoreTarget: d => ({ targetMult: d.multiplier }),
    DebuffDrawnTiles: d => ({ blotChance: d.chance }),
    SetRefreshes: d => ({ refreshes: d.count }),
    RequireFirstLetter: d => ({ capitalLetters: d.letters }),
    ShrinkBoard: d => ({ boardSize: d.size }),
    OneWord: d => ({ words: d.words, targetMult: d.targetMult }),
    ChargePerTile: d => ({ feePerTile: d.amount }),
    HalveScore: () => ({ halve: true }),
    BlockGlyph: () => ({ blockGlyph: true }),
    ForceTile: () => ({ forceTile: true }),
};

function bossById(id) { return id ? ALL_BOSSES.find(b => b.id === id) || null : null; }

function bossRules(bossId) {
    const boss = bossById(bossId);
    if (!boss) return {};
    const handler = BOSS_EFFECT_RULES[boss.effect.type];
    return handler ? handler(boss.effect.details || {}) : {};
}

/** One boss per round, fixed for the whole run. No repeats; the final is its own pool. */
function pickBosses(seed) {
    const regular = ALL_BOSSES.filter(b => !b.final);
    const finals = ALL_BOSSES.filter(b => b.final);
    const used = new Set();
    const out = {};
    for (let r = 1; r < FINAL_ROUND; r++) {
        const pool = regular.filter(b => b.minRound <= r && !used.has(b.id));
        const pick = pool[Math.floor(randomFor(seed, 'boss', r) * pool.length)];
        used.add(pick.id);
        out[r] = pick.id;
    }
    out[FINAL_ROUND] = finals[Math.floor(randomFor(seed, 'final-boss') * finals.length)].id;
    return out;
}

function capitalLetterFor(run, round) {
    const br = bossRules(run.bosses[round]);
    if (!br.capitalLetters) return null;
    const letters = br.capitalLetters;
    return letters[Math.floor(randomFor(run.seed, 'capital', round) * letters.length)];
}

/** The Assignment glyph's length for this round: 3 to 6 tiles. */
function assignmentLength(run) {
    return 3 + Math.floor(randomFor(run.seed, 'assignment', run.round) * 4);
}

// --- TILES & THE BAG ---------------------------------------------------------

function plainTile(tile) {
    return {
        id: tile.id, letter: tile.letter, value: tile.value, mult: tile.mult,
        mult_mult: tile.mult_mult, bonus: tile.bonus || 0, type: tile.type, modifier: tile.modifier,
    };
}

function buildStartingBag(seed) {
    return TILE_DISTRIBUTION.map((letter, i) =>
        plainTile(new Tile(letter, null, { id: `t${i}`, roll: randomFor(seed, 'bag', i), odds: TILE_MODIFIER_ODDS.start })));
}

/** Tiles offered by a tile grab bag. Ids are given when a tile is kept. */
function rollShopTiles(seed, key, count) {
    const rng = makeRng(seed, 'shop-tiles', key);
    const tiles = [];
    for (let i = 0; i < count; i++) {
        const letter = TILE_DISTRIBUTION[Math.floor(rng() * TILE_DISTRIBUTION.length)];
        tiles.push(plainTile(new Tile(letter, null, { id: 'new', roll: rng(), odds: TILE_MODIFIER_ODDS.shop })));
    }
    return tiles;
}

function tileMap(run) {
    const map = new Map();
    run.masterTileSet.forEach(t => map.set(t.id, t));
    return map;
}

// --- RUN STATE (the save) ----------------------------------------------------
// One shape, one version. Every field any page writes has a default here.

function newFreeSeed() {
    const n = Math.floor(Math.random() * 2176782336); // 36^6
    return `free-${n.toString(36).padStart(6, '0')}`;
}

function createRun({ mode = 'free', seed, date = null } = {}) {
    const runSeed = seed || (mode === 'daily' && date ? dailySeed(date) : newFreeSeed());
    return {
        version: RUN_VERSION,
        status: 'active',            // 'active' | 'won' | 'lost'
        mode,                        // 'daily' | 'free'
        seed: runSeed,
        date: mode === 'daily' ? date : null,
        dailyNumber: mode === 'daily' && date ? dailyNumber(date) : null,
        screen: 'map',               // which page the run belongs on: map | stage | shop | event | wordle | scramble | recap
        round: 1,
        stageIndex: 0,
        money: STARTING_MONEY,
        upgrades: {},
        glyphs: [],                  // [{ id, state }]
        masterTileSet: buildStartingBag(runSeed),
        nextTileId: TILE_DISTRIBUTION.length,
        tilesAdded: 0,
        wordsPerRound: BASE_WORDS,   // words per Quiz, Test and Exam (name kept for old saves)
        refreshesPerRound: BASE_REFRESHES,
        shopItemSlots: BASE_SHOP_GLYPHS,
        rerollCostModifier: 0,
        glyphSlots: BASE_GLYPH_SLOTS,
        lengthShift: 0,
        interestCap: INTEREST.baseCap,
        bosses: pickBosses(runSeed),
        stage: null,                 // the stage in progress, saved after every action
        shop: null,                  // the shop visit in progress
        event: null,                 // the event in progress
        history: [],                 // one entry per finished stage
        words: [],                   // every word played, with AlphaBot's grade
        devUsed: false,
        startedAt: Date.now(),
        endedAt: null,
    };
}

/**
 * Bring any saved run up to RUN_VERSION. Returns null if it can't be used.
 * v0 (no version field) was the pre-1.0 save: no seed, no status, glyphs saved
 * with their names. It becomes a free-play run at the same round and stage.
 */
function migrateRun(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.version === RUN_VERSION) return fillRunDefaults(raw);
    if (raw.version && raw.version > RUN_VERSION) return null;

    const run = createRun({ mode: 'free' });
    run.round = Math.min(Math.max(parseInt(raw.round, 10) || 1, 1), FINAL_ROUND);
    run.stageIndex = Math.min(Math.max(parseInt(raw.stageIndex, 10) || 0, 0), STAGES.length - 1);
    run.money = typeof raw.money === 'number' ? raw.money : STARTING_MONEY;
    run.glyphs = (raw.glyphs || []).filter(g => g && GLYPH_MAP[g.id]).map(g => ({ id: g.id, state: new GLYPH_MAP[g.id]().initialState() }));
    if (Array.isArray(raw.masterTileSet) && raw.masterTileSet.length) {
        run.masterTileSet = raw.masterTileSet.map((t, i) => ({ ...plainTile({ ...t, id: `t${i}` }) }));
        run.nextTileId = run.masterTileSet.length;
    }
    Object.keys(raw.upgrades || {}).forEach(id => {
        const U = UPGRADE_MAP[id];
        if (U && !run.upgrades[id]) { new U().onPurchase(run); run.upgrades[id] = true; }
    });
    run.glyphs = run.glyphs.slice(0, run.glyphSlots);
    run.migratedFrom = 0;
    return run;
}

function fillRunDefaults(run) {
    const defaults = createRun({ mode: run.mode || 'free', seed: run.seed || 'filled', date: run.date || null });
    for (const key of Object.keys(defaults)) {
        if (run[key] === undefined) run[key] = defaults[key];
    }
    return run;
}

function moneyFloor(run) { return run.glyphs.some(g => g.id === 'glyph_iou') ? DEBT_LIMIT : 0; }
function canAfford(run, cost) { return run.money - cost >= moneyFloor(run); }
function addMoney(run, amount) { run.money = Math.max(moneyFloor(run), run.money + amount); }

// --- GLYPHS ------------------------------------------------------------------

function glyphInstance(glyphData) {
    const G = GLYPH_MAP[glyphData.id];
    return G ? new G() : null;
}

function glyphInfo(glyphData, run) {
    const g = glyphInstance(glyphData);
    if (!g) return null;
    const state = glyphData.state || {};
    return {
        id: g.id, name: g.name, rarity: g.rarity, purchaseCost: g.purchaseCost,
        description: g.describe(run, state), sellValue: g.sellPrice(state),
    };
}

function canAddGlyph(run) { return run.glyphs.length < run.glyphSlots; }

function addGlyph(run, glyphId) {
    const G = GLYPH_MAP[glyphId];
    if (!G || !canAddGlyph(run)) return false;
    run.glyphs.push({ id: glyphId, state: new G().initialState() });
    return true;
}

function sellGlyph(run, index) {
    const glyphData = run.glyphs[index];
    if (!glyphData) return 0;
    const g = glyphInstance(glyphData);
    const price = g ? g.sellPrice(glyphData.state || {}) : 0;
    if (g) g.onDestroy(run, { reason: 'sold' }, glyphData.state || {});
    run.glyphs.splice(index, 1);
    addMoney(run, price);
    return price;
}

/**
 * Call one lifecycle hook on every owned glyph. Returns the money earned and
 * messages to show. Applies tile bonuses and removes glyphs that dissolve.
 */
function runGlyphHook(run, hook, info) {
    const out = { money: 0, messages: [], destroyed: [], payouts: [] };
    const tiles = tileMap(run);
    const survivors = [];
    for (const glyphData of run.glyphs) {
        const g = glyphInstance(glyphData);
        if (!g) continue;
        glyphData.state = glyphData.state || g.initialState();
        const result = g[hook] ? g[hook](run, info, glyphData.state) : null;
        if (result) {
            if (result.money) {
                out.money += result.money;
                out.payouts.push({ name: result.message || g.name, amount: result.money });
                out.messages.push(`${result.message || g.name} +$${result.money}`);
            }
            if (result.tileBonus) {
                result.tileBonus.forEach(({ id, amount }) => {
                    const t = tiles.get(id);
                    if (t) t.bonus = (t.bonus || 0) + amount;
                });
            }
            if (result.destroy) {
                g.onDestroy(run, { reason: 'dissolved' }, glyphData.state);
                out.destroyed.push(g.name);
                if (result.message) out.messages.push(result.message);
                continue;
            }
        }
        survivors.push(glyphData);
    }
    run.glyphs = survivors;
    if (out.money) addMoney(run, out.money);
    return out;
}

// --- SCORING -----------------------------------------------------------------
//
//   points = sum(tile.value + tile.mult + tile.bonus) + glyph points
//   mult   = (product(tile.mult_mult) + glyph Mult) × glyph ×Mult
//   score  = round(points × mult × lengthMultiplier)
//
// Blotted tiles (The Blot) add nothing and glyphs don't see them. The Red Pen
// halves points and Mult (Mult never below 1). With no ×Mult glyph and no Red
// Pen this is the pre-1.0 formula exactly.

/**
 * @param {object[]} tiles - Played tiles in order. The Capital's pinned tile comes first when present.
 * @param {object} ctx - { word, glyphs, run, lengthShift, halve, blockedGlyphIndex }
 */
function scoreWord(tiles, ctx = {}) {
    const live = tiles.filter(t => !t.blotted);
    let baseScore = 0;
    let tileMultiplier = 1;
    live.forEach(t => {
        baseScore += (t.value || 0) + (t.mult || 0) + (t.bonus || 0);
        tileMultiplier *= t.mult_mult || 1;
    });

    let glyphBonusScore = 0;
    let glyphBonusMult = 0;
    let glyphXMult = 1;
    const parts = [];
    const handInfo = { playedTiles: tiles, liveTiles: live, word: ctx.word || '', run: ctx.run || null };
    (ctx.glyphs || []).forEach((glyphData, i) => {
        if (i === ctx.blockedGlyphIndex) return;
        const g = glyphInstance(glyphData);
        if (!g) return;
        const r = g.onScoring(ctx.run || null, handInfo, glyphData.state || {});
        if (!r) return;
        if (r.bonusScore) { glyphBonusScore += r.bonusScore; parts.push({ name: g.name, points: r.bonusScore }); }
        if (r.bonusMult) { glyphBonusMult += r.bonusMult; parts.push({ name: g.name, mult: r.bonusMult }); }
        if (r.xMult && r.xMult !== 1) { glyphXMult *= r.xMult; parts.push({ name: g.name, xMult: r.xMult }); }
    });

    const lengthMult = lengthMultiplier(tiles.length, ctx.lengthShift || 0);
    let points = baseScore + glyphBonusScore;
    let mult = (tileMultiplier + glyphBonusMult) * glyphXMult;
    if (ctx.halve) {
        points = points / 2;
        mult = Math.max(1, mult / 2);
    }
    const finalScore = tiles.length ? Math.round(points * mult * lengthMult) : 0;
    return {
        baseScore, glyphBonusScore, tileMultiplier, glyphBonusMult, glyphXMult,
        lengthMultiplier: lengthMult, points, mult, halved: !!ctx.halve, finalScore, parts,
    };
}

/** The scoring context for the stage in progress. */
function stageScoreContext(run, stage) {
    const br = bossRules(stage && stage.bossId);
    return {
        glyphs: run.glyphs,
        run,
        lengthShift: run.lengthShift || 0,
        halve: !!br.halve,
        blockedGlyphIndex: stage && typeof stage.blockedGlyph === 'number' ? stage.blockedGlyph : -1,
    };
}

// --- WORDS -------------------------------------------------------------------

/** NWL2020 text: one word per line, then its definition. Keeps the word only. */
function parseWordList(text) {
    const words = [];
    for (const line of text.split(/\r?\n/)) {
        const w = line.split(/\s/)[0].trim().toUpperCase();
        if (/^[A-Z]+$/.test(w)) words.push(w);
    }
    return words;
}

function buildDictionary(words) {
    const set = new Set(words);
    const byLength = new Map();
    for (const w of words) {
        if (!byLength.has(w.length)) byLength.set(w.length, []);
        byLength.get(w.length).push(w);
    }
    return { words, set, byLength };
}

/** The letters a set of tiles spells: Q is QU, a blank is '_'. */
function tilesPattern(tiles) {
    return tiles.map(t => (t.letter === 'Q' ? 'QU' : t.letter)).join('');
}

/**
 * The word these tiles make, or null. A blank can be any letter; when several
 * words fit, the one that scores most wins (ties go to the earliest in the list).
 * @param {function} [scoreFor] - (word) => score, used to pick among blank fits.
 */
function resolveWord(tiles, dict, scoreFor) {
    if (!dict || tiles.length < MIN_WORD_TILES) return null;
    const pattern = tilesPattern(tiles);
    if (!pattern.includes('_')) return dict.set.has(pattern) ? pattern : null;
    const re = new RegExp('^' + pattern.replace(/_/g, '[A-Z]') + '$');
    const fits = (dict.byLength.get(pattern.length) || []).filter(w => re.test(w));
    if (!fits.length) return null;
    if (!scoreFor) return fits[0];
    let best = fits[0];
    let bestScore = scoreFor(best);
    for (let i = 1; i < fits.length; i++) {
        const s = scoreFor(fits[i]);
        if (s > bestScore) { best = fits[i]; bestScore = s; }
    }
    return best;
}

// --- ALPHABOT ----------------------------------------------------------------
// Finds every word a board can make and scores each with the same rules the
// player has. Used by the recap (skill, rank) and by tools/simulate.mjs.

function tileRank(t) {
    // Better copies first: live, then ×2, then more points.
    return (t.blotted ? 0 : 1000) + (t.mult_mult || 1) * 100 + (t.value || 0) + (t.mult || 0) + (t.bonus || 0);
}

/** Letter counts for every dictionary word, built once: 26 bytes a word. */
function wordIndex(dict) {
    if (dict.index) return dict.index;
    const n = dict.words.length;
    const counts = new Uint8Array(n * 26);
    const qu = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
        const w = dict.words[i];
        for (let j = 0; j < w.length; j++) {
            const c = w.charCodeAt(j) - 65;
            counts[i * 26 + c]++;
            if (c === 16 && w.charCodeAt(j + 1) === 85) qu[i]++; // QU
        }
    }
    dict.index = { counts, qu };
    return dict.index;
}

/**
 * @param {object[]} boardTiles - Tiles on the board (not the Capital's pinned tile).
 * @param {object} dict - From buildDictionary().
 * @param {function} scoreFn - (tiles, word) => number.
 * @param {object} [opts] - { firstTile, requiredTileId, maxTiles, rawScoreFn }
 * @returns {{count:number, best:object|null, bestRaw:number, scores:number[]}}
 */
function analyzeBoard(boardTiles, dict, scoreFn, opts = {}) {
    const { counts, qu } = wordIndex(dict);
    const byLetter = {};
    const blanks = [];
    let required = null;
    for (const t of boardTiles) {
        if (opts.requiredTileId && t.id === opts.requiredTileId) { required = t; continue; }
        if (t.letter === '_') blanks.push(t);
        else (byLetter[t.letter] = byLetter[t.letter] || []).push(t);
    }
    for (const k in byLetter) byLetter[k].sort((a, b) => tileRank(b) - tileRank(a));
    const avail = new Int32Array(26);
    for (const k in byLetter) avail[k.charCodeAt(0) - 65] = byLetter[k].length;
    if (required && required.letter !== '_') avail[required.letter.charCodeAt(0) - 65]++;
    const reqCode = required && required.letter !== '_' ? required.letter.charCodeAt(0) - 65 : -1;
    const qTiles = avail[16];
    const first = opts.firstTile || null;
    const firstCode = first ? first.letter.charCodeAt(0) - 65 : -1;
    const maxTiles = opts.maxTiles || (boardTiles.length + (first ? 1 : 0));
    const nBlanks = blanks.length;

    const scores = [];
    let best = null;
    let bestRaw = 0;
    const words = dict.words;

    for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        if (first && w.charCodeAt(0) - 65 !== firstCode) continue;
        const base = wi * 26;
        // QU pairs that use a Q tile (one tile each), after the pinned first letter.
        const k = Math.min(qu[wi], qTiles);
        const tileCount = w.length - k;
        if (tileCount < MIN_WORD_TILES || tileCount > maxTiles) continue;
        if (reqCode >= 0 && counts[base + reqCode] === 0) continue;
        // Letters the board must supply; a Q tile only ever plays as QU.
        let missing = counts[base + 16] - k; // bare Qs need blanks
        for (let c = 0; c < 26; c++) {
            if (c === 16) continue;
            let need = counts[base + c];
            if (c === 20) need -= k;
            if (c === firstCode) need -= 1;
            if (need > avail[c]) missing += need - avail[c];
        }
        if (missing > nBlanks) continue;

        // Candidate: build its tile list exactly as a player would play it.
        const tokens = [];
        let i = first ? 1 : 0;
        let q = 0;
        while (i < w.length) {
            const ch = w[i];
            if (ch === 'Q' && w[i + 1] === 'U' && q < qTiles) { tokens.push('Q'); q++; i += 2; }
            else { tokens.push(ch); i++; }
        }
        const used = {};
        let blankIdx = 0;
        let requiredUsed = false;
        let ok = true;
        const tiles = first ? [first] : [];
        for (const c of tokens) {
            if (required && !requiredUsed && c === required.letter) { tiles.push(required); requiredUsed = true; continue; }
            const list = byLetter[c] || [];
            const n = used[c] || 0;
            if (n < list.length) { tiles.push(list[n]); used[c] = n + 1; }
            else if (blankIdx < nBlanks) tiles.push(blanks[blankIdx++]);
            else { ok = false; break; }
        }
        if (!ok || (required && !requiredUsed)) continue;
        const score = scoreFn(tiles, w);
        scores.push(score);
        if (!best || score > best.score) best = { word: w, score, tiles };
        if (opts.rawScoreFn) {
            const raw = opts.rawScoreFn(tiles, w);
            if (raw > bestRaw) bestRaw = raw;
        }
    }
    scores.sort((a, b) => b - a);
    return { count: scores.length, best, bestRaw, scores };
}

/**
 * Skill for one word: the share of this board's other words it beat or tied,
 * 0 to 100. The best word scores 100. A board with one word scores 100.
 */
function wordPercentile(rank, count) {
    if (!count || count <= 1 || rank <= 1) return 100;
    // Only the best word on the board earns 100; rounding must not hand it out.
    return Math.min(99, Math.round((100 * (count - Math.min(rank, count))) / (count - 1)));
}

/** 1 = the best word on the board. Words that tie share a rank. */
function rankOf(score, scores) {
    let higher = 0;
    for (const s of scores) { if (s > score) higher++; else break; }
    return higher + 1;
}

// Luck: how good a board was, as a percentile of fresh boards. These are the
// best raw scores (no glyphs, no boss) on 2,000 random 16-tile boards drawn
// from a fresh 100-tile bag, at every 5th percentile, from tools/simulate.mjs
// (run 2026-12-17). A median board's best word is worth about 1,640.
const BOARD_LUCK_QUANTILES = [39, 312, 420, 572, 689, 806, 936, 1092, 1248, 1440, 1638, 1820, 2108, 2448, 2964, 3528, 4080, 5251, 7056, 10340, 165376];

function boardLuck(rawBest) {
    const q = BOARD_LUCK_QUANTILES;
    if (rawBest <= q[0]) return 0;
    for (let i = 1; i < q.length; i++) {
        if (rawBest <= q[i]) {
            const frac = (rawBest - q[i - 1]) / Math.max(1, q[i] - q[i - 1]);
            return Math.round((i - 1 + frac) * 5);
        }
    }
    return 100;
}

// --- STAGE MECHANICS ---------------------------------------------------------
// The stage in progress lives in run.stage and is saved after every action, so
// a reload puts the player back exactly where they were.

function drawTileId(run, stage) {
    if (stage.drawPile.length === 0) {
        if (stage.discard.length === 0) return null;
        stage.reshuffles += 1;
        stage.drawPile = seededShuffle(stage.discard, makeRng(run.seed, 'reshuffle', stage.key, stage.reshuffles));
        stage.discard = [];
    }
    const id = stage.drawPile.pop();
    stage.drawCount += 1;
    const br = bossRules(stage.bossId);
    if (br.blotChance && randomFor(run.seed, 'blot', stage.key, stage.drawCount) < br.blotChance) stage.blotted[id] = true;
    else delete stage.blotted[id];
    return id;
}

function startStage(run) {
    const info = STAGES[run.stageIndex];
    const bossId = info.boss ? run.bosses[run.round] : null;
    const br = bossRules(bossId);
    const key = stageKey(run);
    const words = typeof br.words === 'number' ? br.words : run.wordsPerRound;
    const refreshes = typeof br.refreshes === 'number' ? br.refreshes : run.refreshesPerRound;
    const stage = {
        key, round: run.round, stageIndex: run.stageIndex, bossId,
        target: stageTarget(run.round, run.stageIndex, bossId),
        words, wordsLeft: words, refreshes, refreshesLeft: refreshes, refreshesUsed: 0,
        boardSize: br.boardSize || BOARD_SIZE,
        drawPile: seededShuffle(run.masterTileSet.map(t => t.id), makeRng(run.seed, 'draw', key)),
        discard: [], board: [], blotted: {}, drawCount: 0, reshuffles: 0,
        score: 0, played: [], wordCount: 0,
        capital: null, forcedTileId: null, blockedGlyph: -1,
        result: null,
    };
    const letter = capitalLetterFor(run, run.round);
    if (info.boss && letter) {
        stage.capital = { id: 'capital', letter, value: TILE_VALUES[letter] || 0, mult: 0, mult_mult: 1, bonus: 0, modifier: null, type: null };
    }
    for (let i = 0; i < stage.boardSize; i++) stage.board.push(drawTileId(run, stage));
    prepareNextWord(run, stage);
    return stage;
}

/** Per-word boss rolls: Writer's Block picks a glyph, Stuck Key picks a tile. */
function prepareNextWord(run, stage) {
    const br = bossRules(stage.bossId);
    if (br.blockGlyph) {
        stage.blockedGlyph = run.glyphs.length
            ? Math.floor(randomFor(run.seed, 'block', stage.key, stage.wordCount, stage.refreshesUsed) * run.glyphs.length)
            : -1;
    }
    if (br.forceTile) {
        const tiles = tileMap(run);
        const choices = stage.board.filter(id => {
            const t = id && tiles.get(id);
            return t && t.letter !== '_' && t.letter !== 'Q';
        });
        stage.forcedTileId = choices.length
            ? choices[Math.floor(randomFor(run.seed, 'stuck', stage.key, stage.wordCount, stage.refreshesUsed) * choices.length)]
            : null;
    }
}

/** Board tiles as objects, with this stage's blots applied. Empty slots are null. */
function boardTiles(run, stage) {
    const tiles = tileMap(run);
    return stage.board.map(id => {
        if (!id) return null;
        const t = tiles.get(id);
        return t ? { ...t, blotted: !!stage.blotted[id] } : null;
    });
}

/** Move board slots to the discard pile and refill them. Returns the new ids. */
function replaceSlots(run, stage, slots) {
    slots.forEach(i => {
        const id = stage.board[i];
        if (id) { stage.discard.push(id); delete stage.blotted[id]; }
        stage.board[i] = null;
    });
    slots.forEach(i => { stage.board[i] = drawTileId(run, stage); });
}

function refreshStage(run, stage) {
    if (stage.refreshesLeft <= 0) return false;
    stage.refreshesLeft -= 1;
    stage.refreshesUsed += 1;
    replaceSlots(run, stage, stage.board.map((_, i) => i));
    const hook = runGlyphHook(run, 'onRefresh', { stage });
    prepareNextWord(run, stage);
    return hook;
}

/**
 * Play the tiles in `slots` (board indexes, in word order). The caller has
 * already checked the word. Updates the stage and the run, returns what happened.
 */
function playStageWord(run, stage, slots, word, scoreResult, grade) {
    const tilesNow = boardTiles(run, stage);
    const played = slots.map(i => tilesNow[i]);
    const wordTiles = stage.capital ? [stage.capital, ...played] : played;
    const br = bossRules(stage.bossId);

    stage.score += scoreResult.finalScore;
    stage.wordsLeft -= 1;
    stage.wordCount += 1;
    stage.played.push({ word, score: scoreResult.finalScore });

    const fee = br.feePerTile ? br.feePerTile * wordTiles.length : 0;
    if (fee) addMoney(run, -fee);

    const messages = [];
    wordTiles.forEach(t => {
        const r = runGlyphHook(run, 'onTilePlayed', t);
        messages.push(...r.messages);
    });
    const handHook = runGlyphHook(run, 'onHandPlayed', { word, tiles: wordTiles, score: scoreResult.finalScore, stage });
    messages.push(...handHook.messages);

    run.words.push({
        round: run.round, stageIndex: run.stageIndex, word, score: scoreResult.finalScore, tiles: wordTiles.length,
        best: grade ? grade.bestWord : null, bestScore: grade ? grade.bestScore : null,
        rank: grade ? grade.rank : null, options: grade ? grade.count : null, luck: grade ? grade.luck : null,
        pct: grade ? wordPercentile(grade.rank, grade.count) : null,
    });

    replaceSlots(run, stage, slots);
    let shredded = [];
    if (br.shredAfterWord && stage.wordsLeft > 0) {
        const open = stage.board.map((id, i) => (id ? i : -1)).filter(i => i >= 0 && !slots.includes(i));
        shredded = seededShuffle(open, makeRng(run.seed, 'shred', stage.key, stage.wordCount)).slice(0, br.shredAfterWord);
        replaceSlots(run, stage, shredded);
    }
    prepareNextWord(run, stage);

    let outcome = 'playing';
    if (stage.score >= stage.target) outcome = 'won';
    else if (stage.wordsLeft <= 0) outcome = 'lost';
    return { outcome, fee, messages, shredded };
}

/** Pay out a won Quiz, Test or Exam and move the run on. */
function settleStageWin(run, stage) {
    const isExam = !!STAGES[stage.stageIndex].boss;
    const lines = [];
    const base = stageBaseReward(stage.round, stage.stageIndex);
    lines.push({ label: isExam ? (stage.round === FINAL_ROUND ? 'FINAL EXAM PASSED' : 'EXAM PASSED') : `${STAGES[stage.stageIndex].label.toUpperCase()} PASSED`, amount: base });
    if (stage.wordsLeft > 0) lines.push({ label: `WORDS LEFT ($${WORD_LEFT_REWARD} EACH)`, count: stage.wordsLeft, amount: stage.wordsLeft * WORD_LEFT_REWARD });
    const interest = interestFor(run.money, run.interestCap);
    if (interest > 0) lines.push({ label: `INTEREST ($1 PER $${INTEREST.per})`, amount: interest });
    const subtotal = lines.reduce((s, l) => s + l.amount, 0);
    addMoney(run, subtotal);
    const hook = runGlyphHook(run, 'onBlindComplete', { isExam, round: stage.round, stageIndex: stage.stageIndex, wordsLeft: stage.wordsLeft, refreshesLeft: stage.refreshesLeft, refreshesUsed: stage.refreshesUsed });
    hook.payouts.forEach(p => lines.push({ label: p.name.toUpperCase(), amount: p.amount }));

    run.history.push({ round: stage.round, stageIndex: stage.stageIndex, kind: 'play', result: 'win', score: stage.score, target: stage.target, wordsUsed: stage.words - stage.wordsLeft, words: stage.words, wordsLeft: stage.wordsLeft, bossId: stage.bossId, reward: lines.reduce((s, l) => s + l.amount, 0) });
    run.stage = null;

    if (isFinalExam(stage.round, stage.stageIndex)) {
        run.status = 'won';
        run.screen = 'recap';
        run.endedAt = Date.now();
    } else {
        advanceStage(run);
        run.screen = 'shop';
    }
    return { lines, total: lines.reduce((s, l) => s + l.amount, 0), destroyed: hook.destroyed };
}

function settleStageLoss(run, stage) {
    run.history.push({ round: stage.round, stageIndex: stage.stageIndex, kind: 'play', result: 'loss', score: stage.score, target: stage.target, wordsUsed: stage.words - stage.wordsLeft, words: stage.words, wordsLeft: stage.wordsLeft, bossId: stage.bossId, reward: 0 });
    run.status = 'lost';
    run.screen = 'recap';
    run.endedAt = Date.now();
    run.stage = { ...stage, result: 'lost' };
}

function advanceStage(run) {
    run.stageIndex += 1;
    if (run.stageIndex >= STAGES.length) {
        run.round += 1;
        run.stageIndex = 0;
        runGlyphHook(run, 'onRoundStart', { round: run.round });
    }
}

function settleEvent(run, eventName, result, reward) {
    addMoney(run, reward);
    run.history.push({ round: run.round, stageIndex: run.stageIndex, kind: 'event', event: eventName, result, reward });
    run.event = null;
    advanceStage(run);
    run.screen = 'map';
}

// --- THE SHOP ----------------------------------------------------------------

function rerollCost(run) {
    return Math.max(0, BASE_REROLL_COST - (run.rerollCostModifier || 0)) + ((run.shop && run.shop.rerolls) || 0);
}

function pickGlyphIds(run, rng, count, exclude = new Set()) {
    const owned = new Set(run.glyphs.map(g => g.id));
    const picked = [];
    for (let n = 0; n < count; n++) {
        const pool = ALL_GLYPHS.filter(g => !owned.has(g.id) && !exclude.has(g.id) && !picked.includes(g.id));
        if (!pool.length) break;
        const roll = rng();
        let rarity = roll < GLYPH_RARITY_WEIGHTS.Rare ? 'Rare'
            : roll < GLYPH_RARITY_WEIGHTS.Rare + GLYPH_RARITY_WEIGHTS.Uncommon ? 'Uncommon' : 'Common';
        let tier = pool.filter(g => g.rarity === rarity);
        if (!tier.length) tier = pool;
        picked.push(tier[Math.floor(rng() * tier.length)].id);
    }
    return picked;
}

function eligibleUpgrades(run) {
    return ALL_UPGRADES.filter(u => !run.upgrades[u.id] && (!u.prerequisiteId || run.upgrades[u.prerequisiteId]));
}

function openShop(run) {
    const key = stageKey(run);
    if (run.shop && run.shop.key === key) return run.shop;
    const upgrades = seededShuffle(eligibleUpgrades(run).map(u => u.id), makeRng(run.seed, 'shop-upgrades', key)).slice(0, 2);
    const bags = seededShuffle(ALL_GRAB_BAGS.map(b => b.id), makeRng(run.seed, 'shop-bags', key)).slice(0, 2);
    run.shop = {
        key, rerolls: 0,
        glyphs: pickGlyphIds(run, makeRng(run.seed, 'shop-glyphs', key, 0), run.shopItemSlots),
        upgrades, bags, sold: [], pack: null,
    };
    return run.shop;
}

function rerollShop(run) {
    const cost = rerollCost(run);
    if (!canAfford(run, cost)) return false;
    addMoney(run, -cost);
    run.shop.rerolls += 1;
    run.shop.glyphs = pickGlyphIds(run, makeRng(run.seed, 'shop-glyphs', run.shop.key, run.shop.rerolls), run.shopItemSlots);
    run.shop.sold = run.shop.sold.filter(s => !s.startsWith('glyph:'));
    return true;
}

function openPack(run, bagId, slot) {
    const bag = ALL_GRAB_BAGS.find(b => b.id === bagId);
    const key = `${run.shop.key}-${slot}`;
    let items;
    if (bag.lootTable.itemType === 'Glyph') {
        items = pickGlyphIds(run, makeRng(run.seed, 'pack', key), bag.packSize, new Set(run.shop.glyphs));
    } else {
        items = rollShopTiles(run.seed, key, bag.packSize);
    }
    const picks = bag.lootTable.itemType === 'Glyph' ? Math.min(bag.picks, run.glyphSlots - run.glyphs.length, items.length) : bag.picks;
    run.shop.pack = { bagId, slot, items, picks };
    return run.shop.pack;
}

function addTileToBag(run, tile) {
    const t = { ...tile, id: `t${run.nextTileId}` };
    run.nextTileId += 1;
    run.tilesAdded += 1;
    run.masterTileSet.push(t);
    runGlyphHook(run, 'onTilePurchased', t);
    return t;
}

// --- EVENTS ------------------------------------------------------------------

function wordleAnswer(run) {
    const list = COMMON_WORDS_5;
    return list[Math.floor(randomFor(run.seed, 'wordle', stageKey(run)) * list.length)];
}

/** Pick a scramble: a common 5-letter word with at least `count` common words inside it. */
function scramblePuzzle(run, dict, count = 6) {
    const rng = makeRng(run.seed, 'scramble', stageKey(run));
    const common = new Set([...COMMON_WORDS_3, ...COMMON_WORDS_4, ...COMMON_WORDS_5]);
    const order = seededShuffle(COMMON_WORDS_5, rng);
    for (const main of order) {
        const inside = subWords(main, common).filter(w => !dict || dict.set.has(w));
        if (inside.length >= count) {
            const chosen = seededShuffle(inside, rng).slice(0, count)
                .sort((a, b) => a.length - b.length || a.localeCompare(b));
            return { main, words: chosen, letters: seededShuffle(main.split(''), rng) };
        }
    }
    return null;
}

function subWords(main, wordSet) {
    const have = letterCounts(main);
    const out = [];
    for (const w of wordSet) {
        if (w.length < 3 || w.length > main.length) continue;
        const need = letterCounts(w);
        if (Object.keys(need).every(c => (have[c] || 0) >= need[c])) out.push(w);
    }
    return out.sort();
}

// --- RECAP & DAILY STATS -----------------------------------------------------

function runSummary(run) {
    const plays = run.history.filter(h => h.kind === 'play');
    const last = run.history[run.history.length - 1] || null;
    const graded = run.words.filter(w => typeof w.pct === 'number');
    const skillRaw = graded.length ? graded.reduce((s, w) => s + w.pct, 0) / graded.length / 100 : null;
    const lucks = run.words.filter(w => typeof w.luck === 'number');
    const best = run.words.reduce((b, w) => (!b || w.score > b.score ? w : b), null);
    const botBest = run.words.reduce((b, w) => (w.best && (!b || w.bestScore > b.bestScore) ? w : b), null);
    return {
        result: run.status,
        round: run.status === 'won' ? FINAL_ROUND : (last ? last.round : run.round),
        stageIndex: last ? last.stageIndex : run.stageIndex,
        stagesCleared: plays.filter(p => p.result === 'win').length,
        totalScore: run.words.reduce((s, w) => s + w.score, 0),
        wordsPlayed: run.words.length,
        bestWord: best ? { word: best.word, score: best.score } : null,
        botBestWord: botBest ? { word: botBest.best, score: botBest.bestScore } : null,
        skill: skillRaw === null ? null : Math.round(skillRaw * 100),
        luck: lucks.length ? Math.round(lucks.reduce((s, w) => s + w.luck, 0) / lucks.length) : null,
        perfectWords: graded.filter(w => w.rank === 1).length,
    };
}

/** One row per round. 🟩 won with words to spare, 🟨 won on the last word, 🟥 lost, 🟪 event won, ⬜ event skipped or missed. */
function runGrid(run) {
    const rows = [];
    for (let r = 1; r <= FINAL_ROUND; r++) {
        const cells = run.history.filter(h => h.round === r).sort((a, b) => a.stageIndex - b.stageIndex).map(h => {
            if (h.kind === 'event') return h.result === 'win' ? '🟪' : '⬜';
            if (h.result === 'loss') return '🟥';
            return h.wordsLeft > 0 ? '🟩' : '🟨';
        });
        if (cells.length) rows.push({ round: r, cells });
    }
    return rows;
}

function shareText(run, url) {
    const s = runSummary(run);
    const title = run.mode === 'daily' ? `AlphaBoss Daily #${run.dailyNumber}` : 'AlphaBoss';
    const result = s.result === 'won' ? '🏆 8/8' : `Round ${s.round}/8`;
    const lines = [`${title} ${result}`];
    const stats = [];
    if (s.skill !== null) stats.push(`Skill ${s.skill}`);
    // No words in the share: the daily's opening boards are the same for everyone.
    if (s.bestWord) stats.push(`Best word ${s.bestWord.score.toLocaleString('en-US')}`);
    if (stats.length) lines.push(stats.join(' · '));
    runGrid(run).forEach(row => lines.push(`${row.round} ${row.cells.join('')}${s.result === 'won' && row.round === FINAL_ROUND ? '🏆' : ''}`));
    if (url) lines.push(url);
    return lines.join('\n');
}

/** A finished daily, as stored for stats. */
function dailyRecord(run) {
    const s = runSummary(run);
    return {
        number: run.dailyNumber, date: run.date, result: s.result, round: s.round,
        score: s.totalScore, skill: s.skill, luck: s.luck,
        bestWord: s.bestWord, dev: !!run.devUsed, finishedAt: run.endedAt || Date.now(),
    };
}

/**
 * Stats over finished dailies. The streak counts days in a row with a finished
 * daily, win or lose, ending today (or yesterday, if today isn't done yet).
 */
function dailyStats(records, todayKey) {
    const list = Object.values(records || {}).filter(r => r && r.date && !r.dev);
    const played = list.length;
    const wins = list.filter(r => r.result === 'won').length;
    const days = new Set(list.map(r => dayIndex(r.date)));
    const sorted = [...days].sort((a, b) => a - b);
    let maxStreak = 0;
    let run = 0;
    let prev = null;
    for (const d of sorted) {
        run = prev !== null && d === prev + 1 ? run + 1 : 1;
        maxStreak = Math.max(maxStreak, run);
        prev = d;
    }
    const today = dayIndex(todayKey);
    let cursor = days.has(today) ? today : today - 1;
    let currentStreak = 0;
    while (days.has(cursor)) { currentStreak++; cursor--; }
    const distribution = {};
    for (let r = 1; r <= FINAL_ROUND; r++) distribution[r] = 0;
    distribution.won = 0;
    list.forEach(r => { if (r.result === 'won') distribution.won++; else distribution[r.round] = (distribution[r.round] || 0) + 1; });
    return { played, wins, winPct: played ? Math.round((wins / played) * 100) : 0, currentStreak, maxStreak, distribution };
}
