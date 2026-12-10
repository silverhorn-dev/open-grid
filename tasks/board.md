# bugs

- [x] discovering of new social chats happens just on klick on profile?
  - ursache: profil kommt nur ueber eine P2P-sitzung; erste nachricht ueber router-cache/push baut keine auf, erst der klick (PROFILE_REQUEST) tat es
  - fix 2026-10-26: `requestMissingProfile` (storage.js) bei neuem chat und wenn der peer online kommt (direkt, startet P2P) + schwarm-abfrage; je weg max. 1x/min; e2e `new-chat-profile`
- [x] u can swipe a message but the animation just comes at the first time?
  - ursache (wahrscheinlich): der kleine aktionen-pfeil sitzt oben links auf fremden nachrichten, genau wo der daumen ansetzt; ein wischen, das dort startet, wurde komplett ignoriert -> wirkte zufaellig
  - fix 2026-10-26: wischen startet in der ganzen zeile (auch auf dem pfeil, der dann nicht aufklappt), pointer capture; e2e `chat-gestures` (mobil, echte touch-events, 3x hintereinander)



# Runde T (2026-10-26)

## T1 Bereich beim Onboarding: Nur Entdecken / Social / Entdecken & Freunde
- [x] Wenn man sich initial einloggt sollte man zwischen social, entdecken und beides auswählen können und dann erst in einer ganz verschachtelten Einstellung enable all wieder alle anschalten können.
  - entschieden 2026-10-26 (nutzer):
    - Nur Entdecken = Grid + Event; Flamme -> Match -> Chat; kein Adden, auch nicht nach einem Match; nur Liste "Grid & Event", kein Listen-Wechsel
    - Social = Chat + Freunde; Grid ja (Freunde-Grid, nur Kontakte), kein Matching (keine Flamme); nur Adden; nur Liste "Chat & Freunde"
    - Entdecken & Freunde = alle 4 Modi, wie heute (Flamme in Grid/Event, Adden nach Match optional)
  - plan: `keys`/`app-mode` bekommt `scope` (`discovery` | `social` | `all`); fehlt er (bestehende Nutzer) = `all`
  - plan: onboarding-schritt mit den 3 karten; entfaellt, wenn `APP_MODES` nur einen bereich erlaubt (dann dieser)
  - plan: erlaubte modi = `APP_MODES` ∩ bereich; menue-chips, modus-auswahl, listen-wechsel und `modeForChatScope` nutzen das
  - plan: einstellungen und knoepfe mit `data-scope="discovery|social"`; ausgeblendet, wenn der bereich aus ist
    - nur Entdecken blendet aus: status, freunde-sichtbarkeit, "Matches koennen mich adden", listen-wechsel, chat-&-freunde-einstellungen
    - Social blendet aus: flamme/match, event-code, "Grid & Event"-chat-einstellungen, grid "mehr laden"; ort/radius/sichtbarkeit bleiben (freunde-grid)
  - plan: nur Entdecken -> `canAddMatch()` immer false, eigenes profil sendet `allowMatchFriends: false` (gespeicherter schalterwert bleibt fuer spaeter)
  - plan: Einstellungen > Allgemein > Erweitert: bereich aendern + schalter "Alle Modi anzeigen" (= Entdecken & Freunde)
  - plan: tests (erlaubte modi je bereich, canAddMatch, payload-flag), e2e onboarding + ausgeblendete einstellungen; SPECE/USE-CASE/README
  - done 2026-10-26: `scope` in `keys`/`app-mode`, `effectiveModeScope`/`scopeIncludes`/`setModeScope` (modes.js), `data-scope` + `.scope-hidden`, onboarding-karten, Erweitert in der App-Modus-karte; tests `test/modes.test.js`, `test/friends.test.js`, e2e `mode-scope`; UC-45

## T2 Alter / E-Mail pruefen (erst besprechen)
- [ ] for security reasons we need to verify email or age, what u think
  - nutzer 2026-10-26:
    - beides muss auf dem router (betreiber) konfigurierbar sein; in der EU / besonders Deutschland gibt es strenge regeln (jugendschutz)
    - alters-pruefung ueber einen drittanbieter soll moeglich sein, ohne bezug zu den nutzerdaten (so etwas wie bei OnlyFans gesehen)
    - e-mail: wenn jemand deine fotos weitergibt und du findest den nutzer (wasserzeichen), hilft dir das heute nichts -> es braucht eine erreichbare/verantwortliche identitaet
  - offen: welche anbieter (datensparsam, nur "ja, 18+" als signiertes token), wo liegt die e-mail (nur beim betreiber, gehasht?), wie passt das zu "kein konto" und regel 1 (keine externen datendienste)
  - offen: einfaches 18+-bestaetigen im onboarding als minimum (`REQUIRE_AGE_CONFIRM`)
  - entschieden (nutzer 2026-10-29): alle wege ausliefern, damit es rechtlich passt: EU-Wallet/EU-Altersnachweis UND andere anbieter (z. B. KJM-anerkannte) UND e-mail; der betreiber waehlt per konfiguration, was gilt (mehrere gleichzeitig moeglich)
  - diskussion 2026-10-26 (stand, noch nicht entschieden):
    - alter: router-konfig `AGE_CHECK=off|confirm|provider`; `confirm` = "ich bin 18+" im onboarding; `provider` = externer nachweis, router prueft nur ein signiertes "18+"-token und merkt sich "node X geprueft bis Y"
    - bevorzugt EU-Wallet (EUDI / EU-Altersnachweis): nur "18+" + pseudonym pro seite; das pseudonym entsteht in der wallet, der aussteller erfaehrt nicht, wo es gezeigt wird -> auch per gerichtsbeschluss keine zuordnung zur person (gewollt); bann auf das pseudonym haelt trotzdem (neues konto = gleiches pseudonym)
    - alternative zur wallet: e-mail als option (`EMAIL_CHECK=off|required`), bestaetigungslink; router speichert die adresse verschluesselt (betreiber-schluessel) + hash fuer bann-abgleich; herausgabe nur per beschluss; schwach gegen wegwerf-adressen
    - rueckverfolgung im ernstfall (foto-leak): optionales ip-protokoll `ABUSE_LOG_DAYS=0..14` (standard 0 = aus), node-id + ip + zeit, herausgabe nur per beschluss; info-seite nennt es offen
    - meldeweg: opfer meldet leak mit wasserzeichen-nachweis -> betreiber bannt node + pseudonym bzw. e-mail-hash
    - offen: anbieter-auswahl, rechtliche pruefung (JMStV/KJM, DSA), wie e-mail ohne externen mail-dienst verschickt wird (regel 1: smtp des betreibers?)
  - recherche 2026-10-26 (quellen meist sekundaer/anbieter-blogs, rechtlich nicht geprueft):
    - EU-Altersnachweis (ageverification.dev): mini-wallet bzw. teil der EUDI-Wallet, staaten sollen bis 31.12.2026 eine loesung anbieten (empfehlung, nicht bindend); pilotlaender u. a. FR, DK, GR, IT, ES, CY, IE, deutschland (noch) nicht dabei
    - liefert nur "ueber 18: ja/nein"; uebertragung per OpenID4VP / W3C Digital Credentials API; open-source verifier-backend vorhanden -> technisch selbst hostbar
    - ZKP (unverknuepfbarkeit) erst angekuendigt bzw. nur im geschlossenen prototyp; EFF: wiederverwendete tokens koennen verknuepfbar sein, aussteller koennte nutzung protokollieren
    - korrektur: ein festes pseudonym pro seite liefert der altersnachweis nicht sicher -> "bann haelt per pseudonym" ist offen
    - einige laender (IE, ES) verlangen eine registrierung als relying party; fuer selbst gehostete instanzen pruefen
    - DE: JMStV verlangt fuer jugendgefaehrdende inhalte eine geschlossene benutzergruppe mit KJM-anerkannter pruefung (selbstauskunft reicht nicht); keine quelle, dass dating-apps an sich darunter fallen -> haengt an den inhalten (snaps), anwalt fragen
    - KJM-anerkannte kommerzielle anbieter z. B. AgeGO, Mobbeel (sehen ausweis/gesicht)
    - Grindr (UK, Online Safety Act seit 25.07.2025): einmalige pruefung ueber FaceTec, video-selfie (alters-schaetzung) oder selfie + ausweis; daten laut Grindr danach geloescht; sonst konto per e-mail/telefon
    - Snapchat: konto per e-mail/telefon, geburtstag selbst angegeben + alters-erkennung aus signalen; AU (seit 11/2025, unter-16-verbot): bankkonto (ConnectID), ausweis oder selfie-schaetzung (k-ID), ~415k konten gesperrt; UK: "highly effective age assurance", >1 mio als 18+ bestaetigt (09/2026); behoerden bekommen bestandsdaten (nutzername, e-mail, telefon) + IP-daten per rechtsweg, sicherung 90 tage (+90)
    - IP-speicherung DE: kabinettsentwurf 22.04.2026, provider speichern IP + port 3 monate, nur zuordnung IP -> anschlussinhaber; anhoerung rechtsausschuss 07.10.2026, noch nicht beschlossen -> mit kurzem eigenem ip-protokoll waere rueckverfolgung ueber den normalen rechtsweg moeglich

- gebaut 2026-10-26 auf branch `feature/safety-checks`, am 2026-10-29 nach main gemerged (T2 bleibt ohne env aus), alles standardmaessig aus:
  - [x] router-konfig `AGE_CHECK=off|confirm|provider`, `AGE_PROVIDER` (nur `dev` zum testen), `EMAIL_CHECK=off|required`, `EMAIL_TRANSPORT` (nur `log`), `SAFETY_KEY`, `ABUSE_LOG_DAYS` (`server/safety.js`, `server/safety-store.js`)
  - [x] sperre: ohne nachweis registriert, aber unsichtbar und kein grid; gesperrte peers/e-mails/pseudonyme (HMAC); ip-protokoll mit loeschfrist
  - [x] client: nachweis-fenster (18+ bestaetigen, anbieter-knopf, e-mail-code), karte unter Privatsphaere (`client/app/safety.js`)
  - [x] betreiber-werkzeug `scripts/safety-admin.mjs` (sperren, ip-protokoll, e-mail entschluesseln)
  - [x] tests `test/safety.test.js`, e2e `safety-gate` (nur mit `E2E_SAFETY=1` gegen `AGE_CHECK=confirm`)
  - [x] EU-Altersnachweis ueber die wallet (2026-10-29, nutzer: bauen, mit automatischem zertifikat-import)
    - `AGE_PROVIDER=eudi`: Digital Credentials API + OpenID4VP 1.0 (dc_api, unsigniert), DCQL nur `age_over_18` (av/pid/mdl, `AGE_EUDI_DOCTYPES`); pruefung mit `@animo-id/mdoc` + `node:crypto` (`server/age-eudi.js`), bindung an nonce + `APP_URL`
    - anker: EU "Age Verification Trusted List" (`server/age-trust.js`): XML-signatur (`xml-crypto`) + gepinnter unterzeichner der kommission, nur signierter inhalt, PAA + recognized/granted, taeglich, cache im datenordner; dazu eigene PEMs (`AGE_TRUST_CERTS`); `safety-admin.mjs age-trust`
    - stand der EU-liste 10/2026: nur Daenemark (AltID); DE-wallet laut tracker ab 01/2027
    - tests `test/age-eudi.test.js` (echte EU-liste als fixture, test-aussteller + test-wallet, negativfaelle, app-seite); UC-59
  - [x] eudi testseite (nutzer 2026-10-29: "activate the age provider for test", gewaehlt: debug-testseite statt live-sperre): debug-karte "Altersnachweis testen (Wallet)", routen `/api/safety/age-test/*` pruefen echt gegen EU-testliste (13 test-/demo-aussteller inkl. "Age Verification Reference Implementation") + echte liste, speichern nichts; `AGE_EUDI_TEST` (std an); tests unit + e2e `age-test`
    - testen: demo-app (android, github eu-digital-identity-wallet/av-app-android-wallet-ui/releases) -> "National eID" (demo-aussteller) -> in OpenGrid debug "Wallet fragen" (Chrome/Edge 141+)
  - [ ] eudi: signierte anfragen (relying-party-zugangszertifikat), sobald wallets/laender das verlangen; erster echter test mit AltID oder DE-wallet
  - [ ] eudi: QR-ablauf fuer "website am PC, wallet am handy" (cross-device) -> verschoben (nutzer 2026-10-29)
  - [x] getrenntes entdecken nach alter + pflicht-scan (nutzer 2026-10-29, aus dem backlog), entscheidungen: ohne nachweis kein entdecken; pflicht-scan als admin-wahl (`NUDITY_SCAN_REQUIRED`: off/minors/minor-chats/everyone); router-schalter zum abschalten der trennung existiert, bleibt bewusst undokumentiert
    - router: `age_group` je nachweis, wallet "unter 18" = gruppe minor, grid (public/event) nur gleiche gruppe; app: filter erzwungen + gesperrt, `message.nudityScan` bei minor-chats (verschluesselt); tests `test/safety.test.js`, `test/age-eudi.test.js`, `test/nudity.test.js`, e2e `age-scan`; UC-61
    - [x] einladungen aus entdecken/event (2026-10-30): unter 18 oder ohne verlangten nachweis -> nicht oeffnen, nur hinweis; eigener link zeigt dann auf den chat-bereich (`discoveryInvitesAllowed`/`inviteLinkMode` in `client/app/modes.js`, test `test/modes.test.js`)
    - [x] gruppenwechsel bei geburtstag (2026-11-01, nutzer: "neuer einstellungspunkt, alter aktualisieren"): knopf "Alter aktualisieren" unter nachweise, neuer nachweis ersetzt den alten; test `test/safety.test.js`, e2e `age-update` (nur mit `E2E_AGE_PROVIDER=1`), UC-71
  - [ ] **deutschland (nutzer 2026-10-29: "muessen wir noch einbauen, also KJM oder die Ausweis-App")**
    - Online-Ausweis (AusweisApp): sonderfunktion altersverifikation ("ueber 18: ja/nein", kein geburtsdatum); braucht ein berechtigungszertifikat (vergabestelle beim BVA) und einen eID-server bzw. eID-service-anbieter -> klaeren: selbst betreiben oder dienstleister (regel 1: der anbieter sieht nur die ausweis-pruefung, keine nutzerdaten der app)
    - KJM-anerkannte anbieter: pruefen, welche nur "18+" als signiertes ergebnis liefern; generische token-schnittstelle (wie `AGE_PROVIDERS`)
    - erst planen + entscheiden, dann bauen
    - recherche 2026-10-30: `documentation/ALTERSNACHWEIS-DEUTSCHLAND.md`; vorschlag: generische OIDC-schnittstelle (`AGE_PROVIDER=oidc`) fuer KJM-dienste/eID-service-anbieter, DE-wallet ab 01/2027 ueber `eudi`, kein eigener eID-server -> wartet auf entscheidung
  - [ ] eudi: aussteller der EUDI-wallets (PID-anbieter) automatisch importieren, sobald die EU deren "List of Trusted Entities" (ETSI TS 119 602, JSON/JAdES) veroeffentlicht; bis dahin PID-anbieter per `AGE_TRUST_CERTS`
  - [x] KJM-anerkannter anbieter (generische token-schnittstelle) (2026-10-30, nutzer: "flexibility is key"): `AGE_PROVIDER=oidc` (`server/age-oidc.js`), code + PKCE, ID-token-pruefung ueber JWKS, claim frei waehlbar; "unter 18" nur bei ausdruecklichem wert (nutzer: nur wenn sicher), sonst abgelehnt; live im panel (`AGE_OIDC`), client-secret verschluesselt mit `SAFETY_KEY` (nutzer: ok); tests `test/age-oidc.test.js`, `test/admin.test.js`; UC-63
    - [x] `AGE_PROVIDER` live im panel umschaltbar (nutzer 2026-10-30: "im admin dashboard kann ich oidc noch nicht einstellen"); `AGE_OIDC` immer sichtbar; `dev` nie im panel
    - offen: erster echter test mit einem anbieter (sandbox eines KJM-dienstes)
  - [x] SMTP-versand der codes (2026-10-29, nutzer: nodemailer, optional): `EMAIL_TRANSPORT=smtp`, `SMTP_URL`, `SMTP_FROM` (`server/email-smtp.js`), nodemailer in `optionalDependencies`, erst beim ersten versand geladen; fehlversand -> 502, code verworfen; tests `test/email-smtp.test.js`, `test/safety.test.js`; einmal echt gegen mailpit verschickt
  - [x] meldeweg mit wasserzeichen-nachweis -> sperre: umgesetzt 2026-10-29 (T25 phase 3, "Weitergabe melden" + panel "Meldungen")

