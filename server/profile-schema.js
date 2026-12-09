// ================= PROFIL-SCHEMA (Pruefung, IDs; Board T42) =================
// Ein Schema je App-Modus ({ discovery: [...], chat: [...] }). Der Router prueft es so streng wie der Client
// (client/app/config.js validateProfileSchema) und vergibt beim Speichern aus dem Admin-Panel feste IDs:
// Felder 1-127, Optionen 1-32 je Feld. Was es schon gab, behaelt seine ID (auch die fruehere implizite
// "Position + 1", damit bestehende "Nur zeigen fuer"-Regeln gueltig bleiben); neue Felder/Optionen bekommen
// eine ID, die nie wiederverwendet wird (Hochwasser je Modus in `_ids`).

// Typen wie client/app/config.js PROFILE_FIELD_TYPES (P3: boolean, range, date, measure).
export const PROFILE_FIELD_TYPES = ['string', 'number', 'select', 'multiselect', 'description', 'tag', 'boolean', 'range', 'date', 'measure'];
const TEXT_OPTIONS = ['hint', 'section', 'placeholder'];
const BOOLEAN_OPTIONS = ['required', 'filterable'];
const MAX_FIELDS = 60;
const MAX_OPTIONS = 32;
const MAX_TEXT = 200;
const KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

function validText(value, max = MAX_TEXT) {
    if (typeof value === 'string') return value.length > 0 && value.length <= max;
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0
        && Object.entries(value).every(([lang, text]) => /^[a-z]{2}$/.test(lang) && typeof text === 'string' && text.length <= max);
}

// Naechste ID ueber dem Hochwasser; ist das Ende erreicht, die kleinste freie (selten, Regeln dazu entfallen dann).
function nextId(mark, used, limit) {
    const next = Math.max(mark, ...used, 0) + 1;
    if (next <= limit) return next;
    for (let id = 1; id <= limit; id += 1) if (!used.has(id)) return id;
    return limit + 1;
}

const fieldIdOf = (field, index) => (Number.isInteger(field?.id) ? field.id : index + 1);
const optionValueOf = option => String(option && typeof option === 'object' ? option.value : option);
const optionIdOf = (option, index) => (option && typeof option === 'object' && Number.isInteger(option.id) ? option.id : index + 1);

