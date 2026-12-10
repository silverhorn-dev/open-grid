// End-to-End: Entdecken nur fuer verifizierte Profile (VERIFY_GRID, Board T37). Der Router antwortet hier
// nachgebaut: erst 403 "profileVerificationRequired", nach der Verifizierung das normale Grid. Die echte
// Pruefung (Haken, Bindung an das Vorschaubild) testet test/verify.test.js.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function waitFor(page, predicate, arg, timeout = 30000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeout) {
        if (await page.evaluate(predicate, arg).catch(() => false)) return;
        await page.waitForTimeout(250);
    }
    throw new Error(`Timed out waiting for ${predicate}`);
}

async function main() {
    if (process.env.MOBILE || process.env.OFFLINE) return;
    const browser = await chromium.launch();
    const pageErrors = [];
    const gridRequests = [];
    let verified = false;
    try {
        const context = await browser.newContext({ locale: 'de-DE' });
        await context.route('**/api/config', async route => {
            const response = await route.fetch();
            const config = await response.json();
            config.verify = { enabled: true, gridOnly: true, key: { x: 'x', y: 'y' }, steps: ['straight', 'left', 'right'], days: 90 };
            await route.fulfill({ response, json: config });
        });
        await context.route(/\/api\/grid(\?|$)/, async route => {
            const url = new URL(route.request().url());
            gridRequests.push({ scope: url.searchParams.get('scope'), peerId: url.searchParams.get('peerId'), auth: Boolean(route.request().headers().authorization) });
            if (!url.searchParams.get('scope') && !verified) {
                return route.fulfill({ status: 403, json: { error: 'Profile verification required', profileVerificationRequired: true } });
            }
            return route.fulfill({ json: { geohash: url.searchParams.get('geohash'), ring: 0, count: 0, hasMore: false, nextRing: null, peers: [], removedPeerIds: [] } });
        });
        const page = await context.newPage();
        page.on('pageerror', error => pageErrors.push(error.message));
        await page.goto(`${BASE_URL}/`);
        await page.waitForSelector('#complete-onboarding-btn', { state: 'visible', timeout: 20000 });
        const input = page.locator('#onboarding-profile-form input').first();
        await input.fill('Alice');
        await input.dispatchEvent('change');
        await page.click('#complete-onboarding-btn');
        await waitFor(page, () => Boolean(state.ws && state.ws.readyState === 1 && state.myProfile.id));

        await page.evaluate(async () => { await setAppMode('discovery'); switchTab('grid'); await refreshGrid(); });
        await page.waitForSelector('#grid-verify-required', { state: 'visible', timeout: 15000 });
        assert.match(await page.textContent('#grid-verify-required'), /Erst verifizieren/);
        const myId = await page.evaluate(() => state.myProfile.id);
        const discover = gridRequests.filter(request => !request.scope);
        assert.ok(discover.length && discover.every(request => request.peerId === myId && request.auth), 'the router learns who asks (peerId + token)');

        // Knopf fuehrt in die Verifizierung (ohne Profilbild: Hinweis statt Kamera).
        await page.click('#grid-verify-required button');
        await waitFor(page, () => /Profilbild/.test(document.body.textContent));

        // Nach der Verifizierung: Grid wieder normal, Hinweis weg.
        verified = true;
        await page.evaluate(async () => { await refreshGrid(); });
        await waitFor(page, () => !document.getElementById('grid-verify-required') && state.gridVerificationRequired === false);

        assert.deepEqual(pageErrors, [], `no uncaught page errors: ${pageErrors.join(' | ')}`);
        console.log('E2E OK (grid only for verified)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
