# Changelog

Pro Build (= Commit) die Aenderungen, neueste oben. Im Debug-Modus im Menue unter "Changelog" sichtbar.

## Build 414 · 2026-12-10
- Neue Router-Einstellung: Entdecken nur für verifizierte Profile. Wer sein Profilbild nicht verifiziert hat, sieht statt des Grids einen Hinweis mit Knopf zum Verifizieren und wird anderen nicht gezeigt
- Ein neues Profilbild hebt den Verifiziert-Haken jetzt auch auf dem Router auf

## Build 413 · 2026-12-10 · `6b9eb6d`
- Behoben: Das Dating-Profil (Entdecken) zeigte nur die alten 10 Felder, weil die Docker-Konfiguration ein altes Schema fest vorgab; jetzt gilt das neue Standard-Schema mit allen Abschnitten

## Build 412 · 2026-12-10 · `c4cd310`
- Dating-Profil: Hobbys und Interessen sind jetzt getrennt (Hobbys = was du machst, Interessen = Themen), beide mit mehr Auswahl

## Build 411 · 2026-12-10 · `c73c15f`
- Admin-Panel: Ist ein eigenes Profil-Schema gespeichert, zeigt der Editor Felder, die im neuen Standard dazugekommen sind, und übernimmt sie auf Knopfdruck (eigene Felder bleiben)
- Behoben: Wallet-Nachweis aus der Android-App wurde abgelehnt, wenn der Signatur-Hash der App bestimmte Zeichen enthielt
- Wallet-Testseite zeigt bei Ablehnung, gegen welche Herkünfte geprüft wurde

## Build 409 · 2026-12-09 · `393419e`
- Android-App 0.4.0: Altersnachweis aus der Wallet (EU-Wallet, Google Wallet/Sparkasse) funktioniert jetzt auch in der App, über den Wallet-Dialog von Android

## Build 408 · 2026-12-09 · `ea55353`
- Altersnachweis über Google Wallet vorbereitet (z. B. Sparkasse): signierte Anfragen und verschlüsselte Antworten, die Zertifikatsanfrage für Google entsteht im Admin-Panel, der Schlüssel bleibt verschlüsselt auf dem Router
- Die Wallet-Testseite fragt jetzt auch Google-Ausweise ab

## Build 407 · 2026-12-09 · `e9930bf`
- Dating-Profil deutlich ausgebaut, in Abschnitten: Pronomen, Geschlecht, gesuchtes Alter, Treffen, Ziele, Kinder, Kommunikationsstil, NSFW-Bilder, Safer Sex & Gesundheit (HIV-Status, letzter Test, Impfungen; standardmäßig nur für Matches sichtbar), Lifestyle (Rauchen, Alkohol, Sprachen, Haustiere), Hobbys & Interessen, Musik, Filme/Serien/Anime, Sport
- Größe und Gewicht werden auf Englisch in ft/in und lb angezeigt; bestehende Angaben bleiben erhalten

## Build 406 · 2026-12-09 · `7392513`
- Admin-Panel: Profilfelder lassen sich als gemeinsame Basis pflegen; Modi erben sie, blenden einzelne Felder aus und ergänzen eigene

## Build 405 · 2026-12-09 · `29a3657`
- Profilfelder können vom Betreiber an eine Bedingung geknüpft werden (z. B. „Wie oft?“ nur bei „Raucher: Ja“); ausgeblendete Angaben sind keine Pflicht und gehen nicht raus

## Build 404 · 2026-12-09 · `ef659e5`
- Im Profil lässt sich jetzt je Angabe wählen, wer sie sieht: alle, nur Matches oder nur Freunde. Betreiber können für ein Feld eine strengere Grundeinstellung vorgeben, die sich nicht lockern lässt
- Behoben: zwei Unit-Tests liefen seit Build 403 nicht mehr durch

## Build 403 · 2026-12-09 · `0eaa066`
- Profilfelder können jetzt auch Ja/Nein, Von–bis, ein Datum (andere sehen nur das Alter, nie das Datum) und Maße mit Einheit sein (Größe auf Englisch in ft/in, Gewicht in lb)
- Betreiber können Felder als Pflicht markieren, Grenzen und eine Höchstlänge setzen, Hinweise, Abschnitte und Platzhalter anzeigen und Felder aus dem Grid-Filter nehmen

## Build 402 · 2026-12-09 · `d3f5e39`
- Admin-Panel: neuer Reiter „Profil“ zum Bearbeiten der Profilfelder je Modus (Felder anlegen, sortieren, entfernen, Anzeigenamen auf Deutsch und Englisch, Auswahl-Optionen, Pflichtfeld, Vorschau); Änderungen gelten sofort für alle, ohne Neustart

## Build 401 · 2026-12-09 · `ee4792d`
- „Nur zeigen für“ übersteht jetzt Änderungen am Profil-Schema des Betreibers (neue oder umsortierte Felder und Optionen); vorher wurden alle Regeln bei jeder Änderung wirkungslos. Optionen können übersetzte Anzeigenamen haben

## Build 399 · 2026-12-09 · `4b3ca7a`
- Behoben: Galerie und Albenübersicht ließen sich nur über die Bilder nach unten wegwischen; jetzt auch über die Kopfzeile und den Bereich darüber

## Build 397 · 2026-12-02 · `a139595`
- Behoben: das vergrößerte Profilbild im Grid-Popup war noch das Social-Profilbild
- Behoben: wer gerade in „Chat & Freunde“ war, zeigte Fremden im Grid sein Social-Profil; das Profil richtet sich jetzt nach dem Modus dessen, der es ansieht

## Build 396 · 2026-12-02 · `5291551`
- Behoben: auch das Profil-Popup aus dem Grid zeigte bei Kontakten aus „Chat & Freunde“ deren Social-Profil; jetzt das Entdecken-Profil (außer, sie verstecken sich im Grid vor dir)

## Build 391 · 2026-12-02 · `5a7b7fb`
- Behoben: im Grid erschien das Social-Profilbild (und der Social-Name), wenn man die Person zuerst aus „Chat & Freunde“ kannte; jetzt immer das Entdecken-Profil
- Behoben (Android-App 0.3.9): „Standort verwenden“ ließ die App abstürzen, wenn sie noch kein Standort-Recht hatte; die App fragt den Standort jetzt selbst ab
- Behoben: beim Blättern in Alben und im Bildbetrachter sprang das Bild manchmal ohne vollständige Animation zum nächsten (vor allem bei schnellem oder unsauberem Wischen; eine abgebrochene Wischgeste blättert jetzt nicht mehr)

## Build 390 · 2026-12-01 · `19256db`
- Medien im Hintergrund: Videos, Bilder in voller Qualität und geteilte Alben holt dein Gerät direkt vom Absender, sobald er online ist, auch in der Android-App im Hintergrund; so sind sie schon da, wenn du den Chat öffnest (abschaltbar unter Einstellungen → Medien)
- Behoben: nach dem Neuladen musste die App-Sperre erneut entsperrt werden

## Build 389 · 2026-12-01 · `be14992`
- App-Sperre: unter Einstellungen → Privatsphäre mit PIN sperren, auf Wunsch mit Fingerabdruck/Gesicht entsperren; sperrt beim Öffnen und nach einer wählbaren Zeit im Hintergrund, nach mehreren falschen PINs wird es langsamer (Android-App 0.3.8)
- Nach dem Einspielen eines Backups oder einem Umzug muss das Profilbild neu verifiziert werden

## Build 388 · 2026-12-01 · `7b55d58`
- Backup: unter Einstellungen → Medien „Backup erstellen“ sichert alle Daten als Datei mit Passwort; nach einem Datenverlust beim Einrichten „Backup einspielen“, deine Kontakte erkennen dich weiter, neuere Nachrichten kommen von ihnen nach. Erinnerung, wenn das letzte Backup über 30 Tage alt ist
- Behoben (Android-App 0.3.7): Bilder, Videos und Umzugsdateien ließen sich in der App nicht speichern; jetzt öffnet sich „Speichern unter“

## Build 387 · 2026-12-01 · `1ca1360`
- Senden ohne Warten: Snap-Kamera, Bildauswahl und Videos schließen sofort; bis die Nachricht fertig vorbereitet ist, steht sie mit einer Uhr im Chat, danach zeigen die Haken den Stand
- Behoben: bei mehreren Bildern aus der Galerie konnten sie im falschen Chat landen, wenn man währenddessen den Chat wechselte

## Build 385 · 2026-11-30 · `9c59f9d`
- Der Doppelhaken „angekommen“ ist jetzt grau; blau heißt „gelesen“: öffnet der andere den Chat, sind deine angekommenen Nachrichten gelesen. Lesebestätigungen lassen sich in den Chat-Einstellungen ausschalten (dann sendest und siehst du keine)

## Build 384 · 2026-11-30 · `4489e77`
- Ankunftsbestätigung: an deinen Nachrichten zeigt eine Uhr „wartet“, ein Haken „gesendet“ und ein Doppelhaken „angekommen“; angekommen heißt, das Gerät des anderen hat sie angenommen (direkt oder aus dem Zwischenspeicher abgeholt), nicht gelesen
- Nach Ablauf im Zwischenspeicher wird nur noch neu gesendet, was wirklich nicht abgeholt wurde

## Build 383 · 2026-11-25 · `12d66cd`
- Schutz vor Datenverlust: kann die App deine Daten beim Start gerade nicht lesen, richtet sie sich nicht mehr neu ein (das hätte überschrieben), sondern bietet „Neu laden“ an; die Geräte-ID ist doppelt gesichert und wird wiederhergestellt, wenn sie fehlt
- Android-App 0.3.6: merkt sich bei jedem Start den Speicherstand (ohne Inhalte), damit sich ein Datenverlust im Debug-Log nachvollziehen lässt

## Build 382 · 2026-11-21 · `298294e`
- Sticker schneller: die Nachricht trägt nur noch einen Verweis; das Bild holt dein Gerät beim ersten Mal einmal (vom Absender bzw. Paket-Sticker vom Server) und behält es, danach ist derselbe Sticker sofort da

## Build 381 · 2026-11-20 · `1f93bef`
- Sticker-Pakete vom Server: Betreiber laden im Admin-Panel unter „Sticker“ Pakete hoch (auch als „ab 18“), in der App stehen sie unter Sticker → Pakete

## Build 380 · 2026-11-20 · `a1f1668`
- Sticker selbst machen: unter Sticker → Eigene → „Neu“ ein Bild wählen; das Motiv wird automatisch freigestellt (auf deinem Gerät), mit dem Finger radierst oder holst du Teile zurück; auf Wunsch als Sticker ab 18

## Build 379 · 2026-11-20 · `a66c985`
- Sticker: im Chat über Medien → Sticker senden; sie stehen ohne Sprechblase im Chat, mit Transparenz und lassen sich nicht speichern, aber antippen und favorisieren. Sticker ab 18 sind unscharf bis zum Antippen, nur in Dating-Chats erlaubt und für unter 18 unsichtbar. Selbst machen und Pakete folgen

## Build 378 · 2026-11-20 · `6485862`
- Sprachnachrichten als Text: unter jeder Sprachnachricht "Text" antippen, dann schreibt dein Gerät sie mit (Whisper). Das Audio verlässt dein Gerät nicht; die Spracherkennung (ca. 77 MB) kommt beim ersten Mal von deinem Server, nicht von fremden Diensten. Der Text bleibt nur bei dir

## Build 375 · 2026-11-20 · `4220a33`
- Behoben (Android-App 0.3.5): Sprachnachrichten ließen die App abstürzen; der Mikrofon-Zugriff der eingebauten WebView beendete sie. Jetzt nimmt die App selbst auf, gleiches Format und gleiche Länge wie bisher

## Build 374 · 2026-11-20 · `0bc4631`
- Fehlersuche Sprachnachrichten: zusätzlicher Schritt im Debug-Log direkt vor dem Zugriff aufs Mikrofon

## Build 373 · 2026-11-20 · `9d52a96`
- Android-App 0.3.4: auf Nachrichten direkt aus der Benachrichtigung antworten ("Antworten"), ohne die App zu öffnen; geht etwas schief, zeigt die Benachrichtigung "Antwort nicht gesendet"
- Android-App 0.3.4, Fehlersuche: nach einem Ausfall stehen im Debug-Log auch die Schritte der App (Rechte-Abfrage, Pausieren, Speicherstand)

