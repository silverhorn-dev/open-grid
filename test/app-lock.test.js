import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// client/app/app-lock.js: PIN nur als PBKDF2-Hash, Wartezeit nach Fehlversuchen.
function load() {
    const context = vm.createContext({
        TextEncoder, Uint8Array, Math, Date, Number, String, Object, Promise, setTimeout, clearTimeout,
        window: { atob, btoa, crypto: webcrypto, addEventListener: () => {} },
        document: { addEventListener: () => {}, getElementById: () => null, body: { classList: { add() {}, remove() {} } } },
        APP_ROLE: 'full'
    });
    vm.runInContext(`${readFileSync(new URL('../client/crypto.client.js', import.meta.url), 'utf8')}\n${readFileSync(new URL('../client/app/app-lock.js', import.meta.url), 'utf8')}`, context);
    return context;
}

test('app lock: first 5 attempts free, then 30 s doubling up to 15 min', () => {
    const { appLockWaitMs } = load();
    assert.deepEqual([0, 4, 5, 6, 7, 20].map(appLockWaitMs), [0, 0, 30000, 60000, 120000, 15 * 60000]);
});

test('app lock: PIN stored only as salted PBKDF2 hash; same PIN + salt matches, other PIN or salt does not', async () => {
    const context = load();
    const salt = btoa('0123456789abcdef');
    const hash = await context.hashAppLockPin('4711', salt, 1000);
    assert.notEqual(hash, '4711');
    assert.equal(context.sameAppLockHash(await context.hashAppLockPin('4711', salt, 1000), hash), true);
    assert.equal(context.sameAppLockHash(await context.hashAppLockPin('4712', salt, 1000), hash), false);
    assert.equal(context.sameAppLockHash(await context.hashAppLockPin('4711', btoa('fedcba9876543210'), 1000), hash), false);
    assert.equal(context.sameAppLockHash(hash, hash.slice(1)), false);
});
