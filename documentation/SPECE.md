# Technische Spezifikation

## 1. Komponentenstruktur

- `server/app.js` implementiert die HTTP- und REST-Routen.
- `server/database.js` kapselt eine lokale SQLite-Datenbank.
- `server/signaling.js` verwaltet aktive WebSocket-Verbindungen und leitet
  WebRTC-Signaling-Nachrichten weiter.
- `client/grid.client.js` kapselt Discovery, Heartbeats und den
  Signaling-Client.
- `client/p2p.client.js` kapselt WebRTC, DataChannels und das verschluesselte
  P2P-Protokoll; `client/delivery.client.js` Chat-Sync, Sende-Queue und
  Pfad C.
- `client/crypto.client.js` stellt gemeinsame Kodierungsfunktionen fuer
  Web-Crypto-Payloads bereit.
- `index.html` enthaelt nur noch das HTML-Markup der App-Shell.
- `client/app/*.js` enthaelt die UI-Logik als klassische Skripte (globaler
  Scope, Reihenfolge wie in `index.html`): `config.js` (Konfiguration,
  `state`), `storage.js` (IndexedDB, Chat-Operationen), `profile.js`
  (Profil, Medien, Onboarding), `chat.js` (Modal, Chat),
  `chat-tools.js` (Antworten, Reaktionen, Suche, Kontaktleiste), `snaps.js`
  (Snaps, Kamera), `actions.js` (deklarative Aktionen, siehe unten),
  `settings.js` (Debug, Schluessel, Toasts, Tabs, Sichtbarkeit),
  `router.js` (Client-Routen, History), `viewer.js` (Bildbetrachter),
  `albums.js` (Alben, Medienuebersicht), `push.js` (Web Push), `main.js`
  (Start). `client/geohash.client.js` kodiert den eigenen Standort.
- `client/styles.css` enthaelt eigene Styles, `client/tailwind.input.css` die
  Tailwind-Konfiguration (Tailwind 4, CSS statt JS-Datei).
- Der Server liefert nur Dateien aus der festen Liste `clientAssetFiles` in
  `server/app.js` aus; neue Client-Dateien muessen dort eingetragen werden.
- Thema und Akzentfarbe (`client/app/theme.js`, im `<head>` geladen, damit
  nichts aufflackert): `localStorage` `opengrid-theme` (`system`, `light`,
  `dark`) und `opengrid-accent` (`{ hue, saturation }`). Tailwind bezieht
  `slate` und `brand` aus CSS-Variablen (`@theme inline` mit
  `rgb(var(--slate-500))`, Transparenz per `color-mix`,
  `client/tailwind.input.css`); `:root` enthaelt die dunklen Standardwerte,
  `:root.theme-light` eine angepasste helle slate-Skala (Seite hellgrau,
  Karten weiss, Text dunkel). Die Akzentpalette 50-950 wird aus Farbton und
  Saettigung per HSL berechnet. Einstellung: Farbrad (Winkel = Farbton,
  Abstand zur Mitte = Saettigung) plus Vorgaben, "Standard" setzt zurueck.
- Schriftgroesse im Chat: `localStorage` `opengrid-chat-font-size`
  (`small` 13 px, `normal` 15 px, `large` 17 px, `xlarge` 19 px) setzt die
  CSS-Variable `--chat-font-size`.
- Start (`client/app/main.js`): Nur Datenbank, Speicherverschluesselung,
  eigenes Profil, Identitaetsschluessel und Signaling sind kritisch. Alle
  anderen Schritte laufen ueber `runStartupStep` mit Fallback; Fehler werden
  protokolliert, die App startet trotzdem und meldet "Einige Funktionen
  konnten nicht geladen werden". Hintergrund-Promises loggen Fehler mit Kontext
  (`logBackgroundError`), `unhandledrejection` und `error` landen im Debug-Log.
- Debug-Modus: `CONFIG.DEBUG_MODE` kommt aus `localStorage`
  (`opengrid-debug-mode` = `on`/`off`, Standard aus). Ist er an, traegt
  `<html>` die Klasse `debug-on`. Elemente mit der Klasse `debug-only` sind
  sonst per CSS ausgeblendet. Technische Toasts laufen ueber
  `showDebugToast()` und erscheinen nur im Debug-Modus.
- Navigation: `switchTab()` steuert die Ansichten und markiert alle Knoepfe mit
  passendem `data-tab-btn` (Header-Navigation auf dem Desktop,
  Bottom-Navigation auf Smartphones).
- Verbindungshinweis: `updateConnectivityIndicator` (`settings.js`) zeigt nach
  4 s ohne Netz oder WebSocket die Icons `.offline-indicator` (Kopfzeile,
  Chat-Kopf); ohne `navigator.onLine` sofort.
- Chat-Wechsel (`client/app/chat-switch.js`): im offenen Chat zum vorherigen
  oder naechsten Chat derselben Liste (`visibleChatPeerIds`, Reihenfolge wie
  die Chatliste). Einstellung `keys`/`chat-switch-settings`
  (`{ enabled, style }`, Standard an + `bar`): `bar` = Avatar-Leiste unter der
  Kontaktleiste, `arrows` = Pfeile in der Kontaktleiste, `swipe` = seitlich
  wischen auf der Kontaktleiste (ab 70 px; nicht auf Nachrichten, dort heisst
  wischen "antworten"). Ein Wechsel ersetzt den History-Eintrag.
- Album-Knopf (`chat-tools.js`): in Chats der Liste `social` versteckt;
  600 ms langer Druck auf "Snap" zeigt ihn fuer den aktuellen Chat
  (`state.albumButtonRevealedFor`) und unterdrueckt den Klick auf die Kamera.
- Originalbilder (`client/app/originals.js`): "Als Bild senden" mit
  "Original" schickt die Vorschau wie gewohnt (`snapData`, max. 70 KB, auch
  ueber Pfad C) und `message.original = { size, sha256, mime }`. Das Original
  (JPEG 0.95, max. 4096 px, per Canvas neu kodiert, also ohne EXIF; mit
  Wasserzeichen, wenn eingeschaltet) liegt beim Absender in `media/orig_<id>`.
  Der Empfaenger fragt es nur ueber einen offenen DataChannel an
  (`ORIGINAL_REQUEST { messageId }`), der Absender liefert
  `ORIGINAL_CHUNK { messageId, index, total, data }` (64 KB, max. 240 Stuecke,
  Pause ab 1 MB `bufferedAmount`). Nie ueber Pfad C. Nach dem Zusammensetzen
  prueft der Empfaenger Laenge und SHA-256 und speichert es verschluesselt
  (`originalReady`). Haengt eine Uebertragung, wird nach 60 s neu angefragt
  (bei jedem Verbindungsaufbau).
- Sprachnachrichten (`client/app/voice.js`): Aufnahme per MediaRecorder
  (Opus, ca. 12 kbit/s, max. 15 min). `message.audioData` ist eine Data-URL
  `data:audio/...;base64,` mit den ersten 60 s (max. 160 000 Zeichen),
  `audioDuration` die Gesamtlaenge in Sekunden, optional `transcript` (max.
  2000 Zeichen). Der Anfang geht wie jede Nachricht per P2P oder Pfad C (dafuer
  erlaubt `/api/cache` 256 KB Ciphertext). Ist die Aufnahme laenger, startet
  bei 60 s ein zweiter Recorder; dieser Rest ist eine eigene, abspielbare Datei
  und geht als `original = { size, sha256, mime: 'audio/...' }` (max. 6 MB)
  ueber den Original-Weg, also nur P2P/TURN; `audioSplitAt` ist die Sekunde des
  Wechsels. Der Empfaenger spielt den Anfang sofort; fehlt der Rest am Ende des
  Anfangs, wartet die Wiedergabe, fordert ihn an (baut P2P auf) und spielt
  weiter, sobald er geprueft gespeichert ist (`onVoiceRestReady`). Player:
  Tippen/Ziehen auf der Leiste springt (`seekVoicePlayback`; in den Rest nur,
  wenn er da ist, sonst bis zur Grenze und anfragen; pausiert bleibt
  pausiert), Knopf 1x/1,5x/2x setzt `playbackRate` fuer alle Sprachnachrichten
  (`localStorage` `opengrid-voice-rate`). Beim Neuzeichnen setzt
  `applyVoicePlayerState` den Stand direkt am neuen Element (vorher erst beim
  naechsten Zeit-Update: Flackern). Am Maximum
  stoppt die Aufnahme nur, gesendet wird nie automatisch. Der Text entsteht
  nur, wenn der Browser lokal verschriftlichen kann (`SpeechRecognition` mit
  `processLocally`, vorher `SpeechRecognition.available(...)` = `available`);
  sonst gibt es keinen Text, nie einen Cloud-Dienst. Abspielen ueber eine
  Blob-URL (`media-src blob:`). Zaehlt wie Bilder fuer die
  Chat-Berechtigungen. Bei leerem Eingabefeld ersetzt das Mikrofon den
  Senden-Knopf.
- Videos (`client/app/video.js`): nur P2P/TURN. Die Nachricht traegt ein
  Vorschaubild (`snapData`, JPEG max. 480 px), `video = { duration, w, h }` und
  `original = { size, sha256, mime }` (`video/mp4|webm|quicktime|ogg`, Datei
  max. 25 MB, als Data-URL max. 36 MB). Das Video selbst laeuft ueber denselben
  Weg wie Originalbilder (`ORIGINAL_REQUEST`/`ORIGINAL_CHUNK`, max. 576
  Stuecke), nie ueber Pfad C; Pruefung per SHA-256, Speicherung verschluesselt.
  Bis dahin zeigt die Nachricht "Video kommt bei direkter Verbindung" mit
  Fortschritt. Abspielen im Video-Viewer (`#video-viewer`, gleiche Optik wie der
  Bildbetrachter: Vollbild schwarz, Kopfzeile mit Absender, Zeit und Laenge;
  nach unten wischen, Esc oder Zurueck schliesst) ueber eine Blob-URL, ohne
  Download-Knopf und Bild-in-Bild; die Blob-URL wird beim Schliessen freigegeben.
- Ablauf nach der ersten Ansicht: der Absender legt `snapSettings.expiry` fest
  (Enum `'15m' | '30m' | '60m' | 'off'`, Standard `30m` bzw.
  `CLIENT_DEFAULTS.snapExpiry`), es geht als `message.snapExpiry` mit dem Snap.
  Der Empfaenger merkt sich `firstViewedAt` bei der ersten Ansicht; nach Ablauf
  wird der Snap geloescht und `SNAP_CONSUMED` gesendet (Timer im offenen Chat,
  sonst beim naechsten Oeffnen). Der Empfaenger zeigt keine Restzeit an.
  Snaps ohne Angabe gelten als `30m`.
- Einmal-Snaps: die Ansicht zaehlt beim Oeffnen (`snapViews` sofort
  gespeichert); nach der letzten Ansicht wird beim Schliessen geloescht und
  `SNAP_CONSUMED` gesendet, war die App weg, beim naechsten Oeffnen des Chats
  (`expireUsedReplaySnaps`). Weiter zum naechsten ungesehenen Snap
  (`advanceReplaySnap`, zeitlich der naechste) per `snapSettings.nextGesture`:
  `doubletap`, `swipe` (seitlich > 80 px) oder `swipeup`.
- Galerie-Mehrfachauswahl (max. 20): erst eine Durchsicht im Medienfenster
  (grosses Bild, seitlich wischen oder Pfeile, Leiste mit allen, einzelne
  entfernen, Art pro Bild Snap/Bild/Secure (vorbelegt wie im Snap-Menue),
  einzelnes Bild im Snap-Editor bearbeiten: Stift -> Editor ohne Kamera,
  "Uebernehmen" bzw. Schliessen fuehrt zurueck; "Alle senden (N)"), dann jedes
  Bild als eigener Snap, Secure Snap, Bild oder Foto-Status
  (`sendPickedImages`, `renderPickedReview`, `editPickedImage`,
  `sendPickedReview`).
- `SNAP_SAVED { messageId }` (Chat-Operation, vom Empfaenger eines Einmal-Snaps
  beim Speichern): der Absender markiert `savedByPeer` und zeigt einen Hinweis.
- Listen-Wechsel (`chat-switch.js`): Knopf neben dem Titel der Chatliste,
  `keys`/`list-switch-settings` `{ enabled, behavior }`: `mode` wechselt den
  App-Modus zur anderen Seite (zuletzt genutzter Modus, `appModeSettings.
  lastSocialMode`/`lastDiscoveryMode`), `view` zeigt nur die andere Liste
  (`state.chatListScopeOverride`, mit "Modus wechseln"; Tab-Wechsel und Neu
  laden setzen zurueck). Die Status-Leiste folgt der angezeigten Liste.
- Standardwerte vom Router: `/api/config` liefert `clientDefaults` (Env
  `CLIENT_DEFAULTS`, serverseitig gegen erlaubte Schluessel und Werte
  geprueft). Die Einstellungs-Loader nehmen sie, solange kein eigener
  Datensatz existiert (`clientDefault(key, fallback)`).
- Start ueber `/chat/<id>` (Neu laden, Push): `showChatLoadingPlaceholder` zeigt
  sofort das Chat-Layout; der Chat wird direkt nach Datenbank und Chatliste
  geoeffnet (Startschritt "Chat oeffnen"), vor Service Worker, Schluesseln und
  Signaling. Die P2P-Verbindung folgt nach `SOCKET_REGISTERED`. Sicherheitsnetz:
  ist der Chat am Ende des Starts nicht offen oder steht noch der Platzhalter,
  wird er erneut geoeffnet.
- Bildgroesse: `MESSAGE_PUT` traegt bei Bildern `imageSize { w, h }`
  (`measureImage` beim Senden); `createSecureImage` setzt die Canvas-Groesse
  sofort, der Platz ist vor dem Zeichnen reserviert. Ohne Groesse (aeltere
  Nachrichten) haelt ein 4:3-Platzhalter den Platz.
- Scrollposition im Chat (`chat.js`): `state.chatPinned` = man ist unten
  (hoechstens 80 px Abstand). Betreten setzt immer unten; Senden ebenfalls,
  ausser man ist mehr als 1,5 Bildschirmhoehen nach oben gescrollt. Ein
  `MutationObserver` zieht nach, solange man unten klebt (Canvas-Bilder werden
  erst nach dem Zeichnen hoch). Neu-Rendern behaelt sonst die Position. Ab
  einer Bildschirmhoehe Abstand erscheint der Knopf "nach unten".
- Smartphone: `fitChatListPanel` begrenzt die Chatliste auf den Platz bis zur
  unteren Navigation, die Liste scrollt in sich. Der Kurzstatus steht in einer
  eigenen Zeile unter dem Namen.
- Nachrichtenfeld `#chat-input` ist ein `<textarea>`; `fitChatInput` (`chat.js`)
  setzt die Hoehe bis `CHAT_INPUT_MAX_LINES` (5), danach scrollt es.
- Umzug (`transfer.js`, UC-75, Board T31): Buendel `{ format: 'opengrid-transfer',
  version: 1, nodeId, publicKeys, stores, local }` aus den Stores `localProfile`,
  `profiles`, `messages`, `chatOperations`, `keys`, `media`, `albums`,
  `statusUpdates` (ohne `gridPeers`). Mit dem Speicherschluessel Versiegeltes
  (ganzer Datensatz bzw. Feld `sealed`) wird als `__plain` entsiegelt und beim
  Einspielen mit dem Schluessel des neuen Geraets neu versiegelt. Nicht dabei:
  `identity-key`, `profile-cache`, `router-auth`, `app-config`, alle Datensaetze
  mit CryptoKeys (non-extractable), `localStorage` nur `opengrid-*` ohne Node-ID
  und Router-Token. Das neue Geraet behaelt seine Node-ID; die alte wird im
  ganzen Buendel ersetzt, das eigene Profil bekommt eine neue Version (neu
  signiert). `keys`/`transfer-imported = { from, publicKeys, at }` merkt die
  Herkunft. Datei `.opengrid`: `{ format: 'opengrid-transfer-file', kdf:
  { PBKDF2, SHA-256, 600000, salt }, gzip, iv, ciphertext }`, AES-256-GCM,
  gzip per `CompressionStream`. Relay (`server/transfer-relay.js`): `POST
  /api/transfer` (Peer-Token, `X-Peer-Id`, Rohkoerper `application/octet-stream`
  = versiegeltes Buendel mit zufaelligem AES-256-Schluessel K, hoechstens
  `TRANSFER_MAX_MB`, je Peer ein offener Transfer, alle zusammen hoechstens das
  Vierfache) -> `{ id, expiresAt }`; liegt als Datei unter
  `<Datenordner>/transfers/`, nicht im RAM. `GET /api/transfer/:id` ohne
  Anmeldung (ID 128 Bit), genau einmal, danach geloescht; nach 15 Minuten weg,
  beim Neustart alles weg. Code = `<id>.<K base64url>`, Link
  `/transfer#<code>` (Fragment geht nie an den Server, `router.js` merkt ihn als
  `state.pendingTransferCode` und oeffnet die Uebernahme). Fuer alle sichtbar
  (Einstellungen > Medien, beim Einrichten, in der Installations-Anleitung);
  geht zwischen beliebigen Geraeten und Browsern, nicht nur Safari -> App.
- Signierter Umzug (`move.js`): beim Export erzeugt die alte Kopie einen
  Delegations-Schluessel D (ECDSA P-256, extractable) und signiert mit ihrem
  Identitaets-Signaturschluessel `delegation = { type:
  'opengrid-move-delegation', from, delegate: D.pub, createdAt, expiresAt
  (+30 Tage) }`; D privat reist im Buendel (`move`), dazu die eigenen Sperren
  (`blocked`). Signiert wird der exakte JSON-Text. Das neue Geraet setzt nach
  dem Start die Sperren unter der neuen ID neu und sendet `MOVE_ANNOUNCE {
  delegation, delegationSignature, announcement, announcementSignature }` mit
  `announcement = { type: 'opengrid-move', from, to, keys: { jwkPublic,
  jwkEcdsaPublic }, at }` (signiert mit D) an alle bekannten Kontakte
  (`peer-identity:*`, Chatliste, Freunde) und an die alte ID; `pending` in
  `keys`/`transfer-imported` bis zugestellt (P2P oder Pfad C), danach wird D
  geloescht. Empfaenger pruefen: `to` = Absender, angesagte Schluessel = die
  des Absenders (Pfad C: `senderPublicKey`, sonst gepinnt), Vollmacht gegen
  den gepinnten `profileSigningKey` der alten ID, Ansage gegen D, nicht
  abgelaufen. Pfad C nimmt von unbekannten Absendern nur `MOVE_ANNOUNCE` an.
  Kontakt: `renamePeerLocally` schreibt alle Stores (versiegelte entsiegelt)
  und `localStorage` von alter auf neue ID um, pinnt die neuen Schluessel und
  laedt neu (nicht mitten im Tippen); war die alte ID gesperrt, wird die neue
  gesperrt. Alte Kopie (`from` = eigene ID): `keys`/`moved-away = { to, at }`,
  `state.movedAway`: kein Signaling, kein P2P, kein Senden, Hinweis + Balken.
- Alte ID stilllegen (`server/move.js`): das Buendel enthaelt den alten
  Router-Token (`routerToken`, nur verschluesselt), `transfer-imported` merkt
  ihn. Ist die alte Kopie per P2P/Pfad C erreicht, sonst nach 30 s (bzw. sofort
  beim naechsten Start), sendet das neue Geraet `POST /api/move { peerId: alte
  ID, proof: { delegation, delegationSignature, announcement,
  announcementSignature } }` mit dem alten Token. Der Router prueft die
  Vollmacht gegen den Signaturschluessel aus der Registrierung der alten ID, die
  Ansage gegen D, `from` = alte ID, `to` != alte ID, nicht abgelaufen; dann
  loescht er Grid-Eintrag (Tombstone), Zugangsdaten, Push-Abo, Chat-Kontrollen
  und wartende Nachrichten der alten ID, trennt ihre Verbindung und speichert
  `moved_peers (peer_id, moved_to, proof, created_at, expires_at)` fuer
  `CREDENTIAL_RETENTION_DAYS`. Danach: `POST /api/register` der alten ID ->
  410 `{ movedTo, proof }`, die alte Kopie prueft den Nachweis
  (`handleRouterMove`, die eigene Vollmacht auch nach Ablauf) und sperrt sich;
  `POST /api/cache` an die alte ID -> 410 `{ movedTo, proof }`, der Absender
  prueft wie bei `MOVE_ANNOUNCE` (Vollmacht nicht abgelaufen) und zieht den Chat
  um, die Operation geht per Chat-Sync an die neue ID. Damit erfahren auch
  Kontakte und die alte Kopie den Umzug, die laenger offline sind, als Pfad C
  haelt (24 h). Danach gilt die alte ID in `pending` als erledigt; `401`/`400`
  (anderer Router, schon stillgelegt) werden nicht wiederholt. Der Router lernt
  dabei "alte ID -> neue ID" und die oeffentlichen Schluessel der neuen ID.
- GIFs (`client/app/gifs.js`, `server/gifs.js`, UC-76, Board T34): der Router
  meldet in `/api/config` `gifs: { sources, review }` (`GIF_SOURCES`,
  `GIF_LIBRARY_REVIEW`, live im Admin-Panel). Eine GIF-Nachricht ist
  `message.gif = { url, source: 'library'|'url', w?, h? }` (nur https mit
  Hostnamen, keine IPs/LAN-Namen/Zugangsdaten/Fremd-Ports; gleiche Regel
  `checkGifUrl`/`gifUrlAllowed`), geht wie jede Nachricht E2E; Vorschau
  "GIF". Anzeige (`gifDisplayState`): eigene immer; fremde nur mit
  `keys`/`gif-settings.enabled` (Router-Standard `CLIENT_DEFAULTS.gifs`, sonst
  aus), Quelle `url` zusaetzlich mit `external` (`gifsExternal`); sonst eine
  verschwommene Flaeche in der GIF-Groesse mit "GIF-Integration aktivieren?"
  bzw. "Externe GIFs aktivieren?" -> `window.confirm` -> Einstellung an.
  Vorher wird nichts geladen. Ist die Quelle beim Router aus: nur Hinweis.
  Auswahl im Medien-Menue (`#chat-media-gif`; mit GIFs ist der Medien-Knopf
  auch im Freundes-Chat da): Bibliothek (`GET /api/gifs?q=&offset=`, Peer-Token
  + `X-Peer-Id`, 40 je Seite, Suche im Titel), Favoriten, Zuletzt, Link
  (Vorschau, Masse, optional `POST /api/gifs { peerId, url, title, width,
  height }` = Vorschlag, je Peer 30 am Tag, `pending` bis Freigabe bzw.
  `approved` ohne Review). Router-Tabelle `gif_library (id, url UNIQUE, title,
  width, height, status, suggested_by, created_at, approved_at)`; Admin:
  `GET /api/admin/gifs?status=pending|approved`, `POST /api/admin/gifs/:id
  { action: 'approve'|'remove' }`. Lokal: `keys`/`gif-favorites`,
  `gif-recent` (40), `gif-cache` (Index URL -> { at, kind }); der Service
  Worker legt fremde https-Bilder in Cache Storage `opengrid-gifs` (auch
  undurchsichtige Antworten ohne CORS) und liefert sie danach von dort.
  Video-GIFs (mp4/webm): der SW holt sie ganz mit CORS (bzw. ueber den Proxy),
  cacht sie (hoechstens 20 MB) und beantwortet Range-Anfragen aus dem Cache als
  206 (`rangeResponse`); ohne CORS laufen sie ungecacht durch. Dafuer erlaubt nur die CSP von `/sw.js` `connect-src https:`
  (fetch im Worker), sobald eine GIF-Quelle an ist; die Seite bleibt strikt. `cleanupGifCache` loescht beim Start und bei Aenderung alles,
  was weder Favorit noch innerhalb `gifKeepDays` gesendet/empfangen ist.
  Anbieter (`GIF_PROVIDER=klipy`, Quelle `provider`): `/api/config` gibt
  `gifs.provider = { name, key, contentFilter }`; der Client fragt
  `https://api.klipy.com/api/v1/<key>/gifs/search?q=&page=&per_page=24&content_filter=`
  bzw. `/gifs/trending` selbst (CSP `connect-src` erlaubt dann api.klipy.com),
  ohne `customer_id`, ohne Share-Trigger. Eigener Reiter "KLIPY" zuerst,
  Platzhalter "Search KLIPY" (Pflicht), "Powered by KLIPY", Reihenfolge
  unveraendert, Eintraege mit `type: 'ad'` werden nicht gezeigt (Werbung im
  Partner-Panel aus lassen). Gesendet wird `file.sm.webp` (sonst gif/mp4,
  sonst md/xs) als `source: 'provider'`; Anzeige wie Bibliothek (nur
  `enabled`). Klipy-Medien (`*.klipy.com`) nie ueber den Proxy, nie in Cache
  Storage (sw.js) oder `gif-cache`, nie in die Bibliothek (400); Favoriten
  merken nur die URL.
  Eingefuegter Link: besteht die Nachricht nur aus einer GIF-artigen URL
  (`looksLikeGifUrl`: Endung gif/gifv/webp/mp4/webm oder giphy/tenor/klipy),
  misst der Client das GIF (8 s) und sendet es als `gif` (Quelle `url` bzw.
  `provider`); laedt es nicht, geht es als Text. Tippen auf ein GIF oeffnet
  den Vollbild-Betrachter `#gif-viewer` (wie Bilder; Link kopieren, Favorit,
  Melden; Zoom per zwei Finger, Doppeltipp oder Mausrad bis 5x, vergroessert
  verschieben; ungezoomt nach unten wischen, Tippen daneben, Escape oder
  Zurueck schliesst); Nacktbild-Filter (`nudity.js`, an oder Pflicht-Scan,
  `message.nudityScan` auch fuer GIFs): empfangene GIFs bleiben unscharf, bis
  das erste Bild lokal geprueft ist (`loadGifCorsFrame` mit CORS bzw. Proxy,
  `shouldBlurImage`); Treffer oder nicht pruefbar (Server ohne CORS) -> unscharf
  mit Hinweis, Tippen zeigt (`markNudityRevealed`); im Nachrichten-Menue
  "Link kopieren"; Medien-Uebersicht des Chats mit Schalter "GIFs" (gemerkt in
  `localStorage` `opengrid-media-gifs`, ohne Freigabe nur verschwommene
  Kacheln). Stern unten (eigene Nachrichten links), Fahne unten links.
  Melden: `POST /api/gifs/report { peerId, url }` (je Peer einmal je GIF,
  hoechstens 20 am Tag), Tabelle `gif_reports (gif_id, peer_id, created_at)`;
  ab `GIF_REPORT_HIDE` (3) Peers `status = 'hidden'` (nicht mehr gelistet).
  Admin-Filter `reported`/`hidden`; "Behalten" (`approve`) loescht die
  Meldungen und stellt es wieder her. Im Chat und in der Auswahl ein
  Fahnen-Knopf an Bibliotheks-GIFs.
  Proxy (`server/gif-proxy.js`, `GIF_PROXY`, Standard aus; `gifs.proxy` in der
  Config): `GET /api/gif-proxy/token` (Peer-Token + `X-Peer-Id`) -> Tages-Token
  `<tag>.<peerId b64url>.<HMAC>` (Geheimnis je Prozess, gilt heute und morgen);
  Bilder laden `GET /api/gif-proxy?url=<GIF-URL>&t=<token>` (Rate-Limit
  `gifProxy` je Peer). Der Router prueft die URL (`checkGifUrl`, keine
  Klipy-Medien), loest den Host auf (jede Adresse oeffentlich, sonst 400) und
  verbindet sich mit genau dieser Adresse (SNI = Host), Weiterleitungen
  hoechstens 3 (jede neu geprueft), nur `image/gif|webp|png|jpeg|avif|apng`
  und `video/mp4|webm`, hoechstens `GIF_MAX_MB` (auch beim Lesen gezaehlt),
  10 s, ohne Cookies und Referer; Antwort `Cache-Control: private,
  max-age=86400`. Der SW cacht Proxy-Bilder unter der Original-URL; laedt ein
  Bild nicht, holt der Client einmal ein neues Token. Ohne Proxy: der Server
  des GIFs sieht die IP dessen, der es laedt.
- Installations-Anleitung (`install-guide.js`, UC-74): `installPlatform()`
  erkennt `ios-safari`, `ios-other` (Chrome/Firefox/Edge auf iOS, auch WebKit)
  und `mac-safari`; installiert = `display-mode: standalone` oder
  `navigator.standalone`. Ohne eigenes Profil wartet der Start vor dem
  Onboarding auf `maybeShowInstallGuide()` (Schritte je Plattform, "Ist
  installiert" zeigt nur noch "vom Symbol oeffnen", "Im Browser weiter" erst
  nach einer Warnung beim zweiten Tippen). Mit Profil im Tab: Balken
  `#install-hint-bar`, wegklickbar fuer 7 Tage (`localStorage`
  `opengrid-install-hint-dismissed`). Grund: Safari-ITP loescht Speicher nach
  7 Tagen ohne Besuch; installierte Web-Apps haben eigenen Speicher.
  Einladung im Safari-Tab (`state.pendingInvite`): die Anleitung zeigt sie,
  "Ist installiert" kopiert den ganzen Link (Nutzer-Geste), weil die App auf
  `start_url` startet; beim Einrichten nimmt das Feld "Einladung einfuegen"
  den Link (oder nur den Teil nach `#`), prueft ihn mit `parseInvite` und
  setzt `state.pendingInvite`, das nach dem Start wie ein geoeffneter Link
  angenommen wird (inkl. Fingerprint-Pruefung).
- Snap-Seite (`snap-studio.js`, UC-73): im Social-Modus (`isSocialMode()`) ein
  eigener Tab `snap` (`/snap`, `#view-snap`) zwischen Chat und Profil, auch beim
  seitlichen Wischen (Grid > Chat > Snap > Profil). Beim Oeffnen wird
  `#snap-capture-modal` in `#snap-page-host` verschoben (`.snap-in-page`, kein
  Vollbild, Navigation bleibt), `state.snapPage = true`, Ziel `'pick'`; beim
  Verlassen Kamera aus, Entwurf verworfen, Modal zurueck an `body`. Auf der
  Seite wechselt seitliches Wischen auf der Kamera den Tab (Snap/Bild nur per
  Knopf), runter wischen schliesst nichts. Abschaltbar: `keys`/`snap-page =
  { enabled }`, ohne Eintrag `CLIENT_DEFAULTS.snapPage` (Standard aus). Nach der
  Aufnahme haelt "Ziel waehlen" den geflachten Entwurf fest und zeigt Modus
  (snap/secure/image) sowie Ziele, mehrere auf einmal (`deliverSnapStudio`):
  Chats (mit Wasserzeichen je Empfaenger, ohne den Chat zu oeffnen:
  `sendChatMessage(..., { peerId })`), eigene Alben (`album.items`),
  Foto-Status (`postPhotoStatus`) und die Galerie des eigenen Profils. Nur ein
  einzelner Chat wird danach geoeffnet, sonst bleibt man auf der Seite.
