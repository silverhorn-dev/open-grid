// ================= APP-MODI (P8) =================
// Der Betreiber erlaubt Modi (APP_MODES), der Nutzer waehlt einen davon (Onboarding + Einstellungen).
//   discovery: Grid in der Naehe, Flammen, Matches (wie bisher)
//   chat:      kein Grid, nie sichtbar; Kontakte per Einladungslink/QR
//   friends:   Grid nur mit gegenseitigen Kontakten, fuer Fremde unsichtbar
//   event:     Grid nur mit Teilnehmern desselben Event-Codes (Server sieht nur den Hash)
const APP_MODE_INFO = {
    discovery: { label: t('modes.discover'), icon: 'fa-location-crosshairs', description: t('modes.seePeopleNearbyFlamesAnd') },
    chat: { label: t('modes.chatOnly'), icon: 'fa-comments', description: t('modes.noGridInvisibleToEveryone') },
    friends: { label: t('modes.friendsNearby'), icon: 'fa-user-group', description: t('modes.onlyYourContactsSeeYou') },
    event: { label: t('modes.event'), icon: 'fa-champagne-glasses', description: t('modes.onlyPeopleWithSameEvent') }
};
// Bereich, den der Nutzer beim Onboarding waehlt (keys/app-mode.scope). Fehlt er = CLIENT_DEFAULTS.modeScope, sonst 'all'.
//   discovery: Nur Entdecken (Grid + Event, Flamme/Match, kein Adden)
//   social:    Social (Chat + Freunde, Freunde-Grid, nur Adden)
//   all:       Entdecken & Freunde (alle Modi)
const MODE_SCOPE_MODES = { discovery: ['discovery', 'event'], social: ['chat', 'friends'] };
const MODE_SCOPES = ['discovery', 'social', 'all'];
const APP_MODE_RECORD_ID = 'app-mode';
const APP_CONFIG_RECORD_ID = 'app-config';
const APP_CONFIG_TIMEOUT_MS = 5000;
const EVENT_DURATION_MS = 12 * 60 * 60 * 1000;
const INVITE_FINGERPRINT_LENGTH = 32;

