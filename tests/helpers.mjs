// Loads the game's classic scripts into one node:vm context, unchanged, the
// way a page loads them. No DOM: these files must not touch one at load time.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RULE_SCRIPTS = ['game-objects.js', 'definitions.js', 'words.js', 'rules.js'];

export function loadGame() {
    const context = vm.createContext({ console, Math, Date, JSON, Set, Map, Array, Object, Number, String, RegExp });
    for (const file of RULE_SCRIPTS) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
    }
    // Top-level const/class bindings aren't properties of the context; read them by evaluation.
    const g = (expr) => vm.runInContext(expr, context);
    return { context, g };
}

export function fixtureDictionary(g) {
    const text = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'words.txt'), 'utf8');
    return g('buildDictionary')(g('parseWordList')(text));
}

/** A plain tile for tests. */
export function T(letter, extra = {}) {
    const values = { A: 1, E: 1, I: 1, L: 1, N: 1, O: 1, R: 1, S: 1, T: 1, U: 1, D: 2, G: 2, B: 3, C: 3, M: 3, P: 3, F: 4, H: 4, V: 4, W: 4, Y: 4, K: 5, J: 8, X: 8, Q: 10, Z: 10, _: 0 };
    return { id: extra.id || `x-${letter}-${Math.random()}`, letter, value: values[letter], mult: 0, mult_mult: 1, bonus: 0, modifier: null, ...extra };
}
export const BOOST = { mult: 10, modifier: 'booster' };
export const X2 = { mult_mult: 2, modifier: 'multiplier' };
