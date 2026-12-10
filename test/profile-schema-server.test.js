import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignSchemaIds, validateProfileSchema, validateProfileSchemas } from '../server/profile-schema.js';

const base = [
    { key: 'displayName', label: 'Name', type: 'string' },
    { key: 'role', label: 'Rolle', type: 'select', options: ['A', 'B'] }
];

test('profile schema ids: implicit position ids are kept, new ones go above the high-water mark', () => {
    const first = assignSchemaIds({ discovery: [base[1], base[0], { key: 'x', label: 'X' }] }, { discovery: base });
    assert.deepEqual(first.discovery.map(field => field.id), [2, 1, 3]);
    assert.deepEqual(first.discovery[0].options.map(option => [option.id, option.value]), [[1, 'A'], [2, 'B']]);
    // x wieder entfernt, y neu: bekommt 4, nicht 3.
    const second = assignSchemaIds({ discovery: [first.discovery[1], { ...first.discovery[0], options: [{ id: 2, value: 'B' }, { value: 'C' }] }, { key: 'y', label: 'Y' }] },
        { discovery: first.discovery }, first._ids);
    assert.equal(second.discovery[2].id, 4);
    assert.deepEqual(second.discovery[1].options.map(option => option.id), [2, 3], 'option A (1) removed, C gets 3');
    const { schemas } = validateProfileSchemas(second, ['discovery']);
    assert.equal(schemas.discovery.length, 3);
});

test('profile schema ids: full id space falls back to the smallest free id', () => {
    const options = Array.from({ length: 31 }, (_, index) => ({ id: index + 2, value: `o${index + 2}` }));
    const result = assignSchemaIds({ d: [base[0], { key: 'many', label: 'M', type: 'select', options: [...options, { value: 'new' }] }] },
        {}, { d: { field: 2, options: { many: 32 } } });
    assert.equal(result.d[1].options.at(-1).id, 1);
});

test('profile schema validation rejects broken schemas', () => {
    assert.throws(() => validateProfileSchema([{ key: 'a', label: 'A' }]), /displayName/);
    assert.throws(() => validateProfileSchema([...base, { key: 'role', label: 'R' }]), /twice/);
    assert.throws(() => validateProfileSchema([...base, { key: 'bad key', label: 'R' }]), /key/);
    assert.throws(() => validateProfileSchema([...base, { key: 's', label: 'S', type: 'select', options: [] }]), /options/);
    assert.throws(() => validateProfileSchema([...base, { key: 'n', label: 'N', type: 'number', min: 5, max: 1 }]), /min/);
    assert.throws(() => validateProfileSchema([{ ...base[0], id: 2 }, base[1]]), /used twice/);
    assert.throws(() => validateProfileSchemas({ discovery: base }, ['discovery', 'chat']), /Missing/);
    assert.throws(() => validateProfileSchemas({ discovery: base, other: base }, ['discovery']), /Unknown/);
});

test('profile schema validation: new types and options (Board T42 P3)', () => {
    const ok = [...base,
        { key: 'smoker', label: 'S', type: 'boolean', required: true, filterable: false },
        { key: 'seeking', label: 'R', type: 'range', min: 18, max: 99, hint: { de: 'Alter', en: 'Age' } },
        { key: 'birthday', label: 'B', type: 'date', min: 18, section: 'Ueber mich' },
        { key: 'height', label: 'H', type: 'measure', unit: 'cm', placeholder: '180' },
        { key: 'about', label: 'A', type: 'description', maxLength: 500 }];
    assert.equal(validateProfileSchema(ok).length, ok.length);
    assert.throws(() => validateProfileSchema([...base, { key: 'h', label: 'H', type: 'measure' }]), /unit/);
    assert.throws(() => validateProfileSchema([...base, { key: 'h', label: 'H', required: 'yes' }]), /required/);
    assert.throws(() => validateProfileSchema([...base, { key: 'h', label: 'H', maxLength: 0 }]), /maxLength/);
    assert.throws(() => validateProfileSchema([...base, { key: 'h', label: 'H', hint: { de: 3 } }]), /hint/);
});

test('profile schema validation: conditions (Board T42 P5)', () => {
    const schema = extra => [...base, { key: 'smoker', label: 'S', type: 'boolean' }, ...extra];
    assert.ok(validateProfileSchema(schema([{ key: 'often', label: 'O', showIf: { field: 'smoker', equals: true } }, { key: 'pos', label: 'P', showIf: { field: 'role', in: ['A'] } }])));
    assert.throws(() => validateProfileSchema(schema([{ key: 'x', label: 'X', showIf: { field: 'nope', in: ['A'] } }])), /unknown field/);
    assert.throws(() => validateProfileSchema(schema([{ key: 'x', label: 'X', showIf: { field: 'role', in: ['C'] } }])), /not an option/);
    assert.throws(() => validateProfileSchema(schema([{ key: 'x', label: 'X', showIf: { field: 'smoker', in: ['A'] } }])), /equals/);
    assert.throws(() => validateProfileSchema(schema([{ key: 'x', label: 'X', showIf: { field: 'displayName', in: ['A'] } }])), /only choices/);
    assert.throws(() => validateProfileSchema([...base,
        { key: 'a', label: 'A', type: 'select', options: ['1'], showIf: { field: 'b', in: ['1'] } },
        { key: 'b', label: 'B', type: 'select', options: ['1'], showIf: { field: 'a', in: ['1'] } }]), /loop/);
});

