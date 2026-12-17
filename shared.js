/**
 * =============================================================================
 * SHARED BROWSER LOGIC
 * The save, page routing, the word list, sound settings, the dev switch and
 * the glyph tray. Game rules live in rules.js; this file only moves them
 * between the page and localStorage.
 * =============================================================================
 */

// Filled by sound.js on pages that play sound. Pages without sound.js keep {}.
const sounds = {};

// --- STORAGE KEYS ------------------------------------------------------------
// alphaBossRun          free-play run (v1)
// alphaBossDailyRun     today's daily run (v1)
// alphaBossActiveSlot   'free' | 'daily': which run the game pages act on
// alphaBossDaily        { records: { 'YYYY-MM-DD': dailyRecord } }
// alphaBossMusicVolume, alphaBossSfxVolume, alphaBossPlayedBefore
const RUN_KEYS = { free: 'alphaBossRun', daily: 'alphaBossDailyRun' };
const ACTIVE_SLOT_KEY = 'alphaBossActiveSlot';
const DAILY_RECORDS_KEY = 'alphaBossDaily';

const PAGE_FOR_SCREEN = {
    map: 'between-rounds.html',
    stage: 'gameplay.html',
    shop: 'shop.html',
    event: 'event.html',
    wordle: 'wordle.html',
    scramble: 'word-scramble.html',
    recap: 'recap.html',
};

function activeSlot() {
    const slot = localStorage.getItem(ACTIVE_SLOT_KEY);
    return slot === 'daily' ? 'daily' : 'free';
}

function setActiveSlot(slot) {
    localStorage.setItem(ACTIVE_SLOT_KEY, slot === 'daily' ? 'daily' : 'free');
}

/** The saved run in a slot, migrated to the current version, or null. */
function loadRun(slot = activeSlot()) {
    const raw = localStorage.getItem(RUN_KEYS[slot]);
    if (!raw) return null;
    try {
        const run = migrateRun(JSON.parse(raw));
        if (!run) {
            localStorage.removeItem(RUN_KEYS[slot]);
            sessionStorage.setItem('alphaBossSaveCleared', '1');
            return null;
        }
        return run;
    } catch (e) {
        console.error('Saved run could not be read; it was cleared.', e);
        localStorage.removeItem(RUN_KEYS[slot]);
        sessionStorage.setItem('alphaBossSaveCleared', '1');
        return null;
    }
}

function saveRun(run) {
    const slot = run.mode === 'daily' ? 'daily' : 'free';
    localStorage.setItem(RUN_KEYS[slot], JSON.stringify(run));
    if (run.status !== 'active') recordFinishedRun(run);
}

function clearRun(slot) {
    localStorage.removeItem(RUN_KEYS[slot]);
}

// --- DAILY RECORDS -----------------------------------------------------------

function loadDailyRecords() {
    try {
        const data = JSON.parse(localStorage.getItem(DAILY_RECORDS_KEY) || '{}');
        return data && data.records ? data.records : {};
    } catch (e) {
        return {};
    }
}

/** A finished daily goes into the records once; the first finish stands. */
function recordFinishedRun(run) {
    if (run.mode !== 'daily' || !run.date || run.status === 'active') return;
    const records = loadDailyRecords();
    if (records[run.date]) return;
    records[run.date] = dailyRecord(run);
    localStorage.setItem(DAILY_RECORDS_KEY, JSON.stringify({ version: 1, records }));
}

// --- ROUTING -----------------------------------------------------------------
// Each page belongs to one run.screen. Landing on the wrong page (back button,
// an old tab, a typed URL) sends you to the right one, so a stage can't be
// replayed or skipped by navigating.

/**
 * @param {string} screen - This page's screen name.
 * @returns {object|null} The run, or null when the page is redirecting.
 */
function requireScreen(screen) {
    const run = loadRun();
    if (!run) {
        location.replace('index.html');
        return null;
    }
    if (run.status !== 'active' && screen !== 'recap') {
        location.replace(PAGE_FOR_SCREEN.recap);
        return null;
    }
    if (run.status === 'active' && run.screen !== screen) {
        location.replace(PAGE_FOR_SCREEN[run.screen] || PAGE_FOR_SCREEN.map);
        return null;
    }
    return run;
}

/** Save the run on its next screen, then go there. */
function goToScreen(run, screen) {
    run.screen = screen;
    saveRun(run);
    location.href = PAGE_FOR_SCREEN[screen];
}