// ----- Konfiguration und Auswahl -----
async function loadAppMode() {
    let config = null;
    try {
        // Mit Zeitlimit: bei schlechtem Netz (Verbindung da, aber keine Antwort) haengt sonst der ganze Start.
        const response = await fetch(`${API_BASE}/api/config`, { cache: 'no-store', signal: AbortSignal.timeout(APP_CONFIG_TIMEOUT_MS) });
        if (response.ok) config = await response.json();
        if (config) await putDatabaseRecord('keys', { id: APP_CONFIG_RECORD_ID, ...config });
    } catch {
        config = null;
    }
    // Offline, Zeitlimit oder keine gueltige Antwort (z. B. Anmeldeseite davor): zuletzt bekannte Konfiguration.
    if (!config) config = await databaseRequest('keys', 'readonly', store => store.get(APP_CONFIG_RECORD_ID)).catch(() => null);
    const modes = (config?.modes || []).filter(mode => APP_MODE_INFO[mode]);
    state.appConfig = {
        // Vom Betreiber erlaubt; `modes` ist davon der Teil im gewaehlten Bereich (applyModeScope).
        routerModes: modes.length ? modes : Object.keys(APP_MODE_INFO),
        modes: modes.length ? modes : Object.keys(APP_MODE_INFO),
        defaultMode: config?.defaultMode,
        // Standards des Betreibers fuer Client-Einstellungen (gelten, solange nichts Eigenes gespeichert ist).
        clientDefaults: config?.clientDefaults && typeof config.clientDefaults === 'object' ? config.clientDefaults : {},
        // Info-Seite fuer alle (eigene Subdomain oder /info), vom Router vorgegeben.
        infoUrl: typeof config?.infoUrl === 'string' && /^(https:\/\/|\/)/.test(config.infoUrl) ? config.infoUrl : '/info',
        // Nachweis-Pflichten des Routers (T2), standardmaessig aus.
        safety: {
            ageCheck: ['confirm', 'provider'].includes(config?.safety?.ageCheck) ? config.safety.ageCheck : 'off',
            ageProvider: typeof config?.safety?.ageProvider === 'string' ? config.safety.ageProvider : null,
            emailCheck: config?.safety?.emailCheck === 'required' ? 'required' : 'off'
        },
        // Profilbild-Verifizierung (verify.js, Board T37): an/aus, Router-Schluessel fuer Haken, Gueltigkeit.
        verify: config?.verify?.enabled === true
            ? {
                enabled: true,
                // VERIFY_GRID: Entdecken nur fuer verifizierte Profile (der Router prueft).
                gridOnly: config.verify.gridOnly === true,
                key: config.verify.key && typeof config.verify.key === 'object' ? config.verify.key : null,
                days: Number(config.verify.days) || 90,
                // Gesichtserkenner fuer die Live-Anleitung (verify-worker.js), nur Pfade vom eigenen Router.
                detector: ['library', 'runtimeUrl', 'modelUrl'].every(key => typeof config.verify.detector?.[key] === 'string' && config.verify.detector[key].startsWith('/'))
                    ? { library: config.verify.detector.library, runtimeUrl: config.verify.detector.runtimeUrl, modelUrl: config.verify.detector.modelUrl }
                    : null
            }
            : { enabled: false, key: config?.verify?.key && typeof config.verify.key === 'object' ? config.verify.key : null },
        // Verschriftlichung von Sprachnachrichten (stt.js): Whisper vom eigenen Router, nur Pfade dort.
        stt: config?.stt?.model && config.stt.model !== 'off' && ['library', 'wasmPaths', 'modelBase'].every(key => typeof config.stt[key] === 'string' && config.stt[key].startsWith('/'))
            ? { model: String(config.stt.model), sizeMb: Number(config.stt.sizeMb) || null, library: config.stt.library, wasmPaths: config.stt.wasmPaths, modelBase: config.stt.modelBase }
            : null,
        // Sticker (stickers.js, sticker-editor.js): Ausschneide-Modell vom eigenen Router, nur Pfade dort.
        stickers: {
            cutout: ['library', 'runtimeUrl', 'modelUrl'].every(key => typeof config?.stickers?.cutout?.[key] === 'string' && config.stickers.cutout[key].startsWith('/'))
                ? { library: config.stickers.cutout.library, runtimeUrl: config.stickers.cutout.runtimeUrl, modelUrl: config.stickers.cutout.modelUrl, sizeMb: Number(config.stickers.cutout.sizeMb) || null }
                : null,
            packs: config?.stickers?.packs === true
        },
        // Nacktbild-Modell vom Router (Board T3): Modell, Schwelle, Klassen, Pfade (nudity-model.js).
        nudity: config?.nudity && typeof config.nudity === 'object' ? config.nudity : { model: 'off' },
        // Flammen: Sichtdauer und Abstand (matching.js), vom Router.
        flames: config?.flames && typeof config.flames === 'object' ? config.flames : {},
        // Eingeschaltete Feature-Module (features.js); fehlt die Liste, gilt, was die Seite mitbrachte.
        features: Array.isArray(config?.features) ? config.features.filter(name => typeof name === 'string') : [],
        // Mindestwerte des Betreibers fuer "Nur zeigen fuer ..." (der Router mischt sie selbst in die Karte).
        audienceMinimum: config?.audienceMinimum && typeof config.audienceMinimum === 'object' ? config.audienceMinimum : null,
        // GIF-Quellen des Routers (gifs.js): 'library' und/oder 'url'; leer = GIFs aus.
        gifs: {
            sources: Array.isArray(config?.gifs?.sources) ? config.gifs.sources.filter(kind => ['library', 'url', 'provider'].includes(kind)) : [],
            review: config?.gifs?.review !== false,
            // Proxy des Routers (gif-proxy.js), nur wenn der Betreiber ihn anschaltet.
            proxy: config?.gifs?.proxy === true,
            // Anbieter-Suche (Klipy): App-Schluessel und Filter; Anfragen gehen direkt vom Client.
            provider: config?.gifs?.provider?.name === 'klipy' && /^[A-Za-z0-9_-]{8,200}$/.test(config.gifs.provider.key || '')
                ? { name: 'klipy', key: config.gifs.provider.key, contentFilter: ['off', 'low', 'medium', 'high'].includes(config.gifs.provider.contentFilter) ? config.gifs.provider.contentFilter : 'high' }
                : null
        }
    };
    document.querySelectorAll('[data-info-link]').forEach(link => { link.href = state.appConfig.infoUrl; });
    // Sprache: Standard des Betreibers gilt ab dem naechsten Start (oder sofort, wenn noch nichts gewaehlt).
    rememberRouterLanguageDefault(state.appConfig.clientDefaults.language);
    const stored = await databaseRequest('keys', 'readonly', store => store.get(APP_MODE_RECORD_ID)).catch(() => null);
    state.appModeSettings = stored || {};
    applyModeScope();
    state.appMode = state.appConfig.modes.includes(stored?.mode)
        ? stored.mode
        : (state.appConfig.modes.includes(state.appConfig.defaultMode) ? state.appConfig.defaultMode : state.appConfig.modes[0]);
    if (state.appMode === 'event' && !hasActiveEvent()) state.appMode = fallbackMode();
    if (config?.profileSchemas) {
        try {
            PROFILE_SCHEMAS = normalizeProfileSchemas(config.profileSchemas);
        } catch (error) {
            logDebug(`Invalid profile schemas from router: ${error.message}`);
        }
    }
    applyProfileSchemaForMode();
    scheduleEventExpiry();
    applyAppModeUi();
}

