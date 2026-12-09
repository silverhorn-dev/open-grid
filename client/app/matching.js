// ================= MATCHING, CHAT-BERECHTIGUNGEN, PROFIL-SICHTBARKEIT =================
// Flammen (MATCH_PING) und Match-Aufloesungen (MATCH_RESET) sind normale Chat-Operationen:
// verschluesselt, idempotent, per P2P oder Pfad C, im Chat-Sync enthalten. Ein Match besteht,
// wenn beide Seiten nach der letzten Aufloesung eine Flamme gesendet haben. Der Server weiss nichts.
// Auch nach einem Match duerfen weiter Flammen kommen. Erhaltene Flammen bleiben eine Weile sichtbar und
// stapeln sich: 2 = Doppelflamme, mehr = kleine Zahl (flameIndicator). Beides legt der Router fest
// (/api/config `flames`: FLAME_VISIBLE_HOURS, Standard 48 h; FLAME_COOLDOWN_MINUTES, Standard 60 min).
const DEFAULT_FLAME_VISIBLE_HOURS = 48;
const DEFAULT_FLAME_COOLDOWN_MINUTES = 60;

function flameVisibleMs() {
    const hours = Number(state.appConfig?.flames?.visibleHours);
    return (Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_FLAME_VISIBLE_HOURS) * 60 * 60 * 1000;
}

// Abstand zwischen zwei Flammen an dieselbe Person.
function flameCooldownMs() {
    const minutes = Number(state.appConfig?.flames?.cooldownMinutes);
    return (Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_FLAME_COOLDOWN_MINUTES) * 60 * 1000;
}
const CHAT_LIMIT_OPTIONS = [1, 3, 5, 10];
const HIDDEN_PEER_NAME = t('matching.someoneNearby');

// verifiedOnly (Board T37 V4): in Entdecken-Chats duerfen nur Profile mit gueltigem Haken schreiben (verify.js).
const DEFAULT_CHAT_POLICY = { mode: 'A', limit: 5, allowImages: true, verifiedOnly: false };

function getMyVisibility() {
    return [1, 2, 3].includes(state.myProfile.visibility) ? state.myProfile.visibility : 1;
}

function getMyChatPolicy() {
    const policy = state.myProfile.chatPolicy || {};
    return {
        mode: ['A', 'B', 'C'].includes(policy.mode) ? policy.mode : DEFAULT_CHAT_POLICY.mode,
        limit: CHAT_LIMIT_OPTIONS.includes(policy.limit) ? policy.limit : DEFAULT_CHAT_POLICY.limit,
        allowImages: policy.allowImages !== false,
        // Ohne eigene Wahl gilt der Standard des Routers (CLIENT_DEFAULTS.chatVerifiedOnly, sonst aus).
        verifiedOnly: typeof policy.verifiedOnly === 'boolean' ? policy.verifiedOnly
            : typeof clientDefault === 'function' && clientDefault('chatVerifiedOnly', false) === true
    };
}

// Die Regel "nur Verifizierte" gilt nur fuer Entdecken-Chats (Dating), nie fuer Chat & Freunde.
function verifiedRuleApplies(peerId) {
    return !(typeof chatScopeOf === 'function' && chatScopeOf(peerId) === 'social');
}

function sanitizeChatPolicy(policy) {
    if (!policy || typeof policy !== 'object') return { ...DEFAULT_CHAT_POLICY };
    return {
        mode: ['A', 'B', 'C'].includes(policy.mode) ? policy.mode : 'A',
        limit: CHAT_LIMIT_OPTIONS.includes(policy.limit) ? policy.limit : 5,
        allowImages: policy.allowImages !== false,
        verifiedOnly: policy.verifiedOnly === true
    };
}

// ----- Match-Zustand -----
function emptyMatchEntry() {
    return { sentAt: 0, receivedAt: 0, resetAt: 0 };
}

function getMatchEntry(peerId) {
    return state.matchState[peerId] || emptyMatchEntry();
}

function isMatched(peerId) {
    const entry = getMatchEntry(peerId);
    return entry.sentAt > entry.resetAt && entry.receivedAt > entry.resetAt;
}

function hasReceivedFlame(peerId) {
    const entry = getMatchEntry(peerId);
    return entry.receivedAt > entry.resetAt;
}

// Erhaltene Flammen, die noch sichtbar sind (nach der letzten Aufloesung, juenger als die Sichtdauer).
function visibleFlameCount(peerId, now = Date.now()) {
    const entry = getMatchEntry(peerId);
    return (entry.flames || []).filter(at => at > entry.resetAt && at > now - flameVisibleMs()).length;
}

// Flammen-Symbol fuer Grid, Chatliste und Profil: bei Match oder sichtbaren Flammen. 1 = Flamme,
// 2 = Doppelflamme, mehr = Flamme mit Zahl. null = nichts anzeigen.
function flameIndicator(peerId, className = '') {
    const matched = isMatched(peerId);
    const count = visibleFlameCount(peerId);
    if (!matched && !count) return null;
    const indicator = document.createElement('span');
    indicator.className = `flame-indicator${matched ? ' is-match' : ''}${count > 1 ? ' is-stacked' : ''} ${className}`.trim();
    indicator.dataset.flames = String(count);
    indicator.title = matched
        ? (count > 1 ? t('matching.matchWithFlames', { count }) : t('common.match'))
        : (count > 1 ? t('matching.flamesReceived', { count }) : t('common.sentYouFlame'));
    indicator.innerHTML = count === 2
        ? '<i class="fa-solid fa-fire"></i><i class="fa-solid fa-fire flame-second"></i>'
        : '<i class="fa-solid fa-fire"></i>';
    if (count > 2) {
        const badge = document.createElement('span');
        badge.className = 'flame-count';
        badge.textContent = count > 99 ? '99+' : String(count);
        indicator.appendChild(badge);
    }
    return indicator;
}