// --- DEV SWITCH --------------------------------------------------------------
// Dev tools exist only after opening any page with ?dev=1 (until the tab
// closes; ?dev=0 turns them off). A run that used them is marked and kept out
// of daily stats.

function isDevMode() {
    const params = new URLSearchParams(location.search);
    if (params.get('dev') === '1') sessionStorage.setItem('alphaBossDev', '1');
    if (params.get('dev') === '0') sessionStorage.removeItem('alphaBossDev');
    return sessionStorage.getItem('alphaBossDev') === '1';
}

function initDevPanelVisibility() {
    const panel = document.getElementById('devPanel');
    if (!panel) return false;
    const on = isDevMode();
    panel.classList.toggle('enabled', on);
    panel.hidden = !on;
    return on;
}

// --- THE WORD LIST -----------------------------------------------------------
// NWL2020, fetched once and kept in the browser's Cache Storage. It isn't
// committed to the repo (NASPA owns the list); see AGENTS.md.

const DICTIONARY_URL = 'https://raw.githubusercontent.com/scrabblewords/scrabblewords/main/words/North-American/NWL2020.txt';
const DICTIONARY_CACHE = 'alphaboss-words-v1';
let dictionaryPromise = null;

async function fetchWordListText() {
    if ('caches' in window) {
        try {
            const cache = await caches.open(DICTIONARY_CACHE);
            const hit = await cache.match(DICTIONARY_URL);
            if (hit) return await hit.text();
            const res = await fetch(DICTIONARY_URL);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            await cache.put(DICTIONARY_URL, res.clone());
            return await res.text();
        } catch (e) {
            if (e && /HTTP/.test(e.message)) throw e;
            // Cache Storage refused (private mode, file://): fall through to a plain fetch.
        }
    }
    const res = await fetch(DICTIONARY_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
}

function loadDictionary() {
    if (!dictionaryPromise) {
        dictionaryPromise = fetchWordListText().then(text => {
            const words = parseWordList(text);
            if (words.length < 100000) throw new Error(`word list too short (${words.length})`);
            return buildDictionary(words);
        }).catch(err => {
            dictionaryPromise = null;
            throw err;
        });
    }
    return dictionaryPromise;
}

/**
 * Load the word list behind a full-screen "loading" card. On failure the card
 * says so and offers a retry; the page never runs with a fake list.
 */
function loadDictionaryWithUI() {
    return new Promise(resolve => {
        const overlay = document.createElement('div');
        overlay.className = 'ab-loading';
        overlay.setAttribute('role', 'status');
        overlay.innerHTML = '<div class="ab-loading-card"><div class="ab-loading-text">LOADING WORDS…</div></div>';
        const showTimer = setTimeout(() => document.body.appendChild(overlay), 150);
        const attempt = () => {
            loadDictionary().then(dict => {
                clearTimeout(showTimer);
                overlay.remove();
                resolve(dict);
            }).catch(err => {
                console.error('Word list failed to load:', err);
                clearTimeout(showTimer);
                if (!overlay.isConnected) document.body.appendChild(overlay);
                overlay.querySelector('.ab-loading-card').innerHTML = `
                    <div class="ab-loading-text">COULDN'T LOAD THE WORD LIST</div>
                    <p class="ab-loading-sub">Check your connection and try again. Your run is saved.</p>
                    <button class="ab-loading-retry" type="button">RETRY</button>`;
                overlay.querySelector('.ab-loading-retry').addEventListener('click', () => {
                    overlay.querySelector('.ab-loading-card').innerHTML = '<div class="ab-loading-text">LOADING WORDS…</div>';
                    attempt();
                });
            });
        };
        attempt();
    });
}

// --- SOUND SETTINGS ----------------------------------------------------------

function savedVolume(key, fallback) {
    const v = parseFloat(localStorage.getItem(key));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

function setMusicVolume(volume) {
    if (sounds.background) sounds.background.volume(volume);
    localStorage.setItem('alphaBossMusicVolume', volume);
}

function setSfxVolume(volume) {
    for (const key in sounds) {
        if (key !== 'background' && sounds[key]) sounds[key].volume(volume);
    }
    localStorage.setItem('alphaBossSfxVolume', volume);
}

/** Apply the saved volumes, or the defaults, to the loaded sounds. */
function applySavedVolumes() {
    setMusicVolume(savedVolume('alphaBossMusicVolume', 0.3));
    setSfxVolume(savedVolume('alphaBossSfxVolume', 0.7));
}

function playSound(name) {
    const s = sounds[name];
    if (s && typeof s.play === 'function') s.play();
}

function unlockAudioOnce() {
    const unlock = () => {
        if (typeof Howler !== 'undefined' && Howler.ctx && Howler.ctx.state === 'suspended') Howler.ctx.resume();
        if (sounds.background && !sounds.background.playing()) sounds.background.play();
        document.removeEventListener('pointerdown', unlock);
        document.removeEventListener('keydown', unlock);
    };
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);
}

// --- OPTIONS MODAL -----------------------------------------------------------

function openOptionsModal() {
    const overlay = document.getElementById('optionsModalOverlay');
    const music = document.getElementById('musicVolume');
    const sfx = document.getElementById('sfxVolume');
    if (music) music.value = savedVolume('alphaBossMusicVolume', 0.3);
    if (sfx) sfx.value = savedVolume('alphaBossSfxVolume', 0.7);
    if (overlay) overlay.style.display = 'flex';
}

function closeOptionsModal() {
    const overlay = document.getElementById('optionsModalOverlay');
    if (overlay) overlay.style.display = 'none';
}

function initOptionsModal(openButtonId = 'btnOptions') {
    const optionsBtn = document.getElementById(openButtonId);
    const closeBtn = document.getElementById('btnCloseOptionsModal');
    const overlay = document.getElementById('optionsModalOverlay');
    const music = document.getElementById('musicVolume');
    const sfx = document.getElementById('sfxVolume');
    if (optionsBtn) optionsBtn.addEventListener('click', openOptionsModal);
    if (closeBtn) closeBtn.addEventListener('click', closeOptionsModal);
    if (overlay) overlay.addEventListener('click', e => { if (e.target === overlay) closeOptionsModal(); });
    if (music) music.addEventListener('input', e => setMusicVolume(parseFloat(e.target.value)));
    if (sfx) sfx.addEventListener('input', e => setSfxVolume(parseFloat(e.target.value)));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeOptionsModal(); });
}