function clientDefault(key, fallback) {
    const value = state.appConfig.clientDefaults?.[key];
    return value === undefined ? fallback : value;
}

// Jeder Modus hat sein eigenes Profil-Schema (z. B. "Nur Chat": Name + Status).
function applyProfileSchemaForMode() {
    // Profil-Editor folgt dem Modus (eigenes Social-Profil, profile.js), ausser es ist etwas ungespeichert.
    if (!state.profileDirty) state.profileEditArea = null;
    PROFILE_SCHEMA = PROFILE_SCHEMAS[state.appMode] || PROFILE_SCHEMAS.discovery || Object.values(PROFILE_SCHEMAS)[0] || DEFAULT_PROFILE_SCHEMA;
    if (typeof renderProfileForm === 'function' && document.getElementById('dynamic-profile-form')) renderProfileForm();
}

function fallbackMode() {
    const { modes, defaultMode } = state.appConfig;
    const preferred = [defaultMode, 'discovery', 'friends', 'chat'].find(mode => mode && mode !== 'event' && modes.includes(mode));
    return preferred || modes[0];
}

// ----- Bereich (Nur Entdecken / Social / Entdecken & Freunde) -----
// Bereiche, fuer die der Betreiber mindestens einen Modus erlaubt.
function availableModeAreas(routerModes = state.appConfig.routerModes || state.appConfig.modes || []) {
    return Object.keys(MODE_SCOPE_MODES).filter(area => MODE_SCOPE_MODES[area].some(mode => routerModes.includes(mode)));
}

// Wirksamer Bereich: erlaubt der Betreiber nur einen, gilt dieser, egal was gespeichert ist.
function effectiveModeScope() {
    const areas = availableModeAreas();
    if (areas.length === 1) return areas[0];
    const stored = state.appModeSettings?.scope;
    if (MODE_SCOPES.includes(stored)) return stored;
    // Ohne eigene Wahl: Vorgabe des Betreibers (CLIENT_DEFAULTS.modeScope), sonst beides.
    const routerDefault = clientDefault('modeScope', 'all');
    return MODE_SCOPES.includes(routerDefault) ? routerDefault : 'all';
}

function modesForScope(scope, routerModes) {
    if (scope === 'all') return [...routerModes];
    const modes = routerModes.filter(mode => MODE_SCOPE_MODES[scope]?.includes(mode));
    return modes.length ? modes : [...routerModes];
}

// true, wenn der Bereich ('discovery' | 'social') im gewaehlten Umfang enthalten ist.
function scopeIncludes(area) {
    const scope = effectiveModeScope();
    return scope === 'all' || scope === area;
}

function applyModeScope() {
    state.appConfig.modes = modesForScope(effectiveModeScope(), state.appConfig.routerModes);
}

// Einstellungen und Knoepfe mit data-scope: "discovery"/"social" = nur, wenn der Bereich dabei ist,
// "all" = nur bei Entdecken & Freunde (z. B. Listen-Wechsel, Adden nach Match), "social-only" = nur ohne
// Entdecken (z. B. Privat-Modus, friends.js).
function applyModeScopeVisibility() {
    const scope = effectiveModeScope();
    document.querySelectorAll('[data-scope]').forEach(element => {
        const wanted = element.dataset.scope;
        const visible = wanted === 'all' ? scope === 'all'
            : wanted === 'social-only' ? scopeIncludes('social') && !scopeIncludes('discovery')
                : scopeIncludes(wanted);
        element.classList.toggle('scope-hidden', !visible);
    });
}

async function setModeScope(scope) {
    if (!MODE_SCOPES.includes(scope)) return;
    const couldBeAdded = typeof allowsMatchFriends === 'function' ? allowsMatchFriends() : null;
    await saveAppModeSettings({ scope });
    applyModeScope();
    state.chatListScopeOverride = null;
    if (!state.appConfig.modes.includes(state.appMode) || (state.appMode === 'event' && !hasActiveEvent())) {
        state.appMode = fallbackMode();
        await saveAppModeSettings({ mode: state.appMode });
        applyProfileSchemaForMode();
    }
    applyAppModeUi();
    if (typeof renderMatchingSettings === 'function') renderMatchingSettings();
    if (typeof renderSocialProfileControls === 'function') renderSocialProfileControls();
    if (typeof renderListSwitch === 'function') renderListSwitch();
    if (typeof renderActivePeerList === 'function') renderActivePeerList();
    if (state.myProfile?.id && typeof refreshPresenceAndGrid === 'function') await refreshPresenceAndGrid();
    // Ohne "Chat & Freunde" kann mich niemand adden: das steht im Profil (allowMatchFriends). Neue Version,
    // sonst behalten Matches das alte Profil und bieten weiter "Adden" an.
    if (couldBeAdded !== null && state.myProfile?.updatedAt && allowsMatchFriends() !== couldBeAdded && typeof saveUserProfile === 'function') {
        await saveUserProfile({ quiet: true });
    }
}

// Schalter "Alle Modi anzeigen" (Einstellungen > Allgemein > Erweitert).
async function setAllModesVisible(enabled) {
    const previous = state.appModeSettings.scopeBeforeAll;
    if (enabled) {
        const current = effectiveModeScope();
        if (current !== 'all') await saveAppModeSettings({ scopeBeforeAll: current });
        await setModeScope('all');
    } else {
        await setModeScope(MODE_SCOPES.includes(previous) && previous !== 'all' ? previous : 'discovery');
    }
}

function renderModeScopeSettings() {
    const card = document.getElementById('mode-scope-settings');
    if (!card) return;
    const areas = availableModeAreas();
    card.classList.toggle('hidden', areas.length < 2);
    const scope = effectiveModeScope();
    const select = document.getElementById('mode-scope-select');
    if (select) select.value = scope;
    const toggle = document.getElementById('all-modes-toggle');
    if (toggle) toggle.checked = scope === 'all';
}

// Bereich festhalten, damit eine spaetere Vorgabe des Betreibers (CLIENT_DEFAULTS.modeScope) ihn nicht
// verschiebt: nach dem Onboarding der gewaehlte bzw. vorausgewaehlte, bei bestehenden Nutzern ohne Wahl 'all'.
async function pinModeScope(scope = effectiveModeScope()) {
    if (MODE_SCOPES.includes(state.appModeSettings?.scope)) return;
    await saveAppModeSettings({ scope });
    applyModeScope();
}

async function saveAppModeSettings(changes) {
    state.appModeSettings = { ...state.appModeSettings, ...changes };
    await putDatabaseRecord('keys', { id: APP_MODE_RECORD_ID, ...state.appModeSettings });
}

async function setAppMode(mode) {
    if (!state.appConfig.modes.includes(mode)) return;
    if (mode === 'event' && !hasActiveEvent()) {
        document.getElementById('event-code-input')?.focus();
        showToast(t('modes.enterEventCodeFirst'), 'info');
        renderAppModeSettings();
        return;
    }
    state.appMode = mode;
    state.chatListScopeOverride = null;
    // Zuletzt genutzter Modus pro Liste (fuer den Listen-Wechsel).
    await saveAppModeSettings({ mode, ...(SOCIAL_MODES.includes(mode) ? { lastSocialMode: mode } : { lastDiscoveryMode: mode }) });
    state.gridRing = 0;
    state.gridNextRing = null;
    applyProfileSchemaForMode();
    applyAppModeUi();
    renderActivePeerList();
    // Offener Freundes-Chat: im Entdecken-Modus automatisch Flirt (friends.js), also neu zeichnen.
    if (state.activeChatPeerId && typeof updateFlirtButton === 'function') {
        updateFlirtButton();
        if (typeof renderChatHistory === 'function') renderChatHistory();
    }
    await refreshPresenceAndGrid();
}

// Sozialer Bereich (Chat, Freunde): hier duerfen Chat-Bilder gespeichert werden.
function isSocialMode() {
    return state.appMode === 'chat' || state.appMode === 'friends';
}

function isGridAvailable() {
    return state.appMode !== 'chat';
}

// Was der Router zu sehen bekommt: Sichtbarkeit je Modus.
function getRegistrationScope() {
    if (state.appMode === 'friends') return { scope: 'friends' };
    if (state.appMode === 'event' && hasActiveEvent()) return { scope: 'event', eventHash: state.appModeSettings.eventHash };
    return { scope: 'public' };
}