## Build 372 · 2026-11-20 · `3fa69f6`
- Hilfe bei Erpressung mit Nacktbildern: wer mit diesem Grund meldet, sieht danach, was jetzt hilft (nicht zahlen, Beweise sichern, Anzeige), wie sich Bilder entfernen lassen (StopNCII, Take It Down) und wo es Beratung gibt

## Build 371 · 2026-11-20 · `7238d93`
- Fehlersuche Sprachnachrichten in der App: beendet Android die App wegen Speicher, steht beim nächsten Start im Debug-Log, was davor passierte (Aufnehmen, Senden, Abspielen, Speicherverbrauch; keine Inhalte)

## Build 370 · 2026-11-20 · `c9b53b1`
- Die ersten Karten im Grid laden ihr Profilbild gleich in groß nach und sind dadurch von Anfang an scharf (nicht im Datensparmodus)

## Build 369 · 2026-11-20 · `5f6254d`
- Profilbilder scharf: hast du das Profilbild von jemandem einmal groß angesehen, zeigen Grid-Karte und Profil danach diese Fassung statt des kleinen, verpixelten Vorschaubilds

## Build 368 · 2026-11-20 · `fd750ad`
- Behoben: Build 367 lief wegen eines fehlenden Eintrags im App-Zustand nicht durch die Tests (kein Einfluss auf die App)

## Build 367 · 2026-11-20 · `2b2768d`
- Profilbild verifizieren neu: statt drei Fotos mit Countdown erkennt die App dein Gesicht live und führt dich ("näher ran", "weiter nach links", "gut so, halten"); aufgenommen wird automatisch, sobald die Haltung passt
- Server: prüft nur noch eine zufällige Stichprobe der Aufnahmen, rechnet in einem eigenen Thread (bleibt währenddessen voll ansprechbar) und gibt den Speicher nach 5 Minuten ohne Prüfung wieder frei

## Build 366 · 2026-11-20 · `7aee861`
- Betreiber können "Nur verifizierte Profile dürfen mir schreiben" per `CLIENT_DEFAULTS.chatVerifiedOnly` für alle ohne eigene Wahl vorgeben

## Build 365 · 2026-11-20 · `4900366`
- Neue Chat-Regel im Dating: "Nur verifizierte Profile dürfen mir schreiben". Nachrichten von anderen werden zurückgehalten, bis ihr Profilbild verifiziert ist oder ihr ein Match habt; wer nicht verifiziert ist, sieht vorher einen Hinweis

## Build 364 · 2026-11-20 · `b08d206`
- Haken "Profilbild verifiziert" bei anderen: im Profil, im Chat-Kopf und auf der Grid-Karte (Entdecken); neuer Filter "Nur verifizierte Profile". Der Haken wird mit dem Schlüssel des Servers geprüft und gilt nur für das geprüfte Profilbild

## Build 363 · 2026-11-20 · `8f12e18`
- Android-App 0.3.3: neue App-Versionen landen nach dem Bauen automatisch auf dem Server, die App zeigt das Update dann selbst an (einmalig neu installieren, weil sich der Signaturschluessel geaendert hat)

## Build 362 · 2026-11-20 · `d88963d`
- Admin-Panel: Profilbild-Verifizierung live ein- und ausschalten, dazu Mindest-Ähnlichkeit und Gültigkeit des Hakens; "on" nur, wenn die Modelle installiert sind

## Build 361 · 2026-11-20 · `db72b45`
- Android-App: Jenkins baut das APK bei Aenderungen an der App (oder auf Wunsch) und legt es als Download am Build ab; der Debug-Schluessel bleibt jetzt gleich, neue APKs lassen sich ueber alte installieren

## Build 360 · 2026-11-20 · `f450e23`
- Profilbild verifizieren (Dating): im Profil-Editor unter "Profilbild verifizieren" drei kurze Selfies mit der Frontkamera (geradeaus, Kopf links, Kopf rechts); passt alles, traegt dein Entdecken-Profil einen Haken. Nur wenn der Server die Pruefung anbietet; ein neues Profilbild nimmt den Haken wieder weg

## Build 359 · 2026-11-19 · `5ec6422`
- Profilbild-Verifizierung fuer Dating, Teil 1 (Router): mit `VERIFY=on` prueft der Router Live-Selfies (geradeaus, Kopf links/rechts) gegen das Profilbild und stellt einen signierten Haken aus; Bilder werden nur im Arbeitsspeicher geprueft und sofort verworfen. Die App-Seite folgt

## Build 357 · 2026-11-19 · `cac07c8`
- Behoben: bei schlechtem Netz blieb der Start haengen, bis die Router-Konfiguration kam; jetzt nach 5 s mit der zuletzt bekannten weiter
- Android-App 0.3.2: ist der Router nicht erreichbar, erscheint statt einer Fehlerseite "Erneut versuchen"; kommt das Netz wieder, laedt die App selbst neu

## Build 356 · 2026-11-19 · `be41fef`
- Behoben: Profilbilder in voller Groesse (und andere grosse Bilder ueber die direkte Verbindung) kamen nicht an

## Build 355 · 2026-11-19 · `7359c47`
- Behoben: wer OpenGrid auf mehreren Geraeten nutzt, erschien bei Kontakten doppelt; vorhandene Doppel-Eintraege werden zusammengelegt

## Build 354 · 2026-11-19 · `f4cef9d`
- Behoben (App): "Kompakte Meldung" und die Benachrichtigungs-Schalter wirken sofort, nicht erst nach einem Neustart
- Behoben (App): die Kamera zeigt beim Oeffnen kein graues Bild mehr

## Build 353 · 2026-11-19 · `600c647`
- Android-App 0.3.1: stuerzt die Webansicht ab (z. B. bei Speichermangel), startet sie neu, statt die ganze App zu beenden
- Im Menue steht in der App jetzt auch die App-Version neben der Web-Version

## Build 347 · 2026-11-11 · `d0ce5d6`
- Android-App 0.3.0: im Hintergrund erreichbar ohne dauernd laufende App. Eine kleine Verbindung zum Router weckt OpenGrid, sobald etwas kommt (Nachricht, Profilbild-Anfrage, jemand tippt); danach schlaeft es wieder. Die Oberflaeche wird beim Schliessen ganz beendet
- Einstellung "Im Hintergrund erreichbar" (Standard an) ersetzt "Nach dem Schliessen aktiv bleiben"

## Build 346 · 2026-11-11 · `9aada9f`
- Router: Kontakte mit der Android-App koennen "erreichbar" sein, auch wenn die App geschlossen ist; Nachrichten und Anfragen wecken sie, und es geht direkt statt ueber den Zwischenspeicher (in der App folgt das mit dem naechsten Update)

## Build 345 · 2026-11-11 · `d73baf9`
- Behoben: Sperren wurden nach einem Umzug oder dem Koppeln eines Geraets beim Router nicht eingetragen
- Vorbereitung Android-App: Secure Snaps, Alben und Originale funktionieren auch, wenn der Hintergrund-Kern die Verbindungen haelt

## Build 344 · 2026-11-11 · `e71acae`
- Vorbereitung Android-App: Oberflaeche und Hintergrund-Kern arbeiten zusammen (eine Datenbank, Senden ueber den Kern); in der App noch nicht aktiv

## Build 343 · 2026-11-11 · `95ed5bd`
- Behoben (Android-App 0.2.1): mehrere Bilder aus der Galerie (z. B. beim Snappen) kamen in der App nicht an

## Build 342 · 2026-11-11 · `078a8cd`
- Einladungen: Link oder Code einfuegen und oeffnen, oder mit "Scannen" den QR-Code mit der Kamera lesen (Einstellungen > Kontakt einladen)
- Snap-Kamera: hast du einen OpenGrid-QR-Code im Bild, kannst du die Einladung direkt oeffnen

## Build 341 · 2026-11-11 · `797bf0a`
- Im Chat siehst du jetzt, wenn jemand tippt, einen Snap macht oder Medien auswaehlt (nur bei direkter Verbindung; in den Einstellungen abschaltbar, dann siehst du es auch bei anderen nicht)

## Build 338 · 2026-11-11 · `72e762a`
- Vorbereitung Android-App: OpenGrid kann als unsichtbarer Hintergrund-Kern laufen (noch nicht in der App aktiv)

## Build 336 · 2026-11-11 · `abdc135`
- Android-App 0.2.0: Benachrichtigungen funktionieren jetzt in der App (Android fragt beim ersten Start nach dem Recht)
- Android-App: bleibt nach dem Schliessen eine einstellbare Zeit aktiv (Standard 1 Stunde, bis "immer"), damit Nachrichten, Abgleich und deine Profilbilder fuer andere weiterlaufen (Einstellungen > Benachrichtigungen)

## Build 335 · 2026-11-11 · `050d108`
- Dating: willst du ein Bild senden, das nach Nacktbild aussieht, schlaegt die App vor, es als Secure Snap zu senden (nur ansehen, nicht speicherbar)
- Neue Konten koennen im Dating nur eine begrenzte Zahl neuer Leute anschreiben, solange diese offline sind
- Neuer Meldegrund "Verlangt Nacktbilder oder erpresst damit": schon wenige Meldungen blenden die Person aus

## Build 333 · 2026-11-11 · `542ad0e`
- Android-App 0.1.1: funktioniert hinter einer Cloudflare-Zugangsseite (E-Mail-Anmeldung bleibt in der App, danach geht es direkt weiter)

## Build 331 · 2026-11-11 · `bbc00bf`
- Reiter seitlich wischen wie in den Einstellungen: im Grid (Grid, Interaktionen, Matches), im Profil (Dating, Freunde), in der GIF-Auswahl und bei den Stickern im Snap-Editor

## Build 330 · 2026-11-10 · `a142ae8`
- Forward Secrecy: direkte Verbindungen, Nachrichten ueber den Router und Gruppen nutzen jetzt wechselnde Schluessel. Kommt spaeter jemand an dein Geraet, kann er frueher mitgeschnittene Nachrichten nicht mehr entschluesseln

## Build 329 · 2026-11-10 · `253c6c1`
- Originale (Bilder, Videos, Sprache) kommen jetzt auch, wenn der Absender offline ist: von anderen Gruppenmitgliedern oder deinen eigenen Geraeten, die sie schon haben (immer geprueft, nie ueber den Router)
- Behoben: Originale in Gruppen kamen gar nicht an

## Build 328 · 2026-11-10 · `d3c19b2`
- Mehrere Geraete: beim Koppeln kommt jetzt alles mit (auch Gruppen, Einstellungen und Sperren); danach bleiben Chats und Gruppen abgeglichen, Einstellungen nicht
- Gruppen funktionieren auf allen deinen Geraeten: du kannst ueberall schreiben, die anderen sehen dich als eine Person

## Build 327 · 2026-11-10 · `d2b297c`
- Mehrere Geraete: im Grid erscheinst du nur einmal (mit dem zuletzt benutzten Geraet); unter Meine Geraete kannst du Geraete entfernen oder ihnen erlauben, weitere hinzuzufuegen

## Build 326 · 2026-11-10 · `b599abb`
- Mehrere Geraete: deine Kontakte erreichen alle deine Geraete (auch wenn eines aus ist) und sehen dich nur einmal

## Build 325 · 2026-11-10 · `fa1197e`
- Mehrere Geraete (Vorschau): was du auf einem Geraet schreibst oder bekommst, erscheint jetzt auch auf deinen anderen Geraeten

## Build 324 · 2026-11-10 · `3bc2da5`
- Mehrere Geraete (Vorschau): unter Einstellungen > Meine Geraete ein weiteres Geraet koppeln; es uebernimmt deine Chats und dein Profil, beide bleiben aktiv (Abgleich zwischen den Geraeten folgt)

## Build 323 · 2026-11-10 · `be0f90a`
- Gruppen: Mitglieder in der Gruppen-Uebersicht und Absendernamen im Chat antippen oeffnet das Profil

## Build 322 · 2026-11-10 · `317a6c3`
- Gruppen: Mitglieder sehen Namen und Bild voneinander, auch wenn sie sich vorher nicht kannten und der andere gerade offline ist
- Unbekannte Personen heissen jetzt "Unbekannt" statt einer langen Geraete-ID

## Build 321 · 2026-11-10 · `0117685`
- Behoben: beim Erstellen einer Gruppe standen nur Freunde zur Auswahl; jetzt alle Kontakte aus "Chat & Freunde"
- Bild-Links (png, jpg) im Chat-Feld werden jetzt wie GIF-Links als Bild gesendet
- Abgelaufene Discord-Links (gelten nur etwa einen Tag) bekommen einen eigenen Hinweis

