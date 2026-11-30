import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import { buildApp, parseAppModes, parseClientDefaults, parseMediaKeyEpochMinutes, parseProfileSchemas, resolveStunServers } from '../server/app.js';
import { createStore } from '../server/database.js';
import { decodeGeohash, encodeGeohash, geohashNeighbours } from '../server/geohash.js';

let app;
let store;
const peerTokens = new Map();
const peerSigningKeys = new Map();

function registrationPayload(peerId, registrationId, overrides = {}) {
    let signingKeys = peerSigningKeys.get(peerId);
    if (!signingKeys) {
        signingKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        peerSigningKeys.set(peerId, signingKeys);
    }
    const authToken = overrides.authToken
        || peerTokens.get(peerId)
        || randomBytes(32).toString('base64url');
    const proofPayload = JSON.stringify({ peerId, registrationId, authToken });
    return {
        peerId,
        registrationId,
        geohash: 'u10j2k',
        ...overrides,
        authToken,
        registrationProof: {
            publicKey: signingKeys.publicKey.export({ format: 'jwk' }),
            signature: sign(
                'sha256',
                Buffer.from(proofPayload),
                { key: signingKeys.privateKey, dsaEncoding: 'ieee-p1363' }
            ).toString('base64')
        }
    };
}

async function registerPeer(peerId, registrationId = `registration-${peerId}`) {
    const payload = registrationPayload(peerId, registrationId);
    const response = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload
    });
    assert.equal(response.statusCode, 200);
    const { authToken } = response.json();
    peerTokens.set(peerId, authToken);
    return authToken;
}

function authHeaders(peerId) {
    return { authorization: `Bearer ${peerTokens.get(peerId)}` };
}

beforeEach(async () => {
    peerTokens.clear();
    peerSigningKeys.clear();
    store = createStore(':memory:');
    app = await buildApp({
        store,
        buildVersion: 'test-build',
        buildTimestamp: '2026-10-21T00:00:00.000Z'
    });
});

afterEach(async () => {
    await app.close();
    store.close();
});

test('offers a TCP TURN transport so UDP-blocked networks can relay', async () => {
    const previousSecret = process.env.TURN_SECRET;
    const previousServer = process.env.TURN_SERVER;
    process.env.TURN_SECRET = 'a'.repeat(40);
    process.env.TURN_SERVER = 'turn.example.test';
    try {
        const response = await app.inject({ method: 'GET', url: '/api/ice-config' });
        assert.equal(response.statusCode, 200);
        assert.equal(response.json().turnEnabled, true);
        const turn = response.json().iceServers.find(server => Array.isArray(server.urls));
        assert.ok(turn, 'expected a TURN entry with multiple urls');

        // Ohne transport=tcp gibt es in UDP-blockierten Netzen keinen Relay-Pfad.
        assert.ok(turn.urls.some(url => url.endsWith('?transport=tcp')));
        assert.ok(turn.urls.some(url => url.endsWith('?transport=udp')));
        // Jede URL muss den Transport explizit benennen (RFC 7065 default waere UDP).
        assert.ok(turn.urls.every(url => url.includes('?transport=')));
        // Der coturn-Name darf nach der Ablaufzeit keinen weiteren Doppelpunkt enthalten.
        assert.equal(turn.username.split(':').length, 2);
        // STUN laeuft ueber den eigenen coturn, nicht ueber einen fremden Dienst.
        assert.deepEqual(response.json().iceServers[0], { urls: 'stun:turn.example.test:3478' });
    } finally {
        if (previousSecret === undefined) delete process.env.TURN_SECRET;
        else process.env.TURN_SECRET = previousSecret;
        if (previousServer === undefined) delete process.env.TURN_SERVER;
        else process.env.TURN_SERVER = previousServer;
    }
});

test('resolves STUN servers without leaking to third parties when avoidable', () => {
    assert.deepEqual(resolveStunServers('none', 'turn.example.test'), []);
    assert.deepEqual(resolveStunServers('stun.example.test:3478'), [{ urls: 'stun:stun.example.test:3478' }]);
    assert.deepEqual(resolveStunServers('', 'turn.example.test', '5349'), [{ urls: 'stun:turn.example.test:5349' }]);
    assert.deepEqual(resolveStunServers('', ''), [{ urls: 'stun:stun.l.google.com:19302' }]);
});

test('LAN mode hands out no STUN/TURN servers', async () => {
    const lanApp = await buildApp({ store: createStore(':memory:'), buildVersion: 'x', buildTimestamp: 'y', lanMode: 'true' });
    const ice = (await lanApp.inject({ method: 'GET', url: '/api/ice-config' })).json();
    assert.deepEqual(ice.iceServers, []);
    assert.equal(ice.lanMode, true);
    assert.equal((await lanApp.inject({ method: 'GET', url: '/api/config' })).json().lanMode, true);
    await lanApp.close();
});

test('reports that TURN is disabled when the server configuration is incomplete', async () => {
    const previousSecret = process.env.TURN_SECRET;
    const previousServer = process.env.TURN_SERVER;
    delete process.env.TURN_SECRET;
    process.env.TURN_SERVER = 'turn.example.test';
    try {
        const response = await app.inject({ method: 'GET', url: '/api/ice-config' });
        assert.equal(response.statusCode, 200);
        const body = response.json();

        // Der Client darf einen reinen STUN-Fallback nicht als TURN-Erfolg werten.
        assert.equal(body.turnEnabled, false);
        assert.match(body.reason, /TURN_SECRET/);
        assert.ok(!body.iceServers.some(server => String(server.urls).includes('turn:')));
    } finally {
        if (previousSecret === undefined) delete process.env.TURN_SECRET;
        else process.env.TURN_SECRET = previousSecret;
        if (previousServer === undefined) delete process.env.TURN_SERVER;
        else process.env.TURN_SERVER = previousServer;
    }
});

test('reports the server time and the media key epoch', async () => {
    const timedApp = await buildApp({
        store: createStore(':memory:'),
        buildVersion: 'test-build',
        buildTimestamp: '2026-10-21T00:00:00.000Z',
        mediaKeyEpochMinutes: 5,
        now: () => 1_000_000_000
    });
    const response = await timedApp.inject({ method: 'GET', url: '/api/time' });
    assert.deepEqual(response.json(), {
        now: 1_000_000_000,
        epoch: 3333,
        epochMs: 300_000,
        epochEndsAt: 1_000_200_000
    });
    await timedApp.close();

    assert.equal(parseMediaKeyEpochMinutes('180'), 180);
    assert.equal(parseMediaKeyEpochMinutes(undefined), 5);
    assert.equal(parseMediaKeyEpochMinutes('0'), 5);
    assert.equal(parseMediaKeyEpochMinutes('999999'), 10080);
});

test('core page of the android app: same shell with role "core", the normal app has no role', async () => {
    const core = await app.inject({ method: 'GET', url: '/core.html' });
    assert.equal(core.statusCode, 200);
    assert.match(core.body, /<html data-role="core" lang="de"/);
    assert.equal(core.headers['content-security-policy'], (await app.inject({ method: 'GET', url: '/' })).headers['content-security-policy']);
    for (const url of ['/', '/chat', '/index.html']) assert.doesNotMatch((await app.inject({ method: 'GET', url })).body, /data-role=/, url);
});