// Im Modus "Nur Chat" ist man nie im Grid.
function isModeSilent() {
    return state.appMode === 'chat';
}

// Grid-Abfrage je Modus.
// Der Router will wissen, wer fragt: mit Nachweis-Pflicht oder wenn Entdecken nur fuer Verifizierte ist.
function gridNeedsPeerAuth() {
    if (typeof isSafetyGateActive === 'function' && isSafetyGateActive()) return true;
    return state.appMode !== 'friends' && state.appMode !== 'event' && typeof verifyConfig === 'function' && verifyConfig().gridOnly === true;
}

function buildGridQuery() {
    const query = new URLSearchParams({ geohash: state.myProfile.geohash });
    if (state.appMode === 'friends') {
        query.set('scope', 'friends');
        query.set('peerId', state.myProfile.id);
    } else if (state.appMode === 'event') {
        query.set('scope', 'event');
        query.set('eventHash', state.appModeSettings.eventHash || '');
    } else {
        query.set('ring', String(state.gridRing));
        if (state.gridSettings.liveGrid) query.set('live', '1');
    }
    // Mit Nachweis-Pflicht will der Router wissen, wer fragt (Bearer-Token dazu in fetchGridRing).
    if (gridNeedsPeerAuth() && !query.has('peerId')) query.set('peerId', state.myProfile.id);
    return query;
}

// ----- Oberflaeche -----
function applyAppModeUi() {
    if (typeof renderMenu === 'function') renderMenu();
    syncAlbumCardVisibility();
    updateChatAlbumButton();
    const gridAvailable = isGridAvailable();
    document.querySelectorAll('[data-tab-btn="grid"]').forEach(button => button.classList.toggle('hidden', !gridAvailable));
    // Snap-Seite (snap-studio.js) nur im Social-Modus.
    const snapNav = typeof snapPageAvailable === 'function' && snapPageAvailable();
    document.querySelectorAll('[data-snap-nav]').forEach(button => button.classList.toggle('hidden', !snapNav));
    const columns = 2 + Number(gridAvailable) + Number(snapNav);
    document.querySelectorAll('nav.bottom-nav').forEach(nav => {
        nav.classList.toggle('grid-cols-2', columns === 2);
        nav.classList.toggle('grid-cols-3', columns === 3);
        nav.classList.toggle('grid-cols-4', columns === 4);
    });
    if (!gridAvailable && !document.getElementById('view-grid')?.classList.contains('hidden')) switchTab('chat');
    if (!snapNav && state.snapPage) switchTab('chat');
    const title = document.getElementById('grid-title');
    if (title) {
        title.textContent = state.appMode === 'friends'
            ? t('modes.friendsNearby')
            : state.appMode === 'event'
                ? `Event: ${state.appModeSettings.eventCode || ''}`
                : t('common.nearYou');
    }
    if (typeof renderGridMore === 'function') renderGridMore();
    document.getElementById('leave-event-btn')?.classList.toggle('hidden', state.appMode !== 'event');
    renderAppModeSettings();
}

function renderModeChooser(container, onChoose) {
    if (!container) return;
    container.innerHTML = '';
    state.appConfig.modes.forEach(mode => {
        container.appendChild(renderChoiceButton(APP_MODE_INFO[mode], mode === state.appMode, () => onChoose(mode)));
    });
}

function renderAppModeSettings() {
    const card = document.getElementById('app-mode-card');
    if (!card || !state.appConfig) return;
    card.classList.toggle('hidden', state.appConfig.modes.length < 2 && !state.appConfig.modes.some(mode => mode !== 'discovery'));
    renderModeChooser(document.getElementById('app-mode-options'), setAppMode);
    document.getElementById('event-settings')?.classList.toggle('hidden', !state.appConfig.modes.includes('event'));
    const status = document.getElementById('event-status');
    if (status) {
        status.textContent = hasActiveEvent()
            ? t('modes.activeEnds', { code: state.appModeSettings.eventCode, time: formatClockTime(state.appModeSettings.eventJoinedAt + EVENT_DURATION_MS) })
            : t('common.noEventActive');
    }
    document.getElementById('invite-card')?.classList.toggle('hidden', !['chat', 'friends'].some(mode => state.appConfig.modes.includes(mode)));
    renderModeScopeSettings();
    applyModeScopeVisibility();
    if (typeof renderSafetyCard === 'function') renderSafetyCard();
}