## Build 320 · 2026-11-10 · `a83d0f9`
- Behoben: ein Tipp auf den Kopf eines Gruppenchats oeffnete ein Profil statt der Gruppen-Einstellungen
- Behoben: eine neue Gruppe ohne Nachricht verschwand wieder aus der Chatliste

## Build 319 · 2026-11-10 · `790aac2`
- Gruppen: sind Mitglieder offline, geht eine Nachricht nur noch einmal (verschluesselt fuer die Gruppe) in den Zwischenspeicher statt einzeln fuer jeden
- Gruppen: wer entfernt wurde, kann neue Nachrichten nicht mehr entschluesseln

## Build 318 · 2026-11-10 · `ca892d6`
- Gruppen: beim Hinzufuegen waehlt der Admin, ob die Neuen den bisherigen Verlauf (die letzten 50 Nachrichten) bekommen
- Gruppen: verpasste Nachrichten kommen nach, sobald du mit einem Mitglied verbunden bist

## Build 317 · 2026-11-10 · `012b91b`
- Gruppenchats: in "Chat & Freunde" und bei Events ueber "Neue Gruppe" mit bis zu 16 Personen, Absendernamen ueber den Nachrichten
- Gruppen verwalten im Chat-Menue unter "Gruppe": umbenennen, Mitglieder hinzufuegen oder entfernen, Admins ernennen, Gruppe verlassen (nur Admins aendern die Gruppe)

## Build 316 · 2026-11-10 · `fd93deb`
- Vorbereitung fuer Gruppenchats: Nachrichten koennen jetzt an mehrere Personen gehen (noch ohne Oberflaeche zum Anlegen)

## Build 315 · 2026-11-10 · `3f4363d`
- Sicherheit: Chat-Aktionen (Nachrichten, Loeschen, Bearbeiten, Reaktionen) werden jetzt signiert verschickt und beim Empfang geprueft; Grundlage fuer Gruppenchats und mehrere Geraete

## Build 313 · 2026-11-10 · `3025d48`
- Behoben (Sicherheit): ein Kontakt konnte Nachrichten "von dir" oder von anderen in deinen Chatverlauf schreiben
- Behoben (Sicherheit): Profile, die ueber andere Nutzer weitergegeben werden, liessen sich faelschen; jetzt prueft die App den Schluessel gegen den Router
- Behoben (Sicherheit): mit frisch angelegten Konten liess sich jemand aus dem Grid "wegmelden"; dafuer zaehlen jetzt nur Konten, die aelter als einen Tag sind

## Build 311 · 2026-11-10 · `b7df37f`
- Behoben: nach laengerer Offline-Zeit kamen Chats mit mehreren Bildern beim Abgleich nicht an
- Nachrichten, die der andere nicht rechtzeitig aus dem Zwischenspeicher abgeholt hat, werden jetzt automatisch erneut zugestellt

## Build 309 · 2026-11-09 · `456eb41`
- GIF-Vollbild: mit zwei Fingern, Doppeltipp oder Mausrad zoomen, nach unten wischen schliesst
- Video-GIFs (mp4) bleiben jetzt auch auf dem Geraet und laden nicht jedes Mal neu
- Nacktbild-Filter gilt jetzt auch fuer GIFs: bis zur Pruefung unscharf, Tippen zeigt sie

## Build 308 · 2026-11-09 · `800b594`
- Snap-Editor: Sticker mit Reitern - Info (Uhrzeit, Datum, Wochentag), zuletzt benutzt und viele neue Emojis (Gesichter, Herzen, Tiere, Essen, Party, Natur, Haende)
- Snap-Editor: GIF-Favoriten als Sticker aufs Foto legen (das erste Bild wird eingebrannt)

## Build 307 · 2026-11-09 · `0b39d40`
- Personen melden: im Chat-Menue "Melden", mit Grund (und optional einer Notiz); danach kannst du sie auch blockieren
- Melden mehrere verschiedene Personen jemanden, ist er im Grid nicht mehr sichtbar, bis der Betreiber entscheidet
- GIF-Meldungen brauchen jetzt ebenfalls einen Grund

## Build 306 · 2026-11-09 · `e648ca1`
- Behoben: GIF-Links (z. B. von Discord) liessen sich nicht laden ("kein Bild oder Video"), weil der Speicher der App fremde Bilder nicht holen durfte
- GIFs oeffnen sich jetzt im Vollbild wie Bilder

## Build 304 · 2026-11-09 · `5fd86f5`
- Behoben: Loeschen (auch Bearbeiten und Reaktionen) kam beim anderen Geraet manchmal erst spaeter an; jetzt geht es wie Nachrichten notfalls ueber den Zwischenspeicher
- GIF-Link einfach ins Eingabefeld einfuegen (z. B. von Discord), er wird als GIF gesendet
- GIFs lassen sich gross oeffnen, der Link kopieren (auch im Nachrichten-Menue), und in der Medien-Uebersicht einblenden
- Behoben: der Favoriten-Stern lag unter dem Menue-Pfeil; er sitzt jetzt unten (bei eigenen Nachrichten links)

## Build 303 · 2026-11-09 · `522b44e`
- GIFs sind auf neuen Routern standardmaessig erlaubt (du stimmst in der App trotzdem erst zu)
- GIF-Suche mit KLIPY, wenn dein Router sie eingerichtet hat: eigener Reiter mit Suche und Trends, direkt vom Geraet und ohne dass KLIPY dich wiedererkennt
- GIFs aus der Bibliothek lassen sich melden; nach mehreren Meldungen sind sie weg, bis der Betreiber entscheidet
- Router-Betreiber koennen GIFs ueber den Router laden lassen (Proxy, standardmaessig aus), dann sehen fremde Server nur den Router

## Build 302 · 2026-11-09 · `dd9bd54`
- GIFs im Chat (wenn dein Router sie erlaubt): im Medien-Menue suchen, Favoriten, Zuletzt oder einen Link einfuegen; gesendet wird nur der Link, verschluesselt
- GIFs sind erst nach deiner Zustimmung zu sehen: bis dahin nur eine verschwommene Flaeche mit "GIF-Integration aktivieren?", fuer fremde Links extra
- Geladene GIFs und Favoriten bleiben auf deinem Geraet; wie lange, stellst du unter Einstellungen > Medien > GIFs ein
- Admin-Panel: neuer Reiter "GIFs" zum Freigeben von Vorschlaegen fuer die Bibliothek

## Build 297 · 2026-11-09 · `b0f9764`
- Snap-Editor: sechs neue Filter (Warm, Kuehl, Vintage, Matt, Traum, Noir), jeder mit kleinem Vorschaubild; die Filterleiste laesst sich seitlich wischen

## Build 293 · 2026-11-04 · `47c4d2c`
- Umzug auf ein anderes Geraet ist jetzt fuer alle da (Einstellungen > Medien, beim Einrichten): neues Handy, anderer Browser oder vom Safari-Tab in die App
- Umzug: auch Kontakte, die laenger offline sind, und das alte Geraet erfahren den Umzug noch nach Wochen (dein Router legt die alte ID still)
- Safari-Anleitung: Knopf "Daten mitnehmen" fuer alle, die OpenGrid schon im Tab nutzen

## Build 291 · 2026-11-04 · `01cf522`
- Admin-Panel: Arbeitsspeicher aufgeteilt (eigen, Dateien, JS-Heap, Puffer) mit Hinweis, wenn der eigene Speicher ueber Stunden stetig waechst

## Build 290 · 2026-11-04 · `26577c8`
- Safari: kommst du ueber eine Einladung, nimmt die Installations-Anleitung sie mit (wird kopiert); in der App fuegst du sie beim Einrichten unter "Einladung einfuegen" ein

## Build 289 · 2026-11-04 · `bb213a2`
- Vorschau (Debug-Modus): Umzug auch per Code oder QR-Code ueber deinen Router; der Router sieht nur verschluesselte Daten, der Code gilt 15 Minuten und nur einmal

## Build 288 · 2026-11-04 · `1e47278`
- Vorschau (Debug-Modus): nach dem Umzug erfahren deine Kontakte automatisch die neue ID (signiert) und schreiben dir dort weiter; das alte Geraet sperrt sich und zeigt nur noch an

## Build 287 · 2026-11-04 · `8ab4849`
- Vorschau (Debug-Modus): Umzug auf ein anderes Geraet per verschluesselter Datei (Profil, Chats, Kontakte, Alben, Einstellungen); dass Kontakte die neue ID erfahren, folgt

## Build 286 · 2026-11-04 · `07e917e`
- Safari (iPhone, iPad, Mac): vor dem Einrichten eine Anleitung zum Installieren, damit Safari deine Daten nicht loescht; wer OpenGrid schon im Safari-Tab nutzt, sieht oben einen Hinweis

## Build 285 · 2026-11-04 · `f7916d4`
- Snap-Seite: auch als Foto-Status fuer Freunde teilen, zusammen mit den anderen Zielen

## Build 284 · 2026-11-04 · `29aefc8`
- Snap-Seite: mehrere Ziele auf einmal (Chats, Alben und Profil-Galerie frei kombinierbar)
- Snap-Seite: Kamera randlos und groesser, genau bis zur Navigation
- Snap-Seite ist jetzt standardmaessig aus (Einstellungen > Medien > Snaps)

## Build 283 · 2026-11-02 · `23be8be`
- Snap-Seite ist jetzt ein eigener Tab zwischen Chat und Profil: kein Vollbild mehr, die Navigation bleibt, seitlich wischen wechselt zu Chat und Profil
- Snap-Seite in den Einstellungen (Medien > Snaps) abschaltbar

## Build 282 · 2026-11-02 · `46d2534`
- Behoben: die Zielauswahl der Snap-Seite konnte sich direkt nach dem Schliessen der Kamera wieder schliessen

## Build 281 · 2026-11-02 · `1ff2fc0`
- Neu im Social-Modus: eigener Eintrag "Snap" neben Grid, Chat und Profil; nach der Aufnahme waehlst du, wohin der Snap geht (Chat als Snap, Secure Snap oder Bild, eines deiner Alben oder die Galerie deines Profils)

## Build 280 · 2026-11-02 · `3575bb3`
- Betreiber koennen den vorausgewaehlten Bereich beim Einrichten festlegen (Entdecken, Social oder beides); dieser Server startet mit Social
- Bestehende Nutzer behalten ihren bisherigen Bereich

## Build 279 · 2026-11-02 · `1446fae`
- Dieser Server startet im Modus "Nur Chat"

## Build 278 · 2026-11-01 · `0a733d8`
- Neu (Vorschau, noch nicht gebaut): Android-App als eigene Huelle um die PWA des eigenen Routers, mit Bildschirmfoto-Sperre in Snaps, Alben, Bildern, Videos, Status, Profilen und Flirt-Chats
- Teilen aus anderen Apps in die Android-App fuehrt zur gewohnten Chatauswahl
- Router: APK-Download unter /app/opengrid.apk mit Update-Hinweis in der App; weitere Signatur-Schluessel der App im Admin-Panel einstellbar

## Build 274 · 2026-11-01 · `4e28d4b`
- Behoben: nach dem Entfernen eines Freundes (Match bleibt) war weiter sein Freundes-Profil zu sehen statt seines Entdecken-Profils
- Die Reiter "Dating | Freunde" gibt es nur noch beim Entdecken; in "Chat & Freunde" siehst du direkt das Freundes-Profil

## Build 273 · 2026-11-01 · `cc289d1`
- Behoben: Nachrichten mit Bild, Snap oder Link-Vorschau liessen sich nicht zum Antworten wischen, wenn der Finger auf dem Inhalt ansetzte

## Build 272 · 2026-11-01 · `2407439`
- Immer zwei Profile: eins fuer Entdecken, eins fuer "Chat & Freunde"; beim Einrichten stehen deine Angaben in beiden, danach pflegst du sie getrennt (der Schalter "Eigenes Profil" entfaellt)
- Behoben: beim Entdecken war mitunter nicht das Entdecken-Profil zu sehen

## Build 271 · 2026-11-01 · `3327b89`
- Nachweise: "Alter aktualisieren" fuer einen neuen Altersnachweis (z. B. nach dem 18. Geburtstag), die Gruppe beim Entdecken wechselt mit

## Build 270 · 2026-10-31 · `ba64ec9`
- Lasche ausblenden (lange druecken) zeigt keine Meldung mehr

