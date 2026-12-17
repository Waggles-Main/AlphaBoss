// Gameplay: one Quiz, Test or Exam.
// The stage lives in run.stage and is saved after every word and refresh, so a
// reload puts you back exactly where you were. Rules come from rules.js.
const gridEl = document.getElementById('tileGrid');
const chipsEl = document.getElementById('playedTilesArea');
const calcValueEl = document.getElementById('calcValue');
const calcMultEl = document.getElementById('calcMult');
const calcMultMultEl = document.getElementById('calcMultMult');
const calcTotalEl = document.getElementById('calcTotal');
const roundScoreEl = document.getElementById('roundScore');
const targetScoreEl = document.getElementById('targetScore');
const progressBarEl = document.getElementById('progressBar');
const wordsRemainingEl = document.getElementById('wordsRemaining');
const discardsEl = document.getElementById('discards');
const moneyEl = document.getElementById('money');
const bossDialogLineEl = document.querySelector('.dialog-line');
const wordPreviewEl = document.getElementById('wordPreview');
const playBtn = document.getElementById('btnPlay');
const refreshBtn = document.getElementById('btnRefreshBoard');


const DIALOGUE = {
    start: [
        "Let's see what you've got.",
        "Try to impress me.",
        "Another challenger? Don't waste my time.",
        "Show me your best words.",
    ],
    longWord: [
        "Impressive! '{word}' is quite a find.",
        "A long word! You might be a worthy opponent.",
        "Not bad. '{word}'... I'll remember that.",
    ],
    highScore: [
        "{score} points? You're getting stronger.",
        "A powerful move! That's {score} points!",
        "That one stung a little. Well played.",
    ],
    lowScore: [
        "Only {score} points? Pathetic.",
        "Is that all? My grandmother could do better.",
        "You call that a word? Barely worth {score} points.",
    ],
    shortWord: [
        "A short word. How quaint.",
        "We're starting small, are we?",
        "That's a word, I suppose.",
    ],
    invalid: [
        "That's not a word!",
        "Are you just making things up now?",
        "Gibberish. Try again.",
        "Consult a dictionary, perhaps?",
    ],
    idle: [
        "Thinking, are we?",
        "Don't take all day.",
        "Take your time. I'll wait.",
        "I'm waiting.",
    ],
    refresh: [
        "Don't like your letters?",
        "Running away from a challenge?",
        "A fresh start won't save you.",
    ],
    best: [
        "'{word}'. That was the best word on the board.",
        "Perfect. Nothing on that board beat '{word}'.",
    ],
};

let run = null;     // the saved run
let stage = null;   // run.stage, the stage in progress
let dict = null;    // the word list
const ui = {
    selected: [],   // board slot indexes, in word order
    busy: false,    // true while a word is being played
};
let dragStartIndex;

// --- STATE HELPERS -----------------------------------------------------------

function tilesOnBoard() { return boardTiles(run, stage); }

/** The tiles of the word being built: the Capital's pinned tile first, then the selection. */
function selectedTiles() {
    const board = tilesOnBoard();
    const picked = ui.selected.map(i => board[i]).filter(Boolean);
    return stage.capital ? [stage.capital, ...picked] : picked;
}

function scoreContext() { return stageScoreContext(run, stage); }

function forcedSlot() {
    return stage.forcedTileId ? stage.board.indexOf(stage.forcedTileId) : -1;
}

/** The selection a new word starts with: Stuck Key's tile, if any. */
function resetSelection() {
    const slot = forcedSlot();
    ui.selected = slot >= 0 ? [slot] : [];
}

function resolveSelection() {
    const tiles = selectedTiles();
    if (!dict || tiles.length < MIN_WORD_TILES) return { tiles, word: null };
    const ctx = scoreContext();
    const word = resolveWord(tiles, dict, w => scoreWord(tiles, { ...ctx, word: w }).finalScore);
    return { tiles, word };
}

function updateBossDialog(category, options = {}) {
    if (!bossDialogLineEl || !DIALOGUE[category]) return;
    const lines = DIALOGUE[category];
    let line = lines[Math.floor(Math.random() * lines.length)];
    if (options.word) line = line.replace('{word}', options.word);
    if (options.score !== undefined) line = line.replace('{score}', formatNumber(options.score));
    bossDialogLineEl.textContent = line;
}

// --- THE BOARD ---------------------------------------------------------------

function tileLabel(t) {
    if (!t) return 'Empty slot';
    const letter = t.letter === '_' ? 'Blank' : t.letter === 'Q' ? 'Q U' : t.letter;
    const parts = [`${letter}, ${t.value + t.mult + (t.bonus || 0)} points`];
    if (t.modifier === 'booster') parts.push('booster');
    if (t.modifier === 'multiplier') parts.push('doubles the word');
    if (t.blotted) parts.push('blotted, scores nothing');
    if (t.id === stage.forcedTileId) parts.push('stuck in your word');
    return parts.join(', ');
}

