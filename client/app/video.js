// ================= VIDEOS (nur P2P) =================
// Die Nachricht traegt nur ein kleines Vorschaubild (`snapData`, wie "Als Bild senden"), die Laenge
// und Groesse (`video`) sowie `original: { size, sha256, mime }`. Das Video selbst geht wie ein
// Originalbild (originals.js) ausschliesslich ueber den verschluesselten DataChannel (P2P oder TURN),
// nie ueber den Router-Cache. Der Empfaenger prueft den SHA-256 und speichert es verschluesselt.
const VIDEO_MAX_BYTES = 25 * 1024 * 1024;
const VIDEO_POSTER_EDGE = 480;
const VIDEO_MIME_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'];
const VIDEO_POSTER_TIMEOUT_MS = 10000;

function isSafeInlineVideo(value) {
    return typeof value === 'string' && /^data:video\/(?:mp4|webm|quicktime|ogg);base64,/i.test(value.slice(0, 40));
}

function pickChatVideo() {
    const peerId = state.activeChatPeerId;
    if (!peerId) return;
    const allowance = getPeerChatAllowance(peerId);
    if (allowance && (!allowance.allowed || !allowance.images)) {
        showToast(allowance.reason || t('video.videosAreOnlyAllowedAfter'), 'info');
        return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = VIDEO_MIME_TYPES.join(',');
    input.onchange = () => {
        const file = input.files?.[0];
        if (file) sendVideoFile(file).catch(error => {
            logDebug(`Video senden fehlgeschlagen: ${error.message}`);
            showToast(t('video.couldNotBeSent'), 'error');
        });
    };
    input.click();
}

async function sendVideoFile(file) {
    if (!VIDEO_MIME_TYPES.includes(file.type)) {
        showToast(t('video.thisVideoFormatIsNot'), 'error');
        return;
    }
    if (file.size > VIDEO_MAX_BYTES) {
        showToast(t('video.tooLargeAtMost', { value: Math.round(VIDEO_MAX_BYTES / 1024 / 1024) }), 'error');
        return;
    }
    // Vorbereiten (Vorschaubild, kodieren, Pruefsumme) im Hintergrund mit Platzhalter im Chat (Board T41).
    const peerId = state.activeChatPeerId;
    return sendInBackground(peerId, 'video', async () => {
        const url = URL.createObjectURL(file);
        let poster;
        try {
            poster = await captureVideoPoster(url);
        } finally {
            URL.revokeObjectURL(url);
        }
        const dataUrl = await mediaBlobToDataUrl(file);
        if (!isSafeInlineVideo(dataUrl)) throw new Error('Unerwartetes Videoformat.');
        const meta = { size: dataUrl.length, sha256: await sha256Base64(dataUrl), mime: file.type };
        return sendChatMessage(poster.dataUrl, '', null, null, {
            peerId,
            asImage: true,
            original: { dataUrl, meta },
            video: { duration: Math.round(poster.duration * 10) / 10, w: poster.w, h: poster.h }
        });
    });
}

// Erstes Bild (bei 0,1 s) als JPEG-Vorschau, dazu Laenge und Groesse.
function captureVideoPoster(url) {
    return new Promise((resolve, reject) => {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        const timer = setTimeout(() => reject(new Error('Video nicht lesbar.')), VIDEO_POSTER_TIMEOUT_MS);
        video.onerror = () => {
            clearTimeout(timer);
            reject(new Error('Video nicht lesbar.'));
        };
        video.onloadedmetadata = () => {
            video.currentTime = Math.min(0.1, (video.duration || 0) / 2);
        };
        video.onseeked = () => {
            clearTimeout(timer);
            const scale = Math.min(1, VIDEO_POSTER_EDGE / Math.max(video.videoWidth, video.videoHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
            let quality = 0.75;
            let dataUrl = canvas.toDataURL('image/jpeg', quality);
            while (dataUrl.length > SNAP_MAX_DATA_URL_LENGTH && quality > 0.3) {
                quality -= 0.15;
                dataUrl = canvas.toDataURL('image/jpeg', quality);
            }
            resolve({ dataUrl, duration: Number.isFinite(video.duration) ? video.duration : 0, w: video.videoWidth, h: video.videoHeight });
        };
        video.src = url;
    });
}

function isVideoAvailable(message) {
    return (typeof isOwnNode === 'function' ? isOwnNode(message.senderId) : message.senderId === state.myProfile.id) || Boolean(message.originalReady);
}

// Vorschaubild mit Abspiel-Symbol und Laenge; ohne Video ein Hinweis auf die direkte Uebertragung.
function renderVideoMessage(bubble, message, isMine) {
    const frame = document.createElement('div');
    frame.className = 'relative cursor-pointer mb-1.5';
    frame.dataset.video = message.id;
    if (isSafeInlineImage(message.snapData)) {
        frame.appendChild(createSecureImage(message.snapData, 'w-48 sm:w-64 rounded-xl border border-slate-900/50', message.imageSize || message.video, { own: isMine, reuseKey: `video:${message.id}` }));
    }
    const overlay = document.createElement('div');
    overlay.className = 'absolute inset-0 flex items-center justify-center pointer-events-none';
    overlay.innerHTML = '<span class="w-12 h-12 rounded-full bg-black/55 text-white flex items-center justify-center"><i class="fa-solid fa-play"></i></span>';
    const duration = document.createElement('span');
    duration.className = 'absolute bottom-1.5 right-2 text-[11px] text-white bg-black/55 rounded-sm px-1 pointer-events-none';
    duration.textContent = formatVoiceDuration(message.video?.duration);
    frame.append(overlay, duration);
    frame.onclick = event => {
        event.stopPropagation();
        openChatVideo(message).catch(logBackgroundError('openChatVideo'));
    };
    bubble.appendChild(frame);
    if (message.text) {
        const caption = document.createElement('div');
        caption.className = 'opacity-90';
        caption.textContent = message.text;
        bubble.appendChild(caption);
    }
    if (!isVideoAvailable(message)) {
        const badge = document.createElement('div');
        badge.className = 'text-[11px] opacity-75';
        badge.dataset.originalBadge = message.id;
        badge.textContent = t('video.arrivesOverDirectConnection');
        bubble.appendChild(badge);
        renderOriginalProgress(message.id);
    }
}

async function openChatVideo(message) {
    if (!isVideoAvailable(message)) {
        showToast(t('video.isOnlySentDirectly'), 'info');
        const peerId = state.activeChatPeerId;
        if (peerId) {
            // Schwarm (T36 P3): offene Quellen fragen, sonst zum Absender verbinden.
            requestMissingOriginals(peerId).catch(logBackgroundError('openChatVideo'));
            if (!isSecureChannelOpen(message.senderId)) initiateP2PConnection(message.senderId).catch(logBackgroundError('openChatVideo'));
        }
        return;
    }
    const data = await loadOriginal(message.id);
    if (!isSafeInlineVideo(data)) {
        showToast(t('video.notFound'), 'error');
        return;
    }
    const sender = (typeof isOwnNode === 'function' ? isOwnNode(message.senderId) : message.senderId === state.myProfile.id) ? 'Du' : getPeerPresentation(message.senderId).name || HIDDEN_PEER_NAME;
    openVideoViewer(data, {
        allowSave: canDownloadMedia(message),
        title: sender,
        meta: [message.timestamp, formatVoiceDuration(message.video?.duration)].filter(Boolean).join(' · ')
    });
}

// ----- Video-Viewer (Vollbild wie der Bildbetrachter) -----
const VIDEO_VIEWER_CLOSE_THRESHOLD = 110;
const videoViewer = { url: null, drag: null };

function openVideoViewer(dataUrl, { title = '', meta = '', allowSave = false } = {}) {
    const root = document.getElementById('video-viewer');
    const video = document.getElementById('video-viewer-video');
    releaseVideoViewerSource();
    videoViewer.blob = mediaDataUrlToBlob(dataUrl);
    videoViewer.url = URL.createObjectURL(videoViewer.blob);
    document.getElementById('video-viewer-save')?.classList.toggle('hidden', !allowSave);
    document.getElementById('video-viewer-share')?.classList.toggle('hidden', !allowSave || !canShareFiles());
    document.getElementById('video-viewer-title').textContent = title;
    document.getElementById('video-viewer-meta').textContent = meta;
    video.style.transform = '';
    root.style.backgroundColor = '';
    video.src = videoViewer.url;
    if (root.classList.contains('hidden')) {
        root.classList.remove('hidden');
        pushModalEntry('video', hideVideoViewer);
    }
    video.play().catch(() => {
        // Autoplay kann blockiert sein, die Steuerung bleibt sichtbar.
    });
}

function releaseVideoViewerSource() {
    const video = document.getElementById('video-viewer-video');
    if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
    }
    if (videoViewer.url) URL.revokeObjectURL(videoViewer.url);
    videoViewer.url = null;
    videoViewer.blob = null;
    document.getElementById('video-viewer-save')?.classList.add('hidden');
    document.getElementById('video-viewer-share')?.classList.add('hidden');
}

function videoViewerFile() {
    const blob = videoViewer.blob;
    if (!blob) return null;
    const extension = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }[blob.type.split(';')[0]] || 'mp4';
    return new File([blob], `opengrid-${Date.now()}.${extension}`, { type: blob.type.split(';')[0] || 'video/mp4' });
}

function saveViewerVideo() {
    if (document.getElementById('video-viewer-save')?.classList.contains('hidden')) return;
    const file = videoViewerFile();
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function shareViewerVideo() {
    if (document.getElementById('video-viewer-share')?.classList.contains('hidden')) return;
    const file = videoViewerFile();
    if (!file || !navigator.canShare?.({ files: [file] })) {
        showToast(t('viewer.sharingFailed'), 'error');
        return;
    }
    try {
        await navigator.share({ files: [file] });
    } catch (error) {
        if (error?.name === 'AbortError') return;
        logDebug(`Video sharing failed: ${error.message}`);
        showToast(t('viewer.sharingFailed'), 'error');
    }
}

function isVideoViewerOpen() {
    return !document.getElementById('video-viewer')?.classList.contains('hidden');
}

function closeVideoViewer() {
    if (!isVideoViewerOpen()) return;
    dismissModalEntry('video', hideVideoViewer);
}

function hideVideoViewer() {
    releaseVideoViewerSource();
    document.getElementById('video-viewer')?.classList.add('hidden');
}

// Nach unten ziehen schliesst (wie im Bildbetrachter); die Steuerleiste unten bleibt bedienbar.
function initVideoViewer() {
    const stage = document.getElementById('video-viewer-stage');
    const video = document.getElementById('video-viewer-video');
    const root = document.getElementById('video-viewer');
    if (!stage || !video) return;
    stage.addEventListener('pointerdown', event => {
        const box = video.getBoundingClientRect();
        if (event.target === video && event.clientY > box.bottom - 64) return;
        videoViewer.drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, deltaY: 0, active: false };
    });
    stage.addEventListener('pointermove', event => {
        const drag = videoViewer.drag;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const deltaX = event.clientX - drag.startX;
        const deltaY = event.clientY - drag.startY;
        if (!drag.active) {
            if (Math.abs(deltaY) < 10 || deltaY < Math.abs(deltaX)) return;
            drag.active = true;
            try {
                stage.setPointerCapture(event.pointerId);
            } catch {
                // Pointer schon weg.
            }
        }
        drag.deltaY = Math.max(0, deltaY);
        // Einmal je Bild zeichnen (gestures.js).
        setStylesNextFrame(video, { transition: 'none', transform: `translate3d(0, ${drag.deltaY}px, 0) scale(${1 - Math.min(0.2, drag.deltaY / 1500)})` });
        setStylesNextFrame(root, { backgroundColor: `rgb(0 0 0 / ${1 - Math.min(0.6, drag.deltaY / 400)})` });
    });
    const finish = event => {
        const drag = videoViewer.drag;
        if (!drag || drag.pointerId !== event.pointerId) return;
        videoViewer.drag = null;
        if (!drag.active) return;
        if (event.type !== 'pointercancel' && drag.deltaY >= VIDEO_VIEWER_CLOSE_THRESHOLD) {
            cancelFrameStyles(video);
            cancelFrameStyles(root);
            closeVideoViewer();
            return;
        }
        springBack(video, 200);
        cancelFrameStyles(root);
        root.style.backgroundColor = '';
    };
    stage.addEventListener('pointerup', finish);
    stage.addEventListener('pointercancel', finish);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isVideoViewerOpen()) {
            event.preventDefault();
            closeVideoViewer();
        }
    }, true);
}
