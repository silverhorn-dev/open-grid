// ================= P2P-EINGABEPRUEFUNG =================
// Jede entschluesselte P2P-Nachricht wird vor der Verarbeitung geprueft: bekannter Typ,
// erwartete Feldtypen, Grenzen fuer Laengen und Listen. Alles andere wird verworfen.
const MAX_SECURE_MESSAGE_LENGTH = 4 * 1024 * 1024;
const MAX_ID_LENGTH = 200;
const MAX_TEXT_LENGTH = 10000;
const MAX_INLINE_IMAGE_LENGTH = 3 * 1024 * 1024;
const MAX_AUDIO_LENGTH = 160000;
const MAX_PROFILE_FIELDS = 50;
const MAX_PROFILE_VALUE_LENGTH = 5000;
const MAX_SYNC_IDS = 50;
const CHAT_OPERATION_TYPES = [
    'MESSAGE_PUT', 'MESSAGE_DELETE', 'MESSAGE_REACT', 'MESSAGE_EDIT', 'CHAT_WIPE', 'PEER_UNHIDE',
    'MATCH_PING', 'MATCH_RESET', 'FRIEND_PING', 'FRIEND_RESET', 'SNAP_CONSUMED', 'SNAP_SAVED', 'ALBUM_KEYS', 'ALBUM_REVOKE', 'ALBUM_VIEW_CLOSED',
    'STATUS_POST', 'STATUS_DELETE', 'PROFILE_VIEW', 'PROFILE_DELETED'
];

const isId = value => typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH;
const isOptionalString = (value, max) => value === undefined || value === null || (typeof value === 'string' && value.length <= max);
const isSmallInt = value => Number.isInteger(value) && value >= 0 && value <= 1e9;
const isTimestamp = value => value === undefined || (Number.isFinite(value) && value >= 0);
const isIdList = (value, max) => Array.isArray(value) && value.length <= max && value.every(isId);

function isValidMessage(message) {
    if (!message || typeof message !== 'object') return false;
    return isId(message.id) && isId(message.senderId)
        && isOptionalString(message.text, MAX_TEXT_LENGTH)
        && isOptionalString(message.snapData, MAX_INLINE_IMAGE_LENGTH)
        && isOptionalString(message.timestamp, 40)
        && (message.editedAt === undefined || isTimestamp(message.editedAt))
        && (message.scope === undefined || ['discovery', 'social'].includes(message.scope))
        && (message.original === undefined || isValidOriginalMeta(message.original))
        && (message.snapExpiry === undefined || ['15m', '30m', '60m', 'off'].includes(message.snapExpiry))
        && (message.downloadable === undefined || ['friends', 'all', 'none'].includes(message.downloadable))
        // Pflicht-Scan 'minor-chats' (nudity.js): der Empfaenger prueft die Bilder dieser Nachricht.
        && (message.nudityScan === undefined || typeof message.nudityScan === 'boolean')
        // Sprachnachricht (voice.js): kleine Data-URL, Laenge in Sekunden, optional lokaler Text.
        && (message.audioData === undefined || (isOptionalString(message.audioData, MAX_AUDIO_LENGTH) && message.audioData.startsWith('data:audio/')))
        && (message.audioDuration === undefined || (Number.isFinite(message.audioDuration) && message.audioDuration >= 0 && message.audioDuration <= 3600))
        // Lange Sprachnachricht: ab audioSplitAt kommt der Rest als Original ueber P2P.
        && (message.audioSplitAt === undefined || (Number.isFinite(message.audioSplitAt) && message.audioSplitAt > 0
            && message.audioSplitAt <= (message.audioDuration || 0) && message.original !== undefined))
        && isOptionalString(message.transcript, 2000)
        // Video (video.js): nur Infos, das Video kommt als Original ueber P2P.
        && (message.video === undefined || (isPlainVideoInfo(message.video) && message.original !== undefined))
        // GIF (gifs.js): nur https-URL, Quelle und Masse.
        && (message.gif === undefined || isPlainGifInfo(message.gif))
        // Sticker (stickers.js): kleines PNG/WebP mit Transparenz, Pruefsumme, Masse, optional 18+.
        && (message.sticker === undefined || isPlainStickerInfo(message.sticker))
        && (message.imageSize === undefined || (Number.isInteger(message.imageSize?.w) && Number.isInteger(message.imageSize?.h)
            && message.imageSize.w > 0 && message.imageSize.h > 0 && message.imageSize.w <= 10000 && message.imageSize.h <= 10000))
        && isTimestamp(message.createdAt);
}