## T3 Nacktbild-Erkennung beim Empfaenger (idee 2026-10-26, besprechen)
- [x] lokales modell auf dem geraet des empfaengers erkennt nacktbilder in chat-bildern/snaps/alben -> unscharf + "trotzdem ansehen"; bild verlaesst das geraet nie (passt zu E2EE)
  - kontext: app ist nicht fuer nacktbilder gedacht (galerien, normale fotos) -> JMStV-pflichten fuer jugendgefaehrdende inhalte greifen wohl nicht; schutz gegen ungefragte bilder trotzdem sinnvoll
  - vorbild: Bumble "Private Detector" (2022 open source, kommerziell nutzbar; lizenz/framework im repo pruefen), Apple Communication Safety, Instagram-Nacktschutz
  - offen: modell selbst ausliefern (keine CDN, regel 1), groesse (einige MB, lazy laden, im SW-cache), tf.js/onnx im browser + leistung auf alten handys, standard an/aus, auch absender-seitig warnen?
  - grenze: nur schutz, keine durchsetzung (eigener client kann es abschalten); kein melden an den server
  - gebaut 2026-10-26 auf branch `feature/safety-checks`, am 2026-10-29 nach main gemerged (T2 bleibt ohne env aus), standardmaessig aus:
    - [x] `client/app/nudity.js`: einstellung Medien > Schutz (`keys`/`nudity-settings`, `CLIENT_DEFAULTS.nudityFilter`), modell-schnittstelle `registerNudityClassifier`, unscharf + "Tippen zum Ansehen" in `drawSecureImage` (chat, snaps, alben, status, viewer), eigene bilder nie
    - [x] tests `test/nudity.test.js`, e2e `nudity-filter` (test-modell)
    - [x] modell ausliefern (2026-10-29): NSFWJS MobileNetV2 vom router (`server/nudity-model.js`, routen `/vendor/nsfwjs/<version>/...`), router-konfig `NUDITY_MODEL` (nsfwjs|off), `NUDITY_THRESHOLD` (0.5-0.95, std 0.7), `NUDITY_CLASSES` (std Porn,Hentai) -> `/api/config.nudity`; web worker (`client/app/nudity-worker.js`) startet erst beim ersten bild bei eingeschaltetem filter; testseite im debug-modus (medien > schutz > "Erkennung testen"); tests `test/nudity-model.test.js`, e2e `nudity-filter` mit echtem modell
    - [x] nutzer-test 2026-10-29: MobileNetV2 erkennt ein maennliches nacktbild (badezimmer-selfie) nicht (Neutral 85 %, Porn+Hentai 1 %) -> alle drei nsfwjs-modelle ausgeliefert, `NUDITY_MODEL=nsfwjs|nsfwjs-mid|nsfwjs-inception`, auswahl auf der testseite zum vergleichen
    - [x] nutzer 2026-10-29: "male nudes are not very trained" -> beide staerkeren modelle optional ausliefern
      - `bumble` (Apache-2.0): SavedModel rechnet in float16, TF.js kann das nicht -> graph eingefroren, auf float32 umgeschrieben (abweichung 0.0), uint8-quantisiert (~51 MB, TF.js weicht < 0.002 ab); `scripts/nudity-models/convert-bumble.py`
      - `nudenet` 320n: GitHub-release braucht login -> aus dem PyPI-wheel nudenet 3.4.2 (sha256 fest); metadaten sagen MIT, die LICENSE-datei im wheel ist AGPL-3.0 -> als AGPL behandelt (passt zu GPL-3.0 von OpenGrid)
      - installation: `scripts/nudity-models/fetch.sh --volume <volume> nudenet bumble` -> `NUDITY_MODEL_DIR` (std data/nudity-models); `onnxruntime-web` optionale abhaengigkeit; nur der worker bekommt `'wasm-unsafe-eval'`; TF.js als ES2017-build (der ES5-build braucht `Function()`)
      - e2e (headless, ohne GPU): nudenet 1,2 s/bild, bumble 68 s/bild (CPU) -> auf dem handy mit WebGL messen
    - [x] nutzer 2026-10-29: neue modelle fehlten in der auswahl (nur per fetch.sh installierbar) -> bumble umgewandelt ins repo (`models/bumble`, 51 MB), nudenet laedt das docker-image beim bauen (eigene stufe, pruefsumme); router sucht `NUDITY_MODEL_DIR`, dann `models/`; image geprueft: alle 5 in `/api/config` (image 802 MB -> verkleinern ist offen)
    - [x] nutzer 2026-10-29: "das net model ist das beste" -> `NUDITY_MODEL` standard `nudenet` (fehlt es, nsfwjs)
    - [x] bug (nutzer 2026-10-29): "images won't get blurred even if the setting is on" -> fehler/zeitlimit zaehlten als 0 (scharf, fuer die sitzung gemerkt) und alle bilder eines chats liefen gleichzeitig in den worker (fristen liefen beim warten ab); jetzt warteschlange, frist ab verarbeitung, fail-closed ("Konnte nicht geprüft werden", nicht gemerkt), wert je bild im debug-log
    - [x] schwelle (nutzer 2026-10-29: "auf 0,4 runterstellen koennen, ich habe bilder die 0,46 sind"): bereich 0,2-0,95, standard je modell (nudenet 0,4, sonst 0,7), leer im panel = standard
    - [x] bug (nutzer 2026-10-29): "das blurring bei snaps kann man nicht wegmachen" -> snap-viewer-canvas hat pointer-events-none; tippen auf den viewer deckt jetzt auf (`revealBlurredImage`), anzeigezeit startet erst danach; eigene snaps nie geprueft
    - [x] bug (nutzer 2026-10-29): unscharfes bild im bildbetrachter liess sich nicht aufdecken (viewer faengt den zeiger mit setPointerCapture ab) -> tippen im viewer deckt auf (`handleViewerTap`), ohne zu zoomen; e2e `nudity-filter`
    - [x] e2e `p2p-recovery` war wackelig: der profil-prefetch (T20) baute die verbindung manchmal von der anderen seite auf -> im test aus
    - [x] docker-image verkleinert (802 -> 374 MB): `scripts/slim-modules.sh` behaelt von TF.js/onnxruntime-web/NSFWJS/Font Awesome nur ausgelieferte dateien; geprueft per image-build (healthy, 35 dateien ausgeliefert)
    - [x] erledigt durch obiges: nutzer vergleicht nsfwjs-mid/-inception, bumble, nudenet mit echten bildern auf dem handy (treffer + zeit), danach `NUDITY_MODEL` + schwelle festlegen
    - [x] nutzer testet auf dem handy mit echten bildern (maennliche nacktheit, fehlalarme bei badehose/oberkoerper), danach schwelle/klassen festlegen; falls zu schwach: Bumble Private Detector umwandeln
    - [x] docker-image wird groesser -> erledigt 2026-10-29 (`scripts/slim-modules.sh`, 802 -> 374 MB)
    - [x] absender-warnung vor dem senden (nutzer 2026-10-29: "1 klingt gut"): `confirmNudeSend` vor `sendPickedReview`/`sendSnapDraft`, einstellung "Vor dem Senden warnen" (std an, `CLIENT_DEFAULTS.nudityWarnBeforeSend`), fehlschlag = senden, modell wird beim oeffnen der kamera vorgeladen; tests unit + e2e `nudity-filter`
  - recherche 2026-10-29 (primaerquellen: repos/model cards; leistung auf handys nicht gemessen):
    - **NSFWJS** (infinitered/nsfwjs): code MIT, modell aus GantMan/nsfw_model ebenfalls MIT; TF.js, laeuft im browser, modell selbst hostbar; MobileNetV2 224x224 ca. 2,6-3,5 MB, ~90 % genauigkeit (mid-modell ~93 %); klassen Drawing/Hentai/Neutral/Porn/Sexy; trainingsdaten aus nsfw_data_scraper (vermutlich ueberwiegend weibliche motive -> fuer eine app mit vielen schwulen nutzern muss maennliche nacktheit eigens getestet werden)
    - **Bumble Private Detector**: Apache-2.0, EfficientNet-v2, binaer "lewd", fuer ungefragte nacktbilder gebaut; nur als TF SavedModel -> wir muessten selbst nach TF.js/ONNX umwandeln und quantisieren; groesse und messwerte im repo nicht angegeben
    - **NudeNet v3**: erkennt koerperteile einzeln (u. a. MALE_GENITALIA_EXPOSED), ONNX, laeuft im browser; aber lizenz AGPL-3.0 und basiert auf Ultralytics YOLOv8 (ebenfalls AGPL, laut Ultralytics gilt das auch fuer trainierte modelle) -> lizenzrisiko, nicht ohne klaerung
    - **viddexa/nsfw-detection-2-nano**: Apache-2.0, EfficientNet, ONNX ueber onnxruntime-web moeglich; keine angaben zu daten/genauigkeit -> nur beobachten
    - laufzeit: onnxruntime-web/TF.js mit WASM+SIMD+threads im browser machbar; WebGPU auf mobil noch nicht verlaesslich; vorsicht bei dauerlast (hitze, drosselung)
  - empfehlung (vorschlag, nutzer entscheidet): start mit NSFWJS MobileNetV2 (MIT/MIT, klein, erprobt), modell + TF.js vom eigenen router ausliefern (keine CDN, regel 1), nur laden wenn der filter an ist, im SW-cache halten, im web worker rechnen; unscharf ab porn+hentai >= 0.7 ("sexy" nicht); vorher eigene testsammlung (auch maennliche motive) zur abschaetzung von fehlalarmen/treffern; Bumble als zweiter kandidat, falls die erkennung nicht reicht (umwandlung noetig)

## T4 Wrapper-App: native API zum Senden/Empfangen (wunsch 2026-10-27, erst planen)
- plan 2026-11-01: `documentation/ANDROID-APP.md`
  - [x] phase 1 huelle + phase 2 bruecke als code (2026-11-01): `android/` (WebView, rechte nur fuer den router, `opengrid://connect`, teilen, update-hinweis), `client/app/native.js` (`secureScreen` per `data-secure-screen`, `takeShare`), router `/app/opengrid.apk`, `/.well-known/assetlinks.json`, `ANDROID_APP_SIGNERS` live
  - [x] erster build (`sh android/build.sh`, ~1,5 GB image; jenkins baut es vorerst nicht) + test auf einem geraet: kamera, WebRTC, SW, `FLAG_SECURE`, teilen (nutzer 2026-11-11: "es klappt alles", 0.1.1)
  - [ ] projekt-release-schluessel anlegen, fingerabdruck in `PROJECT_APP_SIGNERS`
  - [ ] QR `opengrid://connect?url=...` im admin-panel / auf der info-seite
  - [ ] altersnachweis mit weiterleitung (OIDC/wallet) in der app: rueckweg ohne verifizierten app-link klaeren
  - [ ] google wallet + sparkassen-altersnachweis (heise 2026-12, recherche: documentation/ALTERSNACHWEIS-DEUTSCHLAND.md option D)
    - entschieden (nutzer 2026-12-02): bauen, beide varianten (nur `age_over_18` und ZK-beweis), betreiber waehlt; fuer unsere instanz die einfache (google/eudi mit `age_over_18`, ohne ZK-dienst)
    - plan: `eudi`-anbieter erweitern statt neuer anbieter: signierte anfrage (`openid4vp-v1-signed`, JWS mit `x5c`, betreiber-zertifikat von google, schluessel im panel wie das OIDC-secret), verschluesselte antwort (`dc_api.jwt`), weitere doctypes (sparkasse-doctype per sandbox klaeren), wurzel `Sparkasse_IACA_Root_DE.pem` in die anker; android-app: bruecke `digitalCredential` -> credential manager (`GetDigitalCredentialOption`), weil die WebView die DC-API nicht hat
    - ZK: longfellow-verifier als optionaler dienst (eigener container/profil), aus = keine last auf dem router
    - fuer unsere instanz: google-onboarding (CSR, branding, video eines sandbox-durchlaufs) durch den nutzer
    - [x] W1 router (2026-12-09): signierte anfrage + verschluesselte antwort (`server/age-wallet.js`, nur node:crypto; RFC-7518-testvektor), `AGE_EUDI_SIGNING` im panel (schluessel verschluesselt, nie sichtbar), CSR-erzeugung im panel, doctypes `gid`/`photoid`/eigene, wurzel sparkasse eingebaut (`AGE_EUDI_BUILTIN_ROOTS`), testseite mit google-sandbox-wurzel; android-herkunft `android:apk-key-hash:` aus den app-signern
    - [x] W2 android-app (2026-12-09, app 0.4.0): bruecke `digitalCredential` -> credential manager (`DigitalCredentials.kt`, androidx.credentials 1.5.0, compileSdk 35 / AGP 8.7.3), client (`requestWalletCredential` in safety.js) nimmt die bruecke, wenn die app sie meldet; auf echtem geraet noch ungetestet (-> W3)
    - [ ] W3 sandbox-durchlauf (nutzer: sandbox-zugang + testgeraet; google-sandbox-schluessel in AGE_EUDI_SIGNING), dabei sparkassen-doctype herausfinden, video fuers onboarding
    - [ ] W4 ZK-variante (`mso_mdoc_zk`, longfellow-verifier als eigener dienst), betreiber waehlt
  - plan: phase "umzug PWA -> app per QR" (vor der bekanntmachung)
  - plan: phase 3 push ohne browser (UnifiedPush, gleiche RFC-8291-nachrichten wie heute; FCM optional)
  - plan: phase 4 echtheit (Android Key Attestation, router prueft die kette offline mit google-wurzel + sperrliste; kein Play Integrity)
  - plan: phase 5 bilder/videos nur an die echte app (router-ticket `appAttested`, per router-standard abschaltbar)
  - plan: phase 6 senden/empfangen im hintergrund (siehe unten, variante A/B)
  - entschieden 2026-11-01: eigene WebView; verteilung router-APK + F-Droid; projekt signiert, betreiber koennen weitere schluessel eintragen; `FLAG_SECURE` nur in medien, grid-profilen und flirt-chats
  - entschieden 2026-11-01: push nur UnifiedPush (ntfy empfehlen), kein FCM; echtheit per Android Key Attestation; umzug PWA -> app per QR (eigene phase nach 1 + 2), format so, dass es spaeter zum mehrgeraete-betrieb passt (backlog)
- [x] nutzer 2026-11-11: in der app kommen keine benachrichtigungen, hintergrund-abgleich schwach; app soll nach dem schliessen eine weile aktiv bleiben (profilbilder, abgleich) -> benachrichtigungen nativ ueber die bruecke (`notify`, `notifications`, ereignis `openChat`), `POST_NOTIFICATIONS`, `KeepAliveService` (specialUse) + `WebViewHolder`, dauer einstellbar bis "immer" + akku-optimierung; app 0.2.0; tests `test/android-app.test.js`
  - offen: benachrichtigungen bei komplett beendeter app / nach neustart -> phase 3 (UnifiedPush)
- [ ] nutzer 2026-11-11: app als nachrichten-client im hintergrund, oberflaeche (PWA) beim schliessen entladen -> entschieden variante B: gleicher JS-code in zwei rollen, unsichtbare kern-WebView (`/core.html`) im dienst + oberflaeche, verbunden per `BroadcastChannel`; kein nativer nachbau, kein localhost-server; plan in `documentation/ANDROID-APP.md` ("Kern im Hintergrund")
  - [x] K1 rollen + kern-seite (2026-11-11): `APP_ROLE`, `/core.html` (gleiche shell, `data-role="core"`, precache + SW-shell), kern arbeitet immer (`isAppActive`), ohne profil still; entkoppeln der UI-aufrufe verschoben nach K5 (kern rendert in unsichtbares DOM); e2e `core-role`
  - [x] K2 schnittstelle oberflaeche <-> kern (2026-11-11): `core-link.js` (lebenszeichen + hello, transport-aufrufe an den kern, schreib-meldungen ueber die gemeinsame DB, live-spiegel, herzschlag, toasts, rueckfall); tests `test/core-link.test.js`, e2e `core-ui`
  - [x] K3 live-funktionen ueber den kern (2026-11-11): antworten an die oberflaeche weiterreichen, secure-snap-stream als einzelbilder (`snapframe`), originale-fortschritt im spiegel, `original-ready`, sperren im kern nachziehen, einladungen aus der DB; e2e `core-ui`
  - [x] nebenbei behoben: sperren nach umzug/umzugs-ansage/koppeln schickten `block` statt `BLOCK` (400); test `test/chat-control-actions.test.js`
  - [x] K4 kern auf abruf (2026-11-11, app 0.3.0): `InboxService` (OkHttp-WS, `REGISTER_INBOX`, boot, netzwechsel), `CoreHost` (unsichtbare WebView /core.html, schlaeft nach 3 min ruhe), oberflaeche wird beim schliessen zerstoert, wartet beim start auf den kern, einstellung "im hintergrund erreichbar"; e2e `core-app-start`; geraetetest offen
  - [x] R1 router "erreichbar + wecken" (2026-11-11: `REGISTER_INBOX`, `WAKE`, `PEER_WAKING`, festhalten + nachliefern, limits, praesenz `reachable`, client wartet 20 s, vorab wecken; tests `test/server.test.js`, e2e `wake`): praesenz `reachable`, P2P-angebote kurz puffern + `WAKE` an den posteingang, absender warten bei "erreichbar" laenger auf P2P bevor pfad C; vorab wecken beim oeffnen des chats + bei tippen/snap/medien-auswahl (nutzer 2026-11-11), weck-limit je absender/empfaenger, nur zugelassene chats
  - [ ] K5 messen auf geraeten (lokal 2026-11-11: kern ca. 2,7 MB JS, kein verschlanken noetig; offen fuer den nutzer: akku ueber einen tag, weckzeit, hersteller mit aggressivem beenden, benachrichtigungen bei geschlossener app)
  - entschieden (nutzer 2026-11-11): standard "immer", autostart nach neustart, eine datenquelle (gleiche IndexedDB); oberflaeche schreibt eigene nachrichten, kern alles eingehende
- [x] (2026-11-11 abgeloest durch "kern im hintergrund" K1-K4: der kern sendet/empfaengt im hintergrund mit demselben JS-code) die wrapper-app (siehe backlog "real application for android") stellt der PWA eine API bereit, um bilder zu senden und zu empfangen, auch offline bzw. wenn die app im hintergrund ist; grund: dauernd geladene PWA zieht viel akku
  - idee: PWA erkennt die bruecke (z. B. `window.OpenGridNative` bzw. `postMessage`-kanal der WebView) und gibt ihr ausgehende, schon verschluesselte nachrichten (pfad-C-ciphertext + empfaenger + msgId); die app liefert sie im hintergrund aus (router-cache/push, spaeter P2P) und meldet den status zurueck
  - empfangen: app nimmt web-push/FCM im hintergrund an, holt ciphertext aus `/api/cache`, legt ihn in einen eigenen speicher; beim oeffnen uebernimmt die PWA ihn (wie heute der SW, `MESSAGE_PUT`)
  - ohne bruecke (normaler browser) bleibt alles wie heute
  - entschieden 2026-10-27 (nutzer): variante haengt an der einstellung "Kompakte Meldung" (`keys`/`push-settings.compactNotifications`)
    - kompakt an (standard) = variante A: app bekommt nie schluessel, reicht nur ciphertext weiter, meldung nur "Neue Nachrichten"
    - kompakt aus (vorschau gewuenscht) = variante B: app bekommt die noetigen schluessel und entschluesselt fuer name + vorschau
    - umschalten auf kompakt -> PWA weist die app an, alle schluessel sofort zu loeschen; nur ueber die bruecke, nie ueber den server
    - plan: schluessel in der app nur im geschuetzten speicher (Android Keystore), nie im klartext auf platte
  - offen: plattform (android zuerst? kotlin + WebView oder TWA), hintergrund-grenzen (WorkManager, doze), verhaeltnis zum service worker (doppelte zustellung vermeiden)
  - offen: api-vertrag versionieren (`apiVersion`), nur fuer signierte app (siehe backlog: signierte clients)

## T5 Teilen-Menues des Systems (ideen 2026-10-27)
- [x] teilen aus OpenGrid: installiert als app oeffnen teilen-knoepfe (einladungslink, chat-bilder im social-bereich) das native teilen-menue (Web Share API) statt kopieren/download
  - nutzer 2026-10-27: download bleibt, teilen kommt als zweite moeglichkeit dazu
  - done 2026-10-27: bildbetrachter "Teilen" neben "Speichern" (`canShareFiles`, `shareCanvasImage`, `shareViewerImage`), nur mit derselben freigabe wie speichern; einladungslink hatte schon kopieren + teilen; e2e `image-share`; UC-48 (UC-46/47 liegen auf `feature/safety-checks`)
- [x] videos auch speichern/teilen + einstellung "medien nur fuer freunde herunterladbar" (nutzer 2026-10-27; freunde = geaddete)
  - entschieden: einstellung des absenders, betreiber gibt den standard vor (`CLIENT_DEFAULTS.mediaDownload`)
  - done 2026-10-27: `client/app/media-rights.js` (`canDownloadMedia`, feld `downloadable` an bild-/video-nachrichten), bildbetrachter je bild, video-betrachter mit speichern/teilen; einstellung Medien > Schutz; tests `test/media-rights.test.js`, e2e `media-rights`, `voice-video`
- [x] teilen nach OpenGrid: OpenGrid erscheint im teilen-menue anderer apps (Share Target API im manifest), z. B. foto aus der galerie -> chat auswaehlen -> senden
  - done 2026-10-27: manifest jetzt unter `/manifest.webmanifest` mit `share_target`; SW `handleShareTarget` -> cache `opengrid-share-inbox` -> `/chat?share=1`; `client/app/share-target.js` ("Senden an", bilder als chat-bilder, text nur ins eingabefeld); `createChatPickerList` (chat-switch.js) geteilt mit dem quick-switcher; tests `test/server.test.js`, e2e `share-target`; UC-49
  - offen: nur installierte PWA; iOS unterstuetzt share target nicht

## T6 Bugs + Snap-Vorschau (2026-10-27)
- [x] when a video is in chat, sometimes it horribly flickers, wurde hier die media platzhalter funktion auch für videos umgesetzt?
  - ursache: platzhalter (groesse) gab es schon, aber jedes neuzeichnen des chats (waehrend einer video-uebertragung oft) legte neue, erst leere canvas an
  - fix 2026-10-27: gezeichnete canvas werden beim neuzeichnen weiterverwendet (`collectReusableSecureImages`, `reuseKey`, secure-canvas.js); gilt fuer bilder und video-vorschauen; e2e `media-rights`
- [x] when displaying the first view of a secure snap its very very short
  - ursache: erste neuverhandlung fuer den live-stream langsamer als 6 s -> sender stoppt den stream und schickt den schluessel; empfaenger hatte das video gerade gestartet und ignorierte den schluessel
  - fix 2026-10-27: grant gilt auch waehrend eines laufenden streams, anzeige wechselt aufs bild, die zeit laeuft weiter; e2e `secure-snap`
- [x] man kann sich seine eigenen secure snaps nicht mehr ansehen, das soll bei den eigenen wie bei den normalen funken
  - fix 2026-10-27: `openOwnSecureSnap` (lokal, ohne zeitlimit), solange der empfaenger noch ansichten hat
  - nutzer 2026-10-27: nur bis der empfaenger alle ansichten verbraucht hat, danach auch beim sender weg (schluessel + ciphertext geloescht)
  - nutzer 2026-10-27: dazu eine eigene frist, um ihn noch selbst zu speichern, einstellbar unter der snap-ablauf-einstellung
  - done 2026-10-27: "Eigene Snaps behalten" (sofort/15 min/1 h/24 h, standard 1 h, `CLIENT_DEFAULTS.ownSnapKeep`), gilt fuer einmal- und secure snaps (`ownKeepUntil`, `expireOwnKeptSnaps`); eigener secure snap mit "Speichern" (datei); e2e `secure-snap`
- [x] secure snaps werden auf dem endgeraet teilweise sehr klein dargestellt und sind nicht zoombar (nutzer 2026-10-27)
  - ursache: video/canvas nur in eigener pixelgroesse (max-w/max-h), der live-stream startet oft mit kleiner aufloesung
  - fix 2026-10-27: immer bildschirmfuellend (`w-full h-full object-contain`), pinch-zoom bis 5x + verschieben, mausrad am pc; e2e `secure-snap`
- [x] secure snaps bugs, when waiting for "Freigabe" on receiving a secure snap it waits forever, auch wenn der andere client wieder on ist
  - ursache: kein timeout nach SNAP_VIEW_REQUEST; ging die anfrage in einem halb toten kanal verloren, passierte nie etwas
  - fix 2026-10-27: nach 8 s kanal neu aufbauen und einmal erneut fragen, danach "Der Absender antwortet nicht"; e2e `secure-snap`
  - dabei gefunden: neues angebot nach einseitigem neuaufbau wurde abgelehnt (m-lines passten nach einem snap-stream nicht zur alten verbindung), aufbau hing ~16 s; fix `applyRemoteOffer` (p2p.client.js) verwirft die alte verbindung und antwortet frisch
- [x] on taken image / snap preview toggle for safeable
  - nutzer 2026-10-27: schalter neben den bearbeitungs-icons; download-icon mit kleinem kontakt-icon schraeg versetzt; angeklickt durchgestrichen + notiz "nicht speicherbar"; standard vom router, normal "speicherbar"
  - done 2026-10-27: `#snap-saveable-btn` (snaps.js `toggleSnapSaveable`, `snapSaveOptions`), `downloadable: 'none'`, `CLIENT_DEFAULTS.snapSaveable`; einmal-snap "Speichern" beim empfaenger ausgeblendet; e2e `snap-camera`

## T7 Bugs + Snap-Editor (2026-10-27)
- [x] on smartphone when swiping the profile bar in chat down, the messages especially the videos are in foreground and the bar in background, fix the y-or z-axis
  - ursache: kontaktleiste hatte nur am desktop einen z-index, mobil halb durchsichtig; nachrichten (video-vorschau mit eigenem stapel) lagen davor
  - fix 2026-10-27: `.chat-header` immer `z-index: 20`, beim ziehen deckend (`is-pulling`); e2e `chat-gestures` (mobil)