test('serves the app offline-ready without external CDNs', async () => {
    const index = await app.inject({ method: 'GET', url: '/' });
    assert.doesNotMatch(index.body, /cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|placehold\.co/);
    assert.match(index.body, /\/client\/tailwind\.css\?v=/);
    assert.match(index.body, /\/vendor\/fontawesome\/css\/all\.min\.css/);

    const worker = await app.inject({ method: 'GET', url: '/sw.js' });
    assert.doesNotMatch(worker.body, /__ASSET_VERSION__|__PRECACHE_URLS__/);
    const precache = JSON.parse(worker.body.match(/const PRECACHE_URLS = (\[.*?\]);/)[1]);
    assert.ok(precache.includes('/'));
    assert.ok(precache.includes('/core.html'), 'core page of the app starts offline too');
    assert.ok(precache.some(url => url.startsWith('/client/tailwind.css?v=')));
    assert.ok(precache.some(url => url.endsWith('.woff2')));
    assert.ok(!precache.some(url => url.endsWith('.ttf')));

    // Jede vorab gecachte Datei muss ausgeliefert werden.
    for (const url of precache) {
        const response = await app.inject({ method: 'GET', url });
        assert.equal(response.statusCode, 200, url);
    }
    assert.match(index.body, /rel="apple-touch-icon" href="\/client\/icon-180\.png"/);
    // Die Schriftgroessen-Einstellung haengt an dieser Regel.
    const styles = await app.inject({ method: 'GET', url: '/client/styles.css' });
    assert.match(styles.body, /\.chat-bubble \{\s*font-size: var\(--chat-font-size/);
    assert.match(styles.body, /#chat-messages \{\s*touch-action: pan-y/);
    const icon = await app.inject({ method: 'GET', url: '/client/icon-180.png' });
    assert.equal(icon.headers['content-type'], 'image/png');
    assert.equal(icon.rawPayload.subarray(1, 4).toString(), 'PNG');
    assert.ok(precache.includes('/client/icon-192.png'));
    const font = await app.inject({ method: 'GET', url: precache.find(url => url.endsWith('.woff2')) });
    assert.equal(font.headers['content-type'], 'font/woff2');
});

test('serves the app shell for client routes', async () => {
    for (const url of ['/grid', '/chat', '/chat/peer-a', '/profile', '/settings', '/cloud']) {
        const response = await app.inject({ method: 'GET', url });
        assert.equal(response.statusCode, 200, url);
        assert.match(response.body, /\/client\/app\/router\.js\?v=/, url);
    }
    assert.equal((await app.inject({ method: 'GET', url: '/chat/peer-a/extra' })).statusCode, 404);
});

test('serves the app shell and all client modules', async () => {
    const indexResponse = await app.inject({ method: 'GET', url: '/' });
    assert.equal(indexResponse.statusCode, 200);
    assert.match(indexResponse.body, /test-build/);
    assert.doesNotMatch(indexResponse.body, /\{\{(versionTag|timestamp|assetVersion)\}\}/);
    assert.match(indexResponse.body, /\/client\/crypto\.client\.js\?v=test-build-2026-10-21T00%3A00%3A00\.000Z/);
    assert.match(indexResponse.body, /\/client\/grid\.client\.js\?v=test-build-2026-10-21T00%3A00%3A00\.000Z/);
    assert.match(indexResponse.body, /\/client\/p2p\.client\.js\?v=test-build-2026-10-21T00%3A00%3A00\.000Z/);
    assert.match(indexResponse.body, /\/client\/app\/main\.js\?v=test-build-2026-10-21T00%3A00%3A00\.000Z/);
    assert.match(indexResponse.body, /profile-onboarding-modal/);

    // Jede im App-Shell referenzierte Datei muss vom Server ausgeliefert werden.
    const assetPaths = [...indexResponse.body.matchAll(/(?:src|href)="(\/client\/[^"?]+)\?v=/g)].map(match => match[1]);
    assert.ok(assetPaths.length >= 12);
    let appSource = '';
    for (const path of assetPaths) {
        const response = await app.inject({ method: 'GET', url: path });
        assert.equal(response.statusCode, 200, path);
        assert.match(response.headers['content-type'], path.endsWith('.css') ? /text\/css/ : path.endsWith('.svg') ? /image\/svg\+xml/ : /text\/javascript/);
        assert.ok(response.body.length > 100, path);
        appSource += response.body;
    }
    assert.match(appSource, /indexedDB\.open\('OpenGridDB_Live', 9\)/);
    assert.match(appSource, /createObjectStore\('albums'/);
    assert.match(appSource, /canPeerAccessImage\(peerId, imageId\)/);
    assert.match(appSource, /createObjectStore\('localProfile'/);
    assert.match(appSource, /createObjectStore\('chatOperations'/);
    assert.match(appSource, /putDatabaseRecord\('localProfile'/);
    assert.match(appSource, /if \(!hasLocalProfile\) \{[^}]*await openProfileOnboarding\(\)/);
    assert.match(appSource, /id: 'identity-key'/);
    assert.match(appSource, /async function refreshChatControls\(\)/);
    assert.match(appSource, /function rememberChatPeer\(peerId\)/);

    // Seit H4 liegen Sync und Pfad C in delivery.client.js.
    const p2pClient = {
        body: (await app.inject({ method: 'GET', url: '/client/p2p.client.js' })).body
            + (await app.inject({ method: 'GET', url: '/client/delivery.client.js' })).body
    };
    assert.match(p2pClient.body, /recentOperationIds: operations\.slice\(0, 20\)/);
    assert.match(p2pClient.body, /CHAT_SYNC_INVENTORY/);
    assert.match(p2pClient.body, /fetch\(`\$\{API_BASE\}\/api\/cache`/);
    assert.match(p2pClient.body, /fetchQueuedCacheMessages/);
    assert.match(p2pClient.body, /response\.status === 403/);
    assert.match(p2pClient.body, /handleIncomingImageResponse\(peerId, payload\.imageId/);
    assert.match(p2pClient.body, /requestedVersion !== version/);
    assert.match(p2pClient.body, /finally \{\s*state\.cacheFetchInFlight = false;/);
    assert.doesNotMatch(p2pClient.body, /profile\.signedEnvelope\s*=/);
});

test('registers peers, protects newer registrations, and creates removal tombstones', async () => {
    const firstRegistration = registrationPayload('peer-a', 'registration-old', {
        thumbnail: 'encrypted-thumbnail-placeholder',
        name: 'Alice'
    });

    const firstResponse = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: firstRegistration
    });
    assert.equal(firstResponse.statusCode, 200);
    peerTokens.set('peer-a', firstResponse.json().authToken);
    const secondRegistration = registrationPayload('peer-a', 'registration-new', {
        thumbnail: 'encrypted-thumbnail-placeholder',
        name: 'Alice'
    });
    await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: secondRegistration
    });

    const staleUnregister = await app.inject({
        method: 'DELETE',
        url: '/api/register?peerId=peer-a&registrationId=registration-old&geohash=u10j2k',
        headers: authHeaders('peer-a')
    });
    assert.equal(staleUnregister.json().removed, 0);

    const visibleGrid = await app.inject({
        method: 'GET',
        url: '/api/grid?geohash=u10j2k'
    });
    assert.equal(visibleGrid.json().count, 1);

    const currentUnregister = await app.inject({
        method: 'DELETE',
        url: '/api/register?peerId=peer-a&registrationId=registration-new&geohash=u10j2k',
        headers: authHeaders('peer-a')
    });
    assert.equal(currentUnregister.json().removed, 1);

    const emptyGrid = await app.inject({
        method: 'GET',
        url: '/api/grid?geohash=u10j2k'
    });
    assert.equal(emptyGrid.json().count, 0);
    assert.deepEqual(emptyGrid.json().removedPeerIds, ['peer-a']);
});

async function reregister(peerId, overrides) {
    const response = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: registrationPayload(peerId, `registration-${peerId}`, overrides)
    });
    assert.equal(response.statusCode, 200);
    return response;
}

async function gridPeerIds(query = 'geohash=u10j2k') {
    const response = await app.inject({ method: 'GET', url: `/api/grid?${query}` });
    assert.equal(response.statusCode, 200);
    return response.json();
}

test('grid entries carry a fingerprint of the registered signing key', async () => {
    await registerPeer('peer-fp');
    const { createHash } = await import('node:crypto');
    const jwk = peerSigningKeys.get('peer-fp').publicKey.export({ format: 'jwk' });
    const entry = (await gridPeerIds()).peers.find(peer => peer.id === 'peer-fp');
    assert.equal(entry.keyFp, createHash('sha256').update(`${jwk.x}.${jwk.y}`).digest('base64url').slice(0, 22));
});

test('hides silent peers from the grid and tombstones them for other clients', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    assert.deepEqual((await gridPeerIds()).peers.map(peer => peer.id), ['peer-a', 'peer-b']);

    await reregister('peer-a', { silent: true });
    const silentGrid = await gridPeerIds();
    assert.deepEqual(silentGrid.peers.map(peer => peer.id), ['peer-b']);
    assert.deepEqual(silentGrid.removedPeerIds, ['peer-a']);
    assert.equal(store.isPeerSilent('peer-a'), true);

    await reregister('peer-a', { silent: false });
    const visibleGrid = await gridPeerIds();
    assert.deepEqual(visibleGrid.peers.map(peer => peer.id), ['peer-a', 'peer-b']);
    assert.deepEqual(visibleGrid.removedPeerIds, []);

    const invalid = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: registrationPayload('peer-a', 'registration-peer-a', { silent: 'yes' })
    });
    assert.equal(invalid.statusCode, 400);
});

test('clamps the configurable grid TTL between 1 and 60 minutes', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    const now = Date.now();
    await reregister('peer-a', { ttlMinutes: 0.1 });
    await reregister('peer-b', { ttlMinutes: 600 });

    const ids = (offsetMinutes) => store.getGridArea(['u10j2k'], now + offsetMinutes * 60 * 1000)
        .peers.map(peer => peer.peerId)
        .sort();
    assert.deepEqual(ids(0.5), ['peer-a', 'peer-b']);
    assert.deepEqual(ids(2), ['peer-b']);
    assert.deepEqual(ids(59), ['peer-b']);
    assert.deepEqual(ids(61), []);
});

test('live grid only returns peers with an active signaling socket', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    assert.equal((await gridPeerIds()).count, 2);
    assert.equal((await gridPeerIds('geohash=u10j2k&live=1')).count, 0);
});

test('loads the grid ring by ring with distance buckets and no locations', async () => {
    const origin = decodeGeohash('u10j2k');
    const near = geohashNeighbours('u10j2k')[0];
    const far = encodeGeohash(origin.latitude + 0.5, origin.longitude, 6);
    await registerPeer('peer-a');
    await app.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-b', 'registration-peer-b', { geohash: near }) });
    await app.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-c', 'registration-peer-c', { geohash: far }) });

    const ring0 = await gridPeerIds('geohash=u10j2k');
    assert.deepEqual(ring0.peers.map(peer => peer.id), ['peer-a']);
    assert.equal(ring0.hasMore, true);
    // Keine Standorte; die Profil-Version ist nur ein Zaehler (ohne Angabe null).
    assert.deepEqual(Object.keys(ring0.peers[0]).sort(), ['avatar', 'distanceBucket', 'id', 'keyFp', 'name', 'version']);
    assert.equal(ring0.peers[0].version, null);
    assert.equal(ring0.peers[0].distanceBucket, 'lt1');
    await app.inject({ method: 'POST', url: '/api/register', headers: authHeaders('peer-a'), payload: registrationPayload('peer-a', 'registration-peer-a', { profileVersion: 7 }) });
    assert.equal((await gridPeerIds('geohash=u10j2k')).peers[0].version, 7, 'profile version on the card');
    await app.inject({ method: 'POST', url: '/api/register', headers: authHeaders('peer-a'), payload: registrationPayload('peer-a', 'registration-peer-a', { profileVersion: 'x' }) });
    assert.equal((await gridPeerIds('geohash=u10j2k')).peers[0].version, null, 'only integers');
    // Sichtbarkeitsregel: nur ein kurzer Code, nur gueltige Form, nur wenn gesetzt.
    await app.inject({ method: 'POST', url: '/api/register', headers: authHeaders('peer-a'), payload: registrationPayload('peer-a', 'registration-peer-a', { audience: 'AWcCAQE' }) });
    assert.equal((await gridPeerIds('geohash=u10j2k')).peers[0].audience, 'AWcCAQE');
    await app.inject({ method: 'POST', url: '/api/register', headers: authHeaders('peer-a'), payload: registrationPayload('peer-a', 'registration-peer-a', { audience: '<script>' }) });
    assert.equal('audience' in (await gridPeerIds('geohash=u10j2k')).peers[0], false, 'invalid codes are dropped');

    assert.equal(ring0.nextRing, 1);
    const ring1 = await gridPeerIds('geohash=u10j2k&ring=1');
    assert.deepEqual(ring1.peers.map(peer => peer.id), ['peer-a', 'peer-b']);
    // Ring 2 bringt niemanden Neues: trotzdem "mehr", der naechste Ring mit peer-c wird genannt.
    assert.equal((await gridPeerIds('geohash=u10j2k&ring=2')).count, 2);
    assert.equal(ring1.hasMore, true);
    assert.ok(ring1.nextRing > 2, `skips empty rings: ${ring1.nextRing}`);
    assert.ok((await gridPeerIds(`geohash=u10j2k&ring=${ring1.nextRing}`)).peers.some(peer => peer.id === 'peer-c'));
    assert.equal(ring1.peers[1].distanceBucket, 'lt1');

    const ring4 = await gridPeerIds('geohash=u10j2k&ring=4');
    assert.deepEqual(ring4.peers.map(peer => peer.id), ['peer-a', 'peer-b', 'peer-c']);
    assert.equal(ring4.peers[2].distanceBucket, '20-100');
    assert.equal(ring4.hasMore, false);
    assert.equal(ring4.nextRing, null);

    assert.equal((await app.inject({ method: 'GET', url: '/api/grid?geohash=u10j2k&ring=6' })).statusCode, 400);
    assert.equal((await app.inject({ method: 'GET', url: '/api/grid?geohash=u10' })).statusCode, 400);
});

test('stores at most a precision-6 geohash and rejects invalid ones', async () => {
    const response = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: registrationPayload('peer-a', 'registration-peer-a', { geohash: 'u10j2kxyzb' })
    });
    assert.equal(response.json().geohash, 'u10j2k');
    assert.equal(store.getPeerGeohash('peer-a'), 'u10j2k');

    const invalid = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: registrationPayload('peer-b', 'registration-peer-b', { geohash: 'u10j2a' })
    });
    assert.equal(invalid.statusCode, 400);
});

