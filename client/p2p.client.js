let rtcConfig = {
    iceServers: [{urls: 'stun:stun.l.google.com:19302'}],
    iceTransportPolicy: 'all'
};

// Dynamische TURN-Credentials beim Start vom Backend laden
async function fetchIceConfig() {
    try {
        const res = await fetch(`${API_BASE}/api/ice-config`);
        const data = await res.json();
        if (!data.iceServers) return;

        rtcConfig.iceServers = data.iceServers;
        state.serverLanMode = data.lanMode === true;
        // Der Server liefert auch ohne TURN eine gueltige STUN-Konfiguration.
        // Ohne diese Unterscheidung wuerde ein fehlendes TURN_SECRET faelschlich
        // als Erfolg protokolliert und die fehlenden Relays blieben unerklaert.
        if (data.turnEnabled) {
            logDebug('Dynamische TURN-Credentials erfolgreich geladen.');
        } else {
            logDebug(`WARNUNG: TURN ist serverseitig nicht aktiv (${data.reason || 'unbekannter Grund'}). `
                + 'Es sind nur STUN-Kandidaten verfuegbar, Verbindungen hinter NAT schlagen fehl.');
        }
    } catch (e) {
        logDebug('Konnte TURN-Credentials nicht laden, nutze STUN-Fallback.');
    }
}

// Erst, wenn alle Skripte geladen sind (sonst kann die Antwort vor settings.js/logDebug da sein).
document.addEventListener('DOMContentLoaded', () => fetchIceConfig());

// Club-/LAN-Modus (Server LAN_MODE oder Einstellung "Nur lokales Netz"): keine STUN/TURN-Server,
// nur lokale host/mDNS-Kandidaten. Verbindungen klappen dann nur im selben Netz.

// Hinweis "nicht erreichbar" (Debug-Modus) nur fuer den offenen Chat und hoechstens alle 5 Minuten je
// Peer; Hintergrund-Versuche (Grid-Prefetch, Wiederverbinden) landen nur im Debug-Log.
const PEER_UNAVAILABLE_TOAST_INTERVAL_MS = 5 * 60 * 1000;
const peerUnavailableToastAt = new Map();

function shouldToastPeerUnavailable(peerId, now = Date.now()) {
    if (!CONFIG.DEBUG_MODE || !peerId || state.activeChatPeerId !== peerId) return false;
    if (peerUnavailableToastAt.has(peerId) && now - peerUnavailableToastAt.get(peerId) < PEER_UNAVAILABLE_TOAST_INTERVAL_MS) return false;
    peerUnavailableToastAt.set(peerId, now);
    return true;
}

function getRtcConfig() {
    const lanOnly = state.serverLanMode || state.gridSettings.lanOnly;
    return { ...rtcConfig, iceServers: lanOnly ? [] : rtcConfig.iceServers };
}

// Verbindungsart aus dem gewaehlten Kandidatenpaar: beide host = selbes Netz.
function classifyTransport(localType, remoteType) {
    if (localType === 'relay' || remoteType === 'relay') return 'relay';
    if (localType === 'host' && remoteType === 'host') return 'lan';
    return 'direct';
}

async function detectPeerTransport(peerId, connection) {
    try {
        const stats = await connection.getStats();
        let pair = null;
        stats.forEach(report => {
            if (report.type === 'transport' && report.selectedCandidatePairId) pair = stats.get(report.selectedCandidatePairId);
        });
        if (!pair) stats.forEach(report => {
            if (!pair && report.type === 'candidate-pair' && report.state === 'succeeded' && report.nominated) pair = report;
        });
        if (!pair) return;
        const local = stats.get(pair.localCandidateId);
        const remote = stats.get(pair.remoteCandidateId);
        state.peerTransport[peerId] = classifyTransport(local?.candidateType, remote?.candidateType);
        logDebug(`Verbindung zu ${peerId}: ${state.peerTransport[peerId]} (${local?.candidateType}/${remote?.candidateType})`);
        if (state.activeChatPeerId === peerId) {
            renderChatPeerIndicator();
            document.getElementById('chat-connection-type').textContent = t('connection.encryptedWebrtcChannel', { value: state.peerTransport[peerId] });
        }
    } catch (error) {
        logDebug(`Could not read connection stats: ${error.message}`);
    }
}

function sendSignalingMessage(payload) {
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
        throw new Error('Signaling connection is not ready.');
    }
    state.ws.send(JSON.stringify(payload));
}

function getOrCreatePeerConnection(peerId) {
    const existing = state.webrtcConnections[peerId];
    if (existing && !['closed', 'failed'].includes(existing.connectionState)) return existing;
    if (existing) cleanupPeerConnection(peerId, existing);

    const connection = new RTCPeerConnection(getRtcConfig());
    // Zeitpunkt merken: nach einem Signaling-Neustart gelten nur aeltere Verbindungen als haengend.
    connection.openGridCreatedAt = Date.now();
    state.webrtcConnections[peerId] = connection;
    state.pendingIceCandidates[peerId] = state.pendingIceCandidates[peerId] || [];
    const seenCandidateTypes = new Set();

    connection.onicecandidate = (event) => {
        if (!event.candidate) {
            const summary = seenCandidateTypes.size ? [...seenCandidateTypes].join(', ') : 'keine';
            logDebug(`ICE-Sammlung fuer ${peerId} beendet. Kandidatentypen: ${summary}`);
            if (!seenCandidateTypes.has('relay')) {
                logDebug(`WARNUNG: Kein relay-Kandidat fuer ${peerId}. TURN liefert keine Allocation.`);
            }
            return;
        }
        const candidateType = event.candidate.type || 'unknown';
        if (!seenCandidateTypes.has(candidateType)) {
            seenCandidateTypes.add(candidateType);
            logDebug(`ICE-Kandidat (${candidateType}/${event.candidate.protocol || 'n/a'}) fuer ${peerId}`);
        }
        try {
            sendSignalingMessage({
                type: 'ICE_CANDIDATE',
                targetPeerId: peerId,
                senderNodeId: state.myProfile.id,
                candidate: event.candidate
            });
        } catch (error) {
            logDebug(`Could not send ICE candidate: ${error.message}`);
        }
    };

    connection.oniceconnectionstatechange = () => {
        logDebug(`ICE state fuer ${peerId}: ${connection.iceConnectionState}`);
    };

    connection.ondatachannel = (event) => setupDataChannel(peerId, event.channel);
    // Video-Tracks kommen nur fuer Live-Secure-Snaps.
    connection.ontrack = (event) => handleSnapStreamTrack(peerId, event);
    connection.onconnectionstatechange = () => {
        const status = connection.connectionState;
        logDebug(`P2P connection with ${peerId}: ${status}`);
        if (status === 'connected') {
            detectPeerTransport(peerId, connection);
            clearTimeout(state.disconnectTimers[peerId]);
            delete state.disconnectTimers[peerId];
            state.connectionRetryCounts[peerId] = 0;
            const secured = Boolean(state.sessionKeys[peerId]);
            updateChatConnectionStatus(
                peerId,
                secured ? t('connection.e2eeConnected') : t('connection.securingChannel'),
                secured ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
            );
        } else if (status === 'failed') {
            updateChatConnectionStatus(peerId, t('common.disconnected'), 'bg-red-500/10 text-red-400 border-red-500/30');
            reportConnectionFailure(peerId, connection, seenCandidateTypes);
            recoverPeerConnection(peerId, connection);
        } else if (status === 'disconnected') {
            updateChatConnectionStatus(peerId, 'Reconnecting...', 'bg-amber-500/10 text-amber-400 border-amber-500/30');
            clearTimeout(state.disconnectTimers[peerId]);
            state.disconnectTimers[peerId] = setTimeout(() => {
                if (connection.connectionState === 'disconnected') recoverPeerConnection(peerId, connection);
            }, 3000);
        } else if (status === 'closed') {
            cleanupPeerConnection(peerId, connection);
        }
    };
    return connection;
}