// Ein Schema (Liste) pruefen; wirft mit einem lesbaren Grund.
export function validateProfileSchema(schema, mode = 'schema') {
    if (!Array.isArray(schema) || schema.length === 0) throw new Error(`${mode}: must be a non-empty list of fields`);
    if (schema.length > MAX_FIELDS) throw new Error(`${mode}: at most ${MAX_FIELDS} fields`);
    const keys = new Set();
    const ids = new Set();
    schema.forEach((field, index) => {
        if (!field || typeof field !== 'object' || Array.isArray(field)) throw new Error(`${mode}: field ${index + 1} is not an object`);
        if (typeof field.key !== 'string' || !KEY_PATTERN.test(field.key)) throw new Error(`${mode}: field ${index + 1} needs a key (letters, digits, _)`);
        if (keys.has(field.key)) throw new Error(`${mode}: key ${field.key} is used twice`);
        keys.add(field.key);
        if (!validText(field.label)) throw new Error(`${mode}.${field.key}: label must be text or { de, en }`);
        const type = field.type || 'string';
        if (!PROFILE_FIELD_TYPES.includes(type)) throw new Error(`${mode}.${field.key}: unsupported type ${type}`);
        if (field.id !== undefined && !(Number.isInteger(field.id) && field.id >= 1 && field.id <= 127)) throw new Error(`${mode}.${field.key}: id must be 1-127`);
        const id = fieldIdOf(field, index);
        if (ids.has(id)) throw new Error(`${mode}.${field.key}: id ${id} is used twice`);
        ids.add(id);
        for (const bound of ['min', 'max']) {
            if (field[bound] !== undefined && !Number.isFinite(field[bound])) throw new Error(`${mode}.${field.key}: ${bound} must be a number`);
        }
        if (Number.isFinite(field.min) && Number.isFinite(field.max) && field.min > field.max) throw new Error(`${mode}.${field.key}: min is above max`);
        for (const option of TEXT_OPTIONS) {
            if (field[option] !== undefined && !validText(field[option])) throw new Error(`${mode}.${field.key}: ${option} must be text or { de, en }`);
        }
        for (const option of BOOLEAN_OPTIONS) {
            if (field[option] !== undefined && typeof field[option] !== 'boolean') throw new Error(`${mode}.${field.key}: ${option} must be true or false`);
        }
        if (field.maxLength !== undefined && !(Number.isInteger(field.maxLength) && field.maxLength >= 1 && field.maxLength <= 5000)) throw new Error(`${mode}.${field.key}: maxLength must be 1-5000`);
        if (field.unit !== undefined && !(typeof field.unit === 'string' && field.unit.length >= 1 && field.unit.length <= 10)) throw new Error(`${mode}.${field.key}: unit must be short text`);
        if (field.visibility !== undefined && !['all', 'matches', 'friends'].includes(field.visibility)) throw new Error(`${mode}.${field.key}: visibility must be all, matches or friends`);
        if (field.visibility !== undefined && field.visibility !== 'all' && field.key === 'displayName') throw new Error(`${mode}.displayName: is always visible`);
        if (type === 'measure' && !field.unit) throw new Error(`${mode}.${field.key}: measure needs a unit (e.g. cm, kg)`);
        if (['select', 'multiselect'].includes(type)) {
            if (!Array.isArray(field.options) || field.options.length === 0) throw new Error(`${mode}.${field.key}: needs options`);
            if (field.options.length > MAX_OPTIONS) throw new Error(`${mode}.${field.key}: at most ${MAX_OPTIONS} options`);
            const values = new Set();
            const optionIds = new Set();
            field.options.forEach((option, position) => {
                const value = optionValueOf(option);
                if (!value || value.length > MAX_TEXT || value === 'undefined') throw new Error(`${mode}.${field.key}: option ${position + 1} needs a value`);
                if (values.has(value)) throw new Error(`${mode}.${field.key}: option ${value} is used twice`);
                values.add(value);
                if (option && typeof option === 'object') {
                    if (option.id !== undefined && !(Number.isInteger(option.id) && option.id >= 1 && option.id <= MAX_OPTIONS)) throw new Error(`${mode}.${field.key}: option ids must be 1-32`);
                    if (option.label !== undefined && !validText(option.label)) throw new Error(`${mode}.${field.key}: option label must be text or { de, en }`);
                }
                const optionId = optionIdOf(option, position);
                if (optionIds.has(optionId)) throw new Error(`${mode}.${field.key}: option id ${optionId} is used twice`);
                optionIds.add(optionId);
            });
        }
    });
    if (!keys.has('displayName')) throw new Error(`${mode}: the field displayName is required`);
    validateConditions(schema, mode);
    return schema;
}

// Bedingte Felder (P5): showIf { field, in: [Optionswerte] } fuer Auswahlen, { field, equals: true|false }
// fuer Ja/Nein; das Bezugsfeld muss im selben Schema stehen, keine Kreise.
function validateConditions(schema, mode) {
    const byKey = new Map(schema.map(field => [field.key, field]));
    for (const field of schema) {
        const condition = field.showIf;
        if (condition === undefined) continue;
        const where = `${mode}.${field.key}: showIf`;
        if (!condition || typeof condition !== 'object' || Array.isArray(condition)) throw new Error(`${where} must be an object`);
        if (field.key === 'displayName') throw new Error(`${where}: displayName is always shown`);
        const parent = byKey.get(condition.field);
        if (!parent || parent === field) throw new Error(`${where} names an unknown field`);
        const parentType = parent.type || 'string';
        if (parentType === 'boolean') {
            if (typeof condition.equals !== 'boolean' || 'in' in condition) throw new Error(`${where} needs equals: true or false`);
        } else if (['select', 'multiselect'].includes(parentType)) {
            const values = new Set((parent.options || []).map(optionValueOf));
            if (!Array.isArray(condition.in) || !condition.in.length || 'equals' in condition) throw new Error(`${where} needs in: [values]`);
            for (const value of condition.in) if (!values.has(String(value))) throw new Error(`${where}: ${value} is not an option of ${parent.key}`);
        } else {
            throw new Error(`${where}: only choices and yes/no can be conditions`);
        }
        // Kreise (a -> b -> a) ausschliessen.
        const seen = new Set([field.key]);
        for (let current = parent; current?.showIf; current = byKey.get(current.showIf.field)) {
            if (seen.has(current.key)) throw new Error(`${where} forms a loop`);
            seen.add(current.key);
        }
    }
}