test('persists and deletes encrypted queue payloads', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    const anonymousResponse = await app.inject({
        method: 'POST',
        url: '/api/cache',
        payload: {
            recipientId: 'peer-b',
            ciphertextPayload: 'ciphertext'
        }
    });
    assert.equal(anonymousResponse.statusCode, 400);

    const enqueueResponse = await app.inject({
        method: 'POST',
        url: '/api/cache',
        headers: authHeaders('peer-a'),
        payload: {
            recipientId: 'peer-b',
            senderId: 'peer-a',
            ciphertextPayload: 'ciphertext',
            ivHex: 'abcdef',
            ttlHours: 24
        }
    });
    assert.equal(enqueueResponse.statusCode, 201);
    const { msgId } = enqueueResponse.json();

    const queueResponse = await app.inject({
        method: 'GET',
        url: '/api/cache/peer-b',
        headers: authHeaders('peer-b')
    });
    assert.equal(queueResponse.json().count, 1);
    assert.equal(queueResponse.json().messages[0].ciphertextPayload, 'ciphertext');

    const deleteResponse = await app.inject({
        method: 'DELETE',
        url: `/api/cache/${encodeURIComponent(msgId)}`,
        headers: authHeaders('peer-b')
    });
    assert.equal(deleteResponse.json().removed, 1);
    assert.equal((await app.inject({
        method: 'GET',
        url: '/api/cache/peer-b',
        headers: authHeaders('peer-b')
    })).json().count, 0);
});

test('persists chat deletion and blocking controls and purges queued messages', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    const enqueue = (recipientId, senderId) => app.inject({
        method: 'POST',
        url: '/api/cache',
        headers: authHeaders(senderId),
        payload: {
            recipientId,
            senderId,
            ciphertextPayload: 'ciphertext',
            ivHex: 'abcdef',
            ttlHours: 24
        }
    });

    assert.equal((await enqueue('peer-a', 'peer-b')).statusCode, 201);
    assert.equal((await enqueue('peer-b', 'peer-a')).statusCode, 201);

    const deleteChat = await app.inject({
        method: 'POST',
        url: '/api/chat-controls',
        headers: authHeaders('peer-a'),
        payload: {
            ownerId: 'peer-a',
            peerId: 'peer-b',
            action: 'DELETE_CHAT'
        }
    });
    assert.equal(deleteChat.statusCode, 201);
    assert.ok(deleteChat.json().control.deletedBefore);
    assert.equal((await app.inject({
        method: 'GET',
        url: '/api/cache/peer-a',
        headers: authHeaders('peer-a')
    })).json().count, 0);
    assert.equal((await app.inject({
        method: 'GET',
        url: '/api/cache/peer-b',
        headers: authHeaders('peer-b')
    })).json().count, 0);

    const block = await app.inject({
        method: 'POST',
        url: '/api/chat-controls',
        headers: authHeaders('peer-a'),
        payload: {
            ownerId: 'peer-a',
            peerId: 'peer-b',
            action: 'BLOCK'
        }
    });
    assert.ok(block.json().control.blockedAt);

    const controls = await app.inject({
        method: 'GET',
        url: '/api/chat-controls/peer-a',
        headers: authHeaders('peer-a')
    });
    assert.equal(controls.json().count, 1);
    assert.equal(controls.json().controls[0].peerId, 'peer-b');
    assert.equal((await enqueue('peer-a', 'peer-b')).statusCode, 403);

    const unblock = await app.inject({
        method: 'DELETE',
        url: '/api/chat-controls/peer-a/peer-b/block',
        headers: authHeaders('peer-a')
    });
    assert.equal(unblock.statusCode, 200);
    assert.equal(unblock.json().control.blockedAt, null);
    assert.equal((await enqueue('peer-a', 'peer-b')).statusCode, 201);
});

test('relays signaling messages between two websocket clients', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    await app.listen({ host: '127.0.0.1', port: 0 });
    const address = app.server.address();
    const url = `ws://127.0.0.1:${address.port}/ws`;
    const peerA = new WebSocket(url);
    const peerB = new WebSocket(url);

    const events = [];
    const offerReceived = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for relayed offer.')), 3000);
        const handleMessage = (peerId, socket) => event => {
            const message = JSON.parse(event.data);
            events.push({ peerId, message });
            if (message.type === 'SOCKET_REGISTERED' && peerId === 'peer-b') {
                peerA.send(JSON.stringify({
                    type: 'SDP_OFFER',
                    targetPeerId: 'peer-b',
                    senderNodeId: 'peer-a',
                    sdp: { type: 'offer', sdp: 'test-offer' }
                }));
            }
            if (peerId === 'peer-b' && message.type === 'SDP_OFFER') {
                clearTimeout(timeout);
                resolve(message);
            }
        };
        peerA.onmessage = handleMessage('peer-a', peerA);
        peerB.onmessage = handleMessage('peer-b', peerB);
    });

    await Promise.all([
        new Promise(resolve => {
            peerA.onopen = () => {
                peerA.send(JSON.stringify({
                    type: 'REGISTER_SOCKET',
                    peerId: 'peer-a',
                    authToken: peerTokens.get('peer-a')
                }));
                resolve();
            };
        }),
        new Promise(resolve => {
            peerB.onopen = () => {
                peerB.send(JSON.stringify({
                    type: 'REGISTER_SOCKET',
                    peerId: 'peer-b',
                    authToken: peerTokens.get('peer-b')
                }));
                resolve();
            };
        })
    ]);

    const offer = await offerReceived;
    assert.equal(offer.senderNodeId, 'peer-a');
    assert.ok(events.some(event => event.message.type === 'SOCKET_REGISTERED'));
    peerA.close();
    peerB.close();
});

test('reachable inbox: signaling to a sleeping peer is held, the inbox is woken, the core gets it after registering', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    await registerPeer('peer-c');
    await app.listen({ host: '127.0.0.1', port: 0 });
    const url = `ws://127.0.0.1:${app.server.address().port}/ws`;
    const connect = (peerId, type) => new Promise((resolve, reject) => {
        const socket = new WebSocket(url);
        const messages = [];
        const timeout = setTimeout(() => reject(new Error(`Timed out registering ${peerId} (${type}).`)), 3000);
        socket.onmessage = event => {
            const message = JSON.parse(event.data);
            messages.push(message);
            if (message.type === 'SOCKET_REGISTERED' || message.type === 'INBOX_REGISTERED') {
                clearTimeout(timeout);
                resolve({ socket, messages });
            }
        };
        socket.onopen = () => socket.send(JSON.stringify({ type, peerId, authToken: peerTokens.get(peerId) }));
    });
    const waitFor = async (check, label) => {
        for (let attempt = 0; attempt < 60; attempt++) {
            if (check()) return;
            await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw new Error(`Timed out: ${label}`);
    };
    // B schlaeft (nur Posteingang), A will verbinden.
    const inbox = await connect('peer-b', 'REGISTER_INBOX');
    const a = await connect('peer-a', 'REGISTER_SOCKET');
    a.socket.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-b'] }));
    inbox.socket.send(JSON.stringify({ type: 'PING' }));
    a.socket.send(JSON.stringify({ type: 'SDP_OFFER', targetPeerId: 'peer-b', sdp: { type: 'offer', sdp: 'o1' } }));
    a.socket.send(JSON.stringify({ type: 'ICE_CANDIDATE', targetPeerId: 'peer-b', candidate: { candidate: 'c1' } }));
    await waitFor(() => a.messages.some(message => message.type === 'PEER_WAKING'), 'PEER_WAKING');
    assert.equal(a.messages.some(message => message.type === 'PEER_OFFLINE_FALLBACK'), false, 'no fallback for a reachable peer');
    await waitFor(() => inbox.messages.some(message => message.type === 'WAKE'), 'WAKE');
    assert.equal(inbox.messages.filter(message => message.type === 'WAKE').length, 1, 'one wake per sender and 30 s');
    assert.deepEqual(inbox.messages.find(message => message.type === 'WAKE'), { type: 'WAKE', reason: 'signal' });
    assert.equal(inbox.messages.some(message => message.type === 'SDP_OFFER'), false, 'the inbox never sees signaling content');
    // Kern wacht auf und meldet sich an: bekommt das Festgehaltene in Reihenfolge.
    const core = await connect('peer-b', 'REGISTER_SOCKET');
    core.socket.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-a'] }));
    await waitFor(() => core.messages.some(message => message.type === 'ICE_CANDIDATE'), 'flushed signals');
    await waitFor(() => core.messages.some(message => message.type === 'PRESENCE_SNAPSHOT'), 'core subscribed');
    const relayed = core.messages.filter(message => ['SDP_OFFER', 'ICE_CANDIDATE'].includes(message.type));
    assert.deepEqual(relayed.map(message => [message.type, message.senderNodeId]), [['SDP_OFFER', 'peer-a'], ['ICE_CANDIDATE', 'peer-a']]);
    // Kern schlaeft wieder: A sieht "erreichbar" (nicht online).
    core.socket.close();
    await waitFor(() => a.messages.some(message => message.type === 'PRESENCE' && message.peerId === 'peer-b' && message.online === false && message.reachable === true), 'reachable presence');

    // Gesperrte wecken nie: C ist bei B gesperrt -> normaler Rueckfall.
    const block = await app.inject({ method: 'POST', url: '/api/chat-controls', headers: authHeaders('peer-b'), payload: { ownerId: 'peer-b', peerId: 'peer-c', action: 'BLOCK' } });
    assert.ok(block.statusCode < 300);
    const c = await connect('peer-c', 'REGISTER_SOCKET');
    const wakesBefore = inbox.messages.filter(message => message.type === 'WAKE').length;
    c.socket.send(JSON.stringify({ type: 'SDP_OFFER', targetPeerId: 'peer-b', sdp: { type: 'offer', sdp: 'o2' } }));
    c.socket.send(JSON.stringify({ type: 'WAKE_REQUEST', targetPeerId: 'peer-b' }));
    await waitFor(() => c.messages.some(message => message.type === 'PEER_OFFLINE_FALLBACK'), 'fallback for blocked sender');
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(inbox.messages.filter(message => message.type === 'WAKE').length, wakesBefore, 'blocked senders do not wake');
    for (const socket of [inbox.socket, a.socket, c.socket]) socket.close();
});