- [x] general swiping in snap / iamge preview or when taking photos, swiping up and to the sides is not good
  - nutzer 2026-10-27: galerie-wischen ging nur auf dem galerie-icon und dem ausloeser; seitlich snap/bild ging nicht; editor-gesten (skalieren, drehen) bitte mit zwei fingern: element = erst ein finger drauf, dann zweiter; hintergrund = beide
  - ursache seitlich: das typische wischen von rechts begann auf dem umschalt-knopf am rechten rand; in der vorschau gab es gar keine wisch-geste
  - fix 2026-10-27: leisten lassen gesten durch (`.snap-overlay`), hoch = galerie ueberall im kamerabild, wischen ab dem umschalt-knopf zaehlt, im editor ein finger seitlich = snap/bild; e2e `snap-editor-gestures` (mobil, echte mehrfinger-touches)
- [x] editing improvement
   - [x] emoties und text soll scalable sein, dafür muss man das item verschieben und dabei mit einem 2. Finger rein oder rauszoomen, am pc scrollen während man es dragt.
      - [x] dabei soll er auch drehbar sein, und jeweils bei 90 grad sn die achse snappen, also wenn er parallel zur seite oder dem boden ist.
      - done 2026-10-27: item `scale`/`rotation`, zweiter finger irgendwo, einrasten bei 90 grad (6 grad fangbereich, vibration); hintergrund mit zwei fingern zoomen/drehen/verschieben; pc: mausrad beim ziehen, shift = drehen; `flattenSnapDraft` mit transformationen
      - [x] verschiedene textarten
      - [x] opt. ein texthintergrund
      - done 2026-10-27: textart (klassisch, serif kursiv, mono, handschrift, neon) und hintergrund (keiner, abgedunkelt, voll) per knopf in der texteingabe
   - [x] die möglichkeit filter drüberzulegen, also s/W, farbenfroh, puff farben (rot), mit uhrzeit an verschiendenen stellen
      - [x] text nachbearbeiten und hintergrund-aenderungen rueckgaengig machen (nutzer 2026-10-27)
        - done 2026-10-27: ein tipp auf text = bearbeiten (vorbelegt), doppelt tippen = loeschen; rueckgaengig auch fuer hintergrund, filter, verschieben/skalieren/drehen, bearbeiten, loeschen; e2e `snap-editor-gestures`
      - done 2026-10-27: filter-leiste ueber der bildunterschrift (Original, S/W, Farbenfroh, Rot); uhrzeit als erster sticker im emoji-feld, frei verschieb-/skalier-/drehbar; tests `test/snap-editor.test.js`, e2e `snap-editor-gestures`
   - noch weitere ideen anmerkungen?
  - ideen dazu (vorschlag 2026-10-27, noch nicht bestaetigt): loeschen per ziehen auf einen papierkorb, textausrichtung, ortsfreie sticker (uhrzeit, wochentag)

## T8 Bug: Profil-Schemas vom Router (gefunden 2026-10-27)
- [x] `validateProfileSchema` (config.js) nahm nur Text-Labels an; die eingebauten Schemas haben `{de,en}` -> der Client verwarf alle Schemas vom Router, "Nur Chat" bekam nie Name + Status
  - fix 2026-10-27: Labels als Text oder je Sprache; `compose.yaml` reicht `PROFILE_SCHEMA` durch (`PROFILE_SCHEMAS` steht dort direkt, nutzer 2026-10-27; dabei `"String"` -> `"string"` und "Über" von ISO-8859-1 nach UTF-8 korrigiert); test `test/profile-schema.test.js` (router-standard -> client-pruefung)

## T9 Einladung + Album-Vorschau (2026-10-27)
- [x] einladung aus "Entdecken", geoeffnet im chat-modus: chat landete in der falschen liste
  - entschieden (nutzer): einladung traegt den modus; geht in dessen modus/liste; ist der bereich beim empfaenger aus, oeffnet sich nichts, nur "modus deaktiviert"
  - done 2026-10-27: link `#<peer>.<fingerprint>~<modus>`, `inviteTarget`, hinweis `modes.inviteModeDisabled`; tests `test/modes.test.js`, e2e `invite-modes`
  - [x] chat-sperre des einladenden ("Nur Matches") im entdecken-bereich
    - entschieden (nutzer 2026-10-28): sperre bleibt, auch fuer eingeladene (erst flamme/match)
    - done 2026-10-28: ohne bekanntes profil bleibt die eingabe in "Grid & Event"-chats gesperrt ("Profil wird geladen"), profil wird aktiv angefragt; danach zeigt der hinweis die sperre statt still zurueckgehaltener nachrichten; test `test/matching.test.js`
- [x] album: besitzer waehlt die vorschau (normal / unscharf / keine)
  - done 2026-10-27: `album.preview`, "Vorschau im Chat" in der album-karte, unscharf beim besitzer gerechnet; e2e `album-preview`; UC-50

## T10 Album-Schluessel: 1 Woche und pro Person (nutzer 2026-10-27)
- [x] gueltigkeit der album-schluessel auch "1 Woche" (2 wochen verworfen)
- [x] gueltigkeit pro person ueberschreibbar
  - done 2026-10-27: `ALBUM_KEY_EPOCH_OPTIONS` + 10080 (album, einstellungs-standard, `CLIENT_DEFAULTS`), `album.viewerKeyEpochs`, auswahl neben jeder person; rollende keys pro epochenlaenge (`<epochMs>:<epoch>`), damit verschiedene laengen nicht kollidieren; tests `test/albums.test.js`, e2e `album-preview`

## T11 Bug: egal welcher Modus, das Entdecken-Profil wird geholt (nutzer 2026-10-27)
- [x] ursache: `buildProfilePayloadFor` filterte die felder nach dem schema des EIGENEN aktiven modus; wer in "Entdecken" war, schickte chat-kontakten sein dating-profil (alter, rolle), und umgekehrt
  - fix 2026-10-27: `profileSchemaForPeer` (matching.js) nach der chat-liste; tests `test/matching.test.js`, e2e `profile-scope` (schlaegt ohne fix fehl)

## T12 Alben-Menue an die einheitliche Oberflaeche anpassen (nutzer 2026-10-27)
- [x] alben-verwaltung im profil im stil der einstellungen
  - done 2026-10-27: `settings-card`; "Standard fuer neue Alben" eingeklappt als setting-rows; je album eine karte (vorschaubild, name, "2 Bilder · mit 2 geteilt", icon-knoepfe hinzufuegen/loeschen), "Einstellungen" eingeklappt (schluessel gilt, vorab, vorschau im chat), zugriff als zeilen (name, gueltigkeit, entziehen); leerer zustand; texte ohne feste deutsche reste (`albumEpochLabel`, epochen)

## T13 Flackern bei Album-Vorschau, ein Punkt fuer alle Canvas (nutzer 2026-10-27)
- [x] album-vorschau flackert wieder; canvas-darstellung ueber eine funktion
  - ursache: album-karte im chat nutzte die wiederverwendung nicht; album-verwaltung lud das vorschaubild bei jedem neuaufbau asynchron
  - fix 2026-10-27: register in `createSecureImage` (secure-canvas.js) statt collect/release je ansicht; schluessel fuer chat-bild, video, album-karte, album-verwaltung; vorschaubild der verwaltung einmal geladen und synchron; e2e `album-preview` (schlaegt mit altem code fehl)

## T14 Reaktions- und Kontextmenue (nutzer 2026-10-27)
- [x] gui von reaktionsmenue und nachrichten-kontextmenue ueberarbeiten; bug: geht manchmal fast sofort wieder zu, nachdem man mehrere sachen gemacht hat
  - ursachen: (1) aktionsleiste war nur eine css-klasse an der nachricht, die reaktionsauswahl ein element darin; jedes neuzeichnen des chats (zustellbestaetigung, reaktion, neue nachricht) warf beides weg; (2) nach langem druecken landete der klick beim loslassen auf dem neuen hintergrund; (3) reaktionsauswahl schloss nie beim tippen daneben
  - done 2026-10-27: ein kontextmenue (`openMessageMenu`, chat-tools.js) am `<body>`, reaktionen oben + aktionsliste; uebersteht neuzeichnen (`syncMessageMenu`); hintergrund schliesst nur bei eigenem tipp; aktionen ueber `replaceModal`; desktop: hover-leiste (antworten, reagieren, mehr) + rechtsklick; e2e `message-menu` (desktop + mobil)

## T15 Sprachnachrichten-Player (nutzer 2026-10-27)
- [x] beim abspielen flackern play-knopf und leiste bei einem redraw; schieben und geschwindigkeit
  - ursache: neu gezeichneter player stand bis zum naechsten zeit-update auf "play"/0 % (der stand wurde im dom gesucht, bevor das neue element drin war)
  - done 2026-10-27: `applyVoicePlayerState` am neuen element, symbol nur bei aenderung; leiste mit griff zum springen (`seekVoicePlayback`), 1x/1,5x/2x (`opengrid-voice-rate`); e2e `voice-video`; UC-52

## T16 Album begrenzt teilen (nutzer 2026-10-27)
- [x] album wie einen snap 1x/2x/3x oder 15 min/1 h/24 h teilen, im sendemenue einstellbar, ueberspringbar; begrenzte nutzer in der alben-verwaltung; ab 3 personen eingeklappt
  - nutzer 2026-10-28: eintrag soll nach der frist aus der zugriffsliste verschwinden; pruefen, ob der entzug ueber pfad c laeuft
    - befund: verschwinden klappte; der entzug ging aber nur als direktnachricht ohne pfad c (offline = verloren, schluessel bis epochenende); das vergessen loeschte die schluessel-buendel nicht
  - nutzer 2026-10-28: album/schluessel selbstzerstoererisch? entschieden: (1) jetzt, (2)+(3) geparkt (siehe "Eigene rotierende Verschluesselung")
    - done (1) 2026-10-28: nach einer ansicht auch die verschluesselten bilder loeschen; zeitlich begrenzt: `limitedUntil` im buendel, betrachter vergisst zur frist selbst (`runAlbumSelfDestruct`); e2e `album-views`, `album-revoke`
  - nutzer 2026-10-28: alben mit 1-3 ansichten laufen beim oeffnen nicht ab
    - befund: nach dem schliessen blieben schluessel + ansichts-buendel 15 min lang, beliebig oft neu oeffnen; entzug erst nach 15 min
    - fix 2026-10-28: ansicht endet beim schliessen (`endLimitedAlbumView`, `ALBUM_VIEW_CLOSED`, `handleAlbumViewClosed`), spaete ansichts-buendel verworfen; e2e `album-views`
    - fix 2026-10-28: `ALBUM_REVOKE` als chat-operation mit pfad-c-rueckfall, `forgetReceivedAlbum` loescht buendel + ticket; e2e `album-revoke` (schlaegt mit altem code fehl)
  - done 2026-10-27: `album.limits`, `openAlbumShareOptions`, ansichten ueber `handleAlbumKeyRequest` (15-min-ansicht, `session`), zeit ueber gekuerzte buendel, `enforceAlbumLimits`; tests `test/albums.test.js`, e2e `album-preview`; UC-51

## Eigene rotierende Verschluesselung (geparkt, erst besprechen)
- besprochen 2026-10-29 (nutzer): eigener algorithmus verworfen (siehe `tasks/rejected.md`); key-splitting (router-haelfte pro bild, beim ansehen ausgegeben, nach frist geloescht), zeitscheiben (ohne splitting nur mit neu-verschluesseln pro scheibe) und stream bringen in der praxis wenig: wer gerade ansieht, kann immer kopieren/screenshotten; splitting schuetzt nur kopierte app-daten nach der frist. fazit nutzer: "so ganz bringen tut das beides nicht wirklich was" -> geparkt, aktueller schutz (schluessel je epoche/ansicht, ende beim schliessen, selbstzerstoerung, sofortiger entzug ueber pfad c, wasserzeichen) bleibt
- nutzer-idee 2026-10-29 "lese-muster vom router + geheimnis vom peer + zeitstempel" besprochen: zeitpruefung im code ist umgehbar, echter schutz nur durch ein nach der frist geloeschtes router-geheimnis = key-splitting; saubere fassung (HKDF mit router-geheimnis als salt) in `tasks/feature-request-rotating-encryption.md` abschnitt 8, geparkt
- [ ] (geparkt 2026-10-28) echt selbstzerstoererische alben: key-splitting mit dem server (bildschluessel = haelfte besitzer + haelfte server; server gibt seine haelfte nur so oft/lange wie erlaubt und loescht sie dann; album danach kryptografisch tot, auch ohne besitzer online). beruehrt die regel "server sieht nur ciphertext + iv + routing-ids" (zufaellige schluesselhaelfte) -> zusammen mit der rotierenden verschluesselung entscheiden
- [ ] (geparkt 2026-10-28) begrenzte album-ansichten als stream wie secure snaps (empfaenger bekommt keine bilddaten; besitzer muss online sein)
- [ ] gestohlene album-schluessel sollen nach der epoche wertlos sein; idee: eigener, vom server getakteter algorithmus -> `tasks/feature-request-rotating-encryption.md`
  - offen: konflikt mit regel "crypto nur ueber `crypto.subtle`"; alternative: server-epochen-geheimnis + `CK_e` per HKDF (AES-GCM bleibt)

## R6 Adden (Chat- und Freunde-Modus)

## R7 Status-Feed (geplant)

# Runde S (2026-10-24)
## S1 Bugs

## S2 Schnell zwischen Chats wechseln (feature request 2026-10-24)

## S2c Bug: Chatliste auf dem Smartphone in einer Box

## S2b Bug: P2P geht verloren, beide nutzen Path C bis zum Neuladen (handy + pc, gleiches WLAN)

## S2d Neue Wuensche (2026-10-24, je feature ein changy)
- [x] einmal-snaps laufen nach dem ersten ansehen nach einer bestimmten zeit ab (z. B. 15, 30 oder 60 min) (wunsch 2026-10-25)
  - entschieden 2026-10-26: einstellung des absenders, als enum (`15m`/`30m`/`60m`/`off`) im snap, standard 30 min vom router (`CLIENT_DEFAULTS.snapExpiry`), keine restzeit beim empfaenger
  - done: `isReplaySnapUsedUp`/`scheduleReplaySnapExpiry` (snaps.js), tests `test/snap-expiry.test.js`, e2e in `snap-camera`
- [x] e2e-stabilitaet: einzelne tests haengen gelegentlich beim P2P-aufbau unter last (auch vor dem heartbeat-commit, 1 von 3 laeufen); verbindungsaufbau im test robuster machen bzw. ursache finden
  - 2026-10-26: nutzer: nachrichtenfeld-bug auf dem smartphone seit dem uebersetzungs-fix nicht mehr aufgetreten
  - 2026-10-26: 3 volle laeufe (je 17 tests) mit protokolliertem schluesselaustausch: kein einziges erneutes KEY_HELLO noetig, kein ausfall; ursache des frueheren haengers nicht mehr nachstellbar (vermutlich zusammen mit `CACHE_WAITING`/wachhund behoben). retry bleibt als sicherheitsnetz, im debug-log sichtbar ("sende KEY_HELLO erneut"); `E2E_DEBUG=1 sh scripts/e2e.sh` zeigt es
  - gefunden: schluesselaustausch blieb gelegentlich haengen (kanal offen, kein sitzungsschluessel, laut log weder empfang noch fehler) -> KEY_HELLO wiederholen + logs; ursache noch offen, weiter beobachten
  - gefunden: echter bug, online empfaenger ohne push holte den router-cache erst beim naechsten verbinden ab -> `CACHE_WAITING` vom server (e2e `p2p-recovery`: ohne fix kam die nachricht nie an)
  - done teilweise: wachhund fuer haengende verbindungsversuche (verlorenes angebot -> nach 8 s neu, e2e `e2e/p2p-recovery.e2e.cjs`); danach 2 von 3 laeufen komplett gruen, ein lauf mit einem ausfall -> weiter beobachten


## S3 Aufraeumen
- [x] jenkins: sub-branches bauen, aber nie deployen (nutzer 2026-10-28)
  - deploy lief schon nur auf main; neu: stage "Image bauen (ohne Deploy)" baut auf anderen branches das echte image zur probe und loescht es wieder
- [x] tailwind 4 migration (behebt die 3 moderate `npm audit`-funde in dev-abhaengigkeiten)
  - done 2026-10-28: `@tailwindcss/cli` 4, konfiguration in `client/tailwind.input.css` (`@theme inline` aus css-variablen, schriften wie v3, rahmenfarbe wie v3), `tailwind.config.cjs` entfernt; klassen per upgrade-tool umbenannt, dessen 3 fehler zurueckgenommen (`'blur'`-wert der album-vorschau, api-parameter `ring`, text-schluessel `grid.ring`); `npm audit` 0 funde; vorher/nachher-screenshots: farben/hell/dunkel gleich, nur etwas engere abstaende wo versteckte elemente bei `space-y` vorher extra luecken machten

# test

# feat
- [x] new swipe actions in chat
  - [x] swipe header (the one with the contact info) down opens contact
  - [x] swipe right for chats works for incomming chats also on the empty space besides the message
  - done 2026-10-26: kontaktleiste nach unten ziehen (>= 60 px) = profil (`initChatSwitchSwipe`, chat-switch.js); wischen ab der ganzen nachrichtenzeile (gestures.js); e2e `chat-gestures`

- [x] info-website aus der doku, fuer nicht-techies, sprachen + fachbegriffe umschaltbar (wunsch 2026-10-26)
  - done: subdomain per `INFO_HOST` (sonst `/info`), seiten `info-site/pages/<sprache>/*.md`, begriffe `info-site/i18n/*.properties` mit `.plain`-varianten und `${ui:...}`; app-uebersetzungen vorher auf schluessel umgestellt (`i18n/*.properties`); tests `test/info-site.test.js`, e2e `info-site`
- [x] echte umlaute in den app-texten (`i18n/de.properties` noch mit ae/oe/ue, auf der info-seite fallen `${ui:...}`-beschriftungen wie "Privatsphaere" auf); e2e-tests pruefen teils diese schreibweise
  - done 2026-10-26: werte in `de.properties` + rueckfalltexte im markup mit ä/ö/ü/ß (schluessel bleiben ascii), e2e-selektoren angepasst
- [x] info-seite: push-texte des service workers sind noch nur deutsch
  - done 2026-10-26: schluessel `sw.*`, server setzt sie in `/sw.js` ein, sprache = browsersprache (nutzer: reicht so); test in `test/push.test.js`

## chat improvements
- [x] audio messages
  - if there is a lokal api for audio to text this function too, if not leave it
  - done 2026-10-26: `client/app/voice.js`, opus ~12 kbit/s, inline im MESSAGE_PUT (P2P oder pfad C, cache-limit 256 KB); mikrofon statt senden bei leerem feld
  - 2026-10-26 (wunsch): laenger als 60 s (bis 15 min): ab 60 s zweiter recorder, rest als original nur per P2P, wiedergabe wartet am ende des anfangs und laeuft weiter, sobald der rest da ist; kein auto-senden am maximum; e2e `voice-video`
  - verschriftlichung nur lokal: `SpeechRecognition` mit `processLocally` (chrome, sofern `available`); sonst kein text. die normale web speech api schickt audio an google -> verboten
- [x] videos?
  - only via __p2p__
  - done 2026-10-26: `client/app/video.js`, vorschaubild + infos in der nachricht, video ueber den original-weg (originals.js, nur DataChannel), max 25 MB; e2e `voice-video`
