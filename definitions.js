/**
 * =============================================================================
 * ITEM & UPGRADE DEFINITIONS
 * Every concrete Glyph, Upgrade, Grab Bag and Boss in the game.
 *
 * Names follow NAMES.md. Ids are internal and stay stable across renames so
 * saves keep working: `upgrade_verbose` is the shop's "Wordy", `boss_the_hook`
 * is "The Shredder", and so on.
 *
 * Glyph hooks receive (run, info, state). `state` is this glyph's own saved
 * object in run.glyphs[i].state. Glyphs are rebuilt from saved data on every
 * call, so nothing may be kept on `this` between calls.
 * =============================================================================
 */

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

/** Played tiles that count: blotted tiles (The Blot) score nothing and trigger nothing. */
function liveTiles(handInfo) {
    return handInfo.liveTiles || handInfo.playedTiles.filter(t => !t.blotted);
}

/** One tile's point contribution, the number a "scores ×N" glyph multiplies. */
function tilePoints(tile) {
    if (!tile || tile.blotted) return 0;
    return (tile.value || 0) + (tile.mult || 0) + (tile.bonus || 0);
}

/** How many times each letter appears in the resolved word. */
function letterCounts(word) {
    const counts = {};
    for (const ch of word || '') counts[ch] = (counts[ch] || 0) + 1;
    return counts;
}

// --- GLYPH DEFINITIONS -------------------------------------------------------

// The ten vowel glyphs. Five add Mult, five add points.
function makeVowelMultGlyph(letter) {
    return class extends Glyph {
        constructor() {
            super({
                id: `glyph_${letter.toLowerCase()}`,
                name: `Big ${letter}`,
                description: `Played tiles with ${letter} give +3 Mult when scored.`,
                rarity: 'Common',
                tags: ['scoring', 'mult'],
                purchaseCost: 5,
                sellValue: 2,
            });
        }
        onScoring(run, handInfo) {
            const bonusMult = liveTiles(handInfo).filter(t => t.letter === letter).length * 3;
            return { bonusMult };
        }
    };
}

function makeVowelPointsGlyph(letter) {
    return class extends Glyph {
        constructor() {
            super({
                id: `glyph_${letter.toLowerCase()}_points`,
                name: `Little ${letter.toLowerCase()}`,
                description: `Played tiles with ${letter} give +20 Points when scored.`,
                rarity: 'Common',
                tags: ['scoring', 'points'],
                purchaseCost: 5,
                sellValue: 2,
            });
        }
        onScoring(run, handInfo) {
            const bonusScore = liveTiles(handInfo).filter(t => t.letter === letter).length * 20;
            return { bonusScore };
        }
    };
}

const GlyphA = makeVowelMultGlyph('A');
const GlyphE = makeVowelMultGlyph('E');
const GlyphI = makeVowelMultGlyph('I');
const GlyphO = makeVowelMultGlyph('O');
const GlyphU = makeVowelMultGlyph('U');
const GlyphAPoints = makeVowelPointsGlyph('A');
const GlyphEPoints = makeVowelPointsGlyph('E');
const GlyphIPoints = makeVowelPointsGlyph('I');
const GlyphOPoints = makeVowelPointsGlyph('O');
const GlyphUPoints = makeVowelPointsGlyph('U');

// --- Word-shape glyphs (C3) ---

class GlyphCedille extends Glyph {
    constructor() {
        super({ id: 'glyph_cedille', name: 'Cédille', description: '+89 Points if the word starts with LE or LA.',
            rarity: 'Uncommon', tags: ['scoring', 'points', 'word'], purchaseCost: 6, sellValue: 3 });
    }
    onScoring(run, handInfo) {
        const w = handInfo.word || '';
        return (w.startsWith('LE') || w.startsWith('LA')) ? { bonusScore: 89 } : null;
    }
}

class GlyphDitto extends Glyph {
    constructor() {
        super({ id: 'glyph_ditto', name: 'Ditto', description: '+50 Points if the word repeats a letter.',
            rarity: 'Common', tags: ['scoring', 'points', 'word'], purchaseCost: 3, sellValue: 1 });
    }
    onScoring(run, handInfo) {
        return Object.values(letterCounts(handInfo.word)).some(n => n >= 2) ? { bonusScore: 50 } : null;
    }
}