function hasSentFlame(peerId) {
    const entry = getMatchEntry(peerId);
    return entry.sentAt > entry.resetAt;
}

function recordMatchOperation(peerId, operation) {
    const entry = { ...getMatchEntry(peerId) };
    const at = operation.createdAt || 0;
    if (operation.type === 'MATCH_PING') {
        if (operation.actorId === state.myProfile.id) entry.sentAt = Math.max(entry.sentAt, at);
        else {
            entry.receivedAt = Math.max(entry.receivedAt, at);
            entry.flames = [...new Set([...(entry.flames || []), at])].sort((a, b) => a - b).slice(-50);
        }
    } else if (operation.type === 'MATCH_RESET') {
        entry.resetAt = Math.max(entry.resetAt, at);
    }
    state.matchState[peerId] = entry;
}

// Beim Start aus dem Operations-Log aufbauen.
async function loadMatchState() {
    const operations = await getAllDatabaseRecords('chatOperations').catch(() => []);
    state.matchState = {};
    operations
        .filter(operation => operation.type === 'MATCH_PING' || operation.type === 'MATCH_RESET')
        .forEach(operation => recordMatchOperation(operation.peerId, operation));
}

// Aus applyChatOperation: gibt false zurueck, wenn die Operation ungueltig ist.
async function applyMatchOperation(peerId, operation) {
    if (operation.actorId !== peerId && operation.actorId !== state.myProfile.id) return false;
    const wasMatched = isMatched(peerId);
    recordMatchOperation(peerId, operation);
    rememberChatPeer(peerId);
    const nowMatched = isMatched(peerId);
    if (wasMatched !== nowMatched) syncChatGate();
    if (!wasMatched && nowMatched) {
        await releaseHeldMessages(peerId);
        if (operation.actorId === peerId) {
            notifyInApp('match', t('matching.matchWith', { name: getPeerPresentation(peerId).name || HIDDEN_PEER_NAME }), 'success');
            recordInteraction(peerId, 'flame', operation.createdAt || Date.now()).catch(logBackgroundError('applyMatchOperation'));
        }
        // Das Profil ist jetzt fuer diesen Peer vollstaendig: neu anfragen.
        sendSecurePayload(peerId, { type: 'PROFILE_REQUEST' }).catch(logBackgroundError('applyMatchOperation'));
    } else if (operation.type === 'MATCH_PING' && operation.actorId === peerId) {
        // Flamme vor dem Match oder eine weitere danach.
        notifyInApp('flame', t('matching.sentYouFlame', { value: getPeerPresentation(peerId).name || HIDDEN_PEER_NAME }));
        recordInteraction(peerId, 'flame', operation.createdAt || Date.now()).catch(logBackgroundError('applyMatchOperation'));
    }
    if (wasMatched && !nowMatched) sendSecurePayload(peerId, { type: 'PROFILE_REQUEST' }).catch(logBackgroundError('applyMatchOperation'));
    renderMatchUi(peerId);
    return true;
}

async function sendMatchOperation(peerId, type) {
    const wasMatched = isMatched(peerId);
    const operation = {
        operationId: `${type === 'MATCH_PING' ? 'flame' : 'unmatch'}:${window.crypto.randomUUID()}`,
        peerId,
        type,
        actorId: state.myProfile.id,
        createdAt: Date.now()
    };
    await applyChatOperation(peerId, operation);
    const { peerId: _localPeerId, ...sharedOperation } = operation;
    // Benachrichtigung beim anderen: Flamme bzw. Match (wenn er schon eine geschickt hatte); ein Entmatchen
    // meldet nichts. Ohne direkte Verbindung nach 10 s ueber Pfad C (mit Push dieser Art), direkt
    // zugestellt an einen abwesenden Partner per Anstupsen.
    const notifyKind = type === 'MATCH_PING' ? (!wasMatched && isMatched(peerId) ? 'match' : 'flame') : null;
    await sendSecurePayload(peerId, { type: 'CHAT_OPERATION', operation: sharedOperation }, path => {
        if (path === 'p2p' && notifyKind) nudgeAwayPeer(peerId, notifyKind);
    }, { notifyKind });
}

function flameCooldownLeft(peerId) {
    const entry = getMatchEntry(peerId);
    return Math.max(0, entry.sentAt + flameCooldownMs() - Date.now());
}

// Auch nach einem Match moeglich (eine weitere Flamme), mit Abstand (flameCooldownMs).
async function sendFlame(peerId) {
    if (!peerId || isPeerBlocked(peerId)) return;
    if (flameCooldownLeft(peerId) > 0) {
        const minutes = Math.ceil(flameCooldownLeft(peerId) / 60000);
        const time = minutes < 90 ? t('matching.inMinutes', { count: minutes }) : t('matching.inHours', { count: Math.round(minutes / 60) });
        showToast(t('matching.youAlreadySentFlameNext', { time }), 'info');
        return;
    }
    const wasMatched = isMatched(peerId);
    await sendMatchOperation(peerId, 'MATCH_PING');
    showToast(!wasMatched && isMatched(peerId) ? t('matching.match') : t('matching.flameSent2'), 'success');
}

async function dissolveMatch(peerId) {
    if (!isMatched(peerId) || !window.confirm(t('matching.reallyUndoMatchRestrictionsWill'))) return;
    await sendMatchOperation(peerId, 'MATCH_RESET');
}