- [x] ui ux improvement
  - einheitlichkeit & modularität
    - modularerere gestaltung
  - besseres UX
  - 2026-10-26 bestandsaufnahme (screenshots mobil/desktop, hell/dunkel), nutzer waehlt aus:
    - [x] U1 sprache einheitlich deutsch: profil-felder "Display Name", "Age", "Position / Role", "About Me" + englische beispielwerte ("Privacy-first tech enthusiast!"), grid "6 peers • Updated 01:54:30 PM", "Enable Notifications", kontaktleiste "offline"
      - nutzer 2026-10-26: uebersetzungsdateien, sprache umschaltbar
      - done: `client/i18n.js` (`t()`, deutsch = schluessel), `client/i18n/en.js` (510 eintraege), statisches markup beim start uebersetzt, einstellung Allgemein > Sprache (auto/de/en, `CLIENT_DEFAULTS.language`), schema-labels `{de,en}`, englische quelltexte auf deutsch umgestellt; `scripts/i18n-keys.mjs`, tests `test/i18n.test.js`, e2e `i18n`
      - done 2026-10-26: service worker (push-texte) nach browsersprache
    - [x] U2 zeitformat einheitlich: chatliste "01:54 PM" (locale des browsers), nachrichten "21:01", grid mit sekunden -> ueberall 24h ohne sekunden (bzw. "gestern", datum)
      - done mit U1: `formatClockTime` (24 h ohne sekunden), chatliste "Gestern" bzw. datum
    - [x] U3 einstellungen: eine sehr lange seite (~9 bildschirme) -> abschnitte mit sprungleiste/tabs (Konto & Modus, Chat, Privatsphaere, Medien & Snaps, Benachrichtigungen, Darstellung); chat-wechsel-optionen stehen unter "Darstellung", wasserzeichen unter "Secure Snaps"
      - nutzer 2026-10-26: schalter statt checkboxen, auf dem smartphone angenehmer
      - done: tabs Allgemein/Privatsphaere/Chat/Medien/Darstellung/Debug (sticky unter der kopfzeile, letzter tab gemerkt), zeilen mit titel + kurzer beschreibung und schalter/auswahl rechts, `.switch`, `.setting-row`, `.btn-primary`/`.btn-secondary` (styles.css); U4 gleich mit erledigt (keine "1 -"/"A -"-codes mehr)
    - [x] U4 interne codes sichtbar: "1 - Alles fuer alle", "A - Alle" -> nur klartext (mit U3)
    - [x] U5 buttons: gleiche hoehe/form in der eingabeleiste (snap/video/mic unterschiedlich hoch), ein primaer-stil, ein sekundaer-stil, ein icon-knopf-stil als wiederverwendbare klassen (statt langer tailwind-ketten pro knopf)
      - done 2026-10-26: eingabeleiste mit `.compose-btn`/`.compose-btn-primary` (44 px, gleiche form), eingabefeld gleich hoch, platzhalter einzeilig
    - [x] U6 desktop: avatar-leiste im chat doppelt zur sichtbaren chatliste -> auf desktop ausblenden; aktionen-pfeil auf desktop nur beim hovern
      - done 2026-10-26: avatar-leiste ab 768 px ausgeblendet; aktionen-pfeil ist auf echtem desktop schon nur beim hovern (headless-chromium meldet hover:none, daher in screenshots sichtbar)
    - [x] U7 leere zustaende/ladeanzeigen einheitlich (grid leer, chatliste leer, "Chat wird geladen", album leer) mit gleichem icon+text-muster
      - done 2026-10-26: `client/app/ui.js` (`createEmptyState`/`showEmptyState`): grid, chatliste (neu, mit "Kontakt einladen"), kein chat, keine nachrichten, suche, laden, medien-fenster, blockierte peers
    - [x] U8 profil-tab: "Speichern" oben rechts, aenderungen ohne hinweis auf ungespeichert -> sticky speicherleiste unten, sobald etwas geaendert ist
      - done 2026-10-26: "Speichern" oben entfernt, leiste "Nicht gespeichert · Verwerfen · Speichern" unten (sticky ueber der navigation), verschwindet beim zuruecksetzen; avatar mit kamera-badge, auf dem smartphone tippbar (vorher nur per hover); e2e `profile-save`
    - [x] U9 menue: nur 3 punkte, viel leerraum -> modus-wechsel, kontakt einladen und changelog/version mit hinein
      - nutzer 2026-10-26: profil-kopf und drei eintraege fuer einstellungen doppelt -> zahnrad im profil, einstellungen per wischen wie 4. tab, menue = modus direkt + einstellungen/changelog/debug/abmelden
      - done 2026-10-26: profilkopf (avatar, name, modus), Modus wechseln, Kontakt einladen, Einstellungen, Changelog (jetzt immer sichtbar), Debug-Modus; Abmelden und version unten abgesetzt

## T11 Entdecken-Verlauf im Freundes-Chat (nutzer 2026-10-28)
- [x] nach dem adden (chat wandert nach "Chat & Freunde") ist der entdecken-teil des verlaufs ausgeblendet, oben einblendbar; standard an, aber einstellung
  - done 2026-10-28: kein datenmodell-umbau (ein verlauf pro person, `message.scope`); `keys`/`discovery-history = { hide, flipped }`, router-standard `hideDiscoveryHistory`; zeile "Entdecken-Verlauf ausgeblendet (N) · anzeigen"; einstellung Chat > "Nach dem Adden" (nur bei beiden bereichen); ohne entdecken-bereich immer verborgen; ungelesen zaehlt nur sichtbares; tests `test/friends.test.js`, e2e `friends`; UC-53
- [x] flirt-schalter im chat (nutzer 2026-10-28: "so kann man nicht mehr im chat flirten")
  - entschieden: flamme im chat-kopf pro chat; flirt-modus zeigt alles (flirt markiert) und schreibt `scope: 'discovery'`; normal = social, flirt-teil verborgen (einstellung); punkt an der flamme bei neuer verborgener nachricht
  - done 2026-10-28: `keys`/`discovery-history = { hide, flirt }` (ersetzt die zeile oben im verlauf), `canFlirt`/`isFlirting`/`messageScopeFor`, album-knopf im flirt-modus sichtbar; tests `test/friends.test.js`, e2e `friends`
- [x] chat laedt und zeichnet immer den ganzen verlauf (keine seiten) -> bei langen chats evtl. nur die letzten N zeichnen, aeltere beim hochscrollen nachladen (frage nutzer 2026-10-28)
  - entschieden (nutzer): dazu option "seiten pro tag" mit tagesleiste unter der kontaktleiste, wischbar, pfeile links/rechts
  - done 2026-10-28: durchgehend 150 + je 150 beim hochscrollen (position bleibt, knopf "aeltere laden"); `keys`/`chat-view.byDay`, `CLIENT_DEFAULTS.chatPagesByDay`; tagesleiste mit pfeilen/wischen, nur tage mit nachrichten, senden springt zu heute; suche ueber alles; zitat holt nicht gezeichnete nachricht; tests `test/chat-pages.test.js`, e2e `chat-pages`; UC-55

## T12 Bug: Album-Ansichten und Neu laden (nutzer 2026-10-28)
- [x] album mit 1x/2x/3x ansehen: oeffnen + neu laden zaehlte nicht (wie frueher bei snaps)
  - ursache: neu laden ueberspringt das schliessen -> ansichts-buendel blieben gespeichert (oeffnen ohne nachfrage), und der besitzer wertete jede anfrage innerhalb der 15-min-ansicht als dieselbe ansicht
  - done 2026-10-28: `viewId` pro oeffnung in `ALBUM_KEY_REQUEST` (besitzer zaehlt neu bei anderer/fehlender viewId), `endInterruptedAlbumViews` beim start; tests `test/albums.test.js`, e2e `album-views` (mit neu laden)

## T13 Bugs: Chat loeschen offline, Flamme in Social-Chats (nutzer 2026-10-28)
- [x] chat loeschen/blockieren kam beim offline partner nicht an
  - validiert: `deleteActiveChat` reihte den `CHAT_WIPE` per path c ein und setzte danach `DELETE_CHAT` am router; der loescht alle wartenden payloads des chats in beide richtungen, also auch den wipe. gleiches beim blockieren. e2e mit altem code: wipe kommt nie an
  - done 2026-10-28: `wipeChatWithPeer`: direkt bei offenem kanal -> chat-steuerung -> danach path c; lokale warteschlange verworfen; empfaenger ignoriert doppelte wipes (`appliedChatWipes`); e2e `chat-wipe-offline`
- [x] flamme (flirt-modus) erschien in chats, die nur in social liefen
  - validiert: bedingung war match ODER `discovery`-nachrichten; ein match ohne flirt-chat (flammen im grid) bzw. markierte nachrichten aelterer chats ohne listen-zuordnung (aus der grid-liste beschrieben) reichten
  - done 2026-10-28: `hasFlirtPart` = match UND flirt-nachrichten; ohne flirt-teil keine flamme und nichts ausgeblendet; test `test/friends.test.js`
- [x] album mit x-ansichten: besitzer merkte das ende nicht, person blieb in den album-einstellungen (nutzer 2026-10-28)
  - validiert: `ALBUM_VIEW_CLOSED` ging nur direkt (P2P), ohne pfad c; ohne offenen kanal (handy, app im hintergrund) kam es nie an -> entzug erst nach 15 min und nur bei laufender besitzer-app. e2e mit altem code: person bleibt
  - done 2026-10-28: `ALBUM_VIEW_CLOSED` auch als chat-operation (offen -> direkt, sonst sofort pfad c), besitzer bekommt hinweis "X hat ... fertig angesehen"; tests `test/albums.test.js`, e2e `album-views` (schliessen ohne kanal)

## T14 Wischgesten: Album-Ansicht, Profil im Chat (nutzer 2026-10-28)
- [x] album-ansicht nach unten wischen ist zu empfindlich (1x-alben enden zu schnell)
  - done 2026-10-28: `attachSwipeToClose(..., { trigger })`; album-ansicht ab 40 % der bildschirmhoehe (mind. 220 px) statt 100 px; ab der schwelle wird die karte durchsichtig; `touchcancel` setzt zurueck; e2e `chat-gestures` (mobil)
- [x] profil im chat nach unten wischen = schliessen
  - validiert 2026-10-28: gab es schon (profil-fenster, auch aus dem chat geoeffnet); funktioniert im e2e vom profilbild und von weiter unten aus; nur wenn das fenster ganz oben ist (sonst scrollt es erst). jetzt im e2e `chat-gestures` abgedeckt
- [x] wisch-wunsch (nutzer 2026-10-28): im profil nach links = menue; einstellungen seitlich = bereiche blaettern (ausnahme regler); einstellungen verlassen nur nach unten
  - done 2026-10-28: `SWIPE_TABS` ohne einstellungen, `stepSettingsTab`, runterziehen ab 120 px oben = zurueck ins profil; `overscroll-behavior-y: contain` solange die einstellungen offen sind (kein neu laden); e2e `mobile-layout`

## T15 Praesenz: Abwesend + Benachrichtigung bei verstecktem Tab (nutzer 2026-10-28)
- [x] PWA auf dem handy weggewischt/im hintergrund (und browser-tab/fenster am pc nicht sichtbar): status bleibt "online", nachrichten kommen an, aber keine benachrichtigung
  - ursache: benachrichtigungen kamen nur per web push vom service worker; solange die app im hintergrund noch verbunden ist, stellt der absender direkt (P2P) zu und es geht kein push raus; die seite selbst zeigte nichts
  - done 2026-10-28: `PRESENCE_AWAY` (versteckt/`pagehide`) -> partner sehen "Abwesend" (gelb); direkt zugestellt an einen abwesenden partner -> `POST /api/push/nudge` -> push ohne inhalt `{ type: 'NUDGE', senderId }` -> SW zeigt kompakt bzw. "Neue Nachricht von X" (nicht bei sichtbarem fenster); server prueft abwesend/offline, block, subscription, 15 s pro paar, rate-limit `nudge`; tests `test/server.test.js`, `test/push.test.js`, e2e `presence-away`
  - nebenbei: doppelte i18n-schluessel (`chat.moreActions`) entfernt, neuer test findet doppelte schluessel
  - wunsch: zustand "abwesend" (o. ae.), wenn die app nicht sichtbar ist
  - zu pruefen: wird bei `visibilityState === 'hidden'` eine benachrichtigung gezeigt (seite selbst bzw. SW), oder unterdrueckt die app sie, weil die seite noch "lebt"? push kommt evtl. gar nicht, solange die WS-verbindung steht (server haelt peer fuer online)
- [x] flirt-lasche ueber dem senden-knopf (nutzer 2026-10-28): ersetzt die flamme im chat-kopf; lasche tippen = flirt-modus, lasche lange druecken = in diesem chat ausblenden (zurueck ueber ⋮), senden lange druecken = diese nachricht als flirt; im flirt-modus lasche + senden als ein block, eingabefeld mit rand und "Flirt-Nachricht…"; einstellung "Flirt-Knopf über Senden"; verlauf unten mit platz fuer die lasche; e2e `friends`
  - nachgezogen 2026-10-28 (nutzer): fokus des eingabefelds bleibt beim tippen auf die lasche; lasche hoeher und auf der oberkante der eingabeleiste (antwort-leiste darunter, nichts verdeckt, verlauf unten mehr platz, runter-knopf ueber der lasche); punkt fuer jede neue verborgene flirt-nachricht seit dem letzten blick (`seen`), nicht nur die letzte; im flirt-modus album + video hinter einem medien-knopf, der nach oben aufklappt (+ foto aus der galerie)
- [x] pc: hover-leiste an nachrichten flackert (nutzer 2026-10-28)
  - ursache: der verlauf zeichnet sich neu, das neue element verliert kurz `:hover` und die leiste blendete von 0 ein
  - done 2026-10-28: `state.hoveredMessageId` (mouseover), neu gezeichnete nachricht bekommt `.is-hovered` ohne ueberblenden

## T16 Wisch-Bugs (nutzer 2026-10-28)
- [x] seitenmenue laesst sich nicht per wischen (nach rechts) schliessen
  - done 2026-10-28: `attachSwipeRight` am menue
- [x] profil im chat laesst sich (beim nutzer) nicht nach unten wischen; im e2e geht es -> auf echtem geraet pruefen
  - wahrscheinliche ursache: im browser startet oben das eigene pull-to-refresh und bricht die geste ab (`touchcancel`); das e2e schickt rohe touch-events und sieht das nicht
  - done 2026-10-28: `overscroll-behavior-y: contain` solange profil/medien-fenster, menue, einstellungen oder chat offen sind; profil startet immer oben (`scrollTop = 0`). auf dem geraet bestaetigen
- [x] profil und einstellungen: wischen soll auch auf schaltern und auswahlen starten duerfen (die reagieren auf klick, nicht auf wischen)
  - done 2026-10-28: `blocksTabSwipe` sperrt nur noch textfelder und regler
- [x] einstellungen auch per wischen nach rechts schliessen (an "Allgemein" -> zurueck ins profil)
  - done 2026-10-28: `stepSettingsTab` am ersten bereich nach rechts = profil
- [x] im chat auf der eingabeleiste nach rechts wischen = chat schliessen (zur chat-uebersicht); einstellbar, standard vom router (`CLIENT_DEFAULTS`) (nutzer 2026-10-28)
  - done 2026-10-28: `keys`/`chat-swipe-close`, `CLIENT_DEFAULTS.inputSwipeClosesChat`, schalter unter Chat; e2e `chat-gestures`

- [x] gui der neuen eingabeleisten-funktionen ueberarbeitet (nutzer 2026-10-28): lasche genau ueber dem senden-knopf und optisch teil der leiste; medien-menue im stil des chat-menues (symbol + text); "foto aus der galerie" entfernt (fuehrte ins snap-menue)

- [x] flirt-lasche beim hochscrollen (nutzer 2026-10-28): ab halbem bildschirm faehrt sie smooth zum streifen ein (gleicher hintergrund), tippen/fokus im eingabefeld klappt aus, unten wieder da; liegt jetzt vor der aktionsleiste der nachrichten (z-index); e2e `friends`
- [x] eigenes profil: wischen auch ueber (nicht fokussierte) eingabefelder (nutzer 2026-10-28); e2e `mobile-layout`
- [x] chatliste/chat-wechsler/profil zeigten nur gruen/offline, nicht "abwesend" (nutzer 2026-10-28)
  - done: `presenceStatusOf`/`createPresenceDot` an allen stellen; e2e `presence-away` prueft den gelben punkt in der liste
- [x] bug: im chat am ende hochziehen flackerte (nutzer 2026-10-28)
  - ursache: anzeige waechst -> verlauf schrumpft -> nicht mehr "ganz unten" -> anzeige 0 -> wieder unten -> waechst ...
  - done: "unten" nur beim aufsetzen pruefen, verlauf waehrend des ziehens unten anheften, `touchcancel`; e2e `pull-up` prueft, dass die anzeige nur waechst (mit altem code: 0,12,18,18,24,0,36,0,...)

## T17 Mehrere Bilder/Snaps vor dem Senden durchsehen (nutzer 2026-10-28)
- [x] beim versenden mehrerer bilder/snaps (mehrfachauswahl aus der galerie) alle vor dem senden durchsehen koennen
  - done 2026-10-28: durchsicht im medienfenster: grosses bild, seitlich wischen/pfeile, zaehler, leiste mit allen, einzelne entfernen, "Alle senden (N)"; art (snap/bild/secure/status) wie im snap-menue gewaehlt; e2e `snap-camera` (4 waehlen, blaettern, eins entfernen, 3 kommen an)
  - done 2026-10-28 (nachtrag): art pro bild (snap/bild/secure), einzelnes bild im snap-editor bearbeiten ("Uebernehmen"/schliessen -> zurueck zur durchsicht); e2e `snap-camera`
  - ist-stand: `sendPickedImages` (snaps.js) schickt bei mehrfachauswahl jedes bild sofort einzeln, ohne editor/vorschau
  - idee: vorschau-streifen mit allen bildern, durchwischen, einzelne entfernen, ggf. pro bild snap/bild/secure; dann "alle senden"

## T18 Benachrichtigungen je Art (nutzer 2026-10-28)
- [x] in den einstellungen einzeln einstellbar: match, flamme, adden, entdecken-nachricht, chat-nachricht, profilbesuch (entdecken), chat-ereignisse
  - entschieden (nutzer): ein schalter = push + hinweis in der app; profilbesuche neu bauen, opt-in auf beiden seiten
  - done 2026-10-28: `keys`/`notification-settings`, `notifyInApp`, `POST /api/push/settings` (stumme arten, spalte `muted_kinds`), `notifyKind` beim cache-eintrag und `kind` beim anstupsen, SW-texte je art; push jetzt auch fuer flamme/match/anfrage/profilbesuch; `PROFILE_VIEW` (opt-in, nur entdecken, 6 h pro person); tests `test/push.test.js`, e2e `notifications`
  - metadaten: der router erfaehrt die art eines ereignisses (nicht den inhalt), sonst bestrafen browser still verworfene pushes (decisions log in claudy.md)
  - nutzer hat auf dem geraet getestet (2026-10-28): passt
  - done 2026-10-28: router-standards `CLIENT_DEFAULTS.notifyMatch` ... `notifyChatEvents`, `shareProfileViews`

## T19 Skalierung: mehrere Router, der Client waehlt (nutzer 2026-10-28)
- [ ] (geparkt 2026-11-11, nutzer: erst wenn wirklich ein zweiter router gebraucht wird) ein 2. container registriert sich beim 1.; der 1. gibt ihn per config an die clients; die clients entscheiden selbst, wohin sie ihren verkehr schicken (kein weiterleiten zwischen routern)
  - entschieden (nutzer): aufteilung nach region (geohash); kein forwarding; zellen sind teilbar (laengeres praefix), sonst bekommt ein router alles; optional "sharing": zellen unter einem praefix abwechselnd verteilen (2 router = gerade/ungerade); der client ordnet anhand des hashs zu, ohne vorher einen router anzupingen; die regeln kommen mit der config vom router
  - stand 2026-10-28: P1-modul (regeln, zuordnung, beitritt) auf branch `feature/federation` (`7c1c377`), nicht in main; dort steht der genaue stand. vorerst geparkt (nutzer: "musik aus der zukunft")
  - plan P1 (router-seite, ein router bleibt wie heute):
    - `POST /api/federation/join { id, url, token }` vom 2. container (token aus `FEDERATION_PEERS`), health-check, faellt er aus -> seine zellen zurueck an den 1.
    - regeln per env (`FEDERATION_RULES`, z. B. `[{"prefix":"u1","routers":["r1"]},{"prefix":"u1hx","routers":["r2"]},{"prefix":"u0","routers":["r1","r2"],"mode":"share"}]`)
    - `/api/config` liefert `routers: [{ id, url }]` + `rules`
    - unit-tests: laengstes praefix gewinnt, share = wert des letzten zeichens mod anzahl, ausgefallener router faellt zurueck
  - plan P2 (client):
    - `routerForCell(cell)` (gleiche regeln wie der server, test fuer gleichlauf wie sw-parity)
    - heimat-router = router der eigenen zelle: registrieren + WS dort
    - grid: die 9 zellen (eigene + nachbarn) je router abfragen (parallel), ergebnisse mischen
    - signaling an einen peer auf einem anderen router: kurzer WS dorthin (mit derselben identitaet registrieren), nach dem verbindungsaufbau wieder zu
    - praesenz: WS auch zu den routern aktiver chat-partner (begrenzt)
  - plan P3: pfad C und push immer beim heimat-router des empfaengers; peers nennen ihren heimat-router (grid-ergebnis, profil bzw. P2P); unbekannt -> alle router (wenige) versuchen
  - plan P4: e2e mit zwei containern (compose mit r1 + r2), zelle teilen, sharing gerade/ungerade, ausfall von r2
  - spaeter: automatisches teilen voller zellen, uebersicht fuer betreiber
  - entschieden (nutzer 2026-10-28): router beisteuern darf jeder, den der router-admin freigibt
    - freigabe: admin traegt freigegebene router mit eigenem token ein (`FEDERATION_PEERS`, z. B. `[{"id":"r2","token":"..."}]`); beitreten nur mit passendem token (statt einem gemeinsamen `FEDERATION_SECRET`), einzeln entziehbar
  - metadaten: jeder router sieht nur seine zellen

## T20 Grid: drei Bereiche, Filter, "nur zeigen fuer" (nutzer 2026-10-28)
- [x] grid in drei tabs: **Grid** · **Interaktionen** (wer hat mein profil angesehen, wer hat mir eine flamme geschickt; nur lokal, nichts ueber den router) · **Matches** (eigener tab, nur bei aktivem matching)
  - matches-tab: noch nicht angeschriebene matches oben, jede karte mit chat-knopf (keine doppelung zur chatliste)
  - done 2026-10-28: `client/app/grid-tabs.js`, `keys`/`interactions`, badge, flamme zurueck / schreiben; e2e `grid-tabs`; UC-56
  - interaktionen: neueste oben, "flamme zurueck"-knopf, badge am tab fuer neue
