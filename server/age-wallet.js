import { createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, randomBytes, sign, X509Certificate } from 'node:crypto';
import { pemToDers } from './age-trust.js';

// ================= SIGNIERTE WALLET-ANFRAGEN (Google Wallet / Sparkasse, Board T2 Option D) =================
// Google Wallet nimmt nur signierte OpenID4VP-Anfragen an (`openid4vp-v1-signed`): JWS mit dem
// Zertifikat des Betreibers (`x5c`), das Google nach dem Onboarding ausstellt. Die Antwort kommt
// verschluesselt (`dc_api.jwt`, JWE mit ECDH-ES an einen Schluessel, den der Router je Anfrage erzeugt).
// Alles nur mit node:crypto. Der private Signaturschluessel liegt verschluesselt in der Datenbank
// (Live-Einstellung AGE_EUDI_SIGNING, wie das OIDC-Secret) und verlaesst den Router nie; die
// Zertifikatsanfrage (CSR) fuer Google erzeugt der Router selbst (createCsr).

const b64url = value => Buffer.from(value).toString('base64url');
const b64 = value => Buffer.from(value).toString('base64');

// ----- Einstellung -----
// { privateKey: PEM (EC P-256), certificate: PEM-Kette (Blatt zuerst) | null, rpMetadata: gw_rp_metadata_bytes | null,
//   encrypt: true (Antwort verschluesselt, Standard) }. Ohne Zertifikat (nur Schluessel + CSR) ist noch nichts aktiv.
export function parseWalletSigning(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error('AGE_EUDI_SIGNING must be a JSON object');
    const unknown = Object.keys(value).filter(key => !['privateKey', 'certificate', 'rpMetadata', 'encrypt'].includes(key));
    if (unknown.length) throw new Error(`AGE_EUDI_SIGNING: unknown keys ${unknown.join(', ')}`);
    if (typeof value.privateKey !== 'string' || !value.privateKey.includes('PRIVATE KEY')) throw new Error('AGE_EUDI_SIGNING.privateKey must be a PEM private key');
    let key;
    try {
        key = createPrivateKey(value.privateKey);
    } catch {
        throw new Error('AGE_EUDI_SIGNING.privateKey cannot be read');
    }
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('AGE_EUDI_SIGNING.privateKey must be EC P-256');
    let chain = [];
    if (value.certificate) {
        chain = pemToDers(value.certificate);
        if (!chain.length) throw new Error('AGE_EUDI_SIGNING.certificate must be PEM');
        const leaf = new X509Certificate(chain[0]);
        const fromKey = createPublicKey(key).export({ format: 'jwk' });
        const fromCert = leaf.publicKey.export({ format: 'jwk' });
        if (fromKey.x !== fromCert.x || fromKey.y !== fromCert.y) throw new Error('AGE_EUDI_SIGNING: certificate does not belong to the private key');
    }
    if (value.rpMetadata !== undefined && value.rpMetadata !== null && !(typeof value.rpMetadata === 'string' && /^[A-Za-z0-9_-]{1,8192}={0,2}$/.test(value.rpMetadata))) {
        throw new Error('AGE_EUDI_SIGNING.rpMetadata must be the base64url string from Google');
    }
    if (value.encrypt !== undefined && typeof value.encrypt !== 'boolean') throw new Error('AGE_EUDI_SIGNING.encrypt must be true or false');
    return { privateKey: value.privateKey, certificate: value.certificate || null, rpMetadata: value.rpMetadata || null, encrypt: value.encrypt !== false, key, chain };
}

// Anzeige im Panel: nie der Schluessel, vom Zertifikat nur Name und Laufzeit.
export function describeWalletSigning(value) {
    if (!value) return null;
    let certificate = null;
    try {
        const leaf = value.certificate ? new X509Certificate(pemToDers(value.certificate)[0]) : null;
        certificate = leaf ? { subject: leaf.subject.replaceAll('\n', ', '), issuer: leaf.issuer.replaceAll('\n', ', '), validTo: leaf.validTo, clientId: clientIdOf(leaf.raw) } : null;
    } catch {
        certificate = null;
    }
    return { privateKeySet: Boolean(value.privateKey), certificate, rpMetadata: value.rpMetadata || null, encrypt: value.encrypt !== false };
}