// ----- Chat-Berechtigungen (durchgesetzt beim Empfaenger) -----
// Ein Chat gilt als angenommen bei Match oder wenn man dem anderen selbst schon geschrieben hat.
function messageHasImage(message) {
    return Boolean(message?.snapData || message?.album || message?.secureSnap || message?.snapMode);
}

// true = Nachricht wird zurueckgehalten (nicht angezeigt), bis es ein Match gibt.
async function shouldHoldIncomingMessage(peerId, message) {
    if (message.senderId !== peerId || isConnectedPeer(peerId)) return false;
    const policy = getMyChatPolicy();
    const verifiedRule = policy.verifiedOnly && verifiedRuleApplies(peerId);
    if (policy.mode === 'A' && !verifiedRule) return false;
    // Liest aus der Datenbank, der Chat muss dafuer nicht geoeffnet sein.
    const stored = await getDatabaseRecordsByIndex('messages', 'peerId', peerId).catch(() => []);
    if (stored.some(item => (typeof isOwnNode === 'function' ? isOwnNode(item.senderId) : item.senderId === state.myProfile.id) && !item.held)) return false;
    // Ohne gueltigen Haken zurueckhalten; kommt er spaeter mit dem Profil, gibt recheckVerifiedHolds frei.
    if (verifiedRule && !(typeof checkPeerVerification === 'function' && await checkPeerVerification(peerId).catch(() => false))) return true;
    if (policy.mode === 'A') return false;
    if (policy.mode === 'C') return true;
    if (!policy.allowImages && messageHasImage(message)) return true;
    const received = stored.filter(item => item.senderId === peerId && !item.held && item.id !== message.id).length;
    return received >= policy.limit;
}

async function releaseHeldMessages(peerId) {
    const stored = await getDatabaseRecordsByIndex('messages', 'peerId', peerId).catch(() => []);
    const held = stored.filter(message => message.held);
    for (const message of held) {
        delete message.held;
        await persistChatMessage(peerId, message);
        if (!state.chats[peerId]) state.chats[peerId] = [];
        const index = state.chats[peerId].findIndex(item => item.id === message.id);
        if (index >= 0) state.chats[peerId][index] = message;
        else state.chats[peerId].push(message);
    }
    if (held.length && state.activeChatPeerId === peerId) renderChatHistory();
}

// Profil mit Haken angekommen: wegen "nur Verifizierte" zurueckgehaltene Nachrichten erneut pruefen (in Reihenfolge,
// damit Nachrichten-Grenzen weiter gelten).
async function recheckVerifiedHolds(peerId) {
    if (!getMyChatPolicy().verifiedOnly || !verifiedRuleApplies(peerId)) return;
    if (!(typeof checkPeerVerification === 'function' && await checkPeerVerification(peerId).catch(() => false))) return;
    const stored = await getDatabaseRecordsByIndex('messages', 'peerId', peerId).catch(() => []);
    const held = stored.filter(message => message.held && message.senderId === peerId)
        .sort((left, right) => (left.createdAt || 0) - (right.createdAt || 0));
    let released = 0;
    for (const message of held) {
        delete message.held;
        if (await shouldHoldIncomingMessage(peerId, message)) {
            message.held = true;
            continue;
        }
        released++;
        await persistChatMessage(peerId, message);
        if (!state.chats[peerId]) state.chats[peerId] = [];
        const index = state.chats[peerId].findIndex(item => item.id === message.id);
        if (index >= 0) state.chats[peerId][index] = message;
        else state.chats[peerId].push(message);
    }
    if (released && state.activeChatPeerId === peerId) renderChatHistory();
}

// Texte je Bereich: Grid/Event sprechen von Match und Flamme, Chat/Freunde von Freundschaft und Adden.
function connectionWording() {
    return isSocialMode()
        ? { single: t('common.add'), plural: t('matching.friends'), action: t('matching.addPerson'), social: true }
        : { single: t('common.match'), plural: t('matching.matches'), action: t('matching.sendFlame2'), social: false };
}

