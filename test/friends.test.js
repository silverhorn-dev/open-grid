import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { I18N_STUBS } from './i18n-stubs.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function loadFriends({ appMode = 'chat' } = {}) {
    const sent = [];
    const records = new Map();
    const toasts = [];
    const context = {
        state: {
            myProfile: { id: 'me', visibility: 2, fields: { displayName: 'Ich', secret: 'nur fuer freunde' }, privateFields: ['secret'], gallery: [{ id: 'img_1', version: 1 }], avatar: null },
            appMode,
            matchState: {},
            friendState: {},
            chatScopes: {},
            chatPeerIds: [],
            chats: {},
            cachedProfiles: {},
            chatControls: {},
            activeModalPeerId: null,
            activeChatPeerId: null
        },
        records,
        sent,
        toasts,
        isSocialMode: () => context.state.appMode === 'chat' || context.state.appMode === 'friends',
        isPeerBlocked: () => false,
        rememberChatPeer: peerId => { if (!context.state.chatPeerIds.includes(peerId)) context.state.chatPeerIds.push(peerId); },
        getPeerPresentation: peerId => ({ id: peerId, name: peerId }),
        showToast: (message, type) => toasts.push(`${type}: ${message}`),
        notifyInApp: (kind, message, type = 'info') => toasts.push(`${type}: ${message}`),
        sendSecurePayload: async (peerId, payload) => sent.push({ peerId, payload }),
        syncChatGate: async () => {},
        getDatabaseRecordsByIndex: async () => [],
        pushStatusesToPeer: async () => {},
        forgetStatusesOf: async () => {},
        renderActivePeerList: () => {},
        renderProfileMatchActions: () => {},
        updateChatActionButtons: () => {},
        renderChatAllowance: () => {},
        logDebug: () => {},
        logBackgroundError: () => () => {},
        databaseRequest: async (store, _mode, run) => run({ get: id => records.get(`${store}:${id}`) }),
        putDatabaseRecord: async (store, value) => records.set(`${store}:${value.id}`, value),
        getAllDatabaseRecords: async store => [...records.entries()].filter(([key]) => key.startsWith(`${store}:`)).map(([, value]) => value),
        PROFILE_SCHEMA: [{ key: 'displayName' }, { key: 'secret' }],
        window: { crypto: globalThis.crypto, confirm: () => true },
        document: { getElementById: () => null, createElement: () => ({ append() {}, appendChild() {} }) },
        Date
    };
    // applyChatOperation-Ersatz: wie storage.js fuer Freundes-Operationen.
    context.applyChatOperation = async (peerId, operation) => {
        records.set(`chatOperations:${operation.operationId}`, { ...operation, peerId });
        return context.applyFriendOperation(peerId, operation);
    };
    vm.runInNewContext(read('client/app/matching.js'), Object.assign(context, I18N_STUBS));
    vm.runInNewContext(read('client/app/friends.js'), Object.assign(context, I18N_STUBS));
    return context;
}

const incoming = (type, at) => ({ operationId: `${type}:${at}`, type, actorId: 'peer', createdAt: at });

test('adding sends a request, adding back makes friends, reset declines', async () => {
    const me = loadFriends();
    await me.addFriend('peer');
    assert.equal(me.hasSentFriendRequest('peer'), true);
    assert.equal(me.isFriend('peer'), false);
    assert.equal(me.sent.at(-1).payload.operation.type, 'FRIEND_PING');

    await me.applyFriendOperation('peer', incoming('FRIEND_PING', Date.now() + 1));
    assert.equal(me.isFriend('peer'), true);
    assert.equal(me.state.chatScopes.peer, 'social', 'friends move to the social list');
    assert.ok(me.sent.some(entry => entry.payload.type === 'PROFILE_REQUEST'), 'refreshes the full profile');

    // Neue Anfrage von jemand anderem ablehnen.
    await me.applyFriendOperation('other', { ...incoming('FRIEND_PING', Date.now()), actorId: 'other' });
    assert.equal(me.hasFriendRequest('other'), true);
    await me.resetFriendship('other');
    assert.equal(me.hasFriendRequest('other'), false);
    assert.equal(me.sent.at(-1).payload.operation.type, 'FRIEND_RESET');
});

test('operations from third parties are rejected', async () => {
    const me = loadFriends();
    assert.equal(await me.applyFriendOperation('peer', { ...incoming('FRIEND_PING', 1), actorId: 'mallory' }), false);
    assert.equal(me.hasFriendRequest('peer'), false);
});

