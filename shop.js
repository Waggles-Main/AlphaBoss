// The shop. Stock is rolled from the run's seed when the visit opens and saved,
// so reloading or closing a pack never changes what's for sale.
(() => {
    const run = requireScreen('shop');
    if (!run) return;
    const shop = openShop(run);
    saveRun(run);

    const byId = id => document.getElementById(id);
    const moneyEl = byId('shopMoney');
    const rerollBtn = byId('btnReroll');
    const itemOverlay = byId('itemOverlay');
    const packOverlay = byId('packOpenOverlay');
    let selected = null; // { kind, slot, id }

    const isFinalShop = run.round === FINAL_ROUND && run.stageIndex >= 3;
    const badge = byId('modeBadge');
    if (badge) {
        badge.textContent = run.mode === 'daily' ? `DAILY #${run.dailyNumber}` : 'FREE PLAY';
        badge.classList.toggle('is-daily', run.mode === 'daily');
    }
    byId('shopSub').textContent = `ROUND ${run.round} · NEXT: ${isFinalExam(run.round, run.stageIndex) ? 'FINAL EXAM' : STAGES[run.stageIndex].label.toUpperCase()}`;

    // --- WHAT'S FOR SALE -----------------------------------------------------

    function itemFor(kind, id) {
        if (kind === 'glyph') {
            const info = glyphInfo({ id, state: new GLYPH_MAP[id]().initialState() }, run);
            return { name: info.name, description: info.description, cost: info.purchaseCost, label: info.rarity.toUpperCase() + ' GLYPH', mark: glyphMark(id, info.name), rarity: info.rarity };
        }
        if (kind === 'upgrade') {
            const u = ALL_UPGRADES.find(x => x.id === id);
            return { name: u.name, description: u.description, cost: u.purchaseCost, label: 'PERMANENT UPGRADE', mark: '⇧' };
        }
        const b = ALL_GRAB_BAGS.find(x => x.id === id);
        return { name: b.name, description: b.description, cost: b.purchaseCost, label: 'GRAB BAG', mark: b.type === 'Glyph' ? '✦' : 'Aa' };
    }

    function blockReason(kind, slot, id) {
        if (shop.sold.includes(`${kind}:${slot}`)) return 'SOLD';
        const item = itemFor(kind, id);
        if (!canAfford(run, item.cost)) return `NEED $${item.cost}`;
        if (kind === 'glyph' && !canAddGlyph(run)) return 'NO FREE GLYPH SLOT';
        if (kind === 'bag' && ALL_GRAB_BAGS.find(b => b.id === id).lootTable.itemType === 'Glyph' && !canAddGlyph(run)) return 'NO FREE GLYPH SLOT';
        return null;
    }

    function renderSection(gridEl, kind, ids) {
        gridEl.innerHTML = '';
        if (!ids.length) {
            gridEl.innerHTML = '<p class="shop-empty">Nothing left to buy here.</p>';
            return;
        }
        ids.forEach((id, slot) => {
            const item = itemFor(kind, id);
            const sold = shop.sold.includes(`${kind}:${slot}`);
            const el = document.createElement('button');
            el.type = 'button';
            el.className = `shop-item${sold ? ' purchased' : ''}${item.rarity ? ` rarity-${item.rarity.toLowerCase()}` : ''}`;
            el.disabled = sold;
            el.setAttribute('aria-label', sold ? `${item.name}, sold` : `${item.name}, $${item.cost}. ${item.description}`);
            el.innerHTML = `
                <div class="item-name">${escapeHtml(item.name)}</div>
                <div class="item-graphic">${escapeHtml(item.mark)}</div>
                <div class="item-price">${sold ? 'SOLD' : `$${item.cost}`}</div>`;
            if (!sold) el.addEventListener('click', () => {
                playSound('tileClick', { rate: 1.05 });
                openItem(kind, slot, id);
            });
            gridEl.appendChild(el);
        });
    }

    function render() {
        moneyEl.textContent = formatMoney(run.money);
        renderSection(byId('items-grid'), 'glyph', shop.glyphs);
        renderSection(byId('upgrades-grid'), 'upgrade', shop.upgrades);
        renderSection(byId('grabbags-grid'), 'bag', shop.bags);
        const cost = rerollCost(run);
        rerollBtn.textContent = `↻ REROLL $${cost}`;
        rerollBtn.disabled = !canAfford(run, cost);
        renderGlyphTray(run);
    }

    // --- BUYING --------------------------------------------------------------

    function openItem(kind, slot, id) {
        const item = itemFor(kind, id);
        selected = { kind, slot, id };
        byId('itemMark').textContent = item.mark;
        byId('itemMark').dataset.rarity = item.rarity || '';
        byId('itemName').textContent = item.name;
        byId('itemKind').textContent = item.label;
        byId('itemDesc').innerHTML = colorizeTooltipText(escapeHtml(item.description));
        const reason = blockReason(kind, slot, id);
        const buy = byId('itemBuy');
        buy.disabled = !!reason;
        buy.textContent = reason || `BUY $${item.cost}`;
        let why = '';
        if (kind === 'glyph') why = `Sells back for $${new GLYPH_MAP[id]().sellPrice({})}.`;
        if (kind === 'upgrade') why = 'Lasts the rest of the run.';
        if (isFinalShop && kind === 'upgrade') why += ' Only the Final Exam is left.';
        byId('itemWhy').textContent = why;
        itemOverlay.style.display = 'flex';
        (buy.disabled ? byId('itemCancel') : buy).focus();
    }

    function closeItem() { itemOverlay.style.display = 'none'; selected = null; }

    function buySelected() {
        if (!selected) return;
        const { kind, slot, id } = selected;
        if (blockReason(kind, slot, id)) return;
        const item = itemFor(kind, id);
        addMoney(run, -item.cost);
        shop.sold.push(`${kind}:${slot}`);
        if (kind === 'glyph') addGlyph(run, id);
        if (kind === 'upgrade') {
            new UPGRADE_MAP[id]().onPurchase(run);
            run.upgrades[id] = true;
        }
        closeItem();
        hapticTap(12);
        if (kind === 'bag') {
            openPack(run, id, slot);
            saveRun(run);
            playSound('success');
            render();
            showPack();
            return;
        }
        saveRun(run);
        playSound('success');
        showToast(`${item.name.toUpperCase()} BOUGHT`, 'money');
        render();
    }

    // --- GRAB BAGS -----------------------------------------------------------

    function showPack() {
        const pack = shop.pack;
        if (!pack) return;
        const bag = ALL_GRAB_BAGS.find(b => b.id === pack.bagId);
        const isGlyph = bag.lootTable.itemType === 'Glyph';
        const picks = Math.max(0, Math.min(pack.picks, pack.items.length));
        const chosen = new Set();
        byId('packOpenTitle').textContent = bag.name.toUpperCase();
        byId('packOpenSubtitle').textContent = picks === pack.items.length ? `All ${picks} go in your ${isGlyph ? 'tray' : 'bag'}.` : `Tap to choose ${picks} of ${pack.items.length}.`;
        const grid = byId('packOpenGrid');
        const detail = byId('packOpenDetail');
        const confirmBtn = byId('packOpenConfirm');
        grid.innerHTML = '';
        detail.textContent = '';

        const update = () => {
            confirmBtn.textContent = `CONFIRM (${chosen.size}/${picks})`;
            confirmBtn.disabled = chosen.size !== picks;
        };

        pack.items.forEach((item, i) => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'pack-open-item';
            let desc;
            if (isGlyph) {
                const info = glyphInfo({ id: item, state: new GLYPH_MAP[item]().initialState() }, run);
                el.classList.add(`rarity-${info.rarity.toLowerCase()}`);
                el.innerHTML = `<div class="item-name">${escapeHtml(info.name)}</div><div class="item-graphic">${escapeHtml(glyphMark(item, info.name))}</div>`;
                desc = `${info.name} (${info.rarity}): ${info.description}`;
            } else {
                const letter = item.letter === 'Q' ? 'Qu' : item.letter === '_' ? '?' : item.letter;
                el.innerHTML = `${letter}<span class="val">${item.value + item.mult}</span>`;
                el.classList.add('pack-tile');
                if (item.modifier === 'booster') el.classList.add('enhanced-booster');
                if (item.modifier === 'multiplier') el.insertAdjacentHTML('beforeend', '<div class="mult-icon">×2</div>');
                desc = `${item.letter === '_' ? 'Blank (any letter)' : item.letter === 'Q' ? 'Q (plays as QU)' : item.letter}, ${item.value + item.mult} points${item.modifier === 'booster' ? ', Booster (+10)' : item.modifier === 'multiplier' ? ', Multiplier (×2)' : ''}`;
            }
            el.setAttribute('aria-label', desc);
            el.addEventListener('mouseenter', () => { detail.textContent = desc; });
            el.addEventListener('focus', () => { detail.textContent = desc; });
            el.addEventListener('click', () => {
                detail.textContent = desc;
                playSound('tileClick');
                if (picks === pack.items.length) return;
                if (chosen.has(i)) { chosen.delete(i); el.classList.remove('selected'); }
                else if (chosen.size < picks) { chosen.add(i); el.classList.add('selected'); }
                else if (picks === 1) {
                    grid.querySelectorAll('.selected').forEach(x => x.classList.remove('selected'));
                    chosen.clear(); chosen.add(i); el.classList.add('selected');
                }
                update();
            });
            if (picks === pack.items.length) { chosen.add(i); el.classList.add('selected'); }
            grid.appendChild(el);
        });
        update();

        confirmBtn.onclick = () => {
            [...chosen].sort((a, b) => a - b).forEach(i => {
                const item = pack.items[i];
                if (isGlyph) addGlyph(run, item);
                else addTileToBag(run, item);
            });
            playSound('success');
            closePack();
            showToast(isGlyph ? 'GLYPH ADDED' : `${chosen.size} TILE${chosen.size === 1 ? '' : 'S'} ADDED TO YOUR BAG`, 'money');
        };
        byId('packOpenSkip').onclick = () => {
            if (chosen.size && picks !== pack.items.length && !confirm('Skip and take nothing from this bag?')) return;
            closePack();
        };
        packOverlay.style.display = 'flex';
        (picks === pack.items.length ? confirmBtn : grid.querySelector('button')).focus();
    }

    function closePack() {
        shop.pack = null;
        saveRun(run);
        packOverlay.style.display = 'none';
        render();
    }

    // --- WIRING --------------------------------------------------------------

    rerollBtn.addEventListener('click', () => {
        if (!rerollShop(run)) { showToast('NOT ENOUGH MONEY', 'error'); return; }
        saveRun(run);
        playSound('button');
        hapticTap(10);
        render();
    });
    byId('itemBuy').addEventListener('click', buySelected);
    byId('itemCancel').addEventListener('click', closeItem);
    itemOverlay.addEventListener('click', e => { if (e.target === itemOverlay) closeItem(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeItem(); });
    byId('btnContinue').addEventListener('click', () => {
        playSound('button');
        run.shop = null;
        goToScreen(run, 'map');
    });

    initBagModal(() => run);
    initGlyphInteractions(() => run, render);
    unlockAudioOnce();
    render();
    if (shop.pack) showPack(); // a pack was open when the page closed
})();