- [x] filter (lokal auf die grid-ergebnisse): alter von-bis, entfernung, gerade online, mit foto, plus jedes select-/tag-feld aus dem profil-schema; mehrere selektoren: UND zwischen feldern, ODER innerhalb eines felds; zu wenige treffer -> "mehr laden"
  - entschieden (nutzer 2026-10-28): kein filter-code auf der karte; stattdessen die ersten ~10 profile im hintergrund laden und auf dem client filtern/sortieren; filter auch in interaktionen und matches; panel nur ueber pfeil-knopf; dazu im profil seitlich zwischen den karten wischen
  - nachtrag (nutzer 2026-10-28): animation beim seitlichen wischen im profil (karte folgt dem finger, faehrt hinaus, neues kommt herein; gummiband am ende); e2e `chat-gestures`
  - test-stabilitaet: e2e `pull-up` leerte gelegentlich seine testchats (laufender db-abgleich der chatliste beim start), jetzt vor jedem ziehen sichergestellt
  - nachtrag (nutzer 2026-10-28): profil-version auf der grid-karte (`profileVersion` beim registrieren, spalte `peers.profile_version`, nur ein zaehler); prefetch nur bei fehlendem oder veraltetem profil
  - done 2026-10-28: `client/app/grid-filter.js` (`keys`/`grid-filter`), entfernung/foto/zahlen/auswahl, unbekannte hinten (abschaltbar), direktes `PROFILE_REQUEST` fuer die ersten 10, neu sortieren bei ankunft, blaettern im profil (wischen, pfeiltasten); tests `test/grid-filter.test.js`, e2e `grid-filter`
- [x] "nur zeigen fuer ..." (sichtbarkeitsregel), auf jedem select-/tag-feld (z. B. tribe: twink, femme), symmetrisch zum filter
  - entschieden (nutzer 2026-10-28): der router setzt die regel durch (P2P-pruefung skaliert nicht und wirkt offline nicht); die regel darf klartext sein ("wen ich sehen lassen will", keine aussage ueber den eigenen typ) - das ist der preis, deshalb steht ein hinweis bei der einstellung
  - korrigiert (nutzer 2026-10-28): der router bekommt NIE die tags des betrachters. er liefert jede grid-karte mit der regel des besitzers (klartext) aus, die **app des betrachters filtert** mit ihren eigenen tags (die das geraet nie verlassen)
    - preis (hinweis bei der einstellung): die regel sieht jeder, der die karte abruft; ein manipulierter client koennte sie ignorieren
    - zusaetzlich: ist die app des besitzers online, gibt sie volles profil/fotos nicht an betrachter ausserhalb der regel (kostet nur bei anfragen)
  - kodierung (nutzer 2026-10-28: so klein wie moeglich, binaer, baumartig, min/max):
    - `code = version (1 byte) + eintraege`, base64url; eintrag = feldnummer (index im profil-schema) + art
    - art "tags": bitmaske der erlaubten werte (option n = bit n), 1-4 byte; art "range": min + max (je 1 byte, z. B. alter)
    - beispiel "tribe twink|femme, alter 21-35" = 8 byte (~11 zeichen auf der karte)
    - pruefung beim betrachter: pro feld `regel & meine bits != 0` (ODER im feld), range `min <= wert <= max`, UND zwischen feldern
    - schema geaendert -> version/feldnummer passt nicht -> regel wird ignoriert statt falsch angewendet
    - filter (was ich sehe) nutzen dieselben masken, nur lokal
  - done 2026-10-28: `client/app/audience.js` (kodierung wie oben, + schema-fingerabdruck), einstellung unter privatsphaere mit hinweis, router speichert nur den code (`peers.audience`), karte traegt ihn, app des betrachters blendet aus; tests `test/audience.test.js`, server-test, e2e `audience`; UC-57
  - nicht gebaut: zusaetzliche pruefung beim besitzer (profil/fotos verweigern) - der besitzer kennt das profil des betrachters meist nicht, das waere fail-closed fuer fast alle
  - plan: profil-schema feldtyp `tags` (mehrfachauswahl); router speichert pro peer nur die regel `audience` (feld -> erlaubte werte, begrenzt) und liefert sie mit der karte; client blendet karten aus, deren regel nicht zu den eigenen tags passt (eigene tags fehlen fuer das feld -> nicht passend); besitzer-app prueft bei PROFILE_REQUEST; tests (regel greift, regel entfernen, fehlende eigene tags)

## T21 Grid-Kopf und Router-Standards fuer "nur zeigen fuer" (nutzer 2026-10-28)
- [x] grid-kopf: tabs ueber die kachel, graue zahlen an den tabs (rot bleibt fuer neues), kachel "in deiner naehe" zur schmalen statuszeile, aktualisieren per runterziehen (eigene geste, iOS-PWA hat keins), am PC kleiner knopf; e2e `mobile-layout`
- [x] router-standards fuer die sichtbarkeitsregel
  - entschieden (nutzer 2026-10-28): startregel fuer neue nutzer (`CLIENT_DEFAULTS.audience`), router erzwingt mindestwerte (`AUDIENCE_MINIMUM`, router mischt sie in jeden karten-code, auch ohne eigene regel); relative regeln: alter "wie ich" (+-3), "aelter als ich" (>=), "juenger als ich" (<=); auswahlfelder "wie ich"
  - folge: wer den wert (z. B. alter) nicht angibt, sieht bei einem mindestwert niemanden (fail closed, gewollt fuer 18+)
  - done 2026-10-28: `resolveAudienceRule`, `CLIENT_DEFAULTS.audience`, `AUDIENCE_MINIMUM` + `server/audience.js` (gleicher code, parity-test), `audienceMinimum` in `/api/config`, hinweis "Vom Server vorgegeben"; tests `test/audience-parity.test.js`, server-tests
- [x] einstellung "nur zeigen fuer" in die karte "Sichtbarkeit im Grid" verschoben, GUI ueberarbeitet (titel je feld, chips umbrechen, "wie ich" gestrichelt) (nutzer 2026-10-28)
- [x] entdecken-profil um dating-felder erweitert: groesse, gewicht, koerperbau, tribes, sucht nach, beziehungsstatus; mehrfachauswahl im profil-editor als chips (nutzer 2026-10-28)
- [x] router laesst fuer die regel alles zu: alter + alle auswahlfelder (freitext-tags gehen nicht, keine feste liste)
- [x] neu laden einstellbar (nutzer 2026-10-28): "ganze seite" (browser, standard vom router `CLIENT_DEFAULTS.reloadMode`, sonst full) oder "nur daten"; gilt fuer grid, chatliste (neu: runterziehen) und hochziehen im chat; bei "nur daten" menue-eintrag "seite neu laden"; hinweis "grid aktualisiert" entfernt (spam); e2e `mobile-layout`

## T22 Profil loeschen (nutzer 2026-10-28)
- [x] es gibt keinen loesch-knopf fuer das eigene profil ("Abmelden" nimmt nur aus dem grid, die daten bleiben)
  - plan: Einstellungen > Allgemein "Profil loeschen" mit doppelter bestaetigung
  - router: alles zu mir entfernen (grid-eintrag, zugang/credentials, push-subscription, chat-steuerung, wartende nachrichten von und an mich)
  - geraet: IndexedDB, localStorage, caches loeschen, danach startet die app mit dem onboarding
  - entschieden (nutzer 2026-10-28): bei den kontakten alles loeschen (chats, bilder), der chat bleibt aber in der liste mit "Profil wurde geloescht", im chat dieselbe zeile
  - done 2026-10-28: `client/app/account.js`, `PROFILE_DELETED` (direkt + pfad C), `DELETE /api/account/:peerId` (`deleteIdentity`, tombstone, WS getrennt), geraet komplett geleert; tests server-test, e2e `profile-delete` (mit offline-kontakt); UC-58
- [x] chats zu geloeschten profilen verschwinden nie (nutzer 2026-10-29: "das sollte beim anklicken passieren")
  - done 2026-10-29: antippen oeffnet nicht mehr, sondern entfernt den chat endgueltig (`removeDeletedProfileChat`), hinweis "Profil wurde gelöscht – Chat entfernt"; e2e `profile-delete`

## T23 Interaktionen: eine Zeile pro Person? (nutzer 2026-10-28, besprechen)
- [x] heute: jedes ereignis eine zeile (gleiche person + art innerhalb 10 min zusammengefasst); jemand kann mehrfach als "hat dir eine flamme geschickt" erscheinen
  - entschieden + done 2026-10-28: eine zeile pro person, neueste aktivitaet oben, zusammengefasst; badge zaehlt personen; e2e `grid-tabs`
  - nutzer: "ungewoehnlich aber nicht schlecht"
  - vorschlag: eine zeile pro person, neueste aktivitaet oben, kurz zusammengefasst ("flamme · 3x angesehen · zuletzt 18:05")
- [x] bug: "nur zeigen fuer" ohne waehlbare felder, wenn die app im chat-modus startet (aktives schema = chat-schema) (nutzer 2026-10-28)
  - done: regel nutzt immer das schema von "entdecken" (event: event-schema), neu zeichnen beim oeffnen von privatsphaere; e2e `audience` (start im chat-modus, mit altem code rot)

## T24 Rueckmeldungen (nutzer 2026-10-28)
- [x] neu laden in der chatliste und im profil klappt nicht gut
  - ursache: das pull-to-refresh des browsers war in chatliste und profil noch an und konkurrierte mit unserer geste; im profil gab es keine eigene
  - done 2026-10-29: browser-geste ueberall aus, runterziehen im profil (ganze seite bzw. profil neu laden); e2e `mobile-layout`
- [x] "nur zeigen fuer": als schalter ein-/ausschaltbar (regel bleibt gespeichert, wirkt nur wenn an); das badge "Regel aktiv" bleibt (gefaellt); zuruecksetzbar bleibt
  - done 2026-10-29: `audience-rule.enabled`, schalter neben dem badge, felder bei aus abgedunkelt; e2e `audience`
- [x] sprache: seitenerkennung fuer google translate kaputt?
  - befund: `index.html` hat fest `lang="de"`, auch wenn die app englisch anzeigt -> falsche erkennung; dazu `translate="no"` + `notranslate`, das schaltet uebersetzen bewusst ab
  - entschieden (nutzer 2026-10-29): nur die oberflaeche uebersetzen; deutsch/englisch sollen keinen uebersetzer brauchen
  - done 2026-10-29: `lang` schon im kopf richtig gesetzt (kein angebot mehr fuer DE/EN), sperre an `<html>`/meta entfernt, nutzerinhalte + eingabeleiste `translate="no"` (eingabeleiste: frueherer nachrichtenfeld-bug durch uebersetzen); tests `test/i18n.test.js`, `test/markup-actions.test.js`, e2e `i18n`
  - e2e-hinweis: `p2p-recovery` schlug im gesamtlauf einmal knapp fehl (wachhund-zeit unter last), einzeln 3/3 gruen
- [x] grid laedt die naechsten ringe nicht automatisch + "mehr laden"-knopf fehlt (nutzer 2026-10-29)
  - ursache: router meldete `hasMore` nur, wenn ring + 1 neue peers hatte; war der leer, endete das nachladen und der knopf blieb versteckt, obwohl weiter weg jemand war
  - done 2026-10-29: router sucht alle folgenden ringe und liefert `nextRing`, app springt direkt dorthin (auto bis ring 3, knopf bis 5), unter dem grid "Mehr laden" bzw. "Alle in Reichweite geladen"; tests server-test, chat-ui
- [x] hinweis "Peer is currently unavailable" spammt (nutzer 2026-10-29)
  - ursache: debug-toast bei jedem `PEER_OFFLINE_FALLBACK`, auch fuer hintergrund-versuche (grid-prefetch, wiederverbinden)
  - done 2026-10-29: toast nur fuer den offenen chat, hoechstens alle 5 min je peer, sonst nur debug-log; test `test/p2p-transport.test.js`
- [x] entdecken-chat: album- und video-knopf getrennt, sollen einer sein (nutzer 2026-10-29)
  - done 2026-10-29: medien-knopf (wie im flirt-modus) in allen chats ausser dem reinen freundes-chat (`media-combined`, `updateChatAlbumButton`); e2e `friends`
- [x] album flackert am PC beim oeffnen (nutzer 2026-10-29: "halben epileptischen anfall")
  - ursache: `renderAlbumViewer` leerte bei jedem ankommenden bild/schluessel das raster und baute es bild fuer bild (mit entschluesseln) neu auf; das am PC zentrierte fenster sprang dabei in der hoehe, neue canvas blitzten leer auf (handy: fenster unten verankert, kaum sichtbar)
  - done 2026-10-29: erst vorbereiten, dann in einem schritt tauschen, canvas wiederverwenden (`reuseKey`), nur das neueste zeichnen zaehlt; e2e `album-flicker` (schlaegt auf dem alten code fehl)
- [x] bug (nutzer 2026-10-29): "man kann auf geloeschte nachrichten reagieren" -> wischen (antworten), langes druecken und doppelt tippen starteten auch auf geloeschten nachrichten; `startReply` prueft jetzt, keine gesten auf geloeschten, offene antwort wird beim loeschen abgebrochen
- [x] chat per wischen nach rechts schliessen (nutzer 2026-10-29): unsichtbares band (~1 cm, 40 px) in der mitte des verlaufs schliesst immer; daneben wird die nachricht auf der hoehe gewischt; ohne nachricht, auf geloeschten und auf eigenen nachrichten (nach rechts) schliesst die hintergrund-geste; gleiche einstellung wie die eingabeleiste; tests `test/gestures.test.js`, e2e `chat-gestures`; UC-62
  - nachtrag (nutzer 2026-10-29): seite wurde beim wischen ~10 % kleiner (zurueck-wischen des browsers) -> `overscroll-behavior-x: none`; stattdessen folgt das chatfenster dem finger und wird leicht kleiner, hoechstens 97 % (nutzer: "shrink only a little")
  - nachtrag 2 (nutzer 2026-10-29): "nur die chatuebersicht schrumpft extrem beim seitlichen wischen" + animationen abgehackt (tab-wischen, chat schliessen)
    - ursache schrumpfen: tab-wischen setzte `transform` auf `#view-chat`; die chatliste ist am handy `position: fixed`, ein transformierter vorfahre wird ihr bezugsrahmen -> sie nahm dessen kleine hoehe an (e2e: 546 -> 365 px); jetzt wird der feste bereich selbst bewegt (`tabSwipeTarget`); e2e `mobile-layout` (schlaegt auf dem alten code fehl)
    - ruckeln: bewegung je bild (`requestAnimationFrame`), `will-change`, beim ziehen kein ausblenden der ganzen seite; tab-wechsel gleitet aus/ein (`animateTabChange`); chat gleitet erst ganz hinaus, dann schliesst er (`animateChatOut`, vorher sprang er zurueck und verschwand gleichzeitig)

## T25 Admin-Panel (nutzer 2026-10-29: "do the admin panel"; aus dem backlog)
  - nachtrag 3 (nutzer 2026-10-29): "alle animationen durchschauen" (menue schliessen, profile, einstellungen abgehackt)
    - muster ueberall: zurueckspringen + gleichzeitig schliessen; jedes touch-ereignis zeichnet neu; harte umschaltung; beim menue blieb nach dem wischen eine inline-transition haengen und ueberschrieb die CSS-transition (inkl. visibility) -> menue verschwand beim naechsten schliessen ohne zu gleiten
    - jetzt gemeinsame hilfen (`setStylesNextFrame`, `springBack`, `slideOutThen`) fuer menue, profil-/albumfenster, profil-blaettern, chat-kopfzeile, video, einstellungen (bereiche gleiten herein, verlassen gleitet hinaus); menue-hintergrund blendet weich; tests unit + e2e `mobile-layout` (schlaegt auf dem alten code bei der haengenden transition fehl)

  - nachtrag 4 (nutzer 2026-10-29): beim seitlichen wischen in den einstellungen nur den inhalt bewegen, nicht die leiste mit den bereichen -> `tabSwipeTarget('keys')` = `.settings-cards`; e2e `mobile-layout` (dazu wackelige stelle "chat list scrolls itself" stabilisiert: start-abgleich der chatliste im test aus)
- [x] entschieden (nutzer 2026-10-29): login per **admin-passkey**; umfang: status, live-config, sperren, meldungen, "most of all, auslastung"
- [x] phase 1 done 2026-10-29: `server/admin.js` (passkey per `@simplewebauthn/server`, setup-link im log, `ADMIN_SETUP_TOKEN`), `server/admin-store.js`, `server/metrics.js`, `admin.html` + `client/admin.js` (auslastung: 12 diagramme, 1 h/24 h, warnungen, tabelle; status; passkeys); tests `test/admin.test.js` (software-authenticator), e2e `admin` (virtueller authenticator von Chrome); UC-60
- plan:
  - phase 1: passkey-login + panel + status + auslastung
    - `/admin` eigene seite (CSP wie die app), `server/admin.js`
    - erster start ohne admin-passkey: einmaliger setup-link im server-log (24 h), damit passkey anlegen; weitere passkeys im panel; sitzung per HttpOnly-cookie (SameSite=Strict, 12 h)
    - auslastung: alle 10 s messen (CPU, speicher, event-loop-verzoegerung, WS-verbindungen, peers online, anfragen/s + fehler, queue, push, platz auf der platte, datenbankgroesse), 1 h in 10-s-schritten + 24 h in minuten, nur im speicher
    - status: version, laufzeit, peers, push-abos, nacktbild-modell, alters-anker (EU-listen)
  - [x] phase 2 done 2026-10-29: `server/live-config.js` (`admin_settings`), `safety.updateConfig`/`options`, sperren-routen (`listBans`, `removeBan`), tabs "Einstellungen" + "Sperren"; tests `test/admin.test.js`, e2e `admin` erweitert
  - phase 2: sperren (liste, setzen, aufheben) + live-config (tabelle `admin_settings`, gewinnt ueber env; nur was ohne neustart geht: CLIENT_DEFAULTS, AUDIENCE_MINIMUM, nacktbild, nachweise, IP-protokoll; rest nur anzeigen)
  - [x] phase 3 done 2026-10-29: `server/reports.js` (`POST /api/reports`, tabelle `reports`, rate-limit 10/h), panel-tab "Meldungen" (zaehler, "Peer sperren" erledigt alle offenen meldungen zu ihm, "Erledigt"), app: "Weitergabe melden" nach einem wasserzeichen-treffer (nur peer-id + bits + notiz); tests `test/admin.test.js`, e2e `admin`
  - fix 2026-10-29: deploy scheiterte (container unhealthy, `admin.html` fehlte im image) -> Dockerfile kopiert sie (auch in die CSS-stufe); neuer test `test/dockerfile.test.js` prueft, dass jede datei, die der server beim start liest, im image landet
  - [x] 2026-10-29: sitzungen (nur SHA-256) und auslastungs-verlauf (1 h / 24 h) in der datenbank, ueberstehen neustart/deployment; tests `test/admin.test.js`
  - [x] zwischenspeicher-tab (nutzer 2026-10-29: "258 nachrichten im zwischenspeicher?!", analysieren + leeren): nur metadaten (alter, groesse, empfaenger online/offline/unbekannt, absender->empfaenger), aufraeumen (abgelaufene, je empfaenger, alles); `server/queue-analysis.js`
    - verworfen (nutzer 2026-10-29): router-debug-modus, der die art (notifyKind) je nachricht speichert -> "don't do that", keine zusaetzlichen metadaten
  - offen (prinzip): meldungen ohne beweis pruefbar (bild bleibt beim melder)
  - phase 3: meldungen: in der app "Weitergabe melden" (bild mit spur-wasserzeichen -> peer-id des weitergebers, nie das bild selbst), panel zeigt meldung + sperren mit einem klick

## T26 Nur ausliefern, was an ist (nutzer 2026-10-30)
- [x] "sachen wie dieser check sollten nicht geshipped werden wenn sie aus sind, auch das nude modell wenn das serverseitig/admin-seitig aus ist"
  - umgesetzt 2026-10-30: teile `nudity` (filter, modell, worker), `safety` (nachweise), `agetest` (wallet-testseite, eigenes `client/app/age-test.js`); router entfernt markup + skripte je anfrage (marker in `index.html`), dateien 404, nicht im precache; `client/app/features.js` mit platzhaltern + nachladen; tests `test/features.test.js`; SPECE 9.1
  - offen: weitere kandidaten (z. B. snaps/alben/video, wenn ein betreiber sie abschalten kann) -> erst wenn es dafuer schalter gibt

## T27 Match -> Freund, Chatliste-Menue, Flammen stapeln (nutzer 2026-10-30)
- [x] bug: adden ging, obwohl einer nur "Entdecken" nutzt -> ursache: bereichswechsel aenderte `allowMatchFriends`, aber keine neue profilversion; jetzt `setModeScope` speichert still neu
- [x] chat wandert erst bei freundschaft nach social, nicht schon bei der anfrage (nur ganz neue kontakte ohne verlauf/match gleich nach social)
- [x] verweis im alten "Grid & Event"-eintrag ("Jetzt in Chat & Freunde"), fuehrt hin, entfernbar (`client/app/chat-list-menu.js`, `keys`/`moved-chats`)
- [x] menue rechts an jeder chatzeile (⋮) + langes druecken/rechtsklick: oeffnen, profil, chat loeschen, blockieren
- [x] flammen nach dem match weiter (1/tag), stapeln (2 = doppelflamme, ab 3 = zahl), sichtbar 7 tage (`FLAME_VISIBLE_MS`), match loesen loescht sie
  - tests `test/friends.test.js`, `test/matching.test.js`, `test/modes.test.js`, e2e `chat-list-menu`; UC-64, UC-65
  - [x] router-konfigurierbar (nutzer 2026-10-30): `FLAME_VISIBLE_HOURS` (std 48), `FLAME_COOLDOWN_MINUTES` (std 60), live im panel, `/api/config.flames`