async function reportConnectionFailure(peerId, connection, seenCandidateTypes) {
    const local = new Set();
    const remote = new Set();
    try {
        const stats = await connection.getStats();
        stats.forEach(report => {
            if (report.type === 'local-candidate') local.add(report.candidateType);
            if (report.type === 'remote-candidate') remote.add(report.candidateType);
        });
    } catch (error) {
        logDebug(`Konnte ICE-Statistiken fuer ${peerId} nicht lesen: ${error.message}`);
    }
    const localTypes = local.size ? [...local].join(', ') : [...seenCandidateTypes].join(', ') || 'keine';
    const remoteTypes = remote.size ? [...remote].join(', ') : 'keine';
    logDebug(`Verbindung zu ${peerId} fehlgeschlagen. Lokale Kandidaten: ${localTypes} | Gegenstelle: ${remoteTypes}`);
    if (!local.has('relay')) {
        logDebug('Ursache: Es wurde lokal kein TURN-Relay-Kandidat erzeugt (TURN nicht erreichbar oder Credentials abgelehnt).');
    } else if (!remote.has('relay') && !remote.size) {
        logDebug('Ursache: Die Gegenstelle hat keine Kandidaten geliefert (Signaling erreicht den Peer nicht).');
    }
}

function cleanupPeerConnection(peerId, connection) {
    clearTimeout(state.disconnectTimers[peerId]);
    delete state.disconnectTimers[peerId];
    if (state.webrtcConnections[peerId] === connection) {
        delete state.webrtcConnections[peerId];
        delete state.dataChannels[peerId];
        delete state.sessionKeys[peerId];
        if (typeof forgetChannelEphemeral === 'function') forgetChannelEphemeral(peerId);
        delete state.earlyEnvelopes[peerId];
        delete state.pendingIceCandidates[peerId];
        delete state.peerChatFocus[peerId];
        delete state.peerTyping[peerId];
        delete state.peerTransport[peerId];
        if (state.activeChatPeerId === peerId) renderChatPeerIndicator();
    }
    if (connection.signalingState !== 'closed') connection.close();
}

function recoverPeerConnection(peerId, connection) {
    cleanupPeerConnection(peerId, connection);
    const retries = state.connectionRetryCounts[peerId] || 0;
    if ((state.secureMessageQueues[peerId]?.length || state.activeChatPeerId === peerId) && retries < 1) {
        state.connectionRetryCounts[peerId] = retries + 1;
        setTimeout(() => initiateP2PConnection(peerId).catch(() => {
        }), 1000);
    } else if (state.secureMessageQueues[peerId]?.length) {
        flushPeerQueueToCache(peerId).then(() => {
            if (state.secureMessageQueues[peerId]?.length) {
                showToast(t('connection.messageCouldNotBeDelivered'), 'warning');
            }
        }).catch(error => {
            logDebug(`Path C recovery failed: ${error.message}`);
            showToast(t('connection.messageCouldNotBeDelivered'), 'warning');
        });
    }
}

async function flushPendingIceCandidates(peerId) {
    const connection = state.webrtcConnections[peerId];
    const candidates = state.pendingIceCandidates[peerId] || [];
    if (!connection?.remoteDescription) return;

    state.pendingIceCandidates[peerId] = [];
    for (const candidate of candidates) {
        await connection.addIceCandidate(candidate);
    }
}

// Hat die Gegenseite ihre Verbindung verworfen und neu angeboten, passt das Angebot oft nicht mehr zur
// alten Verbindung hier (z. B. andere Reihenfolge der m-lines nach einem Secure-Snap-Stream). Dann die
// alte verwerfen und auf einer frischen antworten, statt das Angebot abzulehnen (sonst haengt der
// Aufbau, bis die Gegenseite aufgibt).
async function applyRemoteOffer(peerId, connection, sdp, collision) {
    try {
        if (collision) {
            await Promise.all([
                connection.setLocalDescription({ type: 'rollback' }),
                connection.setRemoteDescription(sdp)
            ]);
        } else {
            await connection.setRemoteDescription(sdp);
        }
        return connection;
    } catch (error) {
        if (!connection.currentRemoteDescription) throw error;
        logDebug(`Angebot von ${peerId} passt nicht zur bestehenden Verbindung (${error.message}); baue sie neu auf.`);
        cleanupPeerConnection(peerId, connection);
        const fresh = getOrCreatePeerConnection(peerId);
        await fresh.setRemoteDescription(sdp);
        return fresh;
    }
}

async function handleSignalingMessage(message) {
    if (message.type === 'CACHE_WAITING') {
        scheduleCacheFetch();
        return;
    }

    if (message.type === 'PONG') {
        handleSignalingPong(message);
        return;
    }

    if (message.type === 'SOCKET_REGISTERED') {
        // Neue Verbindung: der Server kennt den Abwesend-Zustand noch nicht.
        reportAway(undefined, true);
        document.getElementById('network-indicator').className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
        document.getElementById('network-status-text').textContent = t('connection.connectedToRouter');
        refreshChatControls()
            .then(() => {
                subscribePresence();
                // Nach einem (Neu-)Verbinden haengende P2P-Verbindungen neu aufbauen.
                retryVisiblePeerConnections(true);
                pushAllAlbumKeys().catch(error => logDebug(`Album key push failed: ${error.message}`));
                return fetchQueuedCacheMessages();
            })
            .catch(error => {
                logDebug(`Could not refresh chat controls or retrieve Path C messages: ${error.message}`);
            });
        return;
    }

    // Schlafender App-Kern (R1): der Router weckt ihn und haelt das Signaling fest; laenger warten statt Pfad C.
    if (message.type === 'PEER_WAKING') {
        if (typeof message.targetPeerId !== 'string') return;
        state.peerWaking[message.targetPeerId] = Date.now();
        updateChatConnectionStatus(message.targetPeerId, t('connection.waking'), 'bg-sky-500/10 text-sky-400 border-sky-500/30');
        return;
    }

    if (message.type === 'PRESENCE_SNAPSHOT') {
        const online = new Set(Array.isArray(message.online) ? message.online : []);
        state.peerReachable = Object.fromEntries((Array.isArray(message.reachable) ? message.reachable : [])
            .filter(peerId => typeof peerId === 'string').map(peerId => [peerId, true]));
        const away = new Set(Array.isArray(message.away) ? message.away : []);
        state.peerPresence = Object.fromEntries(state.presenceSubscription.map(peerId => [peerId, online.has(peerId)]));
        state.peerAway = Object.fromEntries([...away].filter(peerId => online.has(peerId)).map(peerId => [peerId, true]));
        online.forEach(peerId => handlePeerCameOnline(peerId));
        renderPresenceChange();
        return;
    }
    if (message.type === 'PRESENCE') {
        if (typeof message.peerId !== 'string' || !state.presenceSubscription.includes(message.peerId)) return;
        state.peerPresence[message.peerId] = message.online === true;
        if (message.online !== true && message.reachable === true) state.peerReachable[message.peerId] = true;
        else delete state.peerReachable[message.peerId];
        if (message.online === true && message.away === true) state.peerAway[message.peerId] = true;
        else delete state.peerAway[message.peerId];
        if (message.online === true) handlePeerCameOnline(message.peerId);
        else {
            updateProfilePresence(message.peerId, 'offline');
            flushUnconfirmedToCache(message.peerId);
        }
        renderPresenceChange(message.peerId);
        return;
    }

    if (message.type === 'PEER_OFFLINE') {
        const offlinePeerId = message.peerId;
        if (!offlinePeerId || offlinePeerId === state.myProfile.id) return;
        if (offlinePeerId in state.peerPresence) state.peerPresence[offlinePeerId] = false;
        const probe = state.presenceProbes[offlinePeerId];
        if (probe) clearTimeout(probe.timeout);
        delete state.presenceProbes[offlinePeerId];
        updateProfilePresence(offlinePeerId, 'offline');
        const connection = state.webrtcConnections[offlinePeerId];
        if (connection && connection.connectionState !== 'connected') cleanupPeerConnection(offlinePeerId, connection);
        flushUnconfirmedToCache(offlinePeerId);
        return;
    }

    if (message.type === 'PEER_OFFLINE_FALLBACK') {
        delete state.peerWaking[message.targetPeerId];
        const connection = state.webrtcConnections[message.targetPeerId];
        if (connection) cleanupPeerConnection(message.targetPeerId, connection);
        flushPeerQueueToCache(message.targetPeerId).catch(error => {
            logDebug(`Path C fallback failed: ${error.message}`);
        });
        updateChatConnectionStatus(message.targetPeerId, t('connection.unavailable'), 'bg-amber-500/10 text-amber-400 border-amber-500/30');
        if (shouldToastPeerUnavailable(message.targetPeerId)) showToast('Peer is currently unavailable for a direct P2P connection.', 'warning');
        else logDebug(`Peer ${String(message.targetPeerId).slice(0, 8)} is currently unavailable for a direct P2P connection.`);
        return;
    }
    if (message.type === 'SIGNALING_ERROR') {
        logDebug(`Signaling server rejected a message: ${message.message}`);
        return;
    }

    const peerId = message.senderNodeId;
    if (!peerId || peerId === state.myProfile.id) return;
    if (isPeerBlocked(peerId)) {
        logDebug(`Ignored signaling from blocked peer ${peerId}.`);
        return;
    }
    let connection = getOrCreatePeerConnection(peerId);

    if (message.type === 'SDP_OFFER') {
        const polite = isPolitePeer(peerId);
        const offerCollision = state.makingOffer[peerId] || connection.signalingState !== 'stable';
        state.ignoreOffer[peerId] = !polite && offerCollision;
        if (state.ignoreOffer[peerId]) {
            logDebug(`Ignored colliding offer from ${peerId}`);
            return;
        }
        connection = await applyRemoteOffer(peerId, connection, message.sdp, offerCollision);
        await flushPendingIceCandidates(peerId);
        const answer = await connection.createAnswer();
        await connection.setLocalDescription(answer);
        sendSignalingMessage({
            type: 'SDP_ANSWER',
            targetPeerId: peerId,
            senderNodeId: state.myProfile.id,
            sdp: connection.localDescription
        });
    } else if (message.type === 'SDP_ANSWER') {
        state.ignoreOffer[peerId] = false;
        if (connection.signalingState !== 'have-local-offer') {
            logDebug(`Ignored stale answer from ${peerId}`);
            return;
        }
        await connection.setRemoteDescription(message.sdp);
        await flushPendingIceCandidates(peerId);
    } else if (message.type === 'ICE_CANDIDATE') {
        if (state.ignoreOffer[peerId]) return;
        const candidate = new RTCIceCandidate(message.candidate);
        try {
            if (connection.remoteDescription) {
                await connection.addIceCandidate(candidate);
            } else {
                state.pendingIceCandidates[peerId].push(candidate);
            }
        } catch (error) {
            if (!state.ignoreOffer[peerId]) throw error;
        }
    }
}

