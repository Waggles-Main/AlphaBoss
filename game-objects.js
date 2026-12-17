/**
 * =============================================================================
 * 1. GLYPHS
 * Represents a special item that provides a passive or triggered effect.
 * =============================================================================
 */
class Glyph {
    /**
     * @param {object} config - Configuration object for the glyph.
     * @param {string} config.id - Unique identifier.
     * @param {string} config.name - e.g., "Glyph", "Greedy Glyph".
     * @param {string} config.description - The tile's rules text.
     * @param {string} config.rarity - Common, Uncommon, Rare, Legendary.
     * @param {string[]} config.tags - e.g., ["economy", "scaling"].
     * @param {number} config.purchaseCost - Cost to buy from the shop.
     * @param {number} config.sellValue - Value when sold.
     */
    constructor({ id, name, description, rarity, tags, purchaseCost, sellValue }) {
        // Metadata
        this.id = id;
        this.rarity = rarity; // 'Common', 'Uncommon', 'Rare', 'Legendary'
        this.tags = tags || [];
        this.unlockCondition = "Unlocked by default"; // Placeholder

        // Attributes
        this.name = name;
        this.description = description;
        this.edition = { type: 'Base', effect: {} }; // Default edition
        this.isActive = true;
        this.purchaseCost = purchaseCost;
        this.sellValue = sellValue;
    }

    // --- Interaction Methods (overridden by subclasses) ---
    // rules.js calls each hook at its moment and passes the glyph's own saved
    // state object as the last argument. Glyphs are rebuilt from saved data on
    // every call, so anything a glyph must remember lives in that state object,
    // never on `this`. A hook may return { money, destroy, message }.
    //   onScoring(run, handInfo, state)        every score preview and every played word; must not change state
    //   onTilePlayed(run, tile, state)         once per tile of an accepted word
    //   onHandPlayed(run, wordInfo, state)     once per accepted word, after it scores
    //   onRefresh(run, info, state)            each time the board is refreshed
    //   onBlindComplete(run, stageInfo, state) after a won Quiz, Test or Exam
    //   onRoundStart(run, info, state)         when a new round begins
    //   onTilePurchased(run, tile, state)      each tile added to the bag from the shop
    //   onTileSold(run, tile, state)           not called: tiles can't be sold yet
    //   onDestroy(run, info, state)            when this glyph is sold or dissolves
    initialState() { return {}; }
    describe(run, state) { return this.description; }
    sellPrice(state) { return this.sellValue + ((state && state.extraSell) || 0); }
    onScoring(gameState, handInfo, state) { return null; }
    onTilePlayed(gameState, tile, state) { return null; }
    onHandPlayed(gameState, handInfo, state) { return null; }
    onRefresh(gameState, info, state) { return null; }
    onBlindComplete(gameState, blindInfo, state) { return null; }
    onRoundStart(gameState, info, state) { return null; }
    onTilePurchased(gameState, item, state) { return null; }
    onTileSold(gameState, item, state) { return null; }
    onDestroy(gameState, info, state) { return null; }

    /**
     * Sets the edition of the glyph, which can provide a special bonus.
     * @param {string} type - 'Foil', 'Holographic', or 'Polychrome'.
     * @param {object} effect - The bonus effect, e.g., { "bonusChips": 50 }.
     */
    setEdition(type, effect) {
        this.edition = { type, effect };
    }
}

/**
 * =============================================================================
 * 2. CONSUMABLES
 * Represents a single-use item that provides an immediate, one-time effect.
 * =============================================================================
 */
class Consumable {
    /**
     * @param {object} config - Configuration object for the consumable.
     * @param {string} config.id - Unique identifier.
     * @param {string} config.name - e.g., "The Fool", "Planet X".
     * @param {string} config.type - 'Planet', 'Tarot', 'Spectral', 'Voucher'.
     * @param {string} config.description - Explains the item's effect.
     * @param {object} config.effect - Defines the action to be taken.
     */
    constructor({ id, name, type, description, effect }) {
        // Metadata
        this.id = id;
        this.source = "Unknown"; // Can be set to 'Shop', 'Booster Pack', etc.

        // Attributes
        this.name = name;
        this.type = type;
        this.description = description;

        // Nested Effect Object
        this.effect = effect; // e.g., { type: 'EnhanceHand', details: { handToLevel: 'Flush' } }
    }