- Snap-Kamera (`snaps.js`, `snap-camera.js`, `snap-editor.js`): Vollbild, alle
  Bedienelemente liegen ueber dem Bild. Licht per
  `applyConstraints({ advanced: [{ torch }] })` und Zoom per `zoom`, nur wenn
  `getCapabilities()` sie meldet. Gesten per Pointer Events auf der Vorschau:
  runter > 110 px = schliessen, seitlich > 80 px = Snap/Bild umschalten
  (`state.snapSendMode`; "Bild" = `MESSAGE_PUT` mit `snapData` ohne
  `snapMode`, dauerhaft, keine Secure-Snap-Regeln), doppelt tippen (< 300 ms) = Kamera wechseln,
  zwei Finger = Zoom; hoch > 60 px (ueberall im Bild oder am Ausloeser) =
  Galerie. Die Leisten oben und unten (`.snap-overlay`) lassen Gesten durch,
  nur ihre Bedienelemente nehmen Tipps an; ein Wischen, das auf dem
  Umschalt-Knopf am rechten Rand beginnt, schaltet ebenfalls um (der Klick
  danach wird verworfen). Aufnahme = Rohbild ohne Wasserzeichen (max. 1080 px).
  Der Editor haelt Striche (Canvas-Koordinaten), Text/Emoji-Ebenen (Position
  0..1, Groesse relativ zur Breite, `scale`, `rotation`) und eine
  Hintergrund-Transformation (`snapEditor.background`: Zoom 0,5-5x, Drehung,
  Verschiebung). Gesten im Editor: ein Finger auf einer Ebene verschiebt sie,
  ein zweiter Finger irgendwo skaliert (0,3-6x) und dreht sie; zwei Finger auf
  dem Hintergrund zoomen/drehen/verschieben das Foto; Drehungen rasten bei
  Vielfachen von 90 Grad ein (6 Grad Fangbereich, kurzes Vibrieren); ein Finger
  seitlich auf dem Bild = Snap/Bild umschalten; doppelt tippen auf eine Ebene
  loescht sie; einmal ruhig auf einen Text tippen oeffnet ihn nach 300 ms zum
  Nachbearbeiten (Text, Art, Hintergrund, Farbe vorbelegt, OK aendert dieselbe
  Ebene). "Rueckgaengig" (`snapEditor.history`) kennt: Strich, neue Ebene,
  Ebene geloescht, verschoben/skaliert/gedreht, Text bearbeitet, Filter,
  Hintergrund (je Zwei-Finger-Geste bzw. Mausrad-Folge ein Schritt). Am PC: Mausrad beim Ziehen skaliert, mit Shift dreht es, ohne
  Ziehen zoomt/dreht es das Foto. Text hat eine Art (`font`: `classic`,
  `serif`, `mono`, `hand`, `neon`; nur Geraeteschriften) und einen Hintergrund
  (`background`: `none`, `shade` = abgedunkelt, `solid` = Textfarbe als Kasten,
  Text dann schwarz/weiss nach Helligkeit). Filter fuer das Foto (`original`,
  `vivid`, `warm`, `cool`, `vintage`, `fade`, `dream`, `bw`, `noir`, `red`) als
  Pixel-Operation (`SNAP_FILTER_PIXELS`), einmal je Wahl auf eine Kopie
  gerechnet (`filteredBase`, kein `canvas.filter` noetig), Leiste mit
  Vorschaubildern. Sticker-Feld (Board T33) mit Reitern: Info (Uhrzeit `HH:MM`
  mono, Datum, Wochentag, Datum + Uhrzeit; Text-Ebenen, abgedunkelt), zuletzt
  benutzte Emojis (`localStorage` `opengrid-snap-recent-emojis`, 16), Emoji-Sets
  (`SNAP_STICKER_SETS`: Gesichter, Herzen, Tiere, Essen, Party, Natur, Haende),
  GIFs (Favoriten + zuletzt aus `gifs.js`, ohne Klipy und ohne Videos). Ein
  GIF-Sticker ist eine Bild-Ebene (`kind: 'image'`, Breite 35 %), geladen mit
  `crossOrigin` (bzw. ueber den Proxy); laesst es sich nicht auslesen (Server
  ohne CORS), gibt es einen Hinweis statt Sticker. Beim Flachen wird das erste
  Bild eingebrannt. Der letzte Reiter bleibt gemerkt. `flattenSnapDraft` zeichnet alles mit diesen
  Transformationen in einen Canvas (ausserhalb des Fotos schwarz), erst danach
  bettet `encodeSnap` das Wasserzeichen ein und komprimiert unter 70 KB.
- Kontextmenue einer Nachricht (`chat-tools.js`, `openMessageMenu`): oben die
  Reaktionen (eigene markiert), darunter Antworten, Kopieren, Markieren,
  Loeschen (nur eigene). Oeffnen: lange druecken oder der Pfeil (Touch),
  Rechtsklick oder Reagieren/"mehr" in der Hover-Leiste (Desktop). Es haengt am
  `<body>` (nicht in der Nachrichtenliste) und merkt sich die Nachricht
  (`state.messageMenu`); `renderChatHistory` haengt es nach jedem Neuzeichnen
  wieder an (`syncMessageMenu`). Schliessen: Tipp auf den Hintergrund (nur wenn
  der Tipp dort beginnt, sonst schloss der Klick nach dem langen Druecken es
  sofort), Esc, Zurueck, Chatwechsel; Aktionen laufen ueber `replaceModal`, erst
  nach dem Zurueck-Schritt des Menues.
- Gesten (`client/app/gestures.js`, nur Touch): Nachricht wischen (fremde
  nach rechts, eigene nach links, ab 56 px) = antworten, auch wenn der Finger
  auf Inhalten der Blase ansetzt (Bild, Snap, Link-Vorschau; der Klick danach
  ist 400 ms unterdrueckt; dort kein langes Druecken und kein Doppeltippen,
  Videos mit eigenen Bedienelementen ausgenommen); lange druecken
  (450 ms) = Kontextmenue; doppelt tippen = Reaktion ❤️; seitlich wischen
  (ab 80 px, nicht in den 24-px-Kantenzonen, nicht in horizontal scrollbaren
  Bereichen oder im offenen Chat) = Tab Grid/Chat/Profil wechseln; im Profil
  nach links = Menue oeffnen; Seitenmenue nach rechts wischen = schliessen; in
  den Einstellungen seitlich = Bereiche blaettern, am ersten Bereich nach
  rechts oder ganz oben nach unten ziehen (ab 120 px) = zurueck ins Profil;
  Wischen darf auf Schaltern, Auswahlen und nicht fokussierten Textfeldern
  starten (die reagieren auf Tippen), nicht auf fokussierten Textfeldern und
  Reglern; im offenen Chat die Eingabeleiste nach
  rechts wischen = zur Chatliste (`keys`/`chat-swipe-close`, Router-Standard
  `CLIENT_DEFAULTS.inputSwipeClosesChat`, sonst an); dieselbe Einstellung gilt
  fuer den Verlauf: in einem unsichtbaren Band von 40 px (`CHAT_CLOSE_BAND`) in
  der Mitte schliesst ein Wisch nach rechts immer, daneben gehoert er der
  Nachricht auf der Hoehe (Antworten); ohne Nachricht, auf geloeschten und auf
  eigenen Nachrichten (die man nach links beantwortet) schliesst er als
  Hintergrund-Geste; geloeschte Nachrichten haben keine Gesten, `startReply`
  lehnt sie ab; beim Wegwischen folgt das Chatfenster dem Finger und wird mit der
  Strecke leicht kleiner (hoechstens auf 97 %, runde Ecken), `html` hat
  `overscroll-behavior-x: none` (kein Zurueck-Wischen des Browsers, das die Seite
  um ~10 % verkleinerte); Tab-Wischen bewegt feste Bereiche selbst (Chatliste am
  Handy, `tabSwipeTarget`; ein transform auf dem Vorfahren liess sie schrumpfen;
  in den Einstellungen nur der Inhalt `.settings-cards`, die Bereichsleiste bleibt stehen),
  zeichnet je Bild (`requestAnimationFrame`) und wechselt mit Aus-/Einblenden
  (`animateTabChange`, 110/160 ms); der Chat gleitet vor dem Schliessen ganz hinaus
  (`animateChatOut`, 160 ms); gemeinsame Hilfen fuer alle Wischgesten
  (`gestures.js`): `setStylesNextFrame` (einmal je Bild zeichnen),
  `springBack` (zurueckfedern, Inline-Transition danach entfernen, damit
  CSS-Uebergaenge wie beim Menue greifen), `slideOutThen` (erst hinausgleiten,
  dann schliessen) fuer Menue, Profil-/Albumfenster, Profil-Blaettern,
  Chat-Kopfzeile, Videobetrachter und Einstellungen (Bereiche gleiten herein,
  Verlassen nach unten gleitet hinaus); Menue-Hintergrund blendet weich (200 ms);
  in Einstellungen, offenen
  Fenstern, Menue und offenem Chat verhindert `overscroll-behavior` das
  Neuladen der Seite durch den Browser (das brach sonst z. B. das Wischen im
  Profil ab); Profil- und
  Medienfenster von oben nach unten wischen = schliessen (ab 100 px; in der
  Album-Ansicht erst ab 40 % der Bildschirmhoehe, mind. 220 px, damit 1x-Alben
  nicht aus Versehen enden; ab der Schwelle wird die Karte durchsichtig =
  loslassen schliesst); im Chat am Ende nach
  oben ziehen = einstellbare Aktion (`keys`/`pullup-settings.action`: `reload`
  = Tab neu laden (Standard, ohne Toast), `next` = naechster Chat der Liste,
  `switcher` = Auswahl aller Chats der Liste (`openChatSwitcherSheet`),
  `snap` = Snap-Kamera, `album` = Album teilen). Nachrichten
  nutzen Pointer Events mit `touch-action: pan-y`, alles andere passive Touch
  Events. Die System-Geste "zurueck" und Pull-to-Refresh des Browsers bleiben
  unberuehrt.
- Client-Routen (`client/app/router.js`): `/grid`, `/chat`, `/chat/:peerId`,
  `/profile`, `/settings`, `/cloud`. Der Server liefert fuer alle dieselbe
  App-Shell. `switchTab()` legt per `history.pushState` einen Eintrag an,
  `popstate` stellt Tab und Chat wieder her. `/` und alte Deep Links
  (`/?chat=<id>`) werden beim Start per `replaceState` umgeschrieben.
  Menue, Profil-, Snap-, Medien-Modal und Bildbetrachter bekommen einen
  eigenen History-Eintrag (`state.modal`, `state.modalDepth`). Modals koennen
  gestapelt sein (`state.modalStack`); "Zurueck" schliesst alle Modals oberhalb
  der Tiefe des neuen Eintrags. Navigiert man aus einem Modal
  heraus, ersetzt die neue Route den Modal-Eintrag.
Reiter-Leisten (`attachTabStripSwipe` in `gestures.js`): Profil-Popup (Dating /
Freunde), GIF-Auswahl und Sticker-Reiter im Snap-Editor wechseln per seitlichem
Wischen (Schwelle wie beim Tab-Wischer, an den Enden nichts). Im Grid laeuft der
Tab-Wischer erst durch `GRID_VIEWS` und erst an den Enden zum naechsten
Haupt-Reiter.

Der Dienst laeuft als einzelner Docker-Container hinter einem TLS
terminierenden Reverse Proxy.

## 2. Identitaet

- Beim ersten Start erzeugt der Browser eine UUID-basierte `nodeId`.
- Die `nodeId` liegt in `localStorage` und bleibt bis zum Loeschen der
  Websitedaten stabil.
- Alle Tabs derselben Origin verwenden dieselbe `nodeId`.
- Jede Laufzeit erzeugt eine separate `registrationId`.
- Private kryptografische Schluessel verlassen den Browser nicht.

## 3. Routing und Grid

SQLite speichert in `peers`:

- Peer-ID
- aktuelle Registration-ID
- Geohash (maximal Praezision 6, ca. 1,2 x 0,6 km)
- Anzeigename
- Thumbnail
- Silent-Flag
- Ablaufzeit

`POST /api/register` akzeptiert zusaetzlich:

| Feld | Typ | Bedeutung |
|---|---|---|
| `silent` | boolean | Peer ist nicht im Grid sichtbar, bleibt aber per Signaling und Pfad C erreichbar |
| `ttlMinutes` | number | Sichtbarkeit nach dem letzten Heartbeat, auf 1 bis 60 Minuten begrenzt (Standard 10) |

Der Geohash muss gueltiges Base32 mit mindestens 6 Zeichen sein; der Router
kuerzt ihn auf 6 Zeichen. Der Client sendet nie Koordinaten an den Router.
Die Zelle stammt aus einer von zwei Quellen:

- Geraetestandort (opt-in): `navigator.geolocation`, lokal zur Zelle kodiert,
  Koordinaten werden verworfen.
- Adresse: auf ausdruecklichen Klick fragt der Browser direkt
  OpenStreetMap Nominatim (`/search?format=jsonv2&limit=1`, ohne Referrer)
  und kodiert das Ergebnis lokal zur Zelle. Der Adresstext bleibt nur als
  lokales Label in `grid-settings.locationLabel`.
 Wechselt ein Peer die Zelle oder in den Silent-Modus, entsteht
ein Tombstone fuer die bisherige Zelle. Ein Silent-Peer loest kein
`PEER_OFFLINE` aus.

Der Client erneuert die Registrierung alle 25 Sekunden. Ohne Heartbeat laeuft
sie nach der gewaehlten TTL ab (Standard zehn Minuten). Eine alte Registration-ID darf eine neuere
Registrierung desselben Peers nicht entfernen.

Die erste Registrierung stellt ein zufaelliges Peer-Capability-Token aus.
Der Browser bewahrt es lokal auf; der Server speichert nur dessen SHA-256-
Hash getrennt vom kurzlebigen Presence-Eintrag. Queue-, Chat-Control- und
WebSocket-Zugriffe muessen dieses Token vorlegen. Signaling-Nachrichten
erhalten serverseitig die authentifizierte Absender-ID.

Das Grid entspricht immer der aktuellen Router-Antwort fuer einen Geohash.
Lokale Cache-Eintraege werden nicht ohne aktiven Router-Eintrag angezeigt.
Explizit entfernte Peers erhalten einen zeitlich begrenzten Tombstone.

### 3.0 App-Modi

Der Betreiber erlaubt Modi per `APP_MODES` (kommagetrennt aus `discovery`,
`chat`, `friends`, `event`; Standard alle) und `DEFAULT_APP_MODE`.
`GET /api/config` liefert `{ modes, defaultMode, profileSchemas }`; der Client merkt sich die
Antwort fuer den Offline-Start (`keys`/`app-config`). Der Nutzer waehlt beim
Onboarding (falls mehrere erlaubt) und in den Einstellungen
(`keys`/`app-mode = { mode, scope, scopeBeforeAll, eventCode, eventHash, eventJoinedAt, modeBeforeEvent }`).

Bereich (`scope`, `client/app/modes.js`): beim Onboarding waehlt der Nutzer
zuerst `discovery` (Nur Entdecken: `discovery` + `event`), `social` (Social:
`chat` + `friends`) oder `all` (Entdecken & Freunde, alle Modi). Vorausgewaehlt
ist `CLIENT_DEFAULTS.modeScope` (sonst `all`); nach dem Onboarding wird der Bereich
in `scope` festgehalten. Bestehende Nutzer ohne `scope` bekommen beim Start `all`
(`pinModeScope()`), damit eine spaetere Vorgabe des Betreibers sie nicht verschiebt. Wirksam sind nur Modi aus `APP_MODES` im
Bereich (`state.appConfig.routerModes` -> `state.appConfig.modes`); erlaubt
der Betreiber nur Modi eines Bereichs, gilt dieser und die Frage entfaellt.

- Nur Entdecken: kein Adden, auch nicht nach einem Match (`allowsMatchFriends()`
  ist `false`, das eigene Profil sendet `allowMatchFriends: false`, Anfragen
  bleiben unsichtbar); der gespeicherte Schalterwert bleibt erhalten.
- Social: Freunde-Grid ja, Flamme/Match nein.
- Listen-Wechsel nur bei `all`.
- Einstellungen und Knoepfe mit `data-scope="discovery|social"` erscheinen nur,
  wenn der Bereich enthalten ist, `data-scope="all"` nur bei `all`
  (Klasse `.scope-hidden`).
- Aendern unter Einstellungen > Allgemein > App-Modus > Erweitert (Auswahl
  Bereich, Schalter "Alle Modi anzeigen"; aus = zurueck zu `scopeBeforeAll`).

| Modus | Registrierung | Grid |
|---|---|---|
| `discovery` | `scope: 'public'` | Ringe um die eigene Zelle (3.1) |
| `chat` | `scope: 'public'`, immer `silent` | keins (Grid-Tab ausgeblendet) |
| `friends` | `scope: 'friends'` | `GET /api/grid?scope=friends&peerId=` (Bearer): nur online, gegenseitig abonnierte, nicht blockierte Kontakte (Presence-Abos, 4.1) |
| `event` | `scope: 'event'`, `eventHash` | `GET /api/grid?scope=event&eventHash=`: alle mit demselben Hash |

`POST /api/register` akzeptiert dafuer `scope` (`public`, `friends`, `event`;
nur erlaubte Modi) und bei `event` den `eventHash` (64 Hex-Zeichen). Das
oeffentliche Grid zeigt nur `scope = 'public'`; der Wechsel aus dem
oeffentlichen Grid erzeugt einen Tombstone, und nur oeffentlich sichtbare Peers
loesen `PEER_OFFLINE` aus. Ist `discovery` nicht erlaubt, antwortet das
oeffentliche Grid mit 403.

Der Event-Code wird im Client normalisiert (Grossbuchstaben, einfache
Leerzeichen) und als `SHA-256("og-event:" + code)` gesendet; der Server sieht
den Code nie. Nach 12 Stunden verlaesst der Client das Event automatisch.

**Profil-Schema pro Modus**: `PROFILE_SCHEMAS` (JSON-Objekt, Schluessel =
Modus) ueberschreibt einzelne Modi; ohne Angabe nutzt `chat` ein schlankes
Schema (Anzeigename + Status), alle anderen `PROFILE_SCHEMA`. Die App-Shell
bekommt alle Schemas eingebettet; das Bearbeiten-Formular zeigt das des
gewaehlten Modus. Welche Felder ein Peer bekommt, richtet sich nach der Liste
des Chats mit ihm (`profileSchemaForPeer`): "Chat & Freunde" = `chat`-Schema
(Freunde: `friends`), "Grid & Event" = `discovery` (im Event-Modus `event`);
ohne Chat (z. B. aus dem Grid) das Schema des aktiven Modus. Immer plus
`displayName`. Fremde Profile zeigen auch Felder aus anderen Schemas an.

**Schema-Editor (Admin-Panel, Reiter "Profil")**: `PROFILE_SCHEMAS` ist eine
Live-Einstellung (`/api/admin/config/PROFILE_SCHEMAS`). Die Umgebung ist der
Startwert, ein im Panel gespeichertes Schema liegt in `admin_settings` und gilt
sofort (`/api/config` `profileSchemas`, eingebettetes Schema der App-Shell)
und nach einem Neustart. Beim Speichern vergibt der Router feste IDs
(`server/profile-schema.js` `assignSchemaIds`). Bestehende Felder (nach `key`)
und Optionen (nach `value`) behalten ihre ID, auch die fruehere implizite
"Position + 1". Neue bekommen die naechste ID ueber dem Hochwasser je Modus
(`_ids`, mitgespeichert, nicht an Clients). Entfernte IDs werden nicht
wiederverwendet, ausser der Raum (127 Felder, 32 Optionen) ist voll. Die
Pruefung (`validateProfileSchemas`) verlangt fuer jeden Modus ein Schema mit
`displayName`, eindeutigen Schluesseln und IDs und bekannten Typen. Danach
werden die `AUDIENCE_MINIMUM`-Mindestwerte gegen das neue Schema neu
aufgeloest. Im Editor sind Schluessel und Optionswerte gespeicherter Felder
fest; Anzeigenamen (de/en), Reihenfolge, Typ neuer Felder, Pflichtfeld und
Min/Max sind frei.

**Feldtypen und Optionen (T42 P3)**: Typen `string`, `number`, `select`,
`multiselect`, `description`, `tag` sowie:
- `boolean`: Wert `true`/`false`.
- `range`: Text `"von-bis"`; eine Seite darf fehlen (`"25-"`). Text, damit
  aeltere Clients das Profil weiter annehmen.
- `date`: `JJJJ-MM-TT`, bleibt im eigenen Profil auf dem Geraet. Nach aussen
  geht nur das Alter in Jahren als Zahl (`outgoingFieldValue` in
  `activeSchemaFields`). `min`/`max` sind hier Altersgrenzen.
- `measure`: Zahl in der Einheit `unit` (Pflicht). `cm` und `kg` werden auf
  Englisch als ft/in bzw. lb angezeigt.

Optionen je Feld:
- `required`: Speichern-Knopf und Einrichtung pruefen es.
- `min`/`max`: Zahl, Mass, Von-bis, Datum; Eingaben werden eingegrenzt.
- `maxLength`: fuer Textfelder.
- `hint`, `section`, `placeholder`: Text oder `{ de, en }`.
- `filterable`: `false` nimmt das Feld aus dem Grid-Filter und aus der
  Auswahl fuer "Nur zeigen fuer".

Der Grid-Filter kennt Zahl, Mass und Alter aus einem Datum als Von-bis.
"Nur zeigen fuer" bleibt bei Alter (`age`, Zahl) und Auswahlen.

**Sichtbarkeit je Feld (T42 P4)**: Stufen `all` < `matches` < `friends`. Das
Schema setzt den Standard (`visibility`, fehlt = `all`; `displayName` immer
`all`). Der Nutzer kann je Feld strenger stellen (`myProfile.fieldVisibility`
`{ key: level }`, lokal, geht nicht raus). Alte `privateFields`
(Sichtbarkeitsstufe 2) zaehlen als `matches`. Der Besitzer setzt es beim Bauen
der Profilantwort durch (`outgoingFields` in `client/app/matching.js`):
- Naehe des Peers: Freund 2, Match 1, sonst 0.
- Felder ueber dieser Stufe gehen nicht raus.
- Enthaelt eine Antwort Felder ueber `all`, ist sie an den Peer gebunden
  (`audience` = Peer-ID) und wird nicht im Schwarm weitergegeben.
- Dasselbe gilt fuer das mitgeschickte Entdecken-Profil (Match + Freund), dort
  auch Datum -> Alter.

**Bedingte Felder (T42 P5)**: `showIf` zeigt ein Feld nur, wenn ein anderes
Feld passt:
- `{ field, in: [Optionswerte] }` bei Auswahl/Mehrfachauswahl (eine
  Uebereinstimmung reicht).
- `{ field, equals: true|false }` bei Ja/Nein.
- Verkettung ist erlaubt (das Bezugsfeld muss selbst gelten), Kreise nicht.
- Der Router prueft beim Speichern: Bezugsfeld im selben Schema, Werte sind
  Optionen.

Ein ausgeblendetes Feld zeigt das Formular nicht. Es zaehlt nicht als Pflicht
und geht nicht raus (`fieldConditionMet` in `outgoingFields`). Der Wert bleibt
lokal, falls die Bedingung spaeter wieder passt.

**Vererbung (T42 P6)**: `PROFILE_SCHEMAS` darf eine Liste `base` enthalten. Ein
Modus ist dann entweder eine eigene Liste oder
`{ extends, add, hide, override }`:
- `extends`: `base` (Standard) oder ein anderer Modus.
- `hide`: Schluessel oder IDs; `displayName` darf nicht ausgeblendet werden.
- `override`: `{ schluessel: { label, hint, required, visibility, ... } }`;
  `key`, `id`, `type` und `options` sind fest.
- `add`: weitere Felder, angehaengt.

Der Router loest das zu fertigen Listen auf (`resolveProfileSchemas` in
`server/profile-schema.js`; Kreise werden abgelehnt) und prueft jede Liste.
Clients und "Nur zeigen fuer" sehen nur die fertigen Listen (`/api/config`,
App-Shell), nie `base`. Das Admin-Panel bearbeitet die Rohform:
- Reiter `base`, "Basis aus diesem Modus anlegen", "Von der Basis erben"
  (ergibt dieselbe Liste: Fehlendes wird `hide`, Neues `add`).
- Geerbte Felder per Haken ausblenden, "Eigene Liste statt Vererbung".
- `override` nur in der JSON-Ansicht.

**Eingebautes Dating-Schema** (`server/default-profile-schema.js`, Entdecken +
Event ohne `PROFILE_SCHEMA`): Die zehn urspruenglichen Felder behalten
Schluessel, Optionswerte und ihre fruehere Positions-ID 1-10; neue Felder haben
feste IDs ab 11, Optionen `{ id, value, label }`. Gesundheitsfelder haben
`visibility: 'matches'`. Die meisten neuen Auswahlen sind `filterable: false`
(nicht im Grid-Filter, nicht in "Nur zeigen fuer").

Basis und Zusaetze teilen sich einen ID-Raum (`_ids._shared`). Ein Zusatz
bekommt nie eine ID aus Basis oder einer anderen Liste, und spaetere
Basisfelder landen ueber allen vergebenen IDs.

**Profil-Handshake**: Steht nach dem ersten `KEY_HELLO` noch kein Profil des
Peers im Cache (neuer Kontakt per Einladung oder erste Nachricht), fragt der
Client es sofort per `PROFILE_REQUEST` an; Chatliste und Kontaktleiste
uebernehmen Name und Bild, sobald es ankommt.
Kam der neue Chat ohne P2P-Sitzung (erste Nachricht ueber den Router-Cache
oder Push), holt `requestMissingProfile` das Profil aktiv: direkt per
`PROFILE_REQUEST` (startet den P2P-Aufbau), sobald der Peer laut Praesenz online
ist, und zusaetzlich per `SWARM_PROFILE_REQUEST` ueber andere offene Kanaele.
Ein ueber Dritte bezogenes Profil mit noch nicht gepinntem Schluessel wird nur
angenommen, wenn `signingKeyFingerprint(publicKey)` (SHA-256 ueber `x.y`,
base64url, 22 Zeichen) dem `keyFp` des Grid-Eintrags entspricht, den der Router
aus dem Registrierungsschluessel berechnet (SECURITY-HACKATHON.md, S2).
Je Weg hoechstens einmal pro Minute und Peer; ein Klick aufs Profil ist nicht
noetig.

**Einladungslinks** (`chat`, `friends`): `/invite#<peerId>.<fingerprint>`,
Fingerprint = erste 32 Hex-Zeichen von `SHA-256("<crv>:<x>:<y>")` des
ECDSA-Profilschluessels. Der Teil nach `#` erreicht den Server nie. Beim
Oeffnen legt der Client den Kontakt an und merkt sich den Fingerprint
(`keys`/`invite-expect:<peerId>`); beim ersten `KEY_HELLO` muss der
Schluessel passen, sonst wird die Verbindung verworfen (Schutz gegen einen
Server, der eine fremde Identitaet einschleust). Der QR-Code wird lokal mit
`qrcode-generator` (`/vendor/qrcode/qrcode.js`) erzeugt.
Seit 2026-10-27 haengt der Modus des Einladenden an (`~<modus>`, z. B.
`~discovery`). `inviteTarget` ordnet ihn einem Bereich zu (`discovery`/`event`
= "Grid & Event", `chat`/`friends` = "Chat & Freunde"): ist der Bereich beim
Oeffnenden an, wechselt die App in diesen Modus (bei `event` in einen anderen
Modus des Bereichs, der Event-Code fehlt) und legt die Chat-Liste fest
(`ensureChatScope`); die erste Nachricht traegt `scope`, so landet der Chat
beim Einladenden in derselben Liste. Ist der Bereich aus (eigene
Bereichswahl oder `APP_MODES`), oeffnet sich nichts, nur ein Hinweis. Links
ohne Modus verhalten sich wie bisher.
Beide Bereiche an (seit 2026-10-30): die Einladungskarte zeigt "Einladen in:
Chat & Freunde | Entdecken" (`state.inviteArea`, Standard `social`); der Link
traegt den aktiven Modus, wenn er zum gewaehlten Bereich gehoert, sonst den
ersten erlaubten des Bereichs (`inviteModeForArea`). Beim Oeffnen wechselt die
App den Modus nicht mehr, sondern oeffnet den Chat in der Liste des Bereichs
(`chatListScopeOverride`, wie der Listen-Wechsel).
Altersnachweis (seit 2026-10-30, `discoveryInvitesAllowed`): mit Nachweis
"unter 18" oder fehlendem, aber verlangtem Altersnachweis oeffnet die App keine
Einladung aus "Grid & Event" (nur ein Hinweis); der eigene Link traegt dann
statt `discovery`/`event` den ersten Chat-Modus (`chat`/`friends`) bzw. keinen
Modus. Die Pruefung laeuft im Client, der Router sieht Einladungen nie.

### 3.1 Grid in Ringen

`GET /api/grid?geohash=<eigene Zelle>&ring=<0-5>[&live=1]` laedt das Grid
schrittweise ("Mehr laden"). Jeder Ring enthaelt alle vorherigen:

| Ring | Zellen | Abdeckung ca. |
|---|---|---|
| 0 | eigene Zelle (Praezision 6) | 1 km |
| 1 | eigene Zelle + 8 Nachbarn (Praezision 6) | 3 km |
| 2 | Elternzelle (Praezision 5) + 8 Nachbarn | 15 km |
| 3 | Praezision 4 + 8 Nachbarn | 100 km |
| 4 | Praezision 3 + 8 Nachbarn | 450 km |
| 5 | Praezision 2 + 8 Nachbarn | 3000 km |