// --- SMALL UI HELPERS --------------------------------------------------------

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatMoney(n) { return n < 0 ? `-$${Math.abs(n)}` : `$${n}`; }

function formatNumber(n) { return Number(n || 0).toLocaleString('en-US'); }

/** The short mark drawn on a glyph's card. */
const GLYPH_MARKS = {
    glyph_cedille: 'Ç', glyph_ditto: '〃', glyph_guillemets: '«»', glyph_abecedarian: 'ABC',
    glyph_micro: 'µ', glyph_wooden_parrot: 'R²', glyph_drop_cap: 'Ꭰ', glyph_dagger: '†',
    glyph_section: '§', glyph_ampersand: '&', glyph_pentameter: 'V', glyph_bouquet: '✿',
    glyph_ligature: 'æ', glyph_interrobang: '‽', glyph_coda: '𝄌', glyph_iou: 'IOU',
    glyph_gilt_edge: '$', glyph_inkwell: '✒', glyph_royalties: '♛', glyph_wet_ink: '💧',
    glyph_midnight_oil: '🕯', glyph_annotator: '✎', glyph_assignment: '☑', glyph_saved_draft: '⎘',
    glyph_all_nighter: '☾', glyph_fleuron: '❦',
};

function glyphMark(id, name) {
    if (GLYPH_MARKS[id]) return GLYPH_MARKS[id];
    let m = /^Big ([A-Z])$/.exec(name);
    if (m) return m[1];
    m = /^Little ([a-z])$/.exec(name);
    if (m) return m[1];
    return name.substring(0, 2).toUpperCase();
}

/** Draw the glyph tray: one slot per glyph slot, filled slots clickable. */
function renderGlyphTray(run, opts = {}) {
    const slotsContainer = document.getElementById('glyphSlots');
    const counterEl = document.getElementById('glyphCounter');
    if (!slotsContainer) return;
    slotsContainer.innerHTML = '';
    const maxSlots = Math.max(run.glyphSlots, run.glyphs.length);
    for (let i = 0; i < maxSlots; i++) {
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'glyph-slot';
        const glyph = run.glyphs[i];
        if (glyph) {
            const info = glyphInfo(glyph, run);
            slot.classList.add('filled', `rarity-${(info.rarity || 'Common').toLowerCase()}`);
            if (opts.blockedIndex === i) slot.classList.add('blocked');
            slot.textContent = glyphMark(glyph.id, info.name);
            slot.dataset.glyphIndex = i;
            slot.setAttribute('aria-label', `${info.name}: ${info.description}${opts.blockedIndex === i ? ' (blocked for this word)' : ''}`);
        } else {
            slot.disabled = true;
            slot.setAttribute('aria-label', 'Empty glyph slot');
        }
        slotsContainer.appendChild(slot);
    }
    if (counterEl) counterEl.textContent = `${run.glyphs.length}/${run.glyphSlots}`;
}