function paintTile(tileEl, t) {
    tileEl.className = 'tile';
    const animator = tileEl.querySelector('.tile-animator');
    const oldIcon = animator.querySelector('.mult-icon');
    if (oldIcon) oldIcon.remove();
    const content = animator.querySelector('.tile-content');
    if (!t) {
        tileEl.classList.add('empty');
        tileEl.disabled = true;
        content.innerHTML = '';
        tileEl.setAttribute('aria-label', 'Empty slot');
        return;
    }
    tileEl.disabled = false;
    if (t.modifier === 'booster') tileEl.classList.add('enhanced-booster');
    if (t.modifier === 'multiplier') {
        const multIcon = document.createElement('div');
        multIcon.className = 'mult-icon';
        multIcon.textContent = '×';
        animator.appendChild(multIcon);
    }
    if (t.blotted) tileEl.classList.add('debuff-stone');
    if (t.id === stage.forcedTileId) tileEl.classList.add('locked');
    const displayLetter = t.letter === 'Q' ? 'Qu' : t.letter === '_' ? '' : t.letter;
    const displayValue = t.blotted ? 0 : t.value + t.mult + (t.bonus || 0);
    content.innerHTML = `${displayLetter}<span class="val">${displayValue}</span>`;
    tileEl.setAttribute('aria-label', tileLabel(t));
}

/** Draw every slot. `animate`: 'all', an array of slot indexes, or nothing. */
function renderBoard(animate) {
    const tiles = tilesOnBoard();
    if (gridEl.children.length !== tiles.length) {
        gridEl.innerHTML = '';
        tiles.forEach((_, idx) => {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'tile';
            tile.dataset.index = String(idx);
            tile.setAttribute('aria-pressed', 'false');
            const animator = document.createElement('div');
            animator.className = 'tile-animator';
            const content = document.createElement('div');
            content.className = 'tile-content';
            animator.appendChild(content);
            tile.appendChild(animator);
            tile.addEventListener('click', () => toggleTile(idx));
            gridEl.appendChild(tile);
        });
        initTileHoverEffects();
    }
    const animated = animate === 'all' ? tiles.map((_, i) => i) : (animate || []);
    tiles.forEach((t, idx) => {
        const tileEl = gridEl.children[idx];
        paintTile(tileEl, t);
        const selected = ui.selected.includes(idx);
        tileEl.classList.toggle('selected', selected);
        tileEl.setAttribute('aria-pressed', String(selected));
        if (animated.includes(idx)) {
            const animator = tileEl.querySelector('.tile-animator');
            animator.classList.remove('fly-in');
            void animator.offsetWidth;
            animator.style.animationDelay = `${animate === 'all' ? idx * 40 : 0}ms`;
            animator.classList.add('fly-in');
            animator.addEventListener('animationend', () => animator.classList.remove('fly-in'), { once: true });
        }
    });
    gridEl.classList.toggle('short-board', tiles.length < BOARD_SIZE);
}

function toggleTile(index) {
    if (ui.busy || !stage || stage.result) return;
    const t = tilesOnBoard()[index];
    if (!t) return;
    const at = ui.selected.indexOf(index);
    const el = gridEl.children[index];
    if (at >= 0) {
        if (index === forcedSlot()) { shakeScreen(); showToast('THAT KEY IS STUCK', 'error'); return; }
        ui.selected.splice(at, 1);
    } else {
        ui.selected.push(index);
        createConfetti(el);
        playSound('tileClick');
    }
    afterSelectionChange();
}

function deselectChip(chipIndex) {
    if (ui.busy) return;
    const offset = stage.capital ? 1 : 0;
    const selIndex = chipIndex - offset;
    if (selIndex < 0) { showToast('EVERY WORD STARTS WITH THE CAPITAL', 'error'); return; }
    if (ui.selected[selIndex] === forcedSlot()) { showToast('THAT KEY IS STUCK', 'error'); return; }
    ui.selected.splice(selIndex, 1);
    afterSelectionChange();
}

function clearSelection() {
    if (ui.busy) return;
    resetSelection();
    updateBossDialog('idle');
    afterSelectionChange();
}

function afterSelectionChange() {
    renderBoard();
    renderChips();
    updateScoreCalculation();
    updateScoringJuice();
    updateDevScorePanel();
}

// --- PLAYING A WORD ----------------------------------------------------------

/** AlphaBot's grade for this word on this board: best word, rank and luck. */
function gradeWord(tiles, word, result) {
    try {
        const ctx = scoreContext();
        const live = tilesOnBoard().filter(Boolean);
        const analysis = analyzeBoard(live, dict,
            (ts, w) => scoreWord(ts, { ...ctx, word: w }).finalScore,
            {
                firstTile: stage.capital || undefined,
                requiredTileId: stage.forcedTileId || undefined,
                rawScoreFn: (ts, w) => scoreWord(ts.map(t => ({ ...t, blotted: false })), { word: w }).finalScore,
            });
        if (!analysis.best) return null;
        return {
            bestWord: analysis.best.word,
            bestScore: Math.max(analysis.best.score, result.finalScore),
            rank: rankOf(result.finalScore, analysis.scores),
            count: analysis.count,
            luck: boardLuck(analysis.bestRaw),
        };
    } catch (e) {
        console.error('AlphaBot could not grade this word:', e);
        return null;
    }
}