test('friends get the full profile, others only the public part', async () => {
    const me = loadFriends();
    assert.equal(me.buildProfilePayloadFor('peer').fields.secret, undefined);
    me.state.friendState.peer = { sentAt: 2, receivedAt: 3, resetAt: 1 };
    const profile = me.buildProfilePayloadFor('peer');
    assert.equal(profile.fields.secret, 'nur fuer freunde');
    assert.equal(profile.audience, 'peer', 'bound to this friend');
    assert.equal(me.getPeerChatAllowance('peer').allowed, true);
});

test('chat lists are separated by scope, old chats show in both', async () => {
    const me = loadFriends({ appMode: 'chat' });
    await me.ensureChatScope('dating', 'discovery');
    await me.ensureChatScope('buddy', 'social');
    await me.ensureChatScope('buddy', 'discovery');
    assert.equal(me.state.chatScopes.buddy, 'social', 'first scope wins');
    assert.equal(me.isInCurrentChatList('buddy'), true);
    assert.equal(me.isInCurrentChatList('dating'), false);
    assert.equal(me.isInCurrentChatList('legacy'), true);
    me.state.appMode = 'discovery';
    assert.equal(me.isInCurrentChatList('dating'), true);
    assert.equal(me.isInCurrentChatList('buddy'), false);
    await me.loadChatScopes();
    assert.deepEqual({ ...me.state.chatScopes }, { dating: 'discovery', buddy: 'social' }, 'persisted');
});

test('grid and event keep flames, chat and friends speak of adding', () => {
    const me = loadFriends({ appMode: 'discovery' });
    assert.equal(me.connectionWording().action, 'Sende eine Flamme');
    me.state.appMode = 'friends';
    assert.equal(me.connectionWording().action, 'Adde die Person');
});

test('grid matches can be added only after a match and only if allowed, silently otherwise', async () => {
    const me = loadFriends({ appMode: 'discovery' });
    await me.ensureChatScope('dating', 'discovery');
    const ping = { operationId: 'friend:1', type: 'FRIEND_PING', actorId: 'dating', createdAt: 10 };

    // Ohne Match: Anfrage wird gespeichert, aber nicht gezeigt; adden geht nicht.
    await me.applyFriendOperation('dating', ping);
    assert.equal(me.hasFriendRequest('dating'), false);
    assert.equal(me.toasts.length, 0, 'no notification');
    await me.addFriend('dating');
    assert.equal(me.hasSentFriendRequest('dating'), false);

    // Nach dem Match erscheint die Anfrage, annehmen verschiebt den Chat.
    me.state.matchState.dating = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    assert.equal(me.hasFriendRequest('dating'), true);
    await me.addFriend('dating');
    assert.equal(me.isFriend('dating'), true);
    assert.equal(me.chatScopeOf('dating'), 'social');

    // Abgeschaltet: Anfragen von Matches bleiben unsichtbar.
    const other = loadFriends({ appMode: 'discovery' });
    other.state.myProfile.allowMatchFriends = false;
    await other.ensureChatScope('date2', 'discovery');
    other.state.matchState.date2 = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    await other.applyFriendOperation('date2', { ...ping, actorId: 'date2' });
    assert.equal(other.hasFriendRequest('date2'), false);
    assert.equal(other.toasts.length, 0);
    assert.equal(other.buildProfilePayloadFor('date2').allowMatchFriends, false, 'flag travels in the profile');

    // Hat der Match es abgeschaltet, gibt es keinen "Adden"-Knopf und keine Anfrage.
    const sender = loadFriends({ appMode: 'discovery' });
    await sender.ensureChatScope('shy', 'discovery');
    sender.state.matchState.shy = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    sender.state.cachedProfiles.shy = { allowMatchFriends: false };
    assert.equal(sender.canAddMatch('shy'), false);
    await sender.addFriend('shy');
    assert.equal(sender.sent.length, 0);
    sender.state.cachedProfiles.shy = { allowMatchFriends: true };
    assert.equal(sender.canAddMatch('shy'), true);
});