Der Router berechnet die Nachbarzellen selbst und fragt jede Zelle als
Praefix-Bereich ab (`geohash >= p AND geohash < p || '~'`). Die Antwort ist
nach Entfernung der Zellmittelpunkte sortiert, auf 100 Peers begrenzt und
enthaelt pro Peer nur `id`, `name`, `avatar` und `distanceBucket` - weder
Koordinaten noch Geohash. `nextRing` ist der naechste Ring, der weitere Peers
enthaelt (leere Ringe dazwischen uebersprungen, bis Ring 5), sonst `null`;
`hasMore = nextRing !== null`. `live=1` liefert nur Peers mit aktiver WebSocket-Verbindung.

| `distanceBucket` | Anzeige |
|---|---|
| `lt1` | Sehr nah (< 1 km) |
| `1-5` | In der Naehe |
| `5-20` | In der Stadt |
| `20-100` | 20-100 km |
| `100-300` | 100-300 km |
| `300-500` | 300-500 km |
| `gt500` | > 500 km |

Sind nach einer Antwort weniger als 6 Peers sichtbar und meldet der Router
`hasMore`, laedt der Client automatisch `nextRing`, solange dieser hoechstens
Ring 3 ist. Darueber (bis Ring 5) per "Mehr laden" unter dem Grid; ohne weitere
Peers steht dort "Alle in Reichweite geladen". Ohne weitere Peers ist `hasMore`
falsch, es entsteht keine Schleife.

Alle Peers einer Zelle haben denselben Mittelpunkt. Mehrfache Abfragen von
verschiedenen Orten liefern deshalb hoechstens die Zelle, keine genauere
Position (Schutz gegen Trilateration).

## 4. WebRTC-Signaling und Presence

`GET /api/ice-config` liefert die ICE-Server. STUN: `STUN_SERVER`
(`host:port` oder `none`), sonst der eigene TURN-Server, erst ohne beides
`stun.l.google.com`. Mit `LAN_MODE=true` ist die Liste leer (`lanMode: true`,
auch in `/api/config`): nur host/mDNS-Kandidaten, Verbindungen nur im selben
Netz. Die Einstellung "Nur lokales Netz" (`grid-settings.lanOnly`) bewirkt das
pro Geraet fuer neue Verbindungen. Nach dem Verbindungsaufbau ermittelt der
Client per `getStats()` das gewaehlte Kandidatenpaar (`lan` = host/host,
`relay`, sonst `direct`) und zeigt "im selben WLAN" in der Kontaktleiste.

Der WebSocket-Endpunkt `/ws` vermittelt:

- SDP Offer und Answer
- ICE Candidates
- Offline-Fallback-Meldungen
- `PEER_OFFLINE`-Hinweise

Schliesst die aktive WebSocket-Verbindung eines Peers, sendet der Server
`{ type: 'PEER_OFFLINE', peerId }` an alle verbundenen Peers in derselben
Geohash-Zelle. Die Zelle jedes verbundenen Peers haelt der Server im
Speicher (Index Zelle -> Peers, aktualisiert bei `REGISTER_SOCKET` und
`/api/register`); ein Verbindungsende kostet so O(Peers der Zelle) statt
O(alle Verbindungen). Diese markieren den Peer sofort als offline, brechen eine
laufende Presence-Pruefung ab und verwerfen einen noch nicht verbundenen
WebRTC-Versuch. Eine bestehende P2P-Verbindung bleibt davon unberuehrt.
Ein getrennter P2P-Kanal wird nach 3 Sekunden im Zustand `disconnected`
neu aufgebaut.

Der Server speichert keine Signaling-Nachrichten. Pro Peer-ID ist genau die
neueste WebSocket-Verbindung aktiv.

Ein Offline-Fallback verwirft den unbrauchbaren lokalen Verbindungsversuch.
Sobald der Peer wieder in einer aktuellen Grid-Antwort erscheint, wird eine
offene Chat- oder Nachrichtenverbindung mit einer neuen RTCPeerConnection
aufgebaut.

Jede entschluesselte Nachricht (P2P und Pfad C) wird vor der Verarbeitung von
`client/app/payload-validation.js` geprueft: nur bekannte Typen, erwartete
Feldtypen und Obergrenzen (Text 10 000 Zeichen, Bilder 3 MB, Sync-Listen 50
IDs, Profile 50 Felder, Alben 500 Bilder); rohe DataChannel-Nachrichten ueber
4 MB werden gar nicht erst geparst. Ungueltiges wird verworfen und im
Debug-Log vermerkt.

Nach Aufbau des DataChannels tauschen beide Clients oeffentliche ECDH-P-256-
Schluessel aus und leiten einen AES-256-GCM-Session-Key ab. Beim Oeffnen eines
Profils prueft ein verschluesseltes `PRESENCE_PING`/`PRESENCE_PONG` die
Erreichbarkeit.

### 4.1 Presence fuer Chat-Partner

Zwischenspeicher-Hinweis: legt ein Sender eine Nachricht in den Cache
(`POST /api/cache`) und der Empfaenger ist per WebSocket online, sendet der
Server ihm `{ type: 'CACHE_WAITING' }` (ohne Inhalt, ohne Absender); der Client
ruft den Cache dann sofort ab (`scheduleCacheFetch`, gebuendelt). Zusaetzlich
beim Zurueckkehren in die App. Vorher holte ein online Client ohne Web Push
den Cache erst beim naechsten Verbinden ab.

Schluesselaustausch: `KEY_HELLO` wird beim Oeffnen des Kanals gesendet und alle
4 s wiederholt (hoechstens 4 Mal), solange kein Sitzungsschluessel besteht.
Bekommt eine Seite ein `KEY_HELLO`, obwohl sie schon einen Schluessel hat
(die Gegenseite hat ihn noch nicht), antwortet sie mit ihrem eigenen.

Wachhund fuer Verbindungsversuche (`watchConnectionAttempt`): ohne Antwort auf
das Angebot nach 8 s, mit Antwort aber ohne offenen Kanal nach 20 s wird die
Verbindung abgebaut und neu angeboten (hoechstens 3 Mal in Folge; zurueckgesetzt,
sobald ein Kanal offen ist). Vorher blieb ein verlorenes Angebot fuer immer
"connecting".

Heartbeat (gegen halb offene Verbindungen, z. B. Smartphone im Hintergrund oder
WLAN-Wechsel):

- Server: WebSocket-Ping alle 30 s; wer bis zum naechsten Ping nicht antwortet,
  wird getrennt. Signaling an ihn bekommt dann `PEER_OFFLINE_FALLBACK`.
- Client: `{ type: 'PING', nonce }` alle 25 s (sichtbare App), beim
  Zurueckkehren in die App und beim `online`-Ereignis; der Server antwortet
  `{ type: 'PONG', nonce }`. Ohne Antwort in 5 s baut der Client den Socket neu
  auf (`reconnectSignaling`).
- Nach jedem `SOCKET_REGISTERED` baut der Client P2P-Verbindungen zum offenen
  Chat und zu Peers mit wartenden Nachrichten neu auf; Verbindungen, die noch
  `new`/`connecting` sind, gelten dabei als haengend (ihre Angebote gingen an
  den alten Socket). Das gilt auch fuer Chat-Partner ausserhalb des Grids.

Online-Status von Chat-Partnern haengt nicht vom Grid ab:

- Nach `SOCKET_REGISTERED` sendet der Client
  `{ type: 'PRESENCE_SUBSCRIBE', peerIds }` mit allen nicht blockierten
  Chat-Partnern (max. 500); erneut bei neuem Chat-Partner und nach
  Block-Aenderungen.
- Der Server antwortet mit `{ type: 'PRESENCE_SNAPSHOT', online: [...],
  away: [...] }` und meldet danach Wechsel als `{ type: 'PRESENCE', peerId,
  online }` (mit `away`, wenn der Partner abwesend ist oder es sich aendert).
- Abwesend: der Client meldet `{ type: 'PRESENCE_AWAY', away }`, sobald die
  Seite versteckt (`visibilitychange`, `pagehide`) bzw. wieder sichtbar ist,
  und nach jedem `SOCKET_REGISTERED`. Partner sehen dann "Abwesend" (gelber
  Punkt in Chatliste, Chat-Wechsler und Kontaktleiste, Abzeichen im Profil)
  statt "online" (`presenceStatusOf`, `createPresenceDot`); abwesend geht vor
  "hat den Chat offen". Nur im Speicher, endet mit der Verbindung.
- Sichtbar ist der Status nur **gegenseitig**: A sieht B nur, wenn A B und B A
  abonniert hat und keiner den anderen blockiert hat. Einseitige Abos liefern
  nichts.
- Der Silent-Modus spielt keine Rolle (er versteckt nur im Grid).
- Der Server speichert nichts dazu (kein "zuletzt online"); Abos leben nur im
  Speicher der aktiven Verbindung.
- Last: O(k) pro Verbindungsaufbau/-ende (k = Chat-Partner), kein Polling.
- Kommt ein Partner online und warten Nachrichten an ihn oder ist sein Chat
  offen, baut der Client sofort die P2P-Verbindung auf. Das Profil-Modal
  nutzt fuer Chat-Partner diesen Status statt eines P2P-Pings.

| Status | Berechnung auf dem anfragenden Client |
|---|---|
| Online | Passender Pong innerhalb von 4 Sekunden |
| Abwesend | Router-Eintrag vorhanden, aber kein Pong |
| Offline | Eigene Netzwerk- oder Signaling-Verbindung fehlt oder `PEER_OFFLINE` empfangen |

Ueber den verschluesselten DataChannel meldet ein Client mit
`CHAT_FOCUS { open: boolean }`, ob der Chat mit dem Gegenueber gerade sichtbar
ist (aktiver Chat, Chat-Tab offen, Seite sichtbar). Die Meldung wird nie
gequeued oder ueber Pfad C gesendet und verfaellt beim Verbindungsabbau.
Ausserhalb des Debug-Modus zeigt der Chat-Kopf daraus ein Symbol: gruener
Punkt fuer einen bestehenden E2EE-Kanal, Augen, wenn das Gegenueber den Chat
geoeffnet hat.

## 5. Profilprotokoll und lokaler Cache

`PROFILE_REQUEST` und `PROFILE_RESPONSE` werden als AES-GCM-verschluesselte
`SECURE_ENVELOPE`-Nachrichten uebertragen. Eine Profilantwort enthaelt ID,
Avatar, Profilfelder, `version` und `updatedAt`.

Modus der Anfrage (2026-12-02): Anfragen aus Ansichten (Profil-Popup, Grid-Vorladen)
tragen den Modus des Anfragenden, `view: 'discovery' | 'social'` (alt `'grid'` = discovery).
Der Besitzer antwortet ohne gemeinsamen Chat mit dem Profil dieses Modus (vorher nach dem
eigenen aktiven Modus: Fremde aus dem Grid bekamen das Social-Profil). Mit Chat gilt der
Bereich des Chats; ein Kontakt aus "Grid & Event" bekommt nie das Social-Profil. Anfragen
fuer das Chat-Profil (Chatliste, Verbindungsaufbau, Freund/Match) tragen keinen Modus.

Grid-Ansicht: fragt ein Kontakt aus "Chat & Freunde" im Entdecken-Modus an, schickt der
Besitzer sein Entdecken-Profil (Bereich und Schema `discovery`) mit `view: 'grid'` (signiert), ausser
er versteckt sich im Grid vor ihm (`gridHideFrom`) oder beide sind Match + Freund (die
bekommen es ohnehin als `discoveryProfile`). Der Empfaenger haelt solche Antworten
getrennt (`state.gridViewProfiles`, nur im Speicher), das Chat-Profil im Cache bleibt.
Grid-Karten, das Popup und das vergroesserte Profilbild beim Entdecken nehmen nie das
Social-Profil eines Kontakts (`gridProfileOf`, `modalProfileOf`), sondern die Grid-Ansicht, den Entdecken-Teil oder das Vorschaubild
des Routers.

Der bei einem direkten `KEY_HELLO` gelernte ECDSA-Schluessel wird zusammen mit
der Peer-ID lokal gepinnt. Die Profilpruefung unterscheidet drei Ergebnisse:

| Ergebnis | Bedeutung |
|---|---|
| `trusted` | Signatur gueltig, Schluessel entspricht dem gepinnten Pin |
| `unpinned` | Signatur gueltig, Schluessel noch nicht direkt bestaetigt |
| `false` | Umschlag unvollstaendig, Besitzer-ID falsch, Schluessel abweichend oder Signatur ungueltig |

Direkt empfangene Profile muessen `trusted` sein. Der Swarm-Fallback akzeptiert
zusaetzlich `unpinned`, da ein ueber Dritte bezogenes Profil zwangslaeufig noch
keinen Pin besitzt. Ein solcher Schluessel wird **nicht** gepinnt: er gilt nur
als Anzeigewert, bis eine direkte Verbindung ihn bestaetigt. Existiert bereits
ein Pin, ist dieser bindend - ein abweichender Schluessel gilt als Faelschung.

Damit die spaetere direkte Verbindung ein zuvor per Swarm gecachtes Profil auch
bei identischer Version ersetzen kann, laesst `cachePeerProfile` den Uebergang
von `unpinned` nach `trusted` als Sonderfall zu.

IndexedDB Version 9 enthaelt:

| Store | Inhalt |
|---|---|
| `keys` | nicht exportierbarer AES-GCM-Schluessel fuer Profil-Caches |
| `localProfile` | genau ein verschluesseltes eigenes Profil |
| `profiles` | ausschliesslich verschluesselte Profile anderer Peers |
| `messages` | lokaler Chatverlauf pro Peer |
| `chatOperations` | idempotente Put-/Delete-/React-Operationen pro Chat |
| `gridPeers` | minimale lokale Routing-Metadaten |
| `media` | verschluesselte Bilder (Galerie, Alben) |
| `albums` | eigene Alben (`ownerId` = eigene ID, mit `acl`) und empfangene Alben anderer Peers (seit Version 8) |
| `statusUpdates` | eigene Status und Status von Freunden, `{ id, peerId, expiresAt, sealed }`, Inhalt mit dem Speicherschluessel verschluesselt (seit Version 9) |

Der Store `keys` enthaelt zusaetzlich den Datensatz `router-auth` mit
`nodeId` und Router-Token. Er spiegelt `localStorage` fuer den Service
Worker, der keinen Zugriff auf `localStorage` hat. Der Datensatz
`push-settings` speichert `compactNotifications` fuer den Service Worker.
Die Datensaetze `app-config`, `app-mode` und `invite-expect:<peerId>` gehoeren
zu den App-Modi (Abschnitt 3.0), `album-keys:*` zu den Alben (5.1). Der Datensatz `chat-gate` spiegelt die Chat-Berechtigungen fuer den Service
Worker (Abschnitt 6.0). Der Datensatz `grid-settings` speichert `silent`, `ttlMinutes`, `liveGrid`,
`cacheEnabled` (Standard an), `useLocation`, `locationLabel` und `safeZones`
(Liste von Geohash-Zellen). Ein fehlender Datensatz entspricht den Standardwerten.
Safe Zones verlassen nie das Geraet: Liegt die eigene Zelle in einer Safe
Zone, registriert sich der Client als `silent`. Weitere Datensaetze:
`chat-scopes` (Chatlisten, 6.0), `discovery-history` (Entdecken-Verlauf in Freundes-Chats), `chat-reads` (Lesestand fuer Ungelesen-Badges, 6.0), `album-defaults`, `album-ticket:<albumId>`
(5.1), `privacy-settings` (Spur-Wasserzeichen) und `status-settings`
(`directOnly`, Status).

### 5.2 Status (R7, `client/app/status.js`)

Nur im Chat- und Freunde-Modus, nur unter Freunden.

| Operation | Inhalt |
|---|---|
| `STATUS_POST` | `{ statusId, kind: 'text' \| 'photo', text (max. 280), color, image (Foto, max. 70 KB), createdAt, expiresAt }` |
| `STATUS_DELETE` | `{ statusId }` |

- Versand an jeden Freund einzeln als `CHAT_OPERATION`: P2P, steht nach 10 s
  kein Kanal, ueber Pfad C (ohne Web Push). Mit `status-settings.directOnly`
  nur P2P. Status landen nicht im Chat-Log; beim naechsten Verbindungsaufbau
  liefert der Absender aktive Status nach, die der Freund noch nicht hat.
- Fotos kommen aus Snap-Kamera und Editor (`openSnapCamera('status')`); jeder
  Freund bekommt sein eigenes Wasserzeichen (wenn eingeschaltet).
- Empfaenger nehmen Status nur von Freunden an und begrenzen `expiresAt` auf
  hoechstens 24 h ab Empfang. Abgelaufene Status loescht der Client beim
  Start und alle 15 Minuten; endet eine Freundschaft, werden deren Status
  sofort geloescht.
- Kurzstatus (Rich Presence): `myProfile.presenceText` (max. 60 Zeichen) steht
  nur im Profil fuer Freunde (signiert) und erscheint neben dem Online-Status
  in Chatliste und Kontaktleiste.
- Datenschutz: ueber Pfad C sieht der Server, dass ein Absender zeitgleich an
  mehrere Empfaenger schickt (Freundeskreis erkennbar); "Status nur direkt"
  vermeidet das.

### 5.1 Alben

Album-Datensaetze (inkl. `secret` und rollender Keys) liegen wie Profile mit dem
Speicherschluessel verschluesselt im Store `albums` (`{ id, sealed: { iv, ciphertext } }`);
alte Klartext-Datensaetze werden beim Laden migriert.

Ein eigenes Album ist `{ id: 'alb_<uuid>', ownerId, name, items: [{ id, version }], acl: [peerId] }`.
Die Bilder (`albimg_<uuid>`, max. 1080 px, JPEG 0.7) liegen verschluesselt in
`media`. Alben sind nicht Teil des Profils.

Teilen: Der Besitzer nimmt den Chat-Partner in die `acl` auf und sendet eine
Chat-Nachricht mit `message.album = { albumId, ownerId, name, cover, count }`
(Deckfoto max. 30 KB). Wie das Deckfoto aussieht, waehlt der Besitzer je
Album (`album.preview`: `normal` scharf, `blur` unscharf, `none` ohne Bild;
Standard `normal`). `blur` wird beim Besitzer gerechnet (auf 1/48 verkleinert,
ueber 1/12 wieder vergroessert, ohne `canvas.filter`), es verlaesst also nie
ein scharfes Deckfoto das Geraet; `none` sendet kein `cover`.

Begrenzt teilen (zweiter Schritt im Sendemenue, ueberspringbar = normal):
`album.limits[viewerId]` = `{ kind: 'views', views: 1-3, used, sessionEndsAt, viewId }`
oder `{ kind: 'time', until }` (15 min, 1 h, 24 h). Ansichten: keine Buendel
vorab (`pushAlbumKeys` ueberspringt die Person); jede `ALBUM_KEY_REQUEST`
(Oeffnen) zaehlt eine Ansicht und bekommt nur das laufende Buendel, gekuerzt
auf 15 Minuten und mit `session: true` (der Betrachter fragt danach nicht von
selbst nach). Jede Oeffnung hat eine eigene `viewId` (`ALBUM_KEY_REQUEST
{ albumId, viewId }`); nur eine erneute Anfrage mit derselben `viewId` in der
laufenden Ansicht zaehlt nicht, eine neue Oeffnung (z. B. nach Neu laden)
zaehlt immer, auch vor Ablauf der alten Ansicht. Die
Ansicht endet mit dem Schliessen: der Betrachter verwirft die Schluessel und
die gespeicherten Ansichts-Buendel (spaet ankommende werden bei geschlossenem
Album gar nicht gespeichert) und meldet das Ende als Chat-Operation
`ALBUM_VIEW_CLOSED { albumId }` (bei offenem Kanal direkt, sonst sofort ueber
Pfad C, klappt das nicht: normale Warteschlange mit Pfad C nach 10 s;
zusaetzlich die alte Direktnachricht gleichen Namens); der Besitzer
beendet die Ansicht und entzieht sofort, wenn alle verbraucht sind, mit
Hinweis "X hat ... fertig angesehen".
Endet die Ansicht ohne Schliessen (Neu laden, App beendet), liegen beim
naechsten Start noch Ansichts-Buendel: `endInterruptedAlbumViews` beendet die
Ansicht dann wie beim Schliessen. Die 15 Minuten bleiben als Sicherheitsnetz
(z. B. Betrachter offline). Beim Schliessen loescht
der Betrachter auch die verschluesselten Albumbilder (die naechste Ansicht
laedt neu). Zeitlich begrenzte Buendel tragen `limitedUntil`; der Betrachter
merkt sich die Frist (`keys`/`album-expires:<albumId>`) und vergisst zur Frist
Album, Bilder, Buendel und Ticket selbst (`runAlbumSelfDestruct`, auch beim
Start), also auch, wenn der Besitzer dann offline ist. Schutz nur gegen
unveraenderte Clients; was angezeigt wurde, kann ein manipulierter Client
kopieren. Zeit:
Buendel enden spaetestens mit `until` (`epochEndsAt` gekuerzt, spaetere
Epochen entfallen, `epochStartsAt` steht dabei). Ist die Frist vorbei bzw.
sind alle Ansichten verbraucht und die letzte vorbei, entzieht
`enforceAlbumLimits` den Zugriff wie von Hand (neue Schluesselversion; Timer,
beim Start erneut geprueft). Jeder Entzug (von Hand oder durch eine Grenze) geht
als Chat-Operation `ALBUM_REVOKE { albumId }` mit Pfad-C-Rueckfall raus (wie
`ALBUM_KEYS`), dazu fuer aeltere Versionen die Direktnachricht `ALBUM_REVOKED`.
Der Betrachter loescht dann Album, Bilder, alle Schluessel-Buendel und das
Zugangsticket des Albums, auch wenn er es nie geoeffnet hat. Die Chat-Karte traegt `album.limit` zur Anzeige.
In der Verwaltung stehen begrenzte Personen mit ihrem Stand; ab 3 Personen ist
der Zugriff eingeklappt. Schon gesendete
Karten behalten ihr Deckfoto. Der Empfaenger akzeptiert den Verweis nur, wenn
`ownerId` dem Absender entspricht.

P2P-Protokoll (nur ueber den verschluesselten DataChannel):

| Nachricht | Richtung | Bedeutung |
|---|---|---|
| `ALBUM_REQUEST { albumId }` | Betrachter -> Besitzer | Albuminhalt anfragen |
| `ALBUM_RESPONSE { album: { id, name, items } }` | Besitzer -> Betrachter | nur wenn der Betrachter in der `acl` steht und die Anfrage offen ist |
| `ALBUM_DENIED { albumId }` | Besitzer -> Betrachter | kein Zugriff; der Betrachter loescht seine Kopie |
| `ALBUM_REVOKED { albumId }` | Besitzer -> Betrachter | Zugriff entzogen oder Album geloescht |

Inhaltsschluessel: Jedes eigene Album hat ein Geheimnis `secret` (32 Byte,
nur beim Besitzer) und eine `keyVersion`. Pro Bild gilt (Schema 2, R3; fuer
alle Betrachter gleich, damit Betrachter Bilder weitergeben koennen)

```
CK = HKDF-SHA256(ikm = secret, salt = "<albumId>:<keyVersion>", info = "og-album-image:<imageId>")
```

Albumbilder gehen nur als Ciphertext unter `CK` raus
(`IMAGE_RESPONSE { imageId, version, keyVersion, keyScheme: 2, encrypted: { iv, ciphertext } }`);
der Betrachter speichert nur den Ciphertext (`media`: `{ encrypted, version,
keyVersion, keyScheme, relayedBy? }`). Der Sender bettet vorher ein
Wasserzeichen mit der ID des Empfaengers ein (Abschnitt 6.2). Gespeicherte
Kopien ohne `keyScheme: 2` (Schema 1, Schluessel pro Betrachter) gelten als
veraltet und werden neu angefragt.

`ALBUM_RESPONSE` enthaelt zusaetzlich `manifest`: einen mit dem
ECDSA-Identitaetsschluessel des Besitzers signierten Umschlag
`{ payload: { id, ownerId, name, keyVersion, updatedAt, items }, publicKey, signature }`.
Betrachter speichern ihn mit dem Album; geprueft wird nur gegen den gepinnten
Schluessel des Besitzers (`verifyEnvelope`).

**Schluesselverteilung (Alben v2, P12)**: Der Schluessel zum Auspacken der
`CK`s setzt sich aus drei Teilen zusammen - eigener Schluessel, Schluessel der
Quelle (Besitzer) und rollender Source-Key `R_e`, den der Besitzer pro Album
und Epoche zufaellig erzeugt:

```
KEK_e = HKDF-SHA256(ikm = ECDH(eigener Identitaetsschluessel, Identitaetsschluessel der Gegenseite),
                    salt = R_e, info = "og-album:<albumId>:<epoch>:<keyVersion>")
```

Der Besitzer schickt jedem Betrachter in der `acl` die Chat-Operation
`ALBUM_KEYS { bundles }` mit je einem Buendel fuer die laufende und die
vorab eingestellten Epochen: `{ albumId, keyVersion, epoch, epochMs,
epochEndsAt, rollingKey, iv, wrapped }` (`wrapped` = AES-GCM unter `KEK_e` ueber alle `CK`s). Weg: P2P,
steht nach 10 Sekunden kein Kanal, Pfad C (kein Web Push). Gesendet wird beim
Start des Besitzers, zu jedem Epochenwechsel (Timer aus `/api/time`), wenn ein
Betrachter online kommt oder sich verbindet, beim Teilen und nach einem Entzug
(neue Version) - pro Betrachter, Album, Version und Epoche hoechstens einmal.
`ALBUM_KEYS` wird nicht ins Operations-Log uebernommen.

Gueltigkeit pro Album (R2): `album.keyEpochMinutes` (0 = Server-Wert
`MEDIA_KEY_EPOCH_MINUTES`, sonst 15, 60, 180, 1440 oder 10080 = 1 Woche; pro
Person ueberschreibbar mit `album.viewerKeyEpochs[viewerId]`, Auswahl neben der
Person in der Album-Karte, "wie Album" loescht den Eintrag) bestimmt die
Epochenlaenge, `album.keyEpochsAhead` (1 bis 3) die vorab gelieferten
Epochen; ein Push enthaelt also hoechstens 4 Buendel. Epoche =
`floor(Serverzeit / epochMs)`. Neue Alben uebernehmen den Standard aus
`keys`/`album-defaults` (`{ epochMinutes, epochsAhead }`). Eine Aenderung
schickt sofort neue Buendel; alte laufen zu ihrem Ende ab, die
Inhaltsschluessel bleiben gleich (kein neuer Bild-Download). Der Betrachter
waehlt das Buendel, dessen Fenster `[epochEndsAt - epochMs, epochEndsAt)` die
Serverzeit enthaelt.

Der Betrachter speichert nur die Buendel (`keys`/`album-keys:<albumId>:<keyVersion>:<epoch>`,
abgelaufene werden geloescht). Beim Ansehen leitet er `KEK_e` fuer die
laufende Epoche ab, packt die `CK`s als nicht exportierbare `CryptoKey`s aus
und haelt sie nur im Arbeitsspeicher; bei `epochEndsAt` werden sie verworfen
und das naechste Buendel geoeffnet. Buendel gelten nur, wenn ihr Absender der
Besitzer des Albums ist. Fehlt ein Buendel, fragt der Betrachter den Besitzer
direkt (`ALBUM_KEY_REQUEST { albumId }`, P2P); dieser antwortet mit einem neuen
`ALBUM_KEYS`.

Folgen: Ein Betrachter sieht ein Album bis zu zwei Epochen weiter, auch wenn
der Besitzer offline ist. Nach einem Entzug steigt `keyVersion` (neue `CK`s),
der entzogene Betrachter bekommt keine Buendel mehr und verliert den Zugriff
spaetestens mit dem Ende der naechsten Epoche.

**Schwarm-Abruf (R3, `client/app/swarm.js`)**: Antwortet der Besitzer nicht
(kein offener Kanal bzw. nach 1,5 s), fragt der Client seine offenen
P2P-Kanaele. Es wird nichts zusaetzlich gespeichert; weitergegeben wird nur,
was der Client selbst schon hat.

| Typ | Antwort | Pruefung beim Empfaenger |
|---|---|---|
| `SWARM_IMAGE_REQUEST { ownerId, imageId, version }` | `SWARM_IMAGE_RESPONSE { ..., data }` | nur oeffentliche Profile; `SHA-256(data)` = `sha256` des Galerie-Eintrags im signierten Profil |
| `SWARM_ALBUM_REQUEST { ownerId, albumId, ticket }` | `SWARM_ALBUM_RESPONSE { ..., manifest }` | Manifest vom gepinnten Besitzer-Schluessel signiert, nur neuere Staende (`keyVersion`, `updatedAt`) |
| `SWARM_ALBUM_IMAGE_REQUEST { ownerId, albumId, imageId, version, ticket }` | `SWARM_ALBUM_IMAGE_RESPONSE { ..., keyVersion, keyScheme, encrypted }` | Bild im Manifest, passende Versionen, eigenes Wasserzeichen; Speicherung mit `relayedBy` |

Zugangstickets: Jedes `ALBUM_KEYS` enthaelt `ticket`, einen vom Besitzer
signierten Umschlag `{ albumId, ownerId, viewerId, keyVersion, expiresAt }`
(`expiresAt` = Ende der letzten gelieferten Epoche). Der Betrachter speichert es
unter `keys`/`album-ticket:<albumId>` und schickt es mit jeder Album-Anfrage an
den Schwarm. Der Weitergebende antwortet nur, wenn die Signatur zum gepinnten
Besitzer-Schluessel passt, `viewerId` der Peer am anderen Ende des
verschluesselten Kanals ist und das Ticket nicht abgelaufen ist. Damit bekommt
ein Zweitaccount ohne eigene Freigabe keine Kopie mit seinem Wasserzeichen,
und die Zugriffsliste bleibt privat.

Wasserzeichen-Pruefung: Verlangt das Manifest ein Wasserzeichen, entschluesselt
der Anfragende die weitergegebene Kopie sofort mit seinen Album-Schluesseln und
behaelt sie nur, wenn sie sein eigenes Tag traegt (`identifyWatermark`). Ein
Weitergebender kann das Wasserzeichen also nicht weglassen oder auf einen
anderen Peer faelschen; ohne gueltige Schluessel nimmt der Client keine
weitergegebene Kopie an.

Ein weitergebender Betrachter braucht selbst gueltige Album-Schluessel: er
entschluesselt seine Kopie, setzt das Wasserzeichen des Anfragenden und
verschluesselt neu unter `CK`. Ansehen kann der Anfragende nur mit eigenen
`ALBUM_KEYS` vom Besitzer; die Zugriffsliste bleibt damit beim Besitzer.
Weitergegebene Kopien werden durch die des Besitzers ersetzt, sobald er
erreichbar ist.