function setBusy(on) {
    ui.busy = on;
    [playBtn, refreshBtn, document.getElementById('btnClear')].forEach(b => { if (b) b.disabled = on; });
    if (!on) updateRoundUI();
}

async function playWord() {
    if (ui.busy || !stage || stage.result) return;
    const { tiles, word } = resolveSelection();
    if (tiles.length < MIN_WORD_TILES) {
        showError(`MINIMUM ${MIN_WORD_TILES} TILES`);
        shakeScreen();
        return;
    }
    if (!word) {
        showError('NOT IN WORD LIST');
        shakeScreen();
        return;
    }
    setBusy(true);
    const result = scoreWord(tiles, { ...scoreContext(), word });
    const grade = gradeWord(tiles, word, result);
    const slots = ui.selected.slice();

    // Slam the chips, then score.
    const chipsToAnimate = chipsEl.querySelectorAll('.chip');
    const animationDuration = 400;
    const staggerDelay = 75;
    chipsToAnimate.forEach((chip, i) => setTimeout(() => chip.classList.add('slamming'), i * staggerDelay));
    await new Promise(resolve => setTimeout(resolve, Math.max(0, chipsToAnimate.length - 1) * staggerDelay + animationDuration));

    const outcome = playStageWord(run, stage, slots, word, result, grade);
    let payout = null;
    if (outcome.outcome === 'won') payout = settleStageWin(run, stage);
    if (outcome.outcome === 'lost') settleStageLoss(run, stage);
    saveRun(run); // before anything else shows, so a reload can't replay this word

    const score = result.finalScore;
    if (grade && grade.rank === 1 && grade.count > 1) updateBossDialog('best', { word });
    else if (tiles.length >= 8) updateBossDialog('longWord', { word });
    else if (score >= 50) updateBossDialog('highScore', { score });
    else if (score < 10) updateBossDialog('lowScore', { score });
    else updateBossDialog('shortWord');

    showSuccess(word, score);
    if (outcome.fee) showToast(`LATE FEE -$${outcome.fee}`, 'error');
    outcome.messages.forEach(m => showToast(m.toUpperCase(), 'money'));

    if (outcome.outcome === 'playing') {
        resetSelection();
        renderBoard([...slots, ...outcome.shredded]);
        renderChips();
        updateScoreCalculation();
        updateScoringJuice();
        renderGlyphTray(run, { blockedIndex: stage.blockedGlyph });
        setBusy(false);
        if (outcome.shredded.length) showToast(`THE SHREDDER TOOK ${outcome.shredded.length} TILES`, 'error');
        return;
    }

    // The stage is over and already saved. Show it, then move on.
    ui.selected = [];
    renderBoard(slots);
    renderChips();
    updateRoundUI(stage.score, stage.target);
    if (outcome.outcome === 'won') setTimeout(() => showVictoryScreen(payout), 1100);
    else setTimeout(showDefeatScreen, 1100);
}

function refreshBoard() {
    if (ui.busy || !stage || stage.result || stage.refreshesLeft <= 0) {
        if (stage && stage.refreshesLeft <= 0) { showToast('NO REFRESHES LEFT', 'error'); shakeScreen(); }
        return;
    }
    const hook = refreshStage(run, stage);
    saveRun(run);
    if (hook && hook.messages) hook.messages.forEach(m => showToast(m.toUpperCase(), 'info'));
    updateBossDialog('refresh');
    resetSelection();
    renderBoard('all');
    renderChips();
    renderGlyphTray(run, { blockedIndex: stage.blockedGlyph });
    updateScoreCalculation();
    updateScoringJuice();
    updateRoundUI();
}

// --- END OF STAGE ------------------------------------------------------------

function stageName(stageIndex, round) {
    if (round === FINAL_ROUND && stageIndex === 4) return 'FINAL EXAM';
    return STAGES[stageIndex].label.toUpperCase();
}

function showVictoryScreen(payout) {
    const overlay = document.getElementById('victoryModalOverlay');
    const linesEl = document.getElementById('victoryLines');
    const cashOutBtn = document.getElementById('victoryCashOutBtn');
    document.getElementById('victoryTitle').textContent = `${stageName(stage.stageIndex, stage.round)} PASSED`;
    document.getElementById('victoryFlavor').textContent = `${formatNumber(stage.score)} of ${formatNumber(stage.target)}. Here are your spoils.`;
    linesEl.innerHTML = '';
    payout.lines.forEach((line, i) => {
        const row = document.createElement('div');
        row.className = 'victory-row';
        row.innerHTML = `<span class="victory-label-num">${line.count !== undefined ? line.count : i + 1}</span>
            <span class="victory-label">${escapeHtml(line.label)}</span>
            <span class="victory-value money">+$${line.amount}</span>`;
        linesEl.appendChild(row);
    });
    if (payout.destroyed.length) {
        const row = document.createElement('div');
        row.className = 'victory-row';
        row.innerHTML = `<span class="victory-label">${escapeHtml(payout.destroyed.join(', ').toUpperCase())} WORE OFF</span>`;
        linesEl.appendChild(row);
    }
    const finalWin = run.status === 'won';
    cashOutBtn.textContent = finalWin ? `YOU WIN! SEE RECAP` : `CASH OUT: $${payout.total}`;
    moneyEl.textContent = formatMoney(run.money);
    overlay.style.display = 'flex';
    cashOutBtn.focus();
    cashOutBtn.onclick = () => { location.href = PAGE_FOR_SCREEN[run.screen]; };
}