/**
 * Hover (or long-press) a glyph to read it; click to open it with a SELL button.
 * @param {function} getRun - Returns the live run object.
 * @param {function} onSold - Called after a sale, once the run is saved.
 * @param {object} [opts] - { canSell: () => boolean }
 */
function initGlyphInteractions(getRun, onSold, opts = {}) {
    const glyphsContainer = document.getElementById('glyphsSection');
    const tooltip = document.getElementById('glyphActionTooltip');
    const overlay = document.getElementById('glyphActionOverlay');
    if (!glyphsContainer || !tooltip || !overlay) return;

    const sellInfo = document.getElementById('glyphSellInfo');
    const sellBtn = document.getElementById('glyphSellBtn');
    const sellValueEl = document.getElementById('glyphSellValue');
    const graphicEl = document.getElementById('glyphActionGraphic');
    const nameEl = document.getElementById('glyphActionName');
    const descEl = document.getElementById('glyphActionDescription');
    const rarityEl = document.getElementById('glyphActionRarity');
    let hoverTimer = null;
    let openIndex = -1;

    const place = (slot) => {
        const rect = slot.getBoundingClientRect();
        let top = rect.top - tooltip.offsetHeight - 10;
        if (top < 8) top = rect.bottom + 10;
        let left = rect.left + rect.width / 2 - tooltip.offsetWidth / 2;
        left = Math.max(8, Math.min(left, window.innerWidth - tooltip.offsetWidth - 8));
        tooltip.style.top = `${top}px`;
        tooltip.style.left = `${left}px`;
    };

    const fill = (index) => {
        const run = getRun();
        const glyph = run.glyphs[index];
        if (!glyph) return false;
        const info = glyphInfo(glyph, run);
        graphicEl.textContent = glyphMark(glyph.id, info.name);
        nameEl.textContent = info.name;
        descEl.innerHTML = colorizeTooltipText(escapeHtml(info.description));
        rarityEl.textContent = info.rarity;
        rarityEl.dataset.rarity = info.rarity;
        sellValueEl.textContent = formatMoney(info.sellValue);
        return true;
    };

    const close = () => {
        tooltip.classList.remove('visible', 'interactive');
        overlay.style.display = 'none';
        openIndex = -1;
    };

    sellBtn.addEventListener('click', () => {
        if (openIndex < 0) return;
        if (opts.canSell && !opts.canSell()) { close(); return; }
        const run = getRun();
        sellGlyph(run, openIndex);
        saveRun(run);
        close();
        onSold();
    });

    glyphsContainer.addEventListener('click', (e) => {
        const slot = e.target.closest('.glyph-slot');
        if (!slot || !slot.classList.contains('filled')) return;
        clearTimeout(hoverTimer);
        const index = parseInt(slot.dataset.glyphIndex, 10);
        if (!fill(index)) return;
        openIndex = index;
        sellInfo.style.display = (!opts.canSell || opts.canSell()) ? 'flex' : 'none';
        overlay.style.display = 'block';
        tooltip.classList.add('visible', 'interactive');
        place(slot);
        sellBtn.focus();
    });

    overlay.addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && openIndex >= 0) close(); });

    glyphsContainer.addEventListener('mouseover', (e) => {
        const slot = e.target.closest('.glyph-slot');
        if (!slot || !slot.classList.contains('filled') || openIndex >= 0) return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
            if (!fill(parseInt(slot.dataset.glyphIndex, 10))) return;
            sellInfo.style.display = 'none';
            tooltip.classList.add('visible');
            place(slot);
        }, 250);
    });

    glyphsContainer.addEventListener('mouseout', () => {
        clearTimeout(hoverTimer);
        if (openIndex < 0) tooltip.classList.remove('visible', 'interactive');
    });
}

/** A short message that floats up and fades. */
function showToast(message, kind = 'info') {
    let host = document.getElementById('abToastHost');
    if (!host) {
        host = document.createElement('div');
        host.id = 'abToastHost';
        host.className = 'ab-toast-host';
        host.setAttribute('aria-live', 'polite');
        document.body.appendChild(host);
    }
    const el = document.createElement('div');
    el.className = `ab-toast ab-toast-${kind}`;
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => el.remove(), 2200);
}