// ================= PRESENCE (CHAT-PARTNER) =================
// Unabhaengig vom Grid: der Server meldet den Status gegenseitiger Chat-Partner, egal in welcher Zelle.
function subscribePresence() {
    if (state.ws?.readyState !== WebSocket.OPEN) return;
    state.presenceSubscription = state.chatPeerIds.filter(peerId => !isPeerBlocked(peerId) && !(typeof isGroupId === 'function' && isGroupId(peerId)));
    state.ws.send(JSON.stringify({ type: 'PRESENCE_SUBSCRIBE', peerIds: state.presenceSubscription }));
}

// Abwesend: verbunden, aber App/Tab nicht sichtbar (Server meldet es per PRESENCE.away).
function isPeerAway(peerId) {
    return state.peerAway[peerId] === true && isPeerOnline(peerId);
}

// Eigenen Zustand melden: versteckte Seite = abwesend. `force` meldet auch ohne Aenderung (neue
// WS-Verbindung). Bei `pagehide` gilt abwesend, egal was visibilityState gerade sagt.
function reportAway(forceAway = undefined, force = false) {
    // Kern der App: abwesend, solange die Oberflaeche nicht zu sehen ist (core-link.js).
    const hidden = APP_ROLE === 'core' ? !(typeof coreUiVisible === 'function' && coreUiVisible()) : document.visibilityState === 'hidden';
    const away = forceAway === undefined ? hidden : forceAway;
    if (!force && state.reportedAway === away) return;
    if (state.ws?.readyState !== WebSocket.OPEN) return;
    state.reportedAway = away;
    state.ws.send(JSON.stringify({ type: 'PRESENCE_AWAY', away }));
}

// 'online' | 'away' | 'offline' fuer Punkte und Abzeichen (Chatliste, Kontaktleiste, Profil).
function presenceStatusOf(peerId) {
    if (!isPeerOnline(peerId) || isPeerBlocked(peerId)) return 'offline';
    return isPeerAway(peerId) ? 'away' : 'online';
}

// Punkt am Avatar: gruen online, gelb abwesend, ohne Punkt offline.
function createPresenceDot(peerId, className) {
    const status = presenceStatusOf(peerId);
    if (status === 'offline') return null;
    const dot = document.createElement('span');
    dot.className = `${className} rounded-full border-2 border-slate-900 ${status === 'away' ? 'bg-amber-400' : 'bg-emerald-400'}`;
    dot.title = status === 'away' ? t('chat.away') : t('common.online');
    return dot;
}

function isPeerOnline(peerId) {
    return state.peerPresence[peerId] === true || state.dataChannels[peerId]?.readyState === 'open';
}

// Kommt ein Partner online, gehen wartende Nachrichten sofort direkt raus.
function handlePeerCameOnline(peerId) {
    updateProfilePresence(peerId, 'online');
    // Neuer Chat ohne Profil (z. B. erste Nachricht kam ueber den Router-Cache): jetzt direkt holen.
    requestMissingProfile(peerId);
    pushAlbumKeysToPeer(peerId).catch(logBackgroundError('handlePeerCameOnline'));
    pushStatusesToPeer(peerId).catch(logBackgroundError('handlePeerCameOnline'));
    const needsConnection = Boolean(state.secureMessageQueues[peerId]?.length) || state.activeChatPeerId === peerId;
    if (needsConnection && state.dataChannels[peerId]?.readyState !== 'open' && !isPeerBlocked(peerId)) {
        initiateP2PConnection(peerId).catch(logBackgroundError('handlePeerCameOnline'));
    } else if (typeof prefetchWhenOnline === 'function') {
        // Fehlen noch Medien von ihm (Originale, Albumbilder): jetzt holen (prefetch.js).
        prefetchWhenOnline(peerId).catch(logBackgroundError('handlePeerCameOnline'));
    }
}

function renderPresenceChange(peerId = null) {
    renderActivePeerList();
    if (!peerId || state.activeChatPeerId === peerId) renderChatPeerIndicator();
    // Offenes Profil eines Chat-Partners: Abzeichen mitziehen (auch abwesend).
    const modalPeerId = state.activeModalPeerId;
    if (modalPeerId && (!peerId || modalPeerId === peerId) && modalPeerId in state.peerPresence) {
        updateProfilePresence(modalPeerId, { online: 'online', away: 'absent', offline: 'offline' }[presenceStatusOf(modalPeerId)]);
    }
}

// Offener Chat und Peers mit wartenden Nachrichten, auch wenn sie nicht im Grid stehen (Chat- und
// Freunde-Modus haben kein Grid). Nach einem Signaling-Neustart (afterReconnect) gelten auch
// Verbindungen, die noch "new" oder "connecting" sind, als haengend, wenn sie vor dem neuen Socket
// entstanden sind: ihre Angebote gingen an den alten. Neuere laufen weiter.
function retryVisiblePeerConnections(afterReconnect = false) {
    const candidates = new Set([
        ...state.peers.map(peer => peer.id),
        state.activeChatPeerId,
        ...Object.keys(state.secureMessageQueues)
    ].filter(Boolean));
    const broken = ['failed', 'closed', 'disconnected'];
    const isStale = connection => broken.includes(connection.connectionState)
        || (afterReconnect && ['new', 'connecting'].includes(connection.connectionState)
            && (connection.openGridCreatedAt || 0) < (state.wsOpenedAt || 0));
    candidates.forEach(peerId => {
        const shouldReconnect = state.activeChatPeerId === peerId
            || Boolean(state.secureMessageQueues[peerId]?.length);
        if (!shouldReconnect || state.dataChannels[peerId]?.readyState === 'open' || isPeerBlocked(peerId)) return;

        const connection = state.webrtcConnections[peerId];
        if (connection && isStale(connection)) {
            cleanupPeerConnection(peerId, connection);
        } else if (connection && ['new', 'connecting', 'connected'].includes(connection.connectionState)) {
            // Laeuft noch (oder steht schon): nicht doppelt anstossen.
            return;
        }
        state.connectionRetryCounts[peerId] = 0;
        initiateP2PConnection(peerId).catch(error => {
            logDebug(`Could not reconnect to peer ${peerId}: ${error.message}`);
        });
    });
}

