const DEBUG_MODE_STORAGE_KEY = 'opengrid-debug-mode';

// Lokaler Platzhalter statt externer Bild-Dienste (offline nutzbar, keine IP an Dritte).
const AVATAR_PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#1e293b"/>'
    + '<circle cx="50" cy="38" r="18" fill="#475569"/><path d="M16 92c4-20 18-30 34-30s30 10 34 30z" fill="#475569"/></svg>'
);

// Alte Profile koennen noch eine externe Platzhalter-URL als Avatar haben.
// Wurde die Node-ID bei diesem Start neu erzeugt (localStorage leer)? Dann prueft main.js, ob IndexedDB noch die alte
// kennt, und stellt sie wieder her, statt mit einer neuen Identitaet weiterzumachen. Steht vor `state` (das sie setzt).
let nodeIdCreatedThisStart = false;

function localAvatar(avatar) {
    return typeof avatar === 'string' && avatar.startsWith('data:image/') ? avatar : AVATAR_PLACEHOLDER;
}
// Spur fuer die Fehlersuche (T38 "Sprachnachrichten lassen die APK abstuerzen"): das Debug-Log liegt nur im Speicher
// und ist weg, wenn Android den WebView-Renderer beendet. Diese Schritte liegen in localStorage (ueberleben den
// Neustart) und kommen ins Debug-Log, wenn die App einen Renderer-Ausfall meldet (native.js). Keine Inhalte.
const BREADCRUMB_KEY = 'opengrid-breadcrumbs';
const BREADCRUMB_LIMIT = 40;

function noteBreadcrumb(text) {
    try {
        const heap = performance?.memory?.usedJSHeapSize;
        const entry = { at: Date.now(), role: typeof APP_ROLE === 'string' ? APP_ROLE : '?', text: String(text).slice(0, 200), ...(heap ? { heapMb: Math.round(heap / 1e6) } : {}) };
        const list = JSON.parse(localStorage.getItem(BREADCRUMB_KEY) || '[]');
        list.push(entry);
        localStorage.setItem(BREADCRUMB_KEY, JSON.stringify(list.slice(-BREADCRUMB_LIMIT)));
    } catch {
        // Ohne localStorage keine Spur.
    }
}

// Schritte vor einem Zeitpunkt (z. B. dem Renderer-Ausfall) als Textzeilen, danach geleert.
function takeBreadcrumbsBefore(time) {
    try {
        const list = JSON.parse(localStorage.getItem(BREADCRUMB_KEY) || '[]');
        localStorage.removeItem(BREADCRUMB_KEY);
        return list.filter(entry => entry.at <= time).map(entry => `${new Date(entry.at).toISOString()} [${entry.role}] ${entry.text}${entry.heapMb ? ` (heap ${entry.heapMb} MB)` : ''}`);
    } catch {
        return [];
    }
}

// Leeres Vorschaubild fuer <video>: die Android-WebView zeigt sonst bis zum ersten Bild einen grauen Platzhalter.
const EMPTY_VIDEO_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const CONFIG = { DEBUG_MODE: loadDebugModePreference(), DEFAULT_GEOHASH: 'u10j2k' };

// Rolle der Seite (documentation/ANDROID-APP.md, "Kern im Hintergrund"): 'full' = alles in einer Seite (Browser,
// wie bisher); 'core' = unsichtbare Kern-Seite der App (/core.html: Verbindungen, Krypto, Abgleich, keine
// Bedienung); 'ui' = Oberflaeche, deren Verbindungen der Kern haelt (core-link.js stellt das beim Start fest).
let APP_ROLE = ['core', 'ui'].includes(document.documentElement?.dataset?.role) ? document.documentElement.dataset.role : 'full';

// Laufende Aufgaben (Signaling pruefen, Grid-Anmeldung, Abgleich): im Browser nur bei sichtbarer Seite, der Kern
// ist nie sichtbar und arbeitet immer.
function isAppActive() {
    return APP_ROLE === 'core' || document.visibilityState === 'visible';
}
document.documentElement.classList.toggle('debug-on', CONFIG.DEBUG_MODE);

// Schriftgroesse der Chatnachrichten, pro Geraet (wie der Debug-Modus).
const CHAT_FONT_SIZES = { small: 13, normal: 15, large: 17, xlarge: 19 };
const CHAT_FONT_SIZE_STORAGE_KEY = 'opengrid-chat-font-size';

