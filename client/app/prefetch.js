// ================= MEDIEN IM HINTERGRUND VORLADEN (Nutzer 2026-12-01) =================
// Originale (Videos, Bilder in voller Qualitaet, zweiter Teil langer Sprachnachrichten) und Albumbilder gehen nur
// ueber P2P. Bisher wurden sie nur geholt, solange gerade ein Kanal offen war; kam die Nachricht ueber den
// Zwischenspeicher, fehlte das Medium, bis man den Chat oeffnete. Jetzt:
//   - kommt der Absender online (Presence) und es fehlt noch etwas von ihm: Verbindung aufbauen (beim Aufbau holt
//     requestMissingOriginals die Originale, prefetchAlbumsFrom die Alben);
//   - kommt eine Nachricht mit Medium, waehrend der Absender online ist, aber ohne Kanal: gleich verbinden;
//   - Alben: Album-Infos und fehlende Bilder holen, nur verschluesselt (ohne Schluessel, zaehlt keine Ansicht).
//     Alben mit Limit (Ansichten/Zeit) nicht: deren Bilder sollen nach dem Schliessen weg sein.
// Laeuft dort, wo die Verbindungen sind (Kern der App bzw. Browser), nur fuer angenommene Chats, nicht im
// Datensparmodus, abschaltbar (`keys`/`media-prefetch`, Router-Standard `CLIENT_DEFAULTS.mediaPrefetch`, an).
const PREFETCH_RECORD_ID = 'media-prefetch';
const PREFETCH_ALBUM_IMAGES_MAX = 60;
const PREFETCH_CONNECT_INTERVAL_MS = 60000;
const prefetchConnectAttempts = {};

async function loadPrefetchSetting() {
    const stored = await databaseRequest('keys', 'readonly', store => store.get(PREFETCH_RECORD_ID)).catch(() => null);
    state.mediaPrefetch = typeof stored?.enabled === 'boolean' ? stored.enabled : clientDefault('mediaPrefetch', true) !== false;
    const toggle = document.getElementById('media-prefetch-toggle');
    if (toggle) toggle.checked = state.mediaPrefetch;
}

async function updatePrefetchSetting(enabled) {
    state.mediaPrefetch = Boolean(enabled);
    await putDatabaseRecord('keys', { id: PREFETCH_RECORD_ID, enabled: state.mediaPrefetch })
        .catch(error => logDebug(`Could not store prefetch setting: ${error.message}`));
}

function prefetchActive() {
    return state.mediaPrefetch !== false && APP_ROLE !== 'ui' && !navigator.connection?.saveData && !state.movedAway;
}

// Im Kern der App sitzt der Schalter in der UI-WebView (gemeinsame IndexedDB): vor dem Vorladen neu lesen.
async function prefetchAllowed() {
    if (APP_ROLE === 'core') await loadPrefetchSetting();
    return prefetchActive();
}

// Fehlt von diesem Absender noch etwas (Original oder Albumbild)? Nur angenommene, nicht zurueckgehaltene Nachrichten.
async function hasPendingMediaFrom(peerId) {
    const conversationId = typeof identityOf === 'function' ? identityOf(peerId) : peerId;
    const messages = await getDatabaseRecordsByIndex('messages', 'peerId', conversationId).catch(() => []);
    for (const message of messages) {
        if (message.held || message.deleted || message.senderId === state.myProfile?.id) continue;
        if (typeof wantsOriginal === 'function' && wantsOriginal(conversationId, message)) return true;
        if (prefetchableAlbum(message) && await albumNeedsPrefetch(message.album)) return true;
    }
    return false;
}

function prefetchableAlbum(message) {
    return Boolean(message.album?.albumId && !message.album.limit && message.album.ownerId === message.senderId);
}

