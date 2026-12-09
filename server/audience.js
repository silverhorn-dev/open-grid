// ================= "NUR ZEIGEN FUER ..." AM ROUTER =================
// Derselbe Code wie in client/app/audience.js (test/audience-parity.test.js prueft den Gleichlauf).
// Der Router wertet Regeln nie fuer Betrachter aus; er mischt nur die Mindestwerte des Betreibers
// (`AUDIENCE_MINIMUM`) in jeden Karten-Code, auch in Karten ohne eigene Regel. So kann auch eine
// veraenderte App des Besitzers den Mindestwert nicht entfernen.
// Code v2 (Board T42 P1): haengt an stabilen IDs statt an Positionen. Feld-ID `id` (1-127, sonst Position + 1),
// Options-ID (`{ id, value }`, sonst Position + 1; Bit = ID - 1, hoechstens 32). Kein Schema-Fingerabdruck mehr:
// unbekannte Felder/Optionen werden beim Pruefen einzeln ignoriert, der Rest der Regel gilt weiter.
// v1 (Feldnummer + Fingerabdruck) wird weiter gelesen und beim naechsten Kodieren zu v2.
const AUDIENCE_VERSION = 2;
const AUDIENCE_VERSION_1 = 1;

const isFilterable = field => field?.type === 'number' || ['select', 'multiselect'].includes(field?.type);

export function schemaFieldId(field, index) {
    return Number.isInteger(field?.id) && field.id >= 1 && field.id <= 127 ? field.id : index + 1;
}

// Optionen als Text oder { id, value, label } -> [{ id, value }].
export function schemaOptions(field) {
    return (Array.isArray(field?.options) ? field.options : []).map((option, index) => {
        const value = option && typeof option === 'object' ? option.value : option;
        const id = option && typeof option === 'object' && Number.isInteger(option.id) && option.id >= 1 && option.id <= 32 ? option.id : index + 1;
        return { id, value: String(value) };
    }).filter(option => option.id <= 32);
}

export function audienceSchemaFingerprint(schema) {
    const text = (schema || []).map((field, index) => (
        isFilterable(field) ? `${index}:${field.key}:${field.type}:${schemaOptions(field).map(option => option.value).join(',')}` : ''
    )).join('|');
    let hash = 0x811c9dc5;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return (hash ^ (hash >>> 8) ^ (hash >>> 16) ^ (hash >>> 24)) & 0xff;
}

function toCode(bytes) {
    return Buffer.from(bytes).toString('base64url');
}

function readEntries(bytes, position) {
    const entries = [];
    while (position < bytes.length) {
        const head = bytes[position];
        const id = head & 0x7f;
        if (head & 0x80) {
            if (position + 3 > bytes.length) return null;
            entries.push({ id, kind: 'range', min: bytes[position + 1], max: bytes[position + 2] });
            position += 3;
        } else {
            const length = bytes[position + 1];
            if (!(length >= 1 && length <= 4) || position + 2 + length > bytes.length) return null;
            let mask = 0;
            for (let byte = 0; byte < length; byte += 1) mask = (mask | (bytes[position + 2 + byte] << (8 * byte))) >>> 0;
            entries.push({ id, kind: 'mask', mask });
            position += 2 + length;
        }
    }
    return entries;
}

// Code -> [{ id, kind: 'range', min, max } | { id, kind: 'mask', mask }] (id = Feld-ID, Bits = Options-ID - 1).
export function decodeAudience(code, schema) {
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{2,64}$/.test(code)) return null;
    const bytes = [...Buffer.from(code, 'base64url')];
    if (bytes[0] === AUDIENCE_VERSION) return readEntries(bytes, 1);
    if (bytes[0] !== AUDIENCE_VERSION_1 || bytes[1] !== audienceSchemaFingerprint(schema)) return null;
    // v1: Feldnummer + Bits nach Position -> IDs des aktuellen (passenden) Schemas.
    const entries = readEntries(bytes, 2);
    if (!entries) return null;
    return entries.map(entry => {
        const field = (schema || [])[entry.id];
        if (!field) return null;
        const id = schemaFieldId(field, entry.id);
        if (entry.kind === 'range') return { ...entry, id };
        let mask = 0;
        schemaOptions(field).forEach((option, position) => {
            if ((entry.mask >>> position) & 1) mask = (mask | (1 << (option.id - 1))) >>> 0;
        });
        return { id, kind: 'mask', mask };
    }).filter(Boolean);
}