class GlyphGuillemets extends Glyph {
    constructor() {
        super({ id: 'glyph_guillemets', name: 'Guillemets', description: '+80 Points if two different letters each repeat.',
            rarity: 'Common', tags: ['scoring', 'points', 'word'], purchaseCost: 4, sellValue: 2 });
    }
    onScoring(run, handInfo) {
        return Object.values(letterCounts(handInfo.word)).filter(n => n >= 2).length >= 2 ? { bonusScore: 80 } : null;
    }
}

class GlyphAbecedarian extends Glyph {
    constructor() {
        super({ id: 'glyph_abecedarian', name: 'Abecedarian', description: '+100 Points if the word\'s letters run in alphabetical order (BOX, FORT).',
            rarity: 'Common', tags: ['scoring', 'points', 'word'], purchaseCost: 4, sellValue: 2 });
    }
    onScoring(run, handInfo) {
        const w = handInfo.word || '';
        if (w.length < 3) return null;
        for (let i = 1; i < w.length; i++) if (w[i] < w[i - 1]) return null;
        return { bonusScore: 100 };
    }
}

class GlyphMicro extends Glyph {
    constructor() {
        super({ id: 'glyph_micro', name: 'Micro µ', description: '+4 Mult for words of 6 tiles or fewer.',
            rarity: 'Common', tags: ['scoring', 'mult'], purchaseCost: 5, sellValue: 2 });
    }
    onScoring(run, handInfo) {
        return handInfo.playedTiles.length <= 6 ? { bonusMult: 4 } : null;
    }
}

class GlyphWoodenParrot extends Glyph {
    constructor() {
        super({ id: 'glyph_wooden_parrot', name: 'Wooden Parrot', description: 'R tiles score double their points.',
            rarity: 'Uncommon', tags: ['scoring', 'points'], purchaseCost: 7, sellValue: 3 });
    }
    onScoring(run, handInfo) {
        const bonusScore = handInfo.playedTiles.filter(t => t.letter === 'R').reduce((sum, t) => sum + tilePoints(t), 0);
        return bonusScore ? { bonusScore } : null;
    }
}

class GlyphDropCap extends Glyph {
    constructor() {
        super({ id: 'glyph_drop_cap', name: 'Drop Cap', description: 'If the first tile is a vowel, it scores ×5 its points.',
            rarity: 'Uncommon', tags: ['scoring', 'points', 'position'], purchaseCost: 7, sellValue: 3 });
    }
    onScoring(run, handInfo) {
        const first = handInfo.playedTiles[0];
        return first && VOWELS.has(first.letter) ? { bonusScore: tilePoints(first) * 4 } : null;
    }
}

class GlyphDagger extends Glyph {
    constructor() {
        super({ id: 'glyph_dagger', name: 'Dagger †', description: 'The second tile scores ×3 its points.',
            rarity: 'Common', tags: ['scoring', 'points', 'position'], purchaseCost: 5, sellValue: 2 });
    }
    onScoring(run, handInfo) {
        const t = handInfo.playedTiles[1];
        return t ? { bonusScore: tilePoints(t) * 2 } : null;
    }
}

class GlyphSection extends Glyph {
    constructor() {
        super({ id: 'glyph_section', name: 'Section §', description: 'The fourth tile scores ×3 its points.',
            rarity: 'Common', tags: ['scoring', 'points', 'position'], purchaseCost: 5, sellValue: 2 });
    }
    onScoring(run, handInfo) {
        const t = handInfo.playedTiles[3];
        return t ? { bonusScore: tilePoints(t) * 2 } : null;
    }
}

class GlyphAmpersand extends Glyph {
    constructor() {
        super({ id: 'glyph_ampersand', name: 'Ampersand &', description: '+50 Points if the word contains AND.',
            rarity: 'Common', tags: ['scoring', 'points', 'word'], purchaseCost: 4, sellValue: 2 });
    }
    onScoring(run, handInfo) {
        return (handInfo.word || '').includes('AND') ? { bonusScore: 50 } : null;
    }
}

class GlyphPentameter extends Glyph {
    constructor() {
        super({ id: 'glyph_pentameter', name: 'Pentameter', description: '+100 Points if the word uses exactly 5 tiles.',
            rarity: 'Common', tags: ['scoring', 'points', 'length'], purchaseCost: 4, sellValue: 2 });
    }
    onScoring(run, handInfo) {
        return handInfo.playedTiles.length === 5 ? { bonusScore: 100 } : null;
    }
}