function loadChatFontSize() {
    try {
        const stored = window.localStorage.getItem(CHAT_FONT_SIZE_STORAGE_KEY);
        return CHAT_FONT_SIZES[stored] ? stored : 'normal';
    } catch {
        return 'normal';
    }
}

function applyChatFontSize(size) {
    document.documentElement.style.setProperty('--chat-font-size', `${CHAT_FONT_SIZES[size] || CHAT_FONT_SIZES.normal}px`);
}

applyChatFontSize(loadChatFontSize());

const DEFAULT_PROFILE_SCHEMA = [
    { key: 'displayName', label: { de: 'Anzeigename', en: 'Display name' }, type: 'string', required: true, default: 'Alex' },
    { key: 'age', label: { de: 'Alter', en: 'Age' }, type: 'number', min: 18, max: 99, default: 26 },
    { key: 'role', label: { de: 'Position / Rolle', en: 'Position / Role' }, type: 'select', options: ['Top', 'Bottom', 'Versatile', 'Side'], default: 'Versatile' },
    { key: 'height', label: { de: 'Größe (cm)', en: 'Height (cm)' }, type: 'number', min: 120, max: 230 },
    { key: 'weight', label: { de: 'Gewicht (kg)', en: 'Weight (kg)' }, type: 'number', min: 35, max: 250 },
    { key: 'bodyType', label: { de: 'Körperbau', en: 'Body type' }, type: 'select', options: ['Slim', 'Average', 'Athletic', 'Muscular', 'Stocky', 'Large'] },
    { key: 'tribes', label: { de: 'Tribes', en: 'Tribes' }, type: 'multiselect', options: ['Bear', 'Clean-cut', 'Daddy', 'Geek', 'Jock', 'Leather', 'Otter', 'Rugged', 'Trans', 'Twink', 'Femme'] },
    { key: 'lookingFor', label: { de: 'Sucht nach', en: 'Looking for' }, type: 'multiselect', options: ['Chat', 'Dates', 'Friends', 'Relationship', 'Right now', 'Networking'] },
    { key: 'relationship', label: { de: 'Beziehungsstatus', en: 'Relationship status' }, type: 'select', options: ['Single', 'Dating', 'Committed', 'Open relationship', 'Married', 'Partnered'] },
    { key: 'bio', label: { de: 'Über mich', en: 'About me' }, type: 'description', default: { de: 'Hey, ich nutze OpenGrid.', en: 'Hey, I am using OpenGrid.' } }
];
// Der Router liefert ein Schema pro App-Modus; aktiv ist das des gewaehlten Modus (modes.js).
// Feldtypen (Board T42 P3, Erklaerung bei ageFromDate); vor dem ersten Pruefen der Schemas.
const PROFILE_FIELD_TYPES = ['string', 'number', 'select', 'multiselect', 'description', 'tag', 'boolean', 'range', 'date', 'measure'];
const PROFILE_NUMERIC_TYPES = ['number', 'measure', 'date'];
let PROFILE_SCHEMAS = loadInjectedProfileSchemas();
let PROFILE_SCHEMA = PROFILE_SCHEMAS.discovery || Object.values(PROFILE_SCHEMAS)[0] || DEFAULT_PROFILE_SCHEMA;