// Absender-Sicht: was erlaubt die Einstellung des anderen? (nur Anzeige, durchgesetzt wird beim Empfaenger)
function getPeerChatAllowance(peerId) {
    // Gruppe (conversations.js): Mitglieder schreiben frei.
    if ((typeof isGroupId === 'function' && isGroupId(peerId))) {
        if (!getGroup(peerId)) return { allowed: false, remaining: 0, images: false, reason: t('groups.unknown') };
        if (!isGroupActive(peerId)) return { allowed: false, remaining: 0, images: false, reason: getGroup(peerId).left ? t('groups.youLeft') : t('groups.youAreRemoved') };
        return { allowed: true, remaining: Infinity, images: true };
    }
    // Profil geloescht (account.js): hier kommt nichts mehr an.
    if (typeof isProfileDeleted === 'function' && isProfileDeleted(peerId)) {
        return { allowed: false, remaining: 0, images: false, reason: t('chat.profileDeletedNoWriting') };
    }
    if (isConnectedPeer(peerId)) return { allowed: true, remaining: Infinity, images: true };
    // Hat der andere schon geschrieben, hat er den Chat angenommen.
    const peerWrote = (state.chats[peerId] || []).some(message => message.senderId === peerId && !message.held);
    if (peerWrote) return { allowed: true, remaining: Infinity, images: true };
    // Entdecken ohne bekanntes Profil (z. B. gerade per Einladung geoeffnet): die Chat-Sperre des
    // anderen ist noch unbekannt. Erst das Profil holen, statt Nachrichten zu schicken, die er wegen
    // "Nur Matches" zurueckhaelt (die Sperre gilt auch fuer Eingeladene).
    if (!state.cachedProfiles[peerId] && chatScopeOf(peerId) === 'discovery') {
        requestMissingProfile(peerId);
        return { allowed: false, remaining: 0, images: false, reason: t('matching.waitingForProfile') };
    }
    const policy = sanitizeChatPolicy(state.cachedProfiles[peerId]?.chatPolicy);
    // "Nur verifizierte Profile" beim anderen (Dating): ohne eigenen gueltigen Haken kein Schreiben.
    if (policy.verifiedOnly && verifiedRuleApplies(peerId) && !(typeof ownVerification === 'function' && ownVerification())) {
        const canVerify = typeof verifyConfig === 'function' && verifyConfig().enabled;
        return { allowed: false, remaining: 0, images: false, reason: canVerify ? t('verify.onlyVerifiedCanWrite') : t('verify.onlyVerifiedNoCheck') };
    }
    if (policy.mode === 'A') return { allowed: true, remaining: Infinity, images: true };
    const wording = connectionWording();
    if (policy.mode === 'C') {
        const reason = wording.social ? t('matching.onlyFriendsCanWriteAdd') : t('matching.onlyMatchesCanWriteSend');
        return { allowed: false, remaining: 0, images: false, reason };
    }
    const sent = (state.chats[peerId] || []).filter(message => (typeof isOwnNode === 'function' ? isOwnNode(message.senderId) : message.senderId === state.myProfile.id) && !message.deleted).length;
    const remaining = Math.max(0, policy.limit - sent);
    return {
        allowed: remaining > 0,
        remaining,
        images: policy.allowImages,
        reason: remaining > 0 ? null : wording.social
            ? t('matching.messageLimitUntilAddingReached')
            : t('matching.messageLimitUntilMatchReached')
    };
}

// ----- Profil-Sichtbarkeit (durchgesetzt beim Besitzer) -----
function isGalleryVisibleTo(peerId) {
    return getMyVisibility() === 1 || isConnectedPeer(peerId);
}

// Modus der Anfrage (Nutzer 2026-12-02): jede Profil-Anfrage nennt den Modus des Anfragenden (`view`
// 'discovery' | 'social'), geantwortet wird mit dem Profil dieses Modus, nicht nach dem eigenen aktiven Modus
// (vorher bekamen Fremde aus dem Grid das Social-Profil, wenn man selbst gerade in "Chat & Freunde" war).
// Grenzen: ein Kontakt aus "Chat & Freunde" bekommt beim Entdecken das Entdecken-Profil nur, wenn ich mich im Grid
// nicht vor ihm verstecke (`gridHideFrom`, Gegenstueck zu hiddenFromMyGrid); ein Kontakt aus "Grid & Event" bekommt
// nie das Social-Profil. Gilt nur waehrend buildProfilePayloadFor.
let requestedArea = null; // { peerId, area, grid }

// Nur fuer Ansichten (Profil-Popup, Grid-Vorladen); Anfragen fuer das Chat-Profil (Chatliste, Verbindungsaufbau,
// Freund/Match) ohne Modus, sonst bliebe das Chat-Profil eines Kontakts beim Entdecken leer.
function profileRequestPayload() {
    const view = typeof inExploringMode === 'function' && !inExploringMode() ? 'social' : 'discovery';
    return { type: 'PROFILE_REQUEST', view };
}

// Bereich fuer eine Anfrage mit Modus; grid = Entdecken-Profil fuer einen Chat-Kontakt (Antwort mit `view: 'grid'`,
// der Empfaenger haelt sie getrennt vom Chat-Profil).
function resolveRequestedArea(peerId, view) {
    const wanted = view === 'grid' ? 'discovery' : view === 'discovery' || view === 'social' ? view : null;
    if (!wanted || !peerId) return null;
    const chat = typeof chatScopeOf === 'function' ? chatScopeOf(peerId) : null;
    if (!chat) return { peerId, area: wanted, grid: false };
    if (chat === wanted) return null;
    if (wanted === 'discovery' && gridViewAllowed(peerId)) return { peerId, area: 'discovery', grid: true };
    return null;
}

function gridViewAllowed(peerId) {
    if (!peerId || typeof chatScopeOf !== 'function' || chatScopeOf(peerId) !== 'social') return false;
    // Match + Freund bekommt das Entdecken-Profil ohnehin mit (Reiter "Dating | Freunde", discoveryProfileFor).
    if (isMatched(peerId) && typeof isFriend === 'function' && isFriend(peerId)) return false;
    const mode = state.myProfile.gridHideFrom;
    if (!mode || mode === 'off' || isMatched(peerId)) return true;
    if (typeof isFriend === 'function' && isFriend(peerId)) return false;
    return !(mode === 'contacts' && (state.chatPeerIds || []).includes(peerId));
}

// Bereich, dessen Profil ein Peer sieht: die Liste des Chats mit ihm, ohne Chat der aktive Modus.
function profileAreaForPeer(peerId) {
    if (peerId && peerId === requestedArea?.peerId) return requestedArea.area;
    const scope = peerId && typeof chatScopeOf === 'function' ? chatScopeOf(peerId) : null;
    if (scope === 'social' || scope === 'discovery') return scope;
    return isSocialMode() ? 'social' : 'discovery';
}

function socialProfileActive() {
    return typeof socialProfileEnabled === 'function' && socialProfileEnabled();
}

// Profilteil (profile.js profilePart) fuer diesen Peer; ohne eigenes Social-Profil immer das Hauptprofil.
function profilePartForPeer(peerId) {
    return typeof profilePart === 'function' ? profilePart(profileAreaForPeer(peerId)) : state.myProfile;
}