## Build 269 · 2026-10-30 · `cbd666a`
- Behoben: das Menue eines Chats (langes Druecken in der Chatliste) ging auf dem Handy sofort wieder zu
- Privat-Modus gibt es jetzt auch mit Entdecken & Freunde (Einstellungen > Chat), fuer Chats in "Chat & Freunde" ohne Match; das Chat-Menue sagt dann "Privat-Knopf zeigen"

## Build 268 · 2026-10-30 · `588c24a`
- Nur "Chat & Freunde": versteckter Privat-Modus (Einstellungen > Chat), ein Auge ueber dem Senden-Knopf oeffnet einen privaten Teil jedes Chats
- Neben der Flirt-/Privat-Lasche steht die ersten Male "Lange druecken zum Ausblenden"

## Build 267 · 2026-10-30 · `a01022e`
- Privatsphaere: "Im Entdecken-Grid verstecken vor" Freunden oder Freunden & Chat-Partnern; du siehst sie weiter, Matches sehen dich immer

## Build 266 · 2026-10-30 · `dd5dc94`
- Profil eines Matches, der auch Freund ist: oben duenne Reiter "Dating | Freunde", so siehst du auch im Entdecken sein Dating-Profil (wenn er ein eigenes Freunde-Profil hat)

## Build 265 · 2026-10-30 · `d1f1d91`
- Eigene Nachrichten bearbeiten (Menue > Bearbeiten), der andere sieht "bearbeitet"
- Mehrere Nachrichten auswaehlen (Menue > Auswaehlen): zusammen kopieren oder eigene loeschen
- Behoben: "Kopieren" im Nachrichten-Menue legte nichts in die Zwischenablage

## Build 263 · 2026-10-30 · `a0d02c2`
- Nacktbild-Filter einschalten wirkt sofort auch auf schon angezeigte Chat-Bilder

## Build 262 · 2026-10-30 · `9b575a4`
- Behoben: Nacktbild-Filter (NudeNet) mit eigener Klassen-Auswahl am Server ordnete die Werte falschen Klassen zu (z. B. ein Gesicht als Nacktheit) und machte normale Bilder unscharf

## Build 261 · 2026-10-30 · `d813a4a`
- Einladen mit beiden Bereichen: in der Einladungskarte waehlst du "Chat & Freunde" (Standard) oder "Entdecken", egal in welchem Modus du gerade bist; wer den Link oeffnet, bleibt in seinem Modus, der Chat oeffnet in der passenden Liste

## Build 260 · 2026-10-30 · `a58438f`
- Nacktbild-Filter zuverlaessiger: dasselbe Bild wird nicht mehr mehrfach gleichzeitig geprueft, die Pruefung haengt nicht mehr fest (Neustart statt Warten), ein Fehlversuch wird einmal wiederholt
- Debug-Modus: ein unscharfes Bild zeigt den Grund (Wert und Schwelle oder den Fehler)

## Build 259 · 2026-10-30 · `d682766`
- Eigenes Profil fuer "Chat & Freunde" (im Profil einschaltbar): Name, Angaben, Profilbild und Galerie koennen sich vom Entdecken-Profil unterscheiden; Freunde sehen das eine, alle anderen das andere

## Build 258 · 2026-10-30 · `223b6d3`
- Behoben: das Aufraeumen des Speichers haette die grossen Profilbilder geloescht

## Build 257 · 2026-10-30 · `ad34172`
- Profilbild im Profil antippen zeigt es in voller Groesse (wie die Galeriebilder); neu hochgeladene Profilbilder haben dafuer eine grosse Fassung
- Behoben: das Profilbild im Profil liess sich gar nicht antippen

## Build 256 · 2026-10-30 · `ae1f2b5`
- Flammen: der Server legt fest, wie lange sie sichtbar sind (Standard 2 Tage) und wann man derselben Person die naechste schicken kann (Standard 1 Stunde); beides live im Admin-Panel

## Build 255 · 2026-10-30 · `7799ab0`
- Freundschaft beendet, Match besteht noch: der Chat wandert zurueck nach "Grid & Event", in "Chat & Freunde" bleibt ein Verweis dorthin (entfernbar)

## Build 254 · 2026-10-30 · `266d51a`
- Im Entdecken-Modus ist ein Chat, der in beiden Bereichen steht (Freund aus einem Match), automatisch im Flirt-Modus; pro Chat ueber die Flamme abschaltbar. Der Verweis in "Grid & Event" oeffnet ihn dort als Flirt
- Behoben: die aktive Flirt-Lasche ragte ein Stueck rot in die Eingabezeile

## Build 253 · 2026-10-30 · `550bffb`
- Behoben: in neuen Chats aus "Entdecken" ging nach der ersten Nachricht nichts mehr raus, solange das Profil des anderen fehlte (seit Build 252)

## Build 252 · 2026-10-30 · `39b4f48`
- Behoben: man konnte jemanden adden, der nur "Entdecken" nutzt
- Ein Chat wandert erst nach "Chat & Freunde", wenn ihr wirklich Freunde seid (nicht schon bei der Anfrage); im alten Eintrag unter "Grid & Event" bleibt ein Verweis, der dorthin fuehrt und sich entfernen laesst
- Chatliste: Menue rechts an jedem Chat (auch per langem Druecken): Oeffnen, Profil, Chat loeschen, Blockieren
- Flammen gehen auch nach einem Match weiter und stapeln sich (zwei = Doppelflamme, mehr = Zahl); nach einer Woche verschwinden sie

## Build 251 · 2026-10-30 · `9040f85`
- Admin-Panel: der Anbieter fuer den Altersnachweis (EU-Wallet oder OIDC-Pruefdienst) laesst sich jetzt ohne Neustart umschalten, die OIDC-Einstellungen sind immer sichtbar

## Build 250 · 2026-10-30 · `cab23b0`
- Ausgeschaltete Teile werden nicht mehr ausgeliefert: ist der Nacktbild-Filter oder der Alters-/E-Mail-Nachweis auf dem Server aus, laedt die App weder deren Code noch Oberflaeche noch Modell

## Build 249 · 2026-10-30 · `56df4e6`
- Altersnachweis ueber einen beliebigen Pruefdienst (OpenID Connect, z. B. KJM-anerkannte Anbieter): Betreiber stellen ihn per Umgebung oder live im Admin-Panel ein, das Client-Secret liegt verschluesselt; "unter 18" gilt nur, wenn der Dienst es ausdruecklich bestaetigt

## Build 247 · 2026-10-30 · `ba8f454`
- Unter 18 (oder ohne verlangten Altersnachweis) oeffnen sich Einladungen aus "Entdecken" nicht mehr, es erscheint nur ein Hinweis; der eigene Einladungslink fuehrt dann in den Chat-Bereich

## Build 245 · 2026-10-29 · `b55ec19`
- Einstellungen: beim seitlichen Wischen bewegt sich nur der Inhalt, die Leiste mit den Bereichen bleibt stehen

## Build 244 · 2026-10-29 · `ae05708`
- Fluessigere Animationen ueberall: Menue (auch nach dem Wegwischen), Profil- und Albumfenster, Profile durchblaettern, Einstellungen (Bereiche gleiten herein, Verlassen gleitet hinaus), Video; der Menue-Hintergrund blendet weich ein und aus

## Build 243 · 2026-10-29 · `757aa70`
- Behoben: die Chatuebersicht schrumpfte beim seitlichen Wischen stark zusammen
- Fluessigere Animationen: Tab-Wechsel per Wischen gleiten aus und ein, ein weggewischter Chat gleitet ganz hinaus statt zurueckzuspringen

## Build 242 · 2026-10-29 · `f257ea5`
- Chat wegwischen: kein Verkleinern der ganzen Seite mehr; das Chatfenster folgt dem Finger und wird dabei nur leicht kleiner

## Build 241 · 2026-10-29 · `1fd945c`
- Neu: Chat schliessen per Wisch nach rechts in der Mitte des Verlaufs oder dort, wo keine Nachricht ist (links und rechts davon antwortet man weiter per Wischen auf die Nachricht)
- Behoben: geloeschte Nachrichten liessen sich per Wischen beantworten bzw. per Geste bedienen

## Build 239 · 2026-10-29 · `7dec233`
- Neu fuer Betreiber mit Altersnachweis: Entdecken und Event sind nach Alter getrennt (unter 18 und 18+ begegnen sich dort nicht; ohne Nachweis kein Entdecken). Ein Wallet-Nachweis "unter 18" wird jetzt angenommen
- Neu: Pflicht-Scan fuer Nacktbilder, vom Betreiber waehlbar (fuer unter 18, fuer Chats mit unter 18 oder fuer alle)

## Build 238 · 2026-10-29 · `9bfd2cd`
- Neu: Vor dem Senden eines Bilds oder Snaps fragt die App nach, wenn es nach einem Nacktbild aussieht (Medien > Schutz, abschaltbar). Geprueft wird nur auf deinem Geraet

## Build 235 · 2026-10-29 · `ecfa9b7`
- Behoben: ein unscharfes Bild liess sich im Bildbetrachter nicht aufdecken; Tippen deckt es jetzt auf

## Build 234 · 2026-10-29 · `2514e55`
- Behoben: Alben flackerten am PC beim Oeffnen und waehrend Bilder nachkamen

## Build 233 · 2026-10-29 · `57308cf`
- Behoben: unscharfe Snaps liessen sich nicht aufdecken; Tippen deckt jetzt auf, die Anzeigezeit laeuft erst danach. Eigene Snaps werden nie unscharf
- Nacktbild-Filter: Schwelle ab 0,2 einstellbar; NudeNet hat eine eigene Standard-Schwelle von 0,4

## Build 232 · 2026-10-29 · `1b78643`
- Behoben: Nacktbild-Filter liess Bilder scharf durch, wenn die Pruefung zu lange dauerte oder fehlschlug (z. B. viele Bilder auf einmal, Modell laedt noch). Bilder werden jetzt nacheinander geprueft; was nicht geprueft werden kann, bleibt unscharf

## Build 231 · 2026-10-29 · `434afba`
- Admin-Panel: neuer Bereich "Zwischenspeicher" zeigt, welche Nachrichten auf Empfaenger warten (Alter, Groesse, wer abholt und wer nie), und raeumt auf (abgelaufene, je Empfaenger, alles). Inhalte und Arten bleiben verschluesselt

## Build 230 · 2026-10-29 · `ec86dc9`
- Admin-Panel: Anmeldung und Auslastungs-Verlauf bleiben nach einem Update bzw. Neustart erhalten

## Build 229 · 2026-10-29 · `ace8307`
- Nacktbild-Filter: NudeNet ist jetzt das Standard-Modell (erkennt im Test auch maennliche Nacktbilder)
- Das Server-Image ist weniger als halb so gross (schnellere Updates)

## Build 228 · 2026-10-29 · `dac222b`
- Chats zu geloeschten Profilen verschwinden beim Antippen aus der Liste

## Build 227 · 2026-10-29 · `1604b92`
- Behoben: der Server startete nach dem Update nicht (die Seite des Admin-Panels fehlte im Docker-Image)

## Build 226 · 2026-10-29 · `4ad72af`
- Neu: Weitergabe melden. Findet "Wasserzeichen pruefen" den Empfaenger eines weitergegebenen Bilds, laesst er sich direkt melden (das Bild bleibt auf deinem Geraet)
- Admin-Panel: Meldungen ansehen und den gemeldeten Peer mit einem Klick sperren

## Build 225 · 2026-10-29 · `857b570`
- Admin-Panel: Einstellungen live aendern (Nachweise, Nacktbild-Filter, App-Standards) ohne Neustart, und Sperren setzen oder aufheben

## Build 224 · 2026-10-29 · `4068145`
- Neu fuer Betreiber: Admin-Panel unter /admin, Anmeldung per Passkey. Zeigt die Auslastung des Servers (CPU, Speicher, Verbindungen, Anfragen, Fehler, Platz) der letzten Stunde bzw. 24 Stunden mit Warnungen, dazu den Status. Den ersten Passkey legt ein einmaliger Link aus dem Server-Log an

## Build 223 · 2026-10-29 · `1a3f806`
- Debug-Modus: "Altersnachweis testen (Wallet)" unter Privatsphaere. Prueft einen Wallet-Nachweis wie echt (auch mit der Demo-App der EU), speichert aber nichts und schaltet nichts frei

## Build 221 · 2026-10-29 · `9e71222`
- Fuer Betreiber: Altersnachweis mit der digitalen Wallet (EU-Altersnachweis, EU-Wallet, Fuehrerschein in der Wallet). Abgefragt wird nur "ueber 18"; anerkannte Aussteller kommen automatisch aus der signierten EU-Liste