test('notifies peers in the same geohash when a socket closes', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    await app.listen({ host: '127.0.0.1', port: 0 });
    const url = `ws://127.0.0.1:${app.server.address().port}/ws`;

    const openRegistered = (peerId) => new Promise((resolve, reject) => {
        const socket = new WebSocket(url);
        const timeout = setTimeout(() => reject(new Error(`Timed out registering ${peerId}.`)), 3000);
        socket.onopen = () => socket.send(JSON.stringify({
            type: 'REGISTER_SOCKET',
            peerId,
            authToken: peerTokens.get(peerId)
        }));
        socket.onmessage = event => {
            if (JSON.parse(event.data).type !== 'SOCKET_REGISTERED') return;
            clearTimeout(timeout);
            resolve(socket);
        };
    });

    const peerA = await openRegistered('peer-a');
    const peerB = await openRegistered('peer-b');
    const notice = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for PEER_OFFLINE.')), 3000);
        peerA.onmessage = event => {
            const message = JSON.parse(event.data);
            if (message.type !== 'PEER_OFFLINE') return;
            clearTimeout(timeout);
            resolve(message);
        };
    });
    peerB.close();

    assert.deepEqual(await notice, { type: 'PEER_OFFLINE', peerId: 'peer-b' });
    peerA.close();
});

async function connectSocket(url, peerId) {
    const socket = new WebSocket(url);
    const inbox = [];
    const waiters = [];
    socket.onmessage = event => {
        const message = JSON.parse(event.data);
        inbox.push(message);
        waiters.splice(0).forEach(waiter => waiter());
    };
    socket.next = (type, timeoutMs = 2000) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${type} on ${peerId}.`)), timeoutMs);
        const check = () => {
            const index = inbox.findIndex(message => message.type === type);
            if (index < 0) {
                waiters.push(check);
                return;
            }
            clearTimeout(timer);
            resolve(inbox.splice(index, 1)[0]);
        };
        check();
    });
    socket.has = type => inbox.some(message => message.type === type);
    await new Promise(resolve => {
        socket.onopen = resolve;
    });
    socket.send(JSON.stringify({ type: 'REGISTER_SOCKET', peerId, authToken: peerTokens.get(peerId) }));
    await socket.next('SOCKET_REGISTERED');
    return socket;
}

test('shares presence only between mutually subscribed, unblocked chat partners in any cell', async () => {
    await registerPeer('peer-a');
    const registeredB = await app.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-b', 'registration-peer-b', { geohash: 'gcpvj0' }) });
    peerTokens.set('peer-b', registeredB.json().authToken);
    await registerPeer('peer-c');
    await app.listen({ host: '127.0.0.1', port: 0 });
    const url = `ws://127.0.0.1:${app.server.address().port}/ws`;
    const peerA = await connectSocket(url, 'peer-a');
    const peerB = await connectSocket(url, 'peer-b');
    const peerC = await connectSocket(url, 'peer-c');

    // Einseitig: C beobachtet A, A aber nicht C -> C erfaehrt nichts.
    peerC.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-a'] }));
    assert.deepEqual((await peerC.next('PRESENCE_SNAPSHOT')).online, []);

    // Gegenseitig, unterschiedliche Zellen: A und B sehen sich.
    peerA.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-b'] }));
    assert.deepEqual((await peerA.next('PRESENCE_SNAPSHOT')).online, []);
    peerB.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-a'] }));
    assert.deepEqual((await peerB.next('PRESENCE_SNAPSHOT')).online, ['peer-a']);
    assert.deepEqual(await peerA.next('PRESENCE'), { type: 'PRESENCE', peerId: 'peer-b', online: true });

    peerB.close();
    assert.deepEqual(await peerA.next('PRESENCE'), { type: 'PRESENCE', peerId: 'peer-b', online: false });
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(peerC.has('PRESENCE'), false);

    // Abwesend (App nicht sichtbar): Partner erfaehrt es, ein neues Abo bekommt es im Snapshot.
    const peerB2 = await connectSocket(url, 'peer-b');
    peerB2.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-a'] }));
    await peerB2.next('PRESENCE_SNAPSHOT');
    assert.deepEqual(await peerA.next('PRESENCE'), { type: 'PRESENCE', peerId: 'peer-b', online: true });
    peerB2.send(JSON.stringify({ type: 'PRESENCE_AWAY', away: true }));
    assert.deepEqual(await peerA.next('PRESENCE'), { type: 'PRESENCE', peerId: 'peer-b', online: true, away: true });
    peerA.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-b'] }));
    assert.deepEqual(await peerA.next('PRESENCE_SNAPSHOT'), { type: 'PRESENCE_SNAPSHOT', online: ['peer-b'], away: ['peer-b'], reachable: [] });
    peerB2.send(JSON.stringify({ type: 'PRESENCE_AWAY', away: false }));
    assert.deepEqual(await peerA.next('PRESENCE'), { type: 'PRESENCE', peerId: 'peer-b', online: true, away: false });
    peerB2.close();
    assert.deepEqual(await peerA.next('PRESENCE'), { type: 'PRESENCE', peerId: 'peer-b', online: false });

    // Blockiert: kein Status mehr.
    store.setChatControl('peer-a', 'peer-c', 'BLOCK');
    peerA.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-b', 'peer-c'] }));
    assert.deepEqual((await peerA.next('PRESENCE_SNAPSHOT')).online, []);
    peerA.close();
    peerC.close();
});

test('exposes the allowed app modes', async () => {
    const config = (await app.inject({ method: 'GET', url: '/api/config' })).json();
    assert.deepEqual(config.modes, ['discovery', 'chat', 'friends', 'event']);
    assert.equal(config.defaultMode, 'discovery');
    // Pro Modus ein Profil-Schema; "Nur Chat" ist schlank.
    assert.deepEqual(config.profileSchemas.chat.map(field => field.key), ['displayName', 'status']);
    assert.ok(config.profileSchemas.discovery.some(field => field.key === 'age'));
    const shell = await app.inject({ method: 'GET', url: '/' });
    assert.match(shell.body, /"chat":\[\{"key":"displayName"/);

    const custom = parseProfileSchemas('{"event":[{"key":"displayName","label":"Name","type":"string"}]}', [{ key: 'bio' }], ['discovery', 'event', 'chat']);
    assert.deepEqual(custom.discovery, [{ key: 'bio' }]);
    assert.equal(custom.event[0].label, 'Name');
    assert.throws(() => parseProfileSchemas('[]', [], ['chat']), /JSON object/);
    assert.deepEqual(parseAppModes('chat, event,bogus,chat'), ['chat', 'event']);
    assert.deepEqual(parseAppModes(''), ['discovery', 'chat', 'friends', 'event']);

    const chatOnly = await buildApp({ store: createStore(':memory:'), buildVersion: 'x', buildTimestamp: 'y', appModes: 'chat', defaultAppMode: 'discovery' });
    const chatOnlyConfig = (await chatOnly.inject({ method: 'GET', url: '/api/config' })).json();
    assert.deepEqual([chatOnlyConfig.modes, chatOnlyConfig.defaultMode, Object.keys(chatOnlyConfig.profileSchemas)], [['chat'], 'chat', ['chat']]);
    assert.equal((await chatOnly.inject({ method: 'GET', url: '/api/grid?geohash=u10j2k' })).statusCode, 403);
    await chatOnly.close();
});

test('keeps friends and event peers out of the public grid', async () => {
    const eventHash = 'a'.repeat(64);
    await registerPeer('peer-a');
    await reregister('peer-a', { scope: 'public' });
    await registerPeer('peer-b');
    await reregister('peer-b', { scope: 'event', eventHash });
    await registerPeer('peer-c');
    await reregister('peer-c', { scope: 'friends' });

    const publicGrid = await gridPeerIds();
    assert.deepEqual(publicGrid.peers.map(peer => peer.id), ['peer-a']);
    assert.deepEqual(publicGrid.removedPeerIds.sort(), ['peer-b', 'peer-c']);

    const eventGrid = await gridPeerIds(`geohash=u10j2k&scope=event&eventHash=${eventHash}`);
    assert.deepEqual(eventGrid.peers.map(peer => peer.id), ['peer-b']);
    assert.equal(eventGrid.peers[0].distanceBucket, 'lt1');
    assert.equal((await gridPeerIds(`geohash=u10j2k&scope=event&eventHash=${'b'.repeat(64)}`)).count, 0);

    const invalid = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: registrationPayload('peer-b', 'registration-peer-b', { scope: 'event', eventHash: 'not-a-hash' })
    });
    assert.equal(invalid.statusCode, 400);
    const friendsWithoutAuth = await app.inject({ method: 'GET', url: '/api/grid?geohash=u10j2k&scope=friends&peerId=peer-a' });
    assert.equal(friendsWithoutAuth.statusCode, 401);
});

test('friends grid shows only online mutual contacts', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    await reregister('peer-b', { scope: 'friends' });
    await registerPeer('peer-c');
    await app.listen({ host: '127.0.0.1', port: 0 });
    const url = `ws://127.0.0.1:${app.server.address().port}/ws`;
    const peerA = await connectSocket(url, 'peer-a');
    const peerB = await connectSocket(url, 'peer-b');
    const peerC = await connectSocket(url, 'peer-c');
    peerA.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-b', 'peer-c'] }));
    await peerA.next('PRESENCE_SNAPSHOT');
    peerB.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: ['peer-a'] }));
    await peerB.next('PRESENCE_SNAPSHOT');

    const friends = await app.inject({
        method: 'GET',
        url: '/api/grid?geohash=u10j2k&scope=friends&peerId=peer-a',
        headers: authHeaders('peer-a')
    });
    assert.deepEqual(friends.json().peers.map(peer => peer.id), ['peer-b'], 'peer-c is not mutual');
    peerA.close();
    peerB.close();
    peerC.close();
});

test('sends security headers and no wildcard CORS', async () => {
    const response = await app.inject({ method: 'GET', url: '/grid', headers: { host: 'grid.example' } });
    assert.equal(response.headers['access-control-allow-origin'], undefined);
    assert.match(response.headers['content-security-policy'], /default-src 'self'/);
    assert.match(response.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.match(response.headers['content-security-policy'], /script-src 'self';/);
    assert.doesNotMatch(response.headers['content-security-policy'], /script-src[^;]*unsafe-inline/);
    assert.match(response.headers['content-security-policy'], /connect-src 'self' ws:\/\/grid\.example wss:\/\/grid\.example https:\/\/nominatim\.openstreetmap\.org/);
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['referrer-policy'], 'no-referrer');
    assert.match(response.headers['permissions-policy'], /camera=\(self\)/);
});

test('rate limits registrations per IP', async () => {
    const limited = await buildApp({ store: createStore(':memory:'), buildVersion: 'x', buildTimestamp: 'y', rateLimits: { register: { windowMs: 60000, max: 2 } } });
    const attempt = () => limited.inject({ method: 'POST', url: '/api/register', payload: { peerId: 'x' } });
    assert.equal((await attempt()).statusCode, 400);
    assert.equal((await attempt()).statusCode, 400);
    const blocked = await attempt();
    assert.equal(blocked.statusCode, 429);
    assert.ok(Number(blocked.headers['retry-after']) > 0);
    await limited.close();
});

