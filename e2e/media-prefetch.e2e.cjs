// End-to-End: Medien im Hintergrund vorladen (prefetch.js). Bob ist offline, Alice schickt ein Bild mit Original
// und teilt ein Album (beides kommt ueber den Zwischenspeicher). Bob startet wieder, oeffnet den Chat aber nicht:
// Original und Albumbilder (verschluesselt) muessen trotzdem ankommen, solange Alice online ist.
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
    async function onboard(page, name) {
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
        const alice = await onboard(await (await browser.newContext({ locale: 'de-DE' })).newPage(), 'Alice');
        const bobContext = await browser.newContext({ locale: 'de-DE' });
        const bob = await onboard(await bobContext.newPage(), 'Bob');
        const [aliceId, bobId] = await Promise.all([alice, bob].map(page => page.evaluate(() => state.myProfile.id)));

        // Chat aufbauen (beide Seiten angenommen).
        await bob.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'hallo'; await sendChatMessage(); }, aliceId);
        await waitFor(alice, id => (state.chats[id] || []).some(message => message.text === 'hallo'), bobId);
        await alice.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'hi'; await sendChatMessage(); }, bobId);
        await waitFor(bob, id => (state.chats[id] || []).some(message => message.text === 'hi'), aliceId);

        // Bob geht offline.
        await bob.close();
        await waitFor(alice, id => state.peerPresence[id] !== true && state.dataChannels[id]?.readyState !== 'open', bobId, 30000);

        // Alice schickt ein Bild mit Original und teilt ein Album (ohne Limit).
        const imageId = await alice.evaluate(async id => {
            const canvas = document.createElement('canvas');
            canvas.width = 600; canvas.height = 400;
            const context = canvas.getContext('2d');
            for (let index = 0; index < 200; index++) { context.fillStyle = `hsl(${index * 41 % 360}, 60%, 50%)`; context.fillRect((index * 31) % 600, (index * 17) % 400, 50, 30); }
            await sendChatMessage(canvas.toDataURL('image/jpeg', 0.3), '', null, null, { original: await createOriginalImage(canvas, id) });
            const messageId = state.chats[id].at(-1).id;
            await cacheMedia('albimg_pre', canvas.toDataURL('image/jpeg', 0.8), 1);
            await saveAlbum({
                id: 'alb_pre', ownerId: state.myProfile.id, name: 'Vorladen', items: [{ id: 'albimg_pre', version: 1 }],
                acl: [], secret: createAlbumSecret(), keyVersion: 1, keyEpochMinutes: 0, keyEpochsAhead: 1
            });
            await shareAlbumInChat('alb_pre');
            return messageId;
        }, bobId);
        await waitFor(alice, id => (state.chats[id] || []).filter(message => message.senderId === state.myProfile.id).every(message => message.status !== 'pending'), bobId, 30000);

        // Bob startet wieder, ohne den Chat zu oeffnen.
        const bobAgain = await bobContext.newPage();
        bobAgain.on('pageerror', error => pageErrors.push(`[Bob2] ${error.message}`));
        await bobAgain.goto(`${BASE_URL}/`);
        await waitFor(bobAgain, () => Boolean(state.ws && state.ws.readyState === 1 && state.myProfile?.id));
        await waitFor(bobAgain, mid => Object.values(state.chats).flat().some(message => message.id === mid), imageId, 45000);
        assert.notEqual(await bobAgain.evaluate(() => state.activeChatPeerId), aliceId, 'chat stays closed');
        await waitFor(bobAgain, mid => Object.values(state.chats).flat().find(message => message.id === mid)?.originalReady === true, imageId, 60000);
        await waitFor(bobAgain, () => loadMedia('albimg_pre').then(media => Boolean(media?.encrypted)), null, 45000);
        assert.equal(await bobAgain.evaluate(() => Boolean(state.albums.alb_pre)), true, 'album info prefetched');
        assert.notEqual(await bobAgain.evaluate(() => state.activeChatPeerId), aliceId, 'chat still closed');

        assert.deepEqual(pageErrors, [], `no uncaught page errors: ${pageErrors.join(' | ')}`);
        console.log('E2E OK (media prefetch)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