async function albumNeedsPrefetch(reference) {
    const album = state.albums?.[reference.albumId];
    if (!album) return true;
    for (const item of album.items.slice(0, PREFETCH_ALBUM_IMAGES_MAX)) {
        const stored = await loadMedia(item.id).catch(() => null);
        if (!(stored?.encrypted && stored.version === item.version && stored.keyVersion === album.keyVersion)) return true;
    }
    return false;
}

// Absender online, aber kein Kanal: verbinden, wenn noch etwas fehlt (hoechstens einmal pro Minute je Person).
async function prefetchWhenOnline(peerId) {
    if (!peerId || isPeerBlocked(peerId) || isSecureChannelOpen(peerId) || !await prefetchAllowed()) return false;
    if (Date.now() - (prefetchConnectAttempts[peerId] || 0) < PREFETCH_CONNECT_INTERVAL_MS) return false;
    if (!await hasPendingMediaFrom(peerId)) return false;
    prefetchConnectAttempts[peerId] = Date.now();
    logDebug(`Prefetch: connecting to ${peerId} for missing media.`);
    await initiateP2PConnection(peerId);
    return true;
}

// Neue Nachricht mit Medium: ist der Absender gerade online, gleich holen.
async function prefetchForMessage(peerId, message) {
    if (message.held || !(message.original || prefetchableAlbum(message)) || !await prefetchAllowed()) return;
    const senderId = message.senderId;
    if (isSecureChannelOpen(senderId)) {
        if (prefetchableAlbum(message)) prefetchAlbum(senderId, message.album.albumId).catch(logBackgroundError('prefetchForMessage'));
        return;
    }
    if (state.peerPresence?.[senderId]) prefetchWhenOnline(senderId).catch(logBackgroundError('prefetchForMessage'));
}

// Kanal steht: alle Alben dieses Besitzers aus angenommenen Chats vorladen.
async function prefetchAlbumsFrom(peerId) {
    if (!await prefetchAllowed()) return;
    const conversationId = typeof identityOf === 'function' ? identityOf(peerId) : peerId;
    const messages = await getDatabaseRecordsByIndex('messages', 'peerId', conversationId).catch(() => []);
    const albumIds = [...new Set(messages.filter(message => !message.held && !message.deleted && prefetchableAlbum(message) && message.album.ownerId === peerId)
        .map(message => message.album.albumId))];
    for (const albumId of albumIds) {
        if (await albumNeedsPrefetch({ albumId })) await prefetchAlbum(peerId, albumId);
    }
}

// Album-Infos anfragen; die Antwort (albums.js handleAlbumResponse) holt dann die fehlenden Bilder.
async function prefetchAlbum(ownerId, albumId) {
    if (!isSecureChannelOpen(ownerId)) return;
    state.albumPrefetch = { ...(state.albumPrefetch || {}), [`${ownerId}:${albumId}`]: true };
    state.pendingAlbumRequests[`${ownerId}:${albumId}`] = true;
    await sendSecurePayload(ownerId, { type: 'ALBUM_REQUEST', albumId });
}

// Nach der Album-Antwort: fehlende Bilder verschluesselt anfragen (ohne Schluessel, ohne Ansicht).
async function prefetchAlbumImages(album) {
    const key = `${album.ownerId}:${album.id}`;
    if (!state.albumPrefetch?.[key]) return 0;
    delete state.albumPrefetch[key];
    let requested = 0;
    for (const item of album.items.slice(0, PREFETCH_ALBUM_IMAGES_MAX)) {
        const stored = await loadMedia(item.id).catch(() => null);
        if (stored?.encrypted && stored.version === item.version && stored.keyVersion === album.keyVersion) continue;
        state.pendingImageRequests[`${album.ownerId}:${item.id}`] = item.version;
        await sendSecurePayload(album.ownerId, { type: 'IMAGE_REQUEST', imageId: item.id, version: item.version });
        requested++;
    }
    if (requested) logDebug(`Prefetch: ${requested} album image(s) requested from ${album.ownerId}.`);
    return requested;
}
