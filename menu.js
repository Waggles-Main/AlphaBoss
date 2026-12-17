// Title screen: the daily, free play, stats, how to play, options.
(() => {
    const today = dateKey();
    const byId = id => document.getElementById(id);
    isDevMode(); // ?dev=1 on the menu turns dev tools on for this tab

    function stageLabel(run) {
        const info = STAGES[run.stageIndex];
        const name = isFinalExam(run.round, run.stageIndex) ? 'Final Exam' : info.label;
        return `Round ${run.round} · ${name}`;
    }

    function go(run) {
        setActiveSlot(run.mode === 'daily' ? 'daily' : 'free');
        saveRun(run);
        location.href = PAGE_FOR_SCREEN[run.status === 'active' ? run.screen : 'recap'];
    }

    /** End an unfinished daily from an earlier day. It counts as played, and lost. */
    function forfeit(run) {
        run.status = 'lost';
        run.screen = 'recap';
        run.endedAt = Date.now();
        run.forfeited = true;
        if (run.stage) run.stage = { ...run.stage, result: 'lost' };
        saveRun(run);
    }

    // --- DAILY ---------------------------------------------------------------
    const daily = loadRun('daily');
    const number = dailyNumber(today);
    const dailyBtn = byId('dailyBtn');
    const oldBtn = byId('finishOldDailyBtn');
    const oldDaily = daily && daily.date !== today && daily.status === 'active' ? daily : null;
    const record = loadDailyRecords()[today];

    if (daily && daily.date === today) {
        if (daily.status === 'active') {
            byId('dailyMain').textContent = `CONTINUE DAILY #${number}`;
            byId('dailySub').textContent = stageLabel(daily);
        } else {
            byId('dailyMain').textContent = `DAILY #${number} DONE`;
            byId('dailySub').textContent = daily.status === 'won' ? 'You won! See your recap' : `Out in round ${runSummary(daily).round}. See your recap`;
            dailyBtn.classList.add('done');
        }
        dailyBtn.addEventListener('click', () => go(daily));
    } else if (record) {
        // Finished today on this device, but the save is gone (cleared storage).
        byId('dailyMain').textContent = `DAILY #${number} DONE`;
        byId('dailySub').textContent = 'Come back tomorrow';
        dailyBtn.classList.add('done');
        dailyBtn.addEventListener('click', () => byId('statsBtn').click());
    } else {
        byId('dailyMain').textContent = `PLAY DAILY #${number}`;
        byId('dailySub').textContent = 'Same run for everyone today';
        dailyBtn.addEventListener('click', () => {
            if (oldDaily && !confirm(`Daily #${oldDaily.dailyNumber} isn't finished. Starting today's ends it where it stands. Start Daily #${number}?`)) return;
            if (oldDaily) forfeit(oldDaily);
            go(createRun({ mode: 'daily', date: today }));
        });
    }
    if (oldDaily) {
        oldBtn.hidden = false;
        oldBtn.textContent = `FINISH DAILY #${oldDaily.dailyNumber} FIRST (${stageLabel(oldDaily).toUpperCase()})`;
        oldBtn.addEventListener('click', () => go(oldDaily));
    }

    // --- FREE PLAY -----------------------------------------------------------
    const free = loadRun('free');
    const freeActive = free && free.status === 'active';
    if (freeActive) {
        byId('freeMain').textContent = 'CONTINUE FREE PLAY';
        byId('freeSub').textContent = stageLabel(free);
        byId('newFreeBtn').hidden = false;
    }
    byId('freeBtn').addEventListener('click', () => go(freeActive ? free : createRun({ mode: 'free' })));
    byId('newFreeBtn').addEventListener('click', () => {
        if (!confirm('Abandon your free run and start a new one?')) return;
        go(createRun({ mode: 'free' }));
    });

    // --- NEXT DAILY COUNTDOWN ------------------------------------------------
    const nextEl = byId('nextDaily');
    function tick() {
        if (dateKey() !== today) { location.reload(); return; }
        const ms = msUntilNextDay();
        const h = Math.floor(ms / 3600000);
        const m = Math.floor((ms % 3600000) / 60000);
        const s = Math.floor((ms % 60000) / 1000);
        nextEl.textContent = `Next daily in ${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    tick();
    setInterval(tick, 1000);

    // --- MODALS --------------------------------------------------------------
    function openModal(id) {
        const el = byId(id);
        el.style.display = 'flex';
        const close = el.querySelector('[data-close], .btn-close');
        if (close) close.focus();
    }
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', e => { if (e.target === overlay || e.target.closest('[data-close]')) overlay.style.display = 'none'; });
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') document.querySelectorAll('.modal-overlay').forEach(o => { o.style.display = 'none'; });
    });

    byId('howBtn').addEventListener('click', () => openModal('howOverlay'));
    initOptionsModal('btnOptions');

    byId('statsBtn').addEventListener('click', () => {
        renderStats();
        openModal('statsOverlay');
    });

    function renderStats() {
        const records = loadDailyRecords();
        const s = dailyStats(records, today);
        byId('statNumbers').innerHTML = [
            [s.played, 'Played'], [s.winPct, 'Win %'], [s.currentStreak, 'Day Streak'], [s.maxStreak, 'Best Streak'],
        ].map(([v, l]) => `<div class="stat"><div class="stat-num">${v}</div><div class="stat-label">${l}</div></div>`).join('');
        const rows = [1, 2, 3, 4, 5, 6, 7, 8].map(r => ({ label: String(r), count: s.distribution[r] || 0 }));
        rows.push({ label: '🏆', count: s.distribution.won || 0, won: true });
        const max = Math.max(1, ...rows.map(r => r.count));
        const todays = records[today] && !records[today].dev ? records[today] : null;
        const todayLabel = todays ? (todays.result === 'won' ? '🏆' : String(todays.round)) : null;
        byId('statDist').innerHTML = rows.map(r => `
            <div class="dist-row">
                <span class="dist-label">${r.label}</span>
                <span class="dist-bar${r.label === todayLabel ? ' today' : ''}" style="width:${Math.max(8, Math.round((r.count / max) * 100))}%">${r.count}</span>
            </div>`).join('');
        byId('statsNote').textContent = s.played
            ? 'Bars count the round each daily ended in. 🏆 means you passed the Final Exam.'
            : 'Play the daily to start your stats. Free play doesn\'t count.';
    }

    if (sessionStorage.getItem('alphaBossSaveCleared')) {
        sessionStorage.removeItem('alphaBossSaveCleared');
        showToast('AN OLD SAVE COULDN\'T BE READ AND WAS CLEARED', 'error');
    }
})();
