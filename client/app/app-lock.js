// ================= APP-SPERRE: PIN UND BIOMETRIE (T38, Nutzer 2026-12-01) =================
// Sperrt die Oberflaeche beim Start und nach einer einstellbaren Zeit im Hintergrund. Entsperren mit PIN (4-8 Ziffern,
// gespeichert nur als PBKDF2-Hash mit Salt) oder Biometrie: in der Android-App ueber BiometricPrompt (Bruecke
// `biometric`), im Browser ueber einen Geraete-Passkey (WebAuthn, Fingerabdruck/Gesicht des Geraets, nur lokal
// geprueft). Fehlversuche: nach 5 falschen wartet man 30 s, danach jeweils doppelt so lange (hoechstens 15 min).
// Hinweis: eine Sperre der Oberflaeche. Die Daten sind ohnehin mit dem Speicherschluessel des Geraets verschluesselt;
// die PIN verschluesselt sie nicht zusaetzlich. Der Hintergrund-Kern (APP_ROLE core) wird nie gesperrt.
const APP_LOCK_RECORD_ID = 'app-lock';
const APP_LOCK_FAILS_RECORD_ID = 'app-lock-fails';
const APP_LOCK_ITERATIONS = 200000;
const APP_LOCK_PIN_PATTERN = /^\d{4,8}$/;
const APP_LOCK_DELAYS = { now: 0, '1m': 60000, '5m': 5 * 60000, '15m': 15 * 60000 };
const APP_LOCK_FREE_ATTEMPTS = 5;
const APP_LOCK_FIRST_WAIT_MS = 30000;
const APP_LOCK_MAX_WAIT_MS = 15 * 60000;
const appLock = { config: null, locked: false, entry: '', hiddenAt: null, fails: { count: 0, until: 0 }, waitTimer: null };
// Entsperrt in dieser Sitzung (Nutzer 2026-12-01: Neuladen soll nicht erneut sperren). sessionStorage ueberlebt das
// Neuladen derselben Seite, nicht das Schliessen der App/des Tabs. Dazu, seit wann die Seite unsichtbar ist.
const APP_LOCK_SESSION_KEY = 'opengrid-app-unlocked';
const APP_LOCK_HIDDEN_KEY = 'opengrid-app-hidden-at';

function sessionValue(key) {
    try {
        return window.sessionStorage.getItem(key);
    } catch {
        return null;
    }
}

function setSessionValue(key, value) {
    try {
        if (value === null) window.sessionStorage.removeItem(key);
        else window.sessionStorage.setItem(key, String(value));
    } catch {
        // Ohne sessionStorage sperrt jeder Start.
    }
}

// Beim Start sperren? Nicht, wenn in dieser Sitzung schon entsperrt und seitdem nicht laenger als die eingestellte
// Zeit im Hintergrund (Neuladen, Seitenwechsel ohne Verlassen der App).
function appLockNeededAtStart(now = Date.now()) {
    if (sessionValue(APP_LOCK_SESSION_KEY) !== '1') return true;
    const hiddenAt = Number(sessionValue(APP_LOCK_HIDDEN_KEY)) || 0;
    if (!hiddenAt) return false;
    return now - hiddenAt >= (APP_LOCK_DELAYS[appLock.config?.delay] ?? 0);
}

function appLockEnabled() {
    return Boolean(appLock.config?.hash) && APP_ROLE !== 'core';
}

async function hashAppLockPin(pin, saltBase64, iterations = APP_LOCK_ITERATIONS) {
    const material = await window.crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await window.crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: base64ToBytes(saltBase64), iterations }, material, 256);
    return bytesToBase64(new Uint8Array(bits));
}

// Gleich lange Strings zeichenweise vergleichen (kein frueher Abbruch).
function sameAppLockHash(left, right) {
    if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
    let difference = 0;
    for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
    return difference === 0;
}

// Wartezeit nach Fehlversuchen: die ersten 5 frei, dann 30 s, 60 s, 120 s ... hoechstens 15 min.
function appLockWaitMs(failCount) {
    if (failCount < APP_LOCK_FREE_ATTEMPTS) return 0;
    return Math.min(APP_LOCK_MAX_WAIT_MS, APP_LOCK_FIRST_WAIT_MS * 2 ** (failCount - APP_LOCK_FREE_ATTEMPTS));
}