class GlyphBouquet extends Glyph {
    constructor() {
        super({ id: 'glyph_bouquet', name: 'Bouquet', description: '×3 Mult if the word holds 4 different vowels.',
            rarity: 'Uncommon', tags: ['scoring', 'xmult', 'word'], purchaseCost: 6, sellValue: 3 });
    }
    onScoring(run, handInfo) {
        const vowels = new Set([...(handInfo.word || '')].filter(ch => VOWELS.has(ch)));
        return vowels.size >= 4 ? { xMult: 3 } : null;
    }
}

class GlyphLigature extends Glyph {
    constructor() {
        super({ id: 'glyph_ligature', name: 'Ligature', description: '×2 Mult if the word repeats a letter.',
            rarity: 'Rare', tags: ['scoring', 'xmult', 'word'], purchaseCost: 8, sellValue: 4 });
    }
    onScoring(run, handInfo) {
        return Object.values(letterCounts(handInfo.word)).some(n => n >= 2) ? { xMult: 2 } : null;
    }
}

class GlyphInterrobang extends Glyph {
    constructor() {
        super({ id: 'glyph_interrobang', name: 'Interrobang ‽', description: '×3 Mult if one letter appears 3 or more times.',
            rarity: 'Rare', tags: ['scoring', 'xmult', 'word'], purchaseCost: 8, sellValue: 4 });
    }
    onScoring(run, handInfo) {
        return Object.values(letterCounts(handInfo.word)).some(n => n >= 3) ? { xMult: 3 } : null;
    }
}

class GlyphCoda extends Glyph {
    constructor() {
        super({ id: 'glyph_coda', name: 'Coda', description: 'If the last tile is a vowel, it permanently gains +2 Points.',
            rarity: 'Uncommon', tags: ['scaling', 'points', 'position'], purchaseCost: 7, sellValue: 3 });
    }
    onHandPlayed(run, wordInfo) {
        const last = wordInfo.tiles[wordInfo.tiles.length - 1];
        if (last && VOWELS.has(last.letter) && !last.blotted && last.id !== 'capital') {
            return { tileBonus: [{ id: last.id, amount: 2 }] };
        }
        return null;
    }
}

// --- Economy and scaling glyphs (C8) ---

class GlyphIOU extends Glyph {
    constructor() {
        super({ id: 'glyph_iou', name: 'IOU', description: 'You can spend down to -$20.',
            rarity: 'Common', tags: ['economy'], purchaseCost: 1, sellValue: 0 });
    }
}

class GlyphGiltEdge extends Glyph {
    constructor() {
        super({ id: 'glyph_gilt_edge', name: 'Gilt Edge', description: 'Earn $4 after each won Quiz, Test or Exam.',
            rarity: 'Common', tags: ['economy'], purchaseCost: 6, sellValue: 3 });
    }
    onBlindComplete() { return { money: 4, message: 'Gilt Edge' }; }
}

class GlyphInkwell extends Glyph {
    constructor() {
        super({ id: 'glyph_inkwell', name: 'Inkwell', description: 'Gains $3 of sell value after each won Quiz, Test or Exam.',
            rarity: 'Common', tags: ['economy'], purchaseCost: 4, sellValue: 2 });
    }
    describe(run, state) { return `${this.description} (Sells for $${this.sellPrice(state)})`; }
    onBlindComplete(run, info, state) { state.extraSell = (state.extraSell || 0) + 3; return null; }
}

class GlyphRoyalties extends Glyph {
    constructor() {
        super({ id: 'glyph_royalties', name: 'Royalties', description: 'Earn $1 after each won stage. The payout grows by $2 each time you pass an Exam.',
            rarity: 'Uncommon', tags: ['economy', 'scaling'], purchaseCost: 6, sellValue: 3 });
    }
    initialState() { return { payout: 1 }; }
    describe(run, state) { return `${this.description} (Now $${(state && state.payout) || 1})`; }
    onBlindComplete(run, info, state) {
        const money = state.payout || 1;
        if (info.isExam) state.payout = money + 2;
        return { money, message: 'Royalties' };
    }
}