// { mode: schema } fuer die erlaubten Modi pruefen; `_ids` (Hochwasser) wird abgetrennt.
export function validateProfileSchemas(value, modes) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('PROFILE_SCHEMAS must be an object keyed by app mode');
    const { _ids: ids = {}, ...schemas } = value;
    for (const mode of Object.keys(schemas)) {
        if (!modes.includes(mode)) throw new Error(`Unknown app mode ${mode}`);
        validateProfileSchema(schemas[mode], mode);
    }
    for (const mode of modes) if (!schemas[mode]) throw new Error(`Missing schema for ${mode}`);
    return { schemas, ids: ids && typeof ids === 'object' ? ids : {} };
}

// Feste IDs vergeben (Speichern aus dem Panel). previous = bisher gueltige Schemas, previousIds = Hochwasser.
export function assignSchemaIds(value, previous = {}, previousIds = {}) {
    const { _ids: ignored, ...schemas } = value || {};
    const result = {};
    const highWater = {};
    for (const [mode, schema] of Object.entries(schemas)) {
        if (!Array.isArray(schema)) {
            result[mode] = schema;
            continue;
        }
        const before = Array.isArray(previous?.[mode]) ? previous[mode] : [];
        const beforeByKey = new Map(before.map((field, index) => [field.key, { field, id: fieldIdOf(field, index) }]));
        const marks = { field: 0, options: {}, ...(previousIds?.[mode] || {}) };
        marks.options = { ...(previousIds?.[mode]?.options || {}) };
        // Hochwasser auch aus dem bisherigen Schema (z. B. erster Panel-Stand nach der Umgebungsvariable).
        before.forEach((field, index) => {
            marks.field = Math.max(marks.field, fieldIdOf(field, index));
            (Array.isArray(field.options) ? field.options : []).forEach((option, position) => {
                marks.options[field.key] = Math.max(marks.options[field.key] || 0, optionIdOf(option, position));
            });
        });
        const taken = new Set(schema.map(field => field?.id).filter(Number.isInteger));
        result[mode] = schema.map(field => {
            if (!field || typeof field !== 'object') return field;
            const old = beforeByKey.get(field.key);
            let id = field.id;
            if (!Number.isInteger(id)) {
                id = old && !taken.has(old.id) ? old.id : nextId(marks.field, taken, 127);
                taken.add(id);
            }
            marks.field = Math.min(127, Math.max(marks.field, id));
            if (!Array.isArray(field.options)) return { ...field, id };
            const oldOptions = new Map((Array.isArray(old?.field.options) ? old.field.options : [])
                .map((option, position) => [optionValueOf(option), optionIdOf(option, position)]));
            const usedOptionIds = new Set(field.options.map(option => (option && typeof option === 'object' ? option.id : undefined)).filter(Number.isInteger));
            let optionMark = marks.options[field.key] || 0;
            const options = field.options.map(option => {
                const isObject = option && typeof option === 'object';
                const value = optionValueOf(option);
                let optionId = isObject ? option.id : undefined;
                if (!Number.isInteger(optionId)) {
                    const known = oldOptions.get(value);
                    optionId = Number.isInteger(known) && !usedOptionIds.has(known) ? known : nextId(optionMark, usedOptionIds, MAX_OPTIONS);
                    usedOptionIds.add(optionId);
                }
                optionMark = Math.min(MAX_OPTIONS, Math.max(optionMark, optionId));
                return { ...(isObject ? option : {}), id: optionId, value };
            });
            marks.options[field.key] = optionMark;
            return { ...field, id, options };
        });
        highWater[mode] = marks;
    }
    return { ...result, _ids: highWater };
}
