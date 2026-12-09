import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { I18N_STUBS } from './i18n-stubs.js';

// "Nur zeigen fuer ..." (audience.js): kompakter Binaer-Code, Pruefung beim Betrachter.
const SCHEMA = [
    { key: 'displayName', type: 'string' },
    { key: 'age', type: 'number', min: 18, max: 99 },
    { key: 'role', type: 'select', options: ['Top', 'Bottom', 'Versatile', 'Side'] },
    { key: 'tribes', type: 'multiselect', options: ['Bear', 'Twink', 'Femme', 'Otter'] }
];

function loadAudience() {
    const context = { state: { myProfile: { fields: {} } }, PROFILE_SCHEMA: SCHEMA, btoa, atob, Math, Number, Array, String, Object, Set };
    vm.runInNewContext(readFileSync(new URL('../client/app/audience.js', import.meta.url), 'utf8'), Object.assign(context, I18N_STUBS));
    return context;
}

test('the rule is a short binary code, empty rule = no code', () => {
    const context = loadAudience();
    assert.equal(context.encodeAudience({ ranges: {}, options: {} }), null);
    const code = context.encodeAudience({ ranges: { age: { min: 21, max: 35 } }, options: { tribes: ['Twink', 'Femme'] } });
    assert.match(code, /^[A-Za-z0-9_-]+$/);
    assert.ok(code.length <= 12, `compact: ${code} (${code.length})`);
    const entries = [...context.decodeAudience(code)].map(entry => ({ ...entry }));
    assert.deepEqual(entries, [
        { id: 2, kind: 'range', min: 21, max: 35 },
        { id: 4, kind: 'mask', mask: 0b0110 }
    ]);
});

test('viewers: OR within a field, AND between fields, a missing own value does not match', () => {
    const context = loadAudience();
    const code = context.encodeAudience({ ranges: { age: { min: 21, max: 35 } }, options: { tribes: ['Twink', 'Femme'] } });
    assert.equal(context.audienceAllows(code, { age: 24, tribes: ['Femme', 'Otter'] }), true);
    assert.equal(context.audienceAllows(code, { age: 24, tribes: ['Bear'] }), false, 'wrong tribe');
    assert.equal(context.audienceAllows(code, { age: 40, tribes: ['Twink'] }), false, 'too old');
    assert.equal(context.audienceAllows(code, { tribes: ['Twink'] }), false, 'no age given');
    assert.equal(context.audienceAllows(context.encodeAudience({ options: { role: ['Top'] } }), { role: 'Top' }), true);
});

test('v2: rules follow stable field and option ids, not positions (Board T42 P1)', () => {
    const context = loadAudience();
    const withIds = [
        { key: 'displayName', type: 'string', id: 1 },
        { key: 'age', type: 'number', id: 2 },
        { key: 'role', type: 'select', id: 3, options: ['Top', 'Bottom', 'Versatile', 'Side'], optionIds: [1, 2, 3, 4] },
        { key: 'tribes', type: 'multiselect', id: 4, options: ['Bear', 'Twink', 'Femme', 'Otter'], optionIds: [1, 2, 3, 4] }
    ];
    const code = context.encodeAudience({ ranges: { age: { min: 21, max: 35 } }, options: { role: ['Top'], tribes: ['Femme'] } }, withIds);
    // Umsortiert, neues Feld vorne, Optionen umsortiert und eine neu: die Regel gilt unveraendert weiter.
    const reordered = [
        { key: 'height', type: 'number', id: 9 },
        withIds[3] && { ...withIds[3], options: ['Femme', 'Otter', 'Bear', 'Twink', 'Cub'], optionIds: [3, 4, 1, 2, 5] },
        { ...withIds[2], options: ['Side', 'Top', 'Bottom', 'Versatile'], optionIds: [4, 1, 2, 3] },
        withIds[1],
        withIds[0]
    ];
    assert.equal(context.audienceAllows(code, { age: 25, role: 'Top', tribes: ['Femme'] }, reordered), true);
    assert.equal(context.audienceAllows(code, { age: 25, role: 'Side', tribes: ['Femme'] }, reordered), false, 'role still applies');
    assert.equal(context.audienceAllows(code, { age: 25, role: 'Top', tribes: ['Cub'] }, reordered), false, 'tribes still applies');
    // Feld entfernt: dieser Teil entfaellt, der Rest gilt.
    const withoutRole = reordered.filter(field => field.key !== 'role');
    assert.equal(context.audienceAllows(code, { age: 25, role: 'Side', tribes: ['Femme'] }, withoutRole), true);
    assert.equal(context.audienceAllows(code, { age: 40, tribes: ['Femme'] }, withoutRole), false, 'age still applies');
    // Gewaehlte Option entfernt: dieser Teil entfaellt statt alle auszusperren.
    const withoutFemme = reordered.map(field => (field.key === 'tribes' ? { ...field, options: ['Bear'], optionIds: [1] } : field));
    assert.equal(context.audienceAllows(code, { age: 25, role: 'Top', tribes: ['Bear'] }, withoutFemme), true);
});

test('v1 codes (field number + fingerprint) are still read and mapped to ids', () => {
    const context = loadAudience();
    // v1-Code von Hand: Version 1, Fingerabdruck, Alter (Feld 1) 21-35, Rolle (Feld 2) Bit 0 = Top.
    const bytes = [1, context.audienceSchemaFingerprint(SCHEMA), 1 | 0x80, 21, 35, 2, 1, 0b0001];
    const code = Buffer.from(bytes).toString('base64url');
    assert.deepEqual([...context.decodeAudience(code, SCHEMA)].map(entry => ({ ...entry })), [
        { id: 2, kind: 'range', min: 21, max: 35 },
        { id: 3, kind: 'mask', mask: 0b0001 }
    ]);
    assert.equal(context.audienceAllows(code, { age: 25, role: 'Top' }, SCHEMA), true);
    assert.equal(context.audienceAllows(code, { age: 25, role: 'Bottom' }, SCHEMA), false);
    const changed = [...SCHEMA.slice(0, 2), { key: 'role', type: 'select', options: ['Top', 'Bottom'] }, SCHEMA[3]];
    assert.equal(context.decodeAudience(code, changed), null, 'v1 with another schema is ignored');
});

test('a broken code is ignored instead of applied wrongly', () => {
    const context = loadAudience();
    const code = context.encodeAudience({ options: { role: ['Top'] } });
    assert.equal(context.decodeAudience('!!'), null);
    assert.equal(context.decodeAudience(code.slice(0, -1)), null, 'truncated');
    assert.equal(context.audienceAllows(undefined, {}), true, 'no rule');
});