- [x] im entdecken-modus ist ein chat in beiden bereichen automatisch im flirt-modus (nutzer 2026-10-30), pro chat abschaltbar (`flirtOff`); verweis oeffnet ihn dort als flirt
- [x] entfreunden nach match (nutzer 2026-10-30: "verweis-eintrag in social wie umgekehrt"): chat zurueck nach "Grid & Event", verweis "Jetzt in Grid & Event" in "Chat & Freunde"; ohne match bleibt er in social
- [x] bug: aktive flirt-lasche ragte 1 px rot in die eingabezeile (`margin-bottom: -1px` zusaetzlich zum rand) -> e2e prueft die kante

## T28 Profil: Bild gross, eigenes Social-Profil (nutzer 2026-10-30)
- [x] profilbild im profil-popup antippbar, laedt die grosse fassung wie galeriebilder (`avatarFull`, IMAGE_REQUEST, sha256-pruefung); bug: ein verlauf ueber dem bild fing alle klicks ab; e2e `profile-picture`, UC-66
- [x] nacktfilter (nutzer 2026-10-30: "falsches blurring, debug-testseite meldet sichtbar"): doppelte pruefungen beim neuzeichnen zusammengelegt, kopie max 640 px, worker-neustart nach absturz/haengen (15 s frist nach dem laden), 1 wiederholung; debug zeigt grund + wert auf dem unscharfen bild
  - offen: nutzer prueft im debug, ob es "nicht geprueft" (fehler) oder ein wert knapp ueber der schwelle ist (testseite prueft das originalbild, der chat das empfangene, neu komprimierte mit wasserzeichen)
- [x] einladung bei beiden bereichen (nutzer 2026-10-30: "chat invite in double mode doesnt work well"): wahl "Einladen in: Chat & Freunde | Entdecken" (std chat & freunde, nicht mehr der aktive modus); oeffnen wechselt den modus nicht mehr, chat oeffnet in der liste des bereichs; e2e `invite-modes`
- [x] bug (nutzer 2026-11-01): nach dem entfreunden aus dem reiter "freunde" blieb man im freundes-profil haengen (profil-anfrage kam vor der reset-operation an) -> wer die aenderung bekommt, schickt sein profil danach selbst; reiter nur beim entdecken, nicht in "chat & freunde"; e2e `social-profile`
- [x] nachrichten auf bildern/snaps/vorschauen wischbar (backlog-bug 2026-11-01): geste startet auch auf inhalten, klick danach unterdrueckt, dort kein langes druecken/doppeltippen; e2e `chat-gestures` (mobil)
- [x] immer zwei profile (nutzer 2026-11-01, backlog-bug): schalter "eigenes profil" entfernt, einrichten schreibt in beide, bestehende profile bekommen beim laden eine kopie (`ensureSocialProfile`)
- [x] social-profil kann sich vom entdecken-profil unterscheiden (2026-10-30): schalter im profil, dann auswahl "Entdecken | Chat & Freunde"; getrennt: felder, profilbild (+gross), galerie; empfaenger nach liste des chats; signiertes `area`, damit ein listenwechsel das zwischengespeicherte profil ersetzt; tests `test/friends.test.js`, e2e `social-profile`, UC-67

## T29 Profile, Grid, Privat-Modus, Nachrichten (nutzer 2026-10-30)
- [x] nachrichten kopieren ging nicht (zwischenablage erst nach dem schliessen des menues -> geste weg); jetzt sofort im klick + rueckfall
- [x] nachrichten bearbeiten (`MESSAGE_EDIT`), "bearbeitet"; mehrfachauswahl (kopieren mit namen, eigene loeschen); e2e `message-tools`, UC-68
- [x] profil-popup bei match + freund: duenne reiter "Dating | Freunde" (entdecken-modus waehlt dating vor); besitzer schickt matched friends beide profile; reine freunde nur social
- [x] privatsphaere: im grid verstecken vor 3-fach: aus | freunde | freunde + chat-partner; flag im signierten profil, gefiltert beim anderen (einseitig), matches sehen immer
- [x] chatliste: menue per langem druecken ging auf dem handy sofort wieder zu (kontextmenue-ereignis des handys traf den hintergrund) -> nur schliessen, wenn der druck dort begann; auch beim nachrichten-menue
- [x] privat-modus auch mit beiden bereichen (nutzer: einstellung war bei "alle modi" ausgeblendet), in sozialen chats ohne match; menue-texte "Privat-Knopf zeigen"
- [x] "Privat"-modus (auge) fuer nur-social: versteckter schalter in den einstellungen, lasche in jedem freundes-chat ohne match; hinweis "lange druecken zum ausblenden" links neben der lasche

## T30 Snap-Seite im Social-Modus (nutzer 2026-11-02, aus dem backlog)
- [x] eigene seite neben Chat, Profil und Grid zum Snap erstellen: direkt die Snap-Kamera; nach der aufnahme im editor ziel + modus (secure / bild / snap) waehlen; ziele: chats, alben, eigenes profil
  - plan: (1) nav-eintrag "Snap" nur bei `isSocialMode()`, oeffnet `openSnapCamera('pick')`; senden-knopf "Ziel waehlen" -> auswahl (modus-chips snap/secure/bild, chats, eigene alben, galerie des eigenen profils)
    - done (1) 2026-11-02: `client/app/snap-studio.js`, `data-snap-nav`, bottom-nav 2-4 spalten; UC-73
  - nutzer 2026-11-02: abschaltbar, kein vollbild (navbar bleibt), seitlich wischen, zwischen Chat und Profil auch beim wischen
    - done 2026-11-02: echter tab `snap` (`/snap`, `#view-snap`), kamera-modal wird hineinverschoben (`.snap-in-page`), wischen grid > chat > snap > profil (seitlich wischen auf der kamera = tab statt snap/bild), kamera aus beim verlassen; schalter Einstellungen > Medien > Snaps (`keys`/`snap-page`, `CLIENT_DEFAULTS.snapPage`); e2e `snap-page` (mobil)
  - nutzer 2026-11-04: standard aus, mehrere ziele, vorschau groesser (nicht ueber die navbar)
    - done 2026-11-04: `CLIENT_DEFAULTS.snapPage` std `false`; auswahl mit haken + "An n senden" (`deliverSnapStudio`), chats ohne oeffnen per `sendChatMessage(..., { peerId })`; kamera randlos bis zur navbar; e2e `snap-page` mit chat + album + profil
  - [x] status als weiteres ziel (nutzer 2026-11-04): foto-status fuer freunde wie `openSnapCamera('status')` -> `postPhotoStatus` (status.js), mit den anderen zielen kombinierbar
    - done 2026-11-04: `postSnapStudioStatus`; e2e `snap-page` waehlt chat + album + status + profil
  - (3) mehrere ziele + eigene route `/snap`: erledigt (s. o.); modus-wahl im editor verworfen -> `tasks/rejected.md`; aktueller stand gemeinsam durchsprechen

## T31 Safari: gefuehrte Installation (nutzer 2026-11-04: "we lost our data on safari")
- [x] ursache: Safari-ITP loescht allen script-speicher (IndexedDB, SW, localStorage) nach 7 tagen ohne besuch; installierte web-apps (home-bildschirm/dock) sind ausgenommen, haben aber eigenen, leeren speicher
- [x] anleitung vor dem onboarding im safari-tab (iOS safari, iOS chrome/firefox/edge, macOS safari), "im browser weiter" erst nach warnung; hinweis-balken fuer schon eingerichtete tab-nutzer (7 tage wegklickbar)
  - done 2026-11-04: `client/app/install-guide.js`, `#install-guide-modal`, `#install-hint-bar`; e2e `install-guide` (mobil); UC-74
- [x] daten aus dem safari-tab in die installierte app mitnehmen (export/import oder QR-kopplung, wie geplanter umzug PWA -> android-app) -> sonst verlieren bestehende tab-nutzer beim installieren alles
  - entschieden 2026-11-04 (nutzer): beide wege (router-relay mit code/QR + verschluesselte datei), alte kopie bleibt gesperrt (nur lesen, hinweis "umgezogen"), identitaet = neue ID + signierter umzug
  - befund: identitaets- (ECDH/ECDSA) und speicher-schluessel sind non-extractable -> privater schluessel kann nicht mit; darum neue schluessel auf dem neuen geraet
  - done (1)+(2b)+(3) 2026-11-04: `client/app/transfer.js` (buendel, datei mit PBKDF2, import beim einrichten), nur im debug-modus bis (4); tests `test/transfer.test.js`, e2e `transfer-file`; UC-75
  - plan: (1) export: alte seite entschluesselt ihre daten (profile, chats, alben, medien, einstellungen, kontakte) zu einem buendel, AES-256-GCM mit zufaelligem schluessel K
  - done (2a) 2026-11-04: `server/transfer-relay.js` (platte statt RAM, einmal, 15 min, `TRANSFER_MAX_MB`), code + QR + link `/transfer#code`; server-test, e2e `transfer-code`
  - plan: (2a) relay: nur chiffrat an den router (`/api/transfer`, einmal abholbar, ~15 min TTL, groessen-limit, danach geloescht); code = transfer-ID + K (kopieren fuer dasselbe geraet, QR fuer ein anderes); K steht nie in einer anfrage (nur im code / URL-fragment)
  - plan: (2b) datei: `.opengrid`-datei, schluessel aus passwort (PBKDF2), import per dateiauswahl; router sieht nichts
  - plan: (3) import beim einrichten ("Daten uebernehmen") und in den einstellungen; neue schluessel + neue peer-ID, daten neu mit eigenem speicher-schluessel abgelegt
  - done (4)+(5) 2026-11-04: `client/app/move.js` (vollmacht beim export, `MOVE_ANNOUNCE`, `renamePeerLocally`, alte kopie gesperrt), pfad c nimmt von unbekannten nur die umzugs-ansage; tests `test/move.test.js` (faelschungen, ablauf, sperre), e2e `transfer-file` (bob zieht mit, alte kopie gesperrt)
  - [x] pfad c haelt nur 24 h -> alte ID stilllegen: altes router-token reist im buendel, neues geraet ruft `POST /api/move` (signierter nachweis, `server/move.js`, tabelle `moved_peers`); danach 410 + nachweis fuer `/api/register` der alten ID (alte kopie sperrt sich, auch nach wochen) und `/api/cache` an die alte ID (absender zieht selbst um)
  - [x] offline-kontakt per e2e (`transfer-offline`: carol per pfad c, dave nach verfallenem pfad c per 410, alte kopie per 410); debug-schranke weg, "Daten mitnehmen" in der installations-anleitung
    - done 2026-11-04: nebenbei `MOVE_ANNOUNCE` ging gar nicht ueber pfad c (nur `CHAT_OPERATION` erlaubt) -> behoben; parallele zustellungen ueberschrieben `pending` -> serialisiert
  - nutzer 2026-11-04: nicht nur safari -> geht zwischen allen geraeten/browsern, texte allgemein
  - plan: (4) umzug: alte kopie signiert "ich bin jetzt <neue ID, neuer schluessel>" mit dem alten ECDSA-schluessel, schickt es E2E an alle kontakte (wie chat-operationen, P2P/pfad C); kontakte pruefen die signatur gegen den bekannten alten schluessel und ziehen chat, freundschaft, match, album-zugriffe auf die neue ID um
  - plan: (5) alte kopie gesperrt: kein senden/empfangen, hinweis-seite, alte zugangsdaten beim router abmelden
  - router sieht: transfer-ID, groesse des chiffrats, zeitpunkt upload/abholung (und damit per timing evtl. "alt -> neu"); nie schluessel, inhalt, kontaktliste. umzugs-nachrichten = normales E2E-chiffrat mit routing-IDs
- [x] einladungslinks: wer im safari-tab per einladung kommt und installiert, startet in der app auf `start_url` (/grid), die einladung ist weg -> link in der anleitung zum kopieren anbieten oder einladung nach dem installieren erneut oeffnen lassen
  - done 2026-11-04: kasten in der anleitung, "ist installiert" kopiert den link, feld "Einladung einfuegen" beim einrichten (`onboardingInviteFragment`); e2e `install-guide`
- [x] nebenbei: `npm run check` prueft jetzt alle server- und client-skripte (`scripts/check-syntax.mjs`); ein syntaxfehler in `main.js` war vorher durchgerutscht

## T32 RAM des Routers (nutzer 2026-11-04: "is it possible to analyse the ram used by the router? its current on 100MB")
- [x] analyse: nackter node 47 MB RSS (40 MB davon das eingeblendete node-programm); router leer 104 MB = 57 MB dateien (node, sqlite) + 33-47 MB eigen (fastify, routen, ~1 MB asset-cache); tfjs/nsfwjs/modelle werden nur ausgeliefert, nicht geladen -> normal
- [x] admin-panel: speicher aufgeteilt (eigen, dateien, JS-heap, puffer) + hinweis, wenn "eigen" ueber >= 6 h stetig > 2 MB/h waechst (`memoryTrend`); tests `test/metrics.test.js`, `test/admin.test.js`, e2e `admin`

## T33 Snap-Editor: mehr Filter (nutzer 2026-11-05, aus dem backlog)
- [x] mehr filter: farbenfroh, warm, kuehl, vintage, matt, traum, s/w, noir, rot (pixel-funktionen, gehen auch ohne `canvas.filter` auf iOS)
- [x] filterleiste mit kleinen vorschaubildern (bildmitte, einmal pro foto), seitlich wischbar, aktiver filter wird mittig gescrollt
  - done 2026-11-09: `SNAP_FILTER_PIXELS`, `filteredSnapCanvas` (snap-editor.js); tests `test/snap-editor.test.js`, e2e `snap-editor-gestures`
- [x] mehr sticker (nutzer 2026-11-09 "jo mach die sticker")
  - done 2026-11-09: sticker-feld mit reitern: info (uhrzeit, datum, wochentag, datum+uhrzeit), zuletzt benutzt, 7 emoji-sets, GIFs (favoriten/zuletzt als bild-sticker, erstes bild eingebrannt, nur mit CORS/proxy, ohne Klipy); e2e `snap-editor-gestures`
  - nicht gemacht: ort-sticker (ohne externe abfrage keine stadt aus dem geohash; nominatim nur auf ausdruecklichen klick, regel 1) -> bei bedarf besprechen; Klipy-sticker-API (keine kopien erlaubt, ein snap ist eine kopie)

## T34 GIFs im Chat (nutzer 2026-11-09, aus dem backlog)
- [x] GIFs senden und empfangen wie bei discord: phase 1 (bibliothek + externe links + lokaler cache + medien-menue + admin-freigabe)
  - done 2026-11-09: `server/gifs.js` (`GIF_SOURCES`, `GIF_LIBRARY_REVIEW`, `/api/gifs`, admin-reiter GIFs), `client/app/gifs.js` (auswahl, verschwommene flaeche + systemdialog, favoriten, zuletzt, cache-index + aufraeumen), sw.js cache `opengrid-gifs`, einstellungen > medien > GIFs; tests `test/gifs.test.js`, `test/server.test.js`, e2e `gifs`; UC-76
  - nutzer 2026-11-09: vorschlaege -> admin gibt frei (`GIF_LIBRARY_REVIEW`, std an), betreiber kann auf "sofort" umstellen
- [x] nutzer 2026-11-09: router-standard `GIF_SOURCES=any` (zustimmung beim nutzer bleibt std aus)
- [x] phase 2: anbieter-suche Klipy (`GIF_PROVIDER=klipy`, `GIF_PROVIDER_KEY`, `GIF_PROVIDER_FILTER`)
  - recherche 2026-11-09 (docs.klipy.com/llms-full.txt): kostenlos (werbefinanziert, werbung optional im partner-panel), testschluessel 100 anfragen/h, "production" fuer unbegrenzt beantragen; pflicht: suchfeld "Search KLIPY"; regeln: anfragen + medien direkt vom client, kein proxy, kein cache, kein mischen mit anderen quellen, reihenfolge nicht aendern -> eigener reiter, kein cache, nie proxy, nicht in die bibliothek; `customer_id`/share-trigger optional -> weggelassen (kein wiedererkennen)
  - done 2026-11-09: tests `test/gifs.test.js`, `test/server.test.js`, e2e `gifs` (klipy gemockt)
- [x] phase 3: proxy `GIF_PROXY` (std aus), `server/gif-proxy.js`: tages-token, DNS-pruefung + feste adresse (kein rebinding), redirects, typ/groesse (`GIF_MAX_MB`); SW cacht proxy-bilder unter der original-URL
- [x] melden von bibliotheks-GIFs (fahne im chat und in der auswahl), ab `GIF_REPORT_HIDE` (3) ausgeblendet, admin-filter gemeldet/ausgeblendet, "behalten"
- [x] nutzer 2026-11-09: discord-link (`media.discordapp.net/...work.gif?ex=...`) ging nicht -> ins eingabefeld eingefuegte GIF-links werden als GIF gesendet; GIFs oeffnen gross wie medien, "Link kopieren" im kontextmenue, in der medien-uebersicht einblendbar; stern unten (eigene links), weil oben der menue-pfeil liegt
- [x] bug (nutzer 2026-11-09): loeschen am laptop kam am handy nicht sofort an -> `deleteChatMessage` (und bearbeiten, reaktionen, snap-status, blockieren) sendete ohne rueckruf, also ohne ACK-pruefung und pfad-C-fallback; bei halbtotem kanal hing es bis zum naechsten chat-sync. jetzt bekommt jede `CHAT_OPERATION` beides (`sendSecurePayload`), test `test/p2p-ack.test.js`
- [x] bug (nutzer 2026-11-09): link-reiter "kein bild oder video" -> der SW laedt fremde GIFs selbst, `fetch` im worker lief gegen dessen CSP (`connect-src 'self'`); jetzt `https:` nur in der CSP von `/sw.js` (test `test/server.test.js`, gegenprobe im browser mit SW: ohne fix fehlschlag, mit fix geladen + gecacht)
- [x] GIFs im vollbild wie bilder (`#gif-viewer`)
- [x] nutzer 2026-11-09: "ausblenden nach mehreren meldungen geht nicht? nutzer nicht manuell meldbar, grund noetig" -> GIFs zaehlen nur verschiedene melder (3); neu: nutzer manuell melden mit pflicht-grund (`client/app/report.js`, chat-menue), ab `USER_REPORT_HIDE` (3) verschiedenen meldern im grid ausgeblendet bis admin sperrt/wiederherstellt; GIF-meldungen mit grund; UC-77, e2e `report-user`
- [x] basis-anbieter entschieden (nutzer 2026-11-10): Klipy als eingebaute implementierung, std aus (`GIF_PROVIDER=off`), eigener schluessel je betreiber (kein projekt-schluessel: oeffentlich, missbrauch traefe alle router); Giphy raus (production kostet), Tenor tot -> `documentation/KLIPY.md` (regeln, umsetzung, sperr-risiken, offene fragen, antragsentwuerfe)
  - [ ] antraege absenden (nutzer): fragen/freigaben an developers@klipy.com (lokaler cache, origin-beschraenkung, werbung auslassen, report-API), production-zugang je betreiber
  - [ ] nach antwort: report-API fuer Klipy-GIFs, ggf. lokaler cache mit vorgaben, `preview`-format fuer vorschaubilder