function showDefeatScreen() {
    const overlay = document.getElementById('defeatModalOverlay');
    const best = stage.played.reduce((b, w) => (!b || w.score > b.score ? w : b), null);
    const boss = bossById(stage.bossId);
    document.getElementById('defeatScore').textContent = `${formatNumber(stage.score)} / ${formatNumber(stage.target)}`;
    document.getElementById('defeatBestWord').textContent = best ? `${best.word} (+${formatNumber(best.score)})` : 'None';
    document.getElementById('defeatWordsPlayed').textContent = `${stage.words - stage.wordsLeft} / ${stage.words}`;
    document.getElementById('defeatRound').textContent = `${stage.round} · ${stageName(stage.stageIndex, stage.round)}`;
    document.getElementById('defeatReason').textContent = boss ? boss.name : 'Out of words';
    overlay.style.display = 'flex';
    const recapBtn = document.getElementById('defeatRecap');
    recapBtn.focus();
    recapBtn.onclick = () => { location.href = PAGE_FOR_SCREEN.recap; };
    document.getElementById('defeatMainMenu').onclick = () => { location.href = 'index.html'; };
}

// --- SCORING AREA ------------------------------------------------------------

function renderChips() {
    chipsEl.innerHTML = '';
    const tiles = ui.busy && !stage.result ? selectedTiles() : (stage.result ? [] : selectedTiles());
    const numSlots = Math.max(8, tiles.length);
    chipsEl.style.gridTemplateColumns = `repeat(${numSlots}, 1fr)`;
    const shift = run.lengthShift || 0;

    for (let i = 0; i < numSlots; i++) {
        const slot = document.createElement('div');
        slot.className = 'chip-slot';
        const bonusDisplay = document.createElement('div');
        bonusDisplay.className = 'chip-bonus-display';
        const chipContainer = document.createElement('div');
        chipContainer.className = 'chip-container';
        const positionDisplay = document.createElement('div');
        positionDisplay.className = 'chip-position-display';
        positionDisplay.textContent = i + 1;
        const lengthBonusDisplay = document.createElement('div');
        lengthBonusDisplay.className = 'chip-length-bonus-display';
        const potentialBonus = WORD_LENGTH_MULTIPLIERS[i + 1 + shift];
        if (potentialBonus) lengthBonusDisplay.textContent = `${potentialBonus}x`;

        const tile = tiles[i];
        if (tile) {
            const bonusValueEl = document.createElement('div');
            bonusValueEl.className = 'chip-bonus-value';
            bonusValueEl.textContent = tile.blotted ? '+0' : `+${tile.value + tile.mult + (tile.bonus || 0)}`;
            const bonusMultEl = document.createElement('div');
            bonusMultEl.className = 'chip-bonus-mult';
            if (tile.mult_mult > 1 && !tile.blotted) bonusMultEl.textContent = `x${tile.mult_mult}`;
            bonusDisplay.append(bonusMultEl, bonusValueEl);

            const chip = document.createElement('div');
            chip.className = 'chip';
            if (tile.id === 'capital') chip.classList.add('chip-capital');
            if (tile.id === stage.forcedTileId) chip.classList.add('chip-stuck');
            if (tile.blotted) chip.classList.add('chip-blotted');
            chip.dataset.selectedIndex = i;
            chip.textContent = tile.letter === 'Q' ? 'Qu' : tile.letter === '_' ? '?' : tile.letter;
            chip.setAttribute('role', 'button');
            chip.setAttribute('aria-label', tile.id === 'capital' ? `Capital ${tile.letter}, always first` : `Remove ${tile.letter === '_' ? 'blank' : tile.letter}`);
            if (tile.id !== 'capital') {
                chip.setAttribute('draggable', 'true');
                chip.addEventListener('click', () => deselectChip(i));
                chip.addEventListener('dragstart', dragStart);
                chip.addEventListener('dragend', dragEnd);
                chip.addEventListener('dragover', dragOver);
                chip.addEventListener('drop', dragDrop);
            }
            chipContainer.appendChild(chip);
        }
        slot.append(bonusDisplay, chipContainer, positionDisplay, lengthBonusDisplay);
        chipsEl.appendChild(slot);
    }
}

function formatMult(n) { return Number.isInteger(n) ? `${n}x` : `${Math.round(n * 100) / 100}x`; }

function updateScoreCalculation() {
    const { tiles, word } = resolveSelection();
    const r = scoreWord(tiles, { ...scoreContext(), word: word || '' });
    calcValueEl.textContent = formatNumber(Math.round(r.points * 100) / 100);
    calcMultEl.textContent = formatMult(r.mult);
    calcMultMultEl.textContent = `${r.lengthMultiplier}x`;
    calcTotalEl.textContent = formatNumber(r.finalScore);
    if (wordPreviewEl) {
        if (tiles.length === 0) {
            wordPreviewEl.textContent = '';
            wordPreviewEl.className = 'word-preview';
        } else if (word) {
            const typed = tilesPattern(tiles);
            wordPreviewEl.textContent = typed.includes('_') ? `${typed.replace(/_/g, '?')} → ${word}` : word;
            wordPreviewEl.className = 'word-preview valid';
        } else {
            wordPreviewEl.textContent = tilesPattern(tiles).replace(/_/g, '?');
            wordPreviewEl.className = 'word-preview';
        }
    }
    if (playBtn) playBtn.classList.toggle('ready', !!word);
}