// Schluesselaustausch auf dem offenen Kanal. Kommt keine Antwort (Sitzungsschluessel fehlt nach
// KEY_HELLO_RETRY_MS), wird KEY_HELLO erneut gesendet; die Ableitung ist idempotent.
const KEY_HELLO_RETRY_MS = 4000;
const MAX_KEY_HELLO_ATTEMPTS = 4;

function sendKeyHello(peerId, channel, attempt, force = false) {
    if (!channel || state.dataChannels[peerId] !== channel || channel.readyState !== 'open') return;
    if (state.sessionKeys[peerId] && !force) return;
    if (attempt > 0) logDebug(`Kein Schluesselaustausch mit ${peerId}, sende KEY_HELLO erneut (${attempt + 1}/${MAX_KEY_HELLO_ATTEMPTS}).`);
    channel.send(JSON.stringify({
        type: 'KEY_HELLO',
        publicKey: state.myKeys.jwkPublic,
        profileSigningKey: state.myKeys.jwkEcdsaPublic,
        // Forward Secrecy (forward-secrecy.js, T36 P5): signierter Wegwerf-Schluessel dieses Kanals + Prekey fuer Pfad C.
        ...(typeof channelEphemeralHello === 'function' && channelEphemeralHello(peerId) ? { ephemeral: channelEphemeralHello(peerId) } : {}),
        ...(typeof ownPrekeyHello === 'function' && ownPrekeyHello() ? { prekey: ownPrekeyHello() } : {})
    }));
    if (!force && attempt + 1 < MAX_KEY_HELLO_ATTEMPTS) setTimeout(() => sendKeyHello(peerId, channel, attempt + 1), KEY_HELLO_RETRY_MS);
}

function setupDataChannel(peerId, channel) {
    state.dataChannels[peerId] = channel;

    channel.onopen = () => {
        clearTimeout(state.connectionWatchdogs[peerId]);
        delete state.stalledOffers[peerId];
        logDebug(`DataChannel opened with ${peerId}. Starting key handshake.`);
        updateChatConnectionStatus(peerId, t('connection.securingChannel'), 'bg-sky-500/10 text-sky-400 border-sky-500/30');
        renderActivePeerList();
        // Erst den Wegwerf-Schluessel des Kanals bereitstellen (T36 P5), dann das KEY_HELLO.
        const ready = typeof ensureChannelEphemeral === 'function' ? ensureChannelEphemeral(peerId, channel) : Promise.resolve();
        ready.catch(error => logDebug(`Ephemeral key failed: ${error.message}`)).finally(() => sendKeyHello(peerId, channel, 0));
    };
    channel.onmessage = (event) => handleDataChannelMessage(peerId, event.data);
    channel.onclose = () => {
        if (state.dataChannels[peerId] === channel) {
            delete state.dataChannels[peerId];
            delete state.sessionKeys[peerId];
            if (typeof forgetChannelEphemeral === 'function') forgetChannelEphemeral(peerId);
            updateChatConnectionStatus(peerId, t('common.disconnected'), 'bg-red-500/10 text-red-400 border-red-500/30');
            renderActivePeerList();
        }
    };
    channel.onerror = () => {
        updateChatConnectionStatus(peerId, t('connection.channelError'), 'bg-red-500/10 text-red-400 border-red-500/30');
    };
}

// Neues Offer auf einer bestehenden Verbindung (z. B. nach addTrack/removeTrack fuer Live-Snaps).
async function renegotiatePeerConnection(peerId) {
    const connection = state.webrtcConnections[peerId];
    if (!connection || connection.signalingState === 'closed') return;
    try {
        state.makingOffer[peerId] = true;
        await connection.setLocalDescription(await connection.createOffer());
        sendSignalingMessage({
            type: 'SDP_OFFER',
            targetPeerId: peerId,
            senderNodeId: state.myProfile.id,
            sdp: connection.localDescription
        });
    } finally {
        state.makingOffer[peerId] = false;
    }
}

// Wachhund fuer einen Verbindungsversuch: kommt auf das Angebot keine Antwort (verloren, Gegenseite
// startete gerade) oder oeffnet sich der Kanal trotz Antwort nicht, wird neu angeboten. Sonst bliebe der
// Kanal fuer immer "connecting" und jeder weitere Versuch wuerde uebersprungen (Nachrichten nur noch
// ueber Pfad C).
const OFFER_ANSWER_TIMEOUT_MS = 8000;
const CHANNEL_OPEN_TIMEOUT_MS = 20000;
const MAX_STALLED_OFFERS = 3;

function watchConnectionAttempt(peerId, connection) {
    clearTimeout(state.connectionWatchdogs[peerId]);
    const check = () => {
        if (state.webrtcConnections[peerId] !== connection || state.dataChannels[peerId]?.readyState === 'open') return;
        // Mit Antwort, aber noch ohne Kanal: mehr Zeit (ICE ueber TURN kann dauern).
        const answered = Boolean(connection.remoteDescription);
        // Gegenseite wird gerade geweckt (R1): auf die Antwort laenger warten, nicht neu anbieten.
        if (!answered && isPeerWaking(peerId) && Date.now() - startedAt < WAKE_WAIT_MS) {
            state.connectionWatchdogs[peerId] = setTimeout(check, Math.min(2000, WAKE_WAIT_MS - (Date.now() - startedAt)));
            return;
        }
        if (answered && Date.now() - startedAt < CHANNEL_OPEN_TIMEOUT_MS) {
            state.connectionWatchdogs[peerId] = setTimeout(check, CHANNEL_OPEN_TIMEOUT_MS - (Date.now() - startedAt));
            return;
        }
        const stalled = state.stalledOffers[peerId] || 0;
        logDebug(`Verbindung zu ${peerId} haengt (${answered ? 'Kanal oeffnet nicht' : 'keine Antwort auf das Angebot'}), Versuch ${stalled + 1}/${MAX_STALLED_OFFERS}.`);
        cleanupPeerConnection(peerId, connection);
        if (stalled >= MAX_STALLED_OFFERS || isPeerBlocked(peerId)) return;
        state.stalledOffers[peerId] = stalled + 1;
        // Haengen beide Seiten (gleichzeitige Angebote), wuerden beide Wachhunde im selben Moment neu
        // anbieten und wieder kollidieren. Die hoefliche Seite wartet deshalb zufaellig 1-3 s und laesst
        // es ganz, wenn die andere Seite inzwischen eine neue Verbindung begonnen hat.
        retryConnectionAfterStall(peerId);
    };
    const startedAt = Date.now();
    state.connectionWatchdogs[peerId] = setTimeout(check, OFFER_ANSWER_TIMEOUT_MS);
}

// ----- Erreichbar + wecken (R1, documentation/ANDROID-APP.md) -----
const WAKE_WAIT_MS = 20000;
const WAKE_INTENT_INTERVAL_MS = 30000;

function isPeerWaking(peerId) {
    return Date.now() - (state.peerWaking[peerId] || 0) < WAKE_WAIT_MS;
}

function isPeerReachable(peerId) {
    return state.peerReachable[peerId] === true && !isPeerOnline(peerId);
}

// Vorab wecken (tippt, Snap, Medien): schlaeft der Kern des Kontakts, die Verbindung schon jetzt aufbauen; das
// Angebot weckt ihn ueber den Router. Gedrosselt; Router begrenzt zusaetzlich.
function wakePeerIfReachable(peerId) {
    if (!peerId || isSecureChannelOpen(peerId) || !isPeerReachable(peerId) || isPeerBlocked(peerId)) return false;
    if (Date.now() - (state.wakeIntents[peerId] || 0) < WAKE_INTENT_INTERVAL_MS) return false;
    state.wakeIntents[peerId] = Date.now();
    initiateP2PConnection(peerId).catch(error => logDebug(`Wake connect failed: ${error.message}`));
    return true;
}