// Board T42 P6: Vererbung.
test('profile schema inheritance: base + extends/add/hide/override resolve to lists, ids share one space', async () => {
    const { resolveProfileSchemas, usesInheritance } = await import('../server/profile-schema.js');
    const raw = {
        base: [{ key: 'displayName', label: 'Name' }, { key: 'age', label: 'Alter', type: 'number' }, { key: 'bio', label: 'Bio', type: 'description' }],
        discovery: { extends: 'base', add: [{ key: 'role', label: 'Rolle', type: 'select', options: ['A', 'B'] }] },
        event: { extends: 'discovery', hide: ['bio'], override: { age: { required: true, label: 'Alter (Event)' } } },
        chat: [{ key: 'displayName', label: 'Name' }]
    };
    assert.equal(usesInheritance(raw), true);
    assert.equal(usesInheritance({ chat: raw.chat }), false);
    const withIds = assignSchemaIds(raw, {}, {}, {});
    assert.deepEqual(withIds.base.map(field => field.id), [1, 2, 3]);
    assert.equal(withIds.discovery.add[0].id, 4, 'additions never reuse a base id');
    const { schemas } = validateProfileSchemas(withIds, ['discovery', 'event', 'chat']);
    assert.deepEqual(schemas.discovery.map(field => field.key), ['displayName', 'age', 'bio', 'role']);
    assert.deepEqual(schemas.event.map(field => field.key), ['displayName', 'age', 'role']);
    assert.equal(schemas.event[1].required, true);
    assert.equal(schemas.event[1].label, 'Alter (Event)');
    assert.deepEqual(schemas.event.map(field => field.id), [1, 2, 4], 'ids follow the fields');
    // Neues Basisfeld spaeter: ueber allen bisherigen IDs.
    const later = assignSchemaIds({ ...withIds, base: [...withIds.base, { key: 'city', label: 'Stadt' }] }, withIds, withIds._ids, schemas);
    assert.equal(later.base.at(-1).id, 5);
    assert.equal(later.discovery.add[0].id, 4, 'existing additions keep theirs');

    assert.throws(() => resolveProfileSchemas({ ...raw, event: { extends: 'event' } }), /loop/);
    assert.throws(() => resolveProfileSchemas({ ...raw, event: { extends: 'base', hide: ['displayName'] } }), /displayName/);
    assert.throws(() => resolveProfileSchemas({ ...raw, event: { extends: 'base', override: { age: { type: 'string' } } } }), /cannot be changed/);
    assert.throws(() => resolveProfileSchemas({ ...raw, event: { extends: 'base', override: { nope: { label: 'x' } } } }), /not an inherited/);
    assert.throws(() => resolveProfileSchemas({ discovery: { extends: 'base' } }), /base: missing/);
    assert.throws(() => resolveProfileSchemas({ ...raw, event: { extends: 'base', extra: 1 } }), /unknown keys/);
});

// Das Standard-Dating-Schema: gueltig, alte Felder behalten ihre fruehere Positions-ID (Profile + Regeln).
test('default dating schema is valid and keeps the ids of the original fields', async () => {
    const { defaultDatingSchema } = await import('../server/default-profile-schema.js');
    validateProfileSchema(defaultDatingSchema, 'default');
    const original = ['displayName', 'age', 'role', 'height', 'weight', 'bodyType', 'tribes', 'lookingFor', 'relationship', 'bio'];
    original.forEach((key, index) => assert.equal(defaultDatingSchema.find(field => field.key === key).id, index + 1, key));
    // Werte alter Auswahlfelder unveraendert (gespeicherte Profile).
    assert.deepEqual(defaultDatingSchema.find(field => field.key === 'role').options, ['Top', 'Bottom', 'Versatile', 'Side']);
    assert.ok(defaultDatingSchema.length <= 50, 'fits the profile payload limit');
    // Hobbys vs. Interessen: entfernte Options-IDs von "interests" werden nie neu vergeben.
    const interests = defaultDatingSchema.find(field => field.key === 'interests');
    const hobbies = defaultDatingSchema.find(field => field.key === 'hobbies');
    assert.equal(interests.id, 28);
    const ids = interests.options.map(option => option.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const moved of [1, 2, 3, 4, 6, 8, 9, 10, 11, 16, 17, 18, 19, 21]) assert.ok(!ids.includes(moved), `option id ${moved} stays retired`);
    assert.equal(interests.options.find(option => option.value === 'politics').id, 15, 'kept options keep their id');
    assert.ok(hobbies.options.some(option => option.value === 'cooking') && !interests.options.some(option => option.value === 'cooking'));
    assert.equal(new Set(defaultDatingSchema.map(field => field.id)).size, defaultDatingSchema.length, 'field ids unique');
});