function updateScoringJuice() {
    if (!playBtn) return;
    const wordLength = selectedTiles().length;
    playBtn.classList.remove('wobble-play', 'glow-play');
    if (wordLength >= 5) playBtn.classList.add('glow-play');
    else if (wordLength >= 4) playBtn.classList.add('wobble-play');
}

// --- Drag and Drop (reorder the word) ---
function dragStart(e) {
    dragStartIndex = +e.target.dataset.selectedIndex;
    setTimeout(() => e.target.classList.add('dragging'), 0);
}
function dragEnd(e) { e.target.classList.remove('dragging'); }
function dragOver(e) { e.preventDefault(); }
function dragDrop(e) {
    const target = e.target.closest('.chip-slot');
    const chip = target && target.querySelector('.chip-container .chip');
    if (!chip) return;
    swapItems(dragStartIndex, +chip.dataset.selectedIndex);
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('dragging'));
}
function swapItems(fromChip, toChip) {
    const offset = stage.capital ? 1 : 0;
    const from = fromChip - offset;
    const to = toChip - offset;
    if (from < 0 || to < 0 || from >= ui.selected.length || to >= ui.selected.length) return;
    const item = ui.selected.splice(from, 1)[0];
    ui.selected.splice(to, 0, item);
    afterSelectionChange();
}

function updateRoundUI(score = stage.score, target = stage.target) {
    roundScoreEl.textContent = formatNumber(score);
    targetScoreEl.textContent = formatNumber(target);
    const pct = Math.max(0, Math.min(1, score / target));
    progressBarEl.style.width = `${Math.round(pct * 100)}%`;
    wordsRemainingEl.textContent = stage.wordsLeft;
    discardsEl.textContent = stage.refreshesLeft;
    moneyEl.textContent = formatMoney(run.money);
    if (refreshBtn) refreshBtn.disabled = ui.busy || stage.refreshesLeft <= 0 || !!stage.result;
    if (playBtn) playBtn.disabled = ui.busy || !!stage.result;
}

// --- FEEDBACK ----------------------------------------------------------------

function showError(message) {
    const errorEl = document.createElement('div');
    errorEl.className = 'error-message';
    errorEl.setAttribute('role', 'alert');
    errorEl.textContent = message;
    errorEl.style.cssText = 'animation: errorShake 0.5s ease-in-out;';
    document.body.appendChild(errorEl);
    updateBossDialog('invalid');
    playSound('error');
    setTimeout(() => { errorEl.remove(); }, 2000);
}

function showSuccess(word, score) {
    const successEl = document.createElement('div');
    successEl.className = 'success-container';
    const wordEl = document.createElement('div');
    wordEl.className = 'success-word';
    wordEl.textContent = `${word} +${formatNumber(score)}`;
    const sparklePositions = [
        { x: 0, y: 20, s: 1.1, d: 1 },
        { x: 15, y: 80, s: 1.25, d: 2 },
        { x: 45, y: 40, s: 1.1, d: 3 },
        { x: 75, y: 60, s: 0.9, d: 2 },
        { x: 100, y: 30, s: 0.8, d: 4 },
    ];
    const sparklePath = "M93.781 51.578C95 50.969 96 49.359 96 48c0-1.375-1-2.969-2.219-3.578 0 0-22.868-1.514-31.781-10.422-8.915-8.91-10.438-31.781-10.438-31.781C50.969 1 49.375 0 48 0s-2.969 1-3.594 2.219c0 0-1.5 22.87-10.406 31.781-8.908 8.913-31.781 10.422-31.781 10.422C1 45.031 0 46.625 0 48c0 1.359 1 2.969 2.219 3.578 0 0 22.873 1.51 31.781 10.422 8.906 8.911 10.406 31.781 10.406 31.781C45.031 95 46.625 96 48 96s2.969-1 3.562-2.219c0 0 1.523-22.871 10.438-31.781 8.913-8.908 31.781-10.422 31.781-10.422Z";
    sparklePositions.forEach(pos => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 96 96");
        svg.setAttribute("fill", "none");
        svg.innerHTML = `<path d="${sparklePath}" fill="white"/>`;
        svg.style.setProperty('--x', pos.x);
        svg.style.setProperty('--y', pos.y);
        svg.style.setProperty('--s', pos.s);
        svg.style.setProperty('--d', pos.d);
        wordEl.appendChild(svg);
    });
    successEl.appendChild(wordEl);
    document.body.appendChild(successEl);
    playSound('success');
    createParticles(successEl);
    setTimeout(() => successEl.remove(), 1000);
}

