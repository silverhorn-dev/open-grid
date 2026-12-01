// End-to-End: Senden im Hintergrund (Board T41). Die Pruefung vor dem Senden ist hier kuenstlich langsam (1,5 s):
// das Snap-Fenster ist trotzdem sofort zu, im Chat steht ein Platzhalter mit Uhr, danach die echte Nachricht (Bob
// bekommt sie). Nacktbild-Warnung abgebrochen: Platzhalter weg, nichts gesendet.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function waitFor(page, predicate, arg, timeout = 30000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeout) {
        if (await page.evaluate(predicate, arg).catch(() => false)) return;
        await page.waitForTimeout(100);
    }
    throw new Error(`Timed out waiting for ${predicate}`);
}

async function main() {
    if (process.env.MOBILE || process.env.OFFLINE) return;
    const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
    const pageErrors = [];
    async function user(name) {
        const context = await browser.newContext({ locale: 'de-DE', viewport: { width: 420, height: 860 }, permissions: ['camera'] });
        const page = await context.newPage();
        page.on('pageerror', error => pageErrors.push(`[${name}] ${error.message}`));
        await page.goto(`${BASE_URL}/`);
        await page.waitForSelector('#complete-onboarding-btn', { state: 'visible', timeout: 20000 });
        const input = page.locator('#onboarding-profile-form input').first();
        await input.fill(name);
        await input.dispatchEvent('change');
        await page.click('#complete-onboarding-btn');
        await waitFor(page, () => Boolean(state.ws && state.ws.readyState === 1 && state.myProfile.id));
        await page.evaluate(() => setAppMode('chat'));
        return page;
    }
    try {
        const alice = await user('Alice');
        const bob = await user('Bob');
        const [aliceId, bobId] = await Promise.all([alice, bob].map(page => page.evaluate(() => state.myProfile.id)));
        await bob.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'hi'; await sendChatMessage(); }, aliceId);
        await waitFor(alice, id => (state.chats[id] || []).length > 0, bobId);
        await alice.evaluate(id => openChatWithPeer(id), bobId);
        // Langsame Pruefung vor dem Senden (wie ein erst zu ladendes Nacktbild-Modell).
        await alice.evaluate(() => {
            window.nudeAnswer = true;
            window.confirmNudeSend = async () => { await new Promise(resolve => setTimeout(resolve, 1500)); return window.nudeAnswer; };
        });
        const snap = async () => {
            await alice.evaluate(() => openSnapUploadModal());
            await waitFor(alice, () => document.getElementById('snap-video-preview').videoWidth > 0);
            await alice.click('[aria-label="Auslösen"]');
            await waitFor(alice, () => hasSnapDraft());
            const before = Date.now();
            await alice.click('#snap-send-btn');
            await waitFor(alice, () => document.getElementById('snap-capture-modal').classList.contains('hidden'), undefined, 3000);
            return Date.now() - before;
        };
        const closedAfter = await snap();
        assert.ok(closedAfter < 1200, `window closed right away (${closedAfter} ms), not after the 1.5 s check`);
        await waitFor(alice, () => document.querySelector('[data-preparing-send="snap"] ~ *, [data-preparing-send="snap"]') !== null, undefined, 1000);
        assert.equal(await alice.evaluate(() => Boolean(document.querySelector('[data-preparing-send] [data-delivery-state="preparing"]'))), true, 'placeholder with clock');
        await waitFor(bob, id => (state.chats[id] || []).some(message => typeof message.snapData === 'string'), aliceId);
        await waitFor(alice, () => !document.querySelector('[data-preparing-send]'));

        // Warnung abgebrochen: nichts gesendet, Platzhalter weg.
        const sentBefore = await alice.evaluate(id => (state.chats[id] || []).length, bobId);
        await alice.evaluate(() => { window.nudeAnswer = false; });
        await snap();
        await waitFor(alice, () => Boolean(document.querySelector('[data-preparing-send]')), undefined, 1000);
        await waitFor(alice, () => !document.querySelector('[data-preparing-send]'), undefined, 5000);
        assert.equal(await alice.evaluate(id => (state.chats[id] || []).length, bobId), sentBefore, 'nothing sent after cancelling');

        assert.deepEqual(pageErrors, [], `no uncaught page errors: ${pageErrors.join(' | ')}`);
        console.log('E2E OK (send in background)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