- [x] GIF-reste (nutzer 2026-11-09 "do gif rest"): pinch-/doppeltipp-/mausrad-zoom im vollbild, mp4-GIFs im SW-cache mit range-antworten (nur CORS/proxy), nacktfilter fuer GIFs (erstes bild, CORS/proxy; nicht pruefbar = unscharf "nicht geprueft"); tests `test/sw-gifs.test.js`, e2e `gifs`
- sticker aus der bibliothek: erledigt ueber GIF-sticker (T33); Klipy-sticker-API bewusst nicht (keine kopien erlaubt)
- erste ideen (vor phase 1):
  - entschieden (nutzer 2026-11-09):
    - quellen: B (anbieter-suche, z. B. giphy) und C (eigene sammlung auf dem router); dazu beliebige GIF-URL einfuegen, die aufgeloest wird, auch wenn nicht von giphy
    - router schraenkt die quellen ein (anbieter, sammlung, beliebige URLs); im offensten modus keine einschraenkung
    - einstellung "GIF-Integration" beim nutzer, standard vom router; vorerst beides aus (router + client)
    - gesendet wird die URL (im E2E-chiffrat), nicht die datei
    - empfaenger ohne aktivierte integration: verschwommene flaeche mit "GIF-Integration aktivieren?" in der mitte -> tippen -> system-dialog zur bestaetigung -> an; bei externen URLs (nicht anbieter/sammlung) dieselbe abfrage
    - gefahr bei fremden URLs (tracking, IP, riesige dateien, kein bild) -> GIF-abruf ueber den router proxen und/oder URLs vor dem abruf pruefen
  - plan (vorschlag, noch nicht bestaetigt):
    - router-config `GIF_SOURCES` = `off` (std) | liste aus `collection`, `provider`, `url` | `any`; `GIF_PROVIDER` (`giphy`) + `GIF_PROVIDER_KEY`; `CLIENT_DEFAULTS.gifs` (std aus); `/api/config` meldet die erlaubten quellen
    - proxy (nur wenn `GIF_PROXY=on`) `GET /api/gif?url=` (peer-token, rate-limit): nur https, nur standard-ports, DNS aufloesen und private/loopback/link-local/IPv6-ULA-adressen sperren (SSRF), redirects hoechstens 3 und jeden neu pruefen, content-type nur `image/gif|webp|png` und `video/mp4`, groesse <= `GIF_MAX_MB` (std 8), timeout, kurzer platten-cache; keine cookies/referer weitergeben
    - client: mit proxy laufen alle GIF-abrufe darueber; ohne proxy direkt (CSP `img-src`/`media-src`/`connect-src` dann fuer https erweitern, nur fuer GIFs) -> dann pruefen die clients die URL vorher selbst (nur https, keine IP-adressen/localhost, endung/content-type, groesse per `Content-Length`)
    - sammlung: dateien unter `data/gifs/` (betreiber), liste per `/api/gifs`, ausgeliefert wie statische assets
    - anbieter-suche: `/api/gif/search?q=` ueber den router (key bleibt beim betreiber); rating je bereich (social `pg`, entdecken nach alterseinstellung)
    - nachricht: neuer operations-typ bzw. `message.gif = { url, source, width, height }`; empfaenger prueft die URL gegen die eigene einstellung + quellen des routers; anzeige als stummes video/bild in schleife, `nudity`-filter wie bei bildern
    - UI: eintrag "GIF" im medien-menue (suche + sammlung + favoriten + "URL einfuegen"); eingefuegte GIF-URL im textfeld wird erkannt
    - einstellungen > chat: "GIF-Integration" (an/aus), "externe GIF-URLs zeigen" (an/aus)
  - entschieden (nutzer 2026-11-09): betreiber kann den proxy abschalten; standard AUS (`GIF_PROXY=off`, "wir sind kein medienserver"); dann laedt der client direkt und der bestaetigungs-dialog sagt, dass der fremde server die IP sieht
  - entschieden (nutzer 2026-11-09): lokaler GIF-cache im browser (IndexedDB, nicht auf dem router): gesendete, empfangene und favorisierte GIFs (auch externe URLs) werden als datei gespeichert
    - favoriten: so lange wie moeglich (kein automatisches loeschen, zaehlen zum "dauerhaften speicher")
    - empfangene/gesendete: standard auch so lange wie moeglich, in den eigenen einstellungen runterdrehbar (z. B. immer / 90 / 30 / 7 tage); aufraeumen wie `cleanupUnusedMedia`
    - einmal geladen -> nie wieder von aussen holen (weniger tracking, geht offline)
  - entschieden (nutzer 2026-11-09): GIF-knopf kommt ins medien-menue des chats (`#chat-media-menu`, neben album/video), kein eigener knopf im eingabefeld
  - entschieden (nutzer 2026-11-09): anbieter nur, wenn kostenlos (Klipy pruefen); kostet er etwas -> kein anbieter, nur externe URLs + sammlung
  - entschieden (nutzer 2026-11-09): GIF-bibliothek auf dem router, abschaltbar (`GIF_LIBRARY=on|off`): externe GIFs lassen sich dort aufnehmen ("zur bibliothek hinzufuegen"), der router listet sie nur (URL + groesse + vorschau-masse, keine dateien, kein proxy) -> alle nutzer des routers koennen darin stoebern; ersetzt bzw. ergaenzt die betreiber-sammlung `data/gifs/`
    - offen: wer darf aufnehmen (jeder / nur admin / mit freigabe im admin-panel), melden + entfernen im admin-panel, rating/nacktfilter, limit je peer, URLs vor dem aufnehmen pruefen (https, keine IPs/localhost, content-type per HEAD vom client)
  - anbieter (recherche 2026-11-09): Tenor faellt weg (oeffentliche API seit 30.06.2026 abgeschaltet, keine neuen keys seit 13.01.2026); kandidaten Giphy (etabliert, key + "Powered by GIPHY", kosten pruefen) und Klipy (aehnliche endpunkte wie Tenor, frei mit werbe-modell -> bedingungen pruefen) -> anbieter als adapter (`GIF_PROVIDER=giphy|klipy`), key beim betreiber
  - last-schaetzung 2026-11-09 (nur GIFs im chat, 1 GIF/min je aktiv chattendem nutzer, kleine renditions ~300 KB, suche ~250 KB mit lazy-load der vorschaubilder): ~0,55 MB ausgehend je GIF -> 100 gleichzeitig ~7 Mbit/s, 1000 ~75 Mbit/s, 10000 ~750 Mbit/s; eingehend je nach cache-trefferquote ~halb so viel; CPU/RAM klein (streamen, nicht puffern); platte: LRU-cache z. B. 1 GB
    - bremsen: nur kleine renditions (mp4/webp, nie original-.gif mit 1-5 MB), vorschaubilder der suche lazy (nur sichtbare), platten-cache, limit je peer/minute, `GIF_MAX_MB`
    - idee: ist P2P offen, schickt der sender die schon geladenen bytes direkt mit; der proxy nur fuer offline-empfaenger und die suche -> spart den groessten teil
  - offen: welcher anbieter (giphy-bedingungen, "Powered by GIPHY", api-key; alternativen pruefen)

## T35 Chat-Sync pruefen, Gruppen + Mehrgeraete planen, Security-Hackathon (nutzer 2026-11-10: "do 1,2,3")
- [x] 1 chat-sync pruefen (backlog "check the chat hist handshake")
  - befunde + grenzen: SPECE "Pruefung des Chat-Syncs"
  - behoben: `CHAT_SYNC_OPERATIONS` in paketen bis 96 KB (vorher bis 50 ops mit bildern in einer DataChannel-nachricht -> scheiterte am kanal-limit, gegenprobe e2e `sync-large`); `sendSecurePayload` prueft `sctp.maxMessageSize`; `resendExpiredCacheMessages` stellt abgelaufene, unbestaetigte nachrichten erneut zu
  - tests: `test/chat-sync.test.js`, e2e `sync-large`
  - fuer 3 (security): ein peer kann im 1:1-chat operationen mit `actorId` = eigene ID einspielen (verlauf-wiederherstellung) -> pruefen
- [x] 2 plan-dokument gruppen + mehrgeraete -> `documentation/GRUPPEN-MEHRGERAETE.md` (gemeinsamer kern "unterhaltung mit mitgliedern", signierte operationen, fan-out, sender keys, medien-schwarm, geraete-bescheinigungen, phasen P0-P5, 8 offene entscheidungen)
  - [x] entscheidungen (nutzer 2026-11-10): 16 mitglieder, nur admins fuegen hinzu, verlauf waehlt der admin, chat & freunde + event (nicht entdecken), wurzel-geraet mit uebertragbarem recht, grid = zuletzt aktives geraet, pfad C gleich buendeln, forward secrecy in P5

## T36 Gruppen + Mehrgeraete (nutzer 2026-11-10, plan `documentation/GRUPPEN-MEHRGERAETE.md`)
- [x] P0 signierte operationen
  - done 2026-11-10: `canonicalJson`/`signOperation`/`verifyOperationSignature` (crypto.client.js), `signOwnOperation` + `operationSignatureAcceptable` (delivery.client.js), pruefung in p2p.client.js; uebergang: unsignierte bzw. ohne gepinnten schluessel noch erlaubt; tests `test/client-crypto.test.js`, `test/chat-sync.test.js`, e2e `sync-large`
  - offen fuer P2: signaturen pflicht in gruppen, service worker prueft mit
- [x] P1 unterhaltungs-modell ohne migration (nutzer 2026-11-10): 1:1 = node-ID des partners, gruppe = `group_<uuid>` an derselben stelle
  - done 2026-11-10: `client/app/conversations.js` (gruppen-register in `keys`, fan-out, zuordnung beim empfang), hook in `sendSecurePayload`, schutz in P2P-aufbau/praesenz/profil/chat-sperre, SW laesst gruppen-nachrichten der seite; tests `test/conversations.test.js`, e2e `groups-core`
  - fuer P2: chat-sync fuer gruppen (heute nur neue operationen), oberflaeche (anlegen, mitglieder, absendernamen), gebuendelter pfad C
- [x] P2 gruppen (mitglieder-ops, admins, 16, absender-schluessel, pfad C gebuendelt, verlauf nach wahl)
  - [x] P2a verwalten + oberflaeche (2026-11-10): signierter `GROUP_STATE` vom admin, `GROUP_LEAVE`, anlegen aus freunden/event-peers, gruppen-info (umbenennen, hinzufuegen, entfernen, admin, verlassen), absendernamen, kopf mit mitgliederzahl, gruppenbild; tests `test/conversations.test.js`, e2e `groups`; UC-78
  - [x] P2b verlauf fuer neue mitglieder (admin waehlt: keiner / letzte 50) + chat-sync fuer gruppen (2026-11-10): `since` + `memberKeys` im signierten zustand, `CHAT_SYNC_*` mit `conversationId`, weitergereichte ops nur signiert vom urheber; tests `test/conversations.test.js`, e2e `groups-history`
  - [x] bugs (nutzer 2026-11-10): kopf-klick im gruppenchat oeffnete ein profil -> gruppen-einstellungen (`openProfileModal`); gruppe ohne nachricht verschwand aus der liste -> `loadChatPeerIds` nimmt gruppen mit auf; e2e `groups`
  - [x] bugs (nutzer 2026-11-10): gruppen-auswahl nur freunde -> auch chat-kontakte aus "Chat & Freunde"; discord-png "laedt nicht" -> link war abgelaufen (`ex`), jetzt eigener hinweis, png/jpg-links werden erkannt
  - [x] nutzer 2026-11-10: profile in gruppen "meshy" teilen (A kennt C nicht, B laedt beide ein, C offline) + "Unbekannt" statt node-ID -> signierte visitenkarten, admin reicht weiter, nachfragen; tests `test/conversations.test.js`, e2e `groups-cards`
  - [x] nutzer 2026-11-10: profile aus der gruppen-uebersicht oeffnen -> mitglieder und absendernamen antippbar (`openGroupMemberProfile`); e2e `groups`
  - [x] P2c absender-schluessel + gebuendelter pfad C (2026-11-10): `GROUP_SENDER_KEY`, rotation bei entfernen, `POST /api/cache { recipientIds }`, signatur pflicht in gruppen; tests `test/conversations.test.js`, `test/server.test.js`, e2e `groups-bundle`
- [x] P3 medien-schwarm (2026-11-10): originale von jedem, der sie hat (eigene geraete, absender-geraete, gruppen-mitglieder), `ORIGINAL_MISSING` -> naechste quelle, hash-pruefung; tests `test/originals.test.js`, e2e `groups-swarm`, `devices`; UC-80
- [x] P4 mehrgeraete
  - ansatz (2026-11-10): jedes geraet behaelt seine node-ID (routing unveraendert), identitaet = node-ID der wurzel, signierte geraeteliste; kontakte mit mehreren geraeten wie eine kleine gruppe
  - [x] P4a geraeteliste + koppeln per code (ohne umzug, ohne ID-umschreiben), `isOwnNode`; tests `test/devices.test.js`, e2e `devices`; UC-79
  - [x] P4b eigene geraete spiegeln (gesendet + empfangen) + sync zwischen eigenen geraeten (2026-11-10): `mirrorOf`, `handleMirroredOperation`, abgleich aller chats; tests `test/devices.test.js`, e2e `devices`
  - [x] P4c kontakte senden an alle geraete einer person, eingehende der identitaet zuordnen (2026-11-10): geraeteliste an kontakte, anker = gepinnter identitaets-schluessel, fan-out, `identityOf`; tests `test/devices.test.js`, e2e `devices`
  - [x] P4e beim koppeln alles uebertragen (gruppen-schluessel, sperren), danach nur chats + gruppen abgleichen; gruppen ueber geraete (mitglied = identitaet) (2026-11-10); e2e `devices`
  - [x] P4d grid nur zuletzt aktives geraet, geraete verwalten (entfernen, recht weitergeben) (2026-11-10): `DEVICE_ACTIVE`, stille anmeldung, `removeOwnDevice`/`grantDeviceRight`; e2e `devices`
- [x] P5 forward secrecy (2026-11-10): P2P mit signierten wegwerf-schluesseln je kanal, pfad C v3 (wegwerf + prekey, 24 h / 7 tage), gruppen-kette je nachricht, kein rueckfall bei FS-faehigen gegenstellen; SW leitet mit ab; tests `test/forward-secrecy.test.js`, e2e `forward-secrecy`; UC-81
- [x] 3 security-hackathon -> `documentation/SECURITY-HACKATHON.md`
  - behoben: S1 fremde `actorId` in operationen (`isOperationFromPeer`), S2 gefaelschte schwarm-profile (grid `keyFp` + `signingKeyFingerprint`), S3 wegmelden mit wegwerf-konten (`USER_REPORT_MIN_AGE_HOURS`, std 24), S4 zu grosse sync-antworten (teil 1)
  - geprueft ok: GIF-proxy (SSRF), router-cache fremder nutzer, umzug, P2P-nutzlasten/XSS, TURN (nur metadaten)
  - [x] S5 behoben mit P5: keine forward secrecy (statisches ECDH fuer P2P + pfad C) -> GRUPPEN-MEHRGERAETE.md entscheidung 8 / P5
  - S12 einschaetzung: keine code-verschleierung (bringt keine sicherheit); echte attestierung nur in der android-app
- [x] nutzer 2026-11-11: neue reiter-leisten ohne wischen (grid-reiter, profil dating/freunde, GIF-auswahl, sticker-reiter) -> `attachTabStripSwipe` wie die einstellungen; grid erst sub-reiter, an den enden haupt-reiter; e2e `tab-swipes`
- [x] nutzer 2026-11-11: app hinter cloudflare tunnel + access (e-mail-login) -> anmeldeseite `*.cloudflareaccess.com` bleibt in der webview, update-pruefung erst nach dem laden mit webview-cookie; apk 0.1.1 (versionCode 2)

## T37 Schutz vor Fake-Profilen und Nacktbild-Jaegern (nutzer 2026-11-11, besprechen)
- [ ] ziel (nutzer): fake-profile bzw. boesartige menschen, die auf nacktbilder aus sind, ausbremsen
  - entschieden (nutzer 2026-11-11, bestaetigt): verifizierung + schutz nur im dating (entdecken); event fraglich; social: kein abgleich mit dem profilbild (dort oft kein eigenes gesicht), wuenschenswert optional eine video-ident-pruefung ohne profilbild-bezug; haken "profilbild verifiziert" fuer nicht attestierte clients prueft der router (dringend)
  - vorhanden: nacktbild-filter beim empfaenger + warnung beim absender (T3), secure snaps (stream), wasserzeichen, chat-richtlinien (zurueckhalten), melden mit grund + ausblenden, FLAG_SECURE in der android-app
  - plan P1/P2 ausgearbeitet 2026-11-19: `documentation/VERIFIZIERUNG.md` (YuNet MIT + SFace Apache-2.0 auf dem router via onnxruntime-node, schritte geradeaus/links/rechts, signierter haken 90 tage, nichts gespeichert)
    - [x] V1 router: modul `verify`, modelle, sitzungen, pruefung, router-schluessel, signierter haken
    - [x] V2 client: ablauf mit frontkamera, zustimmung, upload, haken im profil
    - [x] V3 haken pruefen + zeigen (profil, grid, chat), grid-filter
    - [x] V2b bildfolge statt 3 einzelbilder (nutzer 2026-11-20): live-anleitung im browser (YuNet im worker), router prueft stichprobe im worker-thread, modelle bei leerlauf entladen
    - [x] V4 regel "nur verifizierte duerfen mir schreiben", router-standard `CLIENT_DEFAULTS.chatVerifiedOnly`
    - [x] V4b (nutzer 2026-12-10) router-regel `VERIFY_GRID`: entdecken nur fuer verifizierte (sehen + gesehen werden), router prueft selbst; haken an das vorschaubild gebunden (neues bild = haken weg); e2e `grid-verify-only`
    - [ ] V5 app mit attestierung: pruefung auf dem geraet
  - plan P1 "profilbild verifiziert": live-selfie nur per kamera (kein upload) mit zufaelliger aufgabe (kopf drehen, zwinkern, geste), gesicht + vergleich mit dem profilbild auf dem geraet, selfie wird danach verworfen; haken im profil/grid
    - offen: wer bestaetigt? browser = selbstauskunft (gepfuschter client kann luegen); android-app mit attestierung (ANDROID-APP.md phase 4) = belastbar; router prueft kurz selbst = bricht "server sieht nur chiffrat" (nutzer-entscheidung)
    - offen: modell fuer gesichtsvergleich (lizenz, groesse), kein speichern von gesichtsmerkmalen ueber konten hinweg (DSGVO art. 9)
    - KI-bild-erkennung nur als weiches signal, nicht als tor (unzuverlaessig)
  - plan P2 empfaenger-regeln: "nur verifizierte duerfen mir schreiben / bilder schicken"; router-standard per `CLIENT_DEFAULTS`
  - [x] P3 (2026-11-11): fenster im dating-chat mit "als secure snap senden" als standard (`isDatingChat`, `nudeDatingChoice`); e2e `nudity-filter`
  - plan P3 absender-schutz: erkanntes nacktbild an neue/unverifizierte kontakte oder browser-empfaenger -> deutlichere warnung, standard nur als secure snap (stream, nicht speicherbar, wasserzeichen); hinweis "empfaenger nutzt browser, screenshots moeglich"
  - [x] P4 (2026-11-11): `NEW_ACCOUNT_HOURS`/`NEW_ACCOUNT_DISCOVERY_CONTACTS` (pfad C, art discovery), meldegrund `sextortion` blendet ab der haelfte aus; tests `test/server.test.js`
  - plan P4 router-signale ohne inhalt: viele erstkontakte junger konten drosseln; meldegrund "verlangt nacktbilder / erpressung" mit schnellerem ausblenden
  - [x] P5 (2026-11-20): nach melden mit grund `sextortion` hilfeseite (`openSextortionHelp`, report.js): nicht zahlen/antworten, beweise, anzeige (onlinewache, 110), StopNCII (ab 18) / Take It Down (unter 18), HateAid, Nummer gegen Kummer, TelefonSeelsorge; e2e `report-user`
  - plan P5 hilfe bei erpressung (sextortion): kurze hilfeseite mit anlaufstellen, aus melden heraus erreichbar
- [x] nutzer 2026-11-11: "tippt ..." ueber den P2P-kanal, ausschaltbar -> `CHAT_TYPING` (text/snap/media/idle), gegenseitig, `CLIENT_DEFAULTS.typingIndicator`; e2e `typing`; UC-83
- [x] nutzer 2026-11-11: invite-code einfuegen, QR scannen in der einladen-karte, OpenGrid-QRs in der snap-kamera aufloesen -> `qr-scan.js` (BarcodeDetector, sonst jsQR vom router), einladung/umzug/router-link/fremder router; tests `test/qr-scan.test.js`, e2e `qr-invite`; UC-84
- [x] bug (nutzer 2026-11-11): beim snappen keine bilder aus der galerie -> im browser ok (e2e jetzt ueber den echten galerie-knopf); in der app kam die mehrfachauswahl (ClipData) nicht an -> `pickedUris`, app 0.2.1
- [x] nutzer 2026-11-12: testergebnisse in der jenkins-pipe wie bei femm -> JUnit fuer unit (`Dockerfile.test`, `unit.exit`) und E2E je variante (`scripts/e2e-runner.cjs`, `E2E_RESULTS_DIR`), `junit` im Jenkinsfile; E2E laeuft nach roten tests weiter

## T38 Testrunde App 0.3.0 (nutzer 2026-11-19, aus tasks/backlog.md "bug and features requests")
- bugs (zuerst):
  - [ ] datenverlust in der app nach laengerer pause (nutzer 2026-11-25): alles weg
    - befund: debug-logs 19.11./20.11. haben verschiedene node-IDs -> echte neue identitaet (moeglich: neuinstallation wegen neuem signaturschluessel 0.3.3); WebView hat keinen zeitlichen ablauf, aber eviction bei speichermangel (IndexedDB, nicht localStorage) ist moeglich
    - 2026-11-25 abgesichert: start mit nicht lesbaren daten (DB nicht da, schluessel fehlt bei vorhandenem profil, profil nicht entschluesselbar) zeigt "Daten nicht geladen" statt einrichtung (die haette ueberschrieben), kein neuer schluessel ueber vorhandene daten; node-ID zusaetzlich in IndexedDB (`keys` `node-id`), fehlt sie nur in localStorage -> wiederhergestellt; app 0.3.6 notiert jeden start nativ (hash der node-ID, profil, anzahl nachrichten, persisted) -> nach dem naechsten verlust zeigt das debug-log, was weg war; e2e `storage-guard`
    - naechster schritt: nutzer schickt nach dem naechsten verlust das debug-log ("App events"); backup (profil-export) vorziehen