// Sticker (stickers.js): Verweis (`ref`, Aussteller-Hash + Nummer bzw. Paket) + SHA-256 + Masse, optional 18+ und
// Paket; das Bild holt der Empfaenger einmal. Aeltere Nachrichten tragen das Bild selbst (`data`).
function isPlainStickerInfo(sticker) {
    const size = value => Number.isInteger(value) && value > 0 && value <= 1024;
    if (!sticker || typeof sticker !== 'object' || Array.isArray(sticker)) return false;
    const common = typeof sticker.sha256 === 'string' && sticker.sha256.length <= 64 && size(sticker.w) && size(sticker.h)
        && (sticker.adult === undefined || sticker.adult === true);
    if (sticker.data !== undefined) {
        return common && typeof sticker.data === 'string' && sticker.data.length <= 60000 && /^data:image\/(?:png|webp);base64,/.test(sticker.data.slice(0, 30))
            && Object.keys(sticker).every(key => ['data', 'sha256', 'w', 'h', 'adult'].includes(key));
    }
    return common && typeof sticker.ref === 'string' && /^[ru][A-Za-z0-9_-]{6,16}-[A-Za-z0-9_.-]{1,80}$/.test(sticker.ref)
        && (sticker.pack === undefined || (typeof sticker.pack === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(sticker.pack)))
        && Object.keys(sticker).every(key => ['ref', 'sha256', 'w', 'h', 'adult', 'pack'].includes(key));
}

function isPlainGifInfo(gif) {
    const size = value => value === undefined || (Number.isInteger(value) && value > 0 && value <= 4096);
    return Boolean(gif) && typeof gif === 'object' && typeof gif.url === 'string' && gif.url.length <= 1000
        && gif.url.startsWith('https://') && ['library', 'url', 'provider'].includes(gif.source) && size(gif.w) && size(gif.h);
}

function isPlainVideoInfo(video) {
    return Boolean(video) && typeof video === 'object'
        && Number.isFinite(video.duration) && video.duration >= 0 && video.duration <= 3600
        && Number.isInteger(video.w) && Number.isInteger(video.h)
        && video.w > 0 && video.h > 0 && video.w <= 10000 && video.h <= 10000;
}

function isValidOriginalMeta(original) {
    const mime = String(original?.mime || '');
    const maxSize = mime.startsWith('video/') ? 36 * 1024 * 1024 : mime.startsWith('audio/') ? 6 * 1024 * 1024 : 15 * 1024 * 1024;
    return Boolean(original) && Number.isInteger(original.size) && original.size > 0 && original.size <= maxSize
        && typeof original.sha256 === 'string' && original.sha256.length <= 64 && isOptionalString(original.mime, 40);
}

function isValidChatOperation(operation) {
    if (!operation || typeof operation !== 'object') return false;
    if (!isId(operation.operationId) || !CHAT_OPERATION_TYPES.includes(operation.type)) return false;
    if (!isOptionalString(operation.actorId, MAX_ID_LENGTH) || !isTimestamp(operation.createdAt)) return false;
    // Signatur des Urhebers (T36 P0, ECDSA P-256, base64).
    if (!isOptionalString(operation.sig, 200)) return false;
    // Gruppe (T36 P1).
    if (operation.conversationId !== undefined && !isGroupConversationId(operation.conversationId)) return false;
    if (operation.type === 'MESSAGE_PUT') return isId(operation.messageId) && isValidMessage(operation.message);
    if (['MESSAGE_DELETE', 'MESSAGE_REACT', 'SNAP_CONSUMED', 'SNAP_SAVED'].includes(operation.type)) return isId(operation.messageId);
    if (operation.type === 'MESSAGE_EDIT') return isId(operation.messageId) && typeof operation.text === 'string'
        && operation.text.trim().length > 0 && operation.text.length <= MAX_TEXT_LENGTH;
    if (operation.type === 'STATUS_DELETE') return isId(operation.statusId);
    if (operation.type === 'STATUS_POST') return isId(operation.statusId) && ['text', 'photo'].includes(operation.kind)
        && isOptionalString(operation.text, 280) && isOptionalString(operation.color, 20)
        && isOptionalString(operation.image, 100000) && Number.isFinite(operation.expiresAt);
    if (operation.type === 'ALBUM_REVOKE' || operation.type === 'ALBUM_VIEW_CLOSED') return isId(operation.albumId);
    if (operation.type === 'ALBUM_KEYS') return Array.isArray(operation.bundles) && operation.bundles.length <= 4
        && operation.bundles.every(bundle => bundle && (bundle.epochMs === undefined || (Number.isInteger(bundle.epochMs) && bundle.epochMs > 0)))
        && (operation.ticket === undefined || operation.ticket === null || isValidTicket(operation.ticket));
    return true;
}