## Build 220 · 2026-10-29 · `a1fe983`
- Nacktbild-Filter: Bumble Private Detector und NudeNet sind jetzt direkt im Server enthalten und auf der Testseite (Debug-Modus) waehlbar

## Build 218 · 2026-10-29 · `0af26b3`
- Entdecken- und Event-Chats: Album und Video liegen hinter einem Medien-Knopf (wie im Flirt-Modus), die Eingabeleiste bleibt schmal

## Build 217 · 2026-10-29 · `d1c9b34`
- Nacktbild-Filter: zwei staerkere Erkennungsmodelle optional fuer Betreiber (Bumble Private Detector, NudeNet), die auch maennliche Nacktheit erkennen sollen; Installation mit `scripts/nudity-models/fetch.sh`, Vergleich auf der Testseite im Debug-Modus

## Build 216 · 2026-10-29 · `3f4ecfd`
- Behoben (Debug-Modus): der Hinweis "Peer is currently unavailable" kam bei jedem Verbindungsversuch im Hintergrund; jetzt nur noch fuer den offenen Chat und hoechstens alle 5 Minuten

## Build 215 · 2026-10-29 · `f200a99`
- Fuer Betreiber: E-Mail-Codes koennen ueber den eigenen Mailserver verschickt werden (`EMAIL_TRANSPORT=smtp`, `SMTP_URL`, `SMTP_FROM`)

## Build 214 · 2026-10-29 · `cfbe6a4`
- Behoben: das Grid lud weiter entfernte Profile nicht nach, wenn der naechste Umkreis leer war; leere Umkreise werden jetzt uebersprungen
- Unter dem Grid: "Mehr laden" fuer den naechsten Umkreis mit neuen Leuten, sonst "Alle in Reichweite geladen"

## Build 213 · 2026-10-29 · `d568bb5`
- Nacktbild-Filter: der Betreiber kann ein genaueres Erkennungsmodell waehlen (`NUDITY_MODEL`); im Debug-Modus vergleicht "Erkennung testen" alle drei Modelle mit denselben Bildern

## Build 212 · 2026-10-29 · `f1868ff`
- Fuer Betreiber (standardmaessig aus): Alters- oder E-Mail-Nachweis, bevor jemand im Grid sichtbar wird; Sperren und ein kurzes IP-Protokoll fuer Anfragen der Strafverfolgung
- Neue Einstellung "Nacktbilder unscharf" (Medien > Schutz, standardmaessig aus): moegliche Nacktbilder erscheinen unscharf, bis du tippst; geprueft wird nur auf deinem Geraet. Das Erkennungsmodell (ca. 3 MB) kommt vom eigenen Server und wird erst geladen, wenn du den Filter einschaltest; der Betreiber legt Schwelle und Klassen fest
- Im Debug-Modus: "Erkennung testen" unter Medien > Schutz zeigt fuer eigene Bilder, wie das Modell sie bewertet (alles lokal)

## Build 200 · 2026-10-29 · `84b1e30`
- Behoben: Chrome bot fuer die deutsche bzw. englische Oberflaeche faelschlich eine Uebersetzung an; andere Sprachen koennen die Oberflaeche jetzt uebersetzen lassen, Chats und Profile bleiben davon ausgenommen
- Behoben: Runterziehen zum Neuladen in der Chatliste klappte schlecht (die Browser-Geste kam dazwischen); im eigenen Profil geht es jetzt auch
- "Nur zeigen fuer" laesst sich per Schalter aus- und einschalten, ohne die Auswahl zu verlieren

## Build 198 · 2026-10-28 · `50be4d7`
- Neu: Profil loeschen (Einstellungen > Allgemein). Loescht dein Profil auf dem Server und alles auf dem Geraet; bei deinen Kontakten verschwinden Verlauf und Bilder, dort steht dann "Profil wurde geloescht" (auch wenn sie gerade offline sind)

## Build 197 · 2026-10-28 · `c61fb9b`
- Interaktionen: eine Zeile pro Person, neueste Aktivitaet oben ("hat dir eine Flamme geschickt · 3× dein Profil angesehen")
- Behoben: "Nur zeigen fuer" hatte keine waehlbaren Felder, wenn die App im Chat-Modus gestartet war

## Build 195 · 2026-10-28 · `06dabdd`
- Neu laden einstellbar (Einstellungen > Allgemein > Erweitert): ganze Seite (Standard) oder nur die Daten. Gilt fuer Runterziehen im Grid und in der Chatliste (neu) und Hochziehen im Chat; bei "Nur Daten" laedt "Seite neu laden" im Menue die ganze Seite
- Behoben: beim Aktualisieren des Grids stapelten sich Hinweise

## Build 194 · 2026-10-28 · `2d8bf30`
- Profil in "Entdecken": neue Felder Groesse, Gewicht, Koerperbau, Tribes, Sucht nach und Beziehungsstatus; Mehrfachauswahlen waehlst du jetzt bequem als Chips
- Behoben: Einrichtungs- und Profilfenster, die hoeher als der Bildschirm sind, liessen sich oben nicht erreichen (der Anfang lag ausserhalb)
- "Nur zeigen fuer" steht jetzt unter Einstellungen > Privatsphaere > Sichtbarkeit im Grid, uebersichtlicher, und gilt fuer Alter und alle Auswahlfelder

## Build 193 · 2026-10-28 · `6bf216a`
- "Wer mich im Grid sieht": auch relativ zu dir moeglich (Alter wie ich, aelter oder juenger als ich; Auswahlfelder wie ich), passt sich an, wenn du dein Profil aenderst
- Betrieb: Startregel fuer neue Nutzer (`CLIENT_DEFAULTS.audience`) und Mindestwerte, die der Router in jede Karte setzt (`AUDIENCE_MINIMUM`, z. B. ab 18)

## Build 192 · 2026-10-28 · `166277f`
- Grid aufgeraeumt: die Bereiche stehen oben, mit Anzahl (Grid, Matches); die Kachel "In deiner Naehe" ist jetzt eine schmale Zeile. Aktualisieren durch Herunterziehen, auch in der installierten App auf dem iPhone

## Build 191 · 2026-10-28 · `b3bcfb0`
- Neu: "Wer mich im Grid sieht" (Einstellungen > Privatsphaere): zeig dich nur Leuten, deren Profil passt, z. B. nur bestimmte Positionen oder ein Altersbereich. Der Router bekommt nur einen kurzen Code der Regel; geprueft wird in der App der anderen

## Build 190 · 2026-10-28 · `38acaad`
- Seitlich durch Profile wischen ist jetzt animiert: die Karte folgt dem Finger und das naechste Profil gleitet herein
- Grid: geaenderte Profile werden beim Vorladen erkannt (der Router kennt nur die Versionsnummer) und neu geholt; unveraenderte, schon bekannte Profile kosten keine Anfrage mehr

## Build 189 · 2026-10-28 · `6a2c55d`
- Grid-Filter (Pfeil-Knopf neben den Grid-Bereichen): Entfernung, nur mit Foto, Alter und Auswahlfelder aus dem Profil. Gefiltert wird nur auf deinem Geraet; wessen Profil noch nicht geladen ist, steht als "unbekannt" hinten
- Im geoeffneten Profil wischst du seitlich zum naechsten Profil (am PC Pfeiltasten)

## Build 188 · 2026-10-28 · `b3bfbed`
- Grid in drei Bereichen (in "Entdecken"): Grid, Interaktionen (wer dir eine Flamme geschickt oder dein Profil angesehen hat, mit "Flamme zurueck") und Matches (noch nicht angeschriebene oben). Die Interaktionen liegen nur auf deinem Geraet

## Build 181 · 2026-10-28 · `5fb8dcd`
- Mehrere Bilder senden: in der Durchsicht pro Bild Snap, Bild oder Secure Snap waehlen und einzelne Bilder im Editor bearbeiten
- Betrieb: Standardwerte fuer die Benachrichtigungs-Schalter per `CLIENT_DEFAULTS` (`notifyMatch` ... `notifyChatEvents`, `shareProfileViews`)

## Build 180 · 2026-10-28 · `a25c3b1`
- Lange Chats oeffnen schneller: zuerst die letzten 150 Nachrichten, beim Hochscrollen kommen aeltere dazu
- Neu: "Chat nach Tagen" (Einstellungen > Chat): unter der Kontaktleiste blaetterst du mit Pfeilen oder Wischen Tag fuer Tag

## Build 179 · 2026-10-28 · `e830517`
- Benachrichtigungen einzeln einstellbar (Einstellungen > Chat > Benachrichtigungen): Match, Flamme, Adden, Nachrichten aus "Entdecken" und aus "Chat & Freunde", Profilbesuche und Chat-Ereignisse. Jeder Schalter gilt fuer Push und Hinweise in der App
- Flammen, Matches und Freundschaftsanfragen melden sich jetzt auch, wenn die App geschlossen ist
- Neu: Profilbesuche in "Entdecken" (beidseitig freiwillig): nur wenn der Besucher "Meine Profilbesuche zeigen" einschaltet und du "Profilbesuch" an hast, hoechstens alle 6 Stunden pro Person

## Build 178 · 2026-10-28 · `a407c50`
- Flirt-Knopf: scrollst du im Chat weit nach oben, faehrt er zu einem schmalen Streifen ein und stoert beim Lesen nicht; tippen darauf oder ins Eingabefeld holt ihn zurueck, unten ist er von selbst wieder da. Er liegt jetzt auch nicht mehr hinter den Pfeilen der Nachrichten
- Wischen im eigenen Profil klappt jetzt auch, wenn der Finger auf einem Eingabefeld startet
- Behoben: im Chat am Ende hochziehen flackerte die Anzeige darunter
- Mehrere Bilder aus der Galerie: vor dem Senden alle durchsehen (wischen oder Pfeile), einzelne entfernen, dann "Alle senden"
- Behoben: Chatliste, Chat-Wechsler und Profil zeigten "Abwesend" noch nicht (nur gruen oder offline); jetzt mit gelbem Punkt

## Build 177 · 2026-10-28 · `2317cb8`
- Eingabeleiste aufgeraeumt: die Flamme sitzt genau ueber dem Senden-Knopf und gehoert sichtbar zur Leiste; das Medien-Menue im Flirt-Modus sieht aus wie das Chat-Menue (Album teilen, Video senden). Den Eintrag "Foto aus der Galerie" gibt es nicht mehr (er fuehrte ins Snap-Menue)

## Build 176 · 2026-10-28 · `1f3a9b4`
- Wischen: Seitenmenue nach rechts schliesst es; Einstellungen am ersten Bereich nach rechts schliessen; im Chat die Eingabeleiste nach rechts wischen fuehrt zur Chatliste (abschaltbar unter Einstellungen > Chat); Wischen klappt jetzt auch, wenn der Finger auf einem Schalter oder einer Auswahl startet
- Behoben: Profil im Chat liess sich im Browser oft nicht nach unten wegwischen (der Browser wollte stattdessen die Seite neu laden)
- Neuer Status "Abwesend": ist deine App im Hintergrund (Handy weggewischt, Tab am PC nicht sichtbar), sehen deine Kontakte "Abwesend" statt "online"
- Behoben: lief die App im Hintergrund noch, kamen Nachrichten zwar an, aber ohne Benachrichtigung. Jetzt stoesst der Absender dann eine Benachrichtigung an (ohne Inhalt, nur wer geschrieben hat)

## Build 175 · 2026-10-28 · `f15cfc1`
- Flirt-Knopf: hoeher und auf der Oberkante der Eingabeleiste, die Antwort-Leiste liegt jetzt darunter statt verdeckt; der Punkt zeigt jede neue Flirt-Nachricht, nicht nur die letzte; das Eingabefeld behaelt beim Umschalten den Fokus
- Flirt-Modus: Album und Video stecken hinter einem Medien-Knopf, der nach oben aufklappt (dazu Foto aus der Galerie)
- Behoben: am PC flackerte die Leiste an Nachrichten beim Darueberfahren

## Build 174 · 2026-10-28 · `aae8e7c`
- Flirt-Knopf neu: kleine Flamme ueber dem Senden-Knopf statt oben im Chat. Tippen schaltet den Flirt-Modus (Flamme und Senden werden zu einem Block, das Eingabefeld zeigt "Flirt-Nachricht…"), Senden lange druecken schickt nur diese Nachricht als Flirt, die Flamme lange druecken blendet sie fuer diesen Chat aus (zurueck ueber ⋮). Abschaltbar unter Einstellungen > Chat > Nach dem Adden