class GlyphWetInk extends Glyph {
    constructor() {
        super({ id: 'glyph_wet_ink', name: 'Wet Ink', description: '+100 Points, -5 Points for every word played. Dries up at 0.',
            rarity: 'Common', tags: ['scoring', 'points', 'decay'], purchaseCost: 5, sellValue: 2 });
    }
    initialState() { return { points: 100 }; }
    describe(run, state) { return `+${this.points(state)} Points, -5 Points for every word played. Dries up at 0.`; }
    points(state) { return state && typeof state.points === 'number' ? state.points : 100; }
    onScoring(run, handInfo, state) { return { bonusScore: this.points(state) }; }
    onHandPlayed(run, wordInfo, state) {
        state.points = this.points(state) - 5;
        return state.points <= 0 ? { destroy: true, message: 'Wet Ink dried up' } : null;
    }
}

class GlyphMidnightOil extends Glyph {
    constructor() {
        super({ id: 'glyph_midnight_oil', name: 'Midnight Oil', description: '+20 Mult, -4 Mult at the start of each round. Burns out at 0.',
            rarity: 'Common', tags: ['scoring', 'mult', 'decay'], purchaseCost: 5, sellValue: 2 });
    }
    initialState() { return { mult: 20 }; }
    mult(state) { return state && typeof state.mult === 'number' ? state.mult : 20; }
    describe(run, state) { return `+${this.mult(state)} Mult, -4 Mult at the start of each round. Burns out at 0.`; }
    onScoring(run, handInfo, state) { return { bonusMult: this.mult(state) }; }
    onRoundStart(run, info, state) {
        state.mult = this.mult(state) - 4;
        return state.mult <= 0 ? { destroy: true, message: 'Midnight Oil burned out' } : null;
    }
}

class GlyphAnnotator extends Glyph {
    constructor() {
        super({ id: 'glyph_annotator', name: 'Annotator', description: 'Every tile you play permanently gains +5 Points.',
            rarity: 'Uncommon', tags: ['scaling', 'points'], purchaseCost: 5, sellValue: 2 });
    }
    onTilePlayed(run, tile) {
        if (tile.blotted || tile.id === 'capital' || tile.letter === '_') return null;
        return { tileBonus: [{ id: tile.id, amount: 5 }] };
    }
}

class GlyphAssignment extends Glyph {
    constructor() {
        super({ id: 'glyph_assignment', name: 'Assignment', description: 'Earn $4 for each word of exactly the assigned length. The length changes every round.',
            rarity: 'Common', tags: ['economy'], purchaseCost: 4, sellValue: 2 });
    }
    describe(run) {
        if (!run || typeof assignmentLength !== 'function') return this.description;
        return `Earn $4 for each word of exactly ${assignmentLength(run)} tiles. The length changes every round.`;
    }
    onHandPlayed(run, wordInfo) {
        return wordInfo.tiles.length === assignmentLength(run) ? { money: 4, message: 'Assignment' } : null;
    }
}

class GlyphSavedDraft extends Glyph {
    constructor() {
        super({ id: 'glyph_saved_draft', name: 'Saved Draft', description: 'Win a stage without refreshing to earn $2 per refresh left.',
            rarity: 'Common', tags: ['economy'], purchaseCost: 4, sellValue: 2 });
    }
    onBlindComplete(run, info) {
        if (info.refreshesUsed > 0 || info.refreshesLeft <= 0) return null;
        return { money: info.refreshesLeft * 2, message: 'Saved Draft' };
    }
}

class GlyphAllNighter extends Glyph {
    constructor() {
        super({ id: 'glyph_all_nighter', name: 'All-Nighter', description: '×2 Mult, loses ×0.25 Mult each refresh. Falls asleep at ×1.',
            rarity: 'Uncommon', tags: ['scoring', 'xmult', 'decay'], purchaseCost: 6, sellValue: 3 });
    }
    initialState() { return { x: 2 }; }
    x(state) { return state && typeof state.x === 'number' ? state.x : 2; }
    describe(run, state) { return `×${this.x(state)} Mult, loses ×0.25 Mult each refresh. Falls asleep at ×1.`; }
    onScoring(run, handInfo, state) { return { xMult: this.x(state) }; }
    onRefresh(run, info, state) {
        state.x = Math.round((this.x(state) - 0.25) * 100) / 100;
        return state.x <= 1 ? { destroy: true, message: 'All-Nighter fell asleep' } : null;
    }
}

