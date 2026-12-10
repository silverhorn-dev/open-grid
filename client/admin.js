// ================= ADMIN-PANEL (Board T25, server/admin.js) =================
// Eigene Seite /admin. Login per Passkey (WebAuthn); der erste Passkey entsteht ueber den einmaligen
// Setup-Link aus dem Server-Log (#setup=<token>). Auslastung als kleine Liniendiagramme, eins je Wert
// (keine zweite Achse), mit Fadenkreuz beim Zeigen, Warnungen mit Symbol + Text und einer Tabellenansicht.
const ADMIN_REFRESH_MS = 10000;
const adminState = { tab: 'load', range: '1h', series: null, timer: null, setupToken: null, reportStatus: 'open', gifStatus: 'pending' };

// ----- Hilfen -----
async function adminApi(path, { method = 'GET', body } = {}) {
    const response = await fetch(`/api/admin/${path}`, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'x-opengrid-admin': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.reason || data.error || `HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
    return data;
}

const fromBase64Url = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')), char => char.charCodeAt(0)).buffer;
const toBase64Url = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function creationOptions(options) {
    return {
        ...options,
        challenge: fromBase64Url(options.challenge),
        user: { ...options.user, id: fromBase64Url(options.user.id) },
        excludeCredentials: (options.excludeCredentials || []).map(entry => ({ ...entry, id: fromBase64Url(entry.id) }))
    };
}

function requestOptions(options) {
    return {
        ...options,
        challenge: fromBase64Url(options.challenge),
        allowCredentials: (options.allowCredentials || []).map(entry => ({ ...entry, id: fromBase64Url(entry.id) }))
    };
}

function credentialJson(credential) {
    const response = credential.response;
    const json = {
        id: credential.id,
        rawId: toBase64Url(credential.rawId),
        type: credential.type,
        authenticatorAttachment: credential.authenticatorAttachment || undefined,
        clientExtensionResults: credential.getClientExtensionResults?.() || {},
        response: { clientDataJSON: toBase64Url(response.clientDataJSON) }
    };
    if (response.attestationObject) {
        json.response.attestationObject = toBase64Url(response.attestationObject);
        json.response.transports = response.getTransports?.() || [];
    } else {
        json.response.authenticatorData = toBase64Url(response.authenticatorData);
        json.response.signature = toBase64Url(response.signature);
        if (response.userHandle) json.response.userHandle = toBase64Url(response.userHandle);
    }
    return json;
}

function showOnly(id) {
    for (const section of ['admin-login', 'admin-panel']) document.getElementById(section)?.classList.toggle('hidden', section !== id);
    document.getElementById('admin-logout')?.classList.toggle('hidden', id !== 'admin-panel');
}

function loginError(message) {
    const element = document.getElementById('admin-login-error');
    if (!element) return;
    element.textContent = message || '';
    element.classList.toggle('hidden', !message);
}

// ----- Anmelden / ersten Passkey anlegen -----
async function adminStart() {
    const hash = new URLSearchParams(location.hash.slice(1));
    adminState.setupToken = hash.get('setup');
    if (adminState.setupToken) history.replaceState(null, '', location.pathname);
    let session = { loggedIn: false, setupPending: false };
    try {
        session = await adminApi('session');
    } catch (error) {
        loginError(error.message);
    }
    if (session.loggedIn) return openPanel();
    const setupMode = Boolean(adminState.setupToken && session.setupPending);
    document.getElementById('admin-login-title').textContent = setupMode ? t('admin.setupTitle') : t('admin.loginTitle');
    document.getElementById('admin-login-text').textContent = setupMode ? t('admin.setupText') : (session.setupPending ? t('admin.setupPending') : t('admin.loginText'));
    document.getElementById('admin-passkey-name').classList.toggle('hidden', !setupMode);
    document.getElementById('admin-login-btn').textContent = setupMode ? t('admin.setupButton') : t('admin.loginButton');
    document.getElementById('admin-login-btn').dataset.mode = setupMode ? 'setup' : 'login';
    showOnly('admin-login');
}

async function adminLogin() {
    loginError('');
    if (!window.PublicKeyCredential) return loginError(t('admin.noPasskeySupport'));
    const mode = document.getElementById('admin-login-btn').dataset.mode;
    try {
        if (mode === 'setup') {
            await registerPasskey({ setupToken: adminState.setupToken, name: document.getElementById('admin-passkey-name').value });
            adminState.setupToken = null;
        } else {
            const options = await adminApi('login/options', { method: 'POST', body: {} });
            const credential = await navigator.credentials.get({ publicKey: requestOptions(options) });
            await adminApi('login', { method: 'POST', body: { challenge: options.challenge, response: credentialJson(credential) } });
        }
        await openPanel();
    } catch (error) {
        loginError(error.name === 'NotAllowedError' ? t('admin.passkeyCancelled') : t('admin.loginFailed', { reason: error.message }));
    }
}

async function registerPasskey({ setupToken, name }) {
    const options = await adminApi('passkeys/options', { method: 'POST', body: setupToken ? { setupToken } : {} });
    const credential = await navigator.credentials.create({ publicKey: creationOptions(options) });
    await adminApi('passkeys', { method: 'POST', body: { challenge: options.challenge, response: credentialJson(credential), name } });
}

async function adminLogout() {
    await adminApi('logout', { method: 'POST', body: {} }).catch(() => {});
    clearInterval(adminState.timer);
    location.reload();
}

// ----- Panel -----
async function openPanel() {
    showOnly('admin-panel');
    selectTab(adminState.tab);
    clearInterval(adminState.timer);
    adminState.timer = setInterval(() => {
        if (document.visibilityState === 'visible') refreshTab().catch(() => {});
    }, ADMIN_REFRESH_MS);
}

function selectTab(tab) {
    adminState.tab = tab;
    document.querySelectorAll('[data-admin-tab]').forEach(button => {
        const active = button.dataset.adminTab === tab;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-admin-view]').forEach(view => view.classList.toggle('hidden', view.dataset.adminView !== tab));
    refreshTab().catch(handlePanelError);
}

function handlePanelError(error) {
    if (error.status === 401) return adminStart();
    const alerts = document.getElementById('admin-alerts');
    if (alerts) alerts.textContent = t('admin.loadFailed', { reason: error.message });
}

async function refreshTab() {
    if (adminState.tab === 'load') return refreshLoad();
    if (adminState.tab === 'status') return refreshStatus();
    if (adminState.tab === 'passkeys') return refreshPasskeys();
    if (adminState.tab === 'settings') return refreshSettings();
    if (adminState.tab === 'bans') return refreshBans();
    if (adminState.tab === 'reports') return refreshReports();
    if (adminState.tab === 'gifs') return refreshGifs();
    if (adminState.tab === 'stickers') return refreshStickers();
    if (adminState.tab === 'profile') return refreshSchema();
    if (adminState.tab === 'queue') return refreshQueue();
}

// ----- Auslastung -----
const MB = 1024 * 1024;
const GB = 1024 * MB;
const formatBytes = value => value == null ? '–' : value === 0 ? '0' : value >= GB ? `${formatNumber(value / GB, 1)} GB` : value >= MB ? `${formatNumber(value / MB)} MB` : `${formatNumber(value / 1024)} KB`;
const formatNumber = (value, digits = 0) => value == null ? '–' : Number(value).toLocaleString(i18nLocale(), { maximumFractionDigits: digits, minimumFractionDigits: digits });

// status(value) -> null | 'warning' | 'critical'. Grenzen bewusst grob; das Panel soll aufmerksam machen, nicht alarmieren.
const ADMIN_METRICS = [
    { key: 'cpu', label: () => t('admin.metricCpu'), format: value => `${formatNumber(value, 1)} %`, status: value => value >= 85 ? 'critical' : value >= 60 ? 'warning' : null, max: 100 },
    { key: 'systemMemory', label: () => t('admin.metricSystemMemory'), format: value => `${formatNumber(value, 1)} %`, status: value => value >= 92 ? 'critical' : value >= 80 ? 'warning' : null, max: 100 },
    { key: 'memory', bytes: true, label: () => t('admin.metricMemory'), format: formatBytes },
    // Aufteilung (server/metrics.js): "eigen" zaehlt, "Dateien" gibt das System bei Bedarf frei.
    { key: 'memoryAnon', bytes: true, label: () => t('admin.metricMemoryAnon'), format: formatBytes },
    { key: 'memoryFile', bytes: true, label: () => t('admin.metricMemoryFile'), format: formatBytes },
    { key: 'heapUsed', bytes: true, label: () => t('admin.metricHeap'), format: formatBytes },
    { key: 'memoryExternal', bytes: true, label: () => t('admin.metricExternal'), format: formatBytes },
    { key: 'eventLoopMs', label: () => t('admin.metricEventLoop'), format: value => `${formatNumber(value, 1)} ms`, status: value => value >= 500 ? 'critical' : value >= 100 ? 'warning' : null },
    { key: 'peersOnline', integer: true, label: () => t('admin.metricPeersOnline'), format: value => formatNumber(value) },
    { key: 'sockets', integer: true, label: () => t('admin.metricSockets'), format: value => formatNumber(value) },
    { key: 'requestsPerSecond', label: () => t('admin.metricRequests'), format: value => `${formatNumber(value, 2)}/s` },
    { key: 'errorsPerSecond', label: () => t('admin.metricErrors'), format: value => `${formatNumber(value, 2)}/s`, status: value => value >= 1 ? 'critical' : value > 0 ? 'warning' : null },
    { key: 'responseMs', label: () => t('admin.metricResponse'), format: value => `${formatNumber(value, 1)} ms`, status: value => value >= 1000 ? 'critical' : value >= 300 ? 'warning' : null },
    { key: 'queueMessages', integer: true, label: () => t('admin.metricQueue'), format: value => formatNumber(value) },
    { key: 'diskFreeBytes', bytes: true, label: () => t('admin.metricDiskFree'), format: formatBytes, status: value => value == null ? null : value < GB ? 'critical' : value < 5 * GB ? 'warning' : null },
    { key: 'databaseBytes', bytes: true, label: () => t('admin.metricDatabase'), format: formatBytes }
];
const STATUS_ICONS = { warning: 'fa-triangle-exclamation', critical: 'fa-circle-exclamation' };

// Waechst der eigene Speicher ueber Stunden stetig, ist das ein Hinweis auf ein Leck. Lineare Regression
// ueber die Minutenwerte (24 h); erst ab 6 h Daten und mehr als MEMORY_TREND_WARN_MB pro Stunde.
const MEMORY_TREND_MIN_HOURS = 6;
const MEMORY_TREND_WARN_MB = 2;
function memoryTrend(points, key = 'memoryAnon') {
    const samples = points.filter(point => typeof point[key] === 'number' && typeof point.at === 'number');
    if (samples.length < 10) return null;
    const hours = (samples.at(-1).at - samples[0].at) / 3_600_000;
    if (hours < MEMORY_TREND_MIN_HOURS) return null;
    const xs = samples.map(point => (point.at - samples[0].at) / 3_600_000);
    const ys = samples.map(point => point[key] / MB);
    const meanX = xs.reduce((sum, x) => sum + x, 0) / xs.length;
    const meanY = ys.reduce((sum, y) => sum + y, 0) / ys.length;
    const numerator = xs.reduce((sum, x, index) => sum + (x - meanX) * (ys[index] - meanY), 0);
    const denominator = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
    if (!denominator) return null;
    return { mbPerHour: numerator / denominator, hours };
}

function memoryTrendAlert(points) {
    const trend = memoryTrend(points);
    if (!trend || trend.mbPerHour <= MEMORY_TREND_WARN_MB) return null;
    const item = document.createElement('p');
    item.className = 'admin-alert is-warning';
    const icon = document.createElement('i');
    icon.className = `fa-solid ${STATUS_ICONS.warning}`;
    icon.setAttribute('aria-hidden', 'true');
    item.append(icon, ` ${t('admin.memoryGrowing', { rate: formatNumber(trend.mbPerHour, 1), hours: formatNumber(trend.hours) })}`);
    return item;
}

async function refreshLoad() {
    adminState.series = await adminApi(`metrics?range=${adminState.range}`);
    renderLoad();
}

function renderLoad() {
    const points = adminState.series?.points || [];
    const latest = points.at(-1) || {};
    const charts = document.getElementById('admin-charts');
    const alerts = document.getElementById('admin-alerts');
    const table = document.getElementById('admin-load-table');
    if (!charts || !alerts || !table) return;
    document.getElementById('admin-load-updated').textContent = points.length
        ? t('admin.updatedAt', { time: new Date(latest.at).toLocaleTimeString(i18nLocale()) })
        : t('admin.noData');

    alerts.replaceChildren(...ADMIN_METRICS.map(metric => ({ metric, level: metric.status?.(latest[metric.key]) }))
        .filter(entry => entry.level)
        .map(({ metric, level }) => {
            const item = document.createElement('p');
            item.className = `admin-alert is-${level}`;
            const icon = document.createElement('i');
            icon.className = `fa-solid ${STATUS_ICONS[level]}`;
            icon.setAttribute('aria-hidden', 'true');
            item.append(icon, ` ${level === 'critical' ? t('admin.critical') : t('admin.warning')}: ${metric.label()} ${metric.format(latest[metric.key])}`);
            return item;
        }));
    // Trend nur ueber 24 h aussagekraeftig.
    const trendAlert = adminState.range === '24h' ? memoryTrendAlert(points) : null;
    if (trendAlert) alerts.append(trendAlert);

    const cards = ADMIN_METRICS.map(metric => chartCard(metric, points));
    charts.replaceChildren(...cards);
    cards.forEach((card, index) => card.append(chartSvg(ADMIN_METRICS[index], points, Math.max(200, card.clientWidth - 24))));
    table.replaceChildren(...ADMIN_METRICS.map(metric => {
        const values = points.map(point => point[metric.key]).filter(value => typeof value === 'number');
        const row = document.createElement('tr');
        const cells = [metric.label(), metric.format(latest[metric.key]),
            values.length ? metric.format(values.reduce((sum, value) => sum + value, 0) / values.length) : '–',
            values.length ? metric.format(Math.max(...values)) : '–'];
        row.replaceChildren(...cells.map((text, index) => {
            const cell = document.createElement(index === 0 ? 'th' : 'td');
            cell.textContent = text;
            return cell;
        }));
        return row;
    }));
}

const SVG = 'http://www.w3.org/2000/svg';
function svgElement(name, attributes = {}) {
    const element = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
}

// Obere Achsengrenze: 1, 2 oder 5 mal Zehnerpotenz (oder die feste Obergrenze, z. B. 100 %). Bytes in
// ganzen KB/MB/GB, ganze Zahlen mindestens 2 (damit die Mitte eine ganze Zahl bleibt).
function niceStep(value) {
    if (!(value > 0)) return 1;
    const power = 10 ** Math.floor(Math.log10(value));
    return [1, 2, 5, 10].map(step => step * power).find(step => step >= value);
}

function niceMax(value, metric) {
    if (metric.max) return metric.max;
    if (metric.bytes) {
        const unit = value >= GB ? GB : value >= MB ? MB : 1024;
        return niceStep(value / unit) * unit;
    }
    if (metric.integer) {
        const step = niceStep(Math.ceil(value));
        return Math.max(2, step % 2 ? step * 2 : step);
    }
    return niceStep(value);
}

function chartCard(metric, points) {
    const card = document.createElement('article');
    card.className = 'admin-chart';
    const latest = points.at(-1)?.[metric.key];
    const level = metric.status?.(latest);
    const title = document.createElement('h3');
    title.className = 'admin-chart-title';
    title.textContent = metric.label();
    const value = document.createElement('p');
    value.className = `admin-chart-value${level ? ` is-${level}` : ''}`;
    value.textContent = metric.format(latest);
    if (level) {
        const icon = document.createElement('i');
        icon.className = `fa-solid ${STATUS_ICONS[level]} admin-chart-status`;
        icon.setAttribute('aria-label', level === 'critical' ? t('admin.critical') : t('admin.warning'));
        value.append(' ', icon);
    }
    card.append(title, value);
    return card;
}

// In echter Pixelbreite zeichnen (Schrift und Linien bleiben scharf und lesbar).
function chartSvg(metric, points, width) {
    const height = 104;
    const pad = { left: 58, right: 8, top: 8, bottom: 20 };
    const values = points.map(point => point[metric.key]);
    const numeric = values.filter(value => typeof value === 'number');
    const top = niceMax(Math.max(0, ...numeric), metric);
    const x = index => pad.left + (points.length > 1 ? index / (points.length - 1) : 0.5) * (width - pad.left - pad.right);
    const y = value => pad.top + (1 - value / top) * (height - pad.top - pad.bottom);
    const svg = svgElement('svg', { viewBox: `0 0 ${width} ${height}`, width, height, class: 'admin-chart-svg', role: 'img', 'aria-label': `${metric.label()}: ${metric.format(numeric.at(-1))}` });
    // Zurueckhaltendes Raster: 0, Mitte, oben.
    for (const fraction of [0, 0.5, 1]) {
        const lineY = y(top * fraction);
        svg.append(svgElement('line', { x1: pad.left, x2: width - pad.right, y1: lineY, y2: lineY, class: 'admin-grid' }));
        const label = svgElement('text', { x: pad.left - 6, y: lineY + 4, class: 'admin-axis', 'text-anchor': 'end' });
        label.textContent = metric.format(top * fraction);
        svg.append(label);
    }
    if (points.length) {
        // Anfang und Ende; bei nur einer Messung eine Beschriftung.
        const labels = points.length > 1 ? [[0, 'start'], [points.length - 1, 'end']] : [[0, 'middle']];
        for (const [index, anchor] of labels) {
            const label = svgElement('text', { x: x(index), y: height - 4, class: 'admin-axis', 'text-anchor': anchor });
            label.textContent = new Date(points[index].at).toLocaleTimeString(i18nLocale(), { hour: '2-digit', minute: '2-digit' });
            svg.append(label);
        }
    }
    // Linie; Luecken (keine Messung) unterbrechen sie.
    let path = '';
    values.forEach((value, index) => {
        if (typeof value !== 'number') return;
        path += `${index && typeof values[index - 1] === 'number' ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`;
    });
    if (path) svg.append(svgElement('path', { d: path, class: 'admin-line' }));
    const lastIndex = values.map(value => typeof value === 'number').lastIndexOf(true);
    if (lastIndex >= 0) svg.append(svgElement('circle', { cx: x(lastIndex), cy: y(values[lastIndex]), r: 4, class: 'admin-dot' }));

    // Fadenkreuz + Tooltip (Maus und Finger); die Trefferflaeche ist die ganze Zeichenflaeche.
    const cross = svgElement('line', { y1: pad.top, y2: height - pad.bottom, class: 'admin-cross hidden' });
    const marker = svgElement('circle', { r: 4, class: 'admin-dot hidden' });
    const hit = svgElement('rect', { x: pad.left, y: 0, width: width - pad.left - pad.right, height, class: 'admin-hit' });
    svg.append(cross, marker, hit);
    const tooltip = document.getElementById('admin-tooltip');
    const hide = () => {
        cross.classList.add('hidden');
        marker.classList.add('hidden');
        tooltip?.classList.add('hidden');
    };
    hit.addEventListener('pointermove', event => {
        if (!points.length) return;
        const box = svg.getBoundingClientRect();
        const relative = ((event.clientX - box.left) / box.width) * width;
        const index = Math.max(0, Math.min(points.length - 1, Math.round(((relative - pad.left) / (width - pad.left - pad.right)) * (points.length - 1))));
        const value = values[index];
        cross.setAttribute('x1', x(index));
        cross.setAttribute('x2', x(index));
        cross.classList.remove('hidden');
        if (typeof value === 'number') {
            marker.setAttribute('cx', x(index));
            marker.setAttribute('cy', y(value));
            marker.classList.remove('hidden');
        } else {
            marker.classList.add('hidden');
        }
        if (tooltip) {
            tooltip.textContent = `${new Date(points[index].at).toLocaleTimeString(i18nLocale())} · ${metric.label()}: ${metric.format(value)}`;
            tooltip.style.left = `${Math.min(window.innerWidth - 220, event.clientX + 12)}px`;
            tooltip.style.top = `${event.clientY + window.scrollY - 36}px`;
            tooltip.classList.remove('hidden');
        }
    });
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('pointercancel', hide);
    return svg;
}

// ----- Status -----
async function refreshStatus() {
    const status = await adminApi('status');
    renderReportBadge(status.openReports || 0);
    const list = document.getElementById('admin-status');
    if (!list) return;
    const uptime = status.system?.uptimeSeconds || 0;
    const entries = [
        [t('admin.statusVersion'), `${status.version} · ${status.built}`],
        [t('admin.statusUptime'), t('admin.uptimeValue', { hours: Math.floor(uptime / 3600), minutes: Math.floor((uptime % 3600) / 60) })],
        [t('admin.statusSystem'), `Node ${status.system?.node} · ${status.system?.cores} CPU · ${formatBytes(status.system?.totalMemory)}`],
        [t('admin.statusPeers'), t('admin.peersValue', { registered: status.peers.registered, online: status.peers.online, sockets: status.peers.sockets })],
        [t('admin.statusPush'), formatNumber(status.pushSubscriptions)],
        [t('admin.statusQueue'), `${formatNumber(status.queue.count)} · ${formatBytes(status.queue.bytes)}`],
        [t('admin.statusNudity'), status.nudity.model === 'off' ? t('admin.off') : `${status.nudity.model} · ${status.nudity.threshold} · ${status.nudity.classes.join(', ')}`],
        [t('admin.statusSafety'), `AGE_CHECK=${status.safety.ageCheck}${status.safety.ageProvider ? ` (${status.safety.ageProvider})` : ''} · EMAIL_CHECK=${status.safety.emailCheck} · ABUSE_LOG_DAYS=${status.safety.abuseLogDays}`],
        [t('admin.statusAgeTrust'), status.ageTrust
            ? t('admin.ageTrustValue', { imported: status.ageTrust.imported.length, manual: status.ageTrust.manual, next: status.ageTrust.nextUpdate || '–' })
            : t('admin.off')]
    ];
    list.replaceChildren(...entries.flatMap(([term, value]) => {
        const dt = document.createElement('dt');
        dt.textContent = term;
        const dd = document.createElement('dd');
        dd.textContent = value;
        return [dt, dd];
    }));
}

// ----- Einstellungen (Live-Konfiguration) -----
// Welche Eingabe je Einstellung; Optionen kommen vom Router (nur was dort moeglich ist).
const LIVE_SETTINGS = {
    AGE_PROVIDER: { type: 'select', label: () => t('admin.settingAgeProvider') },
    AGE_CHECK: { type: 'select', label: () => t('admin.settingAgeCheck') },
    AGE_OIDC: { type: 'json', label: () => t('admin.settingAgeOidc') },
    AGE_EUDI_SIGNING: { type: 'json', label: () => t('admin.settingAgeEudiSigning') },
    EMAIL_CHECK: { type: 'select', label: () => t('admin.settingEmailCheck') },
    ABUSE_LOG_DAYS: { type: 'number', min: 0, max: 14, step: 1, label: () => t('admin.settingAbuseLog') },
    NUDITY_MODEL: { type: 'select', label: () => t('admin.settingNudityModel') },
    NUDITY_THRESHOLD: { type: 'number', min: 0.2, max: 0.95, step: 0.05, label: () => t('admin.settingNudityThreshold') },
    NUDITY_CLASSES: { type: 'checkboxes', label: () => t('admin.settingNudityClasses') },
    NUDITY_SCAN_REQUIRED: { type: 'select', label: () => t('admin.settingNudityScanRequired') },
    VERIFY: { type: 'select', label: () => t('admin.settingVerify') },
    VERIFY_GRID: { type: 'select', label: () => t('admin.settingVerifyGrid') },
    VERIFY_THRESHOLD: { type: 'number', min: 0.2, max: 0.9, step: 0.01, label: () => t('admin.settingVerifyThreshold') },
    VERIFY_DAYS: { type: 'number', min: 1, max: 365, step: 1, label: () => t('admin.settingVerifyDays') },
    FLAME_VISIBLE_HOURS: { type: 'number', min: 1, max: 720, step: 1, label: () => t('admin.settingFlameVisible') },
    FLAME_COOLDOWN_MINUTES: { type: 'number', min: 1, max: 10080, step: 1, label: () => t('admin.settingFlameCooldown') },
    ANDROID_APP_SIGNERS: { type: 'json', label: () => t('admin.settingAndroidSigners') },
    CLIENT_DEFAULTS: { type: 'json', label: () => t('admin.settingClientDefaults') },
    AUDIENCE_MINIMUM: { type: 'json', label: () => t('admin.settingAudienceMinimum') }
};

async function refreshSettings() {
    // Waehrend der Eingabe nicht neu zeichnen (der 10-s-Takt wuerde Eingaben verwerfen).
    if (document.activeElement?.closest?.('#admin-live-settings')) return;
    const { live, restartOnly } = await adminApi('config');
    const container = document.getElementById('admin-live-settings');
    const restart = document.getElementById('admin-restart-settings');
    if (!container || !restart) return;
    container.replaceChildren(...Object.entries(LIVE_SETTINGS).filter(([key]) => live[key]).map(([key, spec]) => settingRow(key, spec, live[key])));
    restart.replaceChildren(...restartOnly.flatMap(entry => {
        const dt = document.createElement('dt');
        dt.textContent = entry.key;
        const dd = document.createElement('dd');
        dd.textContent = entry.secret ? (entry.set ? t('admin.secretSet') : t('admin.notSet')) : (entry.value ?? t('admin.notSet'));
        return [dt, dd];
    }));
}

function settingRow(key, spec, setting) {
    const row = document.createElement('div');
    row.className = 'setting-block admin-setting';
    const head = document.createElement('div');
    head.className = 'admin-setting-head';
    const title = document.createElement('span');
    title.className = 'setting-title';
    title.textContent = spec.label();
    const code = document.createElement('code');
    code.className = 'admin-setting-key';
    code.textContent = key;
    const source = document.createElement('span');
    source.className = `admin-source${setting.source === 'panel' ? ' is-panel' : ''}`;
    source.textContent = setting.source === 'panel'
        ? t('admin.sourcePanel', { time: new Date(setting.updatedAt).toLocaleString(i18nLocale()) })
        : t('admin.sourceEnv');
    head.append(title, code, source);

    let input;
    let read;
    if (spec.type === 'select') {
        input = document.createElement('select');
        input.className = 'setting-select';
        for (const option of setting.options || []) {
            const element = document.createElement('option');
            element.value = option;
            element.textContent = option;
            element.selected = option === setting.value;
            input.append(element);
        }
        read = () => input.value;
    } else if (spec.type === 'number') {
        input = document.createElement('input');
        Object.assign(input, { type: 'number', min: spec.min, max: spec.max, step: spec.step, value: setting.value ?? '' });
        // Leer = Standard (z. B. Schwelle des aktiven Modells), als Platzhalter sichtbar.
        if (setting.options?.effective != null) input.placeholder = t('admin.defaultValue', { value: setting.options.effective });
        input.className = 'setting-input w-40';
        read = () => (input.value.trim() === '' ? null : Number(input.value));
    } else if (spec.type === 'checkboxes') {
        input = document.createElement('div');
        input.className = 'admin-checkboxes';
        const selected = new Set(setting.value || []);
        for (const option of setting.options || []) {
            const label = document.createElement('label');
            const box = document.createElement('input');
            Object.assign(box, { type: 'checkbox', value: option, checked: selected.has(option) });
            label.append(box, ` ${option}`);
            input.append(label);
        }
        read = () => [...input.querySelectorAll('input:checked')].map(box => box.value);
    } else {
        input = document.createElement('textarea');
        input.className = 'setting-input w-full font-mono text-xs';
        input.rows = 3;
        input.value = setting.value == null ? '' : JSON.stringify(setting.value, null, 2);
        read = () => input.value.trim() || null;
    }
    input.setAttribute('aria-label', spec.label());

    const actions = document.createElement('div');
    actions.className = 'admin-setting-actions';
    const error = document.createElement('p');
    error.className = 'setting-desc text-red-300 hidden';
    error.setAttribute('role', 'alert');
    const save = document.createElement('button');
    save.className = 'btn-primary';
    save.textContent = t('admin.save');
    save.addEventListener('click', () => changeSetting(key, 'PUT', read(), error));
    actions.append(save);
    if (setting.source === 'panel') {
        const reset = document.createElement('button');
        reset.className = 'btn-secondary';
        reset.textContent = t('admin.reset');
        reset.addEventListener('click', () => changeSetting(key, 'DELETE', undefined, error));
        actions.append(reset);
    }
    row.append(head, input, actions, error);
    return row;
}

async function changeSetting(key, method, value, errorElement) {
    try {
        await adminApi(`config/${encodeURIComponent(key)}`, { method, body: method === 'PUT' ? { value } : undefined });
        document.activeElement?.blur();
        await refreshSettings();
    } catch (error) {
        errorElement.textContent = t('admin.settingRejected', { reason: error.message });
        errorElement.classList.remove('hidden');
    }
}

// ----- Zwischenspeicher (Pfad C) -----
const shortId = id => (id && id.length > 18 ? `${id.slice(0, 8)}…${id.slice(-6)}` : id || '–');
const relativeAge = timestamp => {
    if (!timestamp) return '–';
    const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
    return minutes < 60 ? t('admin.minutesAgo', { minutes }) : t('admin.hoursAgo', { hours: Math.round(minutes / 6) / 10 });
};

// Waagrechte Balken, ein Farbton (Menge), Wert immer als Text daneben.
function renderBars(container, entries) {
    const max = Math.max(1, ...entries.map(([, value]) => value));
    container.replaceChildren(...entries.map(([label, value]) => {
        const row = document.createElement('div');
        row.className = 'admin-bar-row';
        const name = document.createElement('span');
        name.className = 'admin-bar-label';
        name.textContent = label;
        const track = document.createElement('span');
        track.className = 'admin-bar-track';
        const bar = document.createElement('span');
        bar.className = 'admin-bar';
        bar.style.width = `${(value / max) * 100}%`;
        track.append(bar);
        const number = document.createElement('span');
        number.className = 'admin-bar-value';
        number.textContent = formatNumber(value);
        row.append(name, track, number);
        return row;
    }));
}

function cell(text, className = '') {
    const element = document.createElement('td');
    element.textContent = text;
    if (className) element.className = className;
    return element;
}

async function refreshQueue() {
    const queue = await adminApi('queue');
    const tiles = document.getElementById('admin-queue-tiles');
    tiles?.replaceChildren(...[
        [t('admin.queueTotal'), formatNumber(queue.total)],
        [t('admin.queueSize'), formatBytes(queue.bytes)],
        [t('admin.queueExpired'), formatNumber(queue.expired)],
        [t('admin.queueRecipientsTile'), t('admin.queueRecipientsValue', { total: queue.recipientCount, online: queue.recipientsOnline, unknown: queue.recipientsUnknown })],
        [t('admin.queueOldest'), relativeAge(queue.oldestAt)]
    ].map(([label, value]) => {
        const tile = document.createElement('div');
        tile.className = 'admin-chart';
        const title = document.createElement('p');
        title.className = 'admin-chart-title';
        title.textContent = label;
        const number = document.createElement('p');
        number.className = `admin-chart-value${String(value).length > 12 ? ' is-long' : ''}`;
        number.textContent = value;
        tile.append(title, number);
        return tile;
    }));
    renderBars(document.getElementById('admin-queue-age'), [
        [t('admin.ageLt1h'), queue.byAge.lt1h], [t('admin.age1to6h'), queue.byAge['1to6h']],
        [t('admin.age6to24h'), queue.byAge['6to24h']], [t('admin.ageGt24h'), queue.byAge.gt24h]
    ]);

    const emptyRow = columns => {
        const row = document.createElement('tr');
        const only = cell(t('admin.none'), 'text-slate-500');
        only.colSpan = columns;
        row.append(only);
        return row;
    };
    const states = entry => entry.online ? t('admin.queueOnline') : entry.registered ? t('admin.queueOffline') : t('admin.queueUnknownPeer');
    document.getElementById('admin-queue-recipients')?.replaceChildren(...(queue.recipients.length ? [] : [emptyRow(6)]), ...queue.recipients.map(entry => {
        const row = document.createElement('tr');
        const id = cell(shortId(entry.recipientId), 'font-mono');
        id.title = entry.recipientId;
        const action = document.createElement('td');
        const button = document.createElement('button');
        button.className = 'btn-secondary';
        button.textContent = t('admin.queueDeleteFor');
        button.dataset.adminAction = 'queue-clear-recipient';
        button.dataset.recipientId = entry.recipientId;
        action.append(button);
        row.append(id, cell(formatNumber(entry.count)), cell(formatBytes(entry.bytes)), cell(states(entry)), cell(relativeAge(entry.oldestAt)), action);
        return row;
    }));
    document.getElementById('admin-queue-pairs')?.replaceChildren(...(queue.pairs.length ? [] : [emptyRow(3)]), ...queue.pairs.map(entry => {
        const row = document.createElement('tr');
        const sender = cell(shortId(entry.senderId), 'font-mono');
        sender.title = entry.senderId || '';
        const recipient = cell(shortId(entry.recipientId), 'font-mono');
        recipient.title = entry.recipientId;
        row.append(sender, recipient, cell(formatNumber(entry.count)));
        return row;
    }));
}

async function clearQueue(scope, recipientId) {
    const question = scope === 'all' ? t('admin.confirmQueueAll') : scope === 'recipient' ? t('admin.confirmQueueRecipient') : null;
    if (question && !window.confirm(question)) return;
    try {
        const result = await adminApi('queue/clear', { method: 'POST', body: { scope, recipientId } });
        document.getElementById('admin-queue-message').textContent = t('admin.queueRemoved', { count: result.removed });
    } catch (error) {
        document.getElementById('admin-queue-message').textContent = error.message;
    }
    await refreshQueue();
}

// ----- Meldungen -----
function renderReportBadge(open) {
    const badge = document.getElementById('admin-report-badge');
    if (!badge) return;
    badge.textContent = open > 99 ? '99+' : String(open);
    badge.classList.toggle('hidden', !open);
}

async function refreshReports() {
    const { reports, open } = await adminApi(`reports?status=${adminState.reportStatus}`);
    renderReportBadge(open);
    const list = document.getElementById('admin-report-list');
    if (!list) return;
    if (!reports.length) {
        const empty = document.createElement('li');
        empty.className = 'admin-list-item text-slate-500';
        empty.textContent = t('admin.noReports');
        list.replaceChildren(empty);
        return;
    }
    const statusText = { open: t('admin.reportStatusOpen'), banned: t('admin.reportStatusBanned'), dismissed: t('admin.reportStatusDismissed') };
    list.replaceChildren(...reports.map(report => {
        const item = document.createElement('li');
        item.className = 'admin-list-item admin-report';
        const text = document.createElement('div');
        text.className = 'min-w-0';
        const head = document.createElement('p');
        head.className = 'font-semibold break-all';
        // Manuelle Meldung (kind 'user') mit Grund, sonst Spur-Wasserzeichen mit Trefferguete.
        head.textContent = report.kind === 'user'
            ? t('admin.reportHeadUser', { peer: report.reportedId, reason: adminReasonLabel(report.reason) })
            : t('admin.reportHead', { peer: report.reportedId, matches: report.matches ?? '?' });
        const meta = document.createElement('p');
        meta.className = 'setting-desc break-all';
        meta.textContent = [
            new Date(report.createdAt).toLocaleString(i18nLocale()),
            t('admin.reportBy', { reporter: report.reporterId }),
            t('admin.reportCounts', { reports: report.reportsAboutPeer, reporters: report.reportersAboutPeer }),
            statusText[report.status] || report.status,
            report.hidden ? t('admin.reportHidden') : null
        ].filter(Boolean).join(' · ');
        text.append(head, meta);
        if (report.note) {
            const note = document.createElement('p');
            note.className = 'setting-desc text-slate-300 break-words';
            note.textContent = `„${report.note}“`;
            text.append(note);
        }
        item.append(text);
        if (report.status === 'open') {
            const actions = document.createElement('div');
            actions.className = 'flex gap-2 shrink-0';
            const actionsList = [['ban', t('admin.reportBan'), 'btn-primary'], ['dismiss', t('admin.reportDismiss'), 'btn-secondary']];
            // Ausgeblendet nach mehreren Meldungen: alle Meldungen erledigen und wieder sichtbar machen.
            if (report.hidden) actionsList.push(['restore', t('admin.reportRestore'), 'btn-secondary']);
            for (const [action, label, style] of actionsList) {
                const button = document.createElement('button');
                button.className = style;
                button.textContent = label;
                button.dataset.adminAction = 'resolve-report';
                button.dataset.reportId = report.id;
                button.dataset.reportAction = action;
                actions.append(button);
            }
            item.append(actions);
        }
        return item;
    }));
}

function adminReasonLabel(reason) {
    return {
        spam: t('report.reason.spam'), harassment: t('report.reason.harassment'), sexual: t('report.reason.sexual'),
        sextortion: t('report.reason.sextortion'),
        minor: t('report.reason.minor'), scam: t('report.reason.scam'), hate: t('report.reason.hate'),
        violence: t('report.reason.violence'), impersonation: t('report.reason.impersonation'), other: t('report.reason.other')
    }[reason] || reason || '?';
}

async function resolveReport(id, action) {
    if (action === 'ban' && !window.confirm(t('admin.confirmReportBan'))) return;
    await adminApi(`reports/${encodeURIComponent(id)}`, { method: 'POST', body: { action } }).catch(error => window.alert(error.message));
    await refreshReports();
}

// ----- GIF-Bibliothek (server/gifs.js): Vorschlaege freigeben, Eintraege entfernen -----
async function refreshGifs() {
    const { gifs, pending, reported } = await adminApi(`gifs?status=${adminState.gifStatus}`);
    const badge = document.getElementById('admin-gif-badge');
    const open = (pending || 0) + (reported || 0);
    if (badge) {
        badge.textContent = open > 99 ? '99+' : String(open);
        badge.classList.toggle('hidden', !open);
    }
    const list = document.getElementById('admin-gif-list');
    if (!list) return;
    if (!gifs.length) {
        const empty = document.createElement('li');
        empty.className = 'admin-list-item text-slate-500';
        empty.textContent = t('admin.gifsEmpty');
        list.replaceChildren(empty);
        return;
    }
    list.replaceChildren(...gifs.map(gif => {
        const item = document.createElement('li');
        item.className = 'admin-list-item admin-gif';
        item.dataset.gifId = gif.id;
        const media = document.createElement(/\.(mp4|webm)$/i.test(new URL(gif.url).pathname) ? 'video' : 'img');
        media.className = 'admin-gif-preview';
        media.referrerPolicy = 'no-referrer';
        if (media.tagName === 'VIDEO') Object.assign(media, { muted: true, loop: true, autoplay: true, playsInline: true });
        else media.loading = 'lazy';
        media.src = gif.url;
        const text = document.createElement('div');
        text.className = 'min-w-0 flex-1';
        const title = document.createElement('p');
        title.className = 'font-semibold break-words';
        title.textContent = gif.title || t('admin.gifsNoTitle');
        const meta = document.createElement('p');
        meta.className = 'setting-desc break-all';
        const reasons = gif.reportReasons ? [...new Set(String(gif.reportReasons).split(','))].map(adminReasonLabel).join(', ') : null;
        meta.textContent = [gif.url, gif.width && gif.height ? `${gif.width}×${gif.height}` : null, reasons,
            new Date(gif.createdAt).toLocaleString(i18nLocale()), gif.suggestedBy ? t('admin.reportBy', { reporter: gif.suggestedBy }) : null,
            gif.reports ? t('admin.gifsReports', { count: gif.reports }) : null, gif.status === 'hidden' ? t('admin.gifsHidden') : null].filter(Boolean).join(' · ');
        text.append(title, meta);
        const actions = document.createElement('div');
        actions.className = 'flex gap-2 shrink-0';
        // Vorschlag: freigeben/ablehnen; gemeldet oder ausgeblendet: behalten (Meldungen erledigt) oder entfernen.
        const buttons = gif.status === 'pending'
            ? [['approve', t('admin.gifsApprove'), 'btn-primary'], ['remove', t('admin.gifsReject'), 'btn-secondary']]
            : gif.reports || gif.status === 'hidden'
                ? [['approve', t('admin.gifsKeep'), 'btn-secondary'], ['remove', t('admin.gifsRemove'), 'btn-primary']]
                : [['remove', t('admin.gifsRemove'), 'btn-secondary']];
        for (const [action, label, style] of buttons) {
            const button = document.createElement('button');
            button.className = style;
            button.textContent = label;
            button.dataset.adminAction = 'gif';
            button.dataset.gifId = gif.id;
            button.dataset.gifAction = action;
            actions.append(button);
        }
        item.append(media, text, actions);
        return item;
    }));
}

async function updateGif(id, action) {
    await adminApi(`gifs/${encodeURIComponent(id)}`, { method: 'POST', body: { action } }).catch(error => window.alert(error.message));
    await refreshGifs();
}

// ----- Sperren -----
async function refreshBans() {
    const { bans } = await adminApi('bans');
    const list = document.getElementById('admin-ban-list');
    if (!list) return;
    if (!bans.length) {
        const empty = document.createElement('li');
        empty.className = 'admin-list-item text-slate-500';
        empty.textContent = t('admin.noBans');
        list.replaceChildren(empty);
        return;
    }
    list.replaceChildren(...bans.map(ban => {
        const item = document.createElement('li');
        item.className = 'admin-list-item';
        const label = document.createElement('span');
        const kind = { peer: t('admin.banKindPeer'), email: t('admin.banKindEmail'), subject: t('admin.banKindWallet') }[ban.kind] || ban.kind;
        // E-Mail und Wallet liegen nur als HMAC vor: gekuerzt anzeigen.
        const value = ban.kind === 'peer' ? ban.value : `${ban.value.slice(0, 12)}…`;
        label.textContent = `${kind}: ${value} · ${new Date(ban.createdAt).toLocaleString(i18nLocale())}${ban.reason ? ` · ${ban.reason}` : ''}`;
        const lift = document.createElement('button');
        lift.className = 'btn-secondary';
        lift.textContent = t('admin.liftBan');
        lift.dataset.adminAction = 'lift-ban';
        lift.dataset.banKind = ban.kind;
        lift.dataset.banValue = ban.value;
        item.append(label, lift);
        return item;
    }));
}

async function addBan() {
    const error = document.getElementById('admin-ban-error');
    const value = document.getElementById('admin-ban-value');
    try {
        await adminApi('bans', { method: 'POST', body: {
            kind: document.getElementById('admin-ban-kind').value,
            value: value.value,
            reason: document.getElementById('admin-ban-reason').value
        } });
        value.value = '';
        document.getElementById('admin-ban-reason').value = '';
        error.classList.add('hidden');
        await refreshBans();
    } catch (failure) {
        error.textContent = t('admin.banRejected', { reason: failure.message });
        error.classList.remove('hidden');
    }
}

async function liftBan(kind, value) {
    if (!window.confirm(t('admin.confirmLiftBan'))) return;
    await adminApi(`bans/${encodeURIComponent(kind)}/${encodeURIComponent(value)}`, { method: 'DELETE' }).catch(error => window.alert(error.message));
    await refreshBans();
}

// ----- Passkeys -----
async function refreshPasskeys() {
    const { passkeys } = await adminApi('passkeys');
    const list = document.getElementById('admin-passkey-list');
    if (!list) return;
    list.replaceChildren(...passkeys.map(passkey => {
        const item = document.createElement('li');
        item.className = 'admin-list-item';
        const label = document.createElement('span');
        const used = passkey.lastUsedAt ? new Date(passkey.lastUsedAt).toLocaleString(i18nLocale()) : t('admin.never');
        label.textContent = `${passkey.name || t('admin.unnamedPasskey')} · ${t('admin.lastUsed', { time: used })}`;
        const remove = document.createElement('button');
        remove.className = 'btn-secondary';
        remove.textContent = t('admin.remove');
        remove.disabled = passkeys.length <= 1;
        remove.dataset.adminAction = 'remove-passkey';
        remove.dataset.passkeyId = passkey.id;
        item.append(label, remove);
        return item;
    }));
}

async function addPasskey() {
    try {
        await registerPasskey({ name: document.getElementById('admin-new-passkey-name').value });
        document.getElementById('admin-new-passkey-name').value = '';
        await refreshPasskeys();
    } catch (error) {
        window.alert(error.name === 'NotAllowedError' ? t('admin.passkeyCancelled') : t('admin.loginFailed', { reason: error.message }));
    }
}

async function removePasskey(id) {
    if (!window.confirm(t('admin.confirmRemovePasskey'))) return;
    await adminApi(`passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(error => window.alert(error.message));
    await refreshPasskeys();
}

// ----- Sticker-Pakete (server/stickers.js) -----
const ADMIN_STICKER_EDGE = 512;
const ADMIN_STICKER_MAX_LENGTH = 60000;

async function refreshStickers() {
    const { packs } = await adminApi('stickers');
    const list = document.getElementById('admin-sticker-list');
    if (!list) return;
    if (!packs.length) {
        const empty = document.createElement('li');
        empty.className = 'admin-list-item text-slate-500';
        empty.textContent = t('admin.stickersEmpty');
        list.replaceChildren(empty);
        return;
    }
    list.replaceChildren(...packs.map(pack => {
        const item = document.createElement('li');
        item.className = 'admin-list-item flex items-center gap-3';
        item.dataset.packId = pack.id;
        const text = document.createElement('div');
        text.className = 'min-w-0 flex-1';
        const title = document.createElement('p');
        title.className = 'font-semibold break-words';
        title.textContent = pack.adult ? `${pack.name} · 18+` : pack.name;
        const meta = document.createElement('p');
        meta.className = 'setting-desc';
        meta.textContent = [t('admin.stickersCount', { count: pack.count }), new Date(pack.createdAt).toLocaleString(i18nLocale())].join(' · ');
        text.append(title, meta);
        const remove = document.createElement('button');
        remove.className = 'btn-secondary';
        remove.dataset.adminAction = 'remove-sticker-pack';
        remove.dataset.packId = pack.id;
        remove.textContent = t('admin.stickersRemove');
        item.append(text, remove);
        return item;
    }));
}

// Bild -> WebP (Transparenz bleibt), hoechstens 512 px und klein genug fuer eine Nachricht.
async function encodeAdminSticker(file) {
    const bitmap = await createImageBitmap(file);
    let scale = Math.min(1, ADMIN_STICKER_EDGE / Math.max(bitmap.width, bitmap.height));
    let quality = 0.9;
    const canvas = document.createElement('canvas');
    for (let attempt = 0; attempt < 14; attempt++) {
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/webp', quality);
        if (data.length <= ADMIN_STICKER_MAX_LENGTH && /^data:image\/(png|webp);/.test(data)) {
            bitmap.close?.();
            return { data, w: canvas.width, h: canvas.height };
        }
        if (data.startsWith('data:image/webp') && quality > 0.5) quality -= 0.1;
        else scale *= 0.85;
    }
    bitmap.close?.();
    return null;
}

async function addStickerPack() {
    const name = document.getElementById('admin-sticker-name').value.trim();
    const files = [...(document.getElementById('admin-sticker-files').files || [])];
    const status = document.getElementById('admin-sticker-status');
    if (!name || !files.length) {
        status.textContent = t('admin.stickersMissing');
        return;
    }
    status.textContent = t('admin.stickersPreparing', { count: files.length });
    const items = [];
    for (const file of files.slice(0, 120)) {
        const item = await encodeAdminSticker(file).catch(() => null);
        if (item) items.push(item);
    }
    if (!items.length) {
        status.textContent = t('admin.stickersNoneUsable');
        return;
    }
    await adminApi('stickers', { method: 'POST', body: { name, adult: document.getElementById('admin-sticker-adult').checked, items } });
    status.textContent = t('admin.stickersAdded', { count: items.length });
    document.getElementById('admin-sticker-name').value = '';
    document.getElementById('admin-sticker-files').value = '';
    await refreshStickers();
}

async function removeStickerPack(id) {
    if (!window.confirm(t('admin.stickersConfirmRemove'))) return;
    await adminApi(`stickers/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshStickers();
}

// ----- Google Wallet: Zertifikatsanfrage (CSR) fuer das Onboarding -----
// Der Schluessel entsteht auf dem Router und bleibt dort; hier nur die Anfrage zum Kopieren.
async function createWalletCsr() {
    const output = document.getElementById('admin-wallet-csr');
    const error = document.getElementById('admin-wallet-csr-error');
    error.classList.add('hidden');
    const renew = document.getElementById('admin-wallet-renew').checked;
    if (renew && !window.confirm(t('admin.walletRenewConfirm'))) return;
    const subject = {
        CN: document.getElementById('admin-wallet-cn').value.trim(),
        O: document.getElementById('admin-wallet-o').value.trim() || undefined,
        C: document.getElementById('admin-wallet-c').value.trim().toUpperCase() || undefined
    };
    try {
        const { csr } = await adminApi('age-signing/csr', { method: 'POST', body: { subject, renew } });
        output.value = csr;
        output.classList.remove('hidden');
        await refreshSettings();
    } catch (problem) {
        error.textContent = t('admin.settingRejected', { reason: problem.message });
        error.classList.remove('hidden');
    }
}

// ----- Profil-Schema (Board T42 P2) -----
// Editor fuer PROFILE_SCHEMAS (Live-Einstellung): je Modus Felder anlegen, sortieren, loeschen; Label und Optionen
// je Sprache. IDs vergibt der Router beim Speichern (server/profile-schema.js); bestehende Schluessel und
// Optionswerte sind fest (gespeicherte Profile haengen daran). Waehrend ungespeicherter Aenderungen kein Neuladen.
const SCHEMA_LANGS = ['de', 'en'];
const SCHEMA_OPTION_TYPES = ['select', 'multiselect'];
const SCHEMA_TYPE_LABELS = {
    string: () => t('admin.schemaTypeString'),
    number: () => t('admin.schemaTypeNumber'),
    select: () => t('admin.schemaTypeSelect'),
    multiselect: () => t('admin.schemaTypeMultiselect'),
    description: () => t('admin.schemaTypeDescription'),
    tag: () => t('admin.schemaTypeTag'),
    boolean: () => t('admin.schemaTypeBoolean'),
    range: () => t('admin.schemaTypeRange'),
    date: () => t('admin.schemaTypeDate'),
    measure: () => t('admin.schemaTypeMeasure')
};
// Typen mit Grenzen (bei "Datum" = Alter in Jahren), mit Laenge, filterbare Typen (Grid-Filter).
const SCHEMA_BOUNDED_TYPES = ['number', 'measure', 'range', 'date'];
const SCHEMA_TEXT_TYPES = ['string', 'description', 'tag'];
const SCHEMA_FILTER_TYPES = ['number', 'measure', 'date', 'select', 'multiselect'];
const SCHEMA_TEXT_OPTIONS = { hint: () => t('admin.schemaHint'), section: () => t('admin.schemaSection'), placeholder: () => t('admin.schemaPlaceholder') };
const SCHEMA_BOUND_LABELS = { min: () => t('admin.schemaMin'), max: () => t('admin.schemaMax') };

const schemaClone = value => JSON.parse(JSON.stringify(value ?? null));

async function refreshSchema() {
    if (adminState.schemaDirty) return;
    const { live } = await adminApi('config');
    const setting = live.PROFILE_SCHEMAS;
    if (!setting) return;
    const value = schemaClone(setting.value) || {};
    adminState.schema = {
        modes: setting.options?.modes || Object.keys(value).filter(key => key !== '_ids' && key !== 'base'),
        types: setting.options?.types || ['string'],
        source: setting.source,
        updatedAt: setting.updatedAt,
        saved: schemaClone(value),
        draft: value,
        builtin: schemaClone(setting.env) || {}
    };
    if (!adminState.schema.modes.includes(adminState.schemaMode)) adminState.schemaMode = adminState.schema.modes[0];
    renderSchemaEditor();
}

function markSchemaDirty() {
    adminState.schemaDirty = true;
    document.getElementById('admin-schema-status').textContent = t('admin.schemaUnsaved');
    renderSchemaPreview();
}

// Text oder { de, en } -> Eingaben je Sprache.
function schemaTextInputs(value, onChange, placeholder) {
    const box = document.createElement('div');
    box.className = 'admin-schema-langs';
    const current = typeof value === 'string' ? { de: value, en: value } : { ...(value || {}) };
    for (const lang of SCHEMA_LANGS) {
        const input = document.createElement('input');
        Object.assign(input, { type: 'text', maxLength: 200, value: current[lang] || '', className: 'setting-input', placeholder: `${placeholder} (${lang})` });
        input.setAttribute('aria-label', `${placeholder} (${lang})`);
        input.addEventListener('input', () => {
            current[lang] = input.value;
            const filled = Object.fromEntries(Object.entries(current).filter(([, text]) => text.trim()));
            onChange(Object.keys(filled).length ? filled : '');
            markSchemaDirty();
        });
        box.append(input);
    }
    return box;
}

function schemaButton(icon, label, onClick, { disabled = false } = {}) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-secondary admin-schema-icon';
    button.innerHTML = `<i class="fa-solid ${icon}"></i>`;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.disabled = disabled;
    button.addEventListener('click', onClick);
    return button;
}

function moveItem(list, index, direction) {
    const target = index + direction;
    if (target < 0 || target >= list.length) return false;
    [list[index], list[target]] = [list[target], list[index]];
    return true;
}

// ----- Vererbung (Board T42 P6) -----
// Rohform: `base` + je Modus eine eigene Liste oder { extends, add, hide, override }. Der Router loest auf
// (server/profile-schema.js); hier nur fuer Anzeige und Vorschau dasselbe in klein.
function schemaEditorModes() {
    return [...(Array.isArray(adminState.schema.draft.base) ? ['base'] : []), ...adminState.schema.modes];
}

function draftResolved(mode, stack = []) {
    const draft = adminState.schema.draft;
    if (mode === 'base') return draft.base || [];
    const entry = draft[mode];
    if (Array.isArray(entry)) return entry;
    if (!entry || typeof entry !== 'object' || stack.includes(mode)) return [];
    const parent = draftResolved(entry.extends || 'base', [...stack, mode]);
    const hide = new Set(entry.hide || []);
    const override = entry.override || {};
    return [...parent.filter(field => !hide.has(field.key) && !hide.has(field.id)).map(field => (override[field.key] ? { ...field, ...override[field.key] } : field)), ...(entry.add || [])];
}

// Die bearbeitbare Liste des Modus: eigene Felder bzw. die Zusaetze eines erbenden Modus.
function editableSchemaFields(slot, mode = adminState.schemaMode) {
    const entry = adminState.schema[slot][mode];
    if (Array.isArray(entry)) return entry;
    if (entry && typeof entry === 'object') {
        if (slot === 'draft' && !Array.isArray(entry.add)) entry.add = [];
        return entry.add || [];
    }
    return [];
}

function renderSchemaInheritance() {
    const box = document.getElementById('admin-schema-inherit');
    const draft = adminState.schema.draft;
    const mode = adminState.schemaMode;
    const entry = draft[mode];
    const parts = [];
    const button = (labelText, action) => {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'btn-secondary';
        element.textContent = labelText;
        element.addEventListener('click', () => {
            action();
            markSchemaDirty();
            renderSchemaEditor();
        });
        return element;
    };
    if (mode === 'base') {
        const note = document.createElement('p');
        note.className = 'setting-desc';
        note.textContent = t('admin.schemaBaseText');
        parts.push(note);
    } else if (Array.isArray(entry)) {
        if (!Array.isArray(draft.base)) {
            parts.push(button(t('admin.schemaCreateBase'), () => { draft.base = schemaClone(entry); }));
        } else {
            // Gleiches Ergebnis wie vorher: was die Basis nicht hat, wird Zusatz; was fehlt, wird ausgeblendet.
            parts.push(button(t('admin.schemaInherit'), () => {
                const keys = new Set(entry.map(field => field.key));
                const baseKeys = new Set(draft.base.map(field => field.key));
                draft[mode] = { extends: 'base', hide: draft.base.filter(field => !keys.has(field.key)).map(field => field.key), add: entry.filter(field => !baseKeys.has(field.key)) };
            }));
        }
    } else if (entry && typeof entry === 'object') {
        const parentLabel = document.createElement('label');
        parentLabel.className = 'admin-schema-condition';
        const parentSelect = document.createElement('select');
        parentSelect.className = 'setting-select';
        for (const option of schemaEditorModes().filter(other => other !== mode)) {
            const element = document.createElement('option');
            element.value = option;
            element.textContent = option;
            element.selected = (entry.extends || 'base') === option;
            parentSelect.append(element);
        }
        parentSelect.addEventListener('change', () => {
            entry.extends = parentSelect.value;
            markSchemaDirty();
            renderSchemaEditor();
        });
        parentLabel.append(`${t('admin.schemaExtends')} `, parentSelect);
        parts.push(parentLabel, button(t('admin.schemaOwnList'), () => { draft[mode] = schemaClone(draftResolved(mode)); }));
        // Geerbte Felder: nur ausblenden (Aenderungen an Texten ueber "override" in der JSON-Ansicht).
        const inherited = document.createElement('ul');
        inherited.className = 'admin-schema-inherited';
        const hide = new Set(entry.hide || []);
        for (const field of draftResolved(entry.extends || 'base', [mode])) {
            const item = document.createElement('li');
            const check = document.createElement('input');
            Object.assign(check, { type: 'checkbox', checked: !hide.has(field.key), disabled: field.key === 'displayName' });
            check.setAttribute('aria-label', t('admin.schemaInheritedShow', { label: localizedText(field.label) || field.key }));
            check.addEventListener('change', () => {
                if (check.checked) hide.delete(field.key);
                else hide.add(field.key);
                entry.hide = [...hide];
                markSchemaDirty();
            });
            const name = document.createElement('span');
            name.textContent = `${localizedText(entry.override?.[field.key]?.label ?? field.label) || field.key} `;
            const key = document.createElement('code');
            key.className = 'admin-setting-key';
            key.textContent = field.key;
            item.append(check, ' ', name, key);
            inherited.append(item);
        }
        const title = document.createElement('p');
        title.className = 'setting-desc';
        title.textContent = t('admin.schemaInheritedTitle');
        parts.push(title, inherited);
        const addTitle = document.createElement('p');
        addTitle.className = 'setting-desc';
        addTitle.textContent = t('admin.schemaAddedTitle');
        parts.push(addTitle);
    }
    box.replaceChildren(...parts);
}

function renderSchemaEditor() {
    const schema = adminState.schema;
    const root = document.getElementById('admin-schema-editor');
    if (!schema || !root) return;
    if (!schemaEditorModes().includes(adminState.schemaMode)) adminState.schemaMode = schemaEditorModes()[0];
    const modes = document.getElementById('admin-schema-modes');
    modes.replaceChildren(...schemaEditorModes().map(mode => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `admin-range-btn${mode === adminState.schemaMode ? ' is-active' : ''}`;
        button.textContent = mode;
        button.addEventListener('click', () => {
            adminState.schemaMode = mode;
            renderSchemaEditor();
        });
        return button;
    }));
    const source = document.getElementById('admin-schema-source');
    source.textContent = schema.source === 'panel'
        ? t('admin.sourcePanel', { time: new Date(schema.updatedAt).toLocaleString(i18nLocale()) })
        : t('admin.sourceEnv');
    document.getElementById('admin-schema-reset').classList.toggle('hidden', schema.source !== 'panel');
    const missing = missingBuiltinFields();
    const hint = document.getElementById('admin-schema-builtin');
    hint.classList.toggle('hidden', missing.length === 0);
    document.getElementById('admin-schema-builtin-text').textContent = t('admin.schemaBuiltinMissing', {
        count: missing.length,
        keys: missing.map(entry => entry.field.key).slice(0, 12).join(', ') + (missing.length > 12 ? ', ...' : '')
    });
    renderSchemaInheritance();
    const fields = editableSchemaFields('draft');
    const savedKeys = new Set(editableSchemaFields('saved').map(field => field.key));
    root.replaceChildren(...fields.map((field, index) => schemaFieldCard(fields, field, index, savedKeys.has(field.key))));
    document.getElementById('admin-schema-json').value = JSON.stringify(schema.draft, null, 2);
    renderSchemaPreview();
}

// Ein im Panel gespeicherter Stand ueberdeckt den eingebauten Standard ganz; kommen mit einer neuen Version
// Felder dazu, fehlen sie dort. Gezeigt werden Standard-Felder, deren Schluessel im Entwurf fehlt (je Liste).
function missingBuiltinFields() {
    const schema = adminState.schema;
    if (!schema || schema.source !== 'panel') return [];
    const missing = [];
    for (const place of ['base', ...schema.modes]) {
        const own = schema.draft[place];
        const builtin = schema.builtin[place];
        if (!Array.isArray(own) || !Array.isArray(builtin)) continue;
        const keys = new Set(own.map(field => field?.key));
        builtin.forEach((field, index) => {
            if (field?.key && !keys.has(field.key)) missing.push({ place, field, index });
        });
    }
    return missing;
}

// Fehlende Standard-Felder einfuegen (hinter ihren Vorgaenger aus dem Standard), ohne ID: der Router vergibt
// beim Speichern neue, damit nichts mit eigenen Feldern kollidiert.
function addBuiltinFields() {
    const schema = adminState.schema;
    for (const { place, field, index } of missingBuiltinFields()) {
        const own = schema.draft[place];
        const { id, ...copy } = schemaClone(field);
        let position = own.length;
        for (let back = index - 1; back >= 0; back -= 1) {
            const found = own.findIndex(entry => entry?.key === schema.builtin[place][back].key);
            if (found >= 0) { position = found + 1; break; }
        }
        own.splice(position, 0, copy);
    }
    markSchemaDirty();
    renderSchemaEditor();
}

function schemaFieldCard(fields, field, index, saved) {
    const card = document.createElement('div');
    card.className = 'setting-block admin-schema-field';
    card.dataset.schemaKey = field.key;
    const head = document.createElement('div');
    head.className = 'admin-schema-head';
    const key = document.createElement('input');
    Object.assign(key, { type: 'text', value: field.key, maxLength: 40, className: 'setting-input font-mono', readOnly: saved });
    key.setAttribute('aria-label', t('admin.schemaKey'));
    key.title = saved ? t('admin.schemaKeyFixed') : t('admin.schemaKey');
    key.addEventListener('input', () => {
        field.key = key.value.trim();
        card.dataset.schemaKey = field.key;
        markSchemaDirty();
    });
    const type = document.createElement('select');
    type.className = 'setting-select';
    type.setAttribute('aria-label', t('admin.schemaType'));
    for (const option of adminState.schema.types) {
        const element = document.createElement('option');
        element.value = option;
        element.textContent = SCHEMA_TYPE_LABELS[option]?.() || option;
        element.selected = (field.type || 'string') === option;
        type.append(element);
    }
    type.addEventListener('change', () => {
        field.type = type.value;
        if (SCHEMA_OPTION_TYPES.includes(field.type) && !Array.isArray(field.options)) field.options = [];
        if (!SCHEMA_OPTION_TYPES.includes(field.type)) delete field.options;
        if (field.type !== 'measure') delete field.unit;
        else if (!field.unit) field.unit = 'cm';
        if (!SCHEMA_BOUNDED_TYPES.includes(field.type)) { delete field.min; delete field.max; }
        if (!SCHEMA_TEXT_TYPES.includes(field.type)) delete field.maxLength;
        markSchemaDirty();
        renderSchemaEditor();
    });
    const id = document.createElement('span');
    id.className = 'admin-setting-key';
    id.textContent = Number.isInteger(field.id) ? `ID ${field.id}` : t('admin.schemaNew');
    const actions = document.createElement('span');
    actions.className = 'admin-schema-actions';
    actions.append(
        schemaButton('fa-arrow-up', t('admin.schemaUp'), () => { if (moveItem(fields, index, -1)) { markSchemaDirty(); renderSchemaEditor(); } }, { disabled: index === 0 }),
        schemaButton('fa-arrow-down', t('admin.schemaDown'), () => { if (moveItem(fields, index, 1)) { markSchemaDirty(); renderSchemaEditor(); } }, { disabled: index === fields.length - 1 }),
        schemaButton('fa-trash', t('admin.schemaRemove'), () => {
            if (saved && !window.confirm(t('admin.schemaRemoveConfirm', { key: field.key }))) return;
            fields.splice(index, 1);
            markSchemaDirty();
            renderSchemaEditor();
        }, { disabled: field.key === 'displayName' })
    );
    head.append(key, type, id, actions);
    card.append(head, schemaTextInputs(field.label, value => { field.label = value; }, t('admin.schemaLabel')));

    const extras = document.createElement('div');
    extras.className = 'admin-schema-extras';
    const required = document.createElement('label');
    const box = document.createElement('input');
    Object.assign(box, { type: 'checkbox', checked: field.required === true });
    box.addEventListener('change', () => {
        if (box.checked) field.required = true;
        else delete field.required;
        markSchemaDirty();
    });
    required.append(box, ` ${t('admin.schemaRequired')}`);
    extras.append(required);
    const fieldType = field.type || 'string';
    if (field.key !== 'displayName') {
        const visibility = document.createElement('select');
        visibility.className = 'setting-select';
        visibility.setAttribute('aria-label', t('admin.schemaVisibility'));
        visibility.title = t('admin.schemaVisibility');
        for (const [value, label] of [['all', t('admin.schemaVisibleAll')], ['matches', t('admin.schemaVisibleMatches')], ['friends', t('admin.schemaVisibleFriends')]]) {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = `${t('admin.schemaVisibility')}: ${label}`;
            option.selected = (field.visibility || 'all') === value;
            visibility.append(option);
        }
        visibility.addEventListener('change', () => {
            if (visibility.value === 'all') delete field.visibility;
            else field.visibility = visibility.value;
            markSchemaDirty();
        });
        extras.append(visibility);
    }
    if (SCHEMA_FILTER_TYPES.includes(fieldType)) {
        const filter = document.createElement('label');
        const check = document.createElement('input');
        Object.assign(check, { type: 'checkbox', checked: field.filterable !== false });
        check.addEventListener('change', () => {
            if (check.checked) delete field.filterable;
            else field.filterable = false;
            markSchemaDirty();
        });
        filter.append(check, ` ${t('admin.schemaFilterable')}`);
        extras.append(filter);
    }
    const numberInput = (key, label, { min = undefined } = {}) => {
        const input = document.createElement('input');
        Object.assign(input, { type: 'number', value: field[key] ?? '', className: 'setting-input w-28', placeholder: label });
        if (min !== undefined) input.min = min;
        input.setAttribute('aria-label', label);
        input.addEventListener('input', () => {
            if (input.value.trim() === '') delete field[key];
            else field[key] = Number(input.value);
            markSchemaDirty();
        });
        return input;
    };
    if (SCHEMA_TEXT_TYPES.includes(fieldType)) extras.append(numberInput('maxLength', t('admin.schemaMaxLength'), { min: 1 }));
    if (fieldType === 'measure') {
        const unit = document.createElement('input');
        Object.assign(unit, { type: 'text', value: field.unit || '', maxLength: 10, className: 'setting-input w-24', placeholder: t('admin.schemaUnit') });
        unit.setAttribute('aria-label', t('admin.schemaUnit'));
        unit.title = t('admin.schemaUnitHint');
        unit.addEventListener('input', () => {
            if (unit.value.trim()) field.unit = unit.value.trim();
            else delete field.unit;
            markSchemaDirty();
        });
        extras.append(unit);
    }
    if (SCHEMA_BOUNDED_TYPES.includes(fieldType)) {
        for (const bound of ['min', 'max']) {
            const label = fieldType === 'date' ? (bound === 'min' ? t('admin.schemaMinAge') : t('admin.schemaMaxAge')) : SCHEMA_BOUND_LABELS[bound]();
            const input = document.createElement('input');
            Object.assign(input, { type: 'number', value: field[bound] ?? '', className: 'setting-input w-28', placeholder: label });
            input.setAttribute('aria-label', label);
            input.addEventListener('input', () => {
                if (input.value.trim() === '') delete field[bound];
                else field[bound] = Number(input.value);
                markSchemaDirty();
            });
            extras.append(input);
        }
    }
    card.append(extras);
    // Hinweis, Abschnitt, Platzhalter (je Sprache), eingeklappt.
    const more = document.createElement('details');
    more.className = 'admin-schema-more';
    if (Object.keys(SCHEMA_TEXT_OPTIONS).some(key => field[key])) more.open = true;
    const summary = document.createElement('summary');
    summary.textContent = t('admin.schemaMore');
    more.append(summary);
    for (const [key, label] of Object.entries(SCHEMA_TEXT_OPTIONS)) {
        more.append(schemaTextInputs(field[key], value => {
            if (value) field[key] = value;
            else delete field[key];
        }, label()));
    }
    card.append(more);
    if (field.key !== 'displayName') card.append(schemaConditionEditor(draftResolved(adminState.schemaMode), field));
    if (SCHEMA_OPTION_TYPES.includes(field.type)) card.append(schemaOptionsEditor(field, saved));
    return card;
}

// Bedingung (Board T42 P5): Feld nur zeigen, wenn eine Auswahl bestimmte Werte hat bzw. Ja/Nein passt.
const schemaOptionValue = option => String(option && typeof option === 'object' ? option.value : option);

function schemaConditionEditor(fields, field) {
    const box = document.createElement('div');
    box.className = 'admin-schema-condition';
    const parents = fields.filter(entry => entry !== field && ['select', 'multiselect', 'boolean'].includes(entry.type));
    const parentSelect = document.createElement('select');
    parentSelect.className = 'setting-select';
    parentSelect.setAttribute('aria-label', t('admin.schemaShowIf'));
    for (const [value, label] of [['', t('admin.schemaShowAlways')], ...parents.map(entry => [entry.key, t('admin.schemaShowIfField', { label: localizedText(entry.label) || entry.key })])]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        option.selected = (field.showIf?.field || '') === value;
        parentSelect.append(option);
    }
    parentSelect.addEventListener('change', () => {
        const parent = parents.find(entry => entry.key === parentSelect.value);
        if (!parent) delete field.showIf;
        else field.showIf = parent.type === 'boolean' ? { field: parent.key, equals: true } : { field: parent.key, in: [] };
        markSchemaDirty();
        renderSchemaEditor();
    });
    box.append(parentSelect);
    const parent = parents.find(entry => entry.key === field.showIf?.field);
    if (parent?.type === 'boolean') {
        const equals = document.createElement('select');
        equals.className = 'setting-select';
        equals.setAttribute('aria-label', t('admin.schemaShowIfValue'));
        for (const [value, label] of [['true', t('admin.schemaYes')], ['false', t('admin.schemaNo')]]) {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = label;
            option.selected = String(field.showIf.equals) === value;
            equals.append(option);
        }
        equals.addEventListener('change', () => {
            field.showIf = { field: parent.key, equals: equals.value === 'true' };
            markSchemaDirty();
        });
        box.append(equals);
    } else if (parent) {
        const values = document.createElement('span');
        values.className = 'admin-checkboxes';
        const chosen = new Set(field.showIf.in || []);
        for (const option of parent.options || []) {
            const value = schemaOptionValue(option);
            if (!value) continue;
            const label = document.createElement('label');
            const check = document.createElement('input');
            Object.assign(check, { type: 'checkbox', value, checked: chosen.has(value) });
            check.addEventListener('change', () => {
                if (check.checked) chosen.add(value);
                else chosen.delete(value);
                field.showIf = { field: parent.key, in: [...chosen] };
                markSchemaDirty();
            });
            label.append(check, ` ${localizedText(option?.label) || value}`);
            values.append(label);
        }
        box.append(values);
    }
    return box;
}

function schemaOptionsEditor(field, saved) {
    const box = document.createElement('div');
    box.className = 'admin-schema-options';
    const title = document.createElement('span');
    title.className = 'setting-desc';
    title.textContent = t('admin.schemaOptions');
    box.append(title);
    // Optionen als Objekte bearbeiten ({ id, value, label }); Text-Optionen werden dabei umgewandelt.
    field.options = (field.options || []).map(option => (option && typeof option === 'object' ? option : { value: String(option) }));
    const savedValues = new Set();
    if (saved) {
        const before = editableSchemaFields('saved').find(entry => entry.key === field.key);
        (before?.options || []).forEach(option => savedValues.add(String(option && typeof option === 'object' ? option.value : option)));
    }
    field.options.forEach((option, index) => {
        const row = document.createElement('div');
        row.className = 'admin-schema-option';
        const value = document.createElement('input');
        Object.assign(value, { type: 'text', value: option.value ?? '', maxLength: 200, className: 'setting-input font-mono', readOnly: savedValues.has(option.value) });
        value.setAttribute('aria-label', t('admin.schemaOptionValue'));
        value.placeholder = t('admin.schemaOptionValue');
        value.addEventListener('input', () => {
            option.value = value.value;
            markSchemaDirty();
        });
        row.append(value, schemaTextInputs(option.label, text => {
            if (text) option.label = text;
            else delete option.label;
        }, t('admin.schemaOptionLabel')));
        row.append(
            schemaButton('fa-arrow-up', t('admin.schemaUp'), () => { if (moveItem(field.options, index, -1)) { markSchemaDirty(); renderSchemaEditor(); } }, { disabled: index === 0 }),
            schemaButton('fa-trash', t('admin.schemaRemove'), () => {
                field.options.splice(index, 1);
                markSchemaDirty();
                renderSchemaEditor();
            })
        );
        box.append(row);
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'btn-secondary';
    add.textContent = t('admin.schemaAddOption');
    add.addEventListener('click', () => {
        field.options.push({ value: '' });
        markSchemaDirty();
        renderSchemaEditor();
    });
    box.append(add);
    return box;
}

function addSchemaField() {
    if (!adminState.schema) return;
    const fields = editableSchemaFields('draft');
    let number = fields.length + 1;
    while (fields.some(field => field.key === `field${number}`)) number += 1;
    fields.push({ key: `field${number}`, label: { de: '', en: '' }, type: 'string' });
    markSchemaDirty();
    renderSchemaEditor();
    document.querySelector(`[data-schema-key="field${number}"] input`)?.focus();
}

// Vorschau: so sieht das Formular in der App aus (nur Anzeige).
function renderSchemaPreview() {
    const preview = document.getElementById('admin-schema-preview');
    if (!preview || !adminState.schema) return;
    const fields = draftResolved(adminState.schemaMode);
    preview.replaceChildren(...fields.flatMap(field => {
        const parts = [];
        if (field.section) {
            const heading = document.createElement('h4');
            heading.className = 'profile-section-title';
            heading.textContent = localizedText(field.section);
            parts.push(heading);
        }
        const row = document.createElement('label');
        row.className = 'admin-schema-preview-row';
        const label = document.createElement('span');
        label.className = 'setting-title';
        label.textContent = `${localizedText(field.label) || field.key}${field.required ? ' *' : ''}`;
        if (field.showIf?.field) label.textContent += ` (${t('admin.schemaShowIfField', { label: field.showIf.field })})`;
        let control;
        if (SCHEMA_OPTION_TYPES.includes(field.type)) {
            control = document.createElement('span');
            control.className = 'admin-schema-preview-chips';
            control.textContent = (field.options || []).map(option => localizedText(option?.label) || (option && typeof option === 'object' ? option.value : option)).join(' · ') || '–';
        } else if (field.type === 'boolean') {
            control = document.createElement('span');
            control.className = 'admin-schema-preview-chips';
            control.textContent = `${t('admin.schemaYes')} · ${t('admin.schemaNo')}`;
        } else {
            control = document.createElement(field.type === 'description' ? 'textarea' : 'input');
            control.className = 'setting-input w-full';
            control.disabled = true;
            if (field.type === 'date') control.type = 'date';
            const bounds = [field.min, field.max].filter(value => value !== undefined).join(' – ');
            control.placeholder = localizedText(field.placeholder) || [bounds, field.type === 'range' ? t('admin.schemaTypeRange') : '', field.unit || ''].filter(Boolean).join(' ');
        }
        row.append(label, control);
        if (field.hint) {
            const hint = document.createElement('span');
            hint.className = 'profile-field-hint';
            hint.textContent = localizedText(field.hint);
            row.append(hint);
        }
        parts.push(row);
        return parts;
    }));
}

async function saveSchema(method) {
    const status = document.getElementById('admin-schema-status');
    const error = document.getElementById('admin-schema-error');
    error.classList.add('hidden');
    if (method === 'DELETE' && !window.confirm(t('admin.schemaResetConfirm'))) return;
    try {
        const { setting } = await adminApi('config/PROFILE_SCHEMAS', { method, body: method === 'PUT' ? { value: adminState.schema.draft } : undefined });
        adminState.schemaDirty = false;
        status.textContent = t('admin.schemaSaved');
        if (setting) await refreshSchema();
    } catch (problem) {
        error.textContent = t('admin.settingRejected', { reason: problem.message });
        error.classList.remove('hidden');
    }
}

function discardSchema() {
    adminState.schemaDirty = false;
    document.getElementById('admin-schema-status').textContent = '';
    refreshSchema().catch(handlePanelError);
}

// Fortgeschritten: das ganze Schema als JSON uebernehmen.
function applySchemaJson() {
    const error = document.getElementById('admin-schema-error');
    try {
        const value = JSON.parse(document.getElementById('admin-schema-json').value);
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('JSON object expected');
        adminState.schema.draft = value;
        error.classList.add('hidden');
        markSchemaDirty();
        renderSchemaEditor();
    } catch (problem) {
        error.textContent = t('admin.settingRejected', { reason: problem.message });
        error.classList.remove('hidden');
    }
}

// ----- Ereignisse (keine Inline-Handler, CSP) -----
document.addEventListener('click', event => {
    const target = event.target.closest('[data-admin-action], [data-admin-tab], [data-admin-range], [data-admin-report-status], [data-admin-gif-status]');
    if (!target) return;
    if (target.dataset.adminGifStatus) {
        adminState.gifStatus = target.dataset.adminGifStatus;
        document.querySelectorAll('[data-admin-gif-status]').forEach(button => button.classList.toggle('is-active', button === target));
        return refreshGifs().catch(handlePanelError);
    }
    if (target.dataset.adminReportStatus) {
        adminState.reportStatus = target.dataset.adminReportStatus;
        document.querySelectorAll('[data-admin-report-status]').forEach(button => button.classList.toggle('is-active', button === target));
        return refreshReports().catch(handlePanelError);
    }
    if (target.dataset.adminTab) return selectTab(target.dataset.adminTab);
    if (target.dataset.adminRange) {
        adminState.range = target.dataset.adminRange;
        document.querySelectorAll('[data-admin-range]').forEach(button => button.classList.toggle('is-active', button === target));
        return refreshLoad().catch(handlePanelError);
    }
    const action = target.dataset.adminAction;
    if (action === 'login') adminLogin();
    else if (action === 'logout') adminLogout();
    else if (action === 'add-passkey') addPasskey();
    else if (action === 'remove-passkey') removePasskey(target.dataset.passkeyId);
    else if (action === 'add-ban') addBan();
    else if (action === 'queue-clear-expired') clearQueue('expired');
    else if (action === 'queue-clear-all') clearQueue('all');
    else if (action === 'queue-clear-recipient') clearQueue('recipient', target.dataset.recipientId);
    else if (action === 'resolve-report') resolveReport(target.dataset.reportId, target.dataset.reportAction);
    else if (action === 'lift-ban') liftBan(target.dataset.banKind, target.dataset.banValue);
    else if (action === 'gif') updateGif(target.dataset.gifId, target.dataset.gifAction);
    else if (action === 'wallet-csr') createWalletCsr();
    else if (action === 'schema-add-field') addSchemaField();
    else if (action === 'schema-save') saveSchema('PUT');
    else if (action === 'schema-reset') saveSchema('DELETE');
    else if (action === 'schema-add-builtin') addBuiltinFields();
    else if (action === 'schema-discard') discardSchema();
    else if (action === 'schema-json') applySchemaJson();
    else if (action === 'add-sticker-pack') addStickerPack().catch(error => window.alert(error.message));
    else if (action === 'remove-sticker-pack') removeStickerPack(target.dataset.packId).catch(error => window.alert(error.message));
});
window.addEventListener('resize', () => adminState.tab === 'load' && renderLoad());
document.addEventListener('DOMContentLoaded', adminStart);