// Eine Operation, die Peer B schickt (P2P, Sync, Pfad C), darf nur B selbst als Urheber haben. Sonst koennte
// ein Kontakt Nachrichten "von mir" oder von Dritten in meinen Verlauf schreiben (Security-Hackathon 2026-11-10).
function isValidGroupStatePayload(group, sig) {
    return Boolean(group) && typeof group === 'object' && isGroupConversationId(group.id)
        && typeof group.name === 'string' && group.name.length <= 60
        && isIdList(group.members || [], 16) && isIdList(group.admins || [], 16)
        && isSmallInt(group.version) && isId(group.updatedBy)
        && typeof sig === 'string' && sig.length <= 200;
}

// Sync-Pakete duerfen eine Gruppe nennen (T36 P2b).
// Eigene Geraete (T36 P4b) gleichen jeden Chat ab, darum jede ID; Fremde werden beim Empfang auf Gruppen beschraenkt.
const optionalGroup = payload => payload.conversationId === undefined || isId(payload.conversationId);

function isGroupConversationId(value) {
    return typeof value === 'string' && /^group_[A-Za-z0-9-]{8,64}$/.test(value);
}

function isOperationFromPeer(peerId, operation) {
    return Boolean(operation) && typeof peerId === 'string' && (operation.actorId === undefined || operation.actorId === peerId);
}

// Haken "Profilbild verifiziert" (server/verify.js): Form pruefen; Signatur, Ablauf und Bild prueft der Empfaenger.
function isValidVerifiedBadge(verified) {
    const badge = verified?.badge;
    if (!badge || typeof badge !== 'object' || Array.isArray(badge) || Object.keys(badge).length !== 4) return false;
    return typeof verified.sig === 'string' && verified.sig.length <= 200 && Object.keys(verified).length === 2
        && typeof badge.subject === 'string' && badge.subject.length <= 200
        && typeof badge.avatarSha256 === 'string' && badge.avatarSha256.length <= 64
        && Number.isSafeInteger(badge.issuedAt) && Number.isSafeInteger(badge.expiresAt);
}