function isPolitePeer(peerId) {
    return state.myProfile.id.localeCompare(peerId) > 0;
}

// Laeuft schon ein Aufbau (eigenes Angebot oder Angebot der Gegenseite angenommen)?
function hasConnectionInProgress(peerId) {
    if (state.connectionAttempts[peerId]) return true;
    const connection = state.webrtcConnections[peerId];
    if (!connection) return false;
    return connection.signalingState !== 'stable' || ['connecting', 'connected'].includes(connection.connectionState)
        || ['connecting', 'open'].includes(state.dataChannels[peerId]?.readyState);
}

function retryConnectionAfterStall(peerId) {
    if (!isPolitePeer(peerId)) {
        initiateP2PConnection(peerId).catch(logBackgroundError('watchConnectionAttempt'));
        return;
    }
    setTimeout(() => {
        if (hasConnectionInProgress(peerId) || isPeerBlocked(peerId)) return;
        initiateP2PConnection(peerId).catch(logBackgroundError('watchConnectionAttempt'));
    }, 1000 + Math.random() * 2000);
}

async function initiateP2PConnection(peerId) {
    // Gruppen-IDs sind keine Nodes (conversations.js).
    if (isPeerBlocked(peerId) || state.movedAway || (typeof isGroupId === 'function' && isGroupId(peerId))) return;
    if (state.dataChannels[peerId]?.readyState === 'open') return;
    if (state.dataChannels[peerId]?.readyState === 'connecting') return;
    if (state.connectionAttempts[peerId]) return state.connectionAttempts[peerId];

    state.connectionAttempts[peerId] = (async () => {
        updateChatConnectionStatus(peerId, 'Connecting...', 'bg-sky-500/10 text-sky-400 border-sky-500/30');
        const connection = getOrCreatePeerConnection(peerId);
        const channel = connection.createDataChannel('opengrid-e2ee');
        setupDataChannel(peerId, channel);
        try {
            state.makingOffer[peerId] = true;
            await connection.setLocalDescription(await connection.createOffer());
            sendSignalingMessage({
                type: 'SDP_OFFER',
                targetPeerId: peerId,
                senderNodeId: state.myProfile.id,
                sdp: connection.localDescription
            });
            logDebug(`Sent P2P offer to ${peerId}`);
            watchConnectionAttempt(peerId, connection);
        } finally {
            state.makingOffer[peerId] = false;
        }
    })();

    try {
        await state.connectionAttempts[peerId];
    } catch (error) {
        updateChatConnectionStatus(peerId, t('connection.failed'), 'bg-red-500/10 text-red-400 border-red-500/30');
        showDebugToast(`Could not start P2P connection: ${error.message}`, 'error');
        throw error;
    } finally {
        delete state.connectionAttempts[peerId];
    }
}

async function deriveSessionKey(peerId, publicJwk, profileSigningKey, { ephemeral = null, prekey = null } = {}) {
    if (!profileSigningKey) throw new Error('Peer did not provide a profile signing key.');
    const knownIdentity = await getPeerIdentity(peerId);
    if (knownIdentity?.jwkPublic && !publicKeysMatch(knownIdentity.jwkPublic, publicJwk)) {
        throw new Error('Peer ECDH identity key changed.');
    }
    if (knownIdentity?.profileSigningKey && !publicJwksMatch(knownIdentity.profileSigningKey, profileSigningKey)) {
        throw new Error('Peer profile signing key changed.');
    }
    // Per Einladungslink angelegter Kontakt: der Schluessel muss zum Fingerprint im Link passen.
    if (!await verifyInvitedPeerKey(peerId, profileSigningKey)) {
        showToast(t('connection.warningThisContactDoesNot'), 'error');
        const connection = state.webrtcConnections[peerId];
        if (connection) cleanupPeerConnection(peerId, connection);
        throw new Error('Peer key does not match the invite fingerprint.');
    }
    await persistPeerIdentityKey(peerId, publicJwk, profileSigningKey);
    // Forward Secrecy (T36 P5): bot die Gegenseite sie schon einmal an, kein Rueckfall auf statische Schluessel.
    const forwardSecrecy = typeof deriveForwardSecureSessionKey === 'function';
    if (forwardSecrecy && !ephemeral && await peerSupportsForwardSecrecy(peerId)) {
        throw new Error('Peer dropped forward secrecy (downgrade).');
    }
    if (forwardSecrecy && prekey) await storePeerPrekey(peerId, prekey, profileSigningKey).catch(() => false);
    const forwardKey = forwardSecrecy ? await deriveForwardSecureSessionKey(peerId, publicJwk, profileSigningKey, ephemeral) : null;
    if (forwardKey) {
        state.sessionKeys[peerId] = forwardKey;
    } else {
        // Gegenseite ohne Forward Secrecy (alte Version): statisches ECDH wie bisher.
        const publicKey = await window.crypto.subtle.importKey(
            'jwk',
            publicJwk,
            {name: 'ECDH', namedCurve: 'P-256'},
            false,
            []
        );
        state.sessionKeys[peerId] = await window.crypto.subtle.deriveKey(
            {name: 'ECDH', public: publicKey},
            state.myKeys.keyPair.privateKey,
            {name: 'AES-GCM', length: 256},
            false,
            ['encrypt', 'decrypt']
        );
    }
    updateChatConnectionStatus(peerId, 'E2EE connected', 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30');
    if (isChatVisibleFor(peerId)) sendChatFocus(peerId, true);
    // Profil-Handshake: neuer Kontakt (Einladung, erste Nachricht) ohne bekanntes Profil.
    if (!state.cachedProfiles[peerId]) sendSecurePayload(peerId, { type: 'PROFILE_REQUEST' }).catch(logBackgroundError('deriveSessionKey'));
    // Alben v2: Betrachter bekommen beim Verbinden die aktuellen Schluessel-Buendel.
    pushAlbumKeysToPeer(peerId).catch(logBackgroundError('deriveSessionKey'));
    pushStatusesToPeer(peerId).catch(logBackgroundError('deriveSessionKey'));
    requestMissingOriginals(peerId).catch(logBackgroundError('deriveSessionKey'));
    // Alben dieses Besitzers vorladen (nur verschluesselt, zaehlt keine Ansicht; prefetch.js).
    if (typeof prefetchAlbumsFrom === 'function') prefetchAlbumsFrom(peerId).catch(logBackgroundError('deriveSessionKey'));
    await beginChatSync(peerId);
    await flushSecureMessageQueue(peerId);
}

async function encryptSecurePayload(peerId, payload) {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    const ciphertext = await window.crypto.subtle.encrypt(
        {name: 'AES-GCM', iv},
        state.sessionKeys[peerId],
        plaintext
    );
    return {
        type: 'SECURE_ENVELOPE',
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(ciphertext))
    };
}

async function decryptSecurePayload(peerId, envelope) {
    const plaintext = await window.crypto.subtle.decrypt(
        {name: 'AES-GCM', iv: base64ToBytes(envelope.iv)},
        state.sessionKeys[peerId],
        base64ToBytes(envelope.ciphertext)
    );
    return JSON.parse(new TextDecoder().decode(plaintext));
}

async function handleIncomingProfileRequest(peerId, view = null) {
    // Sichtbarkeit: jeder Peer bekommt nur, was seine Match-Stufe erlaubt.
    const profilePayload = buildProfilePayloadFor(peerId, { view });
    const signedEnvelope = await signProfileData(profilePayload, state.myKeys.ecdsaKeyPair.privateKey, state.myKeys.jwkEcdsaPublic);
    sendSecurePayload(peerId, { type: 'PROFILE_RESPONSE', signedEnvelope }).catch(logBackgroundError('handleIncomingProfileRequest'));
}

