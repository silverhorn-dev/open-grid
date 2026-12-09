// End-to-End: neue Feldtypen im Profil-Formular (Board T42 P3). Ja/Nein, Von-bis, Datum (geht nur als Alter
// raus), Mass mit Einheit, Abschnitt und Hinweis; Pflichtfeld verhindert das Speichern ueber den Knopf.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function waitFor(page, predicate, arg, timeout = 20000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeout) {
        if (await page.evaluate(predicate, arg).catch(() => false)) return;
        await page.waitForTimeout(200);
    }
    throw new Error(`Timed out waiting for ${predicate}`);
}

async function main() {
    if (process.env.MOBILE || process.env.OFFLINE) return;
    const browser = await chromium.launch();
    const pageErrors = [];
    try {
        const page = await (await browser.newContext({ locale: 'de-DE', viewport: { width: 1280, height: 900 } })).newPage();
        page.on('pageerror', error => pageErrors.push(error.message));
        await page.goto(`${BASE_URL}/`);
        await page.waitForSelector('#complete-onboarding-btn', { state: 'visible', timeout: 20000 });
        const onboardingName = page.locator('#onboarding-profile-form input').first();
        await onboardingName.fill('Kim');
        await onboardingName.dispatchEvent('change');
        await page.click('#complete-onboarding-btn');
        await waitFor(page, () => Boolean(state.ws && state.ws.readyState === 1));

        // Schema mit den neuen Typen fuer alle Bereiche (wie es der Router liefern wuerde).
        await page.evaluate(() => {
            const schema = validateProfileSchema([
                { key: 'displayName', label: 'Name', type: 'string', maxLength: 30 },
                { key: 'smoker', label: { de: 'Raucher', en: 'Smoker' }, type: 'boolean', section: { de: 'Gewohnheiten', en: 'Habits' } },
                { key: 'seeking', label: 'Sucht Alter', type: 'range', min: 18, max: 99, hint: { de: 'Von–bis in Jahren', en: 'From–to in years' } },
                { key: 'birthday', label: 'Geburtstag', type: 'date', min: 18, required: true },
                { key: 'height', label: 'Größe', type: 'measure', unit: 'cm', min: 100, max: 250, placeholder: '180' },
                { key: 'phone', label: 'Telefon', type: 'string', visibility: 'friends' },
                { key: 'howOften', label: 'Wie oft', type: 'select', options: ['selten', 'täglich'], showIf: { field: 'smoker', equals: true } }
            ]);
            for (const mode of Object.keys(PROFILE_SCHEMAS)) PROFILE_SCHEMAS[mode] = schema;
            PROFILE_SCHEMA = schema;
        });
        await page.locator('[data-tab-btn="editprofile"]:visible').first().click();
        await page.evaluate(() => renderProfileForm());
        const form = page.locator('#dynamic-profile-form');
        assert.match(await form.textContent(), /Gewohnheiten/, 'section heading');
        assert.match(await form.textContent(), /Von–bis in Jahren/, 'hint');
        assert.equal(await form.locator('input').first().getAttribute('maxlength'), '30');

        // Pflichtfeld fehlt: Speichern-Knopf speichert nicht.
        const versionBefore = await page.evaluate(() => state.myProfile.version);
        await form.locator('[data-profile-field="smoker"]').selectOption('false');
        await page.click('#profile-save-btn');
        await page.waitForTimeout(300);
        assert.equal(await page.evaluate(() => state.myProfile.version), versionBefore, 'required field blocks saving');

        await form.locator('[data-profile-field="seeking"] [data-bound="min"]').fill('25');
        await form.locator('[data-profile-field="seeking"] [data-bound="min"]').dispatchEvent('change');
        await form.locator('[data-profile-field="seeking"] [data-bound="max"]').fill('40');
        await form.locator('[data-profile-field="seeking"] [data-bound="max"]').dispatchEvent('change');
        // Zu jung (Mindestalter 18): wird abgelehnt.
        const birthday = form.locator('input[type="date"]');
        const tooYoung = await page.evaluate(() => `${new Date().getFullYear() - 10}-01-01`);
        await birthday.evaluate((input, value) => { input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); }, tooYoung);
        assert.equal(await page.evaluate(() => state.myProfile.fields.birthday), undefined, 'below the minimum age is refused');
        const born = await page.evaluate(() => `${new Date().getFullYear() - 31}-01-01`);
        await birthday.evaluate((input, value) => { input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); }, born);
        const height = form.locator('input[type="number"][placeholder="180"]');
        await height.fill('400');
        await height.dispatchEvent('change');
        assert.equal(await height.inputValue(), '250', 'measure is clamped to max');

        await page.click('#profile-save-btn');
        await waitFor(page, versionBefore => state.myProfile.version > versionBefore, versionBefore);
        const stored = await page.evaluate(() => state.myProfile.fields);
        assert.equal(stored.smoker, false);
        assert.equal(stored.seeking, '25-40');
        assert.equal(stored.birthday, born, 'the date stays on the device');
        assert.equal(stored.height, 250);

        // Nach aussen: nur das Alter, kein Datum.
        const outgoing = await page.evaluate(() => activeSchemaFields(null));
        assert.equal(outgoing.birthday, 31, 'born on 1 January 31 years ago');
        assert.equal(JSON.stringify(outgoing).includes(born), false);
        const shown = await page.evaluate(() => ['smoker', 'seeking', 'birthday', 'height']
            .map(key => formatProfileValue(PROFILE_SCHEMA.find(field => field.key === key), activeSchemaFields(null)[key])));
        assert.deepEqual(shown.slice(0, 2), ['Nein', '25–40']);
        assert.match(shown[2], /Jahre/);
        assert.match(shown[3], /250 cm/);

        // Sichtbarkeit je Feld (Board T42 P4): Schema "nur Freunde" ist fest, eigene Wahl macht strenger.
        assert.match(await form.textContent(), /nur Freunde/, 'fixed level shown with a lock');
        assert.deepEqual(await form.locator('[data-field-visibility="height"] option').evaluateAll(options => options.map(option => option.value)), ['all', 'matches', 'friends']);
        await form.locator('[data-field-visibility="height"]').selectOption('matches');
        await page.waitForSelector('#profile-save-bar:not(.hidden)');
        await page.evaluate(() => { editingProfilePart().fields.phone = '0123'; });
        await page.click('#profile-save-btn');
        await waitFor(page, () => document.getElementById('profile-save-bar').classList.contains('hidden'));
        const toStranger = await page.evaluate(() => buildProfilePayloadFor('stranger-peer').fields);
        assert.equal(toStranger.height, undefined, 'own choice: matches only');
        assert.equal(toStranger.phone, undefined, 'schema: friends only');
        assert.equal(toStranger.smoker, false);
        assert.equal(await page.evaluate(() => state.myProfile.fieldVisibility.height), 'matches');

        // Bedingte Felder (Board T42 P5): "Wie oft" nur bei Raucher = Ja; ausgeblendet geht es nicht raus.
        assert.equal(await form.locator('[data-profile-key="howOften"]').count(), 0, 'hidden while smoker = no');
        await form.locator('[data-profile-field="smoker"]').selectOption('true');
        await form.locator('[data-profile-key="howOften"] select:not([data-field-visibility])').selectOption('täglich');
        await page.click('#profile-save-btn');
        await waitFor(page, () => document.getElementById('profile-save-bar').classList.contains('hidden'));
        assert.equal(await page.evaluate(() => buildProfilePayloadFor('stranger-peer').fields.howOften), 'täglich');
        await form.locator('[data-profile-field="smoker"]').selectOption('false');
        assert.equal(await form.locator('[data-profile-key="howOften"]').count(), 0, 'hidden again');
        await page.click('#profile-save-btn');
        await waitFor(page, () => document.getElementById('profile-save-bar').classList.contains('hidden'));
        assert.equal(await page.evaluate(() => buildProfilePayloadFor('stranger-peer').fields.howOften), undefined, 'hidden values are not sent');

        assert.deepEqual(pageErrors, [], `no uncaught page errors: ${pageErrors.join(' | ')}`);
        console.log('E2E OK (profile field types)');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error('E2E FAILED', error);
    process.exit(1);
});