function isValidProfileEnvelope(envelope) {
    if (!envelope || typeof envelope !== 'object') return false;
    // Signierter Umschlag oder (alt) direktes Profil.
    const profile = envelope.payload || envelope;
    if (!profile || typeof profile !== 'object') return false;
    const fields = profile.fields || {};
    if (typeof fields !== 'object' || Array.isArray(fields) || Object.keys(fields).length > MAX_PROFILE_FIELDS) return false;
    const fieldsOk = Object.values(fields).every(value => {
        if (Array.isArray(value)) return value.length <= 50 && value.every(entry => typeof entry === 'string' && entry.length <= MAX_PROFILE_VALUE_LENGTH);
        return ['string', 'number', 'boolean'].includes(typeof value) && String(value).length <= MAX_PROFILE_VALUE_LENGTH;
    });
    const galleryOk = profile.gallery === undefined
        || (Array.isArray(profile.gallery) && profile.gallery.length <= 100
            && profile.gallery.every(item => isId(item?.id) && isOptionalString(item.sha256, 64)));
    const avatarFullOk = profile.avatarFull === undefined || profile.avatarFull === null
        || (isId(profile.avatarFull?.id) && isSmallInt(profile.avatarFull.version) && isOptionalString(profile.avatarFull.sha256, 64));
    const verifiedOk = profile.verified === undefined || profile.verified === null || isValidVerifiedBadge(profile.verified);
    if (!verifiedOk) return false;
    const hideOk = profile.gridHideFrom === undefined || profile.gridHideFrom === null || ['off', 'friends', 'contacts'].includes(profile.gridHideFrom);
    if (!hideOk) return false;
    const areaOk = (profile.area === undefined || profile.area === null || profile.area === 'discovery' || profile.area === 'social')
        && (profile.view === undefined || profile.view === null || profile.view === 'grid');
    // Zusaetzliches Entdecken-Profil (Match + Freund): gleiche Regeln, aber ohne weitere Verschachtelung.
    const extra = profile.discoveryProfile;
    const extraOk = extra === undefined || extra === null || (typeof extra === 'object' && !Array.isArray(extra)
        && extra.discoveryProfile === undefined && isValidProfileEnvelope({ payload: extra }));
    return fieldsOk && galleryOk && avatarFullOk && areaOk && extraOk && isOptionalString(profile.avatar, MAX_INLINE_IMAGE_LENGTH);
}

function isValidTicket(ticket) {
    const payload = ticket?.payload;
    return Boolean(payload) && typeof ticket.signature === 'string' && ticket.signature.length <= 200
        && Boolean(ticket.publicKey) && typeof ticket.publicKey === 'object'
        && isId(payload.albumId) && isId(payload.ownerId) && isId(payload.viewerId) && Number.isFinite(payload.expiresAt);
}

function isEncryptedImage(encrypted) {
    return Boolean(encrypted) && typeof encrypted.iv === 'string' && encrypted.iv.length <= 40
        && typeof encrypted.ciphertext === 'string' && encrypted.ciphertext.length <= MAX_INLINE_IMAGE_LENGTH * 2;
}

function isValidAlbumManifest(manifest) {
    const payload = manifest?.payload;
    return Boolean(payload) && typeof manifest.signature === 'string' && manifest.signature.length <= 200
        && Boolean(manifest.publicKey) && typeof manifest.publicKey === 'object'
        && isId(payload.id) && isId(payload.ownerId) && isOptionalString(payload.name, 200)
        && Array.isArray(payload.items) && payload.items.length <= 500;
}