class GlyphFleuron extends Glyph {
    constructor() {
        super({ id: 'glyph_fleuron', name: 'Fleuron ❦', description: 'Gains ×0.25 Mult for each tile you add to your bag.',
            rarity: 'Uncommon', tags: ['scaling', 'xmult'], purchaseCost: 7, sellValue: 3 });
    }
    initialState() { return { added: 0 }; }
    x(state) { return 1 + 0.25 * ((state && state.added) || 0); }
    describe(run, state) { return `${this.description} (Now ×${this.x(state)})`; }
    onScoring(run, handInfo, state) { const x = this.x(state); return x > 1 ? { xMult: x } : null; }
    onTilePurchased(run, tile, state) { state.added = (state.added || 0) + 1; return null; }
}

// --- GLYPH POOL ---
const GLYPH_CLASSES = [
    GlyphA, GlyphE, GlyphI, GlyphO, GlyphU,
    GlyphAPoints, GlyphEPoints, GlyphIPoints, GlyphOPoints, GlyphUPoints,
    GlyphCedille, GlyphDitto, GlyphGuillemets, GlyphAbecedarian, GlyphMicro,
    GlyphWoodenParrot, GlyphDropCap, GlyphDagger, GlyphSection, GlyphAmpersand,
    GlyphPentameter, GlyphBouquet, GlyphLigature, GlyphInterrobang, GlyphCoda,
    GlyphIOU, GlyphGiltEdge, GlyphInkwell, GlyphRoyalties, GlyphWetInk,
    GlyphMidnightOil, GlyphAnnotator, GlyphAssignment, GlyphSavedDraft,
    GlyphAllNighter, GlyphFleuron,
];

const ALL_GLYPHS = GLYPH_CLASSES.map(G => new G());

// --- FACTORY MAP ---
// Re-creates glyph instances from saved data without eval().
const GLYPH_MAP = {};
GLYPH_CLASSES.forEach(G => { GLYPH_MAP[new G().id] = G; });

// --- UPGRADE DEFINITIONS -----------------------------------------------------

class ShopUpgrade {
    constructor({ id, name, description, purchaseCost, prerequisiteId = null }) {
        this.id = id;
        this.name = name;
        this.description = description;
        this.purchaseCost = purchaseCost;
        this.prerequisiteId = prerequisiteId;
        this.type = 'Upgrade';
    }
    // Applied once, when bought. Every field written here has a default in createRun().
    onPurchase(runState) {}
}

function makeUpgrade(config, apply) {
    return class extends ShopUpgrade {
        constructor() { super(config); }
        onPurchase(runState) { apply(runState); }
    };
}

const UpgradeExtraShelf = makeUpgrade({ id: 'upgrade_overstock', name: 'Extra Shelf', description: '+1 glyph for sale in every shop.', purchaseCost: 10 },
    run => { run.shopItemSlots += 1; });
const UpgradeExtraShelfPlus = makeUpgrade({ id: 'upgrade_overstock_plus', name: 'Extra Shelf+', description: '+1 more glyph for sale in every shop.', purchaseCost: 10, prerequisiteId: 'upgrade_overstock' },
    run => { run.shopItemSlots += 1; });
const UpgradeCoupon = makeUpgrade({ id: 'upgrade_clearance_sale', name: 'Coupon', description: 'Rerolls cost $2 less.', purchaseCost: 8 },
    run => { run.rerollCostModifier += 2; });
const UpgradeCouponPlus = makeUpgrade({ id: 'upgrade_clearance_sale_plus', name: 'Coupon+', description: 'Rerolls cost $2 less again.', purchaseCost: 8, prerequisiteId: 'upgrade_clearance_sale' },
    run => { run.rerollCostModifier += 2; });
const UpgradeWordy = makeUpgrade({ id: 'upgrade_verbose', name: 'Wordy', description: '+1 word in every Quiz, Test and Exam.', purchaseCost: 10 },
    run => { run.wordsPerRound += 1; });
const UpgradeWordyPlus = makeUpgrade({ id: 'upgrade_verbose_plus', name: 'Wordy+', description: '+1 more word in every Quiz, Test and Exam.', purchaseCost: 10, prerequisiteId: 'upgrade_verbose' },
    run => { run.wordsPerRound += 1; });
const UpgradeFreshPage = makeUpgrade({ id: 'upgrade_refresh', name: 'Fresh Page', description: '+1 refresh in every Quiz, Test and Exam.', purchaseCost: 8 },
    run => { run.refreshesPerRound += 1; });
