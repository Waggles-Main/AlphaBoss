// Word Scramble event. The puzzle is fixed by the run's seed. The clock is a
// saved deadline, so leaving or reloading the page doesn't stop or reset it.
(() => {
    const TIME_SECONDS = 120;
    const HINT_THRESHOLD = 4; // bonus-word letters per revealed hint letter

    const run = requireScreen('scramble');
    if (!run) return;
    if (!run.event || run.event.key !== stageKey(run) || run.event.type !== 'scramble') {
        run.event = { key: stageKey(run), type: 'scramble', startedAt: Date.now() };
    }
    const ev = run.event;

    const byId = id => document.getElementById(id);
    const wordsGridEl = byId('wordsGrid');
    const inputTilesEl = byId('inputTiles');
    const letterPoolEl = byId('letterPool');
    const timerEl = byId('timer');

    let dict = null;
    let puzzle = null;
    let letters = [];       // display order; SHUFFLE changes it
    let input = [];         // [{ letter, poolIndex }]
    let active = false;
    let settled = false;
    let tickTimer = null;
    let dragStartIndex;

    function rewardFor(found, total) {
        if (found >= total) return SCRAMBLE_REWARD_ALL;
        return found * SCRAMBLE_REWARD_PER_WORD;
    }

    function renderWordGrid(showAll = false) {
        wordsGridEl.innerHTML = '';
        puzzle.words.forEach(word => {
            const row = document.createElement('div');
            row.className = 'word-row';
            row.dataset.word = word;
            const found = ev.found.includes(word);
            row.setAttribute('aria-label', found || showAll ? word : `${word.length} letters, not found`);
            for (let i = 0; i < word.length; i++) {
                const box = document.createElement('div');
                box.className = 'letter-box';
                const hinted = ev.hints.some(h => h.word === word && h.index === i);
                if (found || hinted || showAll) box.textContent = word[i];
                if (found) box.classList.add('revealed');
                else if (showAll) box.classList.add('missed');
                row.appendChild(box);
            }
            wordsGridEl.appendChild(row);
        });
    }

    function renderLetterPool() {
        letterPoolEl.innerHTML = '';
        letters.forEach((letter, index) => {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'pool-tile';
            tile.textContent = letter;
            tile.dataset.index = index;
            if (input.some(i => i.poolIndex === index)) tile.classList.add('used');
            tile.addEventListener('click', () => pick(index));
            letterPoolEl.appendChild(tile);
        });
    }

    function renderInput() {
        inputTilesEl.innerHTML = '';
        input.forEach((item, index) => {
            const tile = document.createElement('div');
            tile.className = 'input-tile';
            tile.textContent = item.letter;
            tile.dataset.index = index;
            tile.setAttribute('role', 'button');
            tile.setAttribute('aria-label', `Remove ${item.letter}`);
            tile.setAttribute('draggable', 'true');
            tile.addEventListener('click', () => {
                if (!active) return;
                input.splice(index, 1);
                playSound('tileClick', { rate: 0.86 });
                hapticTap(5);
                renderInput();
                renderLetterPool();
            });
            tile.addEventListener('dragstart', e => { dragStartIndex = index; setTimeout(() => e.target.classList.add('dragging'), 0); });
            tile.addEventListener('dragend', e => e.target.classList.remove('dragging'));
            tile.addEventListener('dragover', e => e.preventDefault());
            tile.addEventListener('drop', () => {
                const moved = input.splice(dragStartIndex, 1)[0];
                input.splice(index, 0, moved);
                renderInput();
            });
            inputTilesEl.appendChild(tile);
        });
    }

    function updateCounts() {
        byId('wordsFoundCount').textContent = `${ev.found.length} / ${puzzle.words.length}`;
        byId('bonusWordsCount').textContent = ev.bonus.length;
        byId('hintBar').querySelectorAll('.hint-segment').forEach((s, i) => s.classList.toggle('filled', i < ev.hintProgress));
        const dev = byId('devScoreDetails');
        if (dev) dev.textContent = `Main: ${puzzle.main}\nWords: ${puzzle.words.join(', ')}`;
    }

    function pick(index) {
        if (!active || input.some(i => i.poolIndex === index)) return;
        input.push({ letter: letters[index], poolIndex: index });
        playSound('tileClick', { rate: 1 + (input.length - 1) * 0.06 });
        hapticTap(6);
        renderInput();
        renderLetterPool();
    }

    function clearInput() {
        input = [];
        renderInput();
        renderLetterPool();
    }

    function submit() {
        if (!active) return;
        if (input.length < 3) { if (input.length) toast('3 letters or more'); return; }
        const word = input.map(i => i.letter).join('');
        if (puzzle.words.includes(word)) {
            if (ev.found.includes(word)) { toast('Already found!'); playSound('error'); }
            else {
                ev.found.push(word);
                playSound('success');
                hapticTap(14);
                if (ev.found.length === puzzle.words.length) { clearInput(); finish(); return; }
            }
        } else if (dict.set.has(word)) {
            if (ev.bonus.includes(word)) { toast('Bonus word already used!'); playSound('error'); }
            else {
                ev.bonus.push(word);
                ev.hintProgress += word.length;
                while (ev.hintProgress >= HINT_THRESHOLD) { ev.hintProgress -= HINT_THRESHOLD; revealHint(); }
                playSound('success');
                hapticTap(10);
                toast('BONUS WORD!', true);
            }
        } else {
            toast('Not a valid word!');
            playSound('error');
            hapticTap(18);
        }
        saveRun(run);
        clearInput();
        renderWordGrid();
        updateCounts();
    }

    function revealHint() {
        const open = [];
        puzzle.words.forEach(word => {
            if (ev.found.includes(word)) return;
            for (let i = 0; i < word.length; i++) {
                if (!ev.hints.some(h => h.word === word && h.index === i)) open.push({ word, index: i });
            }
        });
        if (!open.length) return;
        const rng = makeRng(run.seed, 'scramble-hint', ev.key, ev.hints.length);
        ev.hints.push(open[Math.floor(rng() * open.length)]);
    }

    function tick() {
        const left = Math.max(0, Math.ceil((ev.deadline - Date.now()) / 1000));
        timerEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        timerEl.classList.toggle('low', left <= 15);
        if (left <= 0) finish();
    }

    function finish() {
        if (settled) return;
        settled = true;
        active = false;
        clearInterval(tickTimer);
        const total = puzzle.words.length;
        const found = ev.found.length;
        const reward = rewardFor(found, total);
        const missed = puzzle.words.filter(w => !ev.found.includes(w));
        const timeLeft = timerEl.textContent;
        renderWordGrid(true);
        settleEvent(run, 'scramble', found >= total ? 'win' : 'loss', reward);
        run.history[run.history.length - 1].detail = { found, total };
        saveRun(run); // settled before anything is shown
        playSound(found ? 'success' : 'error');

        const title = byId('resultTitle');
        if (found >= total) {
            title.textContent = 'ALL SIX!';
            title.className = 'success';
            byId('resultMessage').innerHTML = `Found every word with ${escapeHtml(timeLeft)} left.<br><span class="reward-text">+$${reward}</span>`;
        } else {
            title.textContent = found ? (Date.now() < ev.deadline ? 'CASHED OUT' : 'TIME!') : 'NO WORDS';
            title.className = found ? 'success' : 'fail';
            byId('resultMessage').innerHTML = `You found ${found} of ${total}.<br>Missed: ${escapeHtml(missed.join(', '))}<br><span class="reward-text">+$${reward}</span>`;
        }
        byId('resultModalOverlay').style.display = 'flex';
        byId('backToMenuBtn').focus();
    }

    function toast(message, good = false) {
        const t = document.createElement('div');
        t.className = good ? 'error-toast success-toast' : 'error-toast';
        t.textContent = message;
        byId('error-container').appendChild(t);
        setTimeout(() => t.remove(), good ? 1500 : 2000);
    }

    byId('shuffleBtn').addEventListener('click', () => {
        if (!active) return;
        playSound('button');
        hapticTap(8);
        input = [];
        letters = shuffleArray(letters.slice());
        renderInput();
        renderLetterPool();
    });
    byId('clearBtn').addEventListener('click', () => { if (active) clearInput(); });
    byId('submitBtn').addEventListener('click', submit);
    byId('giveUpBtn').addEventListener('click', () => {
        if (active && confirm(`End now and take $${rewardFor(ev.found.length, puzzle.words.length)}?`)) finish();
    });
    byId('backToMenuBtn').addEventListener('click', () => { location.href = PAGE_FOR_SCREEN.map; });

    document.addEventListener('keydown', (e) => {
        if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Enter') { e.preventDefault(); submit(); return; }
        if (e.key === 'Backspace') { input.pop(); renderInput(); renderLetterPool(); return; }
        if (e.key === 'Escape') { clearInput(); return; }
        if (e.key === ' ') { e.preventDefault(); byId('shuffleBtn').click(); return; }
        if (!/^[a-zA-Z]$/.test(e.key)) return;
        const letter = e.key.toUpperCase();
        const index = letters.findIndex((l, i) => l === letter && !input.some(x => x.poolIndex === i));
        if (index >= 0) pick(index);
    });

    function initDev() {
        if (!initDevPanelVisibility()) return;
        byId('devMinimizeBtn').addEventListener('click', () => byId('devPanel').classList.toggle('minimized'));
        byId('devWin').addEventListener('click', () => {
            if (!active) return;
            run.devUsed = true;
            ev.found = puzzle.words.slice();
            finish();
        });
        byId('devLose').addEventListener('click', () => {
            if (!active) return;
            run.devUsed = true;
            finish();
        });
    }

    unlockAudioOnce();
    loadDictionaryWithUI().then(d => {
        dict = d;
        puzzle = scramblePuzzle(run, dict, 6);
        if (!puzzle) {
            settleEvent(run, 'scramble', 'skip', 0);
            goToScreen(run, 'map');
            return;
        }
        ev.found = ev.found || [];
        ev.bonus = ev.bonus || [];
        ev.hints = ev.hints || [];
        ev.hintProgress = ev.hintProgress || 0;
        if (!ev.deadline) ev.deadline = Date.now() + TIME_SECONDS * 1000;
        saveRun(run);
        letters = puzzle.letters.slice();
        initDev();
        renderWordGrid();
        renderLetterPool();
        renderInput();
        updateCounts();
        active = true;
        tick();
        if (active) tickTimer = setInterval(tick, 250);
    });
})();