const PAYLOAD_VALIDATORS = {
    CHAT_OPERATION: payload => isValidChatOperation(payload.operation)
        && (payload.deviceFanout === undefined || typeof payload.deviceFanout === 'boolean')
        && (payload.conversationId === undefined || isGroupConversationId(payload.conversationId))
        && (payload.mirrorOf === undefined || isId(payload.mirrorOf)),
    CHAT_OPERATION_ACK: payload => isId(payload.operationId),
    CHAT_FOCUS: payload => typeof payload.open === 'boolean' && (payload.read === undefined || typeof payload.read === 'boolean'),
    // Stueck einer grossen P2P-Nachricht (delivery.client.js); das Ganze wird nach dem Zusammensetzen geprueft.
    PAYLOAD_PART: payload => isId(payload.id) && Number.isInteger(payload.index) && payload.index >= 0
        && Number.isInteger(payload.total) && payload.total >= 1 && payload.total <= 64 && payload.index < payload.total
        && typeof payload.data === 'string' && payload.data.length <= 64 * 1024,
    CHAT_TYPING: payload => ['text', 'snap', 'media', 'idle'].includes(payload.kind),
    CHAT_SYNC_HELLO: payload => isIdList(payload.recentOperationIds || [], 20) && optionalGroup(payload),
    CHAT_SYNC_INVENTORY_REQUEST: payload => (payload.cursor === undefined || isSmallInt(payload.cursor)) && optionalGroup(payload),
    CHAT_SYNC_INVENTORY: payload => optionalGroup(payload) && isIdList(payload.operationIds || [], MAX_SYNC_IDS)
        && (payload.nextCursor === undefined || payload.nextCursor === null || isSmallInt(payload.nextCursor)),
    CHAT_SYNC_OPERATION_REQUEST: payload => isIdList(payload.operationIds || [], MAX_SYNC_IDS) && optionalGroup(payload),
    CHAT_SYNC_OPERATIONS: payload => Array.isArray(payload.operations) && payload.operations.length <= MAX_SYNC_IDS
        && payload.operations.every(isValidChatOperation) && optionalGroup(payload),
    CHAT_MESSAGE: payload => isId(payload.id) && isOptionalString(payload.text, MAX_TEXT_LENGTH)
        && isOptionalString(payload.snapData, MAX_INLINE_IMAGE_LENGTH),
    PRESENCE_PING: payload => isId(payload.nonce),
    PRESENCE_PONG: payload => isId(payload.nonce),
    PROFILE_REQUEST: payload => payload.view === undefined || ['grid', 'discovery', 'social'].includes(payload.view),
    // Gruppen (conversations.js, T36 P2a): signierter Zustand vom Admin, Austritt eines Mitglieds.
    GROUP_STATE: payload => isValidGroupStatePayload(payload['state'], payload.sig),
    GROUP_LEAVE: payload => isGroupConversationId(payload.groupId),
    // Mehrere Geraete (devices.js, T36 P4a).
    DEVICE_JOIN: payload => isId(payload.identityId) && isId(payload.inviteId) && isId(payload.nodeId)
        && typeof payload.key?.x === 'string' && payload.key.x.length <= 64 && typeof payload.key?.y === 'string' && payload.key.y.length <= 64,
    DEVICE_ACTIVE: payload => Number.isFinite(payload.at),
    DEVICE_LIST: payload => Boolean(payload.list) && isId(payload.list.identityId) && isSmallInt(payload.list.version)
        && Array.isArray(payload.list.devices) && payload.list.devices.length <= 8 && isId(payload.list.updatedBy)
        && typeof payload.sig === 'string' && payload.sig.length <= 200,
    // Visitenkarte eines Mitglieds (Name, kleines Bild), signiert vom Besitzer.
    GROUP_MEMBER_CARD: payload => Boolean(payload.card) && isId(payload.card.ownerId) && typeof payload.card.name === 'string'
        && payload.card.name.length <= 60 && Number.isFinite(payload.card.updatedAt)
        && (payload.card.avatar === undefined || (typeof payload.card.avatar === 'string' && payload.card.avatar.startsWith('data:image/jpeg') && payload.card.avatar.length <= 40000))
        && typeof payload.sig === 'string' && payload.sig.length <= 200,
    GROUP_CARD_REQUEST: payload => isGroupConversationId(payload.groupId) && isIdList(payload.memberIds || [], 16),
    GROUP_SENDER_KEY: payload => isGroupConversationId(payload.groupId) && typeof payload.kid === 'string' && /^[A-Za-z0-9]{8,32}$/.test(payload.kid)
        && typeof payload.key === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(payload.key)
        && (payload.n === undefined || isSmallInt(payload.n)),
    MOVE_ANNOUNCE: payload => ['delegation', 'announcement'].every(field => typeof payload[field] === 'string' && payload[field].length <= 4000)
        && ['delegationSignature', 'announcementSignature'].every(field => typeof payload[field] === 'string' && payload[field].length <= 200),
    PROFILE_RESPONSE: payload => isValidProfileEnvelope(payload.signedEnvelope || payload.profile),
    SWARM_PROFILE_REQUEST: payload => isId(payload.targetNodeId),
    SWARM_PROFILE_RESPONSE: payload => isId(payload.targetNodeId) && isValidProfileEnvelope(payload.signedEnvelope),
    ALBUM_REQUEST: payload => isId(payload.albumId),
    ALBUM_RESPONSE: payload => isId(payload.album?.id) && isOptionalString(payload.album?.name, 200)
        && Array.isArray(payload.album?.items) && payload.album.items.length <= 500
        && (payload.manifest === undefined || payload.manifest === null || isValidAlbumManifest(payload.manifest)),
    SWARM_IMAGE_REQUEST: payload => isId(payload.ownerId) && isId(payload.imageId) && isSmallInt(payload.version),
    SWARM_IMAGE_RESPONSE: payload => isId(payload.ownerId) && isId(payload.imageId) && isSmallInt(payload.version)
        && typeof payload.data === 'string' && payload.data.length <= MAX_INLINE_IMAGE_LENGTH,
    SWARM_ALBUM_REQUEST: payload => isId(payload.ownerId) && isId(payload.albumId) && isValidTicket(payload.ticket),
    SWARM_ALBUM_RESPONSE: payload => isId(payload.ownerId) && isId(payload.albumId) && isValidAlbumManifest(payload.manifest),
    SWARM_ALBUM_IMAGE_REQUEST: payload => isId(payload.ownerId) && isId(payload.albumId) && isId(payload.imageId)
        && isSmallInt(payload.version) && isValidTicket(payload.ticket),
    SWARM_ALBUM_IMAGE_RESPONSE: payload => isId(payload.ownerId) && isId(payload.albumId) && isId(payload.imageId)
        && isSmallInt(payload.version) && isSmallInt(payload.keyVersion) && isEncryptedImage(payload.encrypted),
    ALBUM_DENIED: payload => isId(payload.albumId),
    ALBUM_REVOKED: payload => isId(payload.albumId),
    ALBUM_VIEW_CLOSED: payload => isId(payload.albumId),
    ALBUM_KEY_REQUEST: payload => isId(payload.albumId) && (payload.viewId === undefined || isId(payload.viewId)),
    SNAP_VIEW_REQUEST: payload => isId(payload.snapId),
    SNAP_VIEW_GRANT: payload => isId(payload.snapId) && isOptionalString(payload.key, 100),
    SNAP_VIEW_DENIED: payload => payload.snapId === null || isId(payload.snapId),
    SNAP_STREAM_START: payload => isId(payload.snapId) && isId(payload.streamId),
    SNAP_STREAM_PLAYING: payload => isId(payload.snapId),
    SNAP_STREAM_END: payload => isId(payload.snapId),
    SNAP_VIEW_CLOSED: payload => isId(payload.snapId),
    // Schwarm (T36 P3): Gruppe bzw. Chat bei Anfragen an andere als den Absender.
    ORIGINAL_REQUEST: payload => isId(payload.messageId) && (payload.conversationId === undefined || isId(payload.conversationId)),
    ORIGINAL_MISSING: payload => isId(payload.messageId),
    ORIGINAL_CHUNK: payload => isId(payload.messageId) && isSmallInt(payload.index) && isSmallInt(payload.total)
        && payload.total <= 400 && typeof payload.data === 'string' && payload.data.length <= 64 * 1024,
    IMAGE_REQUEST: payload => isId(payload.imageId) && (payload.version === undefined || isSmallInt(payload.version)),
    // Sticker nachladen (stickers.js): nach Pruefsumme fragen, Bild (PNG/WebP) mit Massen zurueck.
    STICKER_REQUEST: payload => typeof payload.sha256 === 'string' && payload.sha256.length <= 64,
    STICKER_MISSING: payload => typeof payload.sha256 === 'string' && payload.sha256.length <= 64,
    STICKER_RESPONSE: payload => typeof payload.sha256 === 'string' && payload.sha256.length <= 64 && typeof payload.data === 'string'
        && payload.data.length <= 60000 && /^data:image\/(?:png|webp);base64,/.test(payload.data.slice(0, 30))
        && Number.isInteger(payload.w) && payload.w > 0 && payload.w <= 1024 && Number.isInteger(payload.h) && payload.h > 0 && payload.h <= 1024,
    IMAGE_RESPONSE: payload => isId(payload.imageId) && isSmallInt(payload.version)
        && (payload.encrypted ? isEncryptedImage(payload.encrypted) : isOptionalString(payload.data, MAX_INLINE_IMAGE_LENGTH))
};

function isValidSecurePayload(payload) {
    if (!payload || typeof payload !== 'object' || typeof payload.type !== 'string') return false;
    const validator = PAYLOAD_VALIDATORS[payload.type];
    if (!validator) return false;
    try {
        return validator(payload) === true;
    } catch {
        return false;
    }
}