test('caps the Path C queue per sender and recipient', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    const enqueue = () => app.inject({
        method: 'POST',
        url: '/api/cache',
        headers: authHeaders('peer-a'),
        payload: { recipientId: 'peer-b', senderId: 'peer-a', ciphertextPayload: 'x' }
    });
    // 200 Nachrichten vom selben Sender passen, die 201. nicht.
    for (let index = 0; index < 200; index++) store.enqueueMessage({ recipientId: 'peer-b', senderId: 'peer-a', ciphertextPayload: 'x' });
    const full = await enqueue();
    assert.equal(full.statusCode, 429);
    assert.match(full.json().error, /queue is full/);
});

test('logs requests without query strings', async () => {
    const lines = [];
    const logged = await buildApp({
        store: createStore(':memory:'),
        buildVersion: 'x',
        buildTimestamp: 'y',
        logger: { level: 'info', stream: { write: line => lines.push(line) } }
    });
    await logged.inject({ method: 'GET', url: '/api/grid?geohash=u10j2k&peerId=secret-peer&eventHash=abc' });
    await logged.close();
    const output = lines.join('');
    assert.match(output, /\/api\/grid/);
    assert.doesNotMatch(output, /u10j2k|secret-peer|eventHash|remoteAddress/);
});

test('removes identities that have not registered within the retention period', async () => {
    const day = 24 * 60 * 60 * 1000;
    const retained = createStore(':memory:', { credentialRetentionDays: 30 });
    const register = (peerId, now) => retained.registerPeer({ peerId, registrationId: 'r', authHash: `hash-${peerId}`, identityJwk: null, geohash: 'u10j2k', thumbnail: null, name: peerId }, now);
    register('old-peer', 0);
    register('active-peer', 0);
    register('active-peer', 25 * day);
    retained.setPushSubscription('old-peer', { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } }, 0);
    retained.setChatControl('old-peer', 'active-peer', 'BLOCK', 0);

    assert.equal(retained.removeStaleIdentities(40 * day), 1);
    assert.equal(retained.authenticatePeer('old-peer', 'hash-old-peer'), false);
    assert.equal(retained.getPushSubscription('old-peer'), null);
    assert.equal(retained.isBlocked('old-peer', 'active-peer'), false);
    assert.equal(retained.authenticatePeer('active-peer', 'hash-active-peer'), true);
    retained.close();
});

test('rejects unauthorized access to peer-owned state', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');

    const queueRead = await app.inject({
        method: 'GET',
        url: '/api/cache/peer-a',
        headers: authHeaders('peer-b')
    });
    assert.equal(queueRead.statusCode, 401);

    const controlsWrite = await app.inject({
        method: 'POST',
        url: '/api/chat-controls',
        headers: authHeaders('peer-b'),
        payload: {
            ownerId: 'peer-a',
            peerId: 'peer-b',
            action: 'BLOCK'
        }
    });
    assert.equal(controlsWrite.statusCode, 401);
});

test('rejects malformed caller-supplied registration tokens', async () => {
    const response = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: {
            peerId: 'peer-a',
            registrationId: 'registration-a',
            geohash: 'u10j2k',
            authToken: 'too-short'
        }
    });
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { error: 'Invalid authToken' });
});

test('recovers a stale router token with the persistent signing identity', async () => {
    await registerPeer('peer-a', 'registration-old');
    const previousToken = peerTokens.get('peer-a');
    const replacementToken = randomBytes(32).toString('base64url');
    const response = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: registrationPayload('peer-a', 'registration-new', {
            authToken: replacementToken
        })
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.json().authToken, replacementToken);
    assert.notEqual(replacementToken, previousToken);
    assert.equal((await app.inject({
        method: 'GET',
        url: '/api/cache/peer-a',
        headers: { authorization: `Bearer ${previousToken}` }
    })).statusCode, 401);
    assert.equal((await app.inject({
        method: 'GET',
        url: '/api/cache/peer-a',
        headers: { authorization: `Bearer ${replacementToken}` }
    })).statusCode, 200);
});

test('accepts an existing matching token without a registration proof during migration', async () => {
    await registerPeer('peer-a', 'registration-old');
    const response = await app.inject({
        method: 'POST',
        url: '/api/register',
        payload: {
            peerId: 'peer-a',
            registrationId: 'registration-new',
            geohash: 'u10j2k',
            authToken: peerTokens.get('peer-a')
        }
    });

    assert.equal(response.statusCode, 200);
});

test('signaling answers application pings and drops half-open sockets', async () => {
    const { WebSocket: NodeWebSocket } = await import('ws');
    const heartbeatApp = await buildApp({ databasePath: ':memory:', heartbeatMs: 100 });
    await heartbeatApp.listen({ host: '127.0.0.1', port: 0 });
    const url = `ws://127.0.0.1:${heartbeatApp.server.address().port}/ws`;
    try {
        // Anwendungs-PING (Browser) -> PONG mit derselben Nonce.
        const browserLike = new NodeWebSocket(url);
        await new Promise(resolve => browserLike.on('open', resolve));
        const pong = new Promise(resolve => browserLike.on('message', data => resolve(JSON.parse(data.toString()))));
        browserLike.send(JSON.stringify({ type: 'PING', nonce: 'n-1' }));
        assert.deepEqual(await pong, { type: 'PONG', nonce: 'n-1' });

        // Ein Client, der auf WebSocket-Pings nicht antwortet (halb offen), wird getrennt.
        const halfOpen = new NodeWebSocket(url, { autoPong: false });
        await new Promise(resolve => halfOpen.on('open', resolve));
        const closed = await new Promise(resolve => {
            const timeout = setTimeout(() => resolve(false), 2000);
            halfOpen.on('close', () => {
                clearTimeout(timeout);
                resolve(true);
            });
        });
        assert.equal(closed, true, 'half-open socket is terminated');
        assert.equal(browserLike.readyState, NodeWebSocket.OPEN, 'healthy sockets stay');
        browserLike.close();
    } finally {
        await heartbeatApp.close();
    }
});

test('serves the changelog as markdown', async () => {
    const response = await app.inject({ method: 'GET', url: '/changelog.md' });
    assert.equal(response.statusCode, 200);
    assert.match(response.headers['content-type'], /text\/markdown/);
    assert.match(response.body, /^# Changelog/);
});

test('client defaults from the operator are validated and delivered with the app config', async () => {
    assert.deepEqual(parseClientDefaults('{"pullUpAction":"switcher","statusDirectOnly":true,"chatSwitchStyle":"teleport","evil":1,"albumKeyEpochsAhead":9}'),
        { pullUpAction: 'switcher', statusDirectOnly: true });
    assert.deepEqual(parseClientDefaults('{"notifyFlame":false,"notifyProfileView":true,"shareProfileViews":"yes"}'),
        { notifyFlame: false, notifyProfileView: true }, 'notification defaults are booleans only');
    // Startregel fuer "Nur zeigen fuer ...": feste und relative Werte, sonst verworfen.
    assert.deepEqual(parseClientDefaults('{"audience":{"ranges":{"age":{"relative":"same"}},"options":{"role":"same"}}}'),
        { audience: { ranges: { age: { relative: 'same' } }, options: { role: 'same' } } });
    assert.deepEqual(parseClientDefaults('{"audience":{"ranges":{"age":{"min":999}}}}'), {}, 'out of range');
    assert.deepEqual(parseClientDefaults('{"audience":"everyone"}'), {});
    assert.deepEqual(parseClientDefaults('{"modeScope":"social"}'), { modeScope: 'social' });
    assert.deepEqual(parseClientDefaults('{"modeScope":"chat"}'), {}, 'only discovery, social or all');
    assert.deepEqual(parseClientDefaults('kaputt'), {});
    assert.deepEqual(parseClientDefaults('[1,2]'), {});
    const configured = await buildApp({ databasePath: ':memory:', clientDefaults: '{"listSwitchBehavior":"view","traceWatermark":false}' });
    try {
        const response = await configured.inject({ method: 'GET', url: '/api/config' });
        assert.deepEqual(response.json().clientDefaults, { listSwitchBehavior: 'view', traceWatermark: false });
    } finally {
        await configured.close();
    }
});

test('an online recipient is told that a cached message is waiting', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    await app.listen({ host: '127.0.0.1', port: 0 });
    const url = `ws://127.0.0.1:${app.server.address().port}/ws`;
    const socket = new WebSocket(url);
    const messages = [];
    await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out registering.')), 3000);
        socket.onopen = () => socket.send(JSON.stringify({ type: 'REGISTER_SOCKET', peerId: 'peer-b', authToken: peerTokens.get('peer-b') }));
        socket.onmessage = event => {
            const message = JSON.parse(event.data);
            messages.push(message);
            if (message.type === 'SOCKET_REGISTERED') {
                clearTimeout(timeout);
                resolve();
            }
        };
    });
    const response = await app.inject({
        method: 'POST',
        url: '/api/cache',
        headers: { authorization: `Bearer ${peerTokens.get('peer-a')}` },
        payload: { recipientId: 'peer-b', senderId: 'peer-a', ciphertextPayload: 'abc', ivHex: '00' }
    });
    assert.equal(response.statusCode, 201);
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.ok(messages.some(message => message.type === 'CACHE_WAITING'), 'recipient gets a hint without content');
    assert.equal(JSON.stringify(messages.find(message => message.type === 'CACHE_WAITING')), '{"type":"CACHE_WAITING"}');
    socket.close();
});


test('serves the web app manifest with a share target and redirects shares without a service worker', async () => {
    const manifest = await app.inject({ method: 'GET', url: '/manifest.webmanifest' });
    assert.equal(manifest.statusCode, 200);
    assert.match(manifest.headers['content-type'], /application\/manifest\+json/);
    const body = manifest.json();
    assert.equal(body.start_url, '/grid');
    assert.equal(body.share_target.action, '/share-target');
    assert.equal(body.share_target.enctype, 'multipart/form-data');
    assert.deepEqual(body.share_target.params.files[0].accept, ['image/*']);

    const boundary = 'ogboundary';
    const share = await app.inject({
        method: 'POST',
        url: '/share-target',
        headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
        payload: `--${boundary}\r\nContent-Disposition: form-data; name="text"\r\n\r\nhallo\r\n--${boundary}--\r\n`
    });
    assert.equal(share.statusCode, 303);
    assert.equal(share.headers.location, '/chat?share=unavailable', 'nothing is stored on the server');
});

// Mindestwerte des Betreibers: der Router mischt sie in jede Karte, auch ohne eigene Regel.
test('the operator minimum ends up in every grid card code', async () => {
    await app.close();
    app = await buildApp({ store, buildVersion: 'test-build', buildTimestamp: '2026-10-21T00:00:00.000Z', audienceMinimum: '{"ranges":{"age":{"min":18}}}' });
    await registerPeer('peer-a');
    const card = (await gridPeerIds('geohash=u10j2k')).peers[0];
    assert.match(card.audience, /^[A-Za-z0-9_-]+$/, 'card without own rule still carries the minimum');
    const config = (await app.inject({ method: 'GET', url: '/api/config' })).json();
    assert.deepEqual(config.audienceMinimum, { ranges: { age: { min: 18 } } });
});