// Match + Freund bei eigenem Social-Profil: zusaetzlich das Entdecken-Profil, damit der andere es im
// Profil-Popup unter "Dating" sieht (Reiter, chat.js). Reine Freunde ohne Match bekommen es nicht.
function discoveryProfileFor(peerId) {
    if (!socialProfileActive() || profileAreaForPeer(peerId) !== 'social') return undefined;
    if (!isMatched(peerId) || typeof isFriend !== 'function' || !isFriend(peerId)) return undefined;
    const schemas = typeof PROFILE_SCHEMAS === 'object' && PROFILE_SCHEMAS ? PROFILE_SCHEMAS : {};
    return {
        fields: outgoingFields(state.myProfile.fields, schemas.discovery || PROFILE_SCHEMA, peerVisibilityRank(peerId)).fields,
        avatar: state.myProfile.avatar,
        avatarFull: avatarFullMeta(state.myProfile),
        gallery: state.myProfile.gallery || []
    };
}

// Verweis auf die grosse Fassung des Profilbilds (profile.js), nur mit Profilbild.
function avatarFullMeta(part = state.myProfile) {
    const meta = part.avatarFull;
    return part.avatar && meta?.id ? { id: meta.id, version: meta.version || 1, sha256: meta.sha256 } : undefined;
}

// Haken "Profilbild verifiziert" (verify.js): nur am Entdecken-Profil und nur, solange er zum Bild passt.
function verifiedBadgeFor(part) {
    if (part !== state.myProfile || typeof ownVerification !== 'function') return undefined;
    return ownVerification() || undefined;
}

// Baut das Profil, das genau dieser Peer sehen darf. `audience` bindet ein Match-Profil an ihn.
// options.view: Modus der Anfrage ('discovery' | 'social', alt 'grid'), siehe resolveRequestedArea.
function buildProfilePayloadFor(peerId, { view = null } = {}) {
    requestedArea = resolveRequestedArea(peerId, view);
    try {
        const payload = buildProfilePayload(peerId);
        return requestedArea?.grid ? { ...payload, view: 'grid' } : payload;
    } finally {
        requestedArea = null;
    }
}

function buildProfilePayload(peerId) {
    const visibility = getMyVisibility();
    const part = profilePartForPeer(peerId);
    const matched = isConnectedPeer(peerId);
    const base = {
        id: state.myProfile.id,
        // Bereich des Profils (eigenes Social-Profil): wechselt er, ersetzt der Empfaenger auch bei gleicher Version.
        area: socialProfileActive() ? profileAreaForPeer(peerId) : undefined,
        version: state.myProfile.version,
        updatedAt: state.myProfile.updatedAt,
        visibility,
        chatPolicy: getMyChatPolicy(),
        allowMatchFriends: allowsMatchFriends(),
        // Im Entdecken-Grid verstecken vor Freunden/Chat-Partnern (gefiltert beim anderen).
        gridHideFrom: GRID_HIDE_OPTIONS.includes(state.myProfile.gridHideFrom) && state.myProfile.gridHideFrom !== 'off' ? state.myProfile.gridHideFrom : undefined
    };
    // Kurzstatus (Rich Presence) sehen nur Freunde.
    if (typeof isFriend === 'function' && isFriend(peerId) && state.myProfile.presenceText) base.presenceText = state.myProfile.presenceText;
    const schema = profileSchemaForPeer(peerId);
    if (visibility === 1 || matched) {
        const { fields, elevated } = outgoingFields(part.fields, schema, matched ? peerVisibilityRank(peerId) : 0);
        return {
            ...base,
            // Mit Feldern nur fuer Matches/Freunde an diesen Peer gebunden (nicht im Schwarm weitergeben).
            audience: visibility === 1 && !elevated ? 'public' : peerId,
            fields,
            avatar: part.avatar,
            avatarFull: avatarFullMeta(part),
            verified: verifiedBadgeFor(part),
            gallery: part.gallery || [],
            discoveryProfile: discoveryProfileFor(peerId)
        };
    }
    if (visibility === 2) {
        const { fields } = outgoingFields(part.fields, schema, 0);
        return { ...base, audience: 'public', fields, avatar: part.avatar, avatarFull: avatarFullMeta(part), verified: verifiedBadgeFor(part), gallery: [], restricted: true };
    }
    return { ...base, audience: 'public', fields: {}, avatar: null, gallery: [], restricted: true };
}

// Welches Profil ein Peer sieht, richtet sich nach der Liste des Chats mit ihm, nicht nach dem
// eigenen gerade aktiven Modus: "Chat & Freunde" = Chat- bzw. Freunde-Schema, "Grid & Event" =
// Entdecken- bzw. Event-Schema. Ohne Chat (z. B. aus dem Grid) gilt der aktive Modus.
function profileSchemaForPeer(peerId) {
    const schemas = typeof PROFILE_SCHEMAS === 'object' && PROFILE_SCHEMAS ? PROFILE_SCHEMAS : {};
    const scope = peerId && peerId === requestedArea?.peerId ? requestedArea.area : peerId && typeof chatScopeOf === 'function' ? chatScopeOf(peerId) : null;
    if (scope === 'social') {
        const friend = typeof isFriend === 'function' && isFriend(peerId);
        return (friend && schemas.friends) || schemas.chat || schemas.friends || PROFILE_SCHEMA;
    }
    if (scope === 'discovery') return (state.appMode === 'event' && schemas.event) || schemas.discovery || PROFILE_SCHEMA;
    return PROFILE_SCHEMA;
}