    /**
     * Checks if the consumable can be used on a given target.
     * @param {object} gameState - The current state of the game.
     * @param {any} target - The target of the consumable (e.g., a tile, the deck).
     * @returns {boolean} - True if the item can be used.
     */
    canUse(gameState, target) {
        // Example logic: can be overridden by subclasses
        return true;
    }

    /**
     * Executes the consumable's effect.
     * @param {object} gameState - The current state of the game.
     * @param {any} target - The target of the consumable.
     */
    use(gameState, target) {
        // Not wired up in 1.0: no consumable is sold yet.
        return this.canUse(gameState, target);
    }
}

// Example subclasses to show inheritance
class TarotTile extends Consumable {
    constructor(config) {
        super({ ...config, type: 'Tarot' });
    }
}

class PlanetTile extends Consumable {
    constructor(config) {
        super({ ...config, type: 'Planet' });
    }
}

/**
 * =============================================================================
 * 4. GRAB BAGS (BOOSTER PACKS)
 * A consumable item that offers a choice of items to the player.
 * =============================================================================
 */
class GrabBag {
    /**
     * @param {object} config - Configuration object for the grab bag.
     * @param {string} config.id - Unique identifier.
     * @param {string} config.name - e.g., "Arcana Grab Bag".
     * @param {string} config.type - 'Arcana', 'Glyph', 'Spectral', 'Tile'.
     * @param {string} config.description - Explains the contents.
     * @param {number} config.purchaseCost - The cost in the shop.
     * @param {number} config.packSize - How many items are revealed.
     * @param {number} config.picks - How many items the player can choose.
     * @param {object} config.lootTable - Defines the possible contents.
     */
    constructor({ id, name, type, description, purchaseCost, packSize, picks, lootTable }) {
        // Metadata
        this.id = id;
        this.type = type; // Used to differentiate in purchase logic

        // Attributes
        this.name = name;
        this.description = description;
        this.purchaseCost = purchaseCost;
        this.packSize = packSize;
        this.picks = picks;

        // Nested LootTable Object
        this.lootTable = lootTable;
    }

    // --- Interaction Methods ---
    onOpen(gameState) {
        // This method will be responsible for generating loot and showing the selection modal.
    }
}

/**
 * =============================================================================
 * 5. TILE
 * Represents a single playable tile.
 * =============================================================================
 */

// Tile Distribution and Point Values
const TILE_DISTRIBUTION = 'EEEEEEEEEEEEAAAAAAAAAIIIIIIIIIOOOOOOOONNNNNNRRRRRRTTTTTTDDDDLLLLSSSSUUUUGGGBBCCFFHHMMPPVVWWYYJKQXZ__'.split('');
const TILE_VALUES = {
    A: 1, E: 1, I: 1, L: 1, N: 1, O: 1, R: 1, S: 1, T: 1, U: 1,
    D: 2, G: 2,
    B: 3, C: 3, M: 3, P: 3,
    F: 4, H: 4, V: 4, W: 4, Y: 4,
    K: 5,
    J: 8, X: 8,
    Q: 10, Z: 10,
    _: 0
};

// How often a new tile carries an enhancement, by where the tile comes from.
// The starting bag is rolled once per run. Grab-bag tiles roll higher so a
// paid pack beats the bag average. Tests set these to 0 or 1 to pin a result.
const TILE_MODIFIER_ODDS = {
    start: { booster: 0.15, multiplier: 0.10 },
    shop:  { booster: 0.30, multiplier: 0.20 },
};