test('just exploring: no adding after a match, the stored switch stays for later', async () => {
    const me = loadFriends({ appMode: 'discovery' });
    me.scopeIncludes = area => area === 'discovery';
    await me.ensureChatScope('dating', 'discovery');
    me.state.matchState.dating = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    me.state.cachedProfiles.dating = { allowMatchFriends: true };
    assert.equal(me.canAddMatch('dating'), false);
    assert.equal(me.buildProfilePayloadFor('dating').allowMatchFriends, false, 'others see no add button for me');
    await me.applyFriendOperation('dating', { operationId: 'friend:1', type: 'FRIEND_PING', actorId: 'dating', createdAt: 10 });
    assert.equal(me.hasFriendRequest('dating'), false, 'requests stay invisible');
    assert.notEqual(me.state.myProfile.allowMatchFriends, false, 'own switch value is not overwritten');

    me.scopeIncludes = () => true;
    assert.equal(me.canAddMatch('dating'), true, 'back with exploring & friends');
});

function loadStatus() {
    const context = loadFriends({ appMode: 'chat' });
    Object.assign(context.state, { statuses: {}, statusSettings: { directOnly: false }, statusPushes: {}, storageKey: null });
    context.deleteDatabaseRecord = async (store, id) => context.records.delete(`${store}:${id}`);
    context.isSafeInlineImage = value => typeof value === 'string' && value.startsWith('data:image/');
    context.isTraceWatermarkEnabled = () => false;
    context.renderStatusBar = () => {};
    context.closeStatusViewer = () => {};
    context.closeMediaModal = () => {};
    context.setInterval = setInterval;
    context.clearInterval = clearInterval;
    vm.runInNewContext(read('client/app/status.js'), Object.assign(context, I18N_STUBS));
    context.renderStatusBar = () => {};
    return context;
}

test('status goes only to friends, comes only from friends and expires after 24 h', async () => {
    const me = loadStatus();
    me.state.friendState = { buddy: { sentAt: 2, receivedAt: 3, resetAt: 0 }, stranger: emptyEntry() };
    const status = await me.createOwnStatus({ kind: 'text', text: 'Im Park', color: '#7c3aed' });
    const posts = me.sent.filter(entry => entry.payload.operation?.type === 'STATUS_POST');
    assert.deepEqual(posts.map(entry => entry.peerId), ['buddy'], 'only friends get it');
    assert.ok(status.expiresAt - status.createdAt <= 24 * 60 * 60 * 1000);

    // Eingang: nur von Freunden, Ablauf hoechstens 24 h ab jetzt.
    const now = Date.now();
    const incoming = { operationId: 'status:x', type: 'STATUS_POST', actorId: 'buddy', statusId: 'st_x', kind: 'text', text: 'hi', color: '#7c3aed', createdAt: now, expiresAt: now + 7 * 24 * 60 * 60 * 1000 };
    assert.equal(await me.handleStatusOperation('buddy', incoming), true);
    assert.ok(me.state.statuses.st_x.expiresAt <= now + 24 * 60 * 60 * 1000 + 50, 'clamped to 24 h');
    assert.equal(await me.handleStatusOperation('stranger', { ...incoming, actorId: 'stranger', statusId: 'st_y' }), false);
    assert.equal(me.state.statuses.st_y, undefined);

    // Aufraeumen nach Ablauf entfernt Datensatz und Zustand.
    const removed = await me.removeExpiredStatuses(now + 25 * 60 * 60 * 1000);
    assert.ok(removed >= 2);
    assert.equal(Object.keys(me.state.statuses).length, 0);
    assert.equal([...me.records.keys()].some(key => key.startsWith('statusUpdates:')), false);
});

test('direct-only status uses no cache fallback and deletes reach friends', async () => {
    const me = loadStatus();
    me.state.friendState = { buddy: { sentAt: 2, receivedAt: 3, resetAt: 0 } };
    const fallbacks = [];
    me.sendSecurePayload = async (peerId, payload, onSent) => { me.sent.push({ peerId, payload }); fallbacks.push(onSent); };
    me.state.statusSettings.directOnly = true;
    const status = await me.createOwnStatus({ kind: 'text', text: 'nur direkt', color: '#7c3aed' });
    assert.equal(fallbacks.at(-1), null, 'no Path C fallback');
    me.window.confirm = () => true;
    await me.deleteOwnStatus(status.id);
    assert.equal(me.sent.at(-1).payload.operation.type, 'STATUS_DELETE');
    assert.equal(me.state.statuses[status.id], undefined);
});

function emptyEntry() {
    return { sentAt: 0, receivedAt: 0, resetAt: 0 };
}


