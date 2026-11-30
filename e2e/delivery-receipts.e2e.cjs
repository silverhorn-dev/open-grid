// End-to-End: Ankunftsbestaetigung (delivery.client.js, storage.js markMessageDelivered). (1) Direkt: Bob nimmt die
// Nachricht per P2P an -> bei Alice "angekommen". (2) Bob offline: Nachricht liegt im Zwischenspeicher ("gesendet"),
// Bob kommt zurueck und holt sie ab -> der Router hat eine Quittung, Alice sieht "angekommen" (ohne Lesebestaetigung).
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
    async function open(context, name, onboard) {
        const page = await context.newPage();
        page.on('pageerror', error => pageErrors.push(`[${name}] ${error.message}`));
        await page.goto(`${BASE_URL}/`);
        if (onboard) {
            await page.waitForSelector('#complete-onboarding-btn', { state: 'visible', timeout: 20000 });
            const input = page.locator('#onboarding-profile-form input').first();
            await input.fill(name);
            await input.dispatchEvent('change');
            await page.click('#complete-onboarding-btn');
        }
        await waitFor(page, () => Boolean(state.ws && state.ws.readyState === 1 && state.myProfile.id));
        await page.evaluate(() => setAppMode('chat'));
        return page;
    }
    try {
        const aliceContext = await browser.newContext({ locale: 'de-DE' });
        const bobContext = await browser.newContext({ locale: 'de-DE' });
        const alice = await open(aliceContext, 'Alice', true);
        let bob = await open(bobContext, 'Bob', true);
        const [aliceId, bobId] = await Promise.all([alice, bob].map(page => page.evaluate(() => state.myProfile.id)));
        await bob.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'hi'; await sendChatMessage(); }, aliceId);
        await waitFor(alice, id => (state.chats[id] || []).length > 0, bobId);

        // (1) Direkt, Bob hat den Chat offen: angekommen und gelesen (blau).
        await bob.evaluate(() => syncChatFocus());
        await alice.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'direkt'; await sendChatMessage(); }, bobId);
        await waitFor(bob, id => (state.chats[id] || []).some(message => message.text === 'direkt'), aliceId);
        const stateOf = text => alice.evaluate(([id, wanted]) => deliveryState(state.chats[id].find(item => item.text === wanted)), [bobId, text]);
        await waitFor(alice, ([id]) => deliveryState(state.chats[id].find(item => item.text === 'direkt')) === 'read', [bobId]);
        await alice.evaluate(() => renderChatHistory());
        assert.equal(await alice.evaluate(() => getComputedStyle(document.querySelector('[data-delivery-state="read"]')).color), 'rgb(56, 189, 248)', 'read = blue');

        // Bob schliesst den Chat: neue Nachricht nur angekommen (grau, nicht blau); oeffnet er ihn, gelesen.
        await bob.evaluate(() => { state.activeChatPeerId = null; syncChatFocus(); });
        await alice.evaluate(async () => { document.getElementById('chat-input').value = 'weg'; await sendChatMessage(); });
        await waitFor(alice, ([id]) => deliveryState(state.chats[id].find(item => item.text === 'weg')) === 'delivered', [bobId]);
        await alice.evaluate(() => renderChatHistory());
        assert.notEqual(await alice.evaluate(() => getComputedStyle([...document.querySelectorAll('[data-delivery-state="delivered"]')].pop()).color), 'rgb(56, 189, 248)', 'delivered is not blue');
        await bob.evaluate(id => openChatWithPeer(id), aliceId);
        await bob.evaluate(() => syncChatFocus());
        await waitFor(alice, ([id]) => deliveryState(state.chats[id].find(item => item.text === 'weg')) === 'read', [bobId]);

        // Bob schaltet Lesebestaetigungen aus: bleibt angekommen, auch bei offenem Chat.
        await bob.evaluate(() => updateReadReceiptSetting(false));
        await alice.evaluate(async () => { document.getElementById('chat-input').value = 'privat'; await sendChatMessage(); });
        await waitFor(alice, ([id]) => deliveryState(state.chats[id].find(item => item.text === 'privat')) === 'delivered', [bobId]);
        await alice.waitForTimeout(1500);
        assert.equal(await stateOf('privat'), 'delivered', 'no read receipt when the reader turned them off');
        await bob.evaluate(() => updateReadReceiptSetting(true));

        // (2) Bob offline: ueber den Zwischenspeicher.
        await bob.close();
        await waitFor(alice, id => !state.dataChannels[id] || state.dataChannels[id].readyState !== 'open', bobId, 30000);
        await alice.evaluate(async id => { document.getElementById('chat-input').value = 'spaeter'; await sendChatMessage(); }, bobId);
        await waitFor(alice, id => Boolean((state.chats[id] || []).find(item => item.text === 'spaeter')?.cacheMsgId), bobId, 40000);
        const cacheMsgId = await alice.evaluate(id => state.chats[id].find(item => item.text === 'spaeter').cacheMsgId, bobId);
        const status = () => alice.evaluate(async msgId => {
            const response = await fetch('/api/cache/status', { method: 'POST', headers: peerAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ senderId: state.myProfile.id, msgIds: [msgId] }) });
            return (await response.json()).statuses[msgId].status;
        }, cacheMsgId);
        assert.equal(await status(), 'queued');
        assert.equal(await alice.evaluate(id => Boolean(state.chats[id].find(item => item.text === 'spaeter').deliveryConfirmed), bobId), false, 'not delivered while Bob is away');
        // Bob kommt zurueck und holt ab.
        bob = await open(bobContext, 'Bob', false);
        await waitFor(bob, id => (state.chats[id] || []).some(message => message.text === 'spaeter'), aliceId, 40000);
        for (let attempt = 0; attempt < 40 && (await status()) !== 'delivered'; attempt++) await alice.waitForTimeout(500);
        assert.equal(await status(), 'delivered', 'router has a receipt for the sender');
        await alice.evaluate(() => checkCacheDeliveries());
        await waitFor(alice, id => state.chats[id].find(item => item.text === 'spaeter').deliveryConfirmed === true, bobId);

        assert.deepEqual(pageErrors, [], `no uncaught page errors: ${pageErrors.join(' | ')}`);
        console.log('E2E OK (delivery receipts)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