// Nur Felder des passenden Schemas gehen raus (z. B. in "Chat & Freunde" keine Dating-Details).
// Alle Felder des Schemas fuer diesen Peer, ohne Sichtbarkeits-Filter (eigene Anzeige, Tests).
function activeSchemaFields(peerId = null) {
    return outgoingFields(profilePartForPeer(peerId).fields, profileSchemaForPeer(peerId), FIELD_VISIBILITY_LEVELS.length - 1).fields;
}

// ----- Was nach aussen geht (Board T42 P3/P4) -----
// Wert je Typ: ein Datum (Geburtstag) geht nur als Alter in Jahren raus (ageFromDate, config.js).
function outgoingFieldValue(field, value) {
    if (field?.type === 'date') return (typeof ageFromDate === 'function' ? ageFromDate(value) : null) ?? undefined;
    return value;
}

// Sichtbarkeit je Feld: 'all' < 'matches' < 'friends'. Es gilt die strengere von Schema-Standard
// (`visibility`) und eigener Wahl (`fieldVisibility`); alte `privateFields` (Sichtbarkeitsstufe 2) = 'matches'.
const FIELD_VISIBILITY_LEVELS = ['all', 'matches', 'friends'];
const fieldVisibilityRank = level => Math.max(0, FIELD_VISIBILITY_LEVELS.indexOf(level));

function fieldVisibilityOf(field) {
    if (!field || field.key === 'displayName') return 'all';
    const own = state.myProfile?.fieldVisibility?.[field.key];
    const legacy = getMyVisibility() === 2 && (state.myProfile?.privateFields || []).includes(field.key) ? 'matches' : 'all';
    return FIELD_VISIBILITY_LEVELS[Math.max(fieldVisibilityRank(field.visibility), fieldVisibilityRank(own), fieldVisibilityRank(legacy))];
}

// Wie nah ein Peer steht: Freund 2, Match 1, sonst 0.
function peerVisibilityRank(peerId) {
    if (!peerId) return 0;
    if (typeof isFriend === 'function' && isFriend(peerId)) return 2;
    return isMatched(peerId) ? 1 : 0;
}

// Felder fuer eine Naehe-Stufe: nur Felder des Schemas, Werte je Typ, Sichtbarkeit beachtet.
// elevated = enthaelt Felder ueber 'all' (dann nicht als oeffentliches Profil weitergeben).
function outgoingFields(fields = {}, schema = [], rank = 0) {
    const byKey = new Map((schema || []).map(field => [field.key, field]));
    const result = {};
    let elevated = false;
    for (const [key, value] of Object.entries(fields || {})) {
        const field = byKey.get(key) || (key === 'displayName' ? { key } : null);
        if (!field || !fieldConditionMet(field, fields, schema)) continue;
        const level = fieldVisibilityRank(fieldVisibilityOf(field));
        if (level > rank) continue;
        const outgoing = outgoingFieldValue(field, value);
        if (outgoing === undefined) continue;
        if (level > 0) elevated = true;
        result[key] = outgoing;
    }
    return { fields: result, elevated };
}

// ----- Bedingte Felder (Board T42 P5) -----
// Ein Feld mit `showIf` gilt nur, wenn das genannte Feld passt (und selbst gilt). Sonst blendet das Formular
// es aus, es zaehlt nicht als Pflicht und geht nicht raus (der Wert bleibt lokal, falls es wieder gilt).
function fieldConditionMet(field, fields = {}, schema = [], depth = 0) {
    const condition = field?.showIf;
    if (!condition) return true;
    if (depth > 8) return false;
    const parent = (schema || []).find(entry => entry.key === condition.field);
    if (!parent || !fieldConditionMet(parent, fields, schema, depth + 1)) return false;
    const value = fields?.[condition.field];
    if ('equals' in condition) return value === condition.equals;
    const have = Array.isArray(value) ? value : value === undefined || value === null || value === '' ? [] : [String(value)];
    return have.some(item => condition.in.includes(item));
}

// Erstes Pflichtfeld ohne Wert; ausgeblendete (bedingte) Felder zaehlen nicht.
function firstMissingRequired(schema, fields = {}) {
    const empty = value => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
    return (schema || []).find(field => field.required && fieldConditionMet(field, fields, schema) && empty(fields[field.key])) || null;
}

function setFieldVisibility(fieldKey, level) {
    const choices = { ...(state.myProfile.fieldVisibility || {}) };
    if (level && level !== 'all' && FIELD_VISIBILITY_LEVELS.includes(level)) choices[fieldKey] = level;
    else delete choices[fieldKey];
    state.myProfile.fieldVisibility = choices;
    // Alte Liste "nur fuer Matches" geht in der neuen Wahl auf.
    if (Array.isArray(state.myProfile.privateFields)) state.myProfile.privateFields = state.myProfile.privateFields.filter(key => key !== fieldKey);
}

// Darf ein empfangenes Profil (direkt oder ueber den Schwarm) gespeichert werden?
function isProfileAudienceAcceptable(profile) {
    return !profile?.audience || profile.audience === 'public' || profile.audience === state.myProfile.id;
}

function isProfileShareable(profile) {
    return !profile?.audience || profile.audience === 'public';
}

// Was der Router zu sehen bekommt.
function getRegistrationIdentity() {
    if (getMyVisibility() === 3) return { name: '', thumbnail: null };
    // Nur echte Bilder an den Router, keine externen Platzhalter-URLs alter Profile. Profil des aktiven Modus.
    const part = profilePartForPeer(null);
    const avatar = part.avatar;
    return {
        name: part.fields?.displayName || state.myProfile.fields.displayName || 'Peer',
        thumbnail: typeof avatar === 'string' && avatar.startsWith('data:image/') ? avatar : null
    };
}

