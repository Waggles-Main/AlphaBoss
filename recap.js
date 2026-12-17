// The recap: how the run went, graded word by word against AlphaBot.
(() => {
    const run = requireScreen('recap');
    if (!run) return;
    recordFinishedRun(run); // in case the run ended on another page without reaching saveRun
    const byId = id => document.getElementById(id);
    const s = runSummary(run);
    const today = dateKey();
    const stageName = (round, stageIndex) => (isFinalExam(round, stageIndex) ? 'Final Exam' : STAGES[stageIndex].label);

    // --- HEADLINE ------------------------------------------------------------
    byId('kicker').textContent = run.mode === 'daily'
        ? `ALPHABOSS DAILY #${run.dailyNumber} · ${new Date(`${run.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
        : 'ALPHABOSS · FREE PLAY';
    const last = run.history.filter(h => h.kind === 'play').at(-1);
    if (run.status === 'won') {
        byId('headline').textContent = 'YOU PASSED THE FINAL EXAM';
        const boss = bossById(run.bosses[FINAL_ROUND]);
        byId('subline').textContent = boss ? `${boss.name} didn't stand a chance.` : 'All 8 rounds.';
        document.body.classList.add('won');
    } else if (run.forfeited) {
        byId('headline').textContent = `ENDED IN ROUND ${run.round}`;
        byId('subline').textContent = 'Left unfinished when the next daily started.';
    } else {
        byId('headline').textContent = `OUT IN ROUND ${s.round}`;
        const boss = last && last.bossId ? bossById(last.bossId) : null;
        byId('subline').textContent = last
            ? `${stageName(last.round, last.stageIndex)}: ${formatNumber(last.score)} of ${formatNumber(last.target)}${boss ? `, against ${boss.name}` : ''}.`
            : '';
    }
    byId('numScore').textContent = formatNumber(s.totalScore);
    byId('numStages').textContent = `${s.stagesCleared}/24`;
    byId('numWords').textContent = s.wordsPlayed;
    if (run.devUsed) byId('kicker').textContent += ' · DEV TOOLS USED';

    // --- EMOJI GRID & SHARE --------------------------------------------------
    byId('emojiGrid').textContent = runGrid(run).map(r => `${r.round} ${r.cells.join('')}`).join('\n') || '(no stages played)';
    const shareUrl = new URL('./', location.href).href;
    const text = shareText(run, shareUrl);
    byId('shareBtn').addEventListener('click', async () => {
        const note = byId('shareNote');
        const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        if (mobile && navigator.share) {
            try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
        }
        try {
            await navigator.clipboard.writeText(text);
            note.textContent = 'Copied to your clipboard.';
        } catch (e) {
            const area = document.createElement('textarea');
            area.value = text;
            area.className = 'share-fallback';
            area.setAttribute('aria-label', 'Your result, ready to copy');
            byId('shareBtn').after(area);
            area.select();
            note.textContent = 'Copy the text above.';
        }
    });

    // --- RATINGS -------------------------------------------------------------
    const records = Object.values(loadDailyRecords()).filter(r => !r.dev && r.date !== run.date);
    const avg = key => {
        const vals = records.map(r => r[key]).filter(v => typeof v === 'number');
        return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    };
    const ratings = [
        { label: 'SKILL', value: s.skill, avg: avg('skill'), max: 100, hint: 'Share of each board\'s words you beat' },
        { label: 'LUCK', value: s.luck, avg: avg('luck'), max: 100, hint: 'How good your boards were' },
        { label: 'BEST WORDS', value: s.perfectWords, of: s.wordsPlayed, hint: 'Words AlphaBot couldn\'t beat' },
    ];
    byId('ratings').innerHTML = ratings.map(r => {
        if (r.value === null || r.value === undefined) return '';
        if (r.of !== undefined) {
            return `<div class="rating"><div class="rating-label">${r.label}</div><div class="rating-val">${r.value}<span class="rating-of">/${r.of}</span></div><div class="rating-hint">${r.hint}</div></div>`;
        }
        const avgBar = r.avg === null ? '' : `<div class="bar avg" style="width:${r.avg}%"><span>Your avg ${r.avg}</span></div>`;
        return `<div class="rating"><div class="rating-label">${r.label}</div><div class="rating-val">${r.value}</div>
            <div class="bars"><div class="bar you" style="width:${Math.max(4, r.value)}%"><span>This run</span></div>${avgBar}</div>
            <div class="rating-hint">${r.hint}</div></div>`;
    }).join('');
    byId('ratingsNote').textContent = run.mode === 'daily'
        ? (records.length ? 'Averages are from your other dailies on this device.' : 'Play more dailies to see your averages here.')
        : '';

    // --- YOU vs ALPHABOT -----------------------------------------------------
    const compare = [];
    if (s.bestWord) compare.push({ who: 'YOUR BEST WORD', word: s.bestWord.word, score: s.bestWord.score });
    if (s.botBestWord) compare.push({ who: 'ALPHABOT\'S BEST', word: s.botBestWord.word, score: s.botBestWord.score, bot: true });
    byId('compare').innerHTML = compare.map(c => `
        <div class="cmp${c.bot ? ' bot' : ''}">
            <div class="cmp-who">${c.who}</div>
            <div class="cmp-word">${escapeHtml(c.word)}</div>
            <div class="cmp-score">${formatNumber(c.score)}</div>
        </div>`).join('') || '<p class="fine">No words played.</p>';

    // --- WORD BY WORD --------------------------------------------------------
    const table = byId('wordTable');
    let lastKey = null;
    run.words.forEach(w => {
        const key = `${w.round}-${w.stageIndex}`;
        if (key !== lastKey) {
            lastKey = key;
            const h = run.history.find(x => x.round === w.round && x.stageIndex === w.stageIndex && x.kind === 'play');
            const boss = h && h.bossId ? bossById(h.bossId) : null;
            const result = h ? (h.result === 'win' ? '✓' : '✗') : '';
            table.insertAdjacentHTML('beforeend', `<div class="stage-head">R${w.round} · ${stageName(w.round, w.stageIndex).toUpperCase()}${boss ? ` · ${escapeHtml(boss.name.toUpperCase())}` : ''} <span class="stage-result">${result}</span></div>`);
        }
        const perfect = w.rank === 1;
        const pct = typeof w.pct === 'number' ? w.pct : null;
        table.insertAdjacentHTML('beforeend', `
            <div class="word-row${perfect ? ' perfect' : ''}">
                <div class="w-you"><span class="w-word">${escapeHtml(w.word)}</span><span class="w-score">${formatNumber(w.score)}</span></div>
                <div class="w-stats">
                    ${pct !== null ? `<span class="pill skill" title="Skill">${pct}</span>` : ''}
                    ${typeof w.luck === 'number' ? `<span class="pill luck" title="Luck">${w.luck}</span>` : ''}
                </div>
                <div class="w-bot">${perfect ? '<span class="star">★ BEST ON THE BOARD</span>' : w.best ? `<span class="bot-label">AlphaBot</span> ${escapeHtml(w.best)} <span class="w-score">${formatNumber(w.bestScore)}</span>` : ''}</div>
            </div>`);
    });
    if (!run.words.length) table.innerHTML = '<p class="fine">No words played.</p>';

    // --- DAILY STATS ---------------------------------------------------------
    if (run.mode === 'daily') {
        const all = loadDailyRecords();
        const st = dailyStats(all, today);
        byId('statsCard').hidden = false;
        byId('statNumbers').innerHTML = [[st.played, 'Played'], [st.winPct, 'Win %'], [st.currentStreak, 'Day Streak'], [st.maxStreak, 'Best Streak']]
            .map(([v, l]) => `<div class="stat"><div class="stat-num">${v}</div><div class="stat-label">${l}</div></div>`).join('');
        const rows = [1, 2, 3, 4, 5, 6, 7, 8].map(r => ({ label: String(r), count: st.distribution[r] || 0 }));
        rows.push({ label: '🏆', count: st.distribution.won || 0 });
        const max = Math.max(1, ...rows.map(r => r.count));
        const mine = run.status === 'won' ? '🏆' : String(s.round);
        byId('statDist').innerHTML = rows.map(r => `
            <div class="dist-row"><span class="dist-label">${r.label}</span>
            <span class="dist-bar${r.label === mine && !run.devUsed ? ' today' : ''}" style="width:${Math.max(8, Math.round((r.count / max) * 100))}%">${r.count}</span></div>`).join('');
    }

    // --- NEXT ----------------------------------------------------------------
    const nextEl = byId('nextDaily');
    const tick = () => {
        const ms = msUntilNextDay();
        const h = Math.floor(ms / 3600000);
        const m = Math.floor((ms % 3600000) / 60000);
        const sec = Math.floor((ms % 60000) / 1000);
        nextEl.textContent = `NEXT DAILY IN ${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    };
    tick();
    setInterval(tick, 1000);

    byId('newFreeBtn').addEventListener('click', () => {
        const free = loadRun('free');
        if (free && free.status === 'active' && run.mode !== 'free' && !confirm('You have a free run in progress. Abandon it and start a new one?')) return;
        const fresh = createRun({ mode: 'free' });
        setActiveSlot('free');
        saveRun(fresh);
        location.href = PAGE_FOR_SCREEN.map;
    });
})();