- [x] backup / profil-export und -import (2026-12-01): "Backup erstellen" (einstellungen -> medien) = umzug in eine passwort-datei mit vollmacht fuer 1 jahr (`BACKUP_DELEGATION_TTL_MS`); einspielen ueber den import beim einrichten ("Backup einspielen oder ..."), danach signierter umzug zu den kontakten, neuere nachrichten per chat-abgleich; letztes backup in `keys` `backup-last`, erinnerung nach 30 tagen hoechstens woechentlich; e2e `backup`
- [x] dateien speichern in der app (2026-12-01, nebenbei gefunden): die WebView konnte blob-downloads nicht (bilder, videos, umzugsdatei kamen nie an) -> `saveFileToDevice` (native.js), in der app bruecke `saveFile` -> system-dialog "Speichern unter" (auch direkt in eine cloud); app 0.3.7
- [x] PIN-sperre + biometrie (2026-12-01): `app-lock.js`, PIN 4-8 ziffern nur als PBKDF2-hash (200k, salt), sperre beim start und nach hintergrund (sofort/1/5/15 min; app meldet `appVisibility`, die WebView merkt es nicht), 5 freie fehlversuche dann 30 s verdoppelnd bis 15 min (ueberlebt neu laden), ausschalten/aendern nur mit PIN; biometrie in der app ueber `BiometricPrompt` (bruecke `biometric`, `FragmentActivity`, androidx.biometric), im browser ueber einen geraete-passkey (WebAuthn, nur lokal); sperrbildschirm mit `data-secure-screen`; reine UI-sperre (daten sind schon geraeteverschluesselt); app 0.3.8; e2e `app-lock`, test `app-lock.test.js`
- [x] app-sperre: neu laden sperrt nicht erneut (nutzer 2026-12-01): entsperrt-merker in `sessionStorage` (ueberlebt neu laden, nicht app schliessen), pause ueber ein neu laden hinweg zaehlt weiter; e2e `app-lock`
- [x] galerie/albenuebersicht (media-modal) laesst sich nicht nach unten wischen zum schliessen (nutzer 2026-12-02, behoben 2026-12-09: `handles` in `attachSwipeToClose`, innerste flaeche uebernimmt die geste; e2e `chat-gestures`): nur der inhaltsbereich reagiert, kopfzeile (titel/x) und der bereich darueber nicht
  - befund: zentrale komponente `attachSwipeToClose` (gestures.js) haengt an einem scroll-container; profil-popup gibt das ganze overlay (`#profile-detail-modal`) -> geht ueberall, media-modal nur `#media-modal-content` -> kopf + rand tot
  - plan: `attachSwipeToClose` bekommt optionale weitere griffflaechen (`handles`), die die geste starten, solange der scroll-container oben steht; media-modal: overlay + kopfzeile; e2e touch-wisch auf kopfzeile + bereich darueber
- [x] bugs (nutzer 2026-12-02):
  - grid zeigte social-profilbild/-name, wenn man die person zuerst aus "chat & freunde" kannte (ein profil-cache je peer) -> `gridProfileOf` (grid.client.js): im entdecken-grid nur entdecken-teil (`discoveryProfile`) oder router-vorschaubild
  - auch das profil-popup aus dem grid (nutzer 2026-12-02): besitzer antwortete nach chat-bereich -> `PROFILE_REQUEST { view: 'grid' }`, antwort mit entdecken-profil + `view: 'grid'` (nicht bei `gridHideFrom` und nicht bei match + freund), empfaenger haelt es getrennt (`state.gridViewProfiles`); e2e `social-profile`
  - vergroessertes profilbild im popup war noch social -> `modalProfileOf` (chat.js); dazu (nutzer): antwort nach dem modus der anfrage -> ansichts-anfragen tragen `view` ('discovery'|'social'), ohne chat gilt dieser modus statt des eigenen aktiven (fremde bekamen das social-profil, wenn man selbst in "chat & freunde" war); kontakte aus "grid & event" nie social; bildzugriff (`canPeerAccessImage`) passend; e2e `social-profile` (fremder dave)
  - app stuerzte bei "standort verwenden" ohne standort-recht ab (WebView-geolocation nach rechte-dialog, wie beim mikrofon) -> nativer standort `NativeLocation.kt`, bruecke `location` (nur lat/lon an die PWA, die sofort die zelle bildet); app 0.3.9
  - bildbetrachter/alben: bild sprang beim blaettern ohne volle animation -> ausstehender render-frame setzte die spur ohne uebergang ans ziel, fester timer tauschte vor dem ende; jetzt frame abbrechen + `transitionend`, bildtausch waehrend der animation erst danach; nutzer: tritt bei unsauberem wischen auf -> `pointercancel` lief wie loslassen (koordinaten oft 0 = weiter wisch), jetzt eigener handler ohne blaettern; zweiter finger laesst die spur zurueckgleiten
- [x] medien im hintergrund vorladen (nutzer 2026-12-01): `prefetch.js`, originale + albumbilder vom absender holen, sobald er online ist (presence -> verbinden, neue nachricht -> gleich), auch im app-kern; alben nur verschluesselt, ohne schluessel (zaehlt keine ansicht), alben mit limit nicht; schalter einstellungen -> medien (`media-prefetch`, `CLIENT_DEFAULTS.mediaPrefetch`), nicht im datensparmodus; e2e `media-prefetch`
- [x] backup/umzug einspielen verwirft den verifizierungs-haken (nutzer 2026-12-01): `myProfile.verification` weg, hinweis einmal nach dem start (`keys` `verify-redo`); e2e `backup`
- [x] android-build-image ohne apt-get (2026-12-01: ubuntu-spiegel nicht erreichbar -> image-build und damit APK-stufe scheiterten); entpacken mit `jar` aus dem JDK
  - [x] sprachnachrichten lassen die APK abstuerzen (2026-11-20, app 0.3.5: ursache WebView-mikrofon, siehe unten; jetzt nimmt die app selbst auf: `VoiceRecorder.kt`, bruecke `recordAudio` start/split/stop/cancel, opus/ogg ab android 10; e2e `voice-native`; geraetetest offen)
    - 2026-11-19 (app 0.3.1): renderer-absturz/-ende reisst nicht mehr die ganze app mit (`onRenderProcessGone` in oberflaeche + kern, neustart); letzter ausfall im debug-log (`CrashLog`); eigentliche ursache offen -> logcat vom nutzer
    - 2026-11-20 log vom nutzer (app 0.3.2): `WebView renderer gone (core, killed for memory)`, oberflaeche startete im selben moment neu -> kein absturz im code, android beendet den gemeinsamen renderer-prozess (alle WebViews einer app teilen ihn) wegen speicher. was davor lief, war weg (debug-log nur im speicher) -> spur in localStorage (`noteBreadcrumb`, schritte bei aufnahme/senden/abspielen + js-heap), kommt beim naechsten start ins debug-log. naechster schritt: nutzer schickt log nach erneutem ausfall
    - 2026-11-20 nutzer: passiert nur in der app, beim ersten aufnehmen: mikrofon-recht wird abgefragt, danach absturz + neustart, aufgenommen wird nichts -> app 0.3.4 schreibt eine native spur (lebenszyklus, rechte-dialog + ergebnis, trim-memory, renderer-prioritaet und freier speicher beim ausfall) ins debug-log; naechster schritt: nutzer schickt log nach dem naechsten ausfall
    - 2026-11-20 log app 0.3.4: 1949/7623 MB frei, renderer-prioritaet 2 (wichtig), kein rechte-dialog (recht war schon da), kein voice-schritt -> renderer stirbt waehrend getUserMedia(audio) in der WebView, kern + oberflaeche gleichzeitig (gemeinsamer renderer). kein speichermangel -> vermutlich WebView-fehler beim mikrofon (Chrome 157 / Android 16). naechster schritt: logcat vom nutzer; falls bestaetigt: native aufnahme in der app (Kotlin MediaRecorder, Opus/OGG ab Android 10) statt getUserMedia
    - 2026-11-20 zweites log: rechte-dialog -> erteilt -> 1 s spaeter renderer weg (ui + kern), wieder genug speicher; dazu ein ausfall ohne dialog -> bestaetigt: mikrofon in der WebView. loesung: native aufnahme (s. o.); lokale verschriftlichung faellt in der app weg
  - [x] offline ist die APK buggy, neu laden geht nicht (webapp + APK zeigen offline keine daten) (2026-11-20 nutzer: mit 0.3.5 ist offline alles da; offline-modus ab N nachrichten verworfen, tasks/rejected.md)
    - 2026-11-19: browser offline neu laden ok (chats nach 0,5 s); robuster gemacht: router-konfig beim start mit zeitlimit (5 s) + gespeicherte konfig bei ungueltiger antwort; APK 0.3.2: statt der webview-fehlerseite eigene ansicht "erneut versuchen", laedt bei netz selbst neu. offen: was genau der nutzer offline sieht (leer? anmeldeseite? fehlerseite?)
  - [x] multi-device: bei chatpartnern erscheint man doppelt (2026-11-19: liste wurde nur vom unterzeichnenden geraet angenommen, nicht weitergereicht -> jedes geraet darf weiterreichen; doppel-chats werden zusammengelegt, auch vom SW angelegte; e2e `devices-merge`)
  - [x] original des profilbilds wird nicht geladen bzw. im viewer nicht gezeigt (2026-11-19: grosse fassung > eine DataChannel-nachricht, versand scheiterte still -> grosse P2P-nachrichten in stuecken, `PAYLOAD_PART`; e2e `profile-picture` mit realistischem bild)
  - [x] kamera zeigt in der APK ~2 s ein graues bild, bevor das bild kommt (2026-11-19: android-webview zeigt bis zum ersten bild ein graues poster -> leeres `poster` an allen videos)
  - [x] einstellung "vorschau" im android-benachrichtigungscenter greift nicht sofort (2026-11-19: der kern zeigt die benachrichtigungen und hatte den alten wert im speicher -> liest kompakt + arten bei aenderungen neu; e2e `core-ui`)
  - [x] neben der web-version auch die APK-version anzeigen (2026-11-19, menue: "OpenGrid <version> · App 0.3.1")
- [x] aus der benachrichtigung antworten (2026-11-20, app 0.3.4): aktion "Antworten" mit eingabefeld (nur mit vorschau, nicht in gruppen) -> `ReplyService` (kurzer vordergrund-dienst) -> `CoreHost.queueReply` wartet auf den kern -> ereignis `notificationReply` -> `handleNotificationReply` sendet wie eine normale nachricht -> `replyResult`; benachrichtigung weg bzw. "nicht gesendet"; wiederholung nach kern-neustart nicht doppelt (erledigte ids in localStorage); e2e `notification-reply`, unit `android-app`; geraetetest offen
- [x] C spracherkennung fuer sprachnachrichten (2026-11-20, nutzer: whisper, auf antippen): `stt.js` + modul-worker `stt-worker.js` (transformers.js 4.3.2, onnxruntime-web asyncify, onnx-community/whisper-base q8 ~77 MB), alles vom router (`server/stt-model.js`, docker-stufe `whisper` mit pruefsummen, `STT_MODEL`), kein jsDelivr/huggingface; text nur lokal (`localTranscript`); echt getestet in chromium (deutscher satz, ~15 s inkl. laden, keine fremden anfragen); e2e `stt`, unit `stt-model`; offen: geraetetest (speicher in der app-WebView), ein modell fuer alle sprachen statt je sprache
- features (danach, siehe backlog; offline-modus verworfen 2026-11-20, snap-videos spaeter): modelle erst bei bedarf laden (stt erledigt), profil-export/-import, PIN-sperre + biometrie (APK), snap-videos, sticker (nicht speicherbar, favoriten, ohne blase, transparenz, FSK-18, ausschneiden)

## T39 Sticker (nutzer 2026-11-20, aus backlog "sticker integration")
- entschieden (nutzer): eigene + favoriten + pakete vom router; ausschneiden automatisch (U2-Net-p) + von hand nachbessern; FSK 18 = unscharf bis antippen, unsichtbar fuer unter 18, nur in dating-chats sendbar
- [x] S1 sticker-nachricht (2026-11-20): `sticker { data (png/webp <= 60k zeichen, <= 512 px), sha256, w, h, adult? }`, ohne sprechblase (`chat-bubble-sticker`), auf canvas (nicht speicherbar, kein betrachter), antippen = gross + favorisieren; eigene/favoriten verschluesselt in `media` (`sticker_<id>`), listen in `keys`; auswahl ueber medien -> sticker (reiter favoriten/eigene); e2e `stickers`
- [x] S4 FSK 18 (2026-11-20): `adult` nur in dating-chats und nicht an kontakte unter 18 (profil-alter); empfaenger: unscharf bis antippen, unter 18 (altersnachweis oder eigenes profil) ausgeblendet; auch in der auswahl nicht gezeigt
- [x] S2 sticker selbst machen (2026-11-20): "Neu" unter "Eigene" -> bild waehlen -> automatisch freistellen (U2-Net-p, Apache-2.0, 4,6 MB, docker-stufe `sticker-models`, `server/stickers.js`, worker `sticker-worker.js`, erst bei bedarf vom router) -> radieren/zurueckholen mit pinselgroesse -> 18+ (nicht fuer unter 18) -> zuschneiden aufs motiv -> "Eigene"; echt getestet in chromium (portraet: gesicht bleibt, ecken weg, ~4 s inkl. laden); e2e `stickers`
- [x] S3 pakete vom router (2026-11-20): admin-panel reiter "Sticker" (name, bilder, paket ab 18; das panel verkleinert auf 512 px webp), SQLite `sticker_packs`/`sticker_items`, `/api/stickers` + `/api/stickers/:pack` (data-urls), `/api/config stickers.packs`; app-reiter "Pakete" (18+-pakete fuer unter 18 ausgeblendet); tests `admin.test.js`, e2e `stickers`, `admin`
- [x] S5 verweis statt bild (2026-11-21, nutzer: performance): nachricht traegt `ref` (`u`/`r` + hash des ausstellers bzw. routers + hochzaehlende nummer bzw. paket.stelle) + `sha256`; empfaenger holt das bild einmal (`STICKER_REQUEST`/`STICKER_RESPONSE` beim absender, paket-sticker vom router), prueft die pruefsumme und behaelt es (`media` `sticker_<id>`, liste `stickers-seen`, hoechstens 500); aeltere nachrichten mit bild gehen weiter; e2e `stickers`
- offen: 18+ je einzelnem sticker im paket (jetzt nur je paket), sticker aus der kamera statt nur aus der galerie

## T40 Ankunftsbestaetigung (nutzer 2026-11-30)
- [x] kein lesen, kein ping: angekommen = P2P-ACK des empfaengers (`CHAT_OPERATION_ACK` -> `markMessageDelivered`) oder abgeholt aus dem zwischenspeicher (router-quittung `delivery_receipts` beim `DELETE /api/cache/:msgId`, absender fragt `POST /api/cache/status` -> delivered/queued/gone); anzeige an eigenen nachrichten: uhr (wartet), haken (gesendet), doppelhaken (angekommen); e2e `delivery-receipts`, test `server.test.js`
- [x] TTL abgelaufen: vorher wurde jede unbestaetigte nachricht nach ablauf neu gesendet (abgeholt oder nicht, der empfaenger verwarf doppel); jetzt fragt `resendExpiredCacheMessages` zuerst den router -> abgeholte gelten als angekommen, nur verfallene (`gone` ohne quittung) gehen neu raus
- [x] (nutzer 2026-11-30) doppelhaken "angekommen" nicht blau (ist kein lesen) -> grau; blau nur fuer "gelesen" = lesebestaetigung aus dem vorhandenen `CHAT_FOCUS`-ping (chat beim anderen offen -> angekommene nachrichten gelesen, ankommende bei offenem chat sofort); gegenseitig und abschaltbar (`keys` `read-receipts`, `CLIENT_DEFAULTS.readReceipts`, aus = `read: false` im ping und keine anzeige); e2e `delivery-receipts`

## T41 Senden-Fenster schliesst zu spaet (nutzer 2026-12-01)
- [x] (2026-12-01) beim senden von snaps (evtl. auch videos, bildern) braucht das fenster eine weile, bis es zugeht -> gui soll sofort schliessen, das warten zeigen die haken (uhr / haken / doppelhaken)
  - befund (code): `sendSnapDraft` macht vor `closeSnapModal()` noch die nacktbild-pruefung (`confirmNudeSend`, modell ggf. erst laden), das kodieren mit wasserzeichen (`encodeSnapDraft`, bis zu 12 versuche) und ggf. das original (`createOriginalImage`); `sendVideoFile` kodiert das ganze video als data-url + sha256 vor dem senden
  - umgesetzt 2026-12-01: `sendInBackground` (chat.js) mit platzhalter + uhr (`state.preparingSends`); snap-kamera (`sendSnapDraft`), mehrfachauswahl (`sendPickedReview`, jetzt mit festem ziel statt aktivem chat) und videos (`sendVideoFile`) schliessen sofort; nacktbild-warnung danach, abbrechen = "Nicht gesendet"; fehler = "Senden hat nicht geklappt"; e2e `send-background`. offen: "nicht gesendet" mit erneut-senden-knopf an der nachricht
  - plan: bild/entwurf sofort flach machen und fenster schliessen; nachricht gleich als "wartet" (uhr) in den chat; pruefen/kodieren/senden danach im hintergrund; nacktbild-warnung (nur wenn etwas erkannt wird) als eigener dialog danach (abbrechen = nachricht wieder weg, nichts gesendet); fehler -> nachricht mit "nicht gesendet" + erneut senden


## T42 Profil-Schema: naechste Ausbaustufe (nutzer 2026-12-09)
- entschieden (nutzer 2026-12-09): alle vier bausteine (feld-IDs + editor, neue typen + optionen, sichtbarkeit je feld, bedingt + vererbung); reihenfolge: wisch-bug -> T42 -> google wallet (dabei anti-cheat weiterentwickeln)
- stand vorher: schema als JSON in `PROFILE_SCHEMA` / `PROFILE_SCHEMAS` (compose.yaml), typen `string`, `number`, `select`, `multiselect`, `description`, `tag`; profildaten haengen am `key` (stabil); nur der "nur zeigen fuer"-code (audience.js, client + server) nutzt feldnummer (index) + options-bitmaske nach position + 8-bit-fingerabdruck des ganzen schemas -> jede aenderung am schema macht alle regeln wertlos
- [x] P1 stabile IDs (2026-12-09): feld `id` (1-127) und options-`id` (optionen auch als `{ id, value, label }`); fehlen sie (alte schemas), id = position + 1 wie bisher; audience-code v2: kopf = feld-id, bits = options-id, kein schema-fingerabdruck mehr (unbekanntes feld/option -> eintrag ignoriert), v1 wird weiter gelesen; server `audience.js` (AUDIENCE_MINIMUM) gleich; tests client + server
- [x] P2 schema-editor im admin-panel (2026-12-09, reiter "Profil", live-einstellung `PROFILE_SCHEMAS`, `server/profile-schema.js`; json-ansicht fuer fortgeschrittene): schemas in der router-DB (env = startwert), live an die clients (`/api/config` `profileSchemas`), je modus felder anlegen/sortieren/loeschen, label + optionen de/en, typ; IDs vergibt der editor (nie wiederverwenden); vorschau des formulars; pruefung wie `validateProfileSchema` auf dem server
- [x] P3 neue typen + optionen (2026-12-09; "nur zeigen fuer" bleibt bei `age`-zahl + auswahlen, datum/mass dort spaeter falls gewuenscht; einheiten nur cm/kg umgerechnet): `boolean`, `range` (von-bis, z. B. gesuchtes alter), `date` (geburtsdatum bleibt lokal, raus geht nur das alter), `measure` (zahl + einheit, anzeige cm/ft bzw. kg/lb je sprache); optionen `required`, `min`/`max`/`maxLength`, `hint`, `section` (abschnitt-ueberschrift), `filterable` (grid-filter), `placeholder`
- [x] P4 sichtbarkeit je feld (2026-12-09; freund > match > fremd; antworten mit eingeschraenkten feldern sind an den peer gebunden; fix nebenbei: entdecken-profil fuer match+freund schickte rohwerte, jetzt auch datum -> alter): schema-standard `visibility` 'all' | 'matches' | 'friends', nutzer kann je feld enger stellen (ersetzt/erweitert `privateFields`); durchgesetzt in `buildProfilePayload` beim besitzer
- [x] P5 bedingte felder (2026-12-09; verkettung ok, kreise abgelehnt, editor: "nur wenn ..."): `showIf { field, in: [...] }` (bzw. `equals` fuer boolean); formular blendet aus, nicht sichtbare felder gehen nicht raus
- [x] P6 vererbung (2026-12-09; `extends` auch auf andere modi, override nur per JSON-ansicht im editor): `PROFILE_SCHEMAS` kann `base` + je modus `{ extends: 'base', add: [...], hide: [ids], override: {...} }`; der router loest es zu fertigen listen je modus auf (clients unveraendert), editor zeigt basis + zusaetze
- [x] dating-schema ausgebaut (2026-12-09, nutzer: struktur + masse, safer sex & gesundheit, lifestyle, nsfw-bilder, dazu hobbys/interessen, kommunikationsstil, kinder, filme/serien/anime, sport, ziele, musik): `server/default-profile-schema.js`, alte IDs 1-10 fest; 2026-12-10 hobbys (`hobbies`, id 34) von interessen (themen, id 28) getrennt, verschobene options-IDs bleiben gesperrt
- je phase: tests (unit + e2e `profile-schema`), SPECE/README/USE-CASE, ein changy
