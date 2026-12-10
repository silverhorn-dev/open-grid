// End-to-End: Admin-Panel mit echtem WebAuthn im Browser (virtueller Authenticator von Chrome).
// Erster Passkey ueber den Setup-Link, Auslastung mit Diagrammen und Fadenkreuz, Abmelden, Anmelden.
// Braucht ADMIN_SETUP_TOKEN=e2e-admin-setup am Server und "localhost" (WebAuthn erlaubt keine IP als RP-ID).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace('127.0.0.1', 'localhost');
const SETUP = process.env.ADMIN_SETUP_TOKEN || 'e2e-admin-setup';

async function main() {
    if (process.env.MOBILE || process.env.OFFLINE) return;
    const browser = await chromium.launch();
    const pageErrors = [];
    try {
        const context = await browser.newContext({ locale: 'de-DE', viewport: { width: 1280, height: 900 } });
        const page = await context.newPage();
        page.on('pageerror', error => pageErrors.push(error.message));
        const cdp = await context.newCDPSession(page);
        await cdp.send('WebAuthn.enable');
        await cdp.send('WebAuthn.addVirtualAuthenticator', {
            options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
        });

        const session = await (await page.request.get(`${BASE_URL}/api/admin/session`)).json();
        if (!session.setupPending) {
            // Geteilter E2E-Server: ein frueherer Lauf hat schon einen Passkey angelegt.
            console.log('E2E SKIP (admin): passkey already exists on this server');
            return;
        }
        await page.goto(`${BASE_URL}/admin#setup=${SETUP}`);
        await page.waitForSelector('#admin-login:not(.hidden)');
        assert.equal(await page.textContent('#admin-login-title'), 'Ersten Admin-Passkey anlegen');
        assert.equal(page.url().includes('setup='), false, 'token removed from the address bar');
        await page.fill('#admin-passkey-name', 'E2E');
        await page.click('#admin-login-btn');
        await page.waitForSelector('#admin-panel:not(.hidden)', { timeout: 15000 });

        // Auslastung: sechzehn Diagramme (vier davon Speicher-Aufteilung), Fadenkreuz + Tooltip beim Zeigen, Tabelle.
        // Fuer einen Blick auf echte Linien: ADMIN_SCREENSHOT_WAIT_MS (eine Messung alle 10 s).
        if (process.env.ADMIN_SCREENSHOT_WAIT_MS) {
            await page.waitForTimeout(Number(process.env.ADMIN_SCREENSHOT_WAIT_MS));
            await page.click('[data-admin-range="1h"]');
            await page.waitForTimeout(800);
        }
        for (let attempt = 0; attempt < 30 && await page.locator('#admin-charts .admin-chart svg').count() < 16; attempt += 1) await page.waitForTimeout(500);
        assert.equal(await page.locator('#admin-charts .admin-chart').count(), 16);
        const hit = page.locator('#admin-charts .admin-chart .admin-hit').first();
        const box = await hit.boundingBox();
        await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
        assert.equal(await page.isVisible('#admin-tooltip'), true, 'tooltip on hover');
        assert.match(await page.textContent('#admin-tooltip'), /CPU/);
        assert.equal(await page.locator('#admin-load-table tr').count(), 16);
        await page.mouse.move(0, 0);
        await page.screenshot({ path: process.env.SCREENSHOT_DIR ? `${process.env.SCREENSHOT_DIR}/admin-load.png` : '/tmp/admin-load.png', fullPage: true });

        // Zwischenspeicher: Analyse sichtbar (nur Metadaten), Abgelaufene loeschen.
        await page.click('[data-admin-tab="queue"]');
        await page.waitForSelector('#admin-queue-tiles .admin-chart');
        assert.equal(await page.locator('#admin-queue-age .admin-bar-row').count(), 4);
        assert.equal(await page.locator('#admin-queue-kind').count(), 0, 'no message types');
        await page.click('[data-admin-action="queue-clear-expired"]');
        for (let attempt = 0; attempt < 20 && !(await page.textContent('#admin-queue-message')); attempt += 1) await page.waitForTimeout(250);
        assert.match(await page.textContent('#admin-queue-message'), /Nachrichten gelöscht/);
        await page.screenshot({ path: process.env.SCREENSHOT_DIR ? `${process.env.SCREENSHOT_DIR}/admin-queue.png` : '/tmp/admin-queue.png', fullPage: true });

        // Status und Passkeys.
        await page.click('[data-admin-tab="status"]');
        await page.waitForSelector('#admin-status dt');
        assert.match(await page.textContent('#admin-status'), /Peers/);
        await page.click('[data-admin-tab="passkeys"]');
        await page.waitForSelector('#admin-passkey-list li');
        assert.match(await page.textContent('#admin-passkey-list'), /E2E/);

        // Einstellungen: Schwelle live aendern (wirkt sofort in /api/config), dann zuruecksetzen.
        page.on('dialog', dialog => dialog.accept());
        await page.click('[data-admin-tab="settings"]');
        await page.waitForSelector('#admin-live-settings .admin-setting');
        const threshold = page.locator('.admin-setting', { has: page.locator('code', { hasText: /^NUDITY_THRESHOLD$/ }) });
        await threshold.locator('input').fill('0.8');
        await threshold.locator('button', { hasText: 'Speichern' }).click();
        await page.waitForSelector('.admin-setting:has(code:text-is("NUDITY_THRESHOLD")) .admin-source.is-panel');
        assert.equal((await (await page.request.get(`${BASE_URL}/api/config`)).json()).nudity.threshold, 0.8);
        await page.screenshot({ path: process.env.SCREENSHOT_DIR ? `${process.env.SCREENSHOT_DIR}/admin-settings.png` : '/tmp/admin-settings.png', fullPage: true });
        await page.locator('.admin-setting:has(code:text-is("NUDITY_THRESHOLD")) button', { hasText: 'Zurücksetzen' }).click();
        await page.waitForSelector('.admin-setting:has(code:text-is("NUDITY_THRESHOLD")) .admin-source:not(.is-panel)');
        assert.equal((await (await page.request.get(`${BASE_URL}/api/config`)).json()).nudity.threshold, 0.7);
        assert.match(await page.textContent('#admin-restart-settings'), /SAFETY_KEY/);

        // Google Wallet: Zertifikatsanfrage, der Schluessel bleibt auf dem Router (nie im Panel sichtbar).
        await page.fill('#admin-wallet-cn', 'localhost');
        await page.fill('#admin-wallet-c', 'de');
        await page.click('[data-admin-action="wallet-csr"]');
        await page.waitForSelector('#admin-wallet-csr:not(.hidden)');
        assert.match(await page.inputValue('#admin-wallet-csr'), /BEGIN CERTIFICATE REQUEST/);
        const signingRow = page.locator('.admin-setting', { has: page.locator('code', { hasText: /^AGE_EUDI_SIGNING$/ }) });
        await signingRow.waitFor();
        assert.match(await signingRow.locator('textarea').inputValue(), /"privateKeySet": true/);
        assert.doesNotMatch(await page.content(), /BEGIN PRIVATE KEY/, 'the private key never reaches the panel');

        // Profil-Schema (Board T42 P2): Feld mit Auswahl anlegen, speichern (IDs vom Router), live in /api/config, zuruecksetzen.
        await page.click('[data-admin-tab="profile"]');
        await page.waitForSelector('#admin-schema-editor .admin-schema-field');
        await page.click('[data-admin-action="schema-add-field"]');
        const field = page.locator('.admin-schema-field').last();
        await field.locator('.admin-schema-head input').fill('eyeColor');
        await field.locator('.admin-schema-head select').selectOption('select');
        await field.locator('.admin-schema-langs').first().locator('input').nth(0).fill('Augenfarbe');
        await field.locator('.admin-schema-langs').first().locator('input').nth(1).fill('Eye colour');
        await field.locator('button', { hasText: 'Option hinzufügen' }).click();
        await page.locator('.admin-schema-field').last().locator('.admin-schema-option input').first().fill('yes');
        await page.locator('.admin-schema-field').last().locator('button', { hasText: 'Option hinzufügen' }).click();
        await page.locator('.admin-schema-field').last().locator('.admin-schema-option').nth(1).locator('input').first().fill('no');
        assert.match(await page.textContent('#admin-schema-preview'), /Augenfarbe/);
        await page.click('[data-admin-action="schema-save"]');
        await page.waitForSelector('#admin-schema-reset:not(.hidden)');
        const eyeColor = (await (await page.request.get(`${BASE_URL}/api/config`)).json()).profileSchemas.discovery.find(entry => entry.key === 'eyeColor');
        assert.ok(eyeColor && Number.isInteger(eyeColor.id), 'saved with an id');
        assert.deepEqual(eyeColor.options.map(option => option.value), ['yes', 'no']);
        assert.equal(await page.locator('.admin-schema-field').last().locator('.admin-schema-head input').evaluate(input => input.readOnly), true, 'saved key is fixed');
        await page.screenshot({ path: process.env.SCREENSHOT_DIR ? `${process.env.SCREENSHOT_DIR}/admin-schema.png` : '/tmp/admin-schema.png', fullPage: true });
        assert.equal(await page.isVisible('#admin-schema-builtin'), false, 'nothing of the default is missing');
        // Aelterer Panel-Stand ohne ein Standard-Feld (neue Version bringt "pronouns"): Hinweis + uebernehmen.
        await page.evaluate(() => {
            const box = document.getElementById('admin-schema-json');
            const value = JSON.parse(box.value);
            value.discovery = value.discovery.filter(entry => entry.key !== 'pronouns');
            box.value = JSON.stringify(value);
            box.closest('details')?.setAttribute('open', '');
        });
        await page.click('[data-admin-action="schema-json"]');
        await page.click('[data-admin-action="schema-save"]');
        await page.waitForSelector('#admin-schema-builtin:not(.hidden)');
        assert.match(await page.textContent('#admin-schema-builtin-text'), /pronouns/);
        await page.click('[data-admin-action="schema-add-builtin"]');
        await page.click('[data-admin-action="schema-save"]');
        await page.waitForSelector('#admin-schema-builtin.hidden', { state: 'attached' });
        const restored = (await (await page.request.get(`${BASE_URL}/api/config`)).json()).profileSchemas.discovery;
        assert.ok(restored.some(entry => entry.key === 'pronouns') && restored.some(entry => entry.key === 'eyeColor'), 'default field back, own field kept');
        assert.equal(restored.findIndex(entry => entry.key === 'pronouns'), restored.findIndex(entry => entry.key === 'age') + 1, 'at its default position');
        await page.click('[data-admin-action="schema-reset"]');
        await page.waitForSelector('#admin-schema-reset.hidden', { state: 'attached' });
        assert.equal((await (await page.request.get(`${BASE_URL}/api/config`)).json()).profileSchemas.discovery.some(entry => entry.key === 'eyeColor'), false);

        // Vererbung (Board T42 P6): Basis aus "discovery", "event" erbt und blendet "bio" aus.
        await page.waitForSelector('#admin-schema-inherit button');
        await page.locator('#admin-schema-inherit button', { hasText: 'Basis aus diesem Modus anlegen' }).click();
        await page.locator('#admin-schema-modes button', { hasText: /^event$/ }).click();
        await page.locator('#admin-schema-inherit button', { hasText: 'Von der Basis erben' }).click();
        await page.getByLabel('Über mich in diesem Modus zeigen').uncheck();
        await page.click('[data-admin-action="schema-save"]');
        await page.waitForSelector('#admin-schema-reset:not(.hidden)');
        const inherited = (await (await page.request.get(`${BASE_URL}/api/config`)).json()).profileSchemas;
        assert.equal(inherited.event.some(entry => entry.key === 'bio'), false, 'hidden in event');
        assert.equal(inherited.discovery.some(entry => entry.key === 'bio'), true, 'still in discovery');
        assert.equal(inherited.base, undefined);
        await page.click('[data-admin-action="schema-reset"]');
        await page.waitForSelector('#admin-schema-reset.hidden', { state: 'attached' });

        // Sperren: Peer sperren, in der Liste sehen, aufheben.
        await page.click('[data-admin-tab="bans"]');
        await page.waitForSelector('#admin-ban-list li');
        await page.fill('#admin-ban-value', 'e2e-banned-peer');
        await page.fill('#admin-ban-reason', 'E2E');
        await page.click('[data-admin-action="add-ban"]');
        await page.waitForSelector('#admin-ban-list li:has-text("e2e-banned-peer")');
        await page.click('#admin-ban-list li:has-text("e2e-banned-peer") [data-admin-action="lift-ban"]');
        for (let attempt = 0; attempt < 20 && (await page.textContent('#admin-ban-list')).includes('e2e-banned-peer'); attempt += 1) await page.waitForTimeout(250);
        assert.equal((await page.textContent('#admin-ban-list')).includes('e2e-banned-peer'), false, 'ban lifted');

        // Meldung aus der App (wie der Knopf nach einem Wasserzeichen-Treffer) -> Panel -> mit einem Klick sperren.
        const appPage = await context.newPage();
        appPage.on('pageerror', error => pageErrors.push(error.message));
        await appPage.goto(`${BASE_URL}/`);
        await appPage.waitForSelector('#complete-onboarding-btn', { state: 'visible', timeout: 20000 });
        const nameInput = appPage.locator('#onboarding-profile-form input').first();
        await nameInput.fill('Melder');
        await nameInput.dispatchEvent('change');
        await appPage.click('#complete-onboarding-btn');
        await appPage.waitForTimeout(2000);
        await appPage.evaluate(() => reportLeak('e2e-reported-peer', 30));
        await appPage.close();
        await page.click('[data-admin-tab="reports"]');
        await page.waitForSelector('#admin-report-list li:has-text("e2e-reported-peer")');
        assert.match(await page.textContent('#admin-report-list'), /30\/32/);
        assert.equal(await page.isVisible('#admin-report-badge'), true, 'badge for open reports');
        await page.click('#admin-report-list li:has-text("e2e-reported-peer") [data-report-action="ban"]');
        for (let attempt = 0; attempt < 20 && (await page.textContent('#admin-report-list')).includes('e2e-reported-peer'); attempt += 1) await page.waitForTimeout(250);
        assert.equal((await page.textContent('#admin-report-list')).includes('e2e-reported-peer'), false, 'report resolved');
        // Aufraeumen (geteilter E2E-Server): Sperre wieder aufheben.
        await page.click('[data-admin-tab="bans"]');
        await page.waitForSelector('#admin-ban-list li:has-text("e2e-reported-peer")');
        await page.click('#admin-ban-list li:has-text("e2e-reported-peer") [data-admin-action="lift-ban"]');
        for (let attempt = 0; attempt < 20 && (await page.textContent('#admin-ban-list')).includes('e2e-reported-peer'); attempt += 1) await page.waitForTimeout(250);

        // Abmelden, mit dem Passkey wieder anmelden.
        await page.click('#admin-logout');
        await page.waitForSelector('#admin-login:not(.hidden)');
        assert.equal(await page.textContent('#admin-login-title'), 'Anmelden');
        await page.click('#admin-login-btn');
        await page.waitForSelector('#admin-panel:not(.hidden)', { timeout: 15000 });

        assert.deepEqual(pageErrors, [], `no uncaught page errors: ${pageErrors.join(' | ')}`);
        console.log('E2E OK (admin panel)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