class Tile {
    /**
     * @param {string} letter - 'A' to 'Z', or '_' for a blank.
     * @param {number|null} index - Board slot, if any.
     * @param {object} [options]
     * @param {string} [options.id] - Stable id. Seeded runs pass 't0', 't1', ...
     * @param {number} [options.roll] - A number in [0, 1) that picks the modifier.
     *        Seeded runs pass one; without it the roll is Math.random().
     * @param {object} [options.odds] - { booster, multiplier }. Defaults to TILE_MODIFIER_ODDS.start.
     */
    constructor(letter, index = null, options = {}) {
        this.id = options.id || `tile-${index ?? 'pool'}-${Date.now()}-${Math.random()}`;
        this.index = index;
        this.letter = letter;
        this.value = TILE_VALUES[letter] || 0; // Base point value
        this.mult = 0;                         // Points added by a Booster (+10)
        this.mult_mult = 1;                    // A Multiplier tile doubles the whole word's Mult
        this.bonus = 0;                        // Permanent points gained in play (the Annotator and Coda glyphs)
        this.type = null;                      // 'enhancement'
        this.modifier = null;                  // 'booster' or 'multiplier'

        // --- MODIFIER ROLL ---
        // Blanks never roll: a blank scores 0, so an enhancement on one would be invisible.
        if (letter === '_') return;
        const odds = options.odds || TILE_MODIFIER_ODDS.start;
        const roll = typeof options.roll === 'number' ? options.roll : Math.random();
        if (roll < odds.booster) {
            this.type = 'enhancement';
            this.modifier = 'booster';
            this.mult = 10;
        } else if (roll < odds.booster + odds.multiplier) {
            this.type = 'enhancement';
            this.modifier = 'multiplier';
            this.mult_mult = 2;
        }
    }
}
/*
 * =============================================================================
 * 6. BOSS
 * Represents a special challenge with a unique, round-long effect.
 * =============================================================================
 */
class Boss {
    /**
     * @param {object} config - Configuration object for the boss.
     * @param {string} config.id - Unique identifier.
     * @param {string} config.name - e.g., "The Wall".
     * @param {string} config.description - Explains the boss's effect.
     * @param {number} config.minRound - Earliest round the boss can appear.
     * @param {boolean} config.final - True for Final Exam bosses.
     * @param {object} config.effect - Defines the specific alteration.
     */
    constructor({ id, name, description, minRound = 1, final = false, effect }) {
        // Metadata
        this.id = id;
        this.minRound = minRound; // Earliest round this boss can be drawn for
        this.final = final;       // Final Exam bosses appear only in round 8

        // Attributes
        this.name = name;
        this.description = description;

        // Nested Effect Object
        this.effect = effect;
    }

    applyEffect(gameState) {
        gameState.activeBossEffect = this.effect;
    }

    removeEffect(gameState) {
        delete gameState.activeBossEffect;
    }
}

/**
 * =============================================================================
 * 3. TILE MODIFIERS
 * Represents an enhancement or status applied to a standard playing tile.
 * =============================================================================
 */
class TileModifier {
    /**
     * @param {object} config - Configuration object for the modifier.
     * @param {string} config.id - Unique identifier.
     * @param {string} config.name - 'Bonus', 'Mult', 'Glass', 'Steel', etc.
     * @param {string} config.description - A brief explanation.
     * @param {number} config.value - The numerical value (e.g., 30 for Bonus).
     * @param {boolean} config.isPersistent - If the modifier remains after being played.
     * @param {string} config.visualIndicator - Reference to the icon/effect.
     */
    constructor({ id, name, description, value, isPersistent, visualIndicator }) {
        // Metadata
        this.id = id;
        this.source = "Unknown"; // e.g., "The Hermit Tarot"
        this.visualIndicator = visualIndicator;

        // Attributes
        this.name = name;
        this.description = description;
        this.value = value;
        this.isPersistent = isPersistent;
    }

    /**
     * Logic that runs when the modifier is first applied to a tile.
     * @param {object} tile - The tile this modifier is being added to.
     */
    onAdded(tile) {
    }

    /**
     * Modifies the scoring calculation if the tile is part of the scored hand.
     * @param {object} tile - The tile being scored.
     * @param {object} handInfo - Information about the hand being scored.
     */
    onScoring(tile, handInfo) {
    }

    /**
     * A trigger for effects that happen when a tile is held at the end of a round.
     * @param {object} tile - The tile being held.
     * @param {object} gameState - The current state of the game.
     */
    onHold(tile, gameState) {
    }

    /**
     * A trigger for effects that happen when a tile is discarded.
     * @param {object} tile - The tile being discarded.
     * @param {object} gameState - The current state of the game.
     */
    onDiscard(tile, gameState) {
    }

    /**
     * Logic that runs when the tile is destroyed or removed from play.
     * @param {object} tile - The tile being destroyed.
     * @param {object} gameState - The current state of the game.
     */
    onDestroy(tile, gameState) {
    }
}