async function refreshPresenceAndGrid() {
    const registered = await registerWithWorkerGrid();
    if (!registered) return;
    await refreshChatControls().catch(error => {
        logDebug(`Could not refresh persistent chat controls: ${error.message}`);
    });
    await fetchPeersFromWorkerGrid();
}

// Ein optionaler Startschritt: Fehler werden protokolliert, der Start laeuft weiter.
async function runStartupStep(name, step) {
    try {
        await step();
    } catch (error) {
        state.startupProblems.push(name);
        console.error(`OpenGrid startup step "${name}" failed.`, error);
        logDebug(`Startschritt "${name}" fehlgeschlagen: ${error?.message || error}`);
    }
}

function reportStartupProblems() {
    if (!state.startupProblems.length) return;
    showToast(CONFIG.DEBUG_MODE
        ? t('app.partlyStartedErrorsIn', { parts: state.startupProblems.join(', ') })
        : t('app.someFeaturesCouldNotBe'), 'warning');
}

// Alles, was sonst unbemerkt verloren ginge, landet im Debug-Log.
// Kein Wiederherstellen der Scrollposition nach dem Neuladen: die Seite darunter soll den festen
// Chat (Smartphone) nicht verschieben.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

window.addEventListener('unhandledrejection', event => {
    logDebug(`Unbehandelter Fehler: ${event.reason?.message || event.reason}`);
});
window.addEventListener('error', event => {
    logDebug(`Skriptfehler: ${event.message} (${event.filename?.split('/').pop() || '?'}:${event.lineno || 0})`);
});

window.onload = async () => {
    updateDebugButtonState();
    const initialRoute = resolveInitialRoute();
    state.applyingRoute = true;
    switchTab(initialRoute.tab);
    state.applyingRoute = false;
    // Deep Link in einen Chat: sofort die Chat-Ansicht zeigen (statt kurz die Liste), der Inhalt
    // kommt, sobald Datenbank und Chatliste bereit sind.
    if (initialRoute.peerId) showChatLoadingPlaceholder();
    // Kern der App (core-link.js): Kanal sofort oeffnen; Oberflaeche: laeuft ein Kern, wird diese Seite "ui".
    initCoreLinkAsCore();
    await detectCoreRole();
    window.addEventListener('popstate', handlePopState);
    initNativeBridge();
    initImageViewer();
    initSettingsTabs();
    initVideoViewer();
    initSecureSnaps();
    initGestures();
    initFlirtControls();
    initMessageHoverTracking();
    initChatDayBar();
    initProfileBrowsing();
    initSnapEditor();
    initSnapCamera();
    initChatSwitchSwipe();
    initChatScroll();
    initChatInputFocus();
    initSnapLongPress();
    window.addEventListener('online', updateConnectivityIndicator);
    window.addEventListener('offline', updateConnectivityIndicator);
    updateConnectivityIndicator();
    renderAppearanceSettings();
    initThemeSettings();
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeMenu();
    });
    try {
        // Kritisch: ohne Datenbank, Verschluesselung, eigenes Profil, Schluessel und Signaling
        // laeuft nichts. Alles andere ist ein optionaler Schritt mit Fallback (runStartupStep),
        // damit ein einzelner Fehler nicht die ganze App stoppt.
        await initDatabase();
        if (!db) state.storageProblem = 'database-unavailable';
        // Node-ID auch in IndexedDB (localStorage allein kann verloren gehen): neu erzeugt, aber die alte ist noch da ->
        // wiederherstellen und neu starten, statt mit einer neuen Identitaet weiterzumachen.
        if (db && await restoreNodeIdFromDatabase()) return;
        await initializeStorageEncryption();
        // Umgezogene alte Kopie: gesperrt, bevor irgendetwas verbindet (move.js).
        await runStartupStep('Umzug', loadMovedAway);
        await runStartupStep('App-Modus', loadAppMode);
        await runStartupStep('Module', loadEnabledFeatures);
        const hasLocalProfile = await loadMyLocalProfile();
        await noteStorageHealth(hasLocalProfile);
        // App-Sperre (app-lock.js): vor allem anderen, damit nichts ungesperrt zu sehen ist.
        if (hasLocalProfile && !state.storageProblem) await runStartupStep('App-Sperre', loadAppLock);
        // Daten da, aber gerade nicht lesbar: nichts einrichten oder ueberschreiben, nur neu laden anbieten.
        if (state.storageProblem) {
            logDebug(`Storage problem at startup: ${state.storageProblem}`);
            state.coreStartupDone = true;
            if (APP_ROLE !== 'core') showStorageProblem();
            return;
        }
        if (!hasLocalProfile && APP_ROLE === 'core') {
            // Kern ohne Profil: nichts verbinden; die Oberflaeche richtet das Profil ein (K2 startet den Kern dann neu).
            logDebug('Core page without a local profile: idle until the profile exists.');
            state.coreStartupDone = true;
            return;
        }
        if (!hasLocalProfile) {
            // Safari/iOS im Browser-Tab: erst installieren, sonst loescht Safari die Daten (install-guide.js).
            await runStartupStep('Installation', maybeShowInstallGuide);
            // Umzugs-Link (QR): Uebernahme gleich mit dem Code oeffnen, Einrichten bleibt darunter.
            if (state.pendingTransferCode) setTimeout(() => openTransferImport(state.pendingTransferCode), 0);
            await openProfileOnboarding();
        } else {
            await runStartupStep('Bereich', () => pinModeScope('all'));
        }
        renderInstallHintBar();
        if (!state.myProfile.updatedAt) {
            state.myProfile.version = 1;
            state.myProfile.updatedAt = Date.now();
        }
        await cacheOwnProfile();
        await runStartupStep('Galerie-Hashes', ensureGalleryHashes);
        await runStartupStep('Grid-Cache', loadCachedGridPeers);
        await runStartupStep('Freunde', async () => {
            await loadChatScopes();
            await loadMovedChats();
            await loadFriendState();
        });
        await runStartupStep('Status', async () => {
            await loadStatusSettings();
            await loadStatuses();
            startStatusCleanup();
        });
        await runStartupStep('Chatliste', async () => {
            await loadGroups();
            await loadGroupCards();
            await loadDevices();
            await loadContactDevices();
            // Forward Secrecy (T36 P5): Prekey fuer Pfad C taeglich erneuern, alte private Teile loeschen.
            await rotatePrekeys().catch(error => logDebug(`Prekey rotation failed: ${error.message}`));
            await loadChatReads();
            await loadChatPeerIds();
        });
        await runStartupStep('Chat-Wechsel', async () => {
            await loadChatSwitchSettings();
            await loadPullUpSetting();
            await loadChatSwipeCloseSetting();
            await loadTypingSetting();
            await loadReadReceiptSetting();
            await loadPrefetchSetting();
            await renderBackupStatus();
            await remindVerifyAfterImport().catch(logBackgroundError('remindVerifyAfterImport'));
            // Erinnerung ans Backup (transfer.js), etwas nach dem Start.
            setTimeout(() => maybeRemindBackup().catch(logBackgroundError('maybeRemindBackup')), 20000);
            await loadSnapPageSetting();
            await loadGifState();
            await loadReloadMode();
            await loadNotificationSettings();
            await loadChatViewSetting();
            await loadGridFilter();
            await loadAudienceRule();
            await loadInteractions();
            await loadListSwitchSettings();
        });
        // Deep Link (/chat/<id>, auch aus einer Push-Benachrichtigung): so frueh wie moeglich oeffnen.
        // Die P2P-Verbindung folgt nach SOCKET_REGISTERED (retryVisiblePeerConnections).
        if (initialRoute.peerId) await runStartupStep('Chat oeffnen', () => applyRoute(initialRoute));
        await runStartupStep('Alben', async () => {
            await loadAlbums();
            await loadAlbumDefaults();
        });
        runStartupStep('Speicher', async () => {
            await requestPersistentStorage();
            await renderStorageUsage(true);
        });
        await runStartupStep('Matches', async () => {
            await loadMatchState();
            renderMatchingSettings();
            await syncChatGate();
        });
        await runStartupStep('Snap-Einstellungen', async () => {
            await loadSnapSettings();
            await loadTraceWatermarkSetting();
            // Kern: kein Nacktbild-Modell (nur fuer Anzeige und Senden in der Oberflaeche).
            if (APP_ROLE !== 'core') initNudityModel();
            await loadNuditySettings();
            await loadMediaDownloadSetting();
            await loadDiscoveryHistorySetting();
        });
        await generateUserIdentityKeys();
        await runStartupStep('Sichtbarkeit', loadGridSettings);
        await runStartupStep('Service Worker', registerServiceWorker);
        connectWorkerWebSocket();
        // Sicherheitsnetz fuer den Deep Link: ist der Chat noch nicht offen (frueher Schritt
        // fehlgeschlagen) oder steht noch der Platzhalter, jetzt mit allem Geladenen erneut oeffnen.
        if (initialRoute.peerId && (state.activeChatPeerId !== initialRoute.peerId || isChatPlaceholderShown())) {
            state.activeChatPeerId = null;
            await runStartupStep('Chat oeffnen (erneut)', () => applyRoute(initialRoute));
        }
        if (!state.activeChatPeerId) updateChatLayout();
        reportStartupProblems();
        renderInviteCard().catch(error => logDebug(`Invite card failed: ${error.message}`));
        if (state.pendingAgeCallback) finishPendingAgeCallback().catch(error => logDebug(`Age check failed: ${error.message}`));
        finishTransferMoveWhenOnline().catch(error => logDebug(`Move announce failed: ${error.message}`));
        // Frisch gekoppeltes Geraet (devices.js): beim einladenden Geraet melden, sobald online.
        setTimeout(() => finishDevicePairing().catch(error => logDebug(`Device pairing failed: ${error.message}`)), 3000);
        if (state.pendingInvite) acceptPendingInvite().catch(error => logDebug(`Invite failed: ${error.message}`));
        handleIncomingShare().catch(error => logDebug(`Share target failed: ${error.message}`));
        handleNativeShare().catch(error => logDebug(`Native share failed: ${error.message}`));
        const chatInput = document.getElementById('chat-input');
        chatInput.addEventListener('input', () => {
            fitChatInput(chatInput);
            updateComposeButtons();
            // "Tippt ..." (chat-tools.js): Text da = tippt, leer = fertig.
            sendTyping(chatInput.value.trim() ? 'text' : 'idle');
        });
        updateComposeButtons();
        chatInput.addEventListener('keydown', (event) => {
            // Am Desktop sendet Enter (Shift+Enter = neue Zeile); auf Touch-Tastaturen ist Enter
            // eine neue Zeile und der Senden-Knopf sendet.
            if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !isCoarsePointer()) {
                event.preventDefault();
                sendChatMessage();
            }
        });
        document.addEventListener('visibilitychange', () => {
            syncChatFocus();
            reportAway();
            if (document.visibilityState === 'visible') {
                if (typeof markThisDeviceActive === 'function') markThisDeviceActive();
                // Zurueck aus dem Hintergrund: Signaling pruefen (oft halb offen), dann aktualisieren.
                checkSignalingHealth('resume');
                refreshPresenceAndGrid();
                // Was waehrend des Hintergrunds im Zwischenspeicher gelandet ist.
                scheduleCacheFetch(0);
            }
        });
        window.addEventListener('pagehide', () => reportAway(true));
        window.addEventListener('online', () => checkSignalingHealth('online'));
        setInterval(() => {
            if (isAppActive()) checkSignalingHealth('interval');
        }, WS_PING_INTERVAL_MS);
        window.addEventListener('storage', event => {
            if (event.key === 'opengrid-router-auth-token' && event.newValue) {
                state.routerAuthToken = event.newValue;
            }
        });
        window.addEventListener('focus', refreshPresenceAndGrid);
        setInterval(() => {
            if (isAppActive()) fetchPeersFromWorkerGrid();
        }, 10000);
        setInterval(() => {
            if (isAppActive()) registerWithWorkerGrid();
        }, 25000);
        // Abgelaufene, unbestaetigte Nachrichten erneut zustellen (delivery.client.js): kurz nach dem Start, dann stuendlich.
        setTimeout(() => resendExpiredCacheMessages().catch(logBackgroundError('resendExpiredCacheMessages')), 30000);
        setInterval(() => resendExpiredCacheMessages().catch(logBackgroundError('resendExpiredCacheMessages')), 60 * 60 * 1000);
        // Ankunftsbestaetigung ueber den Zwischenspeicher: solange die Seite sichtbar ist, alle 2 min nachfragen.
        if (APP_ROLE !== 'core') {
            setInterval(() => {
                if (document.visibilityState === 'visible') checkCacheDeliveries().catch(logBackgroundError('checkCacheDeliveries'));
            }, 2 * 60 * 1000);
        }
        setInterval(() => rotatePrekeys().catch(logBackgroundError('rotatePrekeys')), 60 * 60 * 1000);

    } catch (error) {
        console.error('OpenGrid startup failed.', error);
        showToast(CONFIG.DEBUG_MODE ? t('app.startupFailed', { message: error.message }) : t('app.couldNotStartPlease'), 'error');
    }
};