export const clientIdOf = leafDer => `x509_hash:${b64url(createHash('sha256').update(leafDer).digest())}`;

// Android-App als Herkunft: "android:apk-key-hash:<Standard-Base64 von SHA-256 des Signaturzertifikats, ohne =>".
export function androidOrigins(fingerprints = []) {
    return fingerprints.map(fingerprint => {
        const bytes = Buffer.from(String(fingerprint).replaceAll(':', ''), 'hex');
        // Wie Android selbst (Credential Manager, Passkeys): Base64url ohne Auffuellung.
        return bytes.length === 32 ? `android:apk-key-hash:${bytes.toString('base64url')}` : null;
    }).filter(Boolean);
}

// RFC 7638: SHA-256 ueber die kanonische Form (nur crv, kty, x, y in dieser Reihenfolge).
export function jwkThumbprint(jwk) {
    return createHash('sha256').update(JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y })).digest();
}

// Schluessel fuer die verschluesselte Antwort, je Anfrage neu.
export function createResponseKey() {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = publicKey.export({ format: 'jwk' });
    return { privateKey, jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, use: 'enc', kid: '1', alg: 'ECDH-ES' } };
}

// JWS (compact, ES256) der Anfrage. request = { response_type, nonce, dcql_query, ... } aus eudiRequest.
export function signWalletRequest({ request, signing, origins, responseKey }) {
    const header = { alg: 'ES256', typ: 'oauth-authz-req+jwt', kid: '1', x5c: signing.chain.map(der => b64(der)) };
    const payload = {
        ...request,
        client_id: clientIdOf(signing.chain[0]),
        response_mode: responseKey ? 'dc_api.jwt' : 'dc_api',
        expected_origins: origins,
        client_metadata: {
            ...(responseKey ? { jwks: { keys: [responseKey.jwk] }, encrypted_response_enc_values_supported: ['A128GCM', 'A256GCM'] } : {}),
            vp_formats_supported: { mso_mdoc: { deviceauth_alg_values: [-7], issuerauth_alg_values: [-7] } },
            ...(signing.rpMetadata ? { gw_rp_metadata_bytes: signing.rpMetadata } : {})
        }
    };
    const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
    const signature = sign('sha256', Buffer.from(input), { key: signing.key, dsaEncoding: 'ieee-p1363' });
    return `${input}.${b64url(signature)}`;
}

// ----- JWE (RFC 7516/7518): ECDH-ES direkt, A128GCM oder A256GCM -----
const ENC_BITS = { A128GCM: 128, A256GCM: 256 };

function lengthPrefixed(bytes) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return Buffer.concat([length, bytes]);
}

// Concat KDF (NIST SP 800-56A, RFC 7518 4.6.2), eine Runde reicht fuer bis zu 256 Bit.
export function concatKdf(sharedSecret, enc, apu, apv) {
    const bits = ENC_BITS[enc];
    const suppPub = Buffer.alloc(4);
    suppPub.writeUInt32BE(bits);
    const info = Buffer.concat([lengthPrefixed(Buffer.from(enc)), lengthPrefixed(apu), lengthPrefixed(apv), suppPub]);
    return createHash('sha256').update(Buffer.concat([Buffer.from([0, 0, 0, 1]), sharedSecret, info])).digest().subarray(0, bits / 8);
}

export function decryptWalletResponse(compact, privateKey) {
    const parts = String(compact).split('.');
    if (parts.length !== 5) throw new Error('Response is not a compact JWE');
    const [protectedHeader, encryptedKey, iv, ciphertext, tag] = parts;
    const header = JSON.parse(Buffer.from(protectedHeader, 'base64url').toString('utf8'));
    if (header.alg !== 'ECDH-ES' || encryptedKey !== '') throw new Error(`Unsupported JWE algorithm ${header.alg}`);
    if (!ENC_BITS[header.enc]) throw new Error(`Unsupported JWE encryption ${header.enc}`);
    if (header.epk?.kty !== 'EC' || header.epk?.crv !== 'P-256') throw new Error('JWE needs an ephemeral P-256 key');
    const ephemeral = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: header.epk.x, y: header.epk.y }, format: 'jwk' });
    const shared = diffieHellman({ privateKey, publicKey: ephemeral });
    const key = concatKdf(shared, header.enc, Buffer.from(header.apu || '', 'base64url'), Buffer.from(header.apv || '', 'base64url'));
    const decipher = createDecipheriv(`aes-${ENC_BITS[header.enc]}-gcm`, key, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(protectedHeader, 'ascii'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const plain = Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]);
    return JSON.parse(plain.toString('utf8'));
}