// Erster Start: erst den Bereich waehlen (wenn der Betreiber beide erlaubt), dann ggf. den Modus darin.
const MODE_SCOPE_INFO = {
    discovery: { label: t('modes.scopeDiscovery'), icon: 'fa-location-crosshairs', description: t('modes.scopeDiscoveryDescription') },
    social: { label: t('modes.scopeSocial'), icon: 'fa-user-group', description: t('modes.scopeSocialDescription') },
    all: { label: t('modes.scopeAll'), icon: 'fa-layer-group', description: t('modes.scopeAllDescription') }
};

function renderChoiceButton(info, active, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `w-full flex items-start gap-3 text-left p-3 rounded-xl border transition ${active ? 'border-brand-500 bg-brand-500/10' : 'border-slate-800 bg-slate-950/40 hover:border-slate-600'}`;
    button.setAttribute('aria-pressed', String(active));
    const icon = document.createElement('i');
    icon.className = `fa-solid ${info.icon} text-brand-400 mt-0.5`;
    const text = document.createElement('div');
    const label = document.createElement('div');
    label.className = 'text-sm font-semibold text-slate-100';
    label.textContent = info.label;
    const description = document.createElement('div');
    description.className = 'text-xs text-slate-400';
    description.textContent = info.description;
    text.append(label, description);
    button.append(icon, text);
    button.onclick = onClick;
    return button;
}

function renderOnboardingModeChooser() {
    if (!state.appConfig) return;
    const scopeWrapper = document.getElementById('onboarding-scope');
    const scopeContainer = document.getElementById('onboarding-scope-options');
    const showScopes = availableModeAreas().length > 1;
    scopeWrapper?.classList.toggle('hidden', !showScopes);
    if (scopeContainer) {
        const current = effectiveModeScope();
        scopeContainer.replaceChildren(...MODE_SCOPES.map(scope => renderChoiceButton(MODE_SCOPE_INFO[scope], scope === current, () => {
            saveAppModeSettings({ scope }).then(() => {
                applyModeScope();
                if (!state.appConfig.modes.includes(state.appMode) || state.appMode === 'event') {
                    state.appMode = fallbackMode();
                    return saveAppModeSettings({ mode: state.appMode });
                }
                return undefined;
            }).then(() => {
                applyProfileSchemaForMode();
                renderProfileForm('onboarding-profile-form');
                applyAppModeUi();
                renderOnboardingModeChooser();
            }).catch(logBackgroundError('renderOnboardingModeChooser'));
        })));
    }
    const wrapper = document.getElementById('onboarding-mode');
    if (!wrapper) return;
    // Event braucht einen Code und wird spaeter in den Einstellungen betreten.
    const selectable = state.appConfig.modes.filter(mode => mode !== 'event');
    wrapper.classList.toggle('hidden', selectable.length < 2);
    const container = document.getElementById('onboarding-mode-options');
    const choose = mode => {
        state.appMode = mode;
        saveAppModeSettings({ mode }).catch(logBackgroundError('renderOnboardingModeChooser'));
        applyProfileSchemaForMode();
        renderProfileForm('onboarding-profile-form');
        renderOnboardingModeChooser();
    };
    renderModeChooser(container, choose);
    container?.querySelectorAll('button').forEach((button, index) => {
        if (state.appConfig.modes[index] === 'event') button.remove();
    });
}

// ----- Events -----
function normalizeEventCode(code) {
    return String(code || '').trim().toUpperCase().replace(/\s+/g, ' ').substring(0, 64);
}

async function hashEventCode(code) {
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`og-event:${code}`));
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function hasActiveEvent() {
    const settings = state.appModeSettings || {};
    return Boolean(settings.eventHash && settings.eventJoinedAt && Date.now() < settings.eventJoinedAt + EVENT_DURATION_MS);
}

async function joinEvent() {
    const input = document.getElementById('event-code-input');
    const code = normalizeEventCode(input?.value);
    if (code.length < 3) {
        showToast(t('modes.eventCodeNeedsAtLeast'), 'warning');
        return;
    }
    await saveAppModeSettings({
        eventCode: code,
        eventHash: await hashEventCode(code),
        eventJoinedAt: Date.now(),
        modeBeforeEvent: state.appMode === 'event' ? state.appModeSettings.modeBeforeEvent : state.appMode
    });
    if (input) input.value = '';
    scheduleEventExpiry();
    await setAppMode('event');
    showToast(t('modes.youAreInEvent', { code }), 'success');
}

async function leaveEvent() {
    const previous = state.appModeSettings.modeBeforeEvent;
    await saveAppModeSettings({ eventCode: null, eventHash: null, eventJoinedAt: null });
    clearTimeout(state.eventExpiryTimer);
    const next = state.appConfig.modes.includes(previous) && previous !== 'event' ? previous : fallbackMode();
    await setAppMode(next);
}

