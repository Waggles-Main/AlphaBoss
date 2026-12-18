// Wordle event. The answer is a common word fixed by the run's seed; guesses
// are checked against the full word list and saved after each one.
(() => {
    const WORD_LENGTH = 5;
    const MAX_GUESSES = 6;

    const run = requireScreen('wordle');
    if (!run) return;
    if (!run.event || run.event.key !== stageKey(run) || run.event.type !== 'wordle') {
        run.event = { key: stageKey(run), type: 'wordle', startedAt: Date.now() };
    }
    const ev = run.event;
    ev.guesses = ev.guesses || [];
    const solution = wordleAnswer(run);
    let currentGuess = '';
    let active = false;
    let dict = null;

    const gridContainer = document.getElementById('grid-container');
    const keyboardContainer = document.getElementById('keyboard-container');
    const resultModal = document.getElementById('resultModalOverlay');

    document.getElementById('moneyDisplay').textContent = formatMoney(run.money);

    function rewardFor(guessCount, won) { return won ? WORDLE_REWARDS[guessCount] || 0 : 0; }

    function score(guess) {
        const sol = solution.split('');
        const statuses = Array(WORD_LENGTH).fill('absent');
        for (let j = 0; j < WORD_LENGTH; j++) {
            if (guess[j] === sol[j]) { statuses[j] = 'correct'; sol[j] = null; }
        }
        for (let j = 0; j < WORD_LENGTH; j++) {
            if (statuses[j] === 'correct') continue;
            const at = sol.indexOf(guess[j]);
            if (at >= 0) { statuses[j] = 'present'; sol[at] = null; }
        }
        return statuses;
    }

    function renderGrid() {
        gridContainer.innerHTML = '';
        for (let i = 0; i < MAX_GUESSES; i++) {
            const rowContainer = document.createElement('div');
            rowContainer.className = 'wordle-row-container';
            const row = document.createElement('div');
            row.className = 'wordle-row';
            row.setAttribute('role', 'group');
            for (let j = 0; j < WORD_LENGTH; j++) {
                const tile = document.createElement('div');
                tile.className = 'wordle-tile';
                row.appendChild(tile);
            }
            const rewardLabel = document.createElement('div');
            rewardLabel.className = 'wordle-reward-label';
            rewardLabel.textContent = `+$${WORDLE_REWARDS[i + 1]}`;
            rowContainer.append(row, rewardLabel);
            gridContainer.appendChild(rowContainer);
        }
    }

    function renderKeyboard() {
        keyboardContainer.innerHTML = '';
        ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].forEach((row, rowIndex) => {
            const keyRow = document.createElement('div');
            keyRow.className = 'keyboard-row';
            if (rowIndex === 2) keyRow.appendChild(createKey('ENTER', 'enter'));
            for (const letter of row) keyRow.appendChild(createKey(letter, letter.toLowerCase()));
            if (rowIndex === 2) keyRow.appendChild(createKey('⌫', 'backspace', 'Backspace'));
            keyboardContainer.appendChild(keyRow);
        });
    }

    function createKey(label, id, aria) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'key';
        button.textContent = label;
        button.dataset.key = id;
        if (aria) button.setAttribute('aria-label', aria);
        button.addEventListener('click', () => handleKey(id));
        return button;
    }

    function updateKeyboard(letter, status) {
        const key = keyboardContainer.querySelector(`[data-key="${letter.toLowerCase()}"]`);
        if (!key) return;
        if (key.classList.contains('correct')) return;
        if (status === 'correct') { key.classList.remove('present', 'absent'); key.classList.add('correct'); }
        else if (status === 'present') { key.classList.remove('absent'); key.classList.add('present'); }
        else if (!key.classList.contains('present')) key.classList.add('absent');
    }

    function updateGrid() {
        const rowContainers = gridContainer.querySelectorAll('.wordle-row-container');
        for (let i = 0; i < MAX_GUESSES; i++) {
            const row = rowContainers[i].querySelector('.wordle-row');
            const rewardLabel = rowContainers[i].querySelector('.wordle-reward-label');
            const tiles = row.querySelectorAll('.wordle-tile');
            if (rewardLabel) rewardLabel.classList.toggle('passed-row', i < ev.guesses.length);
            if (i < ev.guesses.length) {
                const guess = ev.guesses[i];
                const statuses = score(guess);
                for (let j = 0; j < WORD_LENGTH; j++) {
                    tiles[j].textContent = guess[j];
                    tiles[j].className = `wordle-tile filled ${statuses[j]}`;
                    updateKeyboard(guess[j], statuses[j]);
                }
                row.setAttribute('aria-label', `${guess}: ${statuses.join(', ')}`);
            } else if (i === ev.guesses.length) {
                for (let j = 0; j < WORD_LENGTH; j++) {
                    tiles[j].textContent = currentGuess[j] || '';
                    tiles[j].classList.toggle('filled', !!currentGuess[j]);
                }
            }
        }
    }

    function handleKey(key) {
        if (!active) return;
        if (key === 'enter') {
            submitGuess();
            return;
        }
        if (key === 'backspace') {
            if (currentGuess.length) {
                currentGuess = currentGuess.slice(0, -1);
                playSound('tileClick', { rate: 0.86 });
                hapticTap(5);
            }
        } else if (/^[a-z]$/.test(key) && currentGuess.length < WORD_LENGTH) {
            currentGuess += key.toUpperCase();
            playSound('tileClick', { rate: 1 + (currentGuess.length - 1) * 0.05 });
            hapticTap(6);
        }
        updateGrid();
    }

    function submitGuess() {
        if (currentGuess.length !== WORD_LENGTH) { showErrorToast('Not enough letters'); return; }
        if (!dict.set.has(currentGuess)) { showErrorToast('Not in word list'); playSound('error'); hapticTap(18); return; }
        ev.guesses.push(currentGuess);
        currentGuess = '';
        saveRun(run);
        updateGrid();
        const last = ev.guesses[ev.guesses.length - 1];
        if (last === solution) endGame(true);
        else if (ev.guesses.length >= MAX_GUESSES) endGame(false);
        else playSound('button');
    }

    function endGame(won) {
        active = false;
        const count = ev.guesses.length;
        const reward = rewardFor(count, won);
        settleEvent(run, 'wordle', won ? 'win' : 'loss', reward);
        run.history[run.history.length - 1].detail = { guesses: count };
        saveRun(run); // settled before anything is shown: a reload can't replay it
        playSound(won ? 'success' : 'error');

        const title = document.getElementById('resultTitle');
        title.textContent = won ? (count <= 2 ? 'GENIUS!' : count <= 4 ? 'NICE!' : 'PHEW!') : 'NOT THIS TIME';
        title.className = won ? 'success' : 'fail';
        document.getElementById('resultMessage').textContent = `The word was ${solution}.`;
        document.getElementById('statGuesses').textContent = won ? `${count}/6` : 'X/6';
        const moneyEl = document.getElementById('statMoney');
        moneyEl.textContent = `+$${reward}`;
        moneyEl.style.color = reward > 0 ? '#79ebb4' : 'var(--muted)';
        document.getElementById('moneyDisplay').textContent = formatMoney(run.money);
        setTimeout(() => {
            resultModal.style.display = 'flex';
            document.getElementById('continueBtn').focus();
        }, 600);
    }

    document.getElementById('continueBtn').addEventListener('click', () => { location.href = PAGE_FOR_SCREEN.map; });

    function showErrorToast(message) {
        const container = document.getElementById('error-container');
        const toast = document.createElement('div');
        toast.className = 'error-toast';
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 2000);
        const row = gridContainer.querySelectorAll('.wordle-row')[ev.guesses.length];
        if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
    }

    function initDev() {
        if (!initDevPanelVisibility()) return;
        document.getElementById('devScoreDetails').textContent = `Answer: ${solution}`;
        document.getElementById('devMinimizeBtn').addEventListener('click', () => document.getElementById('devPanel').classList.toggle('minimized'));
        document.getElementById('devWin').addEventListener('click', () => {
            if (!active) return;
            run.devUsed = true;
            currentGuess = solution;
            submitGuess();
        });
        document.getElementById('devLose').addEventListener('click', () => {
            if (!active) return;
            run.devUsed = true;
            endGame(false);
        });
    }

    window.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Enter') { e.preventDefault(); handleKey('enter'); }
        else if (e.key === 'Backspace') handleKey('backspace');
        else if (/^[a-zA-Z]$/.test(e.key)) handleKey(e.key.toLowerCase());
    });

    renderGrid();
    renderKeyboard();
    updateGrid();
    unlockAudioOnce();
    saveRun(run);

    loadDictionaryWithUI().then(d => {
        dict = d;
        initDev();
        const won = ev.guesses.includes(solution);
        if (won || ev.guesses.length >= MAX_GUESSES) endGame(won); // finished before a reload
        else active = true;
    });
})();