// --- THE BAG VIEW ------------------------------------------------------------
// Every tile you own. During a stage it shows which are still in the bag.

/**
 * @param {function} getRun - Returns the live run.
 * @param {function} [getStage] - Returns the stage in progress, if any.
 */
function initBagModal(getRun, getStage = () => null) {
    const overlay = document.getElementById('bagModalOverlay');
    const grid = document.getElementById('bagGrid');
    const openBtn = document.getElementById('btnBag');
    if (!overlay || !grid || !openBtn) return;
    let sortBy = 'alpha';
    let tiles = [];

    const render = () => {
        const order = { bag: 0, board: 1, used: 2 };
        const mod = { multiplier: 3, booster: 2 };
        const points = t => t.value + t.mult + (t.bonus || 0);
        tiles.sort((a, b) => {
            if (sortBy === 'alpha') return a.letter.localeCompare(b.letter) || order[a.where] - order[b.where];
            if (order[a.where] !== order[b.where]) return order[a.where] - order[b.where];
            if (sortBy === 'value') return points(b) - points(a) || a.letter.localeCompare(b.letter);
            return (mod[b.modifier] || 1) - (mod[a.modifier] || 1) || a.letter.localeCompare(b.letter);
        });
        document.querySelectorAll('.sort-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.sort === sortBy));
        grid.innerHTML = '';
        tiles.forEach(t => {
            const el = document.createElement('div');
            el.className = 'bag-tile';
            if (t.where !== 'bag') el.classList.add('used');
            const letter = t.letter === 'Q' ? 'Qu' : t.letter === '_' ? '' : t.letter;
            el.innerHTML = `${letter}<span class="val">${points(t)}</span>`;
            el.title = t.where === 'bag' ? 'In the bag' : t.where === 'board' ? 'On the board' : 'Used this stage';
            if (t.modifier === 'booster') el.classList.add('enhanced-booster');
            else if (t.modifier === 'multiplier') {
                const icon = document.createElement('div');
                icon.className = 'mult-icon';
                icon.textContent = '×';
                el.appendChild(icon);
            }
            grid.appendChild(el);
        });
    };

    const open = () => {
        const run = getRun();
        const stage = getStage();
        const info = document.getElementById('tilesRemainingInfo');
        const inBag = stage ? new Set(stage.drawPile) : null;
        const onBoard = stage ? new Set(stage.board.filter(Boolean)) : null;
        tiles = run.masterTileSet.map(t => ({
            ...t,
            where: !stage || inBag.has(t.id) ? 'bag' : onBoard.has(t.id) ? 'board' : 'used',
        }));
        if (info) {
            const boosters = run.masterTileSet.filter(t => t.modifier === 'booster').length;
            const mults = run.masterTileSet.filter(t => t.modifier === 'multiplier').length;
            info.textContent = stage
                ? `In the bag: ${stage.drawPile.length} · On the board: ${onBoard.size} · Used: ${stage.discard.length}`
                : `${run.masterTileSet.length} tiles · ${boosters} boosters · ${mults} multipliers`;
            info.title = 'Used tiles shuffle back into the bag when it runs out.';
        }
        const upgradesGrid = document.getElementById('bagUpgradesGrid');
        if (upgradesGrid) {
            upgradesGrid.innerHTML = '';
            const owned = ALL_UPGRADES.filter(u => run.upgrades[u.id]);
            owned.forEach(u => {
                const el = document.createElement('div');
                el.className = 'bag-upgrade-item';
                el.textContent = u.name;
                el.title = u.description;
                upgradesGrid.appendChild(el);
            });
            if (!owned.length) upgradesGrid.innerHTML = '<p class="bag-empty-text">No upgrades yet</p>';
        }
        render();
        overlay.style.display = 'flex';
        const close = document.getElementById('btnCloseBagModal');
        if (close) close.focus();
    };
    const close = () => { overlay.style.display = 'none'; };

    openBtn.addEventListener('click', open);
    const closeBtn = document.getElementById('btnCloseBagModal');
    if (closeBtn) closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    const sortControls = overlay.querySelector('.sort-controls');
    if (sortControls) sortControls.addEventListener('click', e => {
        const btn = e.target.closest('.sort-btn');
        if (btn && btn.dataset.sort) { sortBy = btn.dataset.sort; render(); }
    });
}