function scheduleEventExpiry() {
    clearTimeout(state.eventExpiryTimer);
    if (!hasActiveEvent()) return;
    const remaining = state.appModeSettings.eventJoinedAt + EVENT_DURATION_MS - Date.now();
    state.eventExpiryTimer = setTimeout(() => {
        showToast(t('modes.eventIsOver'), 'info');
        leaveEvent().catch(logBackgroundError('scheduleEventExpiry'));
    }, Math.min(remaining, 2147483647));
}

// ----- Einladungslinks -----
// Link: /invite#<peerId>.<fingerprint>~<modus>. Der Teil nach # geht nie an den Server. Der Modus ist der,
// in dem eingeladen wurde: der Chat landet bei beiden in dessen Liste (Grid & Event bzw. Chat & Freunde).
// Aeltere Links ohne Modus gelten weiter (Liste wie bisher).
async function keyFingerprint(jwk) {
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${jwk.crv}:${jwk.x}:${jwk.y}`));
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('').substring(0, INVITE_FINGERPRINT_LENGTH);
}

// Entdecken-Einladungen nur mit Altersnachweis ab 18: unter 18 (oder ohne verlangten Nachweis)
// oeffnet keine und verschickt keine (der Link zeigt dann auf den Chat-Bereich).
function discoveryInvitesAllowed() {
    return state.ageGroup !== 'minor' && !(state.verificationRequired || []).includes('age');
}

// Beide Bereiche an (und Entdecken-Einladungen erlaubt): man waehlt, wofuer der Link gilt; Standard
// "Chat & Freunde", unabhaengig vom gerade aktiven Modus (vorher wurde aus Entdecken heraus jede
// Einladung eine Entdecken-Einladung).
function inviteAreaChoiceAvailable() {
    return availableModeAreas().length > 1 && scopeIncludes('social') && scopeIncludes('discovery') && discoveryInvitesAllowed();
}

function chosenInviteArea() {
    return state.inviteArea === 'discovery' ? 'discovery' : 'social';
}

// Modus fuer einen Bereich im Link: der aktive, wenn er dazu gehoert, sonst der erste erlaubte (ohne Event).
function inviteModeForArea(area) {
    if (MODE_SCOPE_MODES[area].includes(state.appMode) && state.appMode !== 'event') return state.appMode;
    return MODE_SCOPE_MODES[area].find(mode => mode !== 'event' && (state.appConfig.routerModes || state.appConfig.modes || []).includes(mode)) || null;
}

async function setInviteArea(area) {
    if (!['social', 'discovery'].includes(area)) return;
    state.inviteArea = area;
    await renderInviteCard();
}

function inviteLinkMode() {
    if (!APP_MODE_INFO[state.appMode]) return null;
    if (inviteAreaChoiceAvailable()) return inviteModeForArea(chosenInviteArea());
    if (!MODE_SCOPE_MODES.discovery.includes(state.appMode) || discoveryInvitesAllowed()) return state.appMode;
    return MODE_SCOPE_MODES.social.find(mode => state.appConfig.routerModes.includes(mode)) || null;
}

async function getMyInviteLink() {
    const fingerprint = await keyFingerprint(state.myKeys.jwkEcdsaPublic);
    const linkMode = inviteLinkMode();
    const mode = linkMode ? `~${linkMode}` : '';
    return `${window.location.origin}/invite#${encodeURIComponent(state.myProfile.id)}.${fingerprint}${mode}`;
}

async function renderInviteCard() {
    const output = document.getElementById('invite-link-output');
    const qr = document.getElementById('invite-qr');
    if (!output || !state.myKeys) return;
    const chooser = document.getElementById('invite-area-chooser');
    chooser?.classList.toggle('hidden', !inviteAreaChoiceAvailable());
    chooser?.querySelectorAll('[data-invite-area]').forEach(button => {
        const active = button.dataset.inviteArea === chosenInviteArea();
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
    });
    const link = await getMyInviteLink();
    output.value = link;
    if (qr && typeof qrcode === 'function') {
        const code = qrcode(0, 'M');
        code.addData(link);
        code.make();
        qr.src = code.createDataURL(5, 2);
        qr.classList.remove('hidden');
    }
}

async function copyInviteLink() {
    try {
        await navigator.clipboard.writeText(await getMyInviteLink());
        showToast(t('modes.inviteLinkCopied'), 'success');
    } catch {
        showToast(t('common.copyingIsNotPossible'), 'error');
    }
}

