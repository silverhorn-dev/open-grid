import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { buildApp } from '../server/app.js';
import { createStore } from '../server/database.js';
import { I18N_STUBS } from './i18n-stubs.js';

function loadClientConfig() {
    const storage = new Map();
    const context = {
        window: {
            location: { origin: 'https://grid.example', protocol: 'https:', host: 'grid.example', search: '' },
            localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
            sessionStorage: { getItem: () => null, setItem: () => {} },
            crypto: globalThis.crypto
        },
        document: { getElementById: () => null, querySelector: () => null, documentElement: { dataset: {}, style: { setProperty: () => {} }, classList: { toggle: () => {}, add: () => {}, remove: () => {} } } },
        localStorage: { getItem: () => null, setItem: () => {} },
        navigator: {},
        console
    };
    vm.runInNewContext(readFileSync(new URL('../client/app/config.js', import.meta.url), 'utf8'), Object.assign(context, I18N_STUBS));
    return context;
}

// Regression: die eingebauten Schemas haben Labels je Sprache ({ de, en }); der Client verwarf deshalb
// alle Schemas vom Router, und "Nur Chat" bekam nie sein schlankes Profil.
test('the built-in profile schemas from the router pass the client check, chat keeps its slim schema', async () => {
    const store = createStore(':memory:');
    const app = await buildApp({ store, buildVersion: 'x', buildTimestamp: 'y' });
    try {
        const { profileSchemas } = (await app.inject({ method: 'GET', url: '/api/config' })).json();
        const client = loadClientConfig();
        const normalized = client.normalizeProfileSchemas(profileSchemas);
        assert.deepEqual(Object.keys(normalized).sort(), Object.keys(profileSchemas).sort());
        assert.deepEqual(normalized.chat.map(field => field.key), ['displayName', 'status']);
        assert.equal(typeof normalized.discovery[0].label, 'object', 'labels per language stay intact');
        assert.throws(() => client.validateProfileSchema([{ key: 'x', label: { de: 1 } }]), /key and label/);
        assert.throws(() => client.validateProfileSchema([{ key: 'x' }]), /key and label/);
        assert.ok(client.validateProfileSchema([{ key: 'x', label: 'Plain' }]));
    } finally {
        await app.close();
        store.close();
    }
});

test('option objects are normalized: values stay a plain list, ids and labels kept; ids must be unique (Board T42 P1)', () => {
    const client = loadClientConfig();
    const [name, role] = client.validateProfileSchema([
        { key: 'displayName', label: 'Name', type: 'string', id: 4 },
        { key: 'role', label: 'Rolle', type: 'select', id: 9, options: [{ id: 3, value: 'Top', label: { de: 'Oben', en: 'Top' } }, 'Bottom'] }
    ]);
    assert.equal(name.id, 4);
    assert.deepEqual([...role.options], ['Top', 'Bottom']);
    assert.deepEqual([...role.optionIds], [3, 2]);
    assert.equal(client.optionLabel(role, 'Top'), 'Oben');
    assert.equal(client.optionLabel(role, 'Bottom'), 'Bottom');
    assert.throws(() => client.validateProfileSchema([{ key: 'a', label: 'A', id: 2 }, { key: 'b', label: 'B', id: 2 }]), /used twice/);
    assert.throws(() => client.validateProfileSchema([{ key: 'a', label: 'A', id: 300 }]), /invalid id/);
    assert.throws(() => client.validateProfileSchema([{ key: 'r', label: 'R', type: 'select', options: [{ id: 1, value: 'x' }, { id: 1, value: 'y' }] }]), /option id/);
});

// Board T42 P3: neue Typen, Anzeige und was nach aussen geht.
test('new field types: values are formatted per type, conditions are checked', () => {
    const client = loadClientConfig();
    const schema = client.validateProfileSchema([
        { key: 'displayName', label: 'Name' },
        { key: 'smoker', label: 'Raucher', type: 'boolean' },
        { key: 'seeking', label: 'Sucht Alter', type: 'range', min: 18, max: 99 },
        { key: 'birthday', label: 'Geburtstag', type: 'date', min: 18, required: true },
        { key: 'height', label: 'Groesse', type: 'measure', unit: 'cm', filterable: false, hint: { de: 'in cm', en: 'in cm' }, section: 'Koerper' }
    ]);
    const field = key => schema.find(entry => entry.key === key);
    assert.equal(client.ageFromDate('2000-06-15', new Date(2026, 5, 14)), 25, 'day before the birthday');
    assert.equal(client.ageFromDate('2000-06-15', new Date(2026, 5, 15)), 26);
    assert.equal(client.ageFromDate('kaputt'), null);
    assert.deepEqual({ ...client.parseRangeValue('25-40') }, { min: 25, max: 40 });
    assert.deepEqual({ ...client.parseRangeValue('25-') }, { min: 25, max: null });
    assert.equal(client.parseRangeValue('-'), null);
    assert.equal(client.formatRangeValue(25, null), '25-');
    assert.equal(client.formatProfileValue(field('seeking'), '25-40'), '25–40');
    assert.equal(client.formatProfileValue(field('smoker'), true), client.t('profile.yes'));
    assert.match(client.formatProfileValue(field('height'), 180), /180 cm/);
    assert.throws(() => client.validateProfileSchema([{ key: 'displayName', label: 'N' }, { key: 'x', label: 'X', showIf: { field: 'x', in: ['a'] } }]), /showIf/);
    assert.throws(() => client.validateProfileSchema([{ key: 'displayName', label: 'N' }, { key: 'x', label: 'X', showIf: { field: 'y', equals: 'yes' } }]), /showIf/);
    assert.throws(() => client.validateProfileSchema([{ key: 'displayName', label: 'N' }, { key: 'x', label: 'X', visibility: 'secret' }]), /visibility/);
});