const state = {
    nodeId: getOrCreateNodeId(),
    registrationId: window.crypto.randomUUID(),
    routerAuthToken: window.localStorage.getItem('opengrid-router-auth-token'),
    tabStartedAt: Date.now(),
    myProfile: {
        id: null,
        geohash: CONFIG.DEFAULT_GEOHASH,
        avatar: null,
        fields: { displayName: 'Alex', age: 26, role: 'Versatile', bio: t('profile.heyIAmUsingOpengrid') },
        gallery: [],
        version: 1,
        updatedAt: Date.now(),
        isMe: true
    },
    myKeys: null,
    storageKey: null,
    cachedProfiles: {},
    peers: [],
    activeChatPeerId: null,
    activeModalPeerId: null,
    chats: {},
    ws: null,
    shouldReconnect: true,
    tabChannel: null,
    gridFetchInFlight: false,
    webrtcConnections: {},
    dataChannels: {},
    pendingIceCandidates: {},
    connectionAttempts: {},
    makingOffer: {},
    ignoreOffer: {},
    disconnectTimers: {},
    connectionRetryCounts: {},
    // Wachhund fuer haengende Verbindungsversuche (p2p.client.js).
    connectionWatchdogs: {},
    stalledOffers: {},
    sessionKeys: {},
    secureMessageQueues: {},
    presenceProbes: {},
    peerChatFocus: {},
    // "Tippt ..." (chat-tools.js): eigene Einstellung, was die anderen gerade tun, was zuletzt gesendet wurde.
    typingIndicator: true,
    peerTyping: {},
    typingSent: {},
    typingTimers: {},
    // Verbindungsart pro Peer (lan, direct, relay) und ob der Server im LAN-Modus laeuft.
    peerTransport: {},
    serverLanMode: false,
    // Match-Zustand pro Peer (aus MATCH_PING/MATCH_RESET, siehe matching.js). Muss vor dem
    // ersten Rendern der Chatliste existieren.
    matchState: {},
    // Freunde (friends.js): Beziehung pro Peer und Zuordnung der Chats zu den Listen.
    friendState: {},
    chatScopes: {},
    // Status (status.js): Eintraege nach ID, Einstellungen, bereits gelieferte Status pro Freund.
    statuses: {},
    statusSettings: { directOnly: false },
    statusPushes: {},
    statusCleanupTimer: null,
    statusViewer: null,
    // Signaling-Heartbeat (grid.client.js).
    wsPingTimer: null,
    wsPingNonce: null,
    wsOpenedAt: 0,
    // Naechster Ablauf eines angesehenen Einmal-Snaps im offenen Chat (snaps.js).
    snapExpiryTimer: null,
    // Abruf des Router-Caches nach CACHE_WAITING (delivery.client.js).
    cacheFetchTimer: null,
    // Album-Knopf in sozialen Chats per langem Druck auf "Snap" gezeigt (chat-tools.js).
    albumButtonRevealedFor: null,
    // Aktion beim Hochziehen am Chat-Ende (gestures.js).
    pullUpAction: 'reload',
    // Chat klebt unten (chat.js, Scrollposition).
    chatPinned: true,
    // Chat-Wechsel im offenen Chat (chat-switch.js).
    chatSwitchSettings: { enabled: true, style: 'bar' },
    // Listen-Wechsel Grid & Event <-> Chat & Freunde (chat-switch.js); override = nur angesehene Liste.
    listSwitchSettings: { enabled: true, behavior: 'mode' },
    chatListScopeOverride: null,
    // Fehlende Nachweise ('age', 'email') laut Router und ob das Fenster dazu weggeklickt wurde (safety.js).
    verificationRequired: [],
    // Altersgruppe laut Nachweis ('adult' | 'minor' | null), fuer den Pflicht-Scan (nudity.js).
    ageGroup: null,
    // Nacktbild-Filter fuer eingehende Bilder (nudity.js), standardmaessig aus.
    nudityFilter: false,
    // Stand des Nacktbild-Filters (nudity.js bumpNudityRevision), fuer zwischengespeicherte Bild-Canvas.
    nudityRevision: 0,
    // Vor dem Senden eigener Bilder nachfragen, wenn das Modell ein Nacktbild sieht (nudity.js).
    nudityWarnBeforeSend: true,
    safetyGateDismissed: false,
    // Offenes Kontextmenue einer Nachricht ({ peerId, messageId }, chat-tools.js).
    messageMenu: null,
    // Timer fuer das Ende begrenzt geteilter Alben (albums.js).
    albumLimitTimer: null,
    // Betrachter: Selbstzerstoerung zeitlich begrenzter Alben (albums.js).
    albumSelfDestructTimer: null,
    // Flirt-Modus in Freundes-Chats: Flirt-Teil im normalen Chat ausblenden, Chats im Flirt-Modus, Lasche
    // ueber dem Senden-Knopf (an/aus, pro Chat ausgeblendet) (friends.js).
    discoveryHistory: { hide: true, flirt: [], tab: true, tabHidden: [], seen: {} },
    // Senden lange gedrueckt: naechste Nachricht an diesen Peer als Flirt (friends.js).
    flirtSendOnce: null,
    // Nachricht unter der Maus (Desktop), damit die Hover-Leiste beim Neuzeichnen nicht flackert (chat-tools.js).
    hoveredMessageId: null,
    // Eingabeleiste nach rechts wischen = Chat schliessen (gestures.js).
    chatSwipeClose: true,
    // Abwesende Chat-Partner (verbunden, App nicht sichtbar) und der eigene zuletzt gemeldete Zustand.
    peerAway: {},
    reportedAway: null,
    // Eingefahrene Flirt-Lasche per Tipp wieder ausgeklappt (bis man wieder unten ist, friends.js).
    flirtTabPinnedOpen: false,
    // Benachrichtigungen je Art und ob eigene Profilbesuche gemeldet werden (push.js).
    notificationSettings: null,
    // Verlauf in Seiten (chat-tools.js): gezeichnete Nachrichten, nicht gezeichnete aeltere, Chat nach Tagen.
    chatRenderLimit: 150,
    chatOlderCount: 0,
    chatDayMode: false,
    chatDay: null,
    chatDays: [],
    // Grid-Bereich ('grid' | 'interactions' | 'matches') und lokale Interaktionen (grid-tabs.js).
    gridView: 'grid',
    interactions: { items: [], seenAt: 0 },
    // Grid-Filter (nur lokal), gebuendeltes Neusortieren und die Liste zum Blaettern im Profil (grid-filter.js).
    gridFilter: { maxDistance: null, photo: false, unknown: true, ranges: {}, options: {} },
    gridRefilterTimer: null,
    gridPrefetchTimer: null,
    gridPrefetchPeerIds: [],
    profileBrowseList: [],
    // Sichtbare Karten im Grid (Zahl am Grid-Tab, grid-tabs.js).
    gridVisibleCount: 0,
    // Neu laden: 'full' (ganze Seite) oder 'app' (nur Daten) (gestures.js).
    reloadMode: 'full',
    // Eigene Sichtbarkeitsregel "Nur zeigen fuer ..." (audience.js).
    audienceRule: null,
    shareProfileViews: false,
    // Wer eigene Chat-Bilder/Videos speichern darf: 'friends' | 'all' (media-rights.js).
    mediaDownload: 'friends',
    // Snap-Editor: darf der Empfaenger diese Aufnahme speichern (snaps.js).
    snapSaveable: true,
    // Originalbilder im Empfang (originals.js), pro Nachrichten-ID.
    originalTransfers: {},
    // Snap-Kamera: als Einmal-Snap oder als normales Bild senden.
    snapSendMode: 'snap',
    // Ziel der Snap-Kamera: 'chat' oder 'status'.
    snapTarget: null,
    // Snap-Seite (snap-studio.js): Tab offen bzw. Einstellung (null = Router-Standard).
    snapPage: false,
    // Signierter Umzug (move.js): alte Kopie gesperrt, Hinweis gesehen, Neuladen geplant.
    movedAway: false,
    // Umzugs-Code aus einem /transfer#...-Link (router.js, transfer.js).
    pendingTransferCode: null,
    movedAwayNoticeSeen: false,
    moveReloadScheduled: false,
    // Umzugs-Nachweise vom Router (410), schon bearbeitet je alter ID (move.js).
    routerMovesHandled: new Set(),
    // Gruppen (conversations.js, T36): groupId -> { id, name, members, admins, createdAt }.
    groups: {},
    // Chat-Operationen fuer noch unbekannte Gruppen (kurz aufgehoben) und offene Gruppen-Info.
    pendingGroupOperations: {},
    groupInfoOpen: null,
    // Visitenkarten von Gruppen-Mitgliedern: ownerId -> { card, sig }.
    groupCards: {},
    // Mehrere Geraete (devices.js): eigene Geraeteliste, laufende Kopplung, offene Einladungen.
    myDevices: null,
    devicePairing: null,
    deviceInvites: [],
    // Geraetelisten von Kontakten: identityId -> { list, sig } (devices.js, P4c).
    contactDevices: {},
    // Wann welches eigene Geraet zuletzt aktiv war (nodeId -> ms), fuer das Grid (devices.js, P4d).
    ownDeviceActivity: {},
    // Gruppen-Absender-Schluessel von noch unbekannten Geraeten, bis deren Geraeteliste da ist (P4).
    pendingDeviceSenderKeys: {},
    deviceListSent: {},
    // Forward Secrecy (forward-secrecy.js, T36 P5): Wegwerf-Schluessel je Kanal, eigener Prekey, Gruppen-Sperren.
    channelEphemerals: {},
    ownPrekey: null,
    groupSealLocks: {},
    // "Kompakte Meldung" fuer Benachrichtigungen der Android-App (native.js), null = noch nicht gelesen.
    compactNotifications: null,
    // Profilbild-Verifizierung (verify.js): eigener Gesichtserkenner statt des Web Workers (nur Tests), sonst null.
    verifyDetector: null,
    // Scharfe Profilbilder im Grid (grid.client.js): gebuendeltes Neuzeichnen nach angekommenen grossen Fassungen.
    gridAvatarRefreshTimer: null,
    // Verschriftlichung (stt.js): laufende Auftraege je Nachricht ('loading' | 'working').
    sttStatus: {},
    // Speicher beim Start nicht lesbar (storage.js): 'database-unavailable' | 'key-missing' | 'profile-unreadable'.
    storageProblem: null,
    // Lesebestaetigung (chat-tools.js): eigene Einstellung, und ob der andere sie beim Oeffnen erlaubt hat.
    readReceipts: true,
    peerReadAllowed: {},
    // Nachrichten in Vorbereitung je Chat (chat.js sendInBackground, Board T41).
    preparingSends: {},
    // Medien vorladen (prefetch.js): Einstellung und laufende Album-Vorlade-Anfragen.
    mediaPrefetch: true,
    albumPrefetch: {},
    // Entdecken-Profile von Chat-Kontakten fuer die Grid-Ansicht (`view: 'grid'`, nur im Speicher), grid.client.js.
    gridViewProfiles: {},
    // QR-Codes (qr-scan.js): Erkenner, jsQR-Laden, Zeichenflaeche, Snap-Kamera-Pruefung.
    qrDetector: undefined,
    jsQrLoading: null,
    qrScanCanvas: null,
    snapQrTimer: null,
    snapQrCode: null,
    // Spiegel des Kerns in der Oberflaeche (core-link.js): Router-Verbindung des Kerns steht.
    coreConnected: false,
    // Secure-Snap-Einzelbilder vom Kern, die vor SNAP_STREAM_START ankamen (core-link.js).
    pendingSnapFrames: {},
    // Erreichbar + wecken (R1): schlafende App-Kerne, laufendes Wecken, eigene Weck-Absichten.
    peerReachable: {},
    peerWaking: {},
    wakeIntents: {},
    // Kern der App (core-link.js): Start fertig, letzter P2P-Verkehr (schlaeft sonst wieder ein).
    coreStartupDone: false,
    lastP2PTrafficAt: 0,
    // Stuecke grosser P2P-Nachrichten, die noch zusammengesetzt werden (p2p.client.js).
    payloadParts: {},
    snapPageEnabled: null,
    // App-Modus (P8): vom Server erlaubte Modi, gewaehlter Modus und Event-Daten.
    appConfig: { modes: ['discovery', 'chat', 'friends', 'event'], defaultMode: 'discovery' },
    appMode: 'discovery',
    appModeSettings: {},
    eventExpiryTimer: null,
    pendingInvite: null,
    // Bereich des eigenen Einladungslinks bei beiden Bereichen ('social' Standard | 'discovery'), modes.js.
    inviteArea: 'social',
    // Rueckkehr vom OIDC-Altersnachweis ({ code, state, error }), safety.js.
    pendingAgeCallback: null,
    // Nachricht, die gerade bearbeitet wird (chat-tools.js), und Mehrfachauswahl ({ peerId, ids }).
    editingMessageId: null,
    messageSelection: null,
    // Nach "Chat & Freunde" gewanderte Chats mit Verweis in "Grid & Event" ({ peerId: Zeit }), chat-list-menu.js.
    movedChats: {},
    chatListMenu: null,
    // Online-Status der Chat-Partner (nur gegenseitig, vom Server per PRESENCE gemeldet).
    peerPresence: {},
    // Verschluesselte Nachrichten, die vor dem eigenen Sitzungsschluessel ankamen (p2p.client.js).
    earlyEnvelopes: {},
    // Profil-Editor: ungespeicherte Felder (profile.js, Leiste unten) und Stand beim letzten Speichern.
    profileDirty: false,
    // Im Profil-Editor gewaehlter Bereich bei eigenem Social-Profil ('discovery' | 'social' | null = Modus), profile.js.
    profileEditArea: null,
    profileSnapshot: null,
    // Aktiver Bereich der Einstellungen (settings.js).
    settingsTab: 'general',
    // Laufende Sprachaufnahme bzw. Wiedergabe (voice.js) und Aufraeumen des Medien-Modals (video.js).
    voiceRecording: null,
    voicePlayback: null,
    mediaModalCleanup: null,
    // P2P gesendete Chat-Operationen ohne Empfangsbestaetigung (delivery.client.js, awaitP2PAck).
    pendingP2PAcks: {},
    // Ungelesen (unread.js): Lesestand je Chat (Zeitstempel, '*' = Stand beim ersten Start) und Anzahl.
    chatReads: {},
    unreadCounts: {},
    // Letzte aktive Profil-Anfrage je Peer ({ direct, swarm } als Zeitstempel), siehe requestMissingProfile.
    profileRequests: {},
    presenceSubscription: [],
    // Sichtbarkeit und Speicher. Fehlender Datensatz = Standardwerte.
    gridSettings: { silent: false, ttlMinutes: 10, liveGrid: false, cacheEnabled: true, lanOnly: false, useLocation: false, safeZones: [], locationLabel: null },
    gridRing: 0,
    routePath: null,
    applyingRoute: false,
    modalStack: [],
    replyToMessageId: null,
    chatSearch: '',
    chatStarredOnly: false,
    gridHasMore: false,
    // Router meldet: Entdecken nur fuer verifizierte Profile, ich bin es (noch) nicht (VERIFY_GRID).
    gridVerificationRequired: false,
    // Naechster Ring mit neuen Peers laut Router (/api/grid nextRing), leere Ringe uebersprungen.
    gridNextRing: null,
    chatFocusPeerId: null,
    chatSyncInProgress: {},
    peerIdentityKeys: {},
    cacheFetchInFlight: false,
    chatPeerIds: [],
    // Letzte sichtbare Nachricht pro Chat fuer die Chatliste: { text, at, mine }.
    chatPreviews: {},
    chatControls: {},
    pendingImageRequests: {},
    // Bildbetrachter wartet auf die grosse Fassung eines Profilbilds ({ peerId, thumbnail }), chat.js.
    profilePictureViewer: null,
    // Gewaehlter Reiter im Profil-Popup bei Match + Freund ({ peerId, tab: 'dating' | 'friends' }), chat.js.
    profileModalTab: null,
    // Schwarm-Abruf (swarm.js): offene Anfragen pro `${peerId}:${imageId}` bzw. `${peerId}:${albumId}`.
    pendingSwarmImages: {},
    pendingSwarmAlbums: {},
    debugLogBuffer: [],
    mediaStream: null,
    snapFacingMode: 'user',
    albums: {},
    albumViewer: null,
    pendingAlbumRequests: {},
    mediaOverviewFilter: 'all',
    albumKeys: {},
    // Alben v2: zuletzt gepushte Schluessel-Buendel pro Betrachter/Album und Timer fuer den Epochenwechsel.
    albumKeyPushes: {},
    albumKeyPushTimer: null,
    snapSettings: { secureSnaps: false, views: 1, seconds: 10, nextGesture: 'doubletap', expiry: '30m' },
    // Spur-Wasserzeichen in eigenen Snaps und Albumbildern (keys/privacy-settings).
    traceWatermark: true,
    // Standard fuer neue Alben: Epochenlaenge in Minuten (0 = Server-Wert) und vorab gelieferte Epochen.
    albumDefaults: { epochMinutes: 0, epochsAhead: 1 },
    secureSnapViewing: null,
    outgoingSnapStreams: {},
    pendingSnapTracks: {},
    serverTime: null,
    serviceWorkerRegistration: null,
    updateRequested: false,
    // Optionale Startschritte, die fehlgeschlagen sind (main.js).
    startupProblems: [],
    offlineIndicatorTimer: null,
    persistedRouterAuthToken: null,
    pushSubscriptionSynced: false
};