// Aus einem Match wird ein Freund: die Flamme im Chat schaltet pro Chat in den Flirt-Modus. Dort sieht
// man alles und schreibt Flirt-Nachrichten; im normalen Chat ist der Flirt-Teil (Standard) verborgen.
test('flirt mode in friend chats shows everything, the normal chat hides the flirt part', async () => {
    const me = loadFriends({ appMode: 'chat' });
    let scope = 'all';
    let rendered = 0;
    Object.assign(me, {
        scopeIncludes: area => scope === 'all' || scope === area,
        clientDefault: (key, fallback) => fallback,
        isMatched: peerId => peerId === 'buddy',
        renderChatHistory: () => { rendered += 1; },
        updateChatAlbumButton: () => {}
    });
    await me.loadDiscoveryHistorySetting();
    assert.equal(me.state.discoveryHistory.hide, true, 'default on');
    await me.ensureChatScope('buddy', 'social');
    await me.ensureChatScope('pal', 'social');
    await me.ensureChatScope('date', 'discovery');
    const flirt = { id: 'a', scope: 'discovery', senderId: 'buddy' };
    const hello = { id: 'b', scope: 'social', senderId: 'buddy' };
    const legacy = { id: 'c', senderId: 'buddy' };
    me.state.chats.buddy = [flirt, hello, legacy];
    assert.equal(me.canFlirt('buddy'), true, 'matched friend');
    assert.equal(me.canFlirt('pal'), false, 'friends without a match have no flame');
    assert.equal(me.canFlirt('nobody'), false);
    assert.equal(me.canFlirt('date'), false, 'discovery chats need no flame');
    assert.equal(me.isDiscoveryMessageHidden('buddy', flirt), true);
    assert.equal(me.isDiscoveryMessageHidden('buddy', hello), false);
    assert.equal(me.isDiscoveryMessageHidden('buddy', legacy), false, 'messages without scope stay');
    assert.equal(me.isDiscoveryMessageHidden('date', flirt), false);
    assert.equal(me.messageScopeFor('buddy'), 'social');
    // Nur Match oder nur markierte Nachrichten: kein Flirt-Teil, keine Flamme, nichts verborgen.
    me.state.chats.pal = [{ id: 'd', scope: 'discovery', senderId: 'pal' }];
    assert.equal(me.canFlirt('pal'), false, 'discovery-tagged messages without a match');
    assert.equal(me.isDiscoveryMessageHidden('pal', me.state.chats.pal[0]), false);
    await me.ensureChatScope('matchedOnly', 'social');
    me.isMatched = peerId => peerId === 'buddy' || peerId === 'matchedOnly';
    me.state.chats.matchedOnly = [{ id: 'e', scope: 'social', senderId: 'matchedOnly' }];
    assert.equal(me.canFlirt('matchedOnly'), false, 'a match without a flirt chat');

    me.state.activeChatPeerId = 'buddy';
    await me.toggleFlirtMode('buddy');
    assert.equal(me.isFlirting('buddy'), true);
    assert.equal(me.isDiscoveryMessageHidden('buddy', flirt), false, 'flirt mode shows everything');
    assert.equal(me.isDiscoveryMessageHidden('buddy', hello), false);
    assert.equal(me.messageScopeFor('buddy'), 'discovery', 'new messages are flirt messages');
    assert.equal(rendered, 1);
    assert.deepEqual([...me.records.get('keys:discovery-history').flirt], ['buddy']);

    await me.toggleFlirtMode('buddy');
    await me.updateDiscoveryHistorySetting(false);
    assert.equal(me.isDiscoveryMessageHidden('buddy', flirt), false, 'setting off shows the flirt part in the normal chat');
    assert.equal(me.isDiscoveryMessageAlwaysHidden('buddy', flirt), false, 'still counts as unread');

    scope = 'social';
    assert.equal(me.canFlirt('buddy'), false, 'no flame without the discovery area');
    assert.equal(me.isDiscoveryMessageHidden('buddy', flirt), true, 'always hidden without the discovery area');
    assert.equal(me.isDiscoveryMessageAlwaysHidden('buddy', flirt), true);
    assert.equal(me.messageScopeFor('buddy'), 'social');
});