function displayNameFor(peerId) {
    const presentation = getPeerPresentation(peerId);
    return presentation.name || HIDDEN_PEER_NAME;
}

// Spiegelt Modus + angenommene Peers fuer den Service Worker (der keine Chat-Regeln kennt).
async function syncChatGate() {
    try {
        const messages = await getAllDatabaseRecords('messages');
        const accepted = new Set(messages
            .filter(message => (typeof isOwnNode === 'function' ? isOwnNode(message.senderId) : message.senderId === state.myProfile.id) && !message.held)
            .map(message => message.peerId));
        Object.keys(state.matchState).filter(isMatched).forEach(peerId => accepted.add(peerId));
        Object.keys(state.friendState).filter(isFriend).forEach(peerId => accepted.add(peerId));
        // "V" = alle schreiben, aber nur Verifizierte (verify.js): der SW merkt solche Nachrichten auch vor.
        const policy = getMyChatPolicy();
        await putDatabaseRecord('keys', { id: 'chat-gate', mode: policy.mode === 'A' && policy.verifiedOnly ? 'V' : policy.mode, acceptedPeerIds: [...accepted] });
    } catch (error) {
        logDebug(`Could not sync chat gate: ${error.message}`);
    }
}

// Vom Service Worker gespeicherte Nachrichten nicht angenommener Peers nachtraeglich pruefen.
async function resolvePendingPolicyMessages(peerId, messages) {
    for (const message of messages.filter(item => item.policyPending)) {
        delete message.policyPending;
        delete message.held;
        if (await shouldHoldIncomingMessage(peerId, message)) message.held = true;
        await persistChatMessage(peerId, message);
    }
}

// ----- Einstellungen -----
async function updateMatchingSetting(key, value) {
    if (key === 'visibility') state.myProfile.visibility = Number(value);
    else if (key === 'chatMode') state.myProfile.chatPolicy = { ...getMyChatPolicy(), mode: value };
    else if (key === 'chatLimit') state.myProfile.chatPolicy = { ...getMyChatPolicy(), limit: Number(value) };
    else if (key === 'chatImages') state.myProfile.chatPolicy = { ...getMyChatPolicy(), allowImages: Boolean(value) };
    else if (key === 'chatVerifiedOnly') state.myProfile.chatPolicy = { ...getMyChatPolicy(), verifiedOnly: Boolean(value) };
    else if (key === 'matchFriends') {
        // Steht im Profil (nicht als Feld sichtbar): Matches bekommen dann keinen "Adden"-Knopf.
        state.myProfile.allowMatchFriends = Boolean(value);
    } else if (key === 'gridHideFrom') {
        state.myProfile.gridHideFrom = GRID_HIDE_OPTIONS.includes(value) ? value : 'off';
    }
    renderMatchingSettings();
    if (key === 'visibility' && typeof renderProfileForm === 'function') renderProfileForm();
    await syncChatGate();
    // Neue Version, damit Peers das geaenderte Profil (Sichtbarkeit, Chat-Regeln) uebernehmen.
    await saveUserProfile();
}

function renderMatchingSettings() {
    const policy = getMyChatPolicy();
    const visibility = document.getElementById('profile-visibility-select');
    if (visibility) visibility.value = String(getMyVisibility());
    const mode = document.getElementById('chat-mode-select');
    if (mode) mode.value = policy.mode;
    const limit = document.getElementById('chat-limit-select');
    if (limit) limit.value = String(policy.limit);
    const images = document.getElementById('chat-images-toggle');
    if (images) images.checked = policy.allowImages;
    document.getElementById('chat-limit-options')?.classList.toggle('hidden', policy.mode !== 'B');
    // Nur, wenn der Router verifiziert (oder die Regel schon an ist, damit man sie abschalten kann).
    const verifiedOnly = document.getElementById('chat-verified-toggle');
    if (verifiedOnly) verifiedOnly.checked = policy.verifiedOnly;
    document.getElementById('chat-verified-row')?.classList.toggle('hidden', policy.mode === 'C'
        || !(policy.verifiedOnly || (typeof verifyConfig === 'function' && verifyConfig().enabled)));
    const matchFriends = document.getElementById('match-friends-toggle');
    if (matchFriends) matchFriends.checked = state.myProfile.allowMatchFriends !== false;
    const gridHide = document.getElementById('grid-hide-from-select');
    if (gridHide) gridHide.value = GRID_HIDE_OPTIONS.includes(state.myProfile.gridHideFrom) ? state.myProfile.gridHideFrom : 'off';
}

// ----- Im Entdecken-Grid verstecken vor Freunden (bzw. auch Chat-Partnern) -----
// Einseitig: steht im eigenen signierten Profil (`gridHideFrom`), gefiltert wird beim anderen. Wer es bei
// sich an hat, verschwindet aus dem Entdecken-/Event-Grid seiner Freunde; sieht sie selbst aber weiter,
// solange die das nicht auch anhaben. Matches sehen sich immer. Der Router weiss davon nichts.
const GRID_HIDE_OPTIONS = ['off', 'friends', 'contacts'];

function hiddenFromMyGrid(peerId) {
    const mode = state.cachedProfiles[peerId]?.gridHideFrom;
    if (!mode || mode === 'off' || isMatched(peerId)) return false;
    if (typeof isFriend === 'function' && isFriend(peerId)) return true;
    return mode === 'contacts' && (state.chatPeerIds || []).includes(peerId);
}