let db = null;
const API_BASE = window.location.origin;
const WS_PROTOCOL = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const WS_URL = `${WS_PROTOCOL}//${window.location.host}/ws`;

function peerAuthHeaders(headers = {}) {
    return state.routerAuthToken
        ? { ...headers, Authorization: `Bearer ${state.routerAuthToken}` }
        : headers;
}

// Debug ist standardmaessig aus und wird pro Browser in localStorage gemerkt.
function loadDebugModePreference() {
    try {
        return window.localStorage.getItem(DEBUG_MODE_STORAGE_KEY) === 'on';
    } catch {
        return false;
    }
}

// Akzeptiert ein Schema pro Modus ({ discovery: [...], chat: [...] }) oder ein einzelnes Array.
function loadInjectedProfileSchemas() {
    try {
        const rawSchema = document.getElementById('profile-schema-data')?.textContent.trim();
        if (!rawSchema || rawSchema.startsWith('{{')) return { discovery: DEFAULT_PROFILE_SCHEMA };
        return normalizeProfileSchemas(JSON.parse(rawSchema));
    } catch (error) {
        console.error('Could not parse injected profile schema.', error);
        return { discovery: DEFAULT_PROFILE_SCHEMA };
    }
}

function normalizeProfileSchemas(value) {
    if (Array.isArray(value)) return { discovery: validateProfileSchema(value) };
    const schemas = Object.fromEntries(Object.entries(value || {})
        .filter(([, schema]) => Array.isArray(schema))
        .map(([mode, schema]) => [mode, validateProfileSchema(schema)]));
    return Object.keys(schemas).length ? schemas : { discovery: DEFAULT_PROFILE_SCHEMA };
}