async function loadAppLock() {
    const record = await databaseRequest('keys', 'readonly', store => store.get(APP_LOCK_RECORD_ID)).catch(() => null);
    appLock.config = record?.hash ? record : null;
    const fails = await databaseRequest('keys', 'readonly', store => store.get(APP_LOCK_FAILS_RECORD_ID)).catch(() => null);
    appLock.fails = { count: Number(fails?.count) || 0, until: Number(fails?.until) || 0 };
    renderAppLockSettings();
    if (appLockEnabled() && appLockNeededAtStart()) lockApp();
    setSessionValue(APP_LOCK_HIDDEN_KEY, null);
}

async function saveAppLock(config) {
    appLock.config = config;
    if (config) await putDatabaseRecord('keys', { id: APP_LOCK_RECORD_ID, ...config });
    else await deleteDatabaseRecord('keys', APP_LOCK_RECORD_ID).catch(() => {});
    renderAppLockSettings();
}

async function saveAppLockFails() {
    await putDatabaseRecord('keys', { id: APP_LOCK_FAILS_RECORD_ID, ...appLock.fails }).catch(() => {});
}

// ----- Sperren / Entsperren -----
function lockApp() {
    if (!appLockEnabled()) return;
    appLock.locked = true;
    appLock.entry = '';
    setSessionValue(APP_LOCK_SESSION_KEY, null);
    document.body.classList.add('app-locked');
    document.getElementById('app-lock-screen')?.classList.remove('hidden');
    renderAppLockScreen();
    // Biometrie gleich anbieten (wie bei Messenger-Apps), PIN bleibt darunter.
    if (appLock.config.biometric) setTimeout(() => unlockWithBiometric().catch(() => {}), 300);
}

function unlockApp() {
    appLock.locked = false;
    appLock.entry = '';
    setSessionValue(APP_LOCK_SESSION_KEY, '1');
    appLock.fails = { count: 0, until: 0 };
    saveAppLockFails();
    document.body.classList.remove('app-locked');
    document.getElementById('app-lock-screen')?.classList.add('hidden');
}

// Sichtbarkeit (Browser: visibilitychange; App: Ereignis appVisibility aus native.js).
function appLockVisibilityChanged(visible, now = Date.now()) {
    if (!appLockEnabled()) return;
    if (!visible) {
        appLock.hiddenAt = appLock.hiddenAt || now;
        // Fuer ein Neuladen waehrend der Pause (das Neuladen selbst macht die Seite kurz unsichtbar: zaehlt nur ueber der Zeit).
        if (!sessionValue(APP_LOCK_HIDDEN_KEY)) setSessionValue(APP_LOCK_HIDDEN_KEY, appLock.hiddenAt);
        // "Sofort": schon beim Verlassen sperren, damit der App-Wechsler nichts zeigt.
        if (appLock.config.delay === 'now') lockApp();
        return;
    }
    const hiddenAt = appLock.hiddenAt;
    appLock.hiddenAt = null;
    setSessionValue(APP_LOCK_HIDDEN_KEY, null);
    if (!appLock.locked && hiddenAt && now - hiddenAt >= (APP_LOCK_DELAYS[appLock.config.delay] ?? 0)) lockApp();
}

// Neuladen/Verlassen der Seite macht sie kurz unsichtbar: das ist kein Verlassen der App (sonst sperrt jedes Neuladen).
let appLockUnloading = false;
window.addEventListener('pagehide', () => { appLockUnloading = true; });
window.addEventListener('beforeunload', () => { appLockUnloading = true; });
document.addEventListener('visibilitychange', () => {
    if (appLockUnloading) return;
    appLockVisibilityChanged(document.visibilityState === 'visible');
});

function renderAppLockScreen() {
    const dots = document.getElementById('app-lock-dots');
    if (dots) dots.textContent = '•'.repeat(appLock.entry.length) || ' ';
    const message = document.getElementById('app-lock-message');
    const wait = Math.max(0, appLock.fails.until - Date.now());
    if (message) {
        message.textContent = wait ? t('appLock.wait', { seconds: Math.ceil(wait / 1000) })
            : appLock.fails.count ? t('appLock.wrong') : '';
    }
    document.getElementById('app-lock-keypad')?.classList.toggle('is-waiting', wait > 0);
    document.getElementById('app-lock-biometric')?.classList.toggle('hidden', !appLock.config?.biometric);
    clearTimeout(appLock.waitTimer);
    if (wait) appLock.waitTimer = setTimeout(renderAppLockScreen, Math.min(1000, wait));
}