Grenzen:
- Ein berechtigter Betrachter koennte einem anderen ein falsches Bild unter
  `CK` unterschieben (er hat `CK`); das Manifest schuetzt Name und Bildliste,
  nicht den Bildinhalt.
- Das Wasserzeichen ist Abschreckung, kein Beweis: wer den Klartext hat und
  den Client manipuliert, kann es entfernen oder faelschen (das Verfahren ist
  im Client-Code sichtbar).
- Zwei vom Besitzer freigegebene Accounts derselben Person koennen ihre
  Kopien vergleichen und das Wasserzeichen gezielt entfernen (Kollusion).

Galerie-Eintraege tragen `sha256` (Base64 von SHA-256 der Data-URL), alte
Eintraege bekommen ihn beim Start (`ensureGalleryHashes`). Das signierte Profil
enthaelt jetzt auch `audience`, damit Dritte Match-Profile nicht als oeffentlich
weitergeben koennen.

`IMAGE_REQUEST` liefert nur noch Galeriebilder des eigenen Profils oder Bilder
aus Alben, in deren `acl` der anfragende Peer steht. `IMAGE_RESPONSE` wird nur
fuer angefragte Bilder aus dem gecachten Profil oder einem empfangenen Album
desselben Besitzers angenommen. Ein Entzug wirkt fuer neue Anfragen sofort;
bereits empfangene Kopien loescht der Client des Betrachters nach
`ALBUM_REVOKED`/`ALBUM_DENIED` (ohne Garantie gegen manipulierte Clients).

Speicher: Beim Start bittet die App per `navigator.storage.persist()` um
dauerhaften Speicher und zeigt `navigator.storage.estimate()` in den
Einstellungen (Hinweis ab 80 % Belegung). "Nicht mehr benoetigte Medien
entfernen" loescht Eintraege im Store `media`, die weder zur eigenen Galerie,
zu gecachten Galerien, zu Alben noch zu offenen Secure Snaps gehoeren.

Nur eine hoehere Profilversion ersetzt einen vorhandenen Cache.
Das eigene Profil wird nie durch Grid-Tombstones oder Peer-Cache-Bereinigung
geloescht. Beim Upgrade von Version 3 wird ein vorhandenes eigenes Profil
einmalig aus `profiles` nach `localProfile` verschoben.

Fehlt `localProfile`, blockiert ein modaler Erststartdialog die
Router-Registrierung. Er rendert alle Felder aus `PROFILE_SCHEMA`, validiert
Pflichtfelder und wird erst nach erfolgreicher AES-GCM-Speicherung geschlossen.

## 6. Chat-Deltasynchronisation

Chats werden als idempotente Operationen synchronisiert:

- `MESSAGE_PUT` enthaelt eine neue Nachricht. Eine Antwort traegt
  `message.replyTo = { messageId, senderId, preview }` (Vorschau max. 80
  Zeichen); der Empfaenger bereinigt das Feld.
- `MESSAGE_DELETE` ist ein Tombstone fuer eine zuvor gesendete Nachricht.
- `MESSAGE_REACT` setzt die Reaktion eines Absenders auf eine Nachricht
  (`emoji` aus 👍 ❤️ 😂 😮 😢 🔥 oder `null` zum Entfernen). Pro Absender und
  Nachricht gilt die neueste Operation (`createdAt`); aeltere werden aus
  `chatOperations` geloescht. Reaktionen loesen keinen Web Push aus.
- `MESSAGE_EDIT { messageId, text, actorId, createdAt }` (`edit:<id>:<uuid>`,
  seit 2026-10-30): nur der Absender, nur Textnachrichten bzw. Bildunterschriften
  (keine Sprach-, Video- oder Secure-Snap-Nachrichten), Text 1-10000 Zeichen.
  Der Empfaenger setzt `text` und `editedAt`; die neueste Bearbeitung gilt,
  aeltere Edit-Operationen werden geloescht. Das gespeicherte `put:<id>` bekommt
  den neuen Text (Sync mit spaeteren Geraeten), und ein erneut eintreffendes
  `MESSAGE_PUT` mit aelterem `editedAt` ueberschreibt die Bearbeitung nicht.
  Anzeige "bearbeitet" neben der Uhrzeit. Der Service Worker uebernimmt nur
  `MESSAGE_PUT`; Bearbeitungen holt die Seite wie Loeschungen und Reaktionen.
- Nachrichten-Menue: "Kopieren" schreibt sofort im Klick in die Zwischenablage
  (danach erst schliesst das Menue; sonst verweigern Browser den Zugriff), mit
  Rueckfall auf ein verstecktes Textfeld. "Auswaehlen" startet die
  Mehrfachauswahl: Antippen schaltet Nachrichten um, die Leiste oben kopiert die
  Texte ("Name: Text" je Zeile, in Reihenfolge) oder loescht nur eigene;
  Zurueck oder ✕ beendet sie, ein Chatwechsel ebenso.
- Markierungen (`message.starred`) und die Chat-Suche sind rein lokal und
  werden nicht synchronisiert.
- Normale Snaps tragen `snapMode: 'replay'`: der Empfaenger kann sie einmal
  ansehen und einmal wiederholen (lokal `snapViews`). Danach wird `snapData`
  in `messages` und im Operations-Log (`put:<id>`) geloescht, und der
  Empfaenger sendet die Chat-Operation `SNAP_CONSUMED { messageId }`
  (`consumed:<id>`, P2P oder Pfad C, kein Web Push). Der Sender loescht darauf
  seine Kopie (`snapData` und `put:`-Operation), ausser er hat den Snap selbst
  gespeichert. Nur der Empfaenger eines eigenen Einmal-Snaps darf das melden. Mit "Speichern"
  setzt der Empfaenger lokal `snapSaved`; dann bleibt der Snap wie ein Bild im
  Chat. Secure Snaps lassen sich nie speichern. Snaps ohne `snapMode` (vor
  dieser Aenderung) bleiben dauerhaft sichtbar.
- Snaps (`message.snapData`) werden auf max. 1080 px verkleinert und so lange
  komprimiert, bis die Data-URL hoechstens 70 000 Zeichen hat. So passen sie
  auch in Pfad C (Queue-Limit 256 KB Ciphertext, wegen Sprachnachrichten).
- Geht eine eigene Nachricht ueber Pfad C, speichert der Sender
  `cacheExpiresAt` aus der Queue-Antwort. Taucht ihre `put:`-Operation im
  `CHAT_SYNC_HELLO` oder `CHAT_SYNC_INVENTORY` des Peers auf, wird sie als
  `deliveryConfirmed` markiert. Ist die TTL ohne Bestaetigung abgelaufen,
  zeigt der Chat "Nicht abgeholt - wird bei der naechsten direkten Verbindung
  zugestellt"; der naechste Chat-Sync liefert die Operation aus. Zusaetzlich
  stellt `resendExpiredCacheMessages` (30 s nach dem Start, dann stuendlich)
  solche Nachrichten erneut zu (P2P oder neue Pfad-C-Kopie, hoechstens 20 je
  Chat und Lauf), damit sie auch ankommen, wenn beide nie gleichzeitig online
  sind.
- Operationen besitzen global eindeutige IDs und koennen mehrfach empfangen
  werden, ohne doppelte Nachrichten zu erzeugen.
- Von Peer B (P2P, Sync, Pfad C) werden nur Operationen mit `actorId` = B
  angenommen (`isOperationFromPeer`); ein Kontakt kann keine Nachrichten im
  Namen anderer einspielen (SECURITY-HACKATHON.md, S1).
- Signierte Operationen (T36 P0, Grundlage fuer Gruppen/Mehrgeraete): eigene
  Operationen gehen mit `sig` raus = ECDSA P-256 (Identitaets-Signaturschluessel)
  ueber `canonicalJson(operation)` (Schluessel sortiert, `undefined` weg, ohne
  `sig` und `peerId`). Signiert wird beim Senden (`signOwnOperation` in
  `sendSecurePayload` und beim Sync-Versand); gespeichert bleibt die
  unsignierte Fassung bzw. die des Urhebers. Aendert sich eine gespeicherte
  Operation lokal (Bearbeitung, Snap entfernt), faellt ihre Signatur weg.
  Empfang: mit `sig` und gepinntem `profileSigningKey` des Urhebers muss die
  Signatur stimmen, sonst wird verworfen (`operationSignatureAcceptable`);
  ohne `sig` (alte Clients) oder ohne gepinnten Schluessel entscheidet
  vorerst der Kanal. Der Service Worker prueft (noch) nicht.
- Unterhaltungen (T36 P1, `conversations.js`, ohne Migration): im 1:1-Chat
  ist die Unterhaltungs-ID die Node-ID des Partners. Eine Gruppe hat die ID
  `group_<uuid>` und steht ueberall, wo sonst die Partner-ID steht (`messages`,
  `chatOperations`, Chatliste). Gruppen liegen in `keys`/`group:<id>` =
  `{ group: { id, name, members (hoechstens 16 Node-IDs), admins, createdAt } }`,
  geladen in `state.groups`. `sendSecurePayload(groupId, CHAT_OPERATION)`
  verteilt an alle Mitglieder ausser mir (`sendGroupPayload`); die Nutzlast und
  die (signierte) Operation tragen `conversationId`. Empfang: nur bekannte
  Gruppe, Absender und ich sind Mitglied, `conversationId` in Nutzlast und
  Operation gleich (`resolveIncomingConversation`), dann wie gewohnt
  `isOperationFromPeer` und Signatur. Gruppen-IDs sind keine Nodes: kein
  P2P-Aufbau, keine Praesenz, kein Profil-Abruf. Der Service Worker legt
  Gruppen-Nachrichten aus Pushes nicht ab (allgemeine Benachrichtigung, die
  Seite holt sie aus Pfad C).
- Gruppen verwalten (T36 P2a): der Zustand `{ id, name (60), members (<=16),
  admins, createdAt, version, updatedBy, updatedAt }` wird vom aendernden Admin
  signiert (`signOperation` ueber `canonicalJson`) und als `GROUP_STATE
  { state, sig }` an alle Mitglieder und frisch Entfernte geschickt (P2P, sonst
  Pfad C). Annahme (`judgeGroupState`): nur direkt vom Unterzeichner, der Admin
  ist (bei bekannter Gruppe im bisherigen Stand), nur hoehere Version, Admins
  muessen Mitglieder sein; bin ich nicht mehr dabei -> `removed` (nur lesen).
  Signatur wird gegen den gepinnten Schluessel geprueft, sonst entscheidet der
  Kanal. `GROUP_LEAVE { groupId }` darf jedes Mitglied fuer sich schicken; der
  erste verbleibende Admin veroeffentlicht den neuen Stand, die anderen ziehen
  lokal nach; wer austritt (`left`), nimmt keine Zustaende dieser Gruppe mehr an.
  Ein einziger Admin macht vor dem Austritt ein anderes Mitglied zum Admin.
  Chat-Operationen fuer eine noch unbekannte Gruppe werden kurz aufgehoben
  (hoechstens 50) und nach Ankunft des Zustands verarbeitet. Oberflaeche:
  "Neue Gruppe" in der Chatliste (Freunde, im Event-Modus auch Event-Peers;
  nur Chat & Freunde und Event), Gruppenbild aus den Initialen (SVG),
  Absendername ueber fremden Nachrichten, Chat-Menue "Gruppe" (Mitglieder,
  Admin: umbenennen, hinzufuegen, entfernen, zum Admin; alle: verlassen); kein
  Loeschen/Blockieren/Melden fuer Gruppen.
- Verlauf und Abgleich in Gruppen (T36 P2b): der Zustand traegt
  `since { mitglied: ms }` (ab wann jemand den Verlauf bekommt; beim
  Hinzufuegen waehlt der Admin "kein Verlauf" = jetzt oder "letzte 50" =
  Zeitpunkt der 50.-letzten Nachricht; Gruender ab `createdAt`) und
  `memberKeys { mitglied: { x, y } }` (Signaturschluessel, der Admin buergt).
  Beim Verbinden laeuft der Chat-Sync zusaetzlich je gemeinsamer, aktiver
  Gruppe (`CHAT_SYNC_*` mit `conversationId`); ein Mitglied bekommt nur
  Operationen ab seinem `since` (`syncOperationsFor`). Eigene Operationen gehen
  mit `conversationId` signiert raus; fremde, weitergereichte Operationen werden
  nur angenommen, wenn der Weiterreichende Mitglied ist, die Operation zur
  Gruppe gehoert, der Urheber Mitglied ist und die Signatur zum gepinnten oder
  im Zustand bestaetigten Schluessel passt (`acceptRelayedOperation`).
  Ausgetretene/entfernte Gruppen nehmen nichts mehr an und gleichen nicht mehr ab.
- Absender-Schluessel und gebuendelter Pfad C (T36 P2c): jedes Mitglied hat je
  Gruppe einen AES-256-GCM-Schluessel (`keys`/`group-keys:<id>` =
  `{ own: { kid, key }, members: { mitglied: { kid: key } } }`, je Mitglied die
  letzten 3), verteilt paarweise als `GROUP_SENDER_KEY { groupId, kid, key }`
  (P2P oder Pfad C). Neue Mitglieder bekommen den eigenen Schluessel, nach einem
  Entfernen erzeugt jedes Mitglied einen neuen (der Entfernte bekommt ihn
  nicht). `sendGroupPayload`: offene Verbindungen direkt, alle anderen mit
  **einem** Upload `POST /api/cache { recipientIds (<=15), ciphertextPayload =
  { version: 2, kind: 'group', groupId, kid, ciphertext }, ivHex }`; der Router
  legt je Empfaenger eine Zeile ab (Sperre, Quote, Umzug je Empfaenger) und
  antwortet `{ results: [{ recipientId, code, msgId? }] }`; wer im Buendel
  nicht ankam, bekommt es einzeln. Empfang: Gruppen-Buendel nach den
  Einzel-Nachrichten verarbeiten; fehlt der Schluessel noch, bleibt es liegen.
  In Gruppen ist die Signatur Pflicht (`groupOperationSignatureValid`, gepinnter
  oder im Zustand bestaetigter Schluessel), weil alle Mitglieder die
  Absender-Schluessel kennen; Pfad C nimmt nur Uploads unter der eigenen ID an.
  Forward Secrecy (Kette) folgt in P5.
- Visitenkarten in Gruppen: jedes Mitglied hat eine signierte Karte
  `{ ownerId, name, avatar (JPEG 96 px), updatedAt }` (`GROUP_MEMBER_CARD
  { card, sig }`, Name/Bild aus dem Social-Profil), schickt sie Neuen beim
  Beitritt; angenommen nur, wenn Besitzer und Absender mit mir eine aktive
  Gruppe teilen und die Signatur zum gepinnten oder im Zustand bestaetigten
  Schluessel passt. Admins reichen neue Karten an die anderen Mitglieder weiter;
  fehlende Karten erfragt man mit `GROUP_CARD_REQUEST { groupId, memberIds }`
  (nach einem neuen Stand beim Absender, beim Oeffnen der Gruppe bei einem
  verbundenen Mitglied). Gespeichert in `keys`/`group-cards`. Das volle Profil
  bleibt beim Besitzer. Ohne Profil und Karte heisst ein Peer "Unbekannt"
  (nicht mehr "Peer <id>").
- Mehrere Geraete (T36 P4a, `devices.js`): jedes Geraet behaelt seine Node-ID
  (`state.myProfile.id`, Router/Pfad C/Signaling unveraendert). Identitaet =
  Node-ID des Wurzel-Geraets. Geraeteliste `keys`/`device-list` =
  `{ list: { identityId, version, devices: [{ nodeId, key: { x, y }, canAdd,
  addedAt }], updatedBy, updatedAt }, sig }`, signiert von einem Geraet mit
  `canAdd` (`judgeDeviceList`: hoehere Version, Unterzeichner darf hinzufuegen;
  ein frisch gekoppeltes Geraet nimmt die erste Liste nur vom einladenden Geraet
  und nur, wenn es selbst darin steht). Koppeln: Einstellungen > Meine Geraete >
  "Geraet hinzufuegen" erzeugt einen Code (Umzugs-Relay) mit Daten-Buendel ohne
  Router-Token und Umzugs-Vollmacht, dazu `pair = { invite { identityId,
  inviteId, inviter, expiresAt (15 min) }, deviceList, deviceListSig }`. Das
  neue Geraet uebernimmt es beim Einrichten ("Daten von einem anderen Geraet
  uebernehmen") **ohne** IDs umzuschreiben (eigenes Profil bekommt seine
  Node-ID), schickt danach `DEVICE_JOIN { identityId, inviteId, nodeId, key }`;
  das einladende Geraet prueft Einladung und gepinnten Schluessel, nimmt es auf
  (`canAdd: false`) und verteilt `DEVICE_LIST { list, sig }` an alle eigenen
  Geraete. Nicht mitkopiert werden Geraeteliste/Einladungen und
  Gruppen-Absender-Schluessel (`group-keys:*`). Nachrichten von eigenen
  Geraeten gelten als eigene (`isOwnNode`); signiert wird weiter nur, was das
  Geraet selbst geschrieben hat.
- Eigene Geraete spiegeln (T36 P4b): jede eigene Chat-Operation (1:1 oder
  Gruppe) geht zusaetzlich als `CHAT_OPERATION { operation, mirrorOf: <Chat> }`
  an die anderen eigenen Geraete; jede neu angenommene Operation eines Kontakts
  ebenso. Angenommen nur von anderen eigenen Geraeten laut Liste
  (`handleMirroredOperation`), nie weiter gespiegelt. Verbinden sich zwei
  eigene Geraete, gleicht `beginChatSync` alle Chats ab (`CHAT_SYNC_*` mit
  `conversationId` = jeder Chat, ohne `since`), ohne Zustellbestaetigung.
- Kontakte mit mehreren Geraeten (T36 P4c): Kontakte bekommen meine
  Geraeteliste (`DEVICE_LIST` mit fremder `identityId`) bei jeder Aenderung und
  beim Verbinden (`beginChatSync`), sobald ich mehr als ein Geraet habe. Erste
  Liste nur, wenn das Wurzel-Geraet darin den gepinnten Signaturschluessel der
  Identitaet hat; spaetere nur hoehere Version von einem Geraet mit `canAdd` in
  der bisherigen (`judgeContactDeviceList`), signiert vom Absender. Gespeichert
  in `keys`/`contact-devices:<identityId>`. Senden an eine solche Person geht an
  alle ihre Geraete (`sendToContactDevices`, `deviceFanout`); Eingehendes von
  Geraet D gehoert zum Chat der Identitaet (`identityOf`), ebenso Abgleich,
  Sperren (`isPeerBlocked`) und Darstellung (`getPeerPresentation`).
  Jedes Geraet der Person darf die Liste weiterreichen (z. B. der PC bei
  offlinem Handy): geprueft wird die Signatur des unterzeichnenden Geraets
  (`updatedBy`), der Absender muss in der Liste stehen und ein schon gepinnter
  Absender-Schluessel zur Liste passen. Beim Annehmen werden Chats, die schon
  unter der ID eines weiteren Geraets entstanden sind (vor der Liste, oder vom
  Service Worker unter der Geraete-ID abgelegt), in den Chat der Identitaet
  gelegt (`mergeContactDeviceChats`); die Chatliste zeigt Geraete-IDs bekannter
  Kontakte nie als eigenen Eintrag.
- Grid und Verwalten (T36 P4d): kommt ein Geraet in den Vordergrund, meldet es
  `DEVICE_ACTIVE { at }` an die anderen eigenen Geraete (hoechstens alle 30 s).
  Ein Geraet, das nicht das zuletzt aktive ist (`deviceHiddenFromGrid`), meldet
  sich beim Router mit `silent: true` an; so steht die Person nur einmal im
  Grid. Geraete mit `canAdd` koennen anderen das Recht geben
  (`grantDeviceRight`) oder sie entfernen (`removeOwnDevice`, nie die Wurzel,
  nie sich selbst): neue Liste an eigene Geraete und Kontakte, das entfernte
  Geraet bekommt sie auch, sieht sich nicht mehr darin und laeuft danach allein
  weiter.
- Was beim Koppeln mitkommt (Entscheidung 2026-11-10): **alles**, wie beim
  Umzug (Profil, Chats, Gruppen, Kontakte, Alben, Medien, Status, alle
  `opengrid-*`-Einstellungen), dazu die Gruppen-Schluessel der anderen
  Mitglieder (der eigene Absender-Schluessel ist je Geraet) und die Sperren
  (nach dem Beitritt beim Router fuer die neue Node eingetragen). Danach werden
  nur Chats und Gruppen abgeglichen, Einstellungen und Profil nicht.
- Gruppen ueber Geraete: Mitglieder sind Identitaeten (`selfMemberId`,
  `memberIdOf`); eine Node zaehlt als ihre Identitaet (Empfangen, Admin-Rechte,
  Absender-Schluessel, Karten, Austritt). Gesendet wird an alle Geraete der
  Mitglieder (`groupRecipientNodes`, Fan-out und gebuendelter Pfad C), meine
  anderen Geraete bekommen Operationen, Gruppen-Zustaende und Austritte
  gespiegelt (weitergereichter `GROUP_STATE` wird gegen den eigentlichen
  Unterzeichner geprueft). Ein weiteres Geraet schickt Empfaengern vorher seine
  Geraeteliste (je Sitzung und Version einmal); Absender-Schluessel unbekannter
  Geraete werden aufgehoben, bis deren Liste da ist. Anker fuer die Liste eines
  Mitglieds ohne gepinnten Schluessel: `memberKeys` aus einem Admin-signierten
  Gruppen-Zustand. Die Visitenkarte signiert nur das Wurzel-Geraet.
- Medien-Schwarm (T36 P3, `originals.js`): Originale (Bild, Video, Sprach-Rest)
  reisen weiter nur ueber verschluesselte DataChannels, nie ueber Pfad C (dort
  nur die Vorschau). Liefern darf jeder, der das Original hat und die Nachricht
  sehen darf (`mayReceiveOriginal`): eigene andere Geraete, im 1:1 jedes Geraet
  der Partner-Identitaet, in Gruppen jedes aktive Mitglied ab seinem `since`.
  Quellen (`isOriginalSource`): Geraete des Absenders, eigene Geraete, in
  Gruppen alle Mitglieder. `ORIGINAL_REQUEST { messageId, conversationId? }`
  (`conversationId` fehlt nur, wenn es der 1:1-Chat mit dem Gefragten ist);
  wer es nicht hat (oder noch nicht fertig), antwortet `ORIGINAL_MISSING
  { messageId }`, dann fragt der Empfaenger die naechste offene Quelle. Geprueft
  wird immer gegen `original.size` und `original.sha256` der Nachricht (in
  Gruppen signiert), egal wer liefert.
- Forward Secrecy (T36 P5, `forward-secrecy.js`):
  - P2P: `KEY_HELLO` traegt zusaetzlich `ephemeral { x, y, sig }` (Wegwerf-ECDH
    je Kanal, signiert mit dem Identitaets-ECDSA-Schluessel ueber
    `{ purpose: 'p2p-ephemeral', from, to, x, y }`) und `prekey`.
    Sitzungsschluessel = HKDF-SHA-256(salt `opengrid-fs-v1`, info
    `p2p|<ids sortiert>|<x sortiert>`, ECDH(Wegwerf, Wegwerf) ||
    ECDH(Identitaet, Identitaet)); der private Wegwerf-Schluessel wird danach
    verworfen. Gegenstellen ohne `ephemeral` (alte Version) bekommen den
    statischen Schluessel, ausser sie haben schon einmal einen Prekey geschickt
    (dann Abbruch: kein Rueckfall).
  - Prekeys: `keys`/`prekeys` = `{ keys: [{ id, x, y, createdAt, sig,
    privateKey (CryptoKey) }] }`, neu nach 24 h, private Teile nach 7 Tagen
    geloescht (Rotation beim Start, stuendlich und vor dem ersten
    Kanalaufbau). Fremde Prekeys (signiert, `{ purpose: 'prekey', id, x, y,
    createdAt }`) in `keys`/`peer-prekey:<nodeId>`; Absender nutzen sie bis 6
    Tage nach `createdAt`.
  - Pfad C 1:1, Umschlag v3: `{ version: 3, senderPublicKey, ephemeralKey
    { x, y }, prekeyId | null, ciphertext }`; Schluessel = HKDF(info
    `pathc|<sender>|<empfaenger>|<prekeyId|static>`, ECDH(Wegwerf, Prekey bzw.
    Identitaet des Empfaengers) || ECDH(Identitaet, Identitaet)). Der Service
    Worker leitet genauso ab (`swPathCKeyV3`). Version 1 wird weiter gelesen.
  - Gruppen-Buendel v3: `{ version: 3, kind: 'group', groupId, kid, n,
    ciphertext }`; Absender-Schluessel als Kette (`ck`, `n`): Nachrichten-
    schluessel = HMAC(ck, 0x01), naechstes Glied = HMAC(ck, 0x02), altes Glied
    geloescht. `GROUP_SENDER_KEY { key: ck, n }` gibt den aktuellen Stand
    weiter (Neue lesen erst ab dort). Empfaenger rueckt erst nach erfolgreichem
    Entschluesseln vor und hebt uebersprungene Schluessel auf (hoechstens 500).
    Schluessel ohne `n` (alte Absender) werden wie bisher direkt genutzt.

Nach jedem neuen E2EE-Schluessel und vor einem weiteren Nachrichtenversand
tauschen beide Clients die 20 neuesten Operations-IDs aus. Fehlende
Operationen werden angefordert. Aeltere IDs werden anschliessend in
Inventarseiten zu je 50 IDs im Hintergrund verglichen. Die Antwort
(`CHAT_SYNC_OPERATIONS`) geht in Paketen bis 96 KB Klartext-JSON
(`batchSyncOperations`), weil ein DataChannel je Nachricht nur begrenzt viel
nimmt (Chrome ~256 KB); eine einzelne groessere Operation geht allein. Liegt
eine verschluesselte Nutzlast ueber `sctp.maxMessageSize`, versucht
`sendSecurePayload` den Kanal gar nicht erst (Chat-Operationen gehen dann
ueber Pfad C).

Pruefung des Chat-Syncs (2026-11-10):
- IDs: `put:<msgId>`, `delete:<msgId>:<uuid>`, `edit:`/`react:`/... sind
  eindeutig; `applyChatOperation` verwirft bekannte `operationId`s, mehrfaches
  Empfangen ist folgenlos.
- Jede Verbindung vergleicht den ganzen Bestand (HELLO + Inventarseiten), das
  kostet bei langen Chats einige Runden, ist aber vollstaendig.
- Inventarseiten sind Offsets in einer neueste-zuerst-Liste: kommt waehrend
  des Blaetterns etwas dazu oder weg, kann eine ID doppelt oder einmal nicht
  verglichen werden; die naechste Verbindung holt das nach.
- Behoben: zu grosse Sync-Antworten (mehrere Bilder) scheiterten am Kanal-Limit
  (e2e `sync-large`); abgelaufene, unbestaetigte Nachrichten blieben liegen,
  wenn beide nie gleichzeitig online waren.
- Bekannte Grenze: je Chat bleiben nur die neuesten 100 `MESSAGE_DELETE`
  (`trimChatDeleteOperations`); war der Partner bei mehr Loeschungen offline,
  erfaehrt er von den aeltesten nichts.
- Bestaetigt werden nur `put:`-Operationen; Loeschen/Bearbeiten laufen ueber
  ACK, Pfad C und den naechsten Sync.

Jede Nachricht traegt lokal ein `deliveredVia`-Label (nur im Debug-Modus
sichtbar):

| Label | Bedeutung |
|---|---|
| `Establishing secure channel...` | Gesendet, Kanal noch nicht bereit |
| `E2EE P2P` | Direkt ueber den DataChannel gesendet oder empfangen |
| `E2EE Sync` | Beim Empfaenger ueber die Chat-Synchronisation nachgeliefert |
| `Encrypted Path C` | Ueber die Server-Queue gesendet oder empfangen |
| `E2EE Push` | Vom Service Worker aus einer Web-Push-Nachricht gespeichert |
| `Pending` | Weder P2P noch Pfad C erfolgreich; Zustellung beim naechsten Sync |
| `Delivery rejected` | Empfaenger hat Pfad C abgelehnt (z. B. blockiert) |

Steht der Kanal 10 Sekunden nach dem Senden noch nicht, wird die Operation
ueber Pfad C eingestellt; schlaegt auch das fehl, wird sie `Pending`. Beim
Laden eines Chats werden Nachrichten, die laenger als 15 Sekunden auf
`Establishing secure channel...` stehen, ebenfalls auf `Pending` gesetzt.

**Gleichzeitiger Aufbau**: Bieten beide Seiten gleichzeitig an, gilt
"perfect negotiation" (hoeflich ist die Seite mit der groesseren Node-ID, sie
nimmt das Angebot der anderen an). Haengt der Aufbau trotzdem, versucht die
hoefliche Seite es erst nach zufaelligen 1-3 s erneut und gar nicht, wenn die
andere inzwischen begonnen hat (sonst kollidieren beide Wachhunde wieder).
Fehlt beiden das Profil des anderen, wartet die hoefliche Seite 1,5 s mit dem
eigenen Aufbau. Verschluesselte Nachrichten, die vor dem eigenen
Sitzungsschluessel ankommen (beide leiten gleichzeitig ab), werden bis zu 50
Stueck zurueckgehalten und danach in Reihenfolge verarbeitet (vorher gingen
sie verloren, z. B. Profil-Anfragen). Hat eine Seite ihre Verbindung verworfen
und bietet neu an, passt das Angebot oft nicht zur alten Verbindung der
anderen Seite (z. B. andere m-lines nach einem Secure-Snap-Stream).
`applyRemoteOffer` verwirft dann die alte Verbindung und antwortet auf einer
frischen, statt das Angebot abzulehnen.