// Feldbeschreibung fuer fremde Profile: der Partner kann ein anderes Schema nutzen.
function findProfileField(key) {
    for (const schema of [PROFILE_SCHEMA, ...Object.values(PROFILE_SCHEMAS)]) {
        const field = schema.find(entry => entry.key === key);
        if (field) return field;
    }
    return null;
}

// Prueft ein Schema und normalisiert es (Board T42 P1): Optionen duerfen auch `{ id, value, label }` sein; danach
// ist `options` immer eine Liste von Werten (wie bisher, fuer Formular, Filter, Anzeige), dazu `optionIds` (stabile
// IDs fuer "nur zeigen fuer", audience.js) und `optionLabels` (Anzeige je Sprache, optionLabel). Feld-`id` (1-127)
// und Options-IDs (1-32) muessen eindeutig sein; ohne sie gilt die Position + 1.
function validateProfileSchema(schema) {
    if (!Array.isArray(schema) || schema.length === 0) {
        throw new Error('Profile schema must be a non-empty array.');
    }

    const supportedTypes = new Set(PROFILE_FIELD_TYPES);
    const fieldIds = new Set();
    return schema.map((field, index) => {
        // Label als Text oder je Sprache ({ de, en }, wie die eingebauten Schemas).
        const label = field?.label;
        const validLabel = typeof label === 'string'
            || (label && typeof label === 'object' && Object.values(label).length > 0 && Object.values(label).every(value => typeof value === 'string'));
        if (!field || typeof field.key !== 'string' || !validLabel) {
            throw new Error('Each schema field requires a key and label.');
        }
        if (field.type && !supportedTypes.has(field.type)) {
            throw new Error(`Unsupported field type: ${field.type}`);
        }
        if (['select', 'multiselect'].includes(field.type) && !Array.isArray(field.options)) {
            throw new Error(`Field "${field.key}" requires an options array.`);
        }
        if (field.id !== undefined && !(Number.isInteger(field.id) && field.id >= 1 && field.id <= 127)) {
            throw new Error(`Field "${field.key}" has an invalid id.`);
        }
        if (field.showIf !== undefined && !validShowIf(field.showIf, field.key)) {
            throw new Error(`Field "${field.key}" has an invalid showIf.`);
        }
        if (field.visibility !== undefined && !['all', 'matches', 'friends'].includes(field.visibility)) {
            throw new Error(`Field "${field.key}" has an invalid visibility.`);
        }
        const fieldId = field.id ?? index + 1;
        if (fieldIds.has(fieldId)) throw new Error(`Field id ${fieldId} is used twice.`);
        fieldIds.add(fieldId);
        if (!Array.isArray(field.options)) return field;
        const optionIds = new Set();
        const values = [];
        const ids = [];
        const labels = {};
        field.options.forEach((option, position) => {
            const isObject = option && typeof option === 'object';
            const value = String(isObject ? option.value : option);
            const id = isObject && option.id !== undefined ? option.id : position + 1;
            if (!Number.isInteger(id) || id < 1 || id > 32 || optionIds.has(id)) {
                throw new Error(`Field "${field.key}" has an invalid or duplicate option id.`);
            }
            optionIds.add(id);
            values.push(value);
            ids.push(id);
            if (isObject && option.label) labels[value] = option.label;
        });
        return { ...field, options: values, optionIds: ids, ...(Object.keys(labels).length ? { optionLabels: labels } : {}) };
    });
}

