// End-to-End: Backup (transfer.js, Board T38). Alice sichert, ihr Geraet geht verloren, Bob schreibt weiter; ein neues
// Geraet spielt das Backup ein: gleiche Daten, Bob zieht den Chat per signierter Vollmacht (1 Jahr) auf die neue ID um,
// die Nachricht von nach dem Backup kommt ueber den Chat-Abgleich nach.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const PASSWORD = 'umzug-test-123';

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
    const newPage = async () => {
        const context = await browser.newContext({ locale: 'de-DE', acceptDownloads: true });
        const page = await context.newPage();
        page.on('pageerror', error => pageErrors.push(error.message));
        await page.goto(`${BASE_URL}/`);
        await page.waitForSelector('#complete-onboarding-btn', { state: 'visible', timeout: 20000 });
        return page;
    };
    const onboard = async (page, name) => {
        const input = page.locator('#onboarding-profile-form input').first();
        await input.fill(name);
        await input.dispatchEvent('change');
        await page.click('#complete-onboarding-btn');
        await waitFor(page, () => Boolean(state.ws && state.ws.readyState === 1 && state.myProfile.id && state.myProfile.updatedAt));
    };
    try {
        const alice = await newPage();
        await onboard(alice, 'Alice');
        const bob = await newPage();
        await onboard(bob, 'Bob');
        const aliceId = await alice.evaluate(() => state.myProfile.id);
        const bobId = await bob.evaluate(() => state.myProfile.id);
        await bob.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'hallo alice'; await sendChatMessage(); }, aliceId);
        await waitFor(alice, id => (state.chats[id] || []).some(message => message.text === 'hallo alice'), bobId);
        await alice.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'hallo bob'; await sendChatMessage(); }, bobId);
        await waitFor(bob, id => (state.chats[id] || []).some(message => message.text === 'hallo bob'), aliceId);

        // Alice hat einen (hier nachgebauten) Verifizierungs-Haken; er darf das Einspielen nicht ueberleben.
        await alice.evaluate(async () => {
            state.myProfile.verification = { badge: { subject: state.myProfile.id, avatarSha256: 'x', issuedAt: 1, expiresAt: Date.now() + 86400000 }, sig: 'c2ln' };
            await cacheOwnProfile();
        });

        // Backup ueber die Einstellungen.
        assert.match(await alice.textContent('#backup-last'), /Noch kein Backup/);
        await alice.evaluate(() => openBackupExport());
        await alice.fill('#backup-password', PASSWORD);
        await alice.fill('#backup-password-repeat', PASSWORD);
        const [download] = await Promise.all([alice.waitForEvent('download'), alice.click('#backup-create-btn')]);
        assert.match(download.suggestedFilename(), /^opengrid-backup-.*\.opengrid$/);
        const file = path.join(os.tmpdir(), `backup-${Date.now()}.opengrid`);
        await download.saveAs(file);
        assert.ok(!fs.readFileSync(file, 'utf8').includes('hallo bob'), 'backup is encrypted');
        await waitFor(alice, () => /Letztes Backup/.test(document.getElementById('backup-last').textContent));
        // Backup aendert nichts: Alice schreibt weiter.
        assert.equal(await alice.evaluate(() => Boolean(state.movedAway)), false);

        // Geraet verloren; Bob schreibt danach noch.
        await alice.close();
        await bob.evaluate(async () => { document.getElementById('chat-input').value = 'nach dem backup'; await sendChatMessage(); });

        // Neues Geraet: Backup beim Einrichten einspielen.
        const fresh = await newPage();
        const freshId = await fresh.evaluate(() => state.nodeId);
        await fresh.click('#onboarding-transfer-btn');
        await fresh.setInputFiles('#transfer-import-file', file);
        await fresh.fill('#transfer-import-password', PASSWORD);
        await Promise.all([fresh.waitForEvent('load', { timeout: 60000 }), fresh.click('#transfer-import-btn')]);
        await waitFor(fresh, () => Boolean(state.ws && state.ws.readyState === 1 && state.myProfile.updatedAt));
        const imported = await fresh.evaluate(() => databaseRequest('keys', 'readonly', store => store.get('transfer-imported')));
        const delegation = JSON.parse(imported.move.delegation);
        assert.ok(delegation.expiresAt - delegation.createdAt > 300 * 24 * 60 * 60 * 1000, 'backup delegation lasts a year');
        assert.equal(await fresh.evaluate(() => state.myProfile.fields.displayName), 'Alice');
        assert.equal(await fresh.evaluate(() => state.myProfile.verification), undefined, 'verification must be redone after a restore');

        // Bob zieht auf die neue ID um; die neuere Nachricht kommt per Chat-Abgleich an.
        await waitFor(bob, ([oldId, newId]) => !(state.chatPeerIds || []).includes(oldId) && (state.chatPeerIds || []).includes(newId), [aliceId, freshId], 60000);
        await waitFor(fresh, id => (state.chats[id] || []).some(message => message.text === 'nach dem backup'), bobId, 60000);
        await fresh.evaluate(async id => { await openChatWithPeer(id); document.getElementById('chat-input').value = 'wieder da'; await sendChatMessage(); }, bobId);
        await waitFor(bob, id => (state.chats[id] || []).some(message => message.text === 'wieder da'), freshId, 60000);
        assert.deepEqual(pageErrors, []);
        console.log('E2E OK (backup)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