const UpgradeFreshPagePlus = makeUpgrade({ id: 'upgrade_refresh_plus', name: 'Fresh Page+', description: '+1 more refresh in every Quiz, Test and Exam.', purchaseCost: 8, prerequisiteId: 'upgrade_refresh' },
    run => { run.refreshesPerRound += 1; });
const UpgradeWideMargin = makeUpgrade({ id: 'upgrade_glyph_slot', name: 'Wide Margin', description: '+1 glyph slot.', purchaseCost: 10 },
    run => { run.glyphSlots += 1; });
const UpgradeWideMarginPlus = makeUpgrade({ id: 'upgrade_glyph_slot_plus', name: 'Wide Margin+', description: '+1 more glyph slot.', purchaseCost: 10, prerequisiteId: 'upgrade_glyph_slot' },
    run => { run.glyphSlots += 1; });
const UpgradeVerbose = makeUpgrade({ id: 'upgrade_lengthen', name: 'Verbose', description: 'Every word scores its length bonus as if it were 1 tile longer.', purchaseCost: 20 },
    run => { run.lengthShift += 1; });
const UpgradeVerbosePlus = makeUpgrade({ id: 'upgrade_lengthen_plus', name: 'Verbose+', description: 'Every word scores its length bonus as if it were 2 tiles longer.', purchaseCost: 20, prerequisiteId: 'upgrade_lengthen' },
    run => { run.lengthShift += 1; });
const UpgradeSavingsBond = makeUpgrade({ id: 'upgrade_interest', name: 'Savings Bond', description: 'Interest can pay up to $10 a stage.', purchaseCost: 10 },
    run => { run.interestCap = Math.max(run.interestCap, 10); });
const UpgradeSavingsBondPlus = makeUpgrade({ id: 'upgrade_interest_plus', name: 'Savings Bond+', description: 'Interest can pay up to $20 a stage.', purchaseCost: 10, prerequisiteId: 'upgrade_interest' },
    run => { run.interestCap = Math.max(run.interestCap, 20); });

const UPGRADE_CLASSES = [
    UpgradeExtraShelf, UpgradeExtraShelfPlus, UpgradeCoupon, UpgradeCouponPlus,
    UpgradeWordy, UpgradeWordyPlus, UpgradeFreshPage, UpgradeFreshPagePlus,
    UpgradeWideMargin, UpgradeWideMarginPlus, UpgradeVerbose, UpgradeVerbosePlus,
    UpgradeSavingsBond, UpgradeSavingsBondPlus,
];

// --- GLOBAL UPGRADE POOL ---
const ALL_UPGRADES = UPGRADE_CLASSES.map(U => new U());
const UPGRADE_MAP = {};
UPGRADE_CLASSES.forEach(U => { UPGRADE_MAP[new U().id] = U; });

// --- GRAB BAG DEFINITIONS ----------------------------------------------------
// Arcana and Spectral bags are out until consumables exist (post-1.0, C11).

const GLYPH_RARITY_WEIGHTS = { Common: 0.70, Uncommon: 0.25, Rare: 0.05 };

const ALL_GRAB_BAGS = [
    new GrabBag({ id: 'grab_bag_tile', name: 'Letter Bundle', type: 'Tile', description: 'Adds 3 random tiles to your bag.',
        purchaseCost: 3, packSize: 3, picks: 3, lootTable: { itemType: 'PlayingTile' } }),
    new GrabBag({ id: 'grab_bag_tile_normal', name: 'Tile Pouch', type: 'Tile', description: 'Choose 1 of 3 tiles to add to your bag.',
        purchaseCost: 4, packSize: 3, picks: 1, lootTable: { itemType: 'PlayingTile' } }),
    new GrabBag({ id: 'grab_bag_tile_jumbo', name: 'Tile Sack', type: 'Tile', description: 'Choose 1 of 5 tiles to add to your bag.',
        purchaseCost: 6, packSize: 5, picks: 1, lootTable: { itemType: 'PlayingTile' } }),
    new GrabBag({ id: 'grab_bag_tile_mega', name: 'Tile Trunk', type: 'Tile', description: 'Choose 2 of 5 tiles to add to your bag.',
        purchaseCost: 8, packSize: 5, picks: 2, lootTable: { itemType: 'PlayingTile' } }),
    new GrabBag({ id: 'grab_bag_glyph_normal', name: 'Glyph Pouch', type: 'Glyph', description: 'Choose 1 of 2 glyphs.',
        purchaseCost: 4, packSize: 2, picks: 1, lootTable: { itemType: 'Glyph', rarityWeights: GLYPH_RARITY_WEIGHTS } }),
    new GrabBag({ id: 'grab_bag_glyph_jumbo', name: 'Glyph Sack', type: 'Glyph', description: 'Choose 1 of 4 glyphs.',
        purchaseCost: 6, packSize: 4, picks: 1, lootTable: { itemType: 'Glyph', rarityWeights: GLYPH_RARITY_WEIGHTS } }),
    new GrabBag({ id: 'grab_bag_glyph_mega', name: 'Glyph Trunk', type: 'Glyph', description: 'Choose 2 of 4 glyphs.',
        purchaseCost: 8, packSize: 4, picks: 2, lootTable: { itemType: 'Glyph', rarityWeights: GLYPH_RARITY_WEIGHTS } }),
];