// ----- Feldtypen (Board T42 P3) -----
// boolean = true/false; range = "von-bis" als Text (z. B. "25-40", eine Seite darf fehlen); date = Datum
// (JJJJ-MM-TT) bleibt auf dem Geraet, nach aussen geht nur das Alter in Jahren (Zahl); measure = Zahl in der
// Einheit des Schemas (`unit`, z. B. cm oder kg), angezeigt auf Englisch in ft/in bzw. lb.

function ageFromDate(value, now = new Date()) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    let age = now.getFullYear() - year;
    if (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day)) age -= 1;
    return age >= 0 && age < 150 ? age : null;
}

function parseRangeValue(value) {
    const match = /^\s*(\d*(?:\.\d+)?)\s*-\s*(\d*(?:\.\d+)?)\s*$/.exec(String(value ?? ''));
    if (!match) return null;
    const min = match[1] === '' ? null : Number(match[1]);
    const max = match[2] === '' ? null : Number(match[2]);
    return min === null && max === null ? null : { min, max };
}

function formatRangeValue(min, max) {
    const side = value => (Number.isFinite(value) ? String(value) : '');
    return Number.isFinite(min) || Number.isFinite(max) ? `${side(min)}-${side(max)}` : '';
}

function formatMeasure(field, value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value);
    const english = typeof currentLanguage === 'string' && currentLanguage === 'en';
    if (english && field.unit === 'cm') {
        const inches = Math.round(number / 2.54);
        return `${Math.floor(inches / 12)}' ${inches % 12}"`;
    }
    if (english && field.unit === 'kg') return `${Math.round(number * 2.20462)} lb`;
    return field.unit ? `${number.toLocaleString(i18nLocale())} ${field.unit}` : number.toLocaleString(i18nLocale());
}