async function handleIncomingProfileResponse(peerId, signedEnvelopeOrProfile) {
    let profile;
    if (!signedEnvelopeOrProfile) return;
    if (signedEnvelopeOrProfile.signature && signedEnvelopeOrProfile.payload) {
        const identity = await getPeerIdentity(peerId);
        const verdict = await verifySignedProfile(
            signedEnvelopeOrProfile,
            peerId,
            identity?.profileSigningKey
        );
        // Auf dem direkten Weg geht dem Profil immer ein KEY_HELLO voraus, der
        // den Signaturschluessel pinnt. Ein ungepinnter Schluessel waere hier
        // also ein Protokollfehler und wird nicht akzeptiert.
        if (verdict !== 'trusted') {
            if (verdict === 'unpinned') {
                logDebug(`Direktes Profil von ${peerId} ohne gepinnten Signaturschluessel verworfen.`);
            }
            return;
        }
        profile = {
            ...signedEnvelopeOrProfile.payload,
            signedEnvelope: signedEnvelopeOrProfile,
            trustLevel: 'trusted'
        };
    } else if (signedEnvelopeOrProfile.fields) {
        profile = signedEnvelopeOrProfile; // Legacy Profil ohne Signatur
    }
    if (!profile || !isProfileAudienceAcceptable(profile)) return;
    // Grid-Ansicht eines Chat-Kontakts: getrennt halten (nur im Speicher), das Chat-Profil bleibt (grid.client.js).
    if (profile.view === 'grid') {
        state.gridViewProfiles[peerId] = profile;
        if (state.activeModalPeerId === peerId && typeof inExploringMode === 'function' && inExploringMode()) renderProfileModalData(profile);
        if (typeof scheduleGridAvatarRefresh === 'function') scheduleGridAvatarRefresh();
        return;
    }
    const acceptedProfile = await cachePeerProfile(peerId, profile);
    if (state.activeModalPeerId === peerId && typeof renderProfileModalData === 'function') {
        renderProfileModalData(acceptedProfile);
    }
    // Name und Bild in Chatliste und Kontaktleiste nachziehen.
    renderActivePeerList();
    if (state.activeChatPeerId === peerId) {
        renderChatPeerHeader(peerId);
        renderChatAllowance();
    }
}

async function handleIncomingImageRequest(peerId, imageId) {
    // Nur Galeriebilder und Bilder aus Alben, fuer die der Peer freigeschaltet ist.
    if (typeof imageId !== 'string' || !canPeerAccessImage(peerId, imageId)) {
        logDebug(`Denied image ${imageId} for ${peerId}.`);
        return;
    }
    // Albumbilder gehen nur verschluesselt mit dem Schluessel des Betrachters raus.
    if (findOwnAlbumForImage(imageId)) {
        await serveAlbumImage(peerId, imageId);
        return;
    }
    const media = await loadMedia(imageId);
    if (media) sendSecurePayload(peerId, { type: 'IMAGE_RESPONSE', imageId, version: media.version, data: media.data }).catch(logBackgroundError('handleIncomingImageRequest'));
}

async function handleIncomingImageResponse(peerId, imageId, version, data) {
    const requestKey = `${peerId}:${imageId}`;
    const requestedVersion = state.pendingImageRequests[requestKey];
    const cachedProfile = state.cachedProfiles[peerId];
    // Galerie/Profilbild aus dem Profil oder dem mitgeschickten Entdecken-Profil (Reiter "Dating").
    const views = [cachedProfile, cachedProfile?.discoveryProfile].filter(Boolean);
    const avatarMeta = views.map(view => view.avatarFull).find(meta => meta?.id === imageId) || null;
    const galleryEntry = views.flatMap(view => view.gallery || []).find(item => item.id === imageId) || avatarMeta;
    if (requestedVersion !== version || galleryEntry?.version !== version || !isSafeInlineImage(data)) {
        logDebug(`Rejected unsolicited gallery image ${imageId} from ${peerId}.`);
        return;
    }
    delete state.pendingImageRequests[requestKey];
    const currentMedia = await loadMedia(imageId);
    if (currentMedia && currentMedia.version > version) return;
    // Grosse Fassung des Profilbilds: Pruefsumme aus dem signierten Profil muss passen.
    if (avatarMeta) {
        if (avatarMeta.sha256 && await sha256Base64(data) !== avatarMeta.sha256) {
            logDebug(`Rejected profile picture ${imageId} from ${peerId}: checksum mismatch.`);
            return;
        }
        await cacheMedia(imageId, data, version);
        if (typeof showFullProfilePicture === 'function') showFullProfilePicture(peerId, data);
        // Grid-Karte und Profil-Popup zeigen ab jetzt die scharfe Fassung (grid.client.js).
        if (typeof scheduleGridAvatarRefresh === 'function') scheduleGridAvatarRefresh();
        if (state.activeModalPeerId === peerId && typeof upgradeToFullAvatar === 'function') {
            upgradeToFullAvatar(document.getElementById('modal-profile-img'), peerId, PROFILE_AVATAR_EDGE);
        }
        return;
    }
    await cacheMedia(imageId, data, version);
    if (typeof renderModalGalleryImage === 'function') renderModalGalleryImage(imageId, data);
}

async function handleDataChannelMessage(peerId, rawMessage) {
    state.lastP2PTrafficAt = Date.now();
    try {
        // Uebergrosse oder binaere Nachrichten gar nicht erst parsen.
        if (typeof rawMessage !== 'string' || rawMessage.length > MAX_SECURE_MESSAGE_LENGTH) {
            throw new Error('Message too large or not text.');
        }
        const message = JSON.parse(rawMessage);
        if (message.type === 'KEY_HELLO') {
            logDebug(`KEY_HELLO von ${peerId} empfangen.`);
            const hadKey = Boolean(state.sessionKeys[peerId]);
            const shortKey = value => typeof value === 'string' && value.length <= 64;
            const ephemeral = message.ephemeral && shortKey(message.ephemeral.x) && shortKey(message.ephemeral.y)
                && typeof message.ephemeral.sig === 'string' && message.ephemeral.sig.length <= 200 ? message.ephemeral : null;
            const prekey = message.prekey && shortKey(message.prekey.id) && shortKey(message.prekey.x) && shortKey(message.prekey.y)
                && Number.isFinite(message.prekey.createdAt) && typeof message.prekey.sig === 'string' && message.prekey.sig.length <= 200 ? message.prekey : null;
            await deriveSessionKey(peerId, message.publicKey, message.profileSigningKey, { ephemeral, prekey });
            logDebug(`Sitzungsschluessel fuer ${peerId} bereit.`);
            // Die Gegenseite fragt erneut (unser KEY_HELLO ging verloren): antworten.
            if (hadKey) sendKeyHello(peerId, state.dataChannels[peerId], 0, true);
            await drainEarlyEnvelopes(peerId);
            return;
        }
        if (message.type !== 'SECURE_ENVELOPE') return;
        // Die Gegenseite ist mit ihrem Schluessel schon fertig, wir noch nicht (beide leiten gleichzeitig
        // ab): kurz zurueckhalten statt verwerfen, sonst gehen z. B. Profil-Anfragen verloren.
        if (!state.sessionKeys[peerId]) {
            const early = state.earlyEnvelopes[peerId] || (state.earlyEnvelopes[peerId] = []);
            if (early.length < MAX_EARLY_ENVELOPES) early.push(message);
            return;
        }
        await handleSecurePayload(peerId, await decryptSecurePayload(peerId, message));
    } catch (error) {
        logDebug(`Rejected P2P message from ${peerId}: ${error.message}`);
    }
}

const MAX_EARLY_ENVELOPES = 50;

async function drainEarlyEnvelopes(peerId) {
    const early = state.earlyEnvelopes[peerId] || [];
    delete state.earlyEnvelopes[peerId];
    for (const envelope of early) {
        try {
            await handleSecurePayload(peerId, await decryptSecurePayload(peerId, envelope));
        } catch (error) {
            logDebug(`Rejected early P2P message from ${peerId}: ${error.message}`);
        }
    }
}

// Stuecke je Absender und Nachricht; unvollstaendige verfallen nach PAYLOAD_PART_TTL_MS, hoechstens wenige zugleich.
const PAYLOAD_PART_TTL_MS = 60000;
const PAYLOAD_PART_MAX_PENDING = 8;

