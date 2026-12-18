// The map: this round's five stages. Only the current one can be entered.
(() => {
    const run = requireScreen('map');
    if (!run) return;
    const byId = id => document.getElementById(id);

    byId('roundNumber').textContent = run.round;
    byId('money').textContent = formatMoney(run.money);
    const badge = byId('modeBadge');
    badge.textContent = run.mode === 'daily' ? `DAILY #${run.dailyNumber}` : 'FREE PLAY';
    badge.classList.toggle('is-daily', run.mode === 'daily');

    byId('roundPips').innerHTML = Array.from({ length: FINAL_ROUND }, (_, i) =>
        `<span class="pip${i + 1 < run.round ? ' done' : i + 1 === run.round ? ' now' : ''}"></span>`).join('');

    // Render current glyph tray & bag summary for run continuity
    renderGlyphTray(run);
    document.querySelectorAll('#glyphSlots .glyph-slot').forEach(slot => {
        if (slot.classList.contains('filled')) {
            slot.title = slot.getAttribute('aria-label') || '';
        }
    });
    const bagSummaryEl = byId('mapBagSummary');
    if (bagSummaryEl) {
        const enhanced = run.masterTileSet.filter(t => t.modifier).length;
        bagSummaryEl.textContent = `${run.masterTileSet.length} tiles (${enhanced}★)`;
    }

    const cards = byId('stageCards');
    const resultFor = (stageIndex) => run.history.find(h => h.round === run.round && h.stageIndex === stageIndex);

    STAGES.forEach((info, i) => {
        const done = i < run.stageIndex;
        const current = i === run.stageIndex;
        const el = document.createElement(current ? 'button' : 'div');
        if (current) el.type = 'button';
        const past = resultFor(i);

        if (info.kind === 'event') {
            el.className = `event-card btn-purple${done ? ' completed' : ''}${current ? ' current' : ''}`;
            let sub = 'WORDLE OR WORD SCRAMBLE';
            if (past) sub = past.result === 'win' ? `✓ ${past.event.toUpperCase()} · +$${past.reward}` : past.result === 'skip' ? 'SKIPPED' : `${past.event.toUpperCase()} · +$${past.reward}`;
            el.innerHTML = `<span class="card-title">EVENT</span><span class="card-sub">${escapeHtml(sub)}</span>`;
        } else {
            const bossId = info.boss ? run.bosses[run.round] : null;
            const boss = bossById(bossId);
            const target = stageTarget(run.round, i, bossId);
            const reward = stageBaseReward(run.round, i);
            const name = isFinalExam(run.round, i) ? 'FINAL EXAM' : info.label.toUpperCase();
            el.className = `challenge-card ${info.key}-card${done ? ' completed' : ''}${current ? ' current' : ''}`;
            let bossHtml = '';
            if (boss) {
                const letter = capitalLetterFor(run, run.round);
                const rule = letter ? `Every word must start with ${letter}.` : boss.description;
                bossHtml = `
                <div class="boss-info">
                    <div class="boss-portrait" data-boss="${boss.id}" aria-hidden="true">${bossEmblemSvg(boss.id)}</div>
                    <div class="boss-details">
                        <span class="boss-name">${escapeHtml(boss.name)}</span>
                        <span class="boss-modifier">${escapeHtml(rule)}</span>
                    </div>
                </div>`;
            }
            const status = past ? `<div class="card-status">${past.result === 'win' ? `✓ PASSED · ${formatNumber(past.score)} PTS · +$${past.reward}` : 'FAILED'}</div>` : '';
            el.innerHTML = `
                <h2 class="card-title">${name}</h2>
                ${bossHtml}
                <div class="card-details">
                    <div class="detail-row">
                        <span class="detail-label">TARGET SCORE</span>
                        <span class="detail-value">${formatNumber(target)}</span>
                    </div>
                    <div class="detail-row">
                        <span class="detail-label">BASE REWARD</span>
                        <span class="detail-value money">+$${reward}</span>
                    </div>
                </div>
                ${status}`;
        }
        if (current) {
            el.insertAdjacentHTML('beforeend', `<div class="card-button btn-green"><span>${info.kind === 'event' ? 'CHOOSE EVENT →' : 'PLAY STAGE →'}</span></div>`);
            el.addEventListener('click', () => {
                playSound('button');
                hapticTap(10);
                goToScreen(run, info.kind === 'event' ? 'event' : 'stage');
            });
        } else if (!done) {
            el.classList.add('upcoming');
        }
        cards.appendChild(el);
    });

    const currentCard = cards.querySelector('.current');
    if (currentCard) {
        currentCard.scrollIntoView({ block: 'center' });
        currentCard.focus({ preventScroll: true });
    }
})();