// Anzeige eines (fremden oder eigenen) Feldwerts.
function formatProfileValue(field, value) {
    if (Array.isArray(value)) return value.map(item => optionLabel(field, item)).join(', ');
    if (field?.type === 'boolean' || typeof value === 'boolean') return value === true || value === 'true' ? t('profile.yes') : t('profile.no');
    if (field?.type === 'date') return t('profile.ageYears', { age: typeof value === 'number' ? value : ageFromDate(value) ?? value });
    if (field?.type === 'measure') return formatMeasure(field, value);
    if (field?.type === 'range') {
        const range = parseRangeValue(value);
        if (!range) return String(value);
        if (range.min === null) return t('profile.rangeUpTo', { max: range.max });
        if (range.max === null) return t('profile.rangeFrom', { min: range.min });
        return `${range.min}–${range.max}`;
    }
    return optionLabel(field, value);
}

function profileValueEmpty(value) {
    return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

// Bedingung (Board T42 P5): { field, in: [Werte] } fuer Auswahlen, { field, equals: true|false } fuer Ja/Nein.
function validShowIf(showIf, ownKey) {
    if (!showIf || typeof showIf !== 'object' || typeof showIf.field !== 'string' || showIf.field === ownKey) return false;
    if ('equals' in showIf) return typeof showIf.equals === 'boolean' && !('in' in showIf);
    return Array.isArray(showIf.in) && showIf.in.length > 0 && showIf.in.every(value => typeof value === 'string');
}

// Anzeige einer Option (Label je Sprache aus dem Schema, sonst der Wert selbst).
function optionLabel(field, value) {
    const label = field?.optionLabels?.[value];
    return label ? localizedText(label) : String(value);
}

function getOrCreateNodeId() {
    const storageKey = 'opengrid-node-id';
    const persistentId = window.localStorage.getItem(storageKey);
    if (persistentId) {
        window.sessionStorage.setItem(storageKey, persistentId);
        return persistentId;
    }

    const sessionId = window.sessionStorage.getItem(storageKey);
    if (sessionId) {
        window.localStorage.setItem(storageKey, sessionId);
        return sessionId;
    }

    const nodeId = `node_${window.crypto.randomUUID()}`;
    nodeIdCreatedThisStart = true;
    window.sessionStorage.setItem(storageKey, nodeId);
    window.localStorage.setItem(storageKey, nodeId);
    return nodeId;
}