// Profil loeschen: nur der Peer selbst; danach ist er aus Grid, Zugang und Push verschwunden, Nachrichten
// an ihn sind weg, Nachrichten von ihm (z. B. Loesch-Hinweise an Kontakte) bleiben bis zur Abholung.
test('deleting an account removes the peer, its access and messages to it', async () => {
    await registerPeer('peer-a');
    await registerPeer('peer-b');
    store.enqueueMessage({ recipientId: 'peer-a', senderId: 'peer-b', ciphertextPayload: 'to-a', ivHex: 'aXY=' });
    store.enqueueMessage({ recipientId: 'peer-b', senderId: 'peer-a', ciphertextPayload: 'from-a', ivHex: 'aXY=' });
    const forged = await app.inject({ method: 'DELETE', url: '/api/account/peer-a', headers: authHeaders('peer-b') });
    assert.ok(forged.statusCode >= 400, 'only the peer itself');
    const deleted = await app.inject({ method: 'DELETE', url: '/api/account/peer-a', headers: authHeaders('peer-a') });
    assert.equal(deleted.statusCode, 200);
    assert.deepEqual((await gridPeerIds('geohash=u10j2k')).peers.map(peer => peer.id), ['peer-b']);
    assert.ok((await gridPeerIds('geohash=u10j2k')).removedPeerIds.includes('peer-a'), 'tombstone for other clients');
    assert.equal(store.getMessages('peer-a').length, 0, 'messages to the deleted peer are gone');
    assert.equal(store.getMessages('peer-b').length, 1, 'its last messages still reach the contacts');
    const again = await app.inject({ method: 'GET', url: '/api/chat-controls/peer-a', headers: authHeaders('peer-a') });
    assert.ok(again.statusCode >= 400, 'access token no longer valid');
});

test('transfer relay keeps only ciphertext, hands it out once and enforces auth and size', async () => {
    const { mkdtemp, readdir } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const directory = await mkdtemp(join(tmpdir(), 'og-transfer-'));
    let clock = Date.now();
    const relayStore = createStore(':memory:');
    const relay = await buildApp({ store: relayStore, transferDirectory: directory, transferMaxMb: 0.01, now: () => clock });
    try {
        const registration = await relay.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-move', 'registration-peer-move') });
        assert.equal(registration.statusCode, 200);
        const token = registration.json().authToken;
        const headers = { 'content-type': 'application/octet-stream', 'x-peer-id': 'peer-move' };
        const payload = Buffer.from('{"iv":"x","ciphertext":"opaque"}');

        const anonymous = await relay.inject({ method: 'POST', url: '/api/transfer', headers, payload });
        assert.equal(anonymous.statusCode, 401, 'upload needs the peer token');
        const tooBig = await relay.inject({ method: 'POST', url: '/api/transfer', headers: { ...headers, authorization: `Bearer ${token}` }, payload: Buffer.alloc(20 * 1024, 1) });
        assert.equal(tooBig.statusCode, 413);

        const upload = await relay.inject({ method: 'POST', url: '/api/transfer', headers: { ...headers, authorization: `Bearer ${token}` }, payload });
        assert.equal(upload.statusCode, 201);
        const { id } = upload.json();
        assert.match(id, /^[A-Za-z0-9_-]{22}$/);
        assert.deepEqual(await readdir(join(directory, 'transfers')), [id], 'stored on disk, not in memory');

        const first = await relay.inject({ method: 'GET', url: `/api/transfer/${id}` });
        assert.equal(first.statusCode, 200);
        assert.equal(first.body, payload.toString());
        assert.equal(first.headers['cache-control'], 'no-store');
        const second = await relay.inject({ method: 'GET', url: `/api/transfer/${id}` });
        assert.equal(second.statusCode, 404, 'only once');

        const again = await relay.inject({ method: 'POST', url: '/api/transfer', headers: { ...headers, authorization: `Bearer ${token}` }, payload });
        clock += 16 * 60 * 1000;
        const expired = await relay.inject({ method: 'GET', url: `/api/transfer/${again.json().id}` });
        assert.equal(expired.statusCode, 404, 'expires after 15 minutes');
        assert.equal((await relay.inject({ method: 'GET', url: '/api/transfer/not-an-id' })).statusCode, 404);
    } finally {
        await relay.close();
    }
});

// Umzug (Board T31, server/move.js): Nachweis wie in client/app/move.js, hier mit node:crypto signiert.
function signedMoveProof(peerId, movedTo, { signer = peerSigningKeys.get(peerId).privateKey, expiresAt = Date.now() + 60000 } = {}) {
    const delegate = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const delegation = JSON.stringify({ type: 'opengrid-move-delegation', from: peerId, delegate: delegate.publicKey.export({ format: 'jwk' }), createdAt: Date.now(), expiresAt });
    const announcement = JSON.stringify({ type: 'opengrid-move', from: peerId, to: movedTo, keys: {}, at: Date.now() });
    const signText = (text, key) => sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
    return { delegation, delegationSignature: signText(delegation, signer), announcement, announcementSignature: signText(announcement, delegate.privateKey) };
}

test('a moved peer id is retired: register and cache answer 410 with the signed proof', async () => {
    await registerPeer('peer-old');
    await registerPeer('peer-contact');
    const proof = signedMoveProof('peer-old', 'peer-new');
    const anonymous = await app.inject({ method: 'POST', url: '/api/move', payload: { peerId: 'peer-old', proof } });
    assert.equal(anonymous.statusCode, 401, 'needs the old router token');
    const stranger = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    for (const bad of [
        signedMoveProof('peer-old', 'peer-new', { signer: stranger.privateKey }),
        signedMoveProof('peer-old', 'peer-new', { expiresAt: Date.now() - 1 }),
        signedMoveProof('peer-old', 'peer-old'),
        { ...proof, announcement: proof.announcement.replace('peer-new', 'peer-evil') }
    ]) {
        const rejected = await app.inject({ method: 'POST', url: '/api/move', headers: authHeaders('peer-old'), payload: { peerId: 'peer-old', proof: bad } });
        assert.equal(rejected.statusCode, 400);
    }
    const moved = await app.inject({ method: 'POST', url: '/api/move', headers: authHeaders('peer-old'), payload: { peerId: 'peer-old', proof } });
    assert.equal(moved.statusCode, 200);
    assert.equal(moved.json().movedTo, 'peer-new');

    // Alte Kopie meldet sich wieder an (auch mit gueltigem Signaturnachweis): 410 mit Nachweis.
    const again = await app.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-old', 'registration-peer-old') });
    assert.equal(again.statusCode, 410);
    assert.equal(again.json().movedTo, 'peer-new');
    assert.deepEqual(again.json().proof, proof);
    // Der alte Token gilt nicht mehr.
    const oldToken = await app.inject({ method: 'GET', url: '/api/cache/peer-old', headers: authHeaders('peer-old') });
    assert.equal(oldToken.statusCode, 401);
    // Ein Kontakt schreibt noch an die alte ID: 410, die Nachricht wird nicht gespeichert.
    const cached = await app.inject({
        method: 'POST', url: '/api/cache', headers: authHeaders('peer-contact'),
        payload: { recipientId: 'peer-old', senderId: 'peer-contact', ciphertextPayload: 'opaque', ivHex: 'iv' }
    });
    assert.equal(cached.statusCode, 410);
    assert.equal(cached.json().movedTo, 'peer-new');
    assert.equal(store.getMessages('peer-old').length, 0);
});

