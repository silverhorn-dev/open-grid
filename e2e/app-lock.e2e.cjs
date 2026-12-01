// End-to-End: App-Sperre (app-lock.js). PIN setzen (zweimal), nach dem Neuladen gesperrt; falsche PIN abgelehnt, nach 5
// falschen Wartezeit (vorgespult), richtige entsperrt; "sofort" sperrt beim Verlassen; Ausschalten nur mit PIN.
// Biometrie im Browser ueber einen virtuellen Plattform-Authenticator (WebAuthn).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

// WebAuthn (Biometrie im Browser) erlaubt keine IP als RP-ID: localhost wie im Admin-Test.
const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace('127.0.0.1', 'localhost');

async function waitFor(page, predicate, arg, timeout = 30000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeout) {
        if (await page.evaluate(predicate, arg).catch(() => false)) return;
        await page.waitForTimeout(150);
    }
    throw new Error(`Timed out waiting for ${predicate}`);
}

async function main() {
    if (process.env.MOBILE || process.env.OFFLINE) return;
    const browser = await chromium.launch();
    const pageErrors = [];
    try {
        const page = await (await browser.newContext({ locale: 'de-DE' })).newPage();
        page.on('pageerror', error => pageErrors.push(error.message));
        await page.goto(`${BASE_URL}/`);
        await page.waitForSelector('#complete-onboarding-btn', { state: 'visible', timeout: 20000 });
        const input = page.locator('#onboarding-profile-form input').first();
        await input.fill('Alice');
        await input.dispatchEvent('change');
        await page.click('#complete-onboarding-btn');
        await waitFor(page, () => Boolean(state.ws && state.ws.readyState === 1 && state.myProfile.id));
        const typePin = async pin => { for (const digit of pin) await page.click(`#app-lock-keypad [data-args='["${digit}"]']`); };
        const locked = () => page.evaluate(() => !document.getElementById('app-lock-screen').classList.contains('hidden'));

        // Einschalten: PIN zweimal (verschieden -> Fehler).
        await page.evaluate(() => { toggleAppLock(true); });
        await page.waitForSelector('#app-lock-pin-form');
        await page.fill('#app-lock-pin-input', '1234');
        await page.fill('#app-lock-pin-repeat', '1235');
        await page.click('#app-lock-pin-ok');
        assert.match(await page.textContent('#app-lock-pin-error'), /verschieden/);
        await page.fill('#app-lock-pin-repeat', '1234');
        await page.click('#app-lock-pin-ok');
        await waitFor(page, () => appLockEnabled());
        const stored = await page.evaluate(() => databaseRequest('keys', 'readonly', store => store.get('app-lock')));
        assert.ok(stored.hash && stored.salt && !JSON.stringify(stored).includes('"1234"'), 'only a hash is stored');

        // Neu laden: gesperrt; falsch, dann richtig.
        await page.reload();
        await waitFor(page, () => !document.getElementById('app-lock-screen').classList.contains('hidden'), undefined, 30000);
        await typePin('9999');
        await waitFor(page, () => /Falsche PIN/.test(document.getElementById('app-lock-message').textContent));
        assert.equal(await locked(), true);
        await typePin('1234');
        await waitFor(page, () => document.getElementById('app-lock-screen').classList.contains('hidden'));

        // Neuladen nach dem Entsperren: nicht erneut gesperrt (gleiche Sitzung), auch mit "sofort".
        await page.reload();
        await waitFor(page, () => Boolean(state.myProfile?.id && typeof appLockEnabled === 'function' && appLockEnabled()), undefined, 30000);
        await page.waitForTimeout(800);
        assert.equal(await locked(), false, 'reload in the same session stays unlocked');

        // "Sofort": beim Verlassen gesperrt (App-Ereignis bzw. visibilitychange).
        await page.evaluate(() => appLockVisibilityChanged(false));
        assert.equal(await locked(), true, 'locked when leaving');
        await typePin('1234');
        await waitFor(page, () => document.getElementById('app-lock-screen').classList.contains('hidden'));
        // "5 Minuten": kurz weg bleibt offen, lange weg sperrt.
        await page.evaluate(() => updateAppLockDelay('5m'));
        await page.evaluate(() => { const now = Date.now(); appLockVisibilityChanged(false, now); appLockVisibilityChanged(true, now + 60000); });
        assert.equal(await locked(), false, 'short break stays open');
        await page.evaluate(() => { const now = Date.now(); appLockVisibilityChanged(false, now); appLockVisibilityChanged(true, now + 6 * 60000); });
        assert.equal(await locked(), true, 'long break locks');

        // 5 falsche: Wartezeit, Zahlenfeld gesperrt.
        for (let attempt = 1; attempt <= 5; attempt++) {
            await typePin('0000');
            // Erst das Ergebnis abwarten (PIN-Hash dauert kurz), dann der naechste Versuch.
            await waitFor(page, count => appLock.fails.count === count && appLock.entry === '', attempt);
        }
        await waitFor(page, () => /warten/.test(document.getElementById('app-lock-message').textContent));
        assert.equal(await page.evaluate(() => document.getElementById('app-lock-keypad').classList.contains('is-waiting')), true);
        await page.evaluate(() => { appLock.fails.until = Date.now() - 1; renderAppLockScreen(); });
        await typePin('1234');
        await waitFor(page, () => document.getElementById('app-lock-screen').classList.contains('hidden'));

        // Biometrie im Browser: virtueller Plattform-Authenticator.
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('WebAuthn.enable');
        await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true, hasResidentKey: true } });
        await page.evaluate(() => toggleAppLockBiometric(true));
        await waitFor(page, () => appLock.config.biometric === true && Boolean(appLock.config.passkeyId));
        await page.evaluate(() => lockApp());
        await waitFor(page, () => document.getElementById('app-lock-screen').classList.contains('hidden'), undefined, 10000);

        // Ausschalten nur mit der PIN.
        await page.evaluate(() => { toggleAppLock(false); });
        await page.waitForSelector('#app-lock-pin-form');
        await page.fill('#app-lock-pin-input', '1234');
        await page.click('#app-lock-pin-ok');
        await waitFor(page, () => !appLockEnabled());

        assert.deepEqual(pageErrors, [], `no uncaught page errors: ${pageErrors.join(' | ')}`);
        console.log('E2E OK (app lock)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