function collectPayloadPart(peerId, part) {
    const now = Date.now();
    for (const [key, entry] of Object.entries(state.payloadParts)) if (now - entry.at > PAYLOAD_PART_TTL_MS) delete state.payloadParts[key];
    const key = `${peerId}:${part.id}`;
    let entry = state.payloadParts[key];
    if (!entry) {
        if (Object.keys(state.payloadParts).filter(id => id.startsWith(`${peerId}:`)).length >= PAYLOAD_PART_MAX_PENDING) return null;
        entry = state.payloadParts[key] = { at: now, total: part.total, parts: [], received: 0 };
    }
    if (entry.total !== part.total || part.index >= part.total) return null;
    if (entry.parts[part.index] === undefined) entry.received += 1;
    entry.parts[part.index] = part.data;
    if (entry.received < entry.total) return null;
    delete state.payloadParts[key];
    return entry.parts.join('');
}

async function handleSecurePayload(peerId, payload, deliveredVia = 'E2EE P2P') {
    if (isPeerBlocked(peerId)) return;
    // Gilt fuer P2P und Pfad C: nur bekannte Typen mit plausiblen Feldern (payload-validation.js).
    if (!isValidSecurePayload(payload)) {
        logDebug(`Rejected invalid ${typeof payload?.type === 'string' ? payload.type.substring(0, 40) : 'unknown'} payload from ${peerId}.`);
        return;
    }
    // Stueck einer grossen Nachricht (delivery.client.js): sammeln, am Ende als Ganzes behandeln (und pruefen).
    if (payload.type === 'PAYLOAD_PART') {
        const whole = collectPayloadPart(peerId, payload);
        if (whole) {
            let parsed = null;
            try {
                parsed = JSON.parse(whole);
            } catch {
                logDebug(`Rejected unreadable parted payload from ${peerId}.`);
            }
            if (parsed && parsed.type !== 'PAYLOAD_PART') await handleSecurePayload(peerId, parsed, deliveredVia);
        }
        return;
    }
    // Kern der App (core-link.js, K3): Antworten fuer die Oberflaeche weiterreichen.
    if (typeof coreForwardToUi === 'function' && coreForwardToUi(peerId, payload, deliveredVia)) return;
    if (payload.type === 'MOVE_ANNOUNCE') {
        await handleMoveAnnouncement(peerId, payload);
        return;
    }
    // Gespiegelt von einem eigenen Geraet (devices.js, T36 P4b).
    if (payload.type === 'CHAT_OPERATION' && payload.mirrorOf) {
        if (deliveredVia === 'E2EE P2P' && payload.operation?.operationId) {
            sendSecurePayload(peerId, { type: 'CHAT_OPERATION_ACK', operationId: payload.operation.operationId }).catch(() => {});
        }
        if (!(typeof handleMirroredOperation === 'function' && await handleMirroredOperation(peerId, payload, deliveredVia))) logDebug(`Ignored a mirrored operation from ${peerId}.`);
        return;
    }
    if (payload.type === 'CHAT_OPERATION') {
        // Direkt angekommen: sofort bestaetigen (siehe awaitP2PAck), noch vor dem Speichern.
        if (deliveredVia === 'E2EE P2P' && payload.operation?.operationId) {
            sendSecurePayload(peerId, { type: 'CHAT_OPERATION_ACK', operationId: payload.operation.operationId })
                .catch(logBackgroundError('handleSecurePayload'));
        }
        // Gruppe (T36 P1): nur bekannte Gruppen, nur von Mitgliedern; die Gruppe steht auch in der signierten Operation.
        const resolved = typeof resolveIncomingConversation === 'function'
            ? resolveIncomingConversation(peerId, payload.conversationId, { groups: state.groups || {}, myId: selfMemberId(), memberOf: memberIdOf })
            : (payload.conversationId ? null : peerId);
        // Geraet eines Kontakts mit mehreren Geraeten: Chat der Identitaet (devices.js, T36 P4c).
        const conversationId = resolved === peerId && typeof identityOf === 'function' ? identityOf(peerId) : resolved;
        const groupMismatch = (payload.operation?.conversationId ?? null) !== (payload.conversationId ?? null);
        // Unbekannte Gruppe: kurz aufheben, der Gruppen-Zustand kann gleich danach kommen (conversations.js).
        if (!conversationId && !groupMismatch && typeof stashGroupOperation === 'function' && isGroupConversationId(payload.conversationId)
            && !state.groups?.[payload.conversationId]) stashGroupOperation(payload.conversationId, peerId, payload, deliveredVia);
        else if (!conversationId || groupMismatch) logDebug(`Ignored an operation from ${peerId} for an unknown conversation.`);
        else if (!isOperationFromPeer(peerId, payload.operation)) logDebug(`Ignored an operation from ${peerId} on behalf of ${payload.operation?.actorId}.`);
        // In Gruppen ist die Signatur Pflicht (T36 P2c): alle Mitglieder kennen die Absender-Schluessel.
        else if (conversationId !== peerId && !await groupOperationSignatureValid(conversationId, payload.operation)) logDebug(`Ignored an unsigned or invalid group operation from ${peerId}.`);
        else if (!await operationSignatureAcceptable(payload.operation)) logDebug(`Ignored an operation from ${peerId} with an invalid signature.`);
        else {
            const applied = await applyChatOperation(conversationId, payload.operation, deliveredVia);
            // Von einem Kontakt: auch an meine anderen Geraete (T36 P4b).
            if (applied && typeof mirrorToOwnDevices === 'function' && !isOwnNode(peerId)) mirrorToOwnDevices(conversationId, payload.operation);
        }
    } else if (payload.type === 'GROUP_STATE') {
        await handleGroupState(peerId, payload);
    } else if (payload.type === 'GROUP_LEAVE') {
        await handleGroupLeave(peerId, payload.groupId);
    } else if (payload.type === 'GROUP_SENDER_KEY') {
        await handleGroupSenderKey(peerId, payload);
    } else if (payload.type === 'DEVICE_JOIN') {
        await handleDeviceJoin(peerId, payload);
    } else if (payload.type === 'DEVICE_LIST') {
        await handleDeviceList(peerId, payload);
    } else if (payload.type === 'DEVICE_ACTIVE') {
        await handleDeviceActive(peerId, payload);
    } else if (payload.type === 'GROUP_MEMBER_CARD') {
        await handleGroupMemberCard(peerId, payload);
    } else if (payload.type === 'GROUP_CARD_REQUEST') {
        await handleGroupCardRequest(peerId, payload);
    } else if (payload.type === 'CHAT_OPERATION_ACK') {
        handleP2PAck(peerId, payload.operationId);
    } else if (payload.type === 'CHAT_TYPING') {
        if (typeof receiveTyping === 'function') receiveTyping(peerId, payload.kind);
    } else if (payload.type === 'CHAT_FOCUS') {
        receiveChatFocus(peerId, payload.open, payload.read);
    } else if (payload.type === 'CHAT_SYNC_HELLO') {
        await handleChatSyncHello(peerId, payload);
    } else if (payload.type === 'CHAT_SYNC_INVENTORY_REQUEST') {
        await sendChatSyncInventory(peerId, payload.cursor || 0, payload);
    } else if (payload.type === 'CHAT_SYNC_INVENTORY') {
        await handleChatSyncInventory(peerId, payload);
    } else if (payload.type === 'CHAT_SYNC_OPERATION_REQUEST') {
        await sendRequestedChatOperations(peerId, payload.operationIds || [], payload);
    } else if (payload.type === 'CHAT_SYNC_OPERATIONS') {
        const conversationId = syncConversation(peerId, payload);
        // Eigenes Geraet: alles uebernehmen (T36 P4b).
        const ownDevice = typeof isOtherOwnDevice === 'function' && isOtherOwnDevice(peerId);
        for (const operation of conversationId ? payload.operations || [] : []) {
            if (ownDevice) {
                await applyChatOperation(conversationId, operation, 'Own device');
                continue;
            }
            const group = conversationId !== peerId;
            // Gruppe (T36 P2b): eigene Operationen des Absenders wie gewohnt, fremde nur gueltig signiert vom Urheber.
            if (group && operation?.conversationId !== conversationId) logDebug(`Ignored a synced operation from ${peerId} for another conversation.`);
            else if (group && operation?.actorId !== peerId) {
                if (await acceptRelayedOperation(conversationId, peerId, operation)) await applyChatOperation(conversationId, operation, 'E2EE Sync');
                else logDebug(`Ignored a relayed group operation from ${peerId}.`);
            } else if (!isOperationFromPeer(peerId, operation)) logDebug(`Ignored a synced operation from ${peerId} on behalf of ${operation?.actorId}.`);
            else if (!await operationSignatureAcceptable(operation)) logDebug(`Ignored a synced operation from ${peerId} with an invalid signature.`);
            else await applyChatOperation(conversationId, operation, 'E2EE Sync');
        }
    } else if (payload.type === 'CHAT_MESSAGE') {
        await receiveChatMessage(peerId, payload);
    } else if (payload.type === 'PRESENCE_PING') {
        await sendSecurePayload(peerId, {
            type: 'PRESENCE_PONG',
            nonce: payload.nonce
        });
    } else if (payload.type === 'PRESENCE_PONG') {
        const probe = state.presenceProbes[peerId];
        if (probe?.nonce === payload.nonce) {
            clearTimeout(probe.timeout);
            delete state.presenceProbes[peerId];
            updateProfilePresence(peerId, 'online');
        }
    } else if (payload.type === 'PROFILE_REQUEST') {
        await handleIncomingProfileRequest(peerId, ['grid', 'discovery', 'social'].includes(payload.view) ? payload.view : null);
    } else if (payload.type === 'PROFILE_RESPONSE') {
        await handleIncomingProfileResponse(peerId, payload.signedEnvelope || payload.profile);
    } else if (payload.type === 'SWARM_PROFILE_REQUEST') {
        const targetId = payload.targetNodeId;
        // Wenn wir selbst das Ziel sind, senden wir normal (direkt)
        if (targetId === state.myProfile.id) {
            await handleIncomingProfileRequest(peerId);
        } else {
            // Wenn wir das Profil eines Dritten haben, servieren wir es dem Schwarm
            const cachedProfile = state.cachedProfiles[targetId];
            // Match-Profile sind an einen Empfaenger gebunden und werden nie weitergegeben.
            if (cachedProfile && cachedProfile.signedEnvelope && isProfileShareable(cachedProfile)) {
                sendSecurePayload(peerId, {
                    type: 'SWARM_PROFILE_RESPONSE',
                    targetNodeId: targetId,
                    signedEnvelope: cachedProfile.signedEnvelope
                }).catch(() => {
                });
            }
        }
    } else if (payload.type === 'SWARM_PROFILE_RESPONSE') {
        const {targetNodeId, signedEnvelope} = payload;
        const identity = await getPeerIdentity(targetNodeId);
        const verdict = await verifySignedProfile(signedEnvelope, targetNodeId, identity?.profileSigningKey);
        if (!verdict) {
            logDebug(`Gefaelschtes Schwarm-Profil fuer ${targetNodeId} von ${peerId} verworfen.`);
            return;
        }
        if (verdict === 'unpinned') {
            // Ohne gepinnten Schluessel koennte jeder ein Profil "von A" mit eigenem Schluessel signieren. Darum
            // nur annehmen, wenn der Schluessel zum Fingerabdruck passt, den der Router fuer A meldet.
            const expected = state.peers.find(peer => peer.id === targetNodeId)?.keyFp;
            if (!expected || expected !== await signingKeyFingerprint(signedEnvelope.publicKey)) {
                logDebug(`Schwarm-Profil fuer ${targetNodeId} von ${peerId} verworfen: Schluessel passt nicht zum Router.`);
                return;
            }
            logDebug(`Schwarm-Profil fuer ${targetNodeId} von ${peerId} erhalten (Signatur gueltig, `
                + 'Schluessel passt zum Router, noch unbestaetigt - wird erst bei direkter Verbindung gepinnt).');
        } else {
            logDebug(`Gueltiges Schwarm-Profil fuer ${targetNodeId} von ${peerId} erhalten!`);
        }
        if (!isProfileShareable(signedEnvelope.payload)) return;
        const profile = {
            ...signedEnvelope.payload,
            signedEnvelope,
            // Ueber Dritte bezogene Profile sind nicht endgueltig bestaetigt.
            // Das Flag erlaubt der UI, sie entsprechend zu kennzeichnen.
            trustLevel: verdict
        };
        const acceptedProfile = await cachePeerProfile(targetNodeId, profile);
        if (state.activeModalPeerId === targetNodeId && typeof renderProfileModalData === 'function') {
            renderProfileModalData(acceptedProfile);
        }
        renderActivePeerList();
        if (state.activeChatPeerId === targetNodeId) {
            renderChatPeerHeader(targetNodeId);
            renderChatAllowance();
        }
    } else if (payload.type === 'ALBUM_REQUEST') {
        await handleAlbumRequest(peerId, payload.albumId);
    } else if (payload.type === 'ALBUM_RESPONSE') {
        await handleAlbumResponse(peerId, payload);
    } else if (payload.type === 'ALBUM_DENIED') {
        await handleAlbumDenied(peerId, payload.albumId);
    } else if (payload.type === 'SNAP_VIEW_REQUEST') {
        await handleSnapViewRequest(peerId, payload);
    } else if (payload.type === 'SNAP_VIEW_GRANT') {
        await handleSnapViewGrant(peerId, payload);
    } else if (payload.type === 'SNAP_VIEW_DENIED') {
        await handleSnapViewDenied(peerId, payload);
    } else if (payload.type === 'SNAP_STREAM_START') {
        await handleSnapStreamStart(peerId, payload);
    } else if (payload.type === 'SNAP_STREAM_PLAYING') {
        handleSnapStreamPlaying(peerId, payload);
    } else if (payload.type === 'SNAP_STREAM_END') {
        handleSnapStreamEnd(peerId, payload);
    } else if (payload.type === 'SNAP_VIEW_CLOSED') {
        handleSnapViewClosed(peerId, payload);
    } else if (payload.type === 'ALBUM_KEY_REQUEST') {
        await handleAlbumKeyRequest(peerId, payload);
    } else if (payload.type === 'ALBUM_VIEW_CLOSED') {
        await handleAlbumViewClosed(peerId, payload);
    } else if (payload.type === 'ALBUM_REVOKED') {
        await forgetReceivedAlbum(peerId, payload.albumId);
    } else if (payload.type === 'IMAGE_REQUEST') {
        await handleIncomingImageRequest(peerId, payload.imageId);
    } else if (payload.type === 'STICKER_REQUEST') {
        if (typeof handleStickerRequest === 'function') await handleStickerRequest(peerId, payload);
    } else if (payload.type === 'STICKER_RESPONSE') {
        if (typeof handleStickerResponse === 'function') await handleStickerResponse(peerId, payload);
    } else if (payload.type === 'STICKER_MISSING') {
        if (typeof handleStickerMissing === 'function') handleStickerMissing(peerId, payload);
    } else if (payload.type === 'ORIGINAL_REQUEST') {
        await handleOriginalRequest(peerId, payload);
    } else if (payload.type === 'ORIGINAL_CHUNK') {
        await handleOriginalChunk(peerId, payload);
    } else if (payload.type === 'ORIGINAL_MISSING') {
        await handleOriginalMissing(peerId, payload);
    } else if (payload.type === 'SWARM_IMAGE_REQUEST') {
        await handleSwarmImageRequest(peerId, payload);
    } else if (payload.type === 'SWARM_IMAGE_RESPONSE') {
        await handleSwarmImageResponse(peerId, payload);
    } else if (payload.type === 'SWARM_ALBUM_REQUEST') {
        await handleSwarmAlbumRequest(peerId, payload);
    } else if (payload.type === 'SWARM_ALBUM_RESPONSE') {
        await handleSwarmAlbumResponse(peerId, payload);
    } else if (payload.type === 'SWARM_ALBUM_IMAGE_REQUEST') {
        await handleSwarmAlbumImageRequest(peerId, payload);
    } else if (payload.type === 'SWARM_ALBUM_IMAGE_RESPONSE') {
        await handleSwarmAlbumImageResponse(peerId, payload);
    } else if (payload.type === 'IMAGE_RESPONSE' && payload.encrypted) {
        await handleAlbumImageResponse(peerId, payload);
    } else if (payload.type === 'IMAGE_RESPONSE') {
        await handleIncomingImageResponse(peerId, payload.imageId, payload.version, payload.data);
    }
}