async function appLockDigit(digit) {
    if (!appLock.locked || Date.now() < appLock.fails.until) return;
    if (digit === 'back') {
        appLock.entry = appLock.entry.slice(0, -1);
    } else if (/^\d$/.test(String(digit)) && appLock.entry.length < 8) {
        appLock.entry += String(digit);
    }
    renderAppLockScreen();
    if (APP_LOCK_PIN_PATTERN.test(appLock.entry) && appLock.entry.length >= (appLock.config.length || 4)) await tryAppLockPin(appLock.entry);
}

async function tryAppLockPin(pin) {
    const hash = await hashAppLockPin(pin, appLock.config.salt, appLock.config.iterations);
    if (sameAppLockHash(hash, appLock.config.hash)) {
        unlockApp();
        return true;
    }
    appLock.entry = '';
    appLock.fails.count += 1;
    const wait = appLockWaitMs(appLock.fails.count);
    appLock.fails.until = wait ? Date.now() + wait : 0;
    await saveAppLockFails();
    if (typeof hapticTick === 'function') hapticTick(40);
    renderAppLockScreen();
    return false;
}

// ----- Biometrie -----
async function biometricAvailable() {
    if (typeof isNativeApp === 'function' && isNativeApp() && nativeBridge.capabilities?.biometric === true) {
        const result = await nativeCall('biometric', { action: 'available' }).catch(() => null);
        return result?.available === true;
    }
    return Boolean(window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable
        && await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false));
}

// Browser: Geraete-Passkey nur fuer die Sperre (rp = dieser Router, nur lokal geprueft).
async function createLockPasskey() {
    const credential = await navigator.credentials.create({
        publicKey: {
            rp: { name: 'OpenGrid' },
            user: { id: window.crypto.getRandomValues(new Uint8Array(16)), name: 'opengrid-app-lock', displayName: t('appLock.passkeyName') },
            challenge: window.crypto.getRandomValues(new Uint8Array(32)),
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
            timeout: 60000
        }
    });
    return credential ? bytesToBase64(new Uint8Array(credential.rawId)) : null;
}

async function verifyBiometric() {
    if (typeof isNativeApp === 'function' && isNativeApp() && nativeBridge.capabilities?.biometric === true) {
        const result = await nativeCall('biometric', { action: 'authenticate', title: t('appLock.biometricTitle'), cancel: t('appLock.usePin') }, 120000).catch(() => null);
        return result?.ok === true;
    }
    if (!appLock.config?.passkeyId) return false;
    const assertion = await navigator.credentials.get({
        publicKey: {
            challenge: window.crypto.getRandomValues(new Uint8Array(32)),
            allowCredentials: [{ type: 'public-key', id: base64ToBytes(appLock.config.passkeyId) }],
            userVerification: 'required',
            timeout: 60000
        }
    }).catch(() => null);
    return Boolean(assertion);
}

async function unlockWithBiometric() {
    if (!appLock.locked || !appLock.config?.biometric) return false;
    if (await verifyBiometric()) {
        unlockApp();
        return true;
    }
    return false;
}

// ----- Einstellungen -----
function renderAppLockSettings() {
    const enabled = appLockEnabled();
    const toggle = document.getElementById('app-lock-toggle');
    if (toggle) toggle.checked = enabled;
    document.getElementById('app-lock-options')?.classList.toggle('hidden', !enabled);
    const delay = document.getElementById('app-lock-delay');
    if (delay && enabled) delay.value = appLock.config.delay || 'now';
    const biometric = document.getElementById('app-lock-biometric-toggle');
    if (biometric) biometric.checked = Boolean(appLock.config?.biometric);
    biometricAvailable().then(available => {
        document.getElementById('app-lock-biometric-row')?.classList.toggle('hidden', !enabled || !available);
    }).catch(() => {});
}