## Build 173 · 2026-10-28 · `e56bb82`
- Wischen: im Profil nach links oeffnet das Menue; in den Einstellungen blaetterst du seitlich durch die Bereiche (nicht auf Schaltern und Reglern) und verlaesst sie, indem du oben nach unten ziehst
- Behoben: nach Neu laden kam das Ende einer 1x/2x/3x-Album-Ansicht manchmal nicht beim Besitzer an (beim Start war die App noch nicht beim Router angemeldet)

## Build 172 · 2026-10-28 · `f7d9dd8`
- Album-Ansicht: nach unten wischen schliesst erst nach einem deutlich laengeren Zug (vorher waren 1x-Alben schnell aus Versehen vorbei); ab der Schwelle wird das Fenster leicht durchsichtig, loslassen schliesst
- Profile im Chat lassen sich weiterhin per Wischen nach unten schliessen (oben im Fenster)

## Build 171 · 2026-10-28 · `716c5cd`
- Behoben: bei Alben mit 1x/2x/3x ansehen merkte der Besitzer oft nicht, dass alle Ansichten verbraucht waren, und die Person blieb in den Album-Einstellungen stehen. Jetzt kommt das Ende auch ohne direkte Verbindung an, und du bekommst den Hinweis "X hat ... fertig angesehen"

## Build 170 · 2026-10-28 · `50c40dd`
- Behoben: einen Chat loeschen oder blockieren kam beim Partner nicht an, wenn er gerade offline war; sein Chat blieb stehen. Jetzt erreicht ihn die Loeschung beim naechsten Oeffnen der App
- Behoben: die Flamme (Flirt-Modus) erschien auch in Chats, in denen nie geflirtet wurde; jetzt nur noch bei Match und Nachrichten aus "Entdecken"

## Build 169 · 2026-10-28 · `b16cd7d`
- Behoben: Alben mit 1x/2x/3x ansehen liessen sich nach dem Oeffnen per Neu laden erneut ansehen, ohne dass es zaehlte; jetzt zaehlt jedes Oeffnen, und eine durch Neu laden unterbrochene Ansicht endet beim naechsten Start

## Build 168 · 2026-10-28 · `02cc811`
- Flirt-Modus: in Freundes-Chats, die aus einem Match kommen, schaltet die Flamme oben im Chat zwischen normal und Flirt. Im Flirt-Modus siehst du alles und schreibst Flirt-Nachrichten; im normalen Chat bleibt der Flirt verborgen, ein Punkt an der Flamme zeigt neue Flirt-Nachrichten. Ersetzt die Zeile "Entdecken-Verlauf ausgeblendet"

## Build 166 · 2026-10-28 · `f6c1576`
- Nach dem Adden bleibt es ein Chat, aber der Flirt aus "Entdecken" ist im Freundes-Chat erst einmal ausgeblendet; oben im Chat kannst du ihn jederzeit einblenden. Abschaltbar unter Einstellungen > Chat > Nach dem Adden

## Build 165 · 2026-10-28 · `3f86068`
- Behoben: wer einer Einladung aus "Entdecken" folgte, konnte schreiben, obwohl der andere nur Matches zulaesst; die Nachrichten kamen still nicht an. Jetzt wartet die Eingabe kurz auf das Profil und zeigt dann ehrlich, ob erst eine Flamme noetig ist

## Build 164 · 2026-10-28 · `f8e851a`
- Betrieb: Jenkins baut auf Neben-Branches jetzt auch das echte Image zur Probe, deployt dort aber nie (wie bisher nur main)

## Build 162–163 · 2026-10-28 · `366ef79`, `90cb2fd`
- Technik: Umstieg auf Tailwind CSS 4 (behebt die gemeldeten Sicherheitshinweise in den Build-Werkzeugen); einige Abstaende sind minimal enger

## Build 161 · 2026-10-28 · `8d53162`
- Begrenzt geteilte Alben raeumen sich beim Empfaenger selbst auf: nach einer Ansicht sind auch die gespeicherten Bilder weg, und zeitlich begrenzte Alben loescht seine App zur Frist selbst, auch wenn du dann offline bist

## Build 160 · 2026-10-28 · `b93e303`
- Behoben: Alben mit 1x/2x/3x ansehen liessen sich nach dem Oeffnen noch 15 Minuten lang beliebig oft wieder oeffnen. Jetzt endet eine Ansicht mit dem Schliessen, und nach der letzten ist der Zugriff sofort weg

## Build 159 · 2026-10-28 · `fb52534`
- Behoben: entzogener Album-Zugriff kam bei Personen, die gerade offline waren, nicht an; sie behielten die Schluessel bis zum Ablauf. Der Entzug geht jetzt auch ueber den Server-Zwischenspeicher, und die Schluessel werden geloescht

## Build 158 · 2026-10-27 · `f552228`
- Sprachnachrichten: auf der Leiste springen (tippen oder ziehen) und schneller abspielen (1x, 1,5x, 2x)
- Behoben: beim Abspielen flackerten Play-Knopf und Leiste, sobald der Chat neu gezeichnet wurde
- Alben begrenzt teilen: beim Teilen im Chat waehlbar, ob normal oder nur 1x/2x/3x ansehen bzw. 15 min/1 h/24 h; danach endet der Zugriff von selbst. Begrenzt freigegebene Personen stehen mit ihrem Stand in der Alben-Verwaltung, ab 3 Personen eingeklappt

## Build 157 · 2026-10-27 · `72f3ef2`
- Neues Nachrichten-Menue: lange druecken (am PC Rechtsklick) zeigt oben die Reaktionen und darunter Antworten, Kopieren, Markieren und Loeschen
- Behoben: das Menue bzw. die Reaktionsauswahl ging manchmal gleich wieder zu, vor allem nachdem man vorher schon etwas gemacht hatte

## Build 156 · 2026-10-27 · `fedb140`
- Behoben: Album-Karten im Chat und die Vorschaubilder in der Alben-Verwaltung flackerten beim Neuzeichnen

## Build 155 · 2026-10-27 · `7c939f8`
- Alben im Profil aufgeraeumt: jedes Album als eigene Karte mit Vorschaubild, Einstellungen zum Aufklappen und einer Zeile pro Person (Gueltigkeit, Zugriff entziehen)

## Build 154 · 2026-10-27 · `c1e2b67`
- Behoben: Kontakte aus "Chat & Freunde" bekamen dein Entdecken-Profil (z. B. Alter), wenn du gerade in "Entdecken" warst, und umgekehrt. Jetzt zaehlt die Liste des Chats

## Build 153 · 2026-10-27 · `fbc3c72`
- Alben: Schluessel koennen jetzt auch eine Woche gelten, und die Gueltigkeit laesst sich pro Person festlegen (neben jeder Person im Album)

## Build 152 · 2026-10-27 · `fb962bd`
- Alben: pro Album waehlbar, wie die Vorschau im Chat aussieht: normal, unscharf oder ohne Bild

## Build 151 · 2026-10-27 · `877ac5b`
- Einladungslinks merken sich den Modus: wer sie oeffnet, landet in diesem Modus und der Chat bei beiden in derselben Liste. Ist der Bereich ausgeschaltet, erscheint nur ein Hinweis

## Build 149 · 2026-10-27 · `e300685`
- Behoben: die Profilfelder je Modus vom Server wurden verworfen; "Nur Chat" nutzt jetzt wie vorgesehen das schlanke Profil (Name und Status), eigene Profilfelder des Betreibers greifen wieder
- Betrieb: Profilfelder je Modus (inkl. Event mit "Aktueller Workshop") direkt in `compose.yaml`

## Build 147 · 2026-10-27 · `bade31f`
- Snap-Editor: einmal auf einen Text tippen, um ihn nachzubearbeiten (Text, Art, Hintergrund, Farbe)
- Snap-Editor: "Rueckgaengig" macht jetzt auch Zoomen/Drehen des Hintergrunds, Filter, Verschieben/Groesse/Drehung von Text und Emojis und das Loeschen per Doppeltippen rueckgaengig

## Build 146 · 2026-10-27 · `6c43427`
- Snap-Editor: verschiedene Textarten (klassisch, kursiv, Schreibmaschine, Handschrift, Neon) und ein Texthintergrund (abgedunkelt oder farbig)
- Snap-Editor: Filter fuer das Foto (Schwarz-Weiss, Farbenfroh, Rot) und die Uhrzeit als Sticker, frei platzierbar

## Build 145 · 2026-10-27 · `1afb32c`
- Snap-Editor: Text und Emojis mit zwei Fingern groesser/kleiner machen und drehen (erst ein Finger auf das Element, dann ein zweiter); bei 90 Grad rastet es ein. Mit zwei Fingern auf dem Hintergrund das Foto zoomen und drehen. Am PC: Mausrad beim Ziehen, mit Shift drehen
- Snap-Kamera: nach oben wischen oeffnet die Galerie jetzt ueberall im Bild; Snap/Bild wechseln per Wischen klappt auch am rechten Rand und in der Vorschau
- Behoben: beim Herunterziehen der Kontaktleiste im Chat lagen Nachrichten und Videos davor

## Build 144 · 2026-10-27 · `18936da`
- Neue Einstellung "Eigene Snaps behalten" (Medien > Snaps): nachdem der Empfaenger alles gesehen hat, kannst du deine Snaps und Secure Snaps noch eine Weile ansehen und speichern (Standard 1 Stunde)
- Behoben: Secure Snaps erscheinen jetzt bildschirmfuellend statt manchmal sehr klein und lassen sich mit zwei Fingern (am PC mit dem Mausrad) zoomen

## Build 143 · 2026-10-27 · `cd39256`
- Eigene Secure Snaps lassen sich nur ansehen, bis der Empfaenger alle Ansichten verbraucht hat; danach sind sie auch bei dir geloescht
- Behoben: baute ein Geraet die Verbindung neu auf, lehnte das andere sie nach einem Secure Snap manchmal ab und der Aufbau hing lange

## Build 142 · 2026-10-27 · `4351fba`
- Behoben: Videos und Bilder im Chat flackern nicht mehr, wenn der Chat neu gezeichnet wird (z. B. waehrend ein Video ankommt)
- Behoben: die erste Ansicht eines Secure Snaps war manchmal nur einen Augenblick lang zu sehen
- Behoben: eigene Secure Snaps lassen sich wieder ansehen
- Behoben: beim Oeffnen eines Secure Snaps wartete die App manchmal endlos auf die Freigabe; jetzt verbindet sie neu und fragt erneut

## Build 141 · 2026-10-27 · `871c50f`
- Snap-Editor: neuer Schalter neben den Werkzeugen, um ein Bild oder einen Snap als "nicht speicherbar" zu markieren

## Build 140 · 2026-10-27 · `ab295a5`
- Videos lassen sich jetzt auch speichern und teilen
- Neue Einstellung (Medien > Schutz): wer deine Bilder und Videos speichern darf, "Nur Freunde" (Standard) oder "Alle Chat-Partner". Eigene Medien kannst du immer speichern

## Build 139 · 2026-10-27 · `d4f81d1`
- Teilen nach OpenGrid: in der installierten App erscheint OpenGrid im Teilen-Menue anderer Apps; Fotos gehen nach "Senden an" direkt in den Chat, Text und Links landen im Eingabefeld

## Build 138 · 2026-10-27 · `fa71f61`
- Chat-Bilder im Chat- und Freunde-Bereich lassen sich jetzt auch ueber das Teilen-Menue des Geraets weitergeben, Speichern bleibt daneben

## Build 135 · 2026-10-26 · `46bdceb`
- Beim ersten Start waehlst du, was du willst: "Nur Entdecken", "Social" oder "Entdecken & Freunde". Einstellungen und Knoepfe anderer Bereiche verschwinden; bei "Nur Entdecken" gibt es kein Adden, auch nicht nach einem Match
- Bereich aendern oder alle Modi wieder einschalten: Einstellungen > Allgemein > App-Modus > Erweitert

## Build 133 · 2026-10-26 · `7cc0f6e`
- Deutsche Texte in der App mit echten Umlauten (ä, ö, ü, ß)
- Push-Benachrichtigungen erscheinen in der Sprache des Browsers (Deutsch oder Englisch)

## Build 132 · 2026-10-26 · `54406ec`
- Betrieb: Jenkins braucht keine `.env`-Datei mehr; Einstellungen pro Pipeline als Folder Properties, das TURN-Geheimnis als einzelnes Credential (die alte `.env` wird uebergangsweise weiter genutzt)