export function encodeEntries(entries) {
    const bytes = [AUDIENCE_VERSION];
    [...entries].sort((left, right) => left.id - right.id).forEach(entry => {
        if (entry.kind === 'range') {
            bytes.push(entry.id | 0x80, entry.min, entry.max);
            return;
        }
        if (!entry.mask) return;
        const length = entry.mask > 0xffffff ? 4 : entry.mask > 0xffff ? 3 : entry.mask > 0xff ? 2 : 1;
        bytes.push(entry.id, length);
        for (let byte = 0; byte < length; byte += 1) bytes.push((entry.mask >>> (8 * byte)) & 0xff);
    });
    return bytes.length > 1 ? toCode(bytes) : null;
}

// Regel { ranges: { key: { min, max } }, options: { key: [werte] } } -> Eintraege (nur feste Werte).
export function ruleToEntries(rule, schema) {
    const entries = [];
    (schema || []).forEach((field, index) => {
        if (!isFilterable(field)) return;
        const id = schemaFieldId(field, index);
        if (field.type === 'number') {
            const range = rule?.ranges?.[field.key];
            if (!range || (!Number.isFinite(range.min) && !Number.isFinite(range.max))) return;
            const clamp = value => Math.max(0, Math.min(255, Math.round(value)));
            entries.push({ id, kind: 'range', min: clamp(Number.isFinite(range.min) ? range.min : 0), max: clamp(Number.isFinite(range.max) ? range.max : 255) });
            return;
        }
        const wanted = rule?.options?.[field.key];
        if (!Array.isArray(wanted) || !wanted.length) return;
        let mask = 0;
        schemaOptions(field).forEach(option => {
            if (wanted.includes(option.value)) mask = (mask | (1 << (option.id - 1))) >>> 0;
        });
        if (mask) entries.push({ id, kind: 'mask', mask });
    });
    return entries;
}

export function encodeAudience(rule, schema) {
    return encodeEntries(ruleToEntries(rule, schema));
}

// AUDIENCE_MINIMUM (JSON, wie eine Regel, nur feste Werte) gegen das Schema pruefen.
export function parseAudienceMinimum(value, schema) {
    if (!value) return null;
    let rule;
    try {
        rule = typeof value === 'string' ? JSON.parse(value) : value;
    } catch {
        throw new Error('AUDIENCE_MINIMUM must be JSON.');
    }
    const entries = ruleToEntries(rule, schema);
    return entries.length ? entries : null;
}

// Code des Besitzers (oder keiner) + Mindestwerte -> Code fuer die Karte. Bereiche werden enger
// (min = max(min), max = min(max)), Auswahlen geschnitten; fehlt ein Feld, gilt der Mindestwert.
// Ungueltiger oder fremder Code des Besitzers zaehlt wie keine Regel.
export function applyAudienceMinimum(code, minimum, schema) {
    if (!minimum) return code || null;
    const entries = decodeAudience(code, schema) || [];
    for (const required of minimum) {
        const existing = entries.find(entry => entry.id === required.id && entry.kind === required.kind);
        if (!existing) {
            entries.push({ ...required });
        } else if (required.kind === 'range') {
            existing.min = Math.max(existing.min, required.min);
            existing.max = Math.min(existing.max, required.max);
        } else {
            existing.mask = (existing.mask & required.mask) >>> 0 || required.mask;
        }
    }
    return encodeEntries(entries);
}