// Gegenstueck fuer Tests (spielt die Wallet): verschluesselt an den oeffentlichen Schluessel der Anfrage.
export function encryptWalletResponseForTest(payload, recipientJwk, { enc = 'A128GCM', apu = '', apv = '' } = {}) {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const epk = publicKey.export({ format: 'jwk' });
    const shared = diffieHellman({ privateKey, publicKey: createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: recipientJwk.x, y: recipientJwk.y }, format: 'jwk' }) });
    const header = { alg: 'ECDH-ES', enc, epk: { kty: 'EC', crv: 'P-256', x: epk.x, y: epk.y }, ...(apu ? { apu } : {}), ...(apv ? { apv } : {}) };
    const protectedHeader = b64url(JSON.stringify(header));
    const key = concatKdf(shared, enc, Buffer.from(apu, 'base64url'), Buffer.from(apv, 'base64url'));
    const iv = randomBytes(12);
    const cipher = createCipheriv(`aes-${ENC_BITS[enc]}-gcm`, key, iv);
    cipher.setAAD(Buffer.from(protectedHeader, 'ascii'));
    const ciphertext = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(payload))), cipher.final()]);
    return [protectedHeader, '', b64url(iv), b64url(ciphertext), b64url(cipher.getAuthTag())].join('.');
}

// ----- Zertifikatsanfrage (PKCS#10) fuer das Google-Onboarding -----
// Minimaler DER-Bau: SEQUENCE { certificationRequestInfo, sha256WithECDSA, signature }.
function der(tag, ...contents) {
    const body = Buffer.concat(contents);
    let length;
    if (body.length < 0x80) length = Buffer.from([body.length]);
    else if (body.length < 0x100) length = Buffer.from([0x81, body.length]);
    else length = Buffer.from([0x82, body.length >> 8, body.length & 0xff]);
    return Buffer.concat([Buffer.from([tag]), length, body]);
}
const OIDS = { C: '2.5.4.6', O: '2.5.4.10', OU: '2.5.4.11', CN: '2.5.4.3', ecdsaWithSHA256: '1.2.840.10045.4.3.2' };
function oid(dotted) {
    const parts = dotted.split('.').map(Number);
    const bytes = [parts[0] * 40 + parts[1]];
    for (const part of parts.slice(2)) {
        const chunk = [];
        let value = part;
        do {
            chunk.unshift(value & 0x7f);
            value = Math.floor(value / 128);
        } while (value > 0);
        bytes.push(...chunk.map((byte, index) => (index < chunk.length - 1 ? byte | 0x80 : byte)));
    }
    return der(0x06, Buffer.from(bytes));
}

export function createCsr({ privateKey, subject }) {
    const key = typeof privateKey === 'string' ? createPrivateKey(privateKey) : privateKey;
    const names = ['C', 'O', 'OU', 'CN'].filter(field => subject?.[field]).map(field => {
        const value = String(subject[field]).trim();
        if (!value || value.length > 64) throw new Error(`CSR: ${field} must be 1-64 characters`);
        if (field === 'C' && !/^[A-Z]{2}$/.test(value)) throw new Error('CSR: C must be a two-letter country code');
        // Land als PrintableString, sonst UTF8String.
        return der(0x31, der(0x30, oid(OIDS[field]), der(field === 'C' ? 0x13 : 0x0c, Buffer.from(value, 'utf8'))));
    });
    if (!subject?.CN) throw new Error('CSR: CN is required');
    const spki = createPublicKey(key).export({ format: 'der', type: 'spki' });
    const info = der(0x30, der(0x02, Buffer.from([0])), der(0x30, ...names), spki, der(0xa0));
    const signature = sign('sha256', info, { key, dsaEncoding: 'der' });
    const request = der(0x30, info, der(0x30, oid(OIDS.ecdsaWithSHA256)), der(0x03, Buffer.concat([Buffer.from([0]), signature])));
    return `-----BEGIN CERTIFICATE REQUEST-----\n${b64(request).match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE REQUEST-----\n`;
}

export function createSigningKey() {
    return generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'pem', type: 'pkcs8' });
}