// GIFs (Board T34, server/gifs.js): nur URLs, Quellen und Freigabe per Router.
test('gif sources, url checks and the library with review', async () => {
    const { checkGifUrl, parseGifSources } = await import('../server/gifs.js');
    assert.deepEqual(parseGifSources('off'), []);
    assert.deepEqual(parseGifSources(undefined), []);
    assert.deepEqual(parseGifSources('any'), ['library', 'url', 'provider']);
    assert.deepEqual(parseGifSources('url, library'), ['library', 'url']);
    assert.throws(() => parseGifSources('giphy'));
    assert.equal(checkGifUrl('https://media.example.org/cat.gif#x'), 'https://media.example.org/cat.gif');
    for (const bad of ['http://media.example.org/a.gif', 'https://127.0.0.1/a.gif', 'https://[::1]/a.gif', 'https://localhost/a.gif',
        'https://router.local/a.gif', 'https://user:pw@media.example.org/a.gif', 'https://media.example.org:8443/a.gif', 'javascript:alert(1)', 'https://intranet/a.gif']) {
        assert.equal(checkGifUrl(bad), null, bad);
    }

    // Standard: any, aber ohne Anbieter-Schluessel kein 'provider'; Proxy aus.
    const defaultConfig = (await app.inject({ method: 'GET', url: '/api/config' })).json().gifs;
    assert.deepEqual(defaultConfig, { sources: ['library', 'url'], review: true, proxy: false });
    // GIF_SOURCES=off: keine Bibliothek, CSP ohne fremde Bilder.
    const offApp = await buildApp({ store: createStore(':memory:'), gifSources: 'off', metrics: false });
    try {
        const offRegistration = await offApp.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-gif', 'registration-peer-gif') });
        const headers = { authorization: `Bearer ${offRegistration.json().authToken}`, 'x-peer-id': 'peer-gif' };
        assert.equal((await offApp.inject({ method: 'GET', url: '/api/gifs', headers })).statusCode, 404);
        const offConfig = await offApp.inject({ method: 'GET', url: '/api/config' });
        assert.deepEqual(offConfig.json().gifs.sources, []);
        assert.ok(!/img-src[^;]*https:/.test(offConfig.headers['content-security-policy']));
    } finally {
        await offApp.close();
    }

    const gifStoreRoot = createStore(':memory:');
    const gifApp = await buildApp({ store: gifStoreRoot, gifSources: 'library,url', metrics: false });
    try {
        const registration = await gifApp.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-gif2', 'registration-peer-gif2') });
        const gifHeaders = { authorization: `Bearer ${registration.json().authToken}`, 'x-peer-id': 'peer-gif2' };
        const config = await gifApp.inject({ method: 'GET', url: '/api/config' });
        assert.deepEqual(config.json().gifs, { sources: ['library', 'url'], review: true, proxy: false });
        assert.match(config.headers['content-security-policy'], /img-src[^;]*https:/);
        // Der Service Worker laedt fremde GIFs selbst (Cache): nur sw.js darf per fetch an https-Server.
        assert.ok(!/connect-src[^;]*https:(\s|;|$)/.test(config.headers['content-security-policy']), 'page connect-src stays strict');
        const worker = await gifApp.inject({ method: 'GET', url: '/sw.js' });
        assert.match(worker.headers['content-security-policy'], /connect-src[^;]* https:(\s|;|$)/);
        assert.equal((await gifApp.inject({ method: 'GET', url: '/api/gifs', headers: { 'x-peer-id': 'peer-gif2' } })).statusCode, 401);
        const bad = await gifApp.inject({ method: 'POST', url: '/api/gifs', headers: gifHeaders, payload: { peerId: 'peer-gif2', url: 'https://10.0.0.1/x.gif' } });
        assert.equal(bad.statusCode, 400);
        const suggested = await gifApp.inject({ method: 'POST', url: '/api/gifs', headers: gifHeaders, payload: { peerId: 'peer-gif2', url: 'https://media.example.org/cat.gif', title: '  Katze   tanzt ', width: 320, height: 240 } });
        assert.equal(suggested.statusCode, 201);
        assert.equal(suggested.json().status, 'pending', 'review is on by default');
        assert.deepEqual((await gifApp.inject({ method: 'GET', url: '/api/gifs', headers: gifHeaders })).json().gifs, [], 'pending gifs are not listed');
        const again = await gifApp.inject({ method: 'POST', url: '/api/gifs', headers: gifHeaders, payload: { peerId: 'peer-gif2', url: 'https://media.example.org/cat.gif' } });
        assert.equal(again.json().status, 'pending', 'same url is not added twice');
        // Freigabe (wie im Admin-Panel), danach gelistet und per Titel suchbar.
        assert.ok(gifStoreRoot.gifs.approve(suggested.json().gif.id, null, Date.now()));
        const listed = (await gifApp.inject({ method: 'GET', url: '/api/gifs?q=katze', headers: gifHeaders })).json();
        assert.deepEqual(listed.gifs.map(gif => [gif.title, gif.width, gif.height]), [['Katze tanzt', 320, 240]]);
        assert.deepEqual((await gifApp.inject({ method: 'GET', url: '/api/gifs?q=hund', headers: gifHeaders })).json().gifs, []);
        assert.deepEqual((await gifApp.inject({ method: 'GET', url: '/api/gifs?q=%25', headers: gifHeaders })).json().gifs, [], 'like wildcards are escaped');
        // Anbieter-Medien gehoeren nicht in die Bibliothek.
        const klipy = await gifApp.inject({ method: 'POST', url: '/api/gifs', headers: gifHeaders, payload: { peerId: 'peer-gif2', url: 'https://static.klipy.com/ii/abc' } });
        assert.equal(klipy.statusCode, 400);
        // Melden: einmal je Peer, ab 3 verschiedenen Peers ausgeblendet; "Behalten" im Admin stellt es wieder her.
        const report = peer => gifApp.inject({ method: 'POST', url: '/api/gifs/report', headers: peer.headers, payload: { peerId: peer.id, url: 'https://media.example.org/cat.gif', reason: 'spam' } });
        const reporters = [];
        for (const id of ['peer-r1', 'peer-r2', 'peer-r3']) {
            const registered = await gifApp.inject({ method: 'POST', url: '/api/register', payload: registrationPayload(id, `registration-${id}`) });
            reporters.push({ id, headers: { authorization: `Bearer ${registered.json().authToken}`, 'x-peer-id': id } });
        }
        const noReason = await gifApp.inject({ method: 'POST', url: '/api/gifs/report', headers: reporters[0].headers, payload: { peerId: 'peer-r1', url: 'https://media.example.org/cat.gif' } });
        assert.equal(noReason.statusCode, 400, 'a reason is required');
        assert.equal((await report(reporters[0])).statusCode, 200);
        assert.equal((await report(reporters[0])).statusCode, 200, 'same peer counts once');
        assert.equal((await report(reporters[1])).statusCode, 200);
        assert.equal((await gifApp.inject({ method: 'GET', url: '/api/gifs', headers: gifHeaders })).json().gifs.length, 1, 'two reports keep it listed');
        await report(reporters[2]);
        assert.equal((await gifApp.inject({ method: 'GET', url: '/api/gifs', headers: gifHeaders })).json().gifs.length, 0, 'hidden after three reports');
        assert.equal(gifStoreRoot.gifs.listByStatus('reported')[0].reports, 3);
        assert.equal(gifStoreRoot.gifs.listByStatus('reported')[0].reportReasons, 'spam,spam,spam');
        gifStoreRoot.gifs.approve(suggested.json().gif.id, null, Date.now());
        assert.equal((await gifApp.inject({ method: 'GET', url: '/api/gifs', headers: gifHeaders })).json().gifs.length, 1, 'kept by the admin');
        assert.equal(gifStoreRoot.gifs.count('reported'), 0);
    } finally {
        await gifApp.close();
    }
});

test('gif provider: key only for clients, csp allows the provider api, invalid settings are refused', async () => {
    const { parseGifProvider } = await import('../server/gifs.js');
    assert.equal(parseGifProvider({ name: 'off', key: 'abcdefgh12' }), null);
    assert.equal(parseGifProvider({ name: 'klipy', key: '' }), null, 'no key, no provider');
    assert.deepEqual(parseGifProvider({ name: 'klipy', key: 'abcdefgh12' }), { name: 'klipy', key: 'abcdefgh12', contentFilter: 'high' });
    assert.throws(() => parseGifProvider({ name: 'giphy', key: 'abcdefgh12' }));
    assert.throws(() => parseGifProvider({ name: 'klipy', key: 'abcdefgh12', contentFilter: 'wild' }));
    const providerApp = await buildApp({ store: createStore(':memory:'), gifSources: 'provider', gifProvider: 'klipy', gifProviderKey: 'test-key-123', gifProviderFilter: 'medium', metrics: false });
    try {
        const config = await providerApp.inject({ method: 'GET', url: '/api/config' });
        assert.deepEqual(config.json().gifs, { sources: ['provider'], review: true, proxy: false, provider: { name: 'klipy', key: 'test-key-123', contentFilter: 'medium' } });
        assert.match(config.headers['content-security-policy'], /connect-src[^;]*https:\/\/api\.klipy\.com/);
    } finally {
        await providerApp.close();
    }
});

test('gif proxy: off by default, tokens, private addresses, redirects, types and sizes', async () => {
    const { createProxyTokens, isPublicAddress, proxyGif } = await import('../server/gif-proxy.js');
    for (const address of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '192.168.1.1', '172.20.0.1', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '::ffff:127.0.0.1']) {
        assert.equal(isPublicAddress(address), false, address);
    }
    for (const address of ['93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946', '::ffff:93.184.216.34']) assert.equal(isPublicAddress(address), true, address);

    let clock = Date.UTC(2026, 10, 9, 12);
    const tokens = createProxyTokens({ now: () => clock });
    const token = tokens.issue('peer-a');
    assert.equal(tokens.verify(token), 'peer-a');
    assert.equal(tokens.verify(token.replace(/.$/, token.endsWith('A') ? 'B' : 'A')), null, 'tampered');
    clock += 2 * 24 * 60 * 60 * 1000;
    assert.equal(tokens.verify(token), null, 'expired after a day');

    const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];
    const privateLookup = async () => [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.5', family: 4 }];
    const { Readable } = await import('node:stream');
    const reply = (statusCode, headers, body = Buffer.alloc(0)) => Object.assign(Readable.from([body]), { statusCode, headers });
    const gifBody = Buffer.from('GIF89a');
    const ok = await proxyGif('https://media.example.org/a.gif', { maxBytes: 100, lookup: publicLookup, fetch: async () => reply(200, { 'content-type': 'image/gif' }, gifBody) });
    assert.deepEqual([ok.status, ok.type, ok.body.toString()], [200, 'image/gif', 'GIF89a']);
    assert.equal((await proxyGif('https://media.example.org/a.gif', { maxBytes: 100, lookup: privateLookup, fetch: async () => reply(200, {}) })).status, 400, 'rebinding to a private address');
    assert.equal((await proxyGif('https://static.klipy.com/ii/x', { maxBytes: 100, lookup: publicLookup })).status, 400, 'never for provider media');
    assert.equal((await proxyGif('https://media.example.org/a.gif', { maxBytes: 100, lookup: publicLookup, fetch: async () => reply(200, { 'content-type': 'text/html' }) })).status, 415);
    assert.equal((await proxyGif('https://media.example.org/a.gif', { maxBytes: 4, lookup: publicLookup, fetch: async () => reply(200, { 'content-type': 'image/gif' }, gifBody) })).status, 413, 'counted while reading');
    assert.equal((await proxyGif('https://media.example.org/a.gif', { maxBytes: 100, lookup: publicLookup, fetch: async () => reply(200, { 'content-type': 'image/gif', 'content-length': '500' }) })).status, 413);
    const hops = [];
    const redirecting = async url => {
        hops.push(url);
        return url.endsWith('/a.gif') ? reply(302, { location: 'https://127.0.0.1/secret' }) : reply(200, { 'content-type': 'image/gif' }, gifBody);
    };
    assert.equal((await proxyGif('https://media.example.org/a.gif', { maxBytes: 100, lookup: publicLookup, fetch: redirecting })).status, 400, 'redirect to an ip is refused');
    const loop = async () => reply(302, { location: 'https://media.example.org/next.gif' });
    assert.equal((await proxyGif('https://media.example.org/a.gif', { maxBytes: 100, lookup: publicLookup, fetch: loop })).status, 508);

    // Route: aus = 404; an: Token noetig, dann Bild.
    assert.equal((await app.inject({ method: 'GET', url: '/api/gif-proxy?url=x&t=y' })).statusCode, 404);
    const proxyApp = await buildApp({ store: createStore(':memory:'), gifProxy: 'on', metrics: false, gifProxyLookup: publicLookup, gifProxyFetch: async () => reply(200, { 'content-type': 'image/gif' }, gifBody) });
    try {
        assert.equal((await proxyApp.inject({ method: 'GET', url: '/api/config' })).json().gifs.proxy, true);
        const registered = await proxyApp.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-p', 'registration-peer-p') });
        const issued = await proxyApp.inject({ method: 'GET', url: '/api/gif-proxy/token', headers: { authorization: `Bearer ${registered.json().authToken}`, 'x-peer-id': 'peer-p' } });
        assert.equal(issued.statusCode, 200);
        assert.equal((await proxyApp.inject({ method: 'GET', url: '/api/gif-proxy?url=https%3A%2F%2Fmedia.example.org%2Fa.gif&t=bad' })).statusCode, 403);
        const image = await proxyApp.inject({ method: 'GET', url: `/api/gif-proxy?url=${encodeURIComponent('https://media.example.org/a.gif')}&t=${encodeURIComponent(issued.json().token)}` });
        assert.equal(image.statusCode, 200);
        assert.equal(image.headers['content-type'], 'image/gif');
        assert.equal(image.body, 'GIF89a');
    } finally {
        await proxyApp.close();
    }
});