// ----- UI -----
function renderMatchUi(peerId) {
    renderActivePeerList();
    if (typeof renderGridTabs === 'function') renderGridTabs();
    if (state.activeModalPeerId === peerId) renderProfileMatchActions(peerId);
    if (state.activeChatPeerId === peerId) {
        updateChatActionButtons();
        renderChatAllowance();
    }
}

function renderProfileMatchActions(peerId) {
    const container = document.getElementById('modal-match-actions');
    if (!container) return;
    container.innerHTML = '';
    if (!peerId || isPeerBlocked(peerId)) return;
    // Chat-/Freunde-Modus: Adden statt Flamme.
    if (isSocialMode()) {
        renderProfileFriendActions(container, peerId);
        return;
    }
    const status = document.createElement('div');
    status.className = 'text-xs text-slate-400 flex items-center gap-1.5';
    const button = document.createElement('button');
    button.type = 'button';
    if (isMatched(peerId)) {
        status.appendChild(flameIndicator(peerId, 'text-orange-400'));
        status.appendChild(document.createTextNode(` ${t('matching.itsMatch')}`));
        button.className = 'text-xs px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800';
        button.textContent = t('matching.undoMatch');
        button.onclick = () => dissolveMatch(peerId);
        // Nach dem Match weiter Flammen schicken (eine pro Tag).
        const again = document.createElement('button');
        again.type = 'button';
        again.className = 'text-xs px-3 py-1.5 rounded-lg bg-orange-500/20 border border-orange-500/40 text-orange-300 hover:bg-orange-500/30 font-semibold flex items-center gap-1.5 disabled:opacity-50';
        again.innerHTML = '<i class="fa-solid fa-fire"></i>';
        again.appendChild(document.createTextNode(` ${t('matching.sendFlame')}`));
        again.disabled = flameCooldownLeft(peerId) > 0;
        again.onclick = () => sendFlame(peerId);
        const matchedActions = document.createElement('div');
        matchedActions.className = 'flex items-center gap-2';
        matchedActions.append(again, button);
        container.append(status, matchedActions);
        // Nach einem Match auch adden, wenn beide es erlauben.
        if (canAddMatch(peerId)) {
            const friendRow = document.createElement('div');
            friendRow.className = 'w-full flex items-center justify-between gap-2 pt-2 mt-1 border-t border-slate-800';
            renderProfileFriendActions(friendRow, peerId);
            container.appendChild(friendRow);
        }
        return;
    } else {
        if (hasReceivedFlame(peerId)) status.textContent = t('common.sentYouFlame');
        else if (hasSentFlame(peerId)) status.textContent = t('matching.flameSent');
        button.className = 'text-xs px-3 py-1.5 rounded-lg bg-orange-500/20 border border-orange-500/40 text-orange-300 hover:bg-orange-500/30 font-semibold flex items-center gap-1.5 disabled:opacity-50';
        button.innerHTML = '<i class="fa-solid fa-fire"></i>';
        button.appendChild(document.createTextNode(` ${hasReceivedFlame(peerId) ? t('matching.flameBack') : t('matching.sendFlame')}`));
        button.disabled = flameCooldownLeft(peerId) > 0;
        button.onclick = () => sendFlame(peerId);
    }
    container.append(status, button);
}

// Hinweis/Sperre ueber dem Eingabefeld (Absender-Sicht).
function renderChatAllowance() {
    const hint = document.getElementById('chat-allowance-hint');
    const peerId = state.activeChatPeerId;
    if (!hint) return;
    if (!peerId || isPeerBlocked(peerId)) {
        hint.classList.add('hidden');
        return;
    }
    const allowance = getPeerChatAllowance(peerId);
    const input = document.getElementById('chat-input');
    const send = document.getElementById('send-chat-btn');
    if (input) input.disabled = !allowance.allowed;
    if (send) send.disabled = !allowance.allowed;
    document.querySelectorAll('[data-chat-image-action]').forEach(button => {
        button.disabled = !allowance.allowed || !allowance.images;
    });
    if (allowance.allowed && allowance.remaining === Infinity) {
        hint.classList.add('hidden');
        return;
    }
    hint.classList.remove('hidden');
    hint.innerHTML = '';
    const text = document.createElement('span');
    const social = connectionWording().social;
    const remainingText = allowance.remaining === 1
        ? (social ? t('matching.1MoreMessageUntilAdding') : t('matching.1MoreMessageUntilMatch'))
        : (social ? t('matching.moreMessagesUntilAdding', { count: allowance.remaining }) : t('matching.moreMessagesUntilMatch', { count: allowance.remaining }));
    text.textContent = allowance.reason || `${remainingText}${allowance.images ? '' : t('matching.noImages')}.`;
    hint.appendChild(text);
    if (isSocialMode()) {
        if (!hasSentFriendRequest(peerId) && !isFriend(peerId)) {
            const add = document.createElement('button');
            add.type = 'button';
            add.className = 'ml-2 text-brand-400 font-semibold';
            add.innerHTML = `<i class="fa-solid fa-user-plus"></i> ${t('common.add')}`;
            add.onclick = () => addFriend(peerId);
            hint.appendChild(add);
        }
    } else if (!hasSentFlame(peerId)) {
        const flame = document.createElement('button');
        flame.type = 'button';
        flame.className = 'ml-2 text-orange-300 font-semibold';
        flame.innerHTML = `<i class="fa-solid fa-fire"></i> ${t('matching.sendFlame')}`;
        flame.onclick = () => sendFlame(peerId);
        hint.appendChild(flame);
    }
}