async function shareInviteLink() {
    const url = await getMyInviteLink();
    if (navigator.share) {
        navigator.share({ title: 'OpenGrid', text: 'Schreib mir auf OpenGrid', url }).catch(logBackgroundError('shareInviteLink'));
    } else {
        await copyInviteLink();
    }
}

function parseInvite(fragment) {
    const [value, modePart] = decodeURIComponent(String(fragment || '').replace(/^#/, '')).split('~');
    const mode = APP_MODE_INFO[modePart] ? modePart : null;
    const separator = value.lastIndexOf('.');
    if (separator <= 0) return null;
    const peerId = value.substring(0, separator);
    const fingerprint = value.substring(separator + 1).toLowerCase();
    if (!peerId || peerId.length > 200 || !new RegExp(`^[0-9a-f]{${INVITE_FINGERPRINT_LENGTH}}$`).test(fingerprint)) return null;
    return { peerId, fingerprint, mode };
}

// Bereich (und passender Modus) fuer eine Einladung: null, wenn der Bereich hier ausgeschaltet ist (eigene
// Bereichswahl oder Betreiber). Event-Einladungen landen in "Grid & Event", aber im Entdecken-Modus
// (der Event-Code fehlt hier).
function inviteTarget(mode) {
    if (!mode) return { area: null, mode: null };
    const area = MODE_SCOPE_MODES.discovery.includes(mode) ? 'discovery' : 'social';
    if (!availableModeAreas().includes(area) || !scopeIncludes(area)) return null;
    const usable = candidate => state.appConfig.modes.includes(candidate) && candidate !== 'event';
    const target = usable(mode) ? mode : MODE_SCOPE_MODES[area].find(usable) || null;
    return { area, mode: target };
}

// Einladung annehmen: Kontakt anlegen und den erwarteten Schluessel merken.
async function acceptInvite(fragment) {
    const invite = parseInvite(fragment);
    if (!invite) {
        showToast(t('modes.inviteLinkIsInvalid'), 'error');
        return;
    }
    if (invite.peerId === state.myProfile.id) {
        showToast(t('modes.thisIsYourOwnInvite'), 'info');
        return;
    }
    const target = inviteTarget(invite.mode);
    if (!target) {
        // Bereich ausgeschaltet: nichts oeffnen, nur sagen, warum.
        showToast(t('modes.inviteModeDisabled', { mode: APP_MODE_INFO[invite.mode].label }), 'warning');
        return;
    }
    if (target.area === 'discovery' && !discoveryInvitesAllowed()) {
        showToast(t('modes.inviteDiscoveryNeedsAdult'), 'warning');
        return;
    }
    const known = await getPeerIdentity(invite.peerId).catch(() => null);
    if (known?.profileSigningKey && await keyFingerprint(known.profileSigningKey) !== invite.fingerprint) {
        showToast(t('modes.warningThisContactsKeyDoes'), 'error');
        return;
    }
    await putDatabaseRecord('keys', { id: `invite-expect:${invite.peerId}`, fingerprint: invite.fingerprint });
    if (target.area) {
        // Kein erzwungener Moduswechsel: der Chat oeffnet in der Liste des Bereichs (wie der Listen-Wechsel).
        state.chatListScopeOverride = target.area === modeChatScope() ? null : target.area;
        await ensureChatScope(invite.peerId, target.area);
    }
    rememberChatPeer(invite.peerId);
    await openChatWithPeer(invite.peerId);
    showToast(t('modes.contactAddedConnectionIsVerified'), 'success');
}

// Wird beim ersten KEY_HELLO aufgerufen: false = Schluessel passt nicht zur Einladung.
async function verifyInvitedPeerKey(peerId, profileSigningKey) {
    const expected = await databaseRequest('keys', 'readonly', store => store.get(`invite-expect:${peerId}`)).catch(() => null);
    if (!expected) return true;
    const matches = await keyFingerprint(profileSigningKey) === expected.fingerprint;
    if (matches) {
        await deleteDatabaseRecord('keys', `invite-expect:${peerId}`);
        showToast(t('modes.contactVerified'), 'success');
    }
    return matches;
}

// Nach dem Start: Einladung erst annehmen, wenn das Signaling steht (sonst kein P2P-Aufbau).
async function acceptPendingInvite() {
    const fragment = state.pendingInvite;
    state.pendingInvite = null;
    const startedAt = Date.now();
    while (state.ws?.readyState !== WebSocket.OPEN && Date.now() - startedAt < 10000) {
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    await acceptInvite(fragment);
}