test('a request never moves a chat, only the friendship does; the grid list keeps a pointer', async () => {
    const me = loadFriends({ appMode: 'discovery' });
    const moved = [];
    me.markChatMoved = async peerId => moved.push(peerId);
    await me.ensureChatScope('dating', 'discovery');
    me.state.chatPreviews = { dating: { text: 'hi', at: 1 } };
    me.state.matchState.dating = { sentAt: 2, receivedAt: 3, resetAt: 0 };

    await me.applyFriendOperation('dating', { operationId: 'friend:1', type: 'FRIEND_PING', actorId: 'dating', createdAt: 10 });
    assert.equal(me.chatScopeOf('dating'), 'discovery', 'request alone: chat stays in the grid list');
    assert.equal(moved.length, 0);

    await me.addFriend('dating');
    assert.equal(me.isFriend('dating'), true);
    assert.equal(me.chatScopeOf('dating'), 'social', 'friends: the chat moves');
    assert.deepEqual(moved, ['dating'], 'pointer stays in the grid list');

    // Ganz neuer Kontakt ohne Verlauf und ohne Match: Anfrage landet gleich in "Chat & Freunde".
    const fresh = loadFriends({ appMode: 'chat' });
    fresh.state.chatPreviews = {};
    await fresh.applyFriendOperation('stranger', { operationId: 'friend:2', type: 'FRIEND_PING', actorId: 'stranger', createdAt: 10 });
    assert.equal(fresh.chatScopeOf('stranger'), 'social');
});

test('the sender of a match chat (no list stored yet) also keeps a pointer after becoming friends', async () => {
    const me = loadFriends({ appMode: 'discovery' });
    const moved = [];
    me.markChatMoved = async peerId => moved.push(peerId);
    me.state.chatPreviews = { dating: { text: 'hi', at: 1, mine: true } };
    me.state.matchState.dating = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    await me.addFriend('dating');
    await me.applyFriendOperation('dating', { operationId: 'friend:9', type: 'FRIEND_PING', actorId: 'dating', createdAt: Date.now() + 10 });
    assert.equal(me.isFriend('dating'), true);
    assert.deepEqual(moved, ['dating']);
});

test('in exploring mode a chat that lives in both areas is a flirt by default, switchable off per chat', async () => {
    const me = loadFriends({ appMode: 'discovery' });
    Object.assign(me, {
        scopeIncludes: () => true,
        clientDefault: (key, fallback) => fallback,
        isMatched: peerId => peerId === 'buddy',
        renderChatHistory: () => {},
        updateChatAlbumButton: () => {}
    });
    await me.loadDiscoveryHistorySetting();
    await me.ensureChatScope('buddy', 'social');
    const flirt = { id: 'a', scope: 'discovery', senderId: 'buddy' };
    me.state.chats.buddy = [flirt, { id: 'b', scope: 'social', senderId: 'buddy' }];

    assert.equal(me.isFlirting('buddy'), true, 'exploring: flirt without switching it on');
    assert.equal(me.messageScopeFor('buddy'), 'discovery');
    assert.equal(me.isDiscoveryMessageHidden('buddy', flirt), false);

    await me.toggleFlirtMode('buddy');
    assert.equal(me.isFlirting('buddy'), false, 'switched off for this chat');
    assert.deepEqual([...me.records.get('keys:discovery-history').flirtOff], ['buddy']);

    // Im Chat-Modus gilt wieder die normale Wahl (aus), die Ausnahme bleibt fuers Entdecken.
    me.state.appMode = 'chat';
    assert.equal(me.isFlirting('buddy'), false);
    await me.toggleFlirtMode('buddy');
    assert.equal(me.isFlirting('buddy'), true);
    me.state.appMode = 'discovery';
    assert.equal(me.isFlirting('buddy'), false, 'exploring keeps its own choice');
});

