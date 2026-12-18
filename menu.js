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

    // --- DAILY & STREAK BANNER -----------------------------------------------
    const daily = loadRun('daily');
    const number = dailyNumber(today);
    const dailyBtn = byId('dailyBtn');
    const dailyBadge = byId('dailyBadge');
    const streakBanner = byId('dailyStreakBanner');
    const oldBtn = byId('finishOldDailyBtn');
    const oldDaily = daily && daily.date !== today && daily.status === 'active' ? daily : null;
    const allRecords = loadDailyRecords();
    const record = allRecords[today];
    const stats = dailyStats(allRecords, today);
    const dateLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    if (streakBanner) {
        if (stats.currentStreak >= 2) {
            streakBanner.textContent = `🔥 ${stats.currentStreak} DAY STREAK · ${stats.winPct}% WIN RATE`;
            streakBanner.hidden = false;
        } else if (stats.played > 0) {
            streakBanner.textContent = `✦ ${stats.played} ${stats.played === 1 ? 'DAILY' : 'DAILIES'} PLAYED · ${ dateLabel.toUpperCase() }`;
            streakBanner.hidden = false;
        } else {
            streakBanner.textContent = `✦ DAILY #${number} · ${dateLabel.toUpperCase()}`;
            streakBanner.hidden = false;
        }
    }

    if (daily && daily.date === today) {
        if (daily.status === 'active') {
            if (dailyBadge) dailyBadge.textContent = 'IN PROGRESS';
            byId('dailyMain').textContent = `CONTINUE DAILY #${number}`;
            byId('dailySub').textContent = stageLabel(daily);
        } else {
            if (dailyBadge) dailyBadge.textContent = daily.status === 'won' ? '🏆 VICTORY' : 'COMPLETED';
            byId('dailyMain').textContent = `DAILY #${number} DONE`;
            byId('dailySub').textContent = daily.status === 'won' ? 'You won! View recap & share' : `Out in round ${runSummary(daily).round} · View recap`;
            dailyBtn.classList.add('done');
        }
        dailyBtn.addEventListener('click', () => go(daily));
    } else if (record) {
        // Finished today on this device, but the save is gone (cleared storage).
        if (dailyBadge) dailyBadge.textContent = 'COMPLETED';
        byId('dailyMain').textContent = `DAILY #${number} DONE`;
        byId('dailySub').textContent = 'Come back tomorrow';
        dailyBtn.classList.add('done');
        dailyBtn.addEventListener('click', () => byId('statsBtn').click());
    } else {
        if (dailyBadge) dailyBadge.textContent = `TODAY · ${dateLabel.toUpperCase()}`;
        byId('dailyMain').textContent = `PLAY DAILY #${number}`;
        byId('dailySub').textContent = 'Same seeded run for everyone today';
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
            [s.played, 'Played'], [`${s.winPct}%`, 'Win %'], [s.currentStreak, 'Streak'], [s.maxStreak, 'Best'],
        ].map(([v, l]) => `<div class="stat"><div class="stat-num">${v}</div><div class="stat-label">${l}</div></div>`).join('');
        const rows = [1, 2, 3, 4, 5, 6, 7, 8].map(r => ({ label: String(r), count: s.distribution[r] || 0 }));
        rows.push({ label: '🏆', count: s.distribution.won || 0, won: true });
        const max = Math.max(1, ...rows.map(r => r.count));
        const todays = records[today] && !records[today].dev ? records[today] : null;
        const todayLabel = todays ? (todays.result === 'won' ? '🏆' : String(todays.round)) : null;
        byId('statDist').innerHTML = rows.map(r => `
            <div class="dist-row">
                <span class="dist-label">${r.label}</span>
                <span class="dist-bar${r.label === todayLabel ? ' today' : ''}" style="width:${Math.max(9, Math.round((r.count / max) * 100))}%">${r.count}</span>
            </div>`).join('');
        byId('statsNote').textContent = s.played
            ? 'Bars show the round each daily ended in. 🏆 means you passed Round 8\'s Final Exam.'
            : 'Play today\'s Daily to start tracking your streak and round distribution.';
    }

    if (sessionStorage.getItem('alphaBossSaveCleared')) {
        sessionStorage.removeItem('alphaBossSaveCleared');
        showToast('AN OLD SAVE COULDN\'T BE READ AND WAS CLEARED', 'error');
    }
})();