## Build 131 · 2026-10-26 · `5992b3f`
- Info-Seite fuer alle: was OpenGrid ist, erste Schritte, Funktionen, Privatsphaere, haeufige Fragen und Selbst betreiben, auf Deutsch und Englisch, wahlweise einfach erklaert oder mit Fachbegriffen; im Menue unter "Hilfe & Info" und beim Einrichten des Profils
- Betreiber koennen die Info-Seite auf eine eigene Subdomain legen (`INFO_HOST`, `APP_URL`)
- Changelog in der App mit derselben Darstellung wie die Info-Seite

## Build 130 · 2026-10-26 · `1fd59b0`
- Uebersetzungen jetzt mit festen Schluesseln in `i18n/de.properties` und `i18n/en.properties`; die App laedt nur noch die eingestellte Sprache
- Behoben: Platzhalter im Nachrichtenfeld und einige Texte (Profil einrichten, Bildbetrachter, Snap-Kamera) blieben im Englischen deutsch

## Build 129 · 2026-10-26 · `91a2aa8`
- Behoben: bauten beide Seiten gleichzeitig eine direkte Verbindung auf und hing der erste Versuch, kollidierten die Wiederholungen immer wieder; jetzt wartet eine Seite kurz
- Behoben: Nachrichten, die direkt nach dem Verbindungsaufbau ankamen, bevor der eigene Schluessel fertig war, gingen verloren (z. B. Profil-Anfragen, dann fehlten Name und Bild)

## Build 128 · 2026-10-26 · `f35f269`
- Einstellungen ohne Umwege: Zahnrad im Profil, oder vom Profil nach links wischen (wie ein vierter Tab); im Menue den Modus direkt umschalten statt Profil-Kopf und Einladen-Eintrag (doppelt zur Navigation und Chatliste)
- Behoben: nach dem Oeffnen eines Chats liess sich nicht mehr zwischen den Tabs wischen

## Build 127 · 2026-10-26 · `270baee`
- Menue neu: eigenes Profil und aktueller Modus oben, dazu Modus wechseln, Kontakt einladen, Einstellungen und Changelog (jetzt immer sichtbar); Abmelden und Version unten

## Build 126 · 2026-10-26 · `6c77237`
- Leere Listen und Ladeanzeigen ueberall im gleichen Stil; leere Chatliste mit Hinweis und "Kontakt einladen"
- Profil: Aenderungen zeigen unten "Nicht gespeichert" mit Verwerfen und Speichern (statt Knopf oben); Profilbild auf dem Smartphone direkt antippbar
- Englisch: auch alle Hinweis-Meldungen uebersetzt (fehlten bisher)

## Build 125 · 2026-10-26 · `e5d9463`
- Eingabeleiste aufgeraeumt: alle Knoepfe gleich gross und gut zu treffen, Eingabefeld gleich hoch, Platzhalter bleibt einzeilig
- Desktop: keine doppelte Avatar-Leiste mehr im Chat (die Chatliste steht daneben)

## Build 124 · 2026-10-26 · `7a5bea7`
- Englisch als zweite Sprache: Einstellungen > Allgemein > Sprache (Automatisch folgt dem Geraet); Betreiber koennen einen Standard vorgeben (`CLIENT_DEFAULTS.language`)
- Deutsche Oberflaeche jetzt durchgehend deutsch (Profilfelder, Grid, Benachrichtigungs-Knopf u. a. waren englisch)
- Uhrzeiten ueberall im 24-Stunden-Format; in der Chatliste "Gestern" statt Datum
- Behoben: beim Start konnte selten ein Skriptfehler auftreten, wenn die TURN-Konfiguration sehr schnell geladen war

## Build 123 · 2026-10-26 · `6d92cad`
- Einstellungen neu: Bereiche als Tabs (Allgemein, Privatsphaere, Chat, Medien, Darstellung), Schalter statt Kaestchen, jede Option mit kurzer Erklaerung; auf dem Smartphone deutlich kuerzer und besser zu bedienen
- Auswahlfelder ohne interne Kuerzel ("Alles fuer alle" statt "1 - Alles fuer alle")
- Behoben: nach einem Verbindungsabbruch kamen Videos, Originalbilder und der Rest langer Sprachnachrichten erst nach einer Minute; auf der neuen Verbindung werden sie jetzt sofort angefragt

## Build 122 · 2026-10-26 · `458a67f`
- Videos spielen jetzt im Vollbild wie der Bildbetrachter (Absender, Zeit und Laenge oben; nach unten wischen schliesst) statt im kleinen Fenster

## Build 120 · 2026-10-26 · `90af994`
- Sprachnachrichten bis 15 Minuten: die erste Minute kommt wie bisher auch offline an, der Rest nur ueber eine direkte Verbindung; beim Abhoeren wird er geholt und es geht nahtlos weiter
- Am Maximum stoppt die Aufnahme nur, es wird nichts mehr automatisch gesendet

## Build 119 · 2026-10-26 · `c4062d7`
- Sprachnachrichten: bei leerem Eingabefeld Mikrofon statt "Senden", bis 60 Sekunden, kommen auch offline ueber den Router-Cache an; Text darunter nur, wenn das Geraet lokal verschriftlichen kann
- Videos senden (bis 25 MB): der andere sieht sofort ein Vorschaubild, das Video selbst kommt nur ueber eine direkte Verbindung, nie ueber den Server
- Kontaktleiste im Chat nach unten ziehen oeffnet das Profil
- Wischen zum Antworten klappt auch im Leerraum neben der Nachricht
- Behoben: Wischen zum Antworten klappte oft nicht (Start auf dem kleinen Pfeil der Nachricht wurde ignoriert)
- Aufgaben-Skript: `scripts/archive-tasks.sh --open` holt offene Aufgaben aus dem Backlog aufs Board

## Build 117 · 2026-10-26 · `374c090`
- Behoben: ging die direkte Verbindung kurz vor dem Senden verloren (Kanal noch scheinbar offen), hing die Nachricht bis zum naechsten Abgleich; der Empfaenger bestaetigt jetzt jede direkte Nachricht, ohne Bestaetigung geht sie nach 5 Sekunden ueber den Router-Cache (meldet der Server den Partner offline, sofort)

## Build 116 · 2026-10-26 · `ba35ae7`
- Ungelesen-Badges: Zahl neuer Nachrichten an jedem Chat (Liste, Kontaktleiste, Schnellwechsel), Summe am Chat-Tab, im Seitentitel und am App-Symbol; Punkt am Listen-Wechsel, wenn die andere Liste Neues hat. Der Lesestand bleibt auf dem Geraet (keine Lesebestaetigung)

## Build 114 · 2026-10-26 · `509011e`
- Behoben: neue Chats (z. B. erste Nachricht ueber den Router-Cache) zeigten Name und Bild erst nach einem Klick aufs Profil; das Profil wird jetzt automatisch geholt, sobald der Absender online ist (sonst ueber andere verbundene Teilnehmer)

## Build 113 · 2026-10-26 · `bc1bc97`
- Behoben: auf dem Smartphone rutschte das Nachrichtenfeld nach dem Neuladen manchmal aus dem Bild (Kontaktleiste scrollte die ganze Seite mit, Scrollposition wurde wiederhergestellt); die Tastatur verkleinert jetzt den Chat statt ihn zu verdecken
- Behoben: der mitgelieferte coturn startete nicht (`--no-dtls` gibt es in coturn 4.18 nicht mehr), daher keine TURN-Relays; Image jetzt fest auf 4.18.0
- Betrieb: TURN-Pruefung direkt im Container (`docker compose exec open-grid node scripts/turn-check.mjs`)

## Build 108 · 2026-10-26 · `855be2c`
- Behoben: Deployment brach auf Jenkins-Agents ohne Docker-CLI ab; die Pipeline laedt sie jetzt bei Bedarf selbst und nutzt den eingehaengten Docker-Socket des Hosts statt TCP

## Build 107 · 2026-10-26 · `96ee539`
- Betrieb: automatisches Deployment per Jenkins (`Jenkinsfile`): bei jedem Push auf `main` Unit- und E2E-Tests, danach `docker compose up`; die App zeigt Build-Nummer und Commit an

## Build 106 · 2026-10-26 · `3be65f7`
- Betrieb: der TURN-Server (coturn) steckt jetzt mit in der `compose.yaml` (Profil `turn`), eine gemeinsame `.env` fuer beide; das separate `turn/compose.yml` entfaellt

## Build 105 · 2026-10-26 · `53229ee`
- Einmal-Snaps laufen nach dem ersten Ansehen ab: der Absender waehlt 15, 30 oder 60 Minuten oder "nie" (Standard 30 Minuten, vom Betreiber per `CLIENT_DEFAULTS` einstellbar); der Empfaenger sieht keine Restzeit

## Build 103 · 2026-10-25 · `fbf8733`
- Behoben: gelegentlich blieb der Schluesselaustausch nach dem Verbindungsaufbau haengen (Kanal offen, aber nicht verschluesselt nutzbar); KEY_HELLO wird jetzt bis zu viermal wiederholt
- Behoben: Freundschaftsanfragen und Flammen kamen ohne direkte Verbindung erst beim naechsten Chat-Abgleich an; jetzt wie Nachrichten nach 10 Sekunden ueber den Router-Cache
- Behoben: Nachrichten ueber den Router-Cache kamen bei offener App ohne Push erst nach dem Neuladen an; der Server gibt einem online Empfaenger jetzt sofort Bescheid (`CACHE_WAITING`, ohne Inhalt), beim Zurueckkehren in die App wird ebenfalls abgeholt
- Behoben: Bilder im Chat liessen den Verlauf beim Laden springen; neue Bilder bringen ihre Groesse mit und der Platz ist vorher reserviert (aeltere bekommen einen Platzhalter)

## Build 102 · 2026-10-25 · `6729969`
- Knopf neben dem Titel der Chatliste wechselt zwischen "Grid & Event" und "Chat & Freunde" (wechselt den App-Modus oder zeigt nur die andere Liste; abschaltbar)
- Betreiber koennen Standardwerte fuer Einstellungen vorgeben (`CLIENT_DEFAULTS`)
- Behoben: geht ein Verbindungsangebot verloren, blieb P2P bis zum Neuladen weg; jetzt wird nach 8 bzw. 20 Sekunden neu angeboten
- Behoben: Chrome bot "Seite uebersetzen" an (die Leiste verdeckte auf Android das Nachrichtenfeld); die App ist jetzt als deutsch markiert und nicht uebersetzbar

## Build 101 · 2026-10-25 · `442486d`
- Mehrere Bilder aus der Galerie auf einmal auswaehlen: jedes wird ein eigener Snap, ein Bild oder ein Foto-Status
- Mehrere ungesehene Snaps hintereinander ansehen: weiter per Doppeltippen, seitlich wischen oder nach oben wischen (einstellbar); unten steht, wie viele noch kommen
- Behoben: Einmal-Snaps zaehlen die Ansicht jetzt schon beim Oeffnen; Neu laden oder Schliessen der App waehrend des Ansehens gibt keine zusaetzliche Ansicht

## Build 100 · 2026-10-25 · `3fc8877`
- "Original senden" beim Bild: volle Qualitaet (bis 4096 px, ohne Standort-Metadaten), nur direkt per P2P/TURN, nie ueber den Server; der Empfaenger sieht zuerst die Vorschau, dann das Original
- Speichert der Empfaenger einen Snap, sieht der Absender "vom Empfaenger gespeichert" und bekommt einen Hinweis
- Behoben: nach dem Neuladen in einem Chat konnte die Chat-Ansicht auf "Chat wird geladen" stehen bleiben; der Chat wird jetzt notfalls am Ende des Starts erneut geoeffnet

## Build 99 · 2026-10-25 · `42df43e`
- Behoben: im Snap nach unten wischen lud die Seite neu (Snap weg); jetzt schliesst es den Snap

## Build 98 · 2026-10-25 · `6f4f7fa`
- Behoben: Neu laden in einem Chat zeigte auf dem Smartphone erst einige Sekunden die Chatliste; jetzt sofort die Chat-Ansicht, der Chat oeffnet vor Service Worker und Verbindungsaufbau

## Build 97 · 2026-10-25 · `dd8c150`
- Behoben: Bildbetrachter flackerte beim seitlichen Wischen und zeigte kurz das vorige Bild

## Build 96 · 2026-10-25 · `dac6314`
- Behoben: nach dem Senden war das Nachrichtenfeld nicht mehr ausgewaehlt (auf dem Smartphone ging die Tastatur zu)

## Build 95 · 2026-10-25 · `50b826c`
- Changelog nach Builds (Commits) statt nach Tagen