test('ending a friendship while still matched moves the chat back to the grid list with a pointer in social', async () => {
    const me = loadFriends({ appMode: 'chat' });
    me.state.statusPushes = {};
    const moved = [];
    me.markChatMoved = async (peerId, to = 'social') => moved.push([peerId, to]);
    await me.ensureChatScope('dating', 'discovery');
    me.state.chatPreviews = { dating: { text: 'hi', at: 1 } };
    me.state.matchState.dating = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    await me.applyFriendOperation('dating', { operationId: 'friend:1', type: 'FRIEND_PING', actorId: 'dating', createdAt: 10 });
    await me.addFriend('dating');
    assert.equal(me.chatScopeOf('dating'), 'social');

    await me.applyFriendOperation('dating', { operationId: 'unfriend:1', type: 'FRIEND_RESET', actorId: 'dating', createdAt: Date.now() + 100 });
    assert.equal(me.isFriend('dating'), false);
    assert.equal(me.chatScopeOf('dating'), 'discovery', 'back to Grid & Event');
    assert.deepEqual(moved, [['dating', 'social'], ['dating', 'discovery']]);

    // Ohne Match (Kontakt aus Chat & Freunde): bleibt ein normaler Chat in "Chat & Freunde".
    const plainFriend = loadFriends({ appMode: 'chat' });
    plainFriend.state.statusPushes = {};
    const plainMoved = [];
    plainFriend.markChatMoved = async (peerId, to) => plainMoved.push([peerId, to]);
    plainFriend.state.chatPreviews = {};
    await plainFriend.applyFriendOperation('pal', { operationId: 'friend:2', type: 'FRIEND_PING', actorId: 'pal', createdAt: 10 });
    await plainFriend.addFriend('pal');
    await plainFriend.applyFriendOperation('pal', { operationId: 'unfriend:2', type: 'FRIEND_RESET', actorId: 'pal', createdAt: Date.now() + 100 });
    assert.equal(plainFriend.chatScopeOf('pal'), 'social');
    assert.deepEqual(plainMoved, []);
});

test('two profiles: people in the social list get the social one, everyone else the exploring one', async () => {
    const me = loadFriends({ appMode: 'discovery' });
    vm.runInNewContext(read('client/app/profile.js'), me);
    vm.runInNewContext(read('client/app/albums.js'), me);
    me.saveUserProfile = async () => {};
    me.renderProfileForm = () => {};
    me.state.myProfile.visibility = 1;
    me.state.myProfile.avatar = 'data:image/jpeg;base64,AAAA';
    me.state.myProfile.avatarFull = { id: 'avatar_main', version: 1 };
    me.state.myProfile.fields = { displayName: 'Hot Alex', bio: 'dating' };
    await me.ensureChatScope('date', 'discovery');
    await me.ensureChatScope('buddy', 'social');

    // Bestehendes Profil ohne Social-Teil: beim Laden als Kopie angelegt (Angaben in beiden).
    assert.equal(me.ensureSocialProfile(), true);
    assert.equal(me.ensureSocialProfile(), false, 'only once');
    assert.equal(me.state.myProfile.social.fields.displayName, 'Hot Alex', 'starts as a copy');
    assert.equal(me.buildProfilePayloadFor('buddy').fields.displayName, 'Hot Alex');
    // Frueher per Schalter aus: dann galt ein Profil fuer alles -> neu als Kopie.
    me.state.myProfile.social.enabled = false;
    me.state.myProfile.social.fields.displayName = 'stale';
    assert.equal(me.ensureSocialProfile(), true);
    assert.equal(me.state.myProfile.social.fields.displayName, 'Hot Alex');

    me.state.myProfile.social.fields.displayName = 'Alex';
    me.state.myProfile.social.avatar = 'data:image/jpeg;base64,BBBB';
    me.state.myProfile.social.avatarFull = { id: 'avatar_social', version: 1 };
    me.state.myProfile.social.gallery = [{ id: 'img_social', version: 1 }];
    me.state.myProfile.gallery = [{ id: 'img_main', version: 1 }];

    const toBuddy = me.buildProfilePayloadFor('buddy');
    const toDate = me.buildProfilePayloadFor('date');
    assert.equal(toBuddy.fields.displayName, 'Alex');
    assert.equal(toBuddy.avatarFull.id, 'avatar_social');
    assert.equal(toDate.fields.displayName, 'Hot Alex');
    assert.equal(toDate.avatarFull.id, 'avatar_main');
    // Bilder nur aus dem Profil, das der Peer sieht.
    assert.equal(me.canPeerAccessImage('buddy', 'img_social'), true);
    // Aus dem Grid angefragt (Anfragemodus, matching.js gridViewAllowed) sieht ein Social-Kontakt das
    // Entdecken-Profil, ausser man versteckt sich vor ihm im Grid.
    assert.equal(me.canPeerAccessImage('buddy', 'img_main'), true, 'grid view of a social contact');
    me.state.chatPeerIds = ['buddy', 'date'];
    me.state.myProfile.gridHideFrom = 'contacts';
    assert.equal(me.canPeerAccessImage('buddy', 'img_main'), false, 'hidden from contacts in the grid');
    me.state.myProfile.gridHideFrom = 'off';
    assert.equal(me.canPeerAccessImage('date', 'img_main'), true);
    assert.equal(me.canPeerAccessImage('date', 'avatar_social'), false);
    // Ohne Chat: Profil des aktiven Modus (auch fuer den Router).
    assert.equal(me.getRegistrationIdentity().name, 'Hot Alex');
    me.state.appMode = 'chat';
    assert.equal(me.getRegistrationIdentity().name, 'Alex');
});