function createParticles(container) {
    for (let i = 0; i < 20; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        const x = (Math.random() - 0.5) * 200;
        const y = (Math.random() - 0.5) * 200;
        const duration = 300 + Math.random() * 200;
        particle.style.setProperty('--x', `${x}px`);
        particle.style.setProperty('--y', `${y}px`);
        particle.style.animation = `explode ${duration}ms ease-out forwards`;
        container.appendChild(particle);
    }
}

function createConfetti(element) {
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    const particleCount = 15 + Math.floor(Math.random() * 10);
    const colors = ['#fd8c1f', '#ff5f4f', '#1f8df2', '#56a67a', '#ffffff'];
    for (let i = 0; i < particleCount; i++) {
        const confetti = document.createElement('div');
        confetti.className = 'confetti-particle';
        confetti.style.left = `${originX}px`;
        confetti.style.top = `${originY}px`;
        confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        const angle = Math.random() * 360;
        const distance = 60 + Math.random() * 60;
        const duration = 600 + Math.random() * 400;
        confetti.style.setProperty('--x', `${Math.cos(angle * Math.PI / 180) * distance}px`);
        confetti.style.setProperty('--y', `${Math.sin(angle * Math.PI / 180) * distance}px`);
        confetti.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
        document.body.appendChild(confetti);
        setTimeout(() => confetti.remove(), duration);
    }
}

function shakeScreen() {
    const screen = document.querySelector('.screen');
    screen.style.animation = 'screenShake 0.5s ease-in-out';
    setTimeout(() => { screen.style.animation = ''; }, 500);
}

// --- KEYBOARD PLAY -----------------------------------------------------------
// Type letters to pick tiles, Enter to play, Backspace to take one back,
// Escape to clear.

function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('.modal-overlay[style*="flex"]')) return;
    if (!stage || stage.result || ui.busy) return;
    const key = e.key;
    if (key === 'Enter') { e.preventDefault(); playWord(); return; }
    if (key === 'Backspace') {
        e.preventDefault();
        for (let i = ui.selected.length - 1; i >= 0; i--) {
            if (ui.selected[i] !== forcedSlot()) { ui.selected.splice(i, 1); afterSelectionChange(); return; }
        }
        return;
    }
    if (key === 'Escape') { clearSelection(); return; }
    if (!/^[a-zA-Z]$/.test(key)) return;
    const letter = key.toUpperCase();
    const board = tilesOnBoard();
    const last = ui.selected.length ? board[ui.selected[ui.selected.length - 1]] : null;
    if (letter === 'U' && last && last.letter === 'Q') return; // Q already plays as QU
    const free = (pred) => board.map((t, i) => ({ t, i })).filter(({ t, i }) => t && !ui.selected.includes(i) && pred(t));
    let options = free(t => t.letter === letter);
    if (!options.length) options = free(t => t.letter === '_');
    if (!options.length) { shakeScreen(); return; }
    options.sort((a, b) => tileRank(b.t) - tileRank(a.t));
    ui.selected.push(options[0].i);
    playSound('tileClick');
    afterSelectionChange();
}

// --- DEV CONTROLS (only with ?dev=1) -----------------------------------------

function updateDevScorePanel() {
    const detailsEl = document.getElementById('devScoreDetails');
    if (!detailsEl || !document.getElementById('devPanel').classList.contains('enabled')) return;
    const { tiles, word } = resolveSelection();
    if (!tiles.length) { detailsEl.textContent = 'Select tiles...'; return; }
    const r = scoreWord(tiles, { ...scoreContext(), word: word || '' });
    const lines = tiles.map(t => `${t.letter}: ${t.blotted ? 0 : t.value}${t.mult ? ` +${t.mult}` : ''}${t.bonus ? ` +${t.bonus} bonus` : ''}${t.mult_mult > 1 ? ` x${t.mult_mult}` : ''}`);
    r.parts.forEach(p => lines.push(`${p.name}: ${p.points ? `+${p.points} pts` : p.mult ? `+${p.mult} mult` : `x${p.xMult}`}`));
    lines.push(`Length x${r.lengthMultiplier}${r.halved ? ' · halved' : ''}`);
    detailsEl.textContent = `${word || '(not a word)'}\n${lines.join('\n')}\n------------------\nTotal: ${r.finalScore}`;
}

function markDev() { run.devUsed = true; }