// --- BOSS DEFINITIONS --------------------------------------------------------
// Each effect type has a handler in BOSS_EFFECT_RULES (rules.js). A test fails
// if a boss uses a type with no handler.

function makeBoss(config) {
    return class extends Boss { constructor() { super(config); } };
}

const TheShredder = makeBoss({ id: 'boss_the_hook', name: 'The Shredder', minRound: 3,
    description: 'After every word, 4 random tiles on the board are shredded.',
    effect: { type: 'ForceDiscardGrid', details: { count: 4 } } });
const TheThesis = makeBoss({ id: 'boss_the_wall', name: 'The Thesis', minRound: 2,
    description: 'Score at least 4× the round\'s base score, not 2×.',
    effect: { type: 'ModifyScoreTarget', details: { multiplier: 4 } } });
const TheBlot = makeBoss({ id: 'boss_the_wheel', name: 'The Blot', minRound: 3,
    description: '1 in 7 tiles comes out blotted and scores nothing.',
    effect: { type: 'DebuffDrawnTiles', details: { chance: 1 / 7 } } });
const DryInk = makeBoss({ id: 'boss_the_water', name: 'Dry Ink', minRound: 2,
    description: 'No refreshes in this Exam.',
    effect: { type: 'SetRefreshes', details: { count: 0 } } });
const TheCapital = makeBoss({ id: 'boss_the_elbow', name: 'The Capital', minRound: 1,
    description: 'Every word must start with the capital letter.',
    effect: { type: 'RequireFirstLetter', details: { letters: 'BFGHMNOPRSW' } } });
const TheMargin = makeBoss({ id: 'boss_the_margin', name: 'The Margin', minRound: 2,
    description: 'The board loses a row: 12 tiles instead of 16.',
    effect: { type: 'ShrinkBoard', details: { size: 12 } } });
const TheDeadline = makeBoss({ id: 'boss_the_deadline', name: 'The Deadline', minRound: 1,
    description: 'One word only. The target drops to 1× the base score.',
    effect: { type: 'OneWord', details: { words: 1, targetMult: 1 } } });
const LateFee = makeBoss({ id: 'boss_late_fee', name: 'Late Fee', minRound: 1,
    description: 'Lose $1 for every tile you play.',
    effect: { type: 'ChargePerTile', details: { amount: 1 } } });
const TheRedPen = makeBoss({ id: 'boss_red_pen', name: 'The Red Pen', minRound: 2,
    description: 'Points and Mult are cut in half.',
    effect: { type: 'HalveScore', details: {} } });

// Final Exam bosses. One is drawn for round 8.
const WritersBlock = makeBoss({ id: 'boss_writers_block', name: 'Writer\'s Block', final: true,
    description: 'Before every word, one of your glyphs is blocked.',
    effect: { type: 'BlockGlyph', details: {} } });
const StuckKey = makeBoss({ id: 'boss_stuck_key', name: 'Stuck Key', final: true,
    description: 'One tile is always in your word.',
    effect: { type: 'ForceTile', details: {} } });

// --- GLOBAL BOSS POOL ---
// Order matters: seeded boss picks index into this array.
const BOSS_CLASSES = [
    TheCapital, TheShredder, TheThesis, TheBlot, DryInk,
    TheMargin, TheDeadline, LateFee, TheRedPen,
    WritersBlock, StuckKey,
];
const ALL_BOSSES = BOSS_CLASSES.map(B => new B());

// --- BOSS FACTORY MAP ---
const BOSS_MAP = {};
BOSS_CLASSES.forEach(B => { BOSS_MAP[new B().id] = B; });