test('hiding from friends in the exploring grid is one-way and never hides matches', async () => {
    const me = loadFriends({ appMode: 'discovery' });
    me.state.friendState.pal = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    me.state.friendState.date = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    me.state.matchState.date = { sentAt: 2, receivedAt: 3, resetAt: 0 };
    me.state.chatPeerIds = ['chatty'];
    me.state.cachedProfiles = {
        pal: { gridHideFrom: 'friends' },
        date: { gridHideFrom: 'friends' },
        chatty: { gridHideFrom: 'friends' },
        open: {}
    };
    assert.equal(me.hiddenFromMyGrid('pal'), true, 'friend who hides from friends');
    assert.equal(me.hiddenFromMyGrid('date'), false, 'matches always see each other');
    assert.equal(me.hiddenFromMyGrid('chatty'), false, 'chat partner: only with the third option');
    me.state.cachedProfiles.chatty.gridHideFrom = 'contacts';
    assert.equal(me.hiddenFromMyGrid('chatty'), true);
    assert.equal(me.hiddenFromMyGrid('open'), false, 'nothing set: visible');

    // Eigene Einstellung geht nur ins eigene Profil, an meinem Grid aendert sie nichts.
    me.state.myProfile.gridHideFrom = 'friends';
    me.state.myProfile.visibility = 1;
    assert.equal(me.buildProfilePayloadFor('pal').gridHideFrom, 'friends');
    assert.equal(me.hiddenFromMyGrid('open'), false);
    me.state.myProfile.gridHideFrom = 'off';
    assert.equal(me.buildProfilePayloadFor('pal').gridHideFrom, undefined);
});

test('private mode (only chat & friends): eye tab in every friend chat, private messages only in the private view', async () => {
    const me = loadFriends({ appMode: 'chat' });
    let scope = 'social';
    Object.assign(me, {
        scopeIncludes: area => scope === 'all' || scope === area,
        clientDefault: (key, fallback) => fallback,
        renderChatHistory: () => {},
        updateChatAlbumButton: () => {}
    });
    await me.loadDiscoveryHistorySetting();
    await me.ensureChatScope('pal', 'social');
    const secret = { id: 'a', scope: 'discovery', senderId: 'pal' };
    const normal = { id: 'b', scope: 'social', senderId: 'pal' };
    me.state.chats.pal = [secret, normal];
    assert.equal(me.canFlirt('pal'), false, 'off by default');
    assert.equal(me.isDiscoveryMessageHidden('pal', secret), false, 'off: no match, no flirt part, shown normally');

    await me.updatePrivateModeSetting(true);
    assert.equal(me.privateModeOn(), true);
    assert.equal(me.canFlirt('pal'), true, 'any friend chat, no match needed');
    assert.equal(me.isDiscoveryMessageHidden('pal', secret), true, 'private message hidden in the normal view');
    assert.equal(me.isDiscoveryMessageAlwaysHidden('pal', secret), false, 'still counts as unread');
    me.state.activeChatPeerId = 'pal';
    await me.toggleFlirtMode('pal');
    assert.equal(me.isFlirting('pal'), true);
    assert.equal(me.isDiscoveryMessageHidden('pal', secret), false, 'private view shows it');
    assert.equal(me.messageScopeFor('pal'), 'discovery', 'new messages are private');

    // Auch mit Entdecken: Privat-Modus in sozialen Chats ohne Match; aus einem Match bleibt es der Flirt.
    scope = 'all';
    assert.equal(me.privateModeOn(), true);
    assert.equal(me.hasPrivatePart('pal'), true);
    me.isMatched = peerId => peerId === 'pal';
    assert.equal(me.hasPrivatePart('pal'), false, 'flirt part from a match keeps the flame');
    assert.equal(me.canFlirt('pal'), true);
});