function initDevControls() {
    if (!initDevPanelVisibility()) return;
    const byId = id => document.getElementById(id);
    byId('devMinimizeBtn').addEventListener('click', () => {
        const panel = byId('devPanel');
        panel.classList.toggle('minimized');
        byId('devMinimizeBtn').textContent = panel.classList.contains('minimized') ? '+' : '-';
    });
    byId('devRefresh').addEventListener('click', () => {
        if (ui.busy || stage.result) return;
        markDev();
        replaceSlots(run, stage, stage.board.map((_, i) => i));
        saveRun(run);
        resetSelection();
        renderBoard('all');
        afterSelectionChange();
    });
    byId('devWin').addEventListener('click', () => {
        if (ui.busy || stage.result) return;
        markDev();
        setBusy(true);
        stage.score = Math.max(stage.score, stage.target);
        const payout = settleStageWin(run, stage);
        saveRun(run);
        updateRoundUI(stage.score, stage.target);
        showVictoryScreen(payout);
    });
    byId('devLose').addEventListener('click', () => {
        if (ui.busy || stage.result) return;
        markDev();
        setBusy(true);
        stage.wordsLeft = 0;
        settleStageLoss(run, stage);
        saveRun(run);
        showDefeatScreen();
    });
    byId('devNavMenu').addEventListener('click', () => { location.href = 'index.html'; });

    const bossSelect = byId('devBossSelect');
    if (bossSelect) {
        ALL_BOSSES.forEach(boss => {
            const label = document.createElement('label');
            label.innerHTML = `<input type="radio" name="boss" value="${boss.id}"> ${escapeHtml(boss.name)} <span class="dev-boss-desc">- ${escapeHtml(boss.description)}</span>`;
            bossSelect.appendChild(label);
        });
        const current = bossSelect.querySelector(`input[value="${run.bosses[run.round]}"]`);
        if (current) current.checked = true;
        byId('devApplyBoss').addEventListener('click', () => {
            const picked = bossSelect.querySelector('input[name="boss"]:checked');
            if (!picked || !STAGES[run.stageIndex].boss) { showToast('BOSSES ONLY APPLY TO EXAMS', 'error'); return; }
            markDev();
            run.bosses[run.round] = picked.value;
            run.stage = startStage(run);
            saveRun(run);
            location.reload();
        });
    }
}

// --- EFFECTS (kept from 0.x) -------------------------------------------------

function initGooglyEyes() {
    const bossPortrait = document.querySelector('.boss-portrait');
    const pupils = document.querySelectorAll('.pupil');
    if (!bossPortrait || pupils.length === 0) return;
    let centerX, centerY;
    const moveEyes = (e) => {
        const deltaX = e.clientX - centerX;
        const deltaY = e.clientY - centerY;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        const maxDistance = 2;
        if (distance > 0) {
            const moveX = Math.min(Math.abs(deltaX / distance * maxDistance), maxDistance) * Math.sign(deltaX);
            const moveY = Math.min(Math.abs(deltaY / distance * maxDistance), maxDistance) * Math.sign(deltaY);
            pupils.forEach(p => { p.style.transform = `translate(calc(-50% + ${moveX}px), calc(-50% + ${moveY}px))`; });
        }
    };
    bossPortrait.addEventListener('mouseenter', () => {
        const rect = bossPortrait.getBoundingClientRect();
        centerX = rect.left + rect.width / 2;
        centerY = rect.top + rect.height / 2;
        document.addEventListener('mousemove', moveEyes);
    });
    bossPortrait.addEventListener('mouseleave', () => {
        document.removeEventListener('mousemove', moveEyes);
        pupils.forEach(p => { p.style.transform = 'translate(-50%, -50%)'; });
    });
}