## Build 94 · 2026-10-25 · `bd3daac`
- Smartphone: der Kopf der Chatliste bleibt oben stehen und laesst sich nicht mehr wegscrollen

## Build 93 · 2026-10-25 · `d3199c3`
- Snap-Kamera: "Als Bild senden" (seitlich wischen oder Knopf am rechten Rand) schickt ein normales, dauerhaftes Bild statt eines Einmal-Snaps

## Build 92 · 2026-10-24 · `f820bac`
- In "Chat & Freunde"-Chats kein Album-Knopf mehr; lange auf "Snap" druecken laesst ihn erscheinen

## Build 91 · 2026-10-24 · `1caafab`
- Hochziehen im Chat: neue Option "Chat auswaehlen" (Quick-Switcher mit allen Chats der Liste)

## Build 90 · 2026-10-24 · `9f81216`
- Smartphone: Kopf der Chatliste (Titel, Status, Einladen) als zweiter Header mit Trennlinie ueber die volle Breite

## Build 89 · 2026-10-24 · `28750ac`
- Changelog im Menue (nur im Debug-Modus)

## Build 88 · 2026-10-24 · `982fbd2`
- Im Chat am Ende hochziehen: einstellbare Aktion (Seite neu laden, naechster Chat, Snap, Album); Seite neu laden ohne Banner

## Build 87 · 2026-10-24 · `745017e`
- Chat bleibt beim Oeffnen und Senden unten; wer weit oben liest, behaelt die Position und bekommt "nach unten"

## Build 86 · 2026-10-24 · `55dcd9f`
- Smartphone: Chatliste ohne umgebende Box
- WLAN-Symbol aus der obersten Leiste entfernt
- Frisch aufgebaute P2P-Verbindungen werden beim Neuverbinden nicht mehr abgebrochen

## Build 85 · 2026-10-24 · `78ef103`
- Schnell zwischen Chats derselben Liste wechseln: Avatar-Leiste, Pfeile oder Wischen auf der Kontaktleiste, abschaltbar
- Behoben: P2P ging nach dem Hintergrund verloren, beide Seiten nutzten den Router-Cache bis zum Neuladen (Heartbeat fuer die Signaling-Verbindung)

## Build 84 · 2026-10-24 · `1a4f318`
- Behoben: Chatliste ging auf dem Smartphone ueber den Bildschirmrand
- Behoben: Kurzstatus auf dem Smartphone abgeschnitten
- Alben-Karte im Chat-Modus ohne eigene Alben ausgeblendet
- Offline-Symbol: WLAN statt Stecker

## Build 83 · 2026-10-24 · `780d34e`
- Status fuer Freunde: Text oder Foto fuer 24 Stunden, Kurzstatus neben dem Online-Punkt, "Status nur direkt"

## Build 82 · 2026-10-24 · `d17d683`
- Freunde im Chat- und Freunde-Modus: Adden, Annehmen, Ablehnen; nach einem Grid-Match ebenfalls (per Profil abschaltbar)
- Getrennte Chatlisten "Grid & Event" und "Chat & Freunde"
- Behoben: Chat-Regeln (Nachrichtenlimit, Bilder) kamen beim anderen nie an

## Build 81 · 2026-10-24 · `218cb7d`
- Snap-Kamera im Vollbild mit Licht, Gesten (runter schliessen, hoch Galerie, doppelt tippen Kamera wechseln, zwei Finger Zoom) und Editor (zeichnen, Text, Emojis)

## Build 80 · 2026-10-24 · `389f98b`
- Bilder werden per Canvas angezeigt; Chat-Bilder lassen sich nur im Chat- und Freunde-Modus speichern
- Spur-Wasserzeichen abschaltbar; Weitergabe von Alben nur mit Zugangsticket

## Build 79 · 2026-10-24 · `c906aaf`
- Profilbilder und Alben auch von anderen Teilnehmern laden, wenn der Besitzer offline ist

## Build 78 · 2026-10-24 · `d28de59`
- Album-Schluessel: Gueltigkeit und vorab gelieferte Epochen pro Album einstellbar, Standard in den Einstellungen

## Build 77 · 2026-10-24 · `829475e`
- Nachrichtenfeld mehrzeilig (bis 5 Zeilen); Offline-Symbol statt Banner; Desktop-Chat als feste Box

## Build 74 · 2026-10-23 · `22677ed`
- Strikte Content-Security-Policy ohne Inline-Skripte; End-to-End-Tests im Repo

## Build 73 · 2026-10-23 · `090fc02`
- App startet auch, wenn einzelne Teile nicht laden; Fehler im Hintergrund werden protokolliert

## Build 72 · 2026-10-23 · `a572262`
- P2P-Nachrichten werden vor der Verarbeitung geprueft; Alben verschluesselt gespeichert; Speicher aufraeumen; verwaiste Zugangsdaten werden nach 180 Tagen geloescht

## Build 71 · 2026-10-23 · `2f46a56`
- Push nur an bekannte Push-Dienste, Rate-Limits, Queue-Quoten, Logs ohne Standort und IP, Sicherheits-Header

## Build 70 · 2026-10-23 · `675c9f5`
- Club-/LAN-Modus und eigener STUN-Server statt Google

## Build 69 · 2026-10-23 · `10522da`
- Alben v2 mit rollenden Schluesseln (auch ueber den Router-Cache)

## Build 68 · 2026-10-23 · `b213ae8`
- Profil-Schema pro App-Modus und automatischer Profil-Austausch

## Build 67 · 2026-10-23 · `8543720`
- Akzentfarbe per Farbrad, Hell/Dunkel

## Build 66 · 2026-10-23 · `66697d3`
- Kontaktleiste mit Menue, Vorschau der letzten Nachricht, groessere Reaktionen, Snaps fuer Absender speicherbar, Grid laedt bei wenig Leuten automatisch weiter

## Build 65 · 2026-10-23 · `0b9bf86`
- Verbesserungen

## Build 64 · 2026-10-23 · `c770a0f`
- Verbesserungen

## Build 63 · 2026-10-23 · `0db6375`
- Verbesserungen

## Build 61 · 2026-10-23 · `0d27efc`
- App-Modi (Grid, Chat, Freunde, Event), Einladungslinks mit QR-Code

## Build 60 · 2026-10-23 · `6686413`
- Behoben: Absturz beim Start

## Build 59 · 2026-10-23 · `2e5da9c`
- App-Icons, Wischgesten (antworten, Aktionen, Herz, Tabs wechseln, Fenster schliessen), Kopieren

## Build 58 · 2026-10-23 · `840764d`
- Kleinerer Nachrichten-Pfeil, Filter in der Medienuebersicht, App funktioniert offline

## Build 57 · 2026-10-23 · `d810a32`
- Flammen, Matches, Chat-Berechtigungen und Profil-Sichtbarkeit

## Build 56 · 2026-10-23 · `17b2458`
- Nachrichten-Aktionen ueber den aeusseren Pfeil auf- und zuklappen

## Build 55 · 2026-10-23 · `ad7c9c9`
- Online-Status fuer Chat-Partner unabhaengig vom Grid

## Build 54 · 2026-10-23 · `2ed2df1`
- Fluessigerer Bildbetrachter, Schriftgroesse im Chat, Einmal-Snaps mit Wiederholung, Touch-Aktionen

## Build 53 · 2026-10-23 · `30fa09f`
- Rollende Album-Schluessel, Wasserzeichen und Secure Snaps

## Build 52 · 2026-10-23 · `83959d1`
- Untere Leiste repariert, groessere Nachrichten-Aktionen, Bildbetrachter

## Build 51 · 2026-10-23 · `8f1c4ab`
- Snap-Kamera, Medienuebersicht und private Alben

## Build 50 · 2026-10-23 · `f286fb8`
- Eigene Adressen pro Chat, Antworten, Reaktionen, Markieren und Suche im Chat

## Build 49 · 2026-10-23 · `3de5395`
- Grid-Ringe mit Entfernungsgruppen, unsichtbarer Modus, Adresssuche

## Build 48 · 2026-10-23 · `842c852`
- Online-Status, Zustellhinweise und Anzeige "hat den Chat offen"

## Build 45 · 2026-10-22 · `2e3ddec`
- Mobile Oberflaeche mit Menue und Debug-Modus

## Build 44 · 2026-10-22 · `3530481`
- Aufraeumen: App-Code in Module aufgeteilt

## Build 42 · 2026-10-22 · `f712467`
- Web Push fuer Nachrichten ueber den Router-Cache

## Build 41 · 2026-10-22 · `62d7c96`
- Profile ueber andere Teilnehmer abrufen (Schwarm)

## Build 40 · 2026-10-22 · `137f340`
- Behoben: Anmeldung im Grid und TURN

## Build 39 · 2026-10-22 · `a728bf8`
- Behoben: Anmeldung im Grid und TURN

## Build 38 · 2026-10-22 · `5169ed2`
- Konfiguration ueber Umgebungsvariablen

## Build 37 · 2026-10-22 · `7008c94`
- Behoben: Anmeldung im Grid

## Build 36 · 2026-10-22 · `a07b490`
- Behoben: Anmeldung im Grid

## Build 35 · 2026-10-22 · `70c0461`
- Behoben: Anmeldung im Grid

## Build 34 · 2026-10-22 · `21b5233`
- Behoben: Anmeldung im Grid

## Build 33 · 2026-10-22 · `46ec1a1`
- Anmeldung beim Server mit geschuetztem Token

## Build 32 · 2026-10-22 · `0bc2deb`
- Profile werden signiert und geprueft

## Build 31 · 2026-10-22 · `ffc5315`
- Profil-Korrekturen

## Build 30 · 2026-10-22 · `35bfdd7`
- Profil-Korrekturen

## Build 29 · 2026-10-22 · `f3fffa8`
- Profil-Cache beachtet Version und Zeitstempel

## Build 28 · 2026-10-22 · `bc0f5a0`
- Profile werden signiert und geprueft

## Build 27 · 2026-10-22 · `483bdee`
- Behoben: Galerie zeigte alte Bilder beim Profilwechsel

## Build 26 · 2026-10-22 · `d1a15b5`
- Docker Compose mit .env

## Build 25 · 2026-10-22 · `be1dcf3`
- TURN-Server nutzbar

## Build 24 · 2026-10-22 · `9e746f3`
- Netzwerk-Konfiguration

## Build 23 · 2026-10-22 · `d464858`
- Schnellere Offline-Erkennung, unsichtbarer Modus

## Build 22 · 2026-10-21 · `8d149d0`
- Bildergalerien im Profil

## Build 21 · 2026-10-21 · `cbd9e8d`
- Bilder

## Build 20 · 2026-10-21 · `59c7d1a`
- Bilder

## Build 19 · 2026-10-21 · `4543af6`
- Blockieren: unsichtbar werden funktioniert

## Build 18 · 2026-10-21 · `b255967`
- Blockieren: Chat leeren und unsichtbar werden

## Build 17 · 2026-10-21 · `c919475`
- Blockieren ueberarbeitet

## Build 16 · 2026-10-21 · `c99ae43`
- Chat loeschen und blockieren (gespeichert auf dem Server)

## Build 15 · 2026-10-21 · `96f4291`
- Docker-Betrieb und Server-Grundfunktionen

## Build 12 · 2026-10-21 · `a6492a3`
- Profile verschluesselt zwischengespeichert, Online-Status verbessert

## Build 11 · 2026-10-21 · `9d1551d`
- Profile werden gespeichert, Online-Status verbessert

## Build 10 · 2026-10-21 · `9d6ba05`
- Grid verbessert, Signaling verbessert

## Build 9 · 2026-10-21 · `1871f30`
- Eindeutige Geraete-ID, stabilere Signaling-Verbindung

## Build 8 · 2026-10-21 · `cfb5369`
- Frei definierbares Profil-Schema, Debug-Funktionen

## Build 7 · 2026-10-21 · `84be2bf`
- Dokumentation und Richtlinien

## Build 6 · 2026-10-21 · `0345cb2`
- Erster Prototyp: Build-Konfiguration

## Build 5 · 2026-10-21 · `d14d264`
- Erster Prototyp: Build-Konfiguration

## Build 4 · 2026-10-21 · `9a90934`
- Erster Prototyp: Build-Konfiguration

## Build 3 · 2026-10-21 · `faa3ab0`
- Erster Prototyp

## Build 2 · 2026-10-21 · `706e7a0`
- Erster Prototyp

## Build 1 · 2026-10-21 · `8212eed`
- Projekt angelegt