test('users can be reported manually with a reason; several reporters hide them from the grid until the admin decides', async () => {
    for (const id of ['peer-bad', 'peer-u1', 'peer-u2', 'peer-u3']) await registerPeer(id);
    const reportAs = (target, reporter, body) => target.inject({ method: 'POST', url: '/api/reports', headers: authHeaders(reporter), payload: { peerId: reporter, reportedPeerId: 'peer-bad', kind: 'user', ...body } });
    assert.equal((await reportAs(app, 'peer-u1', {})).statusCode, 400, 'reason required');
    assert.equal((await reportAs(app, 'peer-u1', { reason: 'bogus' })).statusCode, 400);
    assert.equal((await reportAs(app, 'peer-u1', { reason: 'other' })).statusCode, 400, 'other needs a note');
    // Drei frische Konten (Wegwerf-Konten) reichen nicht zum Ausblenden; gespeichert wird trotzdem.
    assert.equal((await reportAs(app, 'peer-u1', { reason: 'harassment', note: 'beleidigt mich' })).statusCode, 200);
    assert.equal((await reportAs(app, 'peer-u1', { reason: 'spam' })).json().duplicate, true, 'one open report per reporter');
    assert.equal((await reportAs(app, 'peer-u2', { reason: 'other', note: 'fake profil' })).statusCode, 200);
    assert.equal((await reportAs(app, 'peer-u3', { reason: 'scam' })).statusCode, 200);
    assert.ok((await gridPeerIds()).peers.some(peer => peer.id === 'peer-bad'), 'fresh accounts cannot hide anyone');
    assert.equal(store.admin.listReports('open').length, 3);
    assert.ok(store.admin.listReports('open').every(report => Number.isFinite(report.reporterSince)), 'panel sees the account age');

    // Mit aelteren Konten (hier: Mindestalter 0) blenden drei Melder aus.
    const agedStore = createStore(':memory:');
    const aged = await buildApp({ store: agedStore, reporterMinAccountAgeMs: 0, metrics: false });
    try {
        const tokens = {};
        for (const id of ['peer-bad', 'peer-u1', 'peer-u2', 'peer-u3']) {
            const response = await aged.inject({ method: 'POST', url: '/api/register', payload: registrationPayload(id, `registration-${id}`) });
            tokens[id] = response.json().authToken;
        }
        const reportAged = (reporter, body) => aged.inject({ method: 'POST', url: '/api/reports', headers: { authorization: `Bearer ${tokens[reporter]}` }, payload: { peerId: reporter, reportedPeerId: 'peer-bad', kind: 'user', ...body } });
        const visible = async () => (await aged.inject({ method: 'GET', url: '/api/grid?geohash=u10j2k' })).json().peers.some(peer => peer.id === 'peer-bad');
        await reportAged('peer-u1', { reason: 'harassment' });
        await reportAged('peer-u2', { reason: 'spam' });
        assert.equal(await visible(), true, 'two reporters: still visible');
        await reportAged('peer-u3', { reason: 'scam' });
        assert.equal(await visible(), false, 'hidden right away after three reporters');
        const again = await aged.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-bad', 'registration-peer-bad', { authToken: tokens['peer-bad'] }) });
        assert.equal(again.statusCode, 200);
        assert.equal(await visible(), false, 'stays hidden after re-registering');
        const listed = agedStore.admin.listReports('open');
        assert.deepEqual(listed.map(report => report.reason).sort(), ['harassment', 'scam', 'spam']);
        assert.ok(listed.every(report => report.hidden));
        assert.ok(agedStore.admin.resolveReport(listed[0].id, 'restored'));
        assert.equal(agedStore.admin.openReportCount(), 0);
        await aged.inject({ method: 'POST', url: '/api/register', payload: registrationPayload('peer-bad', 'registration-peer-bad', { authToken: tokens['peer-bad'] }) });
        assert.equal(await visible(), true);
    } finally {
        await aged.close();
    }
});


test('urgent reports (asks for nudes / blackmail) hide after half the reporters, never after one', async () => {
    const { urgentHideThreshold } = await import('../server/reports.js');
    assert.deepEqual([1, 2, 3, 4, 5].map(urgentHideThreshold), [2, 2, 2, 2, 3]);
    assert.equal(urgentHideThreshold(0), 0, 'hiding off stays off');
    const urgentStore = createStore(':memory:');
    const urgent = await buildApp({ store: urgentStore, reporterMinAccountAgeMs: 0, metrics: false });
    try {
        const tokens = {};
        for (const id of ['peer-hunter', 'peer-v1', 'peer-v2']) {
            tokens[id] = (await urgent.inject({ method: 'POST', url: '/api/register', payload: registrationPayload(id, `registration-${id}`) })).json().authToken;
        }
        const reportAs = (reporter, reason) => urgent.inject({ method: 'POST', url: '/api/reports', headers: { authorization: `Bearer ${tokens[reporter]}` }, payload: { peerId: reporter, reportedPeerId: 'peer-hunter', kind: 'user', reason } });
        const visible = async () => (await urgent.inject({ method: 'GET', url: '/api/grid?geohash=u10j2k' })).json().peers.some(peer => peer.id === 'peer-hunter');
        assert.equal((await reportAs('peer-v1', 'sextortion')).statusCode, 200);
        assert.equal(await visible(), true, 'one report is not enough');
        await reportAs('peer-v2', 'sextortion');
        assert.equal(await visible(), false, 'two urgent reports hide (normal: three)');
    } finally {
        await urgent.close();
    }
});

test('new accounts reach only a limited number of new people in dating through the cache; chat stays free', async () => {
    let clock = Date.UTC(2026, 10, 11, 12);
    const brakeStore = createStore(':memory:');
    const brake = await buildApp({ store: brakeStore, metrics: false, now: () => clock, newAccountDiscoveryContacts: 2, newAccountHours: 24, rateLimitScale: 100 });
    try {
        const tokens = {};
        for (const id of ['peer-new', 'peer-r1', 'peer-r2', 'peer-r3']) {
            tokens[id] = (await brake.inject({ method: 'POST', url: '/api/register', payload: registrationPayload(id, `registration-${id}`) })).json().authToken;
        }
        const send = (recipientId, notifyKind) => brake.inject({ method: 'POST', url: '/api/cache', headers: { authorization: `Bearer ${tokens['peer-new']}` },
            payload: { recipientId, senderId: 'peer-new', ciphertextPayload: '{"version":3}', ivHex: 'iv', notify: true, notifyKind } });
        assert.equal((await send('peer-r1', 'discovery')).statusCode, 201);
        assert.equal((await send('peer-r2', 'discovery')).statusCode, 201);
        assert.equal((await send('peer-r1', 'discovery')).statusCode, 201, 'same person again is fine');
        const blocked = await send('peer-r3', 'discovery');
        assert.equal(blocked.statusCode, 429);
        assert.equal(blocked.json().newAccountLimit, true);
        assert.equal((await send('peer-r3', 'chat')).statusCode, 201, 'chat & friends is not limited');
        clock += 25 * 60 * 60 * 1000;
        assert.equal((await send('peer-r3', 'discovery')).statusCode, 201, 'older than a day: no limit');
    } finally {
        await brake.close();
    }
});

test('path c bundles: one ciphertext for several recipients, each with its own result', async () => {
    for (const id of ['peer-gs', 'peer-g1', 'peer-g2', 'peer-g3']) await registerPeer(id);
    // peer-g3 hat peer-gs blockiert.
    const block = await app.inject({ method: 'POST', url: '/api/chat-controls', headers: authHeaders('peer-g3'), payload: { ownerId: 'peer-g3', peerId: 'peer-gs', action: 'BLOCK' } });
    assert.ok(block.statusCode < 300, `block ${block.statusCode}`);
    const sent = await app.inject({ method: 'POST', url: '/api/cache', headers: authHeaders('peer-gs'),
        payload: { recipientIds: ['peer-g1', 'peer-g2', 'peer-g3'], senderId: 'peer-gs', ciphertextPayload: '{"kind":"group"}', ivHex: 'iv' } });
    assert.equal(sent.statusCode, 201);
    assert.deepEqual(sent.json().results.map(result => [result.recipientId, result.code]), [['peer-g1', 201], ['peer-g2', 201], ['peer-g3', 403]]);
    for (const id of ['peer-g1', 'peer-g2']) {
        const queue = await app.inject({ method: 'GET', url: `/api/cache/${id}`, headers: authHeaders(id) });
        assert.equal(queue.json().messages[0].ciphertextPayload, '{"kind":"group"}');
    }
    const tooMany = await app.inject({ method: 'POST', url: '/api/cache', headers: authHeaders('peer-gs'),
        payload: { recipientIds: Array.from({ length: 16 }, (_, index) => `peer-x${index}`), senderId: 'peer-gs', ciphertextPayload: 'x' } });
    assert.equal(tooMany.statusCode, 400);
    const doubled = await app.inject({ method: 'POST', url: '/api/cache', headers: authHeaders('peer-gs'),
        payload: { recipientIds: ['peer-g1', 'peer-g1'], senderId: 'peer-gs', ciphertextPayload: 'x' } });
    assert.equal(doubled.statusCode, 400);
});

test('delivery receipts: the sender learns whether a cached message was picked up, still waits, or expired', async () => {
    await registerPeer('sender-r');
    await registerPeer('recipient-r');
    const post = () => app.inject({ method: 'POST', url: '/api/cache', headers: authHeaders('sender-r'), payload: { recipientId: 'recipient-r', senderId: 'sender-r', ciphertextPayload: 'abc', ivHex: '00', ttlHours: 1 } });
    const first = (await post()).json();
    const second = (await post()).json();
    const status = ids => app.inject({ method: 'POST', url: '/api/cache/status', headers: authHeaders('sender-r'), payload: { senderId: 'sender-r', msgIds: ids } });
    assert.deepEqual(Object.values((await status([first.msgId])).json().statuses).map(entry => entry.status), ['queued']);
    // Empfaenger holt die erste ab.
    assert.equal((await app.inject({ method: 'DELETE', url: `/api/cache/${first.msgId}`, headers: authHeaders('recipient-r') })).statusCode, 200);
    const statuses = (await status([first.msgId, second.msgId, 'msg_unknown'])).json().statuses;
    assert.equal(statuses[first.msgId].status, 'delivered');
    assert.ok(Number.isFinite(statuses[first.msgId].deliveredAt));
    assert.equal(statuses[second.msgId].status, 'queued');
    assert.equal(statuses.msg_unknown.status, 'gone');
    // Nur der Absender darf fragen; fremde IDs liefern nichts ueber andere.
    assert.equal((await app.inject({ method: 'POST', url: '/api/cache/status', headers: authHeaders('recipient-r'), payload: { senderId: 'sender-r', msgIds: [first.msgId] } })).statusCode, 401);
    const asRecipient = (await app.inject({ method: 'POST', url: '/api/cache/status', headers: authHeaders('recipient-r'), payload: { senderId: 'recipient-r', msgIds: [first.msgId] } })).json().statuses;
    assert.equal(asRecipient[first.msgId].status, 'gone', 'receipts only for the sender');
    assert.equal((await status([])).statusCode, 400);
});