function initTileHoverEffects() {
    const MAX_ROTATION = 20;
    const HOVER_TRANSLATE_Z = 40;
    gridEl.querySelectorAll('.tile').forEach(tile => {
        tile.addEventListener('mouseenter', () => {
            if (tile.disabled) return;
            playSound('tileHover');
            tile.classList.add('hovering');
            tile.style.zIndex = '10';
        });
        tile.addEventListener('mousemove', (e) => {
            if (!tile.classList.contains('hovering')) return;
            const rect = tile.getBoundingClientRect();
            const x = e.clientX - rect.left - rect.width / 2;
            const y = e.clientY - rect.top - rect.height / 2;
            const rotateY = (x / (rect.width / 2)) * MAX_ROTATION;
            const rotateX = -1 * (y / (rect.height / 2)) * MAX_ROTATION;
            tile.style.transform = `perspective(1000px) translateZ(${HOVER_TRANSLATE_Z}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
        });
        tile.addEventListener('mouseleave', () => {
            tile.classList.remove('hovering');
            tile.style.transform = 'perspective(1000px) translateZ(0) rotateX(0) rotateY(0)';
            setTimeout(() => { tile.style.zIndex = '1'; }, 150);
        });
    });
}

function initTooltips() {
    const tooltipEl = document.getElementById('tileTooltip');
    const letterEl = tooltipEl.querySelector('.tooltip-letter');
    const valueEl = tooltipEl.querySelector('.tooltip-value');
    const infoEl = tooltipEl.querySelector('.tooltip-info');
    const tileEl = tooltipEl.querySelector('.tooltip-tile');
    let timer;

    const show = (tile) => {
        const t = tilesOnBoard()[parseInt(tile.dataset.index, 10)];
        if (!t) return;
        letterEl.textContent = t.letter === 'Q' ? 'Qu' : t.letter === '_' ? '?' : t.letter;
        valueEl.textContent = t.value;
        let html = `Base Value: <span class="tooltip-value-color">${t.value}</span>`;
        if (t.mult > 0) html += `\n<span class="tooltip-value-color">+${t.mult}</span> (Booster)`;
        if (t.bonus > 0) html += `\n<span class="tooltip-value-color">+${t.bonus}</span> (Earned)`;
        if (t.mult_mult > 1) html += `\n<span class="tooltip-mult-color">×${t.mult_mult}</span> Word Mult`;
        if (t.letter === '_') html += '\nBlank: plays as any letter';
        if (t.letter === 'Q') html += '\nPlays as QU';
        if (t.blotted) html += '\nBlotted: scores nothing';
        if (t.id === stage.forcedTileId) html += '\nStuck: always in your word';
        infoEl.innerHTML = html;
        tileEl.className = 'tooltip-tile';
        if (t.modifier === 'booster') tileEl.classList.add('enhanced-booster');
        const oldIcon = tileEl.querySelector('.mult-icon');
        if (oldIcon) oldIcon.remove();
        if (t.modifier === 'multiplier') {
            const icon = document.createElement('div');
            icon.className = 'mult-icon';
            icon.textContent = '×';
            tileEl.appendChild(icon);
        }
        const rect = tile.getBoundingClientRect();
        tooltipEl.style.left = `${Math.max(4, rect.left + rect.width / 2 - tooltipEl.offsetWidth / 2)}px`;
        tooltipEl.style.top = `${Math.max(4, rect.top - tooltipEl.offsetHeight - 10)}px`;
        tooltipEl.classList.add('visible');
    };
    const hide = () => { clearTimeout(timer); tooltipEl.classList.remove('visible'); };

    gridEl.addEventListener('touchstart', (e) => {
        const tile = e.target.closest('.tile');
        if (tile) timer = setTimeout(() => show(tile), 500);
    }, { passive: true });
    gridEl.addEventListener('touchend', hide);
    gridEl.addEventListener('touchmove', hide);
    gridEl.addEventListener('mouseover', (e) => {
        const tile = e.target.closest('.tile');
        if (!tile) return;
        clearTimeout(timer);
        timer = setTimeout(() => show(tile), 300);
    });
    gridEl.addEventListener('mouseout', hide);
}

function initBlobEffect() {
    const blob = document.getElementById('blob');
    if (!blob) return;
    document.body.onpointermove = event => {
        blob.animate({ left: `${event.clientX}px`, top: `${event.clientY}px` }, { duration: 3000, fill: 'forwards' });
    };
}

function initHowToPlayModal() {
    const overlay = document.getElementById('howToPlayModalOverlay');
    const gotItBtn = document.getElementById('howToPlayGotIt');
    const open = () => { overlay.style.display = 'flex'; gotItBtn.focus(); };
    gotItBtn.addEventListener('click', () => {
        overlay.style.display = 'none';
        localStorage.setItem('alphaBossPlayedBefore', 'true');
    });
    const helpBtn = document.getElementById('btnHelp');
    if (helpBtn) helpBtn.addEventListener('click', open);
    if (!localStorage.getItem('alphaBossPlayedBefore')) open();
}

// --- START -------------------------------------------------------------------

function bossIntro() {
    const ruleEl = document.getElementById('bossRule');
    const boss = bossById(stage.bossId);
    if (!boss) {
        if (ruleEl) ruleEl.hidden = true;
        updateBossDialog('start');
        return;
    }
    let rule = boss.description;
    if (stage.capital) rule = `Every word must start with ${stage.capital.letter}.`;
    if (ruleEl) {
        ruleEl.hidden = false;
        ruleEl.innerHTML = `<strong>${escapeHtml(boss.name)}</strong> ${escapeHtml(rule)}`;
    }
    bossDialogLineEl.textContent = `I am ${boss.name}. ${rule}`;
    document.querySelector('.boss-portrait').dataset.boss = boss.id;
}

async function init() {
    run = requireScreen('stage');
    if (!run) return;
    if (STAGES[run.stageIndex].kind !== 'play') { goToScreen(run, 'map'); return; }
    if (!run.stage || run.stage.key !== stageKey(run)) {
        run.stage = startStage(run);
        saveRun(run);
    }
    stage = run.stage;
    resetSelection();

    document.getElementById('roundValue').textContent = run.round;
    document.getElementById('stageIndicator').textContent = stageName(run.stageIndex, run.round);
    document.getElementById('modeBadge').textContent = run.mode === 'daily' ? `DAILY #${run.dailyNumber}` : 'FREE PLAY';

    initOptionsModal();
    initBlobEffect();
    initGooglyEyes();
    initTooltips();
    initHowToPlayModal();
    unlockAudioOnce();
    bossIntro();
    renderGlyphTray(run, { blockedIndex: stage.blockedGlyph });
    initGlyphInteractions(() => run, () => {
        renderGlyphTray(run, { blockedIndex: stage.blockedGlyph });
        afterSelectionChange();
        updateRoundUI();
    }, { canSell: () => !ui.busy && !stage.result });
    updateRoundUI();
    renderBoard('all');
    renderChips();

    document.getElementById('btnClear').addEventListener('click', clearSelection);
    refreshBtn.addEventListener('click', refreshBoard);
    playBtn.addEventListener('click', playWord);
    initBagModal(() => run, () => stage);
    gridEl.addEventListener('contextmenu', (e) => { e.preventDefault(); clearSelection(); });
    document.addEventListener('keydown', onKeyDown);

    setBusy(true); // nothing plays until the word list is in
    dict = await loadDictionaryWithUI();
    setBusy(false);
    initDevControls();
    afterSelectionChange();
}

init();