**Empfangsbestaetigung (P2P)**: Ein offener DataChannel kann halb tot sein
(der Partner hat gerade das Netz verloren, ICE merkt es erst nach bis zu 30 s);
`send()` klappt dann, die Nachricht kommt aber nie an. Der Empfaenger
bestaetigt jede direkt empfangene `CHAT_OPERATION` sofort mit
`CHAT_OPERATION_ACK { operationId }`. Fehlt die Bestaetigung nach 5 Sekunden
(bei noch gepufferten grossen Nachrichten bis zu 60 Sekunden), wird die
Verbindung abgebaut und die Operation ueber Pfad C eingestellt (sonst
`Pending` und erneuter Versand beim naechsten Kanal). Meldet der Server den
Partner offline (`PRESENCE`/`PEER_OFFLINE`), geht Unbestaetigtes und
Wartendes sofort ueber Pfad C. Doppelt ankommende Operationen erkennt der
Empfaenger an der `operationId`. Gilt fuer jede `CHAT_OPERATION`, auch
Loeschen, Bearbeiten, Reaktionen und Snap-Status ohne eigenen Rueckruf
(`sendSecurePayload` ergaenzt ihn), nicht fuer "Status nur direkt".

Pro Chat bleiben maximal 100 `MESSAGE_DELETE`-Operationen erhalten. Eine
geloeschte Nachricht bleibt lokal als Platzhalter sichtbar und wird nicht
durch eine spaeter eintreffende alte Put-Operation wiederhergestellt.

### 6.0 Matching, Chat-Berechtigungen, Profil-Sichtbarkeit

Match-Operationen sind normale Chat-Operationen (P2P, Pfad C, Chat-Sync):

| Operation | Bedeutung |
|---|---|
| `MATCH_PING { actorId, createdAt }` (`flame:<uuid>`) | Flamme; max. eine pro Peer und `FLAME_COOLDOWN_MINUTES` (Client, Standard 60 min), auch nach einem Match |
| `MATCH_RESET { actorId, createdAt }` (`unmatch:<uuid>`) | Match loesen |

Ein **Match** besteht, wenn beide Seiten nach dem letzten `MATCH_RESET` eine
Flamme gesendet haben. Beide Clients berechnen das aus ihrem Operations-Log;
der Server erfaehrt nichts. Flammen loesen keinen Web Push aus.

Seit 2026-10-30 gehen Flammen auch nach dem Match weiter (Benachrichtigung
"Flamme", Interaktion). `matchState[peerId].flames` = Zeitpunkte erhaltener
`MATCH_PING` (hoechstens 50); sichtbar sind die nach dem letzten `MATCH_RESET`
und juenger als `FLAME_VISIBLE_HOURS` (Router, Standard 48 h, `visibleFlameCount`).
Beide Werte kommen als `/api/config.flames = { visibleHours, cooldownMinutes }`
(Umgebung, live im Admin-Panel; ganze Zahlen, 1-720 h bzw. 1-10080 min). Anzeige
`flameIndicator` (Grid-Karte, Chatliste, Profil): bei Match oder sichtbaren
Flammen; 1 = Flamme, 2 = Doppelflamme, ab 3 = Flamme mit Zahl. Ein Match
entsteht weiter aus `receivedAt`/`sentAt` (auch mit abgelaufener Anzeige).

**Freunde (R6, `client/app/friends.js`)**: Im Chat- und Freunde-Modus ersetzt
"Adden" die Flamme; gleiche Mechanik, eigene Beziehung:

| Operation | Bedeutung |
|---|---|
| `FRIEND_PING { actorId, createdAt }` (`friend:<uuid>`) | Anfrage senden bzw. eine erhaltene annehmen |
| `FRIEND_RESET { actorId, createdAt }` (`unfriend:<uuid>`) | ablehnen, zurueckziehen oder Freundschaft beenden |

Befreundet = beide haben nach dem letzten `FRIEND_RESET` ein `FRIEND_PING`
gesendet. Freunde zaehlen wie Matches (`isConnectedPeer`): keine
Chat-Einschraenkungen, volles Profil (`audience` = Freund), Galerie. Match
und Freundschaft sind unabhaengig; ein Grid-Match macht niemanden zum Freund.
Im Freunde-Modus zeigt das Grid nur Freunde (Filter im Client, der Server
kennt keine Freundschaften).

Aus Grid/Event: Chats in `discovery` lassen sich erst nach einem Match adden
(Knopf unter der Match-Info). Die Einstellung `myProfile.allowMatchFriends`
(Standard an) steht im signierten Profil, wird aber nicht als Feld angezeigt:
ist sie aus, bekommt der Match keinen "Adden"-Knopf (`canAddMatch` prueft
beide Seiten). Zusaetzlich ignoriert der Empfaenger `FRIEND_PING` aus
`discovery`-Chats ohne Match oder bei abgeschalteter Einstellung (gespeichert,
aber weder gemeldet noch annehmbar). Wer nur "Entdecken" nutzt (kein Bereich
`social`), sendet immer `allowMatchFriends: false`; wechselt der Bereich und
aendert sich dadurch der Wert, speichert `setModeScope` still eine neue
Profilversion (sonst behielten Matches das alte Profil mit "Adden").

Aendert der andere die Freundschaft (`FRIEND_PING`/`FRIEND_RESET` mit fremdem
`actorId`), schickt der Client danach sein jetzt passendes Profil von sich aus
(`handleIncomingProfileRequest`): die Profil-Anfrage des anderen kam vor der
Operation an und wurde noch mit dem alten Stand beantwortet.

Eine Anfrage verschiebt keinen Chat; nur ganz neue Kontakte (kein Verlauf,
kein Match) landen mit der Anfrage in `social`. Erst die Freundschaft
verschiebt den Chat nach `social`. Stand er vorher in `discovery` (oder hatte
keine Zuordnung, aber ein Match), merkt sich
der Client einen Verweis (`keys`/`moved-chats`, `{ peers: { <peerId>: { at, to } } }`,
alte Eintraege nur mit Zeit = `to: 'social'`,
`client/app/chat-list-menu.js`): in "Grid & Event" erscheint eine gestrichelte
Zeile "Jetzt in Chat & Freunde", die in die andere Liste fuehrt (je nach
Listen-Wechsel-Einstellung Modus oder nur Liste) und sich ueber das Menue
entfernen laesst. Nur so lange die Freundschaft besteht und der Bereich
`social` an ist; nur lokal.

Endet die Freundschaft (`FRIEND_RESET`) und das Match besteht noch, wandert
der Chat zurueck nach `discovery` (bei beiden, jeder Client fuer sich) und in
"Chat & Freunde" erscheint der umgekehrte Verweis "Jetzt in Grid & Event"
(`to: 'discovery'`, Menue: In "Grid & Event" oeffnen, Profil, entfernen). Der
Flirt-Teil entfaellt damit (wieder ein normaler Entdecken-Chat). Ohne Match
bleibt der Chat in `social`.

**Menue der Chatliste**: jede Zeile hat rechts einen Knopf (⋮); langes
Druecken (450 ms, ohne zusaetzliches Oeffnen) oder Rechtsklick oeffnen
dasselbe Menue: Oeffnen, Profil, Chat loeschen, Blockieren/Blockierung
aufheben; bei einem Verweis: In "Chat & Freunde" oeffnen, Profil, Aus dieser
Liste entfernen. Zurueck-Taste schliesst es (`pushModalEntry('chatlistmenu')`).

**Zwei Profile: Entdecken und "Chat & Freunde"** (seit 2026-11-01, `client/app/profile.js`):
Es gibt immer zwei Profile, ohne Schalter. `myProfile` ist das Entdecken-Profil,
`myProfile.social` das fuer "Chat & Freunde" (eigene `fields`, `avatar`,
`avatarFull`, `gallery`). Beim Einrichten gehen die Angaben in beide (Kopie,
Felder, die nur ein Schema kennt, bleiben im anderen leer bzw. werden beim
Senden ausgefiltert); bestehende Profile ohne Social-Teil oder mit frueher
abgeschaltetem Social-Profil (`social.enabled === false`) bekommen beim Laden
eine Kopie (`ensureSocialProfile`). Bilder teilen sich die Kopien; Medien werden
nur geloescht, wenn kein Profil sie mehr nutzt. Werte. Welcher Teil rausgeht: `profileAreaForPeer` = Liste des Chats mit dem
Peer (`chatScopeOf`), ohne Chat der aktive Modus; `buildProfilePayloadFor`,
`activeSchemaFields`, `canPeerAccessImage` (nur Bilder des gesendeten Teils) und
`getRegistrationIdentity` (Router: Name/Bild des aktiven Modus) folgen dem.
Das signierte Profil traegt dann `area` ('discovery' | 'social'); der
Empfaenger ersetzt sein zwischengespeichertes Profil auch bei gleicher Version,
wenn sich `area` aendert (Chat wanderte in die andere Liste). Der Profil-Editor
zeigt bei eingeschaltetem Social-Profil eine Auswahl "Entdecken | Chat &
Freunde" (`state.profileEditArea`, Standard: Bereich des Modus) und nutzt das
Schema des gewaehlten Bereichs (Auswahl nur, wenn beide Bereiche an sind).
Match + Freund: das Profil fuer die Liste `social` traegt zusaetzlich
`discoveryProfile = { fields, avatar, avatarFull, gallery }` (Felder des
Entdecken-Schemas, signiert mit). Der Empfaenger zeigt im Profil-Popup duenne
Reiter "Dating | Freunde" (`profileModalTab`), nur im Entdecken-/Event-Modus
("Dating" vorgewaehlt; in "Chat & Freunde" keine Reiter, das Freundes-Profil); Bilder beider Teile darf er anfragen (`canPeerAccessImage`, Pruefsumme aus
dem jeweiligen Teil). Reine Freunde ohne Match bekommen kein `discoveryProfile`.

**Profilbild in gross** (seit 2026-10-30): Das Profil traegt das Profilbild
mit 200 px (`avatar`). Beim Hochladen legt der Client zusaetzlich eine Fassung
mit hoechstens 1280 px lokal ab (`media`, Id `avatar_<uuid>`) und setzt
`myProfile.avatarFull = { id, version, sha256 }`; der Verweis steht im
signierten Profil (`avatarFull`), immer nur zusammen mit `avatar`. Antippen des
Profilbilds im Profil-Popup oeffnet den Bildbetrachter; ist die grosse Fassung
noch nicht lokal, zeigt er erst die kleine und holt die grosse per
`IMAGE_REQUEST` beim Besitzer (`canPeerAccessImage`: nur wer laut
`buildProfilePayloadFor` den Verweis bekommt). Die Antwort wird gegen
`sha256` aus dem signierten Profil geprueft und im offenen Betrachter getauscht
(`replaceViewerImage`).

**Im Entdecken-Grid verstecken** (seit 2026-10-30, Privatsphaere, nur mit beiden
Bereichen): `myProfile.gridHideFrom` = `off` | `friends` | `contacts` (Freunde
und Chat-Partner), signiert im Profil. Einseitig: gefiltert wird beim anderen
(`hiddenFromMyGrid` in `renderDiscoveryGrid`, nur Entdecken/Event): Freund bzw.
(bei `contacts`) jemand mit Chat, ausser Match. Der Router bleibt unbeteiligt;
wer das Profil (noch) nicht hat, sieht die Karte weiter.

Signiertes Profil: neben `fields`, `avatar`, `gallery` und `audience` sind
jetzt auch `chatPolicy` und `allowMatchFriends` signiert und kommen beim
anderen an (vorher fehlten die Chat-Regeln beim Empfaenger, Absender sahen
immer die Standardregeln).

**Getrennte Chatlisten**: Jeder Chat gehoert zu `discovery` (Grid & Event)
oder `social` (Chat & Freunde), gespeichert in `keys`/`chat-scopes`
(`{ scopes: { <peerId>: scope } }`). Festgelegt beim ersten
Nachrichtenaustausch: eigene erste Nachricht = aktueller Modus, eingehende
erste Nachricht = `message.scope` des Absenders (Feld im verschluesselten
`MESSAGE_PUT`). Freunde sind immer `social`. Chats ohne Zuordnung (aeltere
Versionen) erscheinen in beiden Listen.

**Flirt-Modus im Freundes-Chat** (`client/app/friends.js`): Pro Person gibt
es nur einen Verlauf; jede Nachricht traegt den Bereich, in dem sie
geschrieben wurde (`message.scope`). Wird aus einem Match ein Freund, wandert
der Chat nach `social`. Einen Flirt-Teil (`hasFlirtPart`) hat ein
Freundes-Chat nur mit Match UND Nachrichten aus "Entdecken"; eins allein
reicht nicht (ein Match ohne Flirt-Chat, oder als `discovery` markierte
Nachrichten aelterer Chats ohne Listen-Zuordnung). Ohne Flirt-Teil gibt es
keine Flamme und nichts wird ausgeblendet. Bedienung (nur bei aktivem
Entdecken-Bereich und Flirt-Teil):

- Privat-Modus (seit 2026-10-30): Einstellung `discovery-history.privateMode`
  (Karte unter Chat, sichtbar mit Bereich `social`). Dann gibt es die Lasche in
  jedem Chat in "Chat & Freunde" ohne Flirt-Teil (aus einem Match bleibt es die
  Flamme; nie automatisch an, auch nicht im Entdecken-Modus), mit Auge statt Flamme und
  eigenen Texten; private Nachrichten tragen `scope: 'discovery'` wie
  Flirt-Nachrichten und sind nur in der privaten Ansicht sichtbar (nur Anzeige:
  wer den Privat-Modus nicht an hat, sieht sie normal). Neben der Lasche steht
  die ersten 3 Male der Hinweis "Lange druecken zum Ausblenden"
  (`tabHintShown`), auch beim Flirt-Modus.
- Im Entdecken- oder Event-Modus (App-Modus, nicht nur angesehene Liste) ist
  ein solcher Chat automatisch im Flirt-Modus (seit 2026-10-30); abschalten pro
  Chat ueber die Lasche, gespeichert als Ausnahme `discovery-history.flirtOff`.
  Im Chat-/Freunde-Modus gilt wie bisher `discovery-history.flirt` (Standard
  aus). Ein Moduswechsel zeichnet den offenen Chat neu. Der Verweis in
  "Grid & Event" (siehe oben) oeffnet den Chat im Entdecken-Modus direkt hier,
  also als Flirt; "In Chat & Freunde oeffnen" steht im Menue.

- Lasche mit Flamme (`#chat-flirt-tab`) auf der Oberkante der Eingabeleiste
  ueber dem Senden-Knopf; Antwort-Leiste und Hinweise liegen darunter, der
  Verlauf bekommt unten Platz (`.has-flirt-tab`). Ab einem halben Bildschirm
  hochgescrollt faehrt sie zu einem schmalen Streifen ein
  (`.flirt-tab-collapsed`); Tippen darauf oder Fokus im Eingabefeld klappt sie
  aus (ohne umzuschalten), unten kommt sie von selbst zurueck. Tippen = Flirt-Modus pro
  Chat an/aus (der Fokus des Eingabefelds bleibt, wie er war); lange druecken
  = in diesem Chat ausblenden (zurueck ueber das Chat-Menue). Einstellung
  "Flirt-Knopf über Senden" (`tab`), pro Chat `tabHidden`.
- Flirt-Modus: alles sichtbar, Flirt-Nachrichten markiert (`.flirt-message`),
  neue eigene Nachrichten mit `scope: 'discovery'` (`messageScopeFor`);
  Lasche, Oberkante und Senden in Markenfarbe, Eingabefeld mit Rand und
  "Flirt-Nachricht…"; Album und Video stehen hinter einem Medien-Knopf mit
  einem Menue, das nach oben aufklappt.
- Senden lange druecken = nur diese Nachricht als Flirt (`flirtSendOnce`).
- Normal: neue Nachrichten `social`; Flirt-Nachrichten ausgeblendet, solange
  "Flirt-Verlauf im normalen Chat ausblenden" an ist. Punkt an der Lasche, wenn
  seit dem letzten Blick in den Flirt-Teil (`seen[peerId]`) eine neue,
  ausgeblendete Flirt-Nachricht des anderen kam.
- Chat-Menue: "Flirt-Modus an/aus", "Flirt-Knopf zeigen".

Gespeichert in `keys`/`discovery-history = { hide, flirt, tab, tabHidden,
seen }` (`hide` Standard an, Router-Standard
`CLIENT_DEFAULTS.hideDiscoveryHistory`). Ist der Entdecken-Bereich aus, gibt
es keine Flamme, der Flirt-Teil bleibt verborgen und zaehlt nicht als
ungelesen. Nur Anzeige: nichts wird geloescht, das Gegenueber merkt nichts.
Nachrichten ohne `scope` (aeltere Versionen) bleiben sichtbar.

**Eingebautes Profil-Schema "Entdecken"** (Client `DEFAULT_PROFILE_SCHEMA`,
Router-Standard, `compose.yaml`): Anzeigename, Alter, Position, Groesse (cm),
Gewicht (kg), Koerperbau, Tribes (Mehrfachauswahl), Sucht nach
(Mehrfachauswahl), Beziehungsstatus, Ueber mich. Im Profil-Editor erscheinen
Mehrfachauswahlen als Chips, Einfachauswahlen ohne Pflicht haben einen leeren
Eintrag.

**Sprache der Seite und Browser-Uebersetzung**: `client/i18n.js` setzt
`<html lang>` schon beim Laden des Kopfs auf die aktive Sprache (vorher stand fest
`de` im Markup, Chrome bot dann auch fuer die englische Oberflaeche eine
Uebersetzung an und umgekehrt). Uebersetzen per Browser ist nur fuer die
Oberflaeche erlaubt: Nutzerinhalte (Chatverlauf, Chatliste, Grid, Interaktionen,
Matches, Status, Profilfelder im Profil-Fenster) und die Eingabeleiste tragen
`translate="no"`, damit Chats und Profile nicht an den Uebersetzungsdienst
gehen und das Nachrichtenfeld nicht bricht (Uebersetzen veraendert Textknoten).