// PIN-Fenster: einmal (aktuelle PIN) oder zweimal (neue PIN); liefert die PIN oder null.
function askAppLockPin({ title, repeat = false }) {
    return new Promise(resolve => {
        const content = openMediaModal(title);
        let settled = false;
        const finish = value => {
            if (settled) return;
            settled = true;
            resolve(value);
        };
        state.mediaModalCleanup = () => finish(null);
        const form = document.createElement('form');
        form.id = 'app-lock-pin-form';
        form.className = 'space-y-3';
        const field = (id, label) => {
            const input = document.createElement('input');
            input.id = id;
            input.type = 'password';
            input.inputMode = 'numeric';
            input.autocomplete = 'off';
            input.maxLength = 8;
            input.placeholder = label;
            input.setAttribute('aria-label', label);
            input.className = 'setting-input w-full text-center tracking-widest';
            return input;
        };
        const first = field('app-lock-pin-input', repeat ? t('appLock.newPin') : t('appLock.currentPin'));
        const second = repeat ? field('app-lock-pin-repeat', t('appLock.repeatPin')) : null;
        const error = document.createElement('p');
        error.className = 'hidden text-xs text-red-300';
        error.id = 'app-lock-pin-error';
        const save = document.createElement('button');
        save.type = 'submit';
        save.id = 'app-lock-pin-ok';
        save.className = 'btn-primary w-full';
        save.textContent = repeat ? t('appLock.save') : t('appLock.confirm');
        form.append(first, ...(second ? [second] : []));
        if (repeat) {
            const note = document.createElement('p');
            note.className = 'text-xs text-slate-400';
            note.textContent = t('appLock.setNote');
            form.appendChild(note);
        }
        form.append(error, save);
        form.onsubmit = event => {
            event.preventDefault();
            const problem = !APP_LOCK_PIN_PATTERN.test(first.value) ? t('appLock.pinFormat')
                : second && first.value !== second.value ? t('appLock.pinsDiffer') : '';
            error.textContent = problem;
            error.classList.toggle('hidden', !problem);
            if (problem) return;
            finish(first.value);
            state.mediaModalCleanup = null;
            closeMediaModal();
        };
        content.appendChild(form);
        setTimeout(() => first.focus(), 50);
    });
}

function askNewAppLockPin() {
    return askAppLockPin({ title: t('appLock.setTitle'), repeat: true });
}

async function enableAppLockWithPin(pin, previous = null) {
    const salt = bytesToBase64(window.crypto.getRandomValues(new Uint8Array(16)));
    await saveAppLock({
        hash: await hashAppLockPin(pin, salt),
        salt,
        iterations: APP_LOCK_ITERATIONS,
        length: pin.length,
        delay: previous?.delay || 'now',
        biometric: previous?.biometric === true,
        ...(previous?.passkeyId ? { passkeyId: previous.passkeyId } : {})
    });
}

async function toggleAppLock(enabled) {
    if (enabled) {
        const pin = await askNewAppLockPin();
        if (!pin) {
            renderAppLockSettings();
            return;
        }
        await enableAppLockWithPin(pin);
        showToast(t('appLock.enabled'), 'success');
        return;
    }
    // Ausschalten nur mit der PIN (sonst koennte jeder die Sperre am offenen Geraet abschalten).
    if (!await confirmCurrentAppLockPin()) {
        renderAppLockSettings();
        return;
    }
    await saveAppLock(null);
    showToast(t('appLock.disabled'), 'info');
}

async function changeAppLockPin() {
    if (!appLockEnabled() || !await confirmCurrentAppLockPin()) return;
    const pin = await askNewAppLockPin();
    if (!pin) return;
    await enableAppLockWithPin(pin, appLock.config);
    showToast(t('appLock.changed'), 'success');
}

async function confirmCurrentAppLockPin() {
    const pin = await askAppLockPin({ title: t('appLock.currentPinTitle') });
    if (!pin) return false;
    const ok = sameAppLockHash(await hashAppLockPin(pin, appLock.config.salt, appLock.config.iterations), appLock.config.hash);
    if (!ok) showToast(t('appLock.wrong'), 'error');
    return ok;
}

async function updateAppLockDelay(value) {
    if (!appLockEnabled() || !Object.hasOwn(APP_LOCK_DELAYS, value)) return;
    await saveAppLock({ ...appLock.config, delay: value });
}

async function toggleAppLockBiometric(enabled) {
    if (!appLockEnabled()) return;
    if (!enabled) {
        await saveAppLock({ ...appLock.config, biometric: false });
        return;
    }
    const native = typeof isNativeApp === 'function' && isNativeApp() && nativeBridge.capabilities?.biometric === true;
    let passkeyId = appLock.config.passkeyId || null;
    try {
        if (!native && !passkeyId) passkeyId = await createLockPasskey();
        // Einmal bestaetigen lassen, dass es funktioniert.
        const ok = native ? await verifyBiometric() : Boolean(passkeyId);
        if (!ok) throw new Error('not confirmed');
    } catch (error) {
        logDebug(`Biometric setup failed: ${error.message}`);
        showToast(t('appLock.biometricFailed'), 'error');
        renderAppLockSettings();
        return;
    }
    await saveAppLock({ ...appLock.config, biometric: true, ...(passkeyId ? { passkeyId } : {}) });
}
