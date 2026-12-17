// Event choice. The choice is saved before leaving, so it can't be re-rolled.
(() => {
    const run = requireScreen('event');
    if (!run) return;
    document.getElementById('money').textContent = formatMoney(run.money);

    const start = (type) => {
        run.event = { key: stageKey(run), type, startedAt: Date.now() };
        goToScreen(run, type);
    };
    document.getElementById('btnWordle').addEventListener('click', () => start('wordle'));
    document.getElementById('btnScramble').addEventListener('click', () => start('scramble'));
    document.getElementById('btnSkip').addEventListener('click', () => {
        settleEvent(run, 'skip', 'skip', 0);
        goToScreen(run, 'map');
    });
    document.getElementById('btnWordle').focus();
})();