**Grid: drei Bereiche** (`client/app/grid-tabs.js`, nur in "Entdecken"):
Grid · Interaktionen · Matches. Interaktionen = eingegangene Flammen und
Profilbesuche (`keys`/`interactions = { items: [{ peerId, kind, at }], seenAt }`,
max. 200), nur lokal; angezeigt als eine Zeile pro Person, neueste Aktivitaet
oben, kurz zusammengefasst ("hat dir eine Flamme geschickt · 3x dein Profil
angesehen"); Badge am Tab = Personen mit Neuem seit `seenAt`; "Flamme zurueck"
bzw. "Schreiben" je Zeile.
Matches: alle gematchten Peers, noch nicht angeschriebene (ohne Chat-Vorschau)
oben, "Schreiben" oeffnet den Chat. Im Social-Bereich gibt es die Tabs nicht.
Kopf: die Tabs stehen oben, mit grauen Zahlen (sichtbare Karten am Grid-Tab,
Matches am Matches-Tab; rot nur das Badge fuer neue Interaktionen); darunter
eine schmale Statuszeile (wo, Stand, "Standort verwenden" solange keiner
gesetzt ist). Aktualisieren: ganz oben nach unten ziehen (eigene Geste, die
installierte PWA auf iOS hat kein Pull-to-Refresh; ab 70 px), am PC ein
kleiner Knopf (nur Daten, ohne Hinweis).

Neu laden (`keys`/`reload-mode`, Einstellungen > Allgemein > Erweitert,
Router-Standard `CLIENT_DEFAULTS.reloadMode`, sonst `full`): gilt fuer
Runterziehen im Grid, in der Chatliste und im eigenen Profil sowie fuer "Am Ende hochziehen: Seite
neu laden" im Chat. `full` = Tab im Browser neu laden; `app` = nur die Daten
der Ansicht (Grid neu abrufen; Chatliste bzw. Verlauf neu laden und den
Router-Cache abholen; Profil neu laden), ohne Hinweis; dann steht im Menue
"Seite neu laden". Das Pull-to-Refresh des Browsers ist ueberall aus
(`overscroll-behavior-y: contain` am `html`), es konkurrierte mit diesen Gesten.

Filter (`client/app/grid-filter.js`, nur auf dem Geraet, `keys`/`grid-filter`):
Panel ueber den Pfeil-Knopf in der Tab-Leiste, gilt fuer alle drei Bereiche.
Entfernung (hoechstens Stufe X) und "nur mit Foto" aus der Grid-Karte;
Zahlenfelder (von-bis) und Auswahlfelder (ODER im Feld) aus dem Profil-Schema,
UND zwischen Feldern. Profile kommen nur P2P: fehlt eins, gilt der Peer als
unbekannt ("Unbekannte zeigen", Standard an). Passende stehen vorne,
unbekannte danach. Die Grid-Karte traegt die Profil-Version (`version`, nur
ein Zaehler, beim Registrieren als `profileVersion` gemeldet, Spalte
`peers.profile_version`): geholt wird nur, wenn das Profil fehlt oder die
Karte eine neuere Version meldet. Die ersten 10 sichtbaren Grid-Peers ohne (aktuelles) Profil bekommen
2 s nach dem Zeichnen (gebuendelt) direkt ein `PROFILE_REQUEST` (je Peer
hoechstens einmal pro Minute; nicht fuer Chat-Partner oder laufende
Verbindungsaufbauten; die hoefliche Seite wartet 1,5 s, sonst verbinden sich
zwei, die sich gegenseitig im Grid sehen, gleichzeitig und der Aufbau bricht
ab, z. B. bei einer gerade geoeffneten Einladung); kommt ein
Profil an, wird das Grid gebuendelt neu sortiert. Im offenen Profil blaettert
seitliches Wischen (bzw. Pfeiltasten) zum naechsten/vorigen Profil der Liste,
aus der es geoeffnet wurde: die Karte folgt dem Finger, faehrt ab 70 px hinaus
und das neue Profil kommt von der anderen Seite; ohne Nachbarn federt sie
zurueck (ohne Animation bei "reduced motion").

**"Nur zeigen fuer ..."** (`client/app/audience.js`, Einstellungen >
Privatsphaere > Sichtbarkeit im Grid, nur "Entdecken"; immer mit dem Schema von
"Entdecken" bzw. im Event-Modus dem Event-Schema, nicht dem gerade aktiven
Modus, `audienceSchema`): Regel ueber das Alter
und alle Auswahlfelder (Einfach- und Mehrfachauswahl) des Profil-Schemas; der
Router laesst alle diese Felder zu (keine Einschraenkung). Freitext-Tags (Typ
`tag`) gehen nicht, sie haben keine feste Werteliste (`keys`/`audience-rule = { enabled, ranges, options }`;
ein Schalter schaltet die Regel ab, ohne sie zu loeschen; das Badge zeigt "Regel aktiv" nur, wenn sie an
ist und etwas gewaehlt ist). Sie geht als
kurzer Binaer-Code mit der Registrierung an den Router (`audience`, Spalte
`peers.audience`, nur die Form wird geprueft: base64url, 2-64 Zeichen) und
kommt mit der Grid-Karte zurueck. Code v2 (Board T42 P1): Byte 0 = 2, dann je
Feld Kopf `Feld-ID | Art << 7`; Auswahl = Laenge (1-4) + Bitmaske (Option mit
ID n = Bit n-1), Bereich = min + max (je 1 Byte). Feld-ID = `id` im Schema
(1-127), Options-ID = `id` einer Option `{ id, value, label }` (1-32); fehlen
sie, gilt die Position + 1. Damit ueberleben Regeln Umsortieren, neue Felder und
neue Optionen; Eintraege zu unbekannten Feldern oder nur unbekannten Optionen
entfallen einzeln. v1 (Byte 1 = 8-Bit-Schema-Fingerabdruck, Kopf = Feldnummer,
Bit = Position) wird weiter gelesen, wenn der Fingerabdruck passt, und beim
naechsten Kodieren zu v2. Beispiel "Alter 21-35, Tribe Twink oder Femme" =
7 Byte, 10 Zeichen. Die App des Betrachters zeigt eine Karte nur, wenn das
eigene Profil passt (ODER im Feld, UND zwischen Feldern; fehlt ein eigener
Wert, passt es nicht). Kaputter Code: Regel ignorieren (Karte sichtbar). Der
Router erfaehrt nichts ueber Betrachter; die Regel ist fuer jeden lesbar, der
die Karte abruft, und ein veraenderter Client koennte sie ignorieren (Hinweis
bei der Einstellung).

Relative Regeln (in `keys`/`audience-rule`, aufgeloest bei jeder Registrierung
mit dem aktuellen Profil, `resolveAudienceRule`): Zahl `{ relative: 'same' }`
= eigener Wert +-3, `'older'` = ab eigenem Wert, `'younger'` = bis eigenem
Wert; Auswahl `'same'` = die eigenen Werte. Fehlt der eigene Wert, entfaellt
der Teil. Startregel ohne eigene Wahl: `CLIENT_DEFAULTS.audience` (gleiche
Form). Mindestwerte des Betreibers: `AUDIENCE_MINIMUM` (JSON wie eine Regel,
nur feste Werte, z. B. `{"ranges":{"age":{"min":18}}}`); der Router mischt sie
beim Registrieren in jeden Karten-Code in "Entdecken"/"Event" (auch ohne
eigene Regel; Bereiche werden enger, Auswahlen geschnitten;
`server/audience.js`, gleicher Code wie der Client, `test/audience-parity.test.js`)
und nennt sie in `/api/config` (`audienceMinimum`) zur Anzeige. Wer den
Wert nicht angegeben hat, sieht dann niemanden (fail closed, gewollt z. B. fuer 18+).

**Verlauf in Seiten** (`client/app/chat-tools.js`): Ein Chat laedt weiter den
ganzen Verlauf aus IndexedDB, zeichnet aber nur einen Teil. Durchgehend: die
letzten 150 Nachrichten (`state.chatRenderLimit`), oben angekommen (bzw.
Knopf "Aeltere Nachrichten laden (N)") 150 mehr, die Position bleibt. Option
"Chat nach Tagen" (`keys`/`chat-view = { byDay }`, Router-Standard
`CLIENT_DEFAULTS.chatPagesByDay`, sonst aus): eine Leiste unter der
Kontaktleiste zeigt den Tag ("Heute", "Gestern", sonst Datum), Pfeile bzw.
seitlich wischen wechseln zu Tagen mit Nachrichten; Senden springt zu heute.
Suche und "nur markierte" durchsuchen immer alles. Tippen auf ein Zitat holt
auch eine nicht gezeichnete Nachricht (`revealChatMessage`).

**Ungelesen-Badges** (`client/app/unread.js`): Lesestand je Chat in
`keys`/`chat-reads` (`{ reads: { <peerId>: ms, '*': ms } }`), nur lokal, geht
weder an den Server noch an den Partner (keine Lesebestaetigung). Ungelesen =
Nachricht des Partners mit `createdAt` nach dem Lesestand, nicht geloescht,
nicht zurueckgehalten, Chat nicht blockiert. `'*'` ist der Stand beim ersten
Start mit Badges (bis dahin gilt alles als gelesen). Gelesen wird, wenn der
Chat sichtbar offen ist (`isChatVisibleFor`); der Lesestand ist dann
`max(jetzt, neuestes createdAt)`, damit Nachrichten mit vorgehender Uhr des
Absenders nicht spaeter erneut zaehlen. Anzeige: Zahl am Chat in Liste,
Kontaktleiste und Schnellwechsel, Summe am Chat-Tab, im Seitentitel und am
App-Symbol (Badging API), Punkt am Listen-Wechsel bei Ungelesenem in der
anderen Liste. Der Service Worker setzt bei einer Push-Benachrichtigung nur
einen Punkt am App-Symbol.

**Chat-Berechtigungen** (`myProfile.chatPolicy = { mode, limit, allowImages }`,
im signierten Profil):

| Modus | Ohne Match |
|---|---|
| `A` | alles erlaubt |
| `B` | max. `limit` (1/3/5/10) Nachrichten des anderen; `allowImages: false` sperrt Snaps, Alben, Secure Snaps |
| `C` | keine Nachrichten |

Durchsetzung beim Empfaenger in `applyChatOperation`: eine `MESSAGE_PUT`
ueber den Regeln wird mit `held: true` gespeichert und nicht angezeigt. Beim
Match werden alle `held`-Nachrichten freigegeben. Ein Chat gilt auch als
angenommen, wenn man dem anderen selbst schon geschrieben hat. Der Client des
Absenders liest die Regeln aus dem Profil und zeigt "Noch N Nachrichten bis
zum Match" bzw. sperrt die Eingabe (nur Anzeige). Die Regeln gelten auch fuer
Eingeladene (Einladungslink): ist bei einem Chat im Bereich "Grid & Event" das
Profil des anderen noch unbekannt, bleibt die Eingabe gesperrt ("Profil wird
geladen"), bis es per `requestMissingProfile` da ist; sonst gingen Nachrichten
raus, die der andere wegen "Nur Matches" still zurueckhaelt.

Der Service Worker kennt die Regeln nicht. Die Seite spiegelt deshalb
`keys`/`chat-gate = { mode, acceptedPeerIds }`. Bei Modus B/C und nicht
angenommenem Absender speichert der SW die Nachricht mit
`held: true, policyPending: true` und zeigt nur die kompakte Benachrichtigung;
die Seite prueft solche Nachrichten beim Laden des Chats.

**Profil-Sichtbarkeit** (`myProfile.visibility`, `myProfile.privateFields`):
Der Besitzer baut die `PROFILE_RESPONSE` pro Betrachter
(`buildProfilePayloadFor`):

| Stufe | Ohne Match | Router |
|---|---|---|
| 1 | alles | Name + Vorschaubild |
| 2 | Profilbild + nicht markierte Felder, keine Galerie (`restricted: true`) | Name + Vorschaubild |
| 3 | nur ID, Stufe, Chat-Regeln (`restricted: true`) | kein Name, kein Bild (Silhouette "Jemand in der Naehe") |

Mit Match bekommt der Betrachter das volle Profil mit `audience: <seine ID>`.
Solche Profile werden nie per Swarm weitergegeben und nur vom adressierten
Peer angenommen; oeffentliche Profile tragen `audience: 'public'`. Ein Wechsel
von `audience` ersetzt den Cache auch ohne neue Version. `IMAGE_REQUEST` fuer
Galeriebilder wird bei Stufe 2/3 ohne Match abgelehnt.

### 6.1 Secure Snaps

Opt-in pro Sender (`keys`/`snap-settings`: `secureSnaps`, Standard-`views` 1,
Standard-`seconds` 10; pro Snap in der Vorschau aenderbar: Ansichten 1/2/3,
Dauer 5/10/30 s oder `0` = bis zum Schliessen, max. 5 Minuten).

- Der Snap wird mit einem frischen AES-GCM-Schluessel verschluesselt
  (`message.secureSnap = { snapId, views, seconds, encrypted }`, kein
  `snapData`) und laeuft wie jede Nachricht ueber P2P oder Pfad C. Der
  Schluessel bleibt beim Sender (`media`/`ssnap_<snapId>`, mit `viewsLeft`).
- Ansehen nur mit Sender online: Der Empfaenger sendet `SNAP_VIEW_REQUEST`
  ausschliesslich ueber einen offenen Kanal (wartet max. 10 s auf den Aufbau).
  Kommt binnen 8 s keine Antwort (Anfrage in einem halb toten Kanal verloren),
  baut der Empfaenger den Kanal neu auf und fragt einmal erneut; danach
  "Der Absender antwortet nicht" statt endlos "Warte auf Freigabe".
  Der Sender zaehlt die Ansicht herunter und versucht zuerst einen
  Live-Stream: `SNAP_STREAM_START { snapId, streamId, seconds, viewsLeft }`,
  dazu ein Video-Track aus `canvas.captureStream()` per Renegotiation auf der
  bestehenden Verbindung. Der Empfaenger antwortet mit `SNAP_STREAM_PLAYING`.
- Kommt binnen 6 s kein `SNAP_STREAM_PLAYING`, sendet der Sender
  `SNAP_VIEW_GRANT { snapId, key, seconds, viewsLeft }`. Der Empfaenger
  entschluesselt nur im Arbeitsspeicher (Blob-URL, Puffer wird ueberschrieben).
  Der Grant gilt auch, wenn der Stream beim Empfaenger schon lief (erste
  Neuverhandlung zu langsam): dann wechselt die Anzeige aufs Bild und die schon
  laufende Zeit zaehlt weiter, statt dass der Snap sofort endet.
- Nach Ablauf der Dauer: `SNAP_STREAM_END` bzw. `SNAP_VIEW_CLOSED`, Track und
  Blob-URL werden verworfen. Wird die App verlassen, schliesst der Viewer sofort.
- Solange der Empfaenger noch Ansichten hat, kann der Sender seinen eigenen
  Snap ansehen (`openOwnSecureSnap`, lokal entschluesselt, ohne Zeitlimit).
- Nach der letzten Ansicht loescht der Empfaenger den Ciphertext; weitere
  Anfragen beantwortet der Sender mit `SNAP_VIEW_DENIED`. Der Sender behaelt
  Schluessel und Ciphertext noch seine eigene Frist lang
  (`snap-settings.ownKeep`: `now`/`15m`/`1h`/`24h`, Standard `1h`, Router
  `CLIENT_DEFAULTS.ownSnapKeep`; `secureSnap.ownKeepUntil`), kann ihn ansehen
  und als Datei speichern; danach loescht `expireOwnKeptSnaps` beides. Dieselbe
  Frist gilt fuer eigene Einmal-Snaps nach `SNAP_CONSUMED` (`ownKeepUntil`,
  das Bild bleibt bis dahin, "Speichern" behaelt ihn dauerhaft).
- Viewer: Bild bzw. Stream immer bildschirmfuellend (`object-contain`, der
  Live-Stream startet oft mit kleiner Aufloesung); zwei Finger bzw. Mausrad
  zoomen bis 5x, gezoomt verschiebt ein Finger das Bild, Schliessen und
  "weiter" nur ungezoomt; beim Oeffnen/Schliessen zurueckgesetzt.
- Grenzen: Screenshots und Bildschirmaufnahmen lassen sich im Browser nicht
  verhindern; ein manipulierter Client kann Frames oder den Schluessel
  behalten. Abschreckung ist das Wasserzeichen.

### 6.2 Wasserzeichen

Snaps (bei der Aufnahme) und Albumbilder (pro Betrachter beim Ausliefern)
tragen unsichtbar ein 32-Bit-Tag = erste 32 Bit von
`SHA-256("og-watermark:" + empfaengerId)`. Verfahren: QIM auf der mittleren
Helligkeit von 16x16-Bloecken (Stufe 8, max. +-4 Helligkeitsstufen), Bit
`i mod 32` pro Block, Auslesen per Mehrheitsentscheid; ab 28/32 passenden Bits
gilt ein bekannter Peer als Treffer. Uebersteht JPEG bis Qualitaet 40 und
1:1-Screenshots, nicht aber Skalieren oder Zuschneiden. Pruefen: Debug-Karte
"Wasserzeichen pruefen" in den Einstellungen.

Einstellung "Spur-Wasserzeichen" (`keys`/`privacy-settings.traceWatermark`,
Standard an): aus = eigene neue Snaps und ausgelieferte Albumbilder werden
nicht markiert. Das signierte Album-Manifest traegt `watermark`; weitergebende
Betrachter (Schwarm) folgen der Einstellung des Besitzers.

### 6.3 Anzeige per Canvas

Albumbilder (Kacheln, Deckfotos), Snaps, Secure Snaps, Chat-Bilder und der
Bildbetrachter zeichnen in `<canvas>` (`client/app/secure-canvas.js`:
`createImageBitmap` aus den Bytes, kein Data- oder Blob-URL im DOM,
Kontextmenue gesperrt). Die Quelle fuer den Betrachter liegt nur in einer
`WeakMap`. Beim Schliessen werden die Canvas geleert. Speichern (Download als
JPEG aus dem Canvas) gibt es nur fuer Chat-Bilder und Videos, nie fuer Alben,
Secure Snaps oder Einmal-Snaps. Wer speichern darf, bestimmt der Absender
(`client/app/media-rights.js`, `keys`/`media-download-settings = { value }`,
`'friends'` Standard oder `'all'`, Router-Standard
`CLIENT_DEFAULTS.mediaDownload`): neue Bild- und Video-Nachrichten tragen
`downloadable`; `canDownloadMedia(message)` erlaubt eigene immer, fremde bei
`'all'` oder wenn der Absender ein Freund ist (fehlt das Feld: nur Freunde).
Im Snap-Editor markiert der Schalter neben den Werkzeugen eine einzelne Aufnahme
als "nicht speicherbar" (`downloadable: 'none'`, je Aufnahme zurueckgesetzt auf
`CLIENT_DEFAULTS.snapSaveable`, Standard speicherbar): dann weder Speichern
noch Teilen, und bei Einmal-Snaps kein "Speichern" im Chat beim Empfaenger.
Der Bildbetrachter entscheidet je Bild (`allowSave` als Array), der
Video-Betrachter hat "Speichern"/"Teilen" mit derselben Regel. Mit derselben Freigabe
erscheint daneben "Teilen", wenn der Browser Dateien teilen kann
(`canShareFiles`: `navigator.canShare({ files })`): `shareCanvasImage` gibt
das JPEG an `navigator.share`; Abbrechen ist kein Fehler. Profil-Galerien bleiben
`<img>`. Kein Schutz gegen Screenshots; Pixel-Verwuerfeln wurde bewusst nicht
gebaut (entschieden 2026-10-24).

Neuzeichnen ohne Flackern: `createSecureImage(..., { reuseKey })` ist der
einzige Weg zu Bild-Canvas in Listen. Mit Schluessel (`image:<id>`,
`video:<id>`, `album-card:<id>`, `album-cover:<albumId>`) merkt sich ein
Register den gezeichneten Canvas; wird die Ansicht neu aufgebaut und ist er
nicht mehr im DOM, kommt bei gleicher Quelle genau dieser Canvas zurueck
(sonst waere ein neuer bis zum asynchronen Zeichnen leer). Das Register
vergisst ab 150 Eintraegen die aeltesten nicht angezeigten (bis 100).

### 6.4 Nacktbild-Filter (T3, `client/app/nudity.js`)

Robustheit (seit 2026-10-30): dieselbe Quelle wird nur einmal gleichzeitig
geprueft (`nudityChecksInFlight`, ein Neuzeichnen haengt sich an); die Kopie
fuer den Worker ist hoechstens 640 px gross; hat ein Modell im Worker schon
gerechnet, gilt je Bild eine Frist von 15 s (sonst 90 s fuer das erste Laden);
nach Ablauf oder einem Absturz wird der Worker beendet, offene Bilder
scheitern sofort, der naechste Aufruf startet ihn neu; jede Pruefung bekommt
einen zweiten Versuch. Im Debug-Modus steht auf einem unscharfen Bild der Grund
(Wert / Schwelle / Modell bzw. Fehlertext), zum Vergleich mit der Testseite.

Standardmaessig aus (`keys`/`nudity-settings = { enabled }`, Router-Standard
`CLIENT_DEFAULTS.nudityFilter`). `drawSecureImage` fragt fuer jeden Canvas ohne
`data-own-image` `shouldBlurImage(bitmap, source)`: alle per
`registerNudityClassifier({ id, classify(bitmap) -> 0..1 })` angemeldeten
Modelle, der hoechste Wert zaehlt, ab 0,7 wird unscharf gezeichnet (Canvas-
`filter: blur`, abgedunkelt, Hinweistext). Werte werden je Quelle gemerkt (max.
200). Ein Tippen (Capture-Listener, stoppt weitere Klick-Handler) zeigt das Bild;
die Quelle bleibt danach ueberall sichtbar (auch im Betrachter). Fehler eines
Modells zaehlen als 0. Ohne Modell wirkt der Filter nicht, die Einstellung sagt
das. Alles lokal, der Server erfaehrt nichts.

Modelle (`server/nudity-model.js`, `client/app/nudity-model.js`,
`client/app/nudity-worker.js`), alle vom Router selbst ausgeliefert:

| `NUDITY_MODEL` | Art | Eingabe | Klassen | Wert |
|---|---|---|---|---|
| `nsfwjs` | NSFWJS MobileNetV2 (TF.js, MIT) | 224, gestaucht | Drawing, Hentai, Neutral, Porn, Sexy | Summe |
| `nsfwjs-mid` | NSFWJS MobileNetV2 Mid (Graph) | 224 | wie oben | Summe |
| `nsfwjs-inception` | NSFWJS InceptionV3 | 299 | wie oben | Summe |
| `bumble` (optional) | Bumble Private Detector (TF.js-Graph, Apache-2.0) | 480, Seitenverhaeltnis erhalten, grau (128) mittig aufgefuellt, `(x - 128) / 128`, flach `[1, 691200]` | Lewd (Ausgabe-Index 0) | Summe |
| `nudenet` (Standard) | NudeNet 320n (ONNX, YOLOv8, AGPL-3.0) | 320, schwarz rechts/unten aufgefuellt, RGB / 255, `[1, 3, 320, 320]` | 18 Koerperteile | hoechste Fundstelle je Klasse, davon das Maximum |

| Route | Inhalt |
|---|---|
| `GET /vendor/nsfwjs/<version>/nsfwjs.min.js` | NSFWJS inkl. TF.js |
| `GET /vendor/nsfwjs/<version>/<ordner>/model.json`, `.../<teil>` | NSFWJS-Modelle (`mobilenet_v2`, `mobilenet_v2_mid`, `inception_v3`), aus dem npm-Paket umgepackt |
| `GET /vendor/tfjs/<version>/tf.es2017.min.js` | TF.js fuer Bumble (ES2017-Build ohne `Function()`-Polyfills) |
| `GET /vendor/nudity-models/bumble/<hash>/model.json`, `.../<teil>` | Bumble (nur Dateien laut Manifest) |
| `GET /vendor/nudity-models/nudenet/<hash>/320n.onnx` | NudeNet |
| `GET /vendor/onnxruntime-web/<version>/ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `.wasm` | Laufzeit fuer NudeNet (optionale Abhaengigkeit) |

Alle mit `Cache-Control: immutable` (Version bzw. Hash im Pfad), im SW wie
andere `/vendor/`-Dateien gecacht. Bumble und NudeNet werden in
`NUDITY_MODEL_DIR` (Vorrang) und danach in `models/` gesucht (Bumble im
Repository, NudeNet laedt das Docker-Image beim Bauen, `models/README.md`); ist
das gewaehlte nicht vorhanden, gilt `nsfwjs`. Standard ist `nudenet` (Nutzertest 2026-10-29: erkennt
maennliche Nacktheit als einziges zuverlaessig). Im Docker-Image kuerzt `scripts/slim-modules.sh` TF.js,
onnxruntime-web, NSFWJS und Font Awesome auf die ausgelieferten Dateien (Image 802 -> 374 MB). `/api/config.nudity` =
aktives Modell flach (`model`, `kind`, `library`, `modelUrl`, `runtimeUrl`,
`size`, `type`, `combine`, `classes` = `NUDITY_CLASSES` gegen die Klassen des
Modells geprueft, sonst dessen Standard) + `threshold` + `models` (alle
installierten mit `defaultClasses`), bzw. `{ model: 'off' }`.

Gibt es ein Modell, meldet `initNudityModel()` einen Klassifikator an; der Web
Worker samt Bibliothek und Modell startet erst beim ersten zu pruefenden Bild
(also nur bei eingeschaltetem Filter). Das Bild geht als `ImageBitmap`-Kopie in
den Worker und wird dort geschlossen; unscharf ab `threshold`. Schwelle: `NUDITY_THRESHOLD` (0,2-0,95), ohne Angabe der
Standard des Modells (`defaultThreshold`: NudeNet 0,4, sonst 0,7). Im Snap-Viewer
(Canvas ohne Klicks) und im Bildbetrachter (Zeiger auf der Buehne gefangen) deckt
ein Tippen auf den Viewer auf (`revealBlurredImage`, im Betrachter ohne Zoom);
die Anzeigezeit eines Snaps laeuft erst danach. Eigene Snaps werden nie geprueft. Bilder laufen
nacheinander durch den Worker (Warteschlange); das Zeitlimit von 90 s je Bild
beginnt erst, wenn der Worker das Bild bekommt (erstes Laden eingeschlossen).
Liefert kein Modell ein Ergebnis (Fehler, Zeitlimit), bleibt das Bild unscharf
mit "Konnte nicht geprueft werden" (nicht gemerkt, beim naechsten Anzeigen neue
Pruefung). Der Wert je Bild steht im Debug-Log (zum Einstellen der Schwelle). Nur das
Worker-Skript bekommt `script-src 'self' 'wasm-unsafe-eval'` (WASM fuer
onnxruntime-web), die Seite bleibt bei `script-src 'self'`.

Warnung vor dem Senden (`confirmNudeSend`, `keys`/`nudity-settings.warnBeforeSend`,
Standard an bzw. `CLIENT_DEFAULTS.nudityWarnBeforeSend`): vor dem Senden aus der
Bild-Durchsicht (`sendPickedReview`) und aus Kamera/Editor (`sendSnapDraft`, auch
Status) prueft das Geraet die eigenen Bilder mit demselben Modell; bei einem
Treffer `confirm` ("Trotzdem senden?"), Abbrechen laesst Entwurf bzw. Durchsicht
offen. Schlaegt die Pruefung fehl, wird normal gesendet (nur Warnung). Beim
Oeffnen der Kamera laedt `warmUpNudityModel()` das Modell vor.

Testseite (Debug-Modus, Medien > Schutz, "Erkennung testen"): Modell waehlen
(vorgewaehlt das aktive), eigene Bilder waehlen, je Bild Wert, Rechenzeit, Werte aller Klassen und ob der Filter es
unscharf zeigen wuerde. Alles lokal.

### 6.5 Admin-Panel (T25, `server/admin.js`, `server/metrics.js`, `client/admin.js`)

Seite `GET /admin` (`admin.html`, CSP wie die App, `noindex`); der Service Worker
laesst `/admin` und `/client/admin.js` durch. Login per Passkey
(`@simplewebauthn/server`, Nutzerpruefung Pflicht, Attestation `none`,
residente Schluessel). RP-ID/Origin aus `APP_URL`, sonst Protokoll + Host der
Anfrage. Tabelle `admin_passkeys` (`id`, `public_key`, `counter`,
`transports`, `name`, `created_at`, `last_used_at`).

| Methode | Route | Funktion |
|---|---|---|
| GET | `/api/admin/session` | `{ loggedIn, setupPending }` |
| POST | `/api/admin/passkeys/options` | Registrierungsoptionen; ohne Sitzung nur mit `setupToken` |
| POST | `/api/admin/passkeys` | Passkey speichern (`challenge`, `response`, `name`); per Setup-Token startet die Sitzung |
| POST | `/api/admin/login/options`, `/api/admin/login` | Anmelden (Challenge einmalig, 5 min) |
| POST | `/api/admin/logout` | Sitzung beenden |
| GET/DELETE | `/api/admin/passkeys`, `/api/admin/passkeys/:id` | Liste, entfernen (nicht den letzten) |
| GET | `/api/admin/status` | Version, System, Peers, Push, Queue, Nacktbild-Modell, Nachweise, Alters-Anker |
| GET | `/api/admin/metrics?range=1h\|24h` | Messreihe |
| GET | `/api/admin/config` | `{ live: { KEY: { value, env, source: env\|panel, updatedAt, options? } }, restartOnly: [{ key, value }\|{ key, secret, set }] }` |
| PUT/DELETE | `/api/admin/config/:key` | Wert setzen (`{ value }`, ungueltig -> 400 mit `reason`) bzw. auf die Umgebung zuruecksetzen |
| GET | `/api/admin/bans` | Sperren (`kind`, `value`, `reason`, `createdAt`; E-Mail/Wallet als HMAC) |
| GET | `/api/admin/queue` | Analyse des Zwischenspeichers (`server/queue-analysis.js`): `total`, `bytes`, `expired`, `oldestAt`, `byAge` (aus der msgId `msg_<zeit>_...`), `recipients` (Top 15 mit `online`/`registered`), `pairs` (Top 15 Absender -> Empfaenger); nie Inhalt oder Art |
| POST | `/api/admin/queue/clear` | `{ scope: 'expired' \| 'recipient' \| 'all', recipientId? }` -> `{ removed }` |
| GET | `/api/admin/reports?status=open\|banned\|dismissed\|all` | Meldungen (`reporterId`, `reportedId`, `matches`, `note`, `status`, `reportsAboutPeer`, `reportersAboutPeer`) + `open` |
| POST | `/api/admin/reports/:id` | `{ action: 'ban' }` (Peer sperren + trennen, alle offenen Meldungen zu ihm `banned`) oder `{ action: 'dismiss' }` |
| POST/DELETE | `/api/admin/bans`, `/api/admin/bans/:kind/:value` | Sperre setzen (`peer` oder `email`; Peer wird getrennt) bzw. aufheben |

Setup-Token: zufaellig (oder `ADMIN_SETUP_TOKEN`), 24 h, nur solange kein
Passkey existiert, steht beim Start im Log. Sitzung: Cookie `og_admin`
(HttpOnly, SameSite=Strict, Pfad `/api/admin`, 12 h, `Secure` bei https); in
der Tabelle `admin_sessions` nur der SHA-256 der ID (uebersteht Neustarts); aendernde Anfragen mit Sitzung brauchen `x-opengrid-admin: 1`.
Rate-Limit `admin` 120/min.

Meldungen (`server/reports.js`): `POST /api/reports` (Peer + Bearer, Rate-Limit
`reports` 10/h je Peer) mit `{ peerId, reportedPeerId, kind: 'leak', matches
(0-32), note? (500) }`; nie ein Bild. Eine offene Meldung je Melder und Peer
(Doppelte -> `{ ok, duplicate }`). Tabelle `reports` (`id`, `reporter_id`,
`reported_id`, `kind`, `matches`, `note`, `created_at`, `status`
open/banned/dismissed, `resolved_at`). App: nach einem Treffer in
"Wasserzeichen pruefen" (`watermark.js`) Notizfeld + "Weitergabe melden".
Manuell (`client/app/report.js`, Chat-Menue "Melden"): `{ kind: 'user', reason,
note? }` mit `reason` aus spam, harassment, sexual, minor, scam, hate,
violence, impersonation, other (Pflicht; bei `other` Notiz ab 3 Zeichen),
Spalte `reason`. Danach bietet die App das normale Blockieren an. Haben
`USER_REPORT_HIDE` (Standard 3, 0 = nie, live) verschiedene Peers mit einem
Konto aelter als `USER_REPORT_MIN_AGE_HOURS` (Standard 24, Schutz vor
Wegwerf-Konten; `reporterSince` im Panel) offene
Meldungen ueber denselben Peer, kommt er in `report_hidden_peers` und sein
Grid-Eintrag wird sofort still (wie "unsichtbar"); jede Anmeldung bleibt
still, bis der Admin sperrt oder "Wieder sichtbar machen" waehlt (`POST
/api/admin/reports/:id { action: 'restore' }`: alle offenen Meldungen zu ihm
erledigt). Bestehende Chats laufen weiter. GIF-Meldungen (`POST
/api/gifs/report`) brauchen ebenfalls `reason` (sexual, violence, hate, spam,
other), Spalte `gif_reports.reason`, das Panel zeigt die Gruende.

Live-Konfiguration (`server/live-config.js`): Tabelle `admin_settings` (`key`,
`value` JSON, `updated_at`). Beim Start gilt ein gespeicherter Wert vor der
Umgebungsvariable (ungueltig -> Warnung, Umgebung). Live: `CLIENT_DEFAULTS`,
`AUDIENCE_MINIMUM` (neu gegen die Schemas berechnet), `NUDITY_MODEL` (nur
installierte oder `off`; die Modell-Routen sind dafuer immer registriert),
`NUDITY_THRESHOLD`, `NUDITY_CLASSES`, `AGE_CHECK` (`provider` nur mit Anbieter,
der dafuer immer vorbereitet wird), `EMAIL_CHECK` (`required` nur mit Versand),
`ABUSE_LOG_DAYS` (`safety.updateConfig`). `/api/config` liefert sofort die neuen
Werte; Apps uebernehmen sie beim naechsten Laden.

Auslastung (`server/metrics.js`): alle 10 s `cpu` (Prozess, Anteil aller Kerne),
`memory` (RSS), `memoryAnon`/`memoryFile` (RssAnon/RssFile aus `/proc/self/status`,
ohne /proc `null`), `heapUsed`, `memoryExternal` (external + arrayBuffers), `systemMemory` (%), `load`, `eventLoopMs` (p99), `sockets`,
`peersOnline`, `requestsPerSecond`, `errorsPerSecond` (5xx), `responseMs`,
`queueMessages`, `queueBytes`, `diskFreeBytes` (Datenordner), `databaseBytes`
(SQLite + WAL). 1 h als 10-s-Werte, 24 h als Minutenwerte (Mittel; Spitzen bei
Event Loop, Antwortzeit, Fehlern). Leck-Hinweis im Panel (`memoryTrend`, nur
24 h): lineare Regression ueber `memoryAnon`, ab 6 h Daten und > 2 MB/h. Tabelle `admin_metrics` (`series` live/day,
`at`, `data` JSON): jede Messung bzw. jeder Minutenwert wird gespeichert, aeltere
als 1 h bzw. 24 h geloescht; beim Start wird der Verlauf geladen. Panel: ein Liniendiagramm je
Wert (keine zweite Achse), aktueller Wert gross, Fadenkreuz + Tooltip,
Warnungen mit Symbol + Text, Tabellenansicht.

## 7. Message Queue Cache API

Die Queue dient ausschliesslich als Store-and-Forward-Speicher fuer bereits
clientseitig verschluesselte Payloads.

| Methode | Route | Funktion |
|---|---|---|
| `POST` | `/api/cache` | Ciphertext mit einer TTL von 1 bis 72 Stunden ablegen |
| `GET` | `/api/gifs` | Freigegebene GIF-Links der Bibliothek (nur mit `GIF_SOURCES` library) |
| `POST` | `/api/gifs` | GIF-Link vorschlagen bzw. aufnehmen |
| `POST` | `/api/gifs/report` | Bibliotheks-GIF melden |
| `GET` | `/api/gif-proxy/token` | Tages-Token fuer den GIF-Proxy (nur mit `GIF_PROXY=on`) |
| `GET` | `/api/gif-proxy` | GIF ueber den Router laden (`url`, `t`) |
| `POST` | `/api/move` | Alte ID nach einem Umzug stilllegen (Token der alten ID, signierter Nachweis); danach 410 fuer `/api/register` der alten ID und `/api/cache` an sie |
| `GET` | `/api/cache/:recipientId` | Gueltige Nachrichten eines Empfaengers lesen |
| `DELETE` | `/api/cache/:msgId` | Verarbeitete Nachricht entfernen |

Alle Queue-Routen verlangen das Capability-Token des Absenders beziehungsweise
Empfaengers als Bearer-Token. Quoten: hoechstens 500 Nachrichten oder 20 MB
Ciphertext pro Empfaenger und 200 Nachrichten pro Absender und Empfaenger;
darueber antwortet `POST /api/cache` mit 429 `Recipient queue is full`.

Der Cloud-Cache ist eine reine Sender-Einstellung (`grid-settings.cacheEnabled`).
Ist er aus, stellt der Client eigene Operationen nicht in Pfad C ein; sie
bleiben lokal und gehen per P2P oder Chat-Sync raus. Eingehende
Pfad-C-Nachrichten anderer Peers werden weiterhin abgerufen und angewendet.

SQLite speichert Message-ID, Empfaenger, optionalen Absender, Ciphertext, IV
und Ablaufzeit. Klartext wird von dieser API weder erwartet noch verarbeitet.

Der Client verwendet Pfad C nur fuer `CHAT_OPERATION`-Payloads, wenn der
direkte P2P-/Signaling-Aufbau fehlschlaegt. Dazu wird mit dem persistenten,
nicht exportierbaren ECDH-Identitaetsschluessel des Senders und dem zuvor per
P2P bekannten Public Key des Empfaengers ein separater AES-GCM-Schluessel
abgeleitet. Ohne bekannten Peer-Key bleibt die Operation lokal in der
Retry-Queue.

Nach erfolgreicher WebSocket-Registrierung liest der Empfaenger seine Queue.
Er akzeptiert nur Absender-Public-Keys, die seinem lokal bekannten P2P-Key
entsprechen. Erst nach erfolgreicher Entschluesselung und idempotenter
Anwendung wird der Queue-Eintrag per `DELETE` entfernt.

## 8. Persistente Chat-Kontrollen

SQLite speichert pro Besitzer/Peer-Paar in `chat_controls`:

- den letzten Loesch-Cutoff `deleted_before`
- den Zeitpunkt einer aktiven Blockierung `blocked_at`
- den letzten Aenderungszeitpunkt

| Methode | Route | Funktion |
|---|---|---|
| `GET` | `/api/chat-controls/:ownerId` | Regeln eines Clients lesen |
| `POST` | `/api/chat-controls` | Chat loeschen oder Peer blockieren |
| `DELETE` | `/api/chat-controls/:ownerId/:peerId/block` | Blockierung entfernen |

Beim Loeschen oder Blockieren entfernt der Router wartende Queue-Payloads in
beide Richtungen. Eine Blockierung verhindert weitere Queue-Zustellungen vom
blockierten Absender. Der Client liest die Tabelle beim Start, nach
WebSocket-Reconnect und bei erneuter Aktivierung. Operationen vor dem
Loesch-Cutoff sowie alle Payloads blockierter Peers werden verworfen.

Der Partner erfaehrt das Loeschen/Blockieren ueber die Chat-Operation
`CHAT_WIPE` (`wipeChatWithPeer`, `client/app/chat.js`). Reihenfolge: bei
offenem Kanal sofort direkt; dann die Chat-Steuerung am Router (die alle
wartenden Payloads des Chats loescht, also auch einen vorher eingereihten
Wipe); danach den Wipe immer ueber Path C einreihen, damit ein offline
Partner ihn beim naechsten Abruf bekommt. Ungesendetes in der lokalen
Warteschlange fuer diesen Chat wird verworfen. Der Empfaenger merkt sich die
`operationId` angewandter Wipes (`localStorage`/`appliedChatWipes`, max. 100)
und ignoriert Doppelgaenger, sonst wuerde ein spaet ankommender zweiter Wipe
auch seither geschriebene Nachrichten loeschen.

Lokale Chatkontakte werden unabhaengig vom Discovery-Grid aus `messages` und
`chatOperations` rekonstruiert. Dadurch kann ein Verlauf auch geoeffnet
werden, wenn beide Clients zuvor offline waren und der andere Peer noch nicht
wieder im Router registriert ist.

### Profil loeschen

`DELETE /api/account/:peerId` (authentifiziert als dieser Peer, `store.deleteIdentity`): Grid-Eintrag (mit
Tombstone in `removed_peers`), Zugangsdaten, Push-Abo, eigene Chat-Kontrollen und wartende Nachrichten
an den Peer werden geloescht, eine offene WS-Verbindung getrennt. Nachrichten von ihm bleiben bis zur
Abholung bzw. zum Ablauf. Ablauf im Client (`client/app/account.js`, Einstellungen > Allgemein, zweimal
bestaetigen): an alle Kontakte (Chats, Freunde, Matches) die Chat-Operation `PROFILE_DELETED` (direkt,
wenn verbunden, und immer ueber Pfad C), dann die Router-Loeschung (schlaegt sie fehl, wird lokal nichts
geloescht), dann IndexedDB, `localStorage`/`sessionStorage` und alle Caches, Neustart mit dem Onboarding.
Beim Kontakt: Nachrichten, Chat-Operationen, Originale, empfangene Alben, Status und das gespeicherte Profil
weg; der Chat bleibt mit einer Systemzeile (`message.system = 'profileDeleted'`, "Profil wurde geloescht",
nicht synchronisiert), schreiben ist gesperrt. `openChatWithPeer` oeffnet so einen Chat nicht, sondern
entfernt ihn (`removeDeletedProfileChat`: Systemzeile, Listeneintrag, Bereich, Ungelesen-Zaehler).

## 9. Web Push und Service Worker

Der Server liefert `client/sw.js` unter `/sw.js` mit Scope `/` aus.

| Methode | Route | Funktion |
|---|---|---|
| `GET` | `/api/push/vapid-public-key` | Oeffentlichen VAPID-Schluessel lesen |
| `POST` | `/api/push/subscribe` | Push-Subscription eines Peers speichern (authentifiziert) |
| `DELETE` | `/api/push/subscribe/:peerId` | Push-Subscription entfernen (authentifiziert) |
| `POST` | `/api/push/nudge` | Abwesenden Empfaenger anstupsen (authentifiziert als Absender) |
| `POST` | `/api/push/settings` | Stumme Benachrichtigungsarten hinterlegen (authentifiziert) |

Benachrichtigungen je Art (Einstellungen > Chat > Benachrichtigungen,
`keys`/`notification-settings = { kinds, shareProfileViews }`, `push.js`):
`match`, `flame`, `add`, `discovery` (Nachricht in "Entdecken"), `chat`
(Nachricht in "Chat & Freunde"), `profileView` (Standard aus), `chatEvents`
(nur in der App: Snap gespeichert, Chat geloescht, Album fertig angesehen). Ein
Schalter steuert Push und Hinweis in der App (`notifyInApp`). Abgeschaltete
Push-Arten meldet der Client dem Router (Router-Standards je Art:
`CLIENT_DEFAULTS.notifyMatch` ... `notifyChatEvents`, `shareProfileViews`;
`mutedKinds`, Spalte
`push_subscriptions.muted_kinds`); der Absender nennt die Art beim
Cache-Eintrag (`notifyKind`) bzw. beim Anstupsen (`kind`), der Router pusht
nur gewollte Arten und schreibt `kind` in den Push. Grund: Browser erwarten zu
jedem Push eine Meldung; still verworfene Pushes fuehren zu Browser-eigenen
Meldungen bzw. zum Entzug des Push-Rechts. Der Router erfaehrt dadurch die Art
eines Ereignisses (nie den Inhalt). Push gibt es jetzt auch fuer Flamme/Match
(`MATCH_PING`), Anfragen (`FRIEND_PING`) und Profilbesuche; der Service Worker
zeigt dafuer "X hat dir eine Flamme geschickt", "Match mit X!" usw. (im
Kompaktmodus ohne Namen) und laesst die Operation in der Queue, die Seite
wendet sie beim Oeffnen an.

Profilbesuch (`PROFILE_VIEW`, Chat-Operation, nicht im Log): nur wenn der
Besucher "Meine Profilbesuche zeigen" eingeschaltet hat (Standard aus), nur in
"Entdecken" (nicht bei Freunden/Chats aus "Chat & Freunde"), hoechstens alle
6 Stunden pro Person (`localStorage`). Der Besuchte sieht ihn nur mit
eingeschaltetem "Profilbesuch".

Anstupsen: eine direkt (P2P) zugestellte Nachricht loest keinen Push aus. Ist
der Empfaenger abwesend (App im Hintergrund, Verbindung steht noch), sieht er
sonst keine Benachrichtigung. Der Absender ruft dann `POST /api/push/nudge
{ senderId, recipientId }` auf (hoechstens alle 15 s pro Partner, `push.js`).
Der Server schickt nur, wenn der Empfaenger laut Signaling wirklich abwesend
oder offline ist, den Absender nicht blockiert hat und eine Subscription hat;
hoechstens einmal pro 15 s und Paar, Rate-Limit `nudge`. Der Push enthaelt nur
`{ type: 'NUDGE', senderId }`, keinen Inhalt. Der Service Worker zeigt dann
(nur ohne sichtbares Fenster) die Kompakt-Meldung bzw. "Neue Nachricht von X"
mit dem gespeicherten Namen.

SQLite speichert pro Peer genau eine Subscription in `push_subscriptions`.
Endpunkte muessen https sein und zu einem bekannten Push-Dienst gehoeren
(`fcm.googleapis.com`, `android.googleapis.com`, `*.push.services.mozilla.com`,
`web.push.apple.com`, `*.push.apple.com`, `*.notify.windows.com`, erweiterbar per
`PUSH_HOST_ALLOWLIST`); IP-Adressen und Zugangsdaten in der URL sind verboten.
So kann kein Client den Server gegen interne Hosts schicken (SSRF). Vor jedem
Push wird das erneut geprueft.
Generierte VAPID-Schluessel liegen in `server_settings`.

Ablauf:

1. `POST /api/cache` mit `notify: true` (nur `MESSAGE_PUT`) loest nach dem
   Speichern einen Web Push an den Empfaenger aus. Der Sender wartet nicht
   darauf.
2. Payload: `{ type: 'PATH_C', msgId, senderId, ciphertextPayload, ivHex }`.
   Ueber 3800 Byte entfallen `ciphertextPayload` und `ivHex`.
3. Der Push wird nach RFC 8291 (`aes128gcm`) verschluesselt und mit einem
   VAPID-JWT (ES256, RFC 8292) signiert.
4. Antwortet der Push-Dienst mit 404 oder 410, wird die Subscription geloescht.

Der Service Worker:

- leitet den Push an ein sichtbares App-Fenster weiter (`PATH_C_AVAILABLE`),
  das die Queue selbst abruft
- sonst: liest Identitaetsschluessel, `router-auth` und den vertrauten
  Peer-Key aus IndexedDB, holt den Ciphertext bei Bedarf aus der Queue,
  prueft den Absender-Key und entschluesselt
- uebernimmt nur gueltige `MESSAGE_PUT`-Operationen idempotent in
  `messages` und `chatOperations` (`deliveredVia: 'E2EE Push'`)
- loescht danach den Queue-Eintrag und zeigt eine Benachrichtigung
- zeigt bei Fehlern eine allgemeine Benachrichtigung; die Nachricht bleibt in
  der Queue
- zeigt im Kompaktmodus (`compactNotifications`, Standard: an) immer nur eine Meldung
  "Neue Nachrichten" ohne Name und Text, mit festem Tag `opengrid-messages`,
  sodass auch mehrere Nachrichten nur eine Meldung ergeben
- nutzt fuer Netzwerkzugriffe ein Timeout von 5 Sekunden
- ruft `skipWaiting()` nie automatisch auf, nur nach `ACTIVATE_UPDATE` von der
  Seite (Nutzer tippt im Update-Hinweis auf "Aktualisieren")

### 9.0 Teilen nach OpenGrid (share_target)

Das Manifest liefert der Server unter `/manifest.webmanifest` (vorher eine
`data:`-URL im Markup; `start_url` und damit die App-Identitaet unveraendert)
mit `share_target` (`POST /share-target`, multipart, Felder `title`, `text`,
`url`, `files` mit `image/*`). Der Service Worker faengt den POST ab
(`handleShareTarget`): hoechstens 20 Bilder bis je 25 MB plus Text (je Feld
4000 Zeichen) in den Cache `opengrid-share-inbox` (`/__share/meta`,
`/__share/file-<n>`), dann `303` auf `/chat?share=1`. Die Seite
(`client/app/share-target.js`) liest und leert den Eingang beim Start und zeigt
"Senden an" mit allen nicht blockierten Chats. Bilder gehen wie aus der Galerie
als Chat-Bilder raus (Wasserzeichen wie gewohnt), Text nur ins Eingabefeld (nie
automatisch senden; Titel/Link, die schon im Text stehen, entfallen). Ohne
aktiven Worker beantwortet der Server den POST ohne zu speichern mit `303` auf
`/chat?share=unavailable`. Nur installierte PWA, nicht auf iOS.

### 9.0a Android-App: Huelle und Bruecke (`android/`, `client/app/native.js`)

Plan und Entscheidungen: `documentation/ANDROID-APP.md` (Phase 1 + 2).

- Die App (`org.opengrid.app`, Kotlin, minSdk 26) zeigt die PWA genau eines
  Routers in einer WebView. Router-Adresse beim ersten Start (nur `https://`;
  `http://` nur im Debug-Build fuer `10.0.2.2`/`localhost`) oder per Link
  `opengrid://connect?url=<router>` (z. B. aus einem QR-Code); ein anderer
  Router nur nach Rueckfrage. Fremde Ursprunge oeffnen im Browser.
- Rechte (Kamera, Mikrofon, Standort) und Dateiauswahl nur fuer den
  Router-Ursprung; die WebView haengt `OpenGridApp/<version>` an den User-Agent.
  Zurueck-Taste = `history.back` der WebView (Modals haengen an der History).
- Keine Sicherung der App-Daten (`allowBackup=false`, Ausschluss in
  `data_extraction_rules`); Umzug spaeter per QR (Entscheidung 7).
- Bruecke: `WebViewCompat.addWebMessageListener` mit dem Objekt
  `window.OpenGridNative`, nur fuer den Router-Ursprung und nur im Hauptframe.
  JSON-Texte, Protokoll `v: 1`:
  - Anfrage der Seite `{ v, id, type, data }`, Antwort `{ v, id, ok, result | error }`
    (Zeitlimit in der Seite 10 s).
  - Ereignis der App `{ v, event, data }`.
  - `capabilities` -> `{ protocol, versionName, versionCode, secureScreen, share }`.
  - `secureScreen { on }` setzt bzw. loescht `FLAG_SECURE` (keine
    Bildschirmfotos/-aufnahmen, schwarzes Bild in "Letzte Apps").
  - `takeShare` -> geteilter Inhalt oder `null` (einmalig): `{ title, text,
    files: [{ type, data (base64) }], skipped }`; bis 20 Bilder, je 15 MB,
    zusammen 40 MB. Ereignis `shareReady`, wenn die Seite schon laeuft. Die
    Seite zeigt dieselbe Chatauswahl wie beim `share_target` (9.0).
  - Die Listen der Typen stehen in `native.js` und `Bridge.kt`; ein Test
    vergleicht sie.
- Bildschirmfoto-Sperre: die Seite prueft (gebuendelt pro Bild nach
  DOM-Aenderungen), ob ein Element mit `data-secure-screen` oder ein
  `canvas.secure-image` sichtbar ist, und meldet nur Wechsel. Markiert:
  Profil-Popup, Medien-Fenster (Alben), Bild- und Videobetrachter, Secure
  Snaps, Status-Ansicht; `#chat-messages` im Flirt-/Privat-Modus; sichere
  Bilder im Chat sind Canvas.
- Router: `GET /app/opengrid.apk` liefert die Datei unter `ANDROID_APK_PATH`
  (Standard `data/opengrid.apk`, 404 ohne Datei); `/api/config.android` =
  `{ available, url, versionCode, versionName, sha256, size, signers }`
  (Version aus `<apk>.json`, vom Build geschrieben; Metadaten 60 s
  zwischengespeichert). Die App vergleicht `versionCode` beim Start und bietet
  das neue APK an.
- `GET /.well-known/assetlinks.json`: Digital Asset Links fuer
  `org.opengrid.app` mit allen Signatur-Fingerabdruecken (Projekt +
  `ANDROID_APP_SIGNERS`), 404 ohne Fingerabdruck. Relationen `handle_all_urls`
  und `get_login_creds`.

### 9.1 Offline (App-Shell)

Der Server setzt beim Ausliefern von `/sw.js` die Asset-Version und die
Precache-Liste ein (`__ASSET_VERSION__`, `__PRECACHE_URLS__`): `/`, alle
`clientAssetFiles` mit `?v=<Version>` ausser den abschaltbaren Teilen (siehe
unten), Font-Awesome-CSS und die woff2-Schriften.

**Abschaltbare Teile** (seit 2026-10-30, `FEATURE_ASSET_FILES` in
`server/app.js`, `client/app/features.js`): was der Router aus hat, liefert er
nicht aus.

| Teil | an, wenn | Dateien |
|---|---|---|
| `nudity` | Nacktbild-Modell nicht `off` (auch live) | `nudity.js`, `nudity-model.js`, `nudity-worker.js` |
| `safety` | `AGE_CHECK` nicht `off` oder `EMAIL_CHECK=required` (auch live) | `safety.js` |
| `agetest` | `AGE_EUDI_TEST` nicht `false` | `age-test.js` |

- `index.html`: Bloecke zwischen `<!-- feature:<name> -->` und
  `<!-- /feature:<name> -->` (Skript-Tags und Oberflaeche) fallen je Anfrage weg
  (`renderFeatureBlocks`); Marker werden immer entfernt.
- Dateien ausgeschalteter Teile: 404. `/api/config.features` listet die
  eingeschalteten.
- `features.js` (immer geladen, vor allen anderen) definiert neutrale Platzhalter
  fuer alle Funktionen, die der Rest der App aus diesen Teilen aufruft
  (`shouldBlurImage` -> false, `confirmNudeSend` -> true, `isSafetyGateActive` ->
  false, ...); das echte Modul ersetzt sie (globale Funktionsdeklaration).
  `test/features.test.js` prueft, dass jede solche Funktion einen Platzhalter hat.
- Kam die Seite aus dem Cache und ist ein Teil inzwischen an, laedt
  `loadEnabledFeatures` (Start) die Skripte nach; ein Grid-403 mit
  `verificationRequired` laedt `safety.js` ebenfalls nach. Der Service Worker
  legt nachgeladene `/client/app/*?v=<Version>` in den Shell-Cache.

- `install`: alle URLs in den Cache `opengrid-shell-<Version>` laden; jede
  Antwort muss `ok` und same-origin sein, sonst wird der Cache verworfen und
  die Installation scheitert (der bisherige Worker bleibt aktiv).
- `activate`: alte `opengrid-shell-*`-Caches loeschen, `clients.claim()`.
- `fetch`: Seitenaufrufe (`/grid`, `/chat/<id>`, ...) zuerst ueber das Netz
  (3 s Timeout), offline die gecachte App-Shell; `/client/*` und `/vendor/*`
  zuerst aus dem Cache; `/api/*`, `/ws` und fremde URLs ungecacht.
- Wartet ein neuer Worker, zeigt die Seite "Eine neue Version ist bereit"
  mit Knopf; nach `controllerchange` laedt sie neu.
- Ohne Verbindung (Browser offline oder WebSocket laenger als 4 s getrennt)
  zeigt die Seite einen Offline-Hinweis; Chats, Profile und Medien kommen
  aus IndexedDB.

Externe Abhaengigkeiten zur Laufzeit gibt es keine mehr: Tailwind wird mit
`npm run build:css` (Tailwind 4, `@tailwindcss/cli`, `client/tailwind.input.css`) nach
`client/tailwind.css` kompiliert (Docker-Build, `prestart`, `pretest`); Font
Awesome kommt aus `node_modules/@fortawesome/fontawesome-free` unter
`/vendor/fontawesome/*`; Platzhalterbilder und App-Icons (`client/icon.svg`, PNG 180/192/512 fuer Manifest und `apple-touch-icon`)
sind lokal.

Ein Klick auf die Benachrichtigung fokussiert die App und oeffnet den Chat
(`OPEN_CHAT`) oder startet sie mit `/?chat=<peerId>`.

## 9.2 Server-Haertung

- Nachweise (T2, `server/safety.js`, `server/safety-store.js`), alles
  standardmaessig aus:
  - `AGE_CHECK` (`off`/`confirm`/`provider`), `AGE_PROVIDER` (`eudi`, `oidc`, `dev`,
    unbekannt = `confirm`), `EMAIL_CHECK` (`off`/`required`),
    `EMAIL_TRANSPORT` (`log` oder `smtp`), `SMTP_URL`, `SMTP_FROM`,
    `SAFETY_KEY`, `ABUSE_LOG_DAYS` (0-14).
  - Altersgruppen: `safety_verifications.age_group` ('adult' | 'minor', alte Eintraege
    'adult'). `confirm` und Anbieter mit "ueber 18" -> adult; ein gueltiger Anbieter-
    Nachweis "unter 18" (EUDI: `age_over_18 = false` eines anerkannten Ausstellers,
    `dev`: `over18: false`) -> minor statt Ablehnung. `/api/safety/status` liefert
    `age.group`, `age/finish` `{ ok, group }`. Ist ein Altersnachweis verlangt,
    filtert `/api/grid` (public und event) auf dieselbe Gruppe wie der Anfragende.
  - "Alter aktualisieren" (seit 2026-11-01, Karte Nachweise, nur `AGE_CHECK=provider`
    mit vorhandenem Nachweis): startet den Anbieter-Nachweis erneut; der neue ersetzt
    den alten (`upsertVerification`), die Altersgruppe folgt ihm (z. B. inzwischen 18).
  - Pflicht-Scan `NUDITY_SCAN_REQUIRED` (live): `/api/config.nudity.required`. App:
    `nudityScanForced()` (minors/minor-chats: Gruppe minor; everyone: alle) erzwingt
    den Filter (Schalter gesperrt, Hinweis); bei `minor-chats` setzen Nachrichten
    mit Bild/Snap/Video von unter 18 `message.nudityScan = true` (verschluesselt,
    `isValidMessage`: boolean), der Empfaenger prueft diese Bilder immer
    (`markForcedNudityScan`).
  - `AGE_PROVIDER` ist live (Panel, vor `AGE_CHECK` angewendet): `none`/`eudi`/`oidc`
    (`dev` nur per Umgebung). Beide Anbieter werden immer erzeugt; `eudi` startet den
    Import der EU-Liste erst bei Auswahl (`activate`). `none` ist bei
    `AGE_CHECK=provider` abgelehnt; stand `AGE_CHECK=provider` ohne Anbieter (dann
    vorerst `confirm`), gilt nach der Auswahl wieder `provider`.
  - OIDC-Pruefdienst `oidc` (`server/age-oidc.js`), Konfiguration `AGE_OIDC_*`
    bzw. live `AGE_OIDC` (JSON: issuer, clientId, clientSecret, scope, claim,
    adultValue, minorValue, redirectUri; in `admin_settings` mit
    `clientSecretEncrypted` = AES-GCM ueber `SAFETY_KEY`, Anzeige nur
    `clientSecretSet`; Speichern ohne `clientSecret` behaelt das alte, `""` loescht):
    - `age/start` -> `{ kind: 'redirect', url }`: Discovery (1 h Cache),
      Authorization Code mit `state`, `nonce` (je 24 Byte) und PKCE S256; `state`
      gehoert zu genau einem Peer, 10 min, einmalig. `redirect_uri` =
      `redirectUri` oder `APP_URL` (sonst Herkunft der Anfrage) + `/age-callback`.
    - App: `/age-callback?code&state` liefert die App aus; `resolveInitialRoute`
      merkt `state.pendingAgeCallback`, nach der Router-Anmeldung
      `age/finish` mit `payload = { code, state }`.
    - Router: Token-Endpunkt (Secret per HTTP Basic, sonst `client_id`), ID-Token
      pruefen: JWS RS/PS/ES 256-512 oder EdDSA ueber JWKS (`kid`, bei unbekannter
      `kid` einmal neu laden; `none`/HS* abgelehnt), `iss`, `aud` (+ `azp` bei
      mehreren), `exp`/`iat` (120 s Toleranz), `nonce`, `sub`. Claim (Pfad mit
      Punkten) aus dem ID-Token, sonst `userinfo` mit gleichem `sub`. Vergleich
      streng per JSON: = `adultValue` -> adult, = `minorValue` -> minor, sonst
      Ablehnung (403, `reason`). `subject` = `oidc:<iss>:<sub>` (als HMAC).
  - EU-Altersnachweis `eudi` (`server/age-eudi.js`, `server/age-trust.js`):
    - `age/start` -> `{ kind: 'eudi', protocol: 'openid4vp-v1-unsigned', request }`,
      `request` = OpenID4VP 1.0 (`response_type: vp_token`, `response_mode: dc_api`,
      `nonce` 32 Byte, 5 min, je Peer eine offene Anfrage) mit DCQL nur fuer
      `age_over_18` je erlaubtem Nachweis (`AGE_EUDI_DOCTYPES`: `av` =
      `eu.europa.ec.av.1`, `pid` = `eu.europa.ec.eudi.pid.1`, `mdl` =
      `org.iso.18013.5.1.mDL`, `gid` = `com.google.wallet.idcard.1`, `photoid` =
      `org.iso.23220.photoid.1` (Namespace `org.iso.23220.1`), eigene als
      `doctype=namespace`), als `credential_sets`-Alternativen.
    - Signiert (Google Wallet, Sparkasse; `server/age-wallet.js`): Ist
      `AGE_EUDI_SIGNING` mit Zertifikat gesetzt, liefert `age/start`
      `{ protocol: 'openid4vp-v1-signed', request: { request: <JWS> } }`:
      - JWS ES256, Header `typ: oauth-authz-req+jwt`, `x5c` = Zertifikat von Google.
      - `client_id` = `x509_hash:<base64url SHA-256 des Blatts>`.
      - `expected_origins` = App-Herkunft plus `android:apk-key-hash:...` je
        App-Signer.
      - `response_mode: dc_api.jwt`; `client_metadata` = `jwks` (P-256-Schluessel
        je Anfrage, `ECDH-ES`), `vp_formats_supported`, `gw_rp_metadata_bytes`.
      - Die Antwort `{ response: <JWE> }` (ECDH-ES, A128GCM/A256GCM) entschluesselt
        der Router. Im SessionTranscript steht als drittes Feld der
        RFC-7638-Thumbprint des Antwortschluessels (als Bytes, ersatzweise
        Base64url-Text).
      - Eine unverschluesselte Antwort auf eine verschluesselte Anfrage wird
        abgelehnt.
    - Schluessel + CSR: Der Router erzeugt den P-256-Schluessel selbst
      (`POST /api/admin/age-signing/csr`) und speichert ihn verschluesselt
      (Betreiber-Schluessel). Das Panel sieht ihn nie.
    - Eingebaute Wurzeln (`server/iaca`): Sparkasse (Standard,
      `AGE_EUDI_BUILTIN_ROOTS=off` schaltet ab); die Google-Sandbox nur auf der
      Testseite.
    - App: `navigator.credentials.get({ mediation: 'required', digital: {
      requests: [{ protocol, data: request }] } })`, Antwort unveraendert an
      `age/finish` (`payload = { protocol, data }`).
    - Router: `vp_token` (je Credential-ID Liste base64url-`DeviceResponse`) mit
      `@animo-id/mdoc` pruefen, Krypto ueber `node:crypto` (ES256/384/512,
      EdDSA). SessionTranscript = Tag-24-CBOR von `[null, null,
      ["OpenID4VPDCAPIHandover", sha256(cbor([origin, nonce, null]))]]`
      (OpenID4VP 1.0, unverschluesselt); Fallback Draft 24 `[origin,
      "web-origin:" + origin, nonce]`. `origin` = `APP_URL`, sonst Protokoll + Host
      der Anfrage. Kette: jedes Zertifikat zur Zeit gueltig, lueckenlos signiert,
      ein Zertifikat der Kette ist selbst Anker oder das letzte wurde von einem
      Anker ausgestellt. Erfolg nur mit erlaubtem Nachweis und `age_over_18 ===
      true`; `subject` = `eudi:` + SHA-256 des CBOR-Geraeteschluessels (fuer
      Sperren, als HMAC gespeichert). Ablehnung -> 403 mit `reason`.
    - Anker: PEM-Dateien aus `AGE_TRUST_CERTS` und die EU-Liste
      (`AGE_TRUSTED_LIST_URL`, ETSI TS 119 612 XML): XML-Signatur (`xml-crypto`)
      mit dem eingebetteten Zertifikat, dessen SHA-256 in
      `AGE_TRUSTED_LIST_SIGNER` stehen muss (Standard: Kommission, `e0a620fb...`,
      gueltig bis 2027-11-17); ausgewertet wird nur der signierte Inhalt
      (Referenz `""`); uebernommen werden `TSPService` mit Typ `.../paa` und Status
      `recognized`/`granted`. Import beim Start und alle 24 h; die letzte gueltige
      Liste liegt als `age-trusted-list.xml` im Datenordner, ein fehlgeschlagener
      Import laesst sie in Kraft.
    - Testseite (`AGE_EUDI_TEST`, Standard an, unabhaengig von `AGE_CHECK`):
      `POST /api/safety/age-test/start` und `/finish` (Peer + Bearer, Rate-Limit
      `safety`) laufen wie `age/*`, aber mit eigenem Anbieter, der der EU-Testliste
      (`acceptance.trust.tech.ec.europa.eu`, Unterzeichner "TEST European
      Commission" `0ccf87a5...`) und der echten Liste vertraut; beide erst beim
      ersten Test geladen, hoechstens taeglich erneuert. Antwort `{ over18, reason,
      details: { origin, transcript, documents: [{ docType, issuer: { name, country },
      ageOver18 }] } }` bzw. `details.errors`; nichts wird gespeichert oder
      freigeschaltet. App: debug-Karte "Altersnachweis testen (Wallet)" unter
      Privatsphaere.
  - SMTP (`server/email-smtp.js`): nodemailer als optionale Abhaengigkeit, erst
    beim ersten Versand geladen; zweisprachige Mail (Betreff `OpenGrid: <code>`),
    Zeitlimit 15 s. Schlaegt der Versand fehl, wird der Code verworfen und
    `/api/safety/email/start` antwortet 502.
  - `GET /api/config` liefert `safety: { ageCheck, ageProvider, emailCheck }`.
  - `POST /api/register`: gesperrte Peers (`safety_bans`, kind `peer`) -> 403.
    Fehlt ein Nachweis, wird der Peer `silent` registriert und die Antwort
    enthaelt `verificationRequired: ['age'|'email']`.
  - `GET /api/grid`: mit Nachweis-Pflicht nur mit `peerId` + Bearer, fehlende
    Nachweise -> 403 `{ verificationRequired }`.
  - `/api/safety/status` (GET), `/api/safety/age/confirm` (`over18: true`),
    `/api/safety/age/start`, `/api/safety/age/finish` (`payload` an den
    Anbieter), `/api/safety/email/start` (`email`), `/api/safety/email/confirm`
    (`code`); alle mit `peerId` + Bearer, Rate-Limit `safety` 20/min.
  - Tabellen: `safety_verifications` (Peer, Art, Methode, Ablauf, HMAC des
    Anbieter-Pseudonyms bzw. der E-Mail, E-Mail AES-256-GCM), `safety_email_codes`
    (HMAC des Codes, 15 min, 5 Versuche), `safety_bans` (`peer`, `email`,
    `subject`), `abuse_log` (Peer, IP, Zeit; je Peer+IP hoechstens 1/h, aelteres
    als `ABUSE_LOG_DAYS` geloescht). Verwaiste Identitaeten verlieren ihre
    Nachweise mit.
  - Anbieter-Nachweise gelten 365 Tage. Betreiber-Werkzeug:
    `scripts/safety-admin.mjs`.

- Aufbewahrung: `peer_credentials.last_active_at` wird bei jeder Registrierung
  gesetzt. Stuendlich loescht der Server Peers, die laenger als
  `CREDENTIAL_RETENTION_DAYS` (Standard 180, mindestens 7) inaktiv sind:
  Zugangsdaten, Push-Abo, eigene Chat-Kontrollen, wartende Nachrichten und den
  Grid-Eintrag.

- Rate-Limits pro IP (Fenster 1 Minute): Registrierung 30, Grid 90, Chat-Kontrollen 30,
  Push-Abo 10; Pfad C 120 pro Absender; WebSocket 300 Nachrichten pro 10 Sekunden
  pro Verbindung (danach `SIGNALING_ERROR` und verworfen). Ueberschreitung: 429
  mit `Retry-After`.
- Sicherheits-Header auf allen Antworten: `Content-Security-Policy`
  (`default-src 'self'`, Bilder auch `data:`/`blob:`, `connect-src` nur eigener
  Host inkl. WebSocket und Nominatim, `frame-ancestors 'none'`,
  `script-src 'self'` ohne `'unsafe-inline'`), `X-Content-Type-Options`,
  `Referrer-Policy: no-referrer`, `Permissions-Policy` (Kamera, Mikrofon und
  Standort nur same-origin), `Cross-Origin-Opener-Policy`, `X-Frame-Options`. Keine
  CORS-Header: die App laeuft same-origin.
- Sprachen (`client/i18n.js`, `server/i18n.js`): Texte unter Schluesseln
  `bereich.name` in `i18n/<sprache>.properties` (UTF-8, Untermenge des
  Java-Formats: `#` Kommentar, `=`/`:` trennt, `\` setzt fort, `\ ` am Anfang
  erhaelt ein Leerzeichen, `\uXXXX`). Der Server kompiliert sie beim Start zu
  `/client/i18n/<sprache>.js` (`I18N_MESSAGES[sprache] = {...}`, im
  Service-Worker-Precache). `i18n.js` waehlt die Sprache (eigene Wahl in
  `localStorage` `opengrid-language`, sonst Router-Standard
  `CLIENT_DEFAULTS.language`, sonst Geraet) und laedt per `document.write`
  synchron nur dieses Woerterbuch (gleiche Herkunft, CSP-konform), weil
  App-Skripte `t()` schon beim Laden nutzen. `t(key, params)`; fehlt ein
  Schluessel, erscheint er selbst. Markup: `data-i18n="schluessel"` (Text) und
  `data-i18n-attr="attr:schluessel;..."`, einmal bei `DOMContentLoaded`
  gefuellt (das deutsche Markup ist nur Rueckfall). Uhrzeiten immer 24 h
  (`formatClockTime`). Profil-Schema: `label`/`default` als Text (bleibt
  unveraendert) oder `{ de, en }` (`localizedText`). Deutsche Texte mit echten
  Umlauten. Service Worker: der Server setzt beim Ausliefern von `/sw.js` nur
  die Schluessel `sw.*` aller Sprachen ein (`__SW_TEXTS__`); `swText(key,
  params)` waehlt nach der Browsersprache (`navigator.languages`, sonst
  Deutsch), weil der SW die Spracheinstellung in `localStorage` nicht lesen
  kann.
- Info-Seite (`server/info-site.js`, `client/info/site.js`, `info-site/`):
  Seiten `info-site/pages/<sprache>/<seite>.md` (feste Liste `INFO_PAGES`,
  dazu `news` = `CHANGELOG.md`), Begriffe `info-site/i18n/<sprache>.properties`
  als `INFO_TERMS` (`/info-site/i18n/<sprache>.js`). Aufloesung im Browser:
  `${schluessel}` rekursiv (max. 8 Ebenen, Schleifen werden zu
  `[[schluessel]]`), im Modus "Einfach erklaert" (Standard, `localStorage`
  `opengrid-info-mode`) zuerst `schluessel.plain`, `${ui:schluessel}` aus dem
  App-Woerterbuch. Links: `page:seite`, `app:` (APP_URL). Ohne `INFO_HOST`
  unter `/info`; mit `INFO_HOST` liefert ein `onRequest`-Hook auf diesem Host
  jede Seitenadresse als Info-Seite (App-Routen gelten dort nicht).
  `/api/config` liefert `infoUrl` fuer die Links in Menue und Onboarding.
- Navigation: unten Grid, Chat, Profil. Die Einstellungen haben keinen eigenen
  Knopf: Zahnrad im Profil-Kopf, Eintrag im Menue, oder vom Profil nach links
  wischen (`TAB_ORDER` grid, chat, editprofile, keys); dabei bleibt "Profil"
  markiert. Das Menue (rechts) schaltet den App-Modus direkt um (Event ohne
  Code fuehrt zur Code-Eingabe) und enthaelt Einstellungen, Changelog,
  Debug-Modus, Abmelden und die Version.
- Einstellungen (`#view-keys`): Bereiche als Tabs (`data-settings-tab` an den
  Karten, `switchSettingsTab` in `settings.js`, letzter Tab in `localStorage`
  `opengrid-settings-tab`; "Debug" nur im Debug-Modus). Zeilen `.setting-row`
  mit Titel, kurzer Beschreibung und rechts einem Schalter (`input.switch`,
  weiter ein echtes Kontrollkaestchen) oder einer Auswahl (`.setting-select`).
- Keine Inline-Handler im Markup: Elemente tragen `data-click`,
  `data-change`, `data-input` oder `data-enter` (Enter-Taste) mit dem Namen
  einer globalen Funktion, Argumente als JSON in `data-args` (Platzhalter
  `$value`, `$checked`, `$number`, `$el`, `$src`, `$event`).
  `client/app/actions.js` verteilt die Ereignisse; `test/markup-actions.test.js`
  prueft, dass es keine `on*`-Attribute gibt und jede Aktion existiert.
- Logs: nur Methode, Pfad ohne Query-String und Statuscode, keine IP-Adressen.
- Capability-Token-Hashes werden konstant-zeitig verglichen.
- `trustProxy` standardmaessig nur fuer Loopback und private Netze (`TRUST_PROXY`).

## 10. Betriebsgrenzen

- Ein Container entspricht einer Signaling-Instanz. Fuer horizontale
  Skalierung waere ein gemeinsamer Pub/Sub-Backplane erforderlich.
- SQLite liegt in einem persistenten Docker-Volume.
- Der Reverse Proxy muss WebSocket-Upgrades fuer `/ws` erlauben.
- Vollstaendige Profile, Klartext-Chats und private Schluessel verbleiben auf
  dem Client.

## 10. Migrationskonvention

Aenderungen an SQLite, IndexedDB, persistenten Schluesseln, Tokens,
Protokoll-Payloads oder Deployment-Konfigurationen muessen zusammen mit einer
ausfuehrbaren Migrationsanweisung ausgeliefert werden. Ein Code-Update ohne
passende Migrationsanweisung gilt bei solchen Aenderungen als unvollstaendig.

Jede Migration erhaelt eine eindeutige, fortlaufende ID im Format
`MIG-YYYYMMDD-NNN`. Sie dokumentiert mindestens:

- Zielversion oder `BUILD_TIMESTAMP`, ab der die Migration erforderlich ist
- betroffene Server-, Browser- und Deployment-Daten
- Voraussetzungen und konkrete Upgrade-Schritte
- automatische Migrationen im Code und verbleibende manuelle Schritte
- Verifikation des erfolgreichen Upgrades
- Rueckfall- oder Wiederherstellungsverfahren

Migrationen muessen idempotent sein oder vor der Ausfuehrung ihren bereits
erreichten Stand pruefen. Server und Client duerfen waehrend eines gestaffelten
Rollouts nicht stillschweigend inkompatibel werden. Fuer eine Uebergangsphase
ist entweder Rueckwaertskompatibilitaet bereitzustellen oder der notwendige
Cache-, Token- beziehungsweise Datenbank-Reset deutlich auszuweisen.

## Schutz vor Fake-Profilen und Nacktbild-Jaegern (T37)

Gilt nur fuer Dating (Entdecken), nicht fuer Chat & Freunde.

- Absender-Schutz (P3, `nudity.js`): erkennt der Nacktbild-Filter vor dem
  Senden ein Treffer-Bild in einem Dating-Chat (`isDatingChat`: Chat-Liste
  `discovery`, ohne Zuordnung im Entdecken-Modus; keine Gruppen), erscheint statt
  der einfachen Nachfrage ein eigenes Fenster: "Als Secure Snap senden"
  (Standard), "Trotzdem normal senden", "Nicht senden". `confirmNudeSend`
  liefert dann `'secure'`; Kamera-Entwurf und Mehrfachauswahl senden alles als
  Secure Snap. Die Einstellung "Vor dem Senden warnen" gilt weiter.
- Kontakt-Bremse fuer neue Konten (P4, Router): Konten juenger als
  `NEW_ACCOUNT_HOURS` (24) erreichen ueber `POST /api/cache` mit `notifyKind:
  'discovery'` hoechstens `NEW_ACCOUNT_DISCOVERY_CONTACTS` (20) verschiedene
  Empfaenger je 24 h; danach `429 { newAccountLimit: true }` (die Nachricht
  bleibt beim Absender und geht P2P, wenn beide online sind). Zaehlung im
  Speicher. Grenze: direkte P2P-Nachrichten sieht der Router nicht, und ein
  veraenderter Client kann eine andere Art angeben.
- Meldegrund `sextortion` ("verlangt Nacktbilder oder erpresst damit"): blendet
  schon ab der Haelfte von `USER_REPORT_HIDE` aus (aufgerundet, mindestens 2,
  `urgentHideThreshold`).
- Entschieden (2026-11-11): der Haken "Profilbild verifiziert" (P1) wird fuer
  Clients ohne App-Attestierung vom Router geprueft; Details offen.

## Rollen der Seite (Android-App, Kern im Hintergrund)

- `APP_ROLE` (`client/app/config.js`) aus `<html data-role>`: `full` (Browser,
  Standard), `core` (`/core.html`, unsichtbare Kern-Seite der App), `ui`
  (Oberflaeche mit Kern, ab K2). Plan und Phasen: `documentation/ANDROID-APP.md`.
- `/core.html` liefert dieselbe App-Shell mit `data-role="core"`; sie steht im
  Precache, der Service Worker antwortet offline mit ihrer eigenen Shell.
- Der Kern arbeitet unabhaengig von der Sichtbarkeit (`isAppActive()`), richtet
  ohne eigenes Profil nichts ein und laedt kein Nacktbild-Modell.
- Oberflaeche <-> Kern (`core-link.js`, K2): `BroadcastChannel('opengrid-core')`,
  Protokoll v1 mit `hello`/`welcome`, `call`/`result`/`callback`, `db`, `live`,
  `ui`, `toast` (Details in ANDROID-APP.md). Lebenszeichen des Kerns:
  `localStorage` `opengrid-core-alive` (wird beim Umzug/Koppeln nicht kopiert).

## "Tippt ..." (CHAT_TYPING)

- `CHAT_TYPING { kind: 'text' | 'snap' | 'media' | 'idle' }` nur ueber einen
  offenen P2P-Kanal (nie Pfad C), nur 1:1. Ausloeser: Eingabe mit Text (alle
  3 s erneuert), leere Eingabe = `idle`, Snap-Kamera fuer den Chat = `snap`,
  Medien-Menue bzw. GIF-Auswahl = `media`. Anzeige im Chat-Kopf ("tippt ...",
  "macht einen Snap ...", "waehlt Medien aus ...") vor "hat den Chat offen";
  endet nach 6 s ohne Erneuerung, mit der eingehenden Nachricht oder wenn der
  Chat geschlossen wird.
- Gegenseitig: Einstellung `keys`/`typing-indicator` (Router-Standard
  `CLIENT_DEFAULTS.typingIndicator`, an); aus = nichts senden, nichts zeigen.
- Spaeter (ANDROID-APP.md, R1): dieselbe Absicht weckt einen schlafenden Kern.

## OpenGrid-Codes einfuegen und scannen (`qr-scan.js`)

- Erkannt werden (`classifyOpenGridCode`): Einladungen (`/invite#...` dieses
  Routers oder nur der Code `<peerId>.<fingerprint>~<modus>`), Einladungen
  anderer Router (nur Hinweis mit Host), Umzugs-/Kopplungs-Codes
  (`/transfer#...`, Hinweis: auf dem neuen Geraet beim Einrichten eingeben) und
  Router-Links (`opengrid://connect?url=...`, in der Android-App Wechsel mit
  Rueckfrage, sonst Hinweis). Alles andere wird ignoriert.
- Einladen-Karte: Feld "Einladungslink oder Code einfuegen" und Knopf
  "Scannen" (Kamera, Rueckseite). Snap-Kamera: alle 0,8 s wird das Livebild
  geprueft; erkannter Code = Hinweis-Knopf im Bild, Antippen schliesst die
  Kamera und oeffnet ihn.
- Erkennung auf dem Geraet: `BarcodeDetector`, sonst jsQR (Apache-2.0) vom
  Router (`/vendor/jsqr/jsQR.js`, erst bei Bedarf geladen). Kein fremder Dienst.

## Erreichbar + wecken (R1, `server/signaling.js`)

- `REGISTER_INBOX { peerId, authToken }` (Posteingang der Android-App, gleiche
  Anmeldung wie `REGISTER_SOCKET`): zaehlt nicht als online, nicht im Grid;
  Antwort `INBOX_REGISTERED`. Der Posteingang bekommt nur `WAKE { reason:
  'signal' | 'cache' | 'intent' }`, nie Signaling-Inhalte.
- Signaling an einen Peer ohne `REGISTER_SOCKET`, aber mit Posteingang: der
  Router haelt es fest (30 s, hoechstens 20 Nachrichten), weckt und antwortet
  dem Absender `PEER_WAKING { targetPeerId }`; meldet sich der Kern an, liefert
  er alles in Reihenfolge nach. Neues im Zwischenspeicher weckt ebenfalls
  (`cache`). `WAKE_REQUEST { targetPeerId }` weckt vorab (`intent`).
- Grenzen: ein Wecken je Absender und Empfaenger je 30 s (Zwischenspeicher je
  10 s), hoechstens 60 je Empfaenger und Stunde; Gesperrte wecken nie (dann wie
  bisher `PEER_OFFLINE_FALLBACK`).
- Praesenz: `PRESENCE { online: false, reachable: true }`, `PRESENCE_SNAPSHOT`
  mit `reachable`; Abos bleiben, solange der Posteingang verbunden ist.
- Client: Chat-Kopf "erreichbar"; bei `PEER_WAKING` wartet der Absender bis zu
  20 s auf den direkten Kanal (Wachhund und Pfad-C-Rueckfall warten), danach
  Pfad C wie bisher. Vorab wecken: Chat oeffnen (baut ohnehin P2P auf) sowie
  Tippen, Snap-Kamera und Medien-/GIF-Auswahl (`wakePeerIfReachable`, je 30 s).

## Grosse P2P-Nachrichten in Stuecken (`PAYLOAD_PART`)

- Ein DataChannel nimmt meist nur ~256 KB je Nachricht (`sctp.maxMessageSize`).
  Ist der Klartext einer sicheren Nachricht groesser als 120 KB (z. B. Profilbild
  in voller Groesse, Galeriebild, Chat-Nachricht mit Bild), schickt der Sender
  ihn als `PAYLOAD_PART { id, index, total, data }` in Stuecken zu 64 KB, jedes
  einzeln verschluesselt, mit Gegendruck auf den Kanal (hoechstens 64 Stuecke).
- Der Empfaenger sammelt je Absender und `id` (hoechstens 8 offene, 60 s),
  setzt zusammen und behandelt das Ganze wie eine normale Nachricht
  (inklusive `isValidSecurePayload`).

## Profilbild-Verifizierung (`server/verify.js`, Board T37)

Nur Dating, aus per Standard (`VERIFY=on`). Plan und Phasen: `documentation/VERIFIZIERUNG.md`.

- `GET /api/config` -> `verify: { enabled, key: { x, y }, steps, days }`; `key` ist der oeffentliche
  P-256-Schluessel des Routers fuer Haken (eigener Schluessel, `server_settings` `verify-badge-key`).
- `POST /api/verify/start { peerId }` (Bearer) -> `{ sessionId, steps, expiresAt, maxFrames }`; `steps` beginnt mit
  `straight`, danach `left`/`right` zufaellig; 3 Minuten gueltig, je Peer 5 Versuche in 24 h (429), Rate-Limit
  `verify` 10/min. Aus oder ohne Modelle: 404.
- `POST /api/verify/finish { peerId, sessionId, frames, profileImage, avatarSha256 }` (Bearer, bis 16 MB):
  `frames` = Folge `{ data, step, t }` (JPEG-Data-URL eines Gesichtsausschnitts, Schritt, Zeit in ms), in der
  Reihenfolge von `steps`; `profileImage` = Profilbild in voller Groesse als JPEG-Data-URL, `avatarSha256` = SHA-256
  (base64) ueber genau diesen String (wie `avatarFull.sha256`). Die Sitzung gilt fuer einen Versuch.
  - Ohne Modell: `checkSequence` (2-48 Bilder, je Schritt >= 2, Schritte in Reihenfolge, `t` steigend, Dauer
    1,5 s bis 3 min), sonst `reason: 'sequence'`.
  - Stichprobe `pickFrames`: je Schritt ein zufaelliges Bild plus ein weiteres. Nur diese (+ Profilbild) rechnet ein
    Worker-Thread (`server/verify-worker.js`, Modelle nach 5 min Leerlauf entladen): je Bild genau ein Gesicht
    (YuNet, Mindestseite 60 px); Kopfhaltung `(Nase.x - Augenmitte.x) / Augenabstand`: `straight` |w| <= 0,12,
    `left` >= 0,22, `right` <= -0,22 (Bild nicht gespiegelt); SFace-Kosinus zur `straight`-Probe >= 0,3 und
    `straight` vs. Profilbild >= `VERIFY_THRESHOLD`.
  - Antwort abgelehnt: `{ ok: false, reason, step? }`, `reason` aus `profile-hash`, `sequence`, `profile-image`,
    `profile-face`, `frame`, `no-face`, `many-faces`, `too-far`, `pose`, `not-same-person`, `mismatch`;
    abgelaufen 410 `expired`, Pruefung nicht moeglich 503 `unavailable`.
  - Antwort ok: `{ ok: true, badge: { subject, avatarSha256, issuedAt, expiresAt }, sig }`. `sig` = ECDSA P-256
    SHA-256 ueber das kanonische JSON von `badge` (wie `signOperation`, roh r||s, base64); pruefbar mit
    `verifyOperationSignature({ ...badge, sig }, key)`.
- Live-Anleitung: `/api/config` `verify.detector = { library, runtimeUrl, modelUrl }` (onnxruntime-web + YuNet unter
  `/vendor/verify/<ort-version>/`), Web Worker `client/app/verify-worker.js` (CSP erlaubt dort WASM). Der Client nimmt
  nur auf, wenn die Haltung strenger passt als beim Router (`straight` |w| <= 0,08, gedreht >= 0,3), je Schritt 4
  Ausschnitte (2,2 x Gesicht, 256 px).
- Gespeichert wird nur `verified_peers (peer_id, expires_at, thumb_sha)`; `/api/grid` setzt dann `verified: true` an der Karte.
  - `thumb_sha` = SHA-256 des Vorschaubilds aus der Registrierung zum Zeitpunkt der Pruefung (`none` = kein
    Bild). Weicht das aktuelle Vorschaubild ab (neues Profilbild), gilt der Peer fuer den Router nicht mehr als
    verifiziert. Alte Eintraege ohne Wert binden sich einmal an das aktuelle Bild.
- `VERIFY_GRID=on` (nur mit `VERIFY=on`, live im Panel; `/api/config` `verify.gridOnly`): `GET /api/grid`
  (Entdecken, `scope=public`) verlangt `peerId` + Bearer. Nicht verifiziert -> `403 { profileVerificationRequired:
  true }`, die App zeigt statt des Grids einen Hinweis mit Knopf zur Verifizierung. Verifizierte sehen nur
  verifizierte Peers. Event und Freunde sind nicht betroffen.
- Client (`client/app/verify.js`): Karte `#verify-card` im Profil-Editor (nur Entdecken-Profil, nur mit
  `verify.enabled`), Zustimmung, Frontkamera (`facingMode: 'user'`, Vorschau gespiegelt, Ausschnitte ungespiegelt),
  Live-Anleitung mit Fortschrittspunkten je Schritt, 25 s je Schritt. `profileImage` ist die lokal gespeicherte grosse
  Fassung (`media` `avatarFull.id`), nur wenn ihr SHA-256 zu `avatarFull.sha256` passt.
- Der Haken liegt verschluesselt im eigenen Profil (`myProfile.verification = { badge, sig }`) und geht als
  `verified: { badge, sig }` im signierten Profil mit (`signProfileData`), nur im Entdecken-Profil und nur,
  solange `badge.subject` = eigene ID, `badge.avatarSha256` = `avatarFull.sha256` und `expiresAt` in der Zukunft.
  Ein neues Profilbild loescht ihn. `payload-validation.js` prueft nur die Form (genau `badge` + `sig`, vier
  Badge-Felder).
- Empfaenger (`checkPeerVerification`, V3): Haken gilt, wenn `verifyOperationSignature({ ...badge, sig }, key)` mit
  dem `verify.key` des eigenen Routers stimmt, `expiresAt` in der Zukunft liegt, `subject` der Peer selbst oder ein
  Geraet derselben Person ist (`contactDeviceNodes(identityOf(peerId))`) und `avatarSha256` = `avatarFull.sha256`
  des empfangenen Profils. Ergebnis je Peer zwischengespeichert, Schluessel = ganzer Haken + Signatur.
  Anzeige: `#modal-profile-verified`, `#chat-peer-verified`; Grid-Karten nutzen `verified` aus `/api/grid`
  (nur im Modus Entdecken). Grid-Filter `verified` ("Nur verifizierte Profile", nur mit `verify.enabled`):
  Grid-Markierung oder ein schon geprueftes Profil.
- Regel `chatPolicy.verifiedOnly` (V4, im signierten Profil): gilt nur, wenn der Chat nicht in "Chat & Freunde"
  liegt. Empfaenger: `shouldHoldIncomingMessage` haelt Nachrichten ohne gueltigen Haken zurueck (vor den Regeln
  A/B/C; Match oder eigene Nachricht heben sie auf); `recheckVerifiedHolds` gibt beim Eintreffen eines Profils mit
  Haken frei. Chat-Gate fuer den Service Worker: `mode: 'V'` (= A + verifiedOnly), der SW merkt dann wie bei B/C vor.
  Absender: `getPeerChatAllowance` sperrt ohne eigenen gueltigen Haken mit Hinweis.

## Sprachnachrichten verschriftlichen (`client/app/stt.js`, `server/stt-model.js`)

- Nur auf Antippen ("Text" unter einer Sprachnachricht ohne Text), eigene und fremde. Ergebnis nur lokal an der
  Nachricht (`localTranscript`, wird nicht gesendet); ein vom Absender mitgeschickter `transcript` hat Vorrang.
- Ablauf: Audio (erster Teil, dazu der zweite per P2P, wenn schon da) per `OfflineAudioContext` auf 16 kHz mono,
  hoechstens 15 min -> Modul-Worker `stt-worker.js` -> transformers.js `automatic-speech-recognition` mit
  `chunk_length_s: 30`, `stride_length_s: 5`, Sprache als Hinweis aus der App-Sprache (de/en).
- Alles vom eigenen Router: `/api/config` `stt = { model, sizeMb, library, wasmPaths, modelBase }` (sonst
  `{ model: 'off' }`); `env.allowRemoteModels = false`, `wasmPaths`/`localModelPath` auf `/vendor/whisper/<version>/`,
  WASM ein Thread, Browser-Cache fuer das Modell. CSP erlaubt WebAssembly nur im Worker.
- Dateien (Docker-Stufe `whisper`, feste Pruefsummen): transformers.js 4.3.2 (`transformers.min.js`, Apache-2.0),
  onnxruntime-web 1.31.0-dev.20260914 (`ort-wasm-simd-threaded.asyncify.mjs/.wasm`, MIT), onnx-community/whisper-base
  @27a07b4 (`encoder_model_quantized.onnx`, `decoder_model_merged_quantized.onnx`, Konfiguration + Tokenizer, Apache-2.0).

## Sticker (`client/app/stickers.js`, `sticker-editor.js`, `server/stickers.js`, Board T39)

- Nachricht (seit 2026-11-21): `sticker = { ref, sha256, w, h, adult?, pack? }`, ohne Bild. `ref` = `u` + 10 Zeichen
  SHA-256 (base64url) der eigenen Kennung + `-` + hochzaehlende Nummer (`keys` `sticker-counter`), bzw. fuer Paket-Sticker
  `r` + Hash der Router-Adresse + `-` + `paket.stelle` (mit `pack`). Das Bild (PNG/WebP-Data-URL, Transparenz, hoechstens
  60.000 Zeichen, erzeugt hoechstens 512 px) holt der Empfaenger einmal: aus dem eigenen Speicher, sonst Paket-Sticker per
  `GET /api/stickers/:pack`, sonst beim Absender per P2P `STICKER_REQUEST { sha256 }` -> `STICKER_RESPONSE { sha256, data,
  w, h }` bzw. `STICKER_MISSING { sha256 }` (nur ueber einen offenen Kanal; sonst Verbindung anstossen, erneut nach 30 s).
  Angenommen nur, wenn angefragt und SHA-256 passt; gespeichert in `media` `sticker_<id>`, Liste `keys` `stickers-seen`
  (hoechstens 500, aelteste fallen weg, ausser eigene/Favoriten). Aeltere Nachrichten tragen `data` selbst (weiter gueltig).
  `adult: true` = ab 18. Im Kern reichen `STICKER_RESPONSE`/`STICKER_MISSING` an die Oberflaeche weiter. Angezeigt ohne Sprechblase auf Canvas (kein Speichern, kein Betrachter); Antippen zeigt ihn gross
  mit "Zu Favoriten". Vorschau/Antworten: "Sticker".
- Lokal: eigene und favorisierte Sticker verschluesselt im Store `media` als `sticker_<id>` (`id = stk_` + 24 Zeichen
  aus dem SHA-256), Listen in `keys` `stickers-own` / `stickers-favorites` (`items: [{ id, adult? }]`, je hoechstens 200).
- 18+: nur senden, wenn der Chat ein Dating-Chat ist (`isDatingChat`), man selbst nicht unter 18 ist und das Profil des
  anderen kein Alter unter 18 angibt. Empfaenger: unscharf bis zum Antippen; wer unter 18 ist (Altersnachweis
  `ageGroup = 'minor'` oder eigenes Profil-Alter), sieht ihn nicht und hat keine 18+-Sticker in der Auswahl.
- Selbst machen: Bild (hoechstens 1024 px) + Maske; automatisch freistellen mit U^2-Net-p im Worker
  (`sticker-worker.js`, 320 x 320, ImageNet-Normierung, Ausgabe auf 0..1 gestreckt, weich ab 0,25 bis 0,6), Radieren /
  Zurueckholen mit dem Finger, Zuschnitt auf das Motiv. Modell und Laufzeit vom Router: `/api/config`
  `stickers.cutout = { library, runtimeUrl, modelUrl, sizeMb }` (`/vendor/stickers/<ort-version>/`), sonst `null`.
- Pakete: `GET /api/stickers` -> `{ packs: [{ id, name, adult, count }] }`, `GET /api/stickers/:packId` ->
  `{ id, name, adult, stickers: [{ id, data, sha256, w, h, adult? }] }` (Rate-Limit `gifs`); Admin:
  `GET/POST /api/admin/stickers` (`{ name, adult, items: [{ data, w, h }] }`, hoechstens 120 je Paket, 50 Pakete),
  `DELETE /api/admin/stickers/:packId`. SQLite `sticker_packs`, `sticker_items`. `/api/config stickers.packs` = es gibt Pakete.

## Speicher beim Start (`storage.js`, Board T38)

- Node-ID in `localStorage` (`opengrid-node-id`) und gespiegelt in `keys` `node-id`. Fehlt sie nur in `localStorage`
  (beim Start neu erzeugt), aber IndexedDB kennt die alte: wiederherstellen und neu laden.
- Kein neuer Speicherschluessel (`keys` `profile-cache`), wenn schon ein verschluesseltes Profil (`localProfile`
  `current`) da ist. `state.storageProblem` (`database-unavailable` | `key-missing` | `profile-unreadable`) -> statt der
  Einrichtung "Daten nicht geladen" mit "Neu laden"; nichts wird geschrieben. Der Kern bleibt dann untaetig.
- App (Bruecke `note { text }`, `CrashLog`): bei jedem Start Hash der Node-ID (8 Zeichen), "(new)" wenn neu erzeugt,
  Profil ja/nein, Anzahl Nachrichten, `navigator.storage.persisted()`, ggf. Problem. Die PWA zeigt die App-Ereignisse
  bei jedem Start im Debug-Log.

## Ankunftsbestaetigung (`delivery.client.js`, `storage.js`, Board T40)

- "Angekommen" (`deliveryConfirmed`, `deliveredAt`) = das Geraet des Empfaengers hat die Nachricht angenommen, kein
  Lesen: P2P-`CHAT_OPERATION_ACK` (`handleP2PAck` -> `markMessageDelivered`), Inventar im Chat-Abgleich
  (`confirmDeliveredOperations`) oder Quittung des Zwischenspeichers.
- Zwischenspeicher: `DELETE /api/cache/:msgId` (Empfaenger holt ab) legt `delivery_receipts (msg_id, sender_id,
  delivered_at, expires_at)` an (7 Tage, `RECEIPT_TTL_MS`). `POST /api/cache/status { senderId, msgIds[<=100] }`
  (Bearer des Absenders, Rate-Limit `cache`) -> `{ statuses: { <msgId>: { status: 'delivered', deliveredAt } |
  { status: 'queued', expiresAt } | { status: 'gone' } } }`, nur fuer eigene Nachrichten.
- Der Absender merkt sich `cacheMsgId` (Antwort von `POST /api/cache`, bei Buendeln die erste) und fragt alle 2 min
  (sichtbare Seite) bzw. vor dem stuendlichen Neusenden nach. `gone` vor Ablauf = wie verfallen. Neu gesendet werden
  nur noch abgelaufene Nachrichten ohne Quittung.
- Anzeige eigener Nachrichten: `pending` (Uhr, wartet auf Verbindung), `sent` (Haken), `delivered` (Doppelhaken,
  grau), `read` (Doppelhaken, blau).
- Lesebestaetigung (`readAt`) ohne eigenen Ping: `CHAT_FOCUS { open: true, read }` des anderen (Chat sichtbar) markiert
  alle angekommenen eigenen Nachrichten als gelesen (`markMessagesRead`); kommt eine an, waehrend sein Chat offen ist,
  gleich mit. Gegenseitig: `keys` `read-receipts` (Standard `CLIENT_DEFAULTS.readReceipts`, an); aus = `read: false` im
  Ping und keine blaue Anzeige.

## Backup (`transfer.js`, `move.js`) und Dateien speichern (`native.js`)

- Backup = Umzugsdatei (`createTransferFile(password, { backup: true })`, PBKDF2 + AES-GCM wie beim Umzug), Buendel mit
  `backup: true` und Vollmacht `move.delegation` mit `expiresAt = createdAt + 365 Tage` (`BACKUP_DELEGATION_TTL_MS`; der
  Umzug bleibt bei 30 Tagen). Weder Kontakte noch Router erzwingen eine Hoechstdauer, nur `expiresAt > jetzt`.
  Einspielen = normaler Umzugs-Import. `keys` `backup-last { at }`, `backup-reminded { at }`.
- `saveFileToDevice(blob, name)`: Browser = Download-Link; App (`capabilities.saveFile`) = Bruecke
  `saveFile { name, mime, base64 }` -> `ACTION_CREATE_DOCUMENT`, Antwort `{ saved }`.

## App-Sperre (`client/app/app-lock.js`)

- `keys` `app-lock { hash, salt, iterations (200000), length, delay ('now'|'1m'|'5m'|'15m'), biometric, passkeyId? }`;
  PIN 4-8 Ziffern, PBKDF2-SHA-256 mit 16 Byte Salt, nie im Klartext. `keys` `app-lock-fails { count, until }`:
  5 Fehlversuche frei, danach 30 s, 60 s, ... hoechstens 15 min.
- Sperre beim Start (mit Profil, ohne Speicherproblem) und wenn die Seite laenger als `delay` unsichtbar war
  (`visibilitychange`; in der App Bruecken-Ereignis `appVisibility { visible }` aus `onStart`/`onStop`). Der Kern
  (`APP_ROLE` core) sperrt nie. Ausschalten und PIN aendern nur mit der aktuellen PIN.
- Biometrie: App = Bruecke `biometric { action: 'available' | 'authenticate', title, cancel }` -> `BiometricPrompt`
  (BIOMETRIC_WEAK, Ausweichknopf "PIN verwenden"); Browser = Plattform-Passkey (`navigator.credentials`, userVerification
  required, nur lokal geprueft, `passkeyId`).
- Neuladen sperrt nicht erneut: Entsperren setzt `sessionStorage` `opengrid-app-unlocked` (ueberlebt Neuladen, nicht
  das Schliessen der App/des Tabs), `opengrid-app-hidden-at` merkt den Beginn einer Pause ueber ein Neuladen hinweg.
  Beim Start gesperrt wird nur ohne Entsperr-Merker oder nach einer Pause >= `delay`. Das kurze Unsichtbarwerden beim
  Neuladen selbst (`pagehide`/`beforeunload`) zaehlt nicht als Verlassen.
- Reine Sperre der Oberflaeche; die Daten sind unabhaengig davon mit dem Speicherschluessel verschluesselt.
- Backup/Umzug-Import entfernt `myProfile.verification` (Haken war fuer die alte ID signiert), Hinweis per `keys` `verify-redo`.

## Medien im Hintergrund vorladen (`client/app/prefetch.js`)

- Originale (Videos, Bilder in voller Qualitaet, Rest langer Sprachnachrichten) und Albumbilder gibt es nur ueber P2P.
  Damit sie da sind, bevor man den Chat oeffnet, laedt der Client sie vor, sobald der Absender erreichbar ist:
  - Presence "online" (`handlePeerCameOnline`) und von ihm fehlt noch etwas: Verbindung aufbauen (hoechstens einmal pro
    Minute je Person); beim Kanalaufbau holen `requestMissingOriginals` die Originale und `prefetchAlbumsFrom` die Alben.
  - Neue Nachricht mit Original/Album, Absender online, aber kein Kanal: gleich verbinden; Kanal offen: Album gleich holen.
  - Alben: `ALBUM_REQUEST`, nach der Antwort `IMAGE_REQUEST` fuer fehlende Bilder (hoechstens 60), gespeichert nur
    verschluesselt. Es wird kein Schluessel angefragt (`ALBUM_KEY_REQUEST`), also zaehlt keine Ansicht. Alben mit Limit
    (Ansichten/Zeit) werden nicht vorgeladen.
- Nur angenommene (nicht zurueckgehaltene) Nachrichten, nicht im Datensparmodus (`navigator.connection.saveData`), nur wo
  die Verbindungen sind (Browser bzw. Kern der App, nie die UI-WebView). Der Kern liest die Einstellung vor jedem Vorladen
  neu (gemeinsame IndexedDB).
- Einstellung `keys` `media-prefetch { enabled }` (Einstellungen -> Medien), Router-Standard `CLIENT_DEFAULTS.mediaPrefetch`
  (Standard an).
