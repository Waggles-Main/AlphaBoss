// Checks across pages: scripts exist and parse, no two scripts on a page
// declare the same top-level name (the bug that silenced every page in 0.x),
// and every element id a page script asks for is in its HTML.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadGame } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));

const stripVersion = ref => ref.replace(/\?v=[\w.]+$/, '');

function localScripts(html) {
    return [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]).filter(src => !/^https?:/.test(src)).map(stripVersion);
}

function topLevelNames(code) {
    const names = [];
    for (const m of code.matchAll(/^(?:const|let|var|class|function\*?|async function)\s+([A-Za-z_$][\w$]*)/gm)) names.push(m[1]);
    return names;
}

test('every page loads scripts that exist and parse', () => {
    for (const page of pages) {
        for (const src of localScripts(read(page))) {
            assert.ok(fs.existsSync(path.join(ROOT, src)), `${page}: ${src} is missing`);
            assert.doesNotThrow(() => new vm.Script(read(src), { filename: src }), `${page}: ${src} has a syntax error`);
        }
    }
});

test('no two scripts on a page declare the same top-level name', () => {
    for (const page of pages) {
        const seen = new Map();
        for (const src of localScripts(read(page))) {
            for (const name of topLevelNames(read(src))) {
                assert.ok(!seen.has(name), `${page}: ${name} is declared in both ${seen.get(name)} and ${src}`);
                seen.set(name, src);
            }
        }
    }
});

test('scripts load in dependency order', () => {
    const order = ['game-objects.js', 'definitions.js', 'words.js', 'rules.js', 'shared.js', 'tooltips.js', 'sound.js'];
    for (const page of pages) {
        const scripts = localScripts(read(page)).filter(s => order.includes(s));
        const positions = scripts.map(s => order.indexOf(s));
        assert.deepEqual(positions, [...positions].sort((a, b) => a - b), `${page}: shared scripts out of order: ${scripts.join(', ')}`);
        if (scripts.includes('sound.js')) assert.ok(scripts.includes('shared.js'), `${page}: sound.js needs shared.js first`);
        if (scripts.includes('rules.js')) assert.ok(scripts.includes('definitions.js'), `${page}: rules.js needs definitions.js`);
    }
});

test('every element id a page script asks for exists in its HTML', () => {
    const dynamic = new Set(['abToastHost']);
    for (const page of pages) {
        const html = read(page);
        const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
        const scripts = localScripts(html);
        const pageScript = scripts[scripts.length - 1];
        if (!pageScript || ['shared.js', 'rules.js'].includes(pageScript)) continue;
        const code = read(pageScript);
        const wanted = [...code.matchAll(/(?:getElementById|byId)\('([^']+)'\)/g)].map(m => m[1]);
        for (const id of wanted) {
            if (dynamic.has(id)) continue;
            assert.ok(ids.has(id), `${page}: ${pageScript} looks up #${id}, which isn't in the page`);
        }
    }
});

test('every page the game routes to exists, and links point at real files', () => {
    const shared = read('shared.js');
    const routed = [...shared.matchAll(/:\s*'([\w-]+\.html)'/g)].map(m => m[1]);
    assert.ok(routed.length >= 7);
    routed.forEach(p => assert.ok(fs.existsSync(path.join(ROOT, p)), `${p} is routed to but missing`));
    for (const page of pages) {
        for (const m of read(page).matchAll(/(?:href|src)="([^"#:]+)"/g)) {
            const file = stripVersion(m[1]);
            assert.ok(fs.existsSync(path.join(ROOT, file)), `${page} links to missing ${file}`);
        }
    }
});

test('sound paths match the folder exactly (Pages is case-sensitive)', () => {
    const files = new Set(fs.readdirSync(path.join(ROOT, 'Sounds')));
    for (const m of read('sound.js').matchAll(/'(\w+)\/([\w.]+)'/g)) {
        assert.equal(m[1], 'Sounds');
        assert.ok(files.has(m[2]), `Sounds/${m[2]} doesn't exist`);
    }
});

test('dev panels start hidden on every page', () => {
    for (const page of pages) {
        const html = read(page);
        if (!html.includes('id="devPanel"')) continue;
        assert.match(html, /id="devPanel"[^>]*\shidden/, `${page}: the dev panel isn't hidden by default`);
    }
});

test('every script and stylesheet carries the same ?v= tag, so a release busts the cache', () => {
    // GitHub Pages caches for ten minutes. Without a shared tag a returning
    // player can get a new page with an old shared.js. Bump it every release.
    const versions = new Set();
    for (const page of pages) {
        const html = read(page);
        const refs = [
            ...[...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]),
            ...[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]),
        ].filter(ref => !/^https?:/.test(ref));
        for (const ref of refs) {
            const m = ref.match(/\?v=([\w.]+)$/);
            assert.ok(m, `${page}: ${ref} has no ?v= tag`);
            versions.add(m[1]);
        }
    }
    assert.equal(versions.size, 1, `pages disagree on the version: ${[...versions].join(', ')}`);
});

test('NAMES.md lists every shipped glyph, upgrade, bag and boss by its current name', () => {
    const { g } = loadGame();
    const names = read('NAMES.md');
    const items = [...g('ALL_GLYPHS'), ...g('ALL_UPGRADES'), ...g('ALL_GRAB_BAGS'), ...g('ALL_BOSSES')];
    assert.ok(items.length > 60);
    // Vowel glyphs are listed as a range ("Big A … Big U"), plus upgrades as "Name / +".
    const listed = it => /^(Big|Little) [A-Za-z]$/.test(it.name)
        || (it.name.endsWith('+') ? names.includes(`**${it.name.slice(0, -1)}** / +`) : names.includes(it.name));
    const missing = items.filter(it => !listed(it));
    assert.deepEqual(missing.map(it => `${it.id} (${it.name})`), [], 'NAMES.md is out of date');
});

test('no placeholder text ships in a page', () => {
    for (const page of pages) {
        const html = read(page);
        assert.ok(!/\{\$|\{[A-Z_]{3,}\}/.test(html), `${page} has placeholder text like {$3} or {EVENT}`);
    }
});
