---
title: 3DBE Schnellstart
accent: Vom ZIP zur ersten Kamerafahrt
kicker: 3DBE · 3D BLOCKOUT EDITOR · WINDOWS
lead: Diese Anleitung bringt dich in etwa zehn Minuten vom entpackten Ordner zum ersten exportierten Blockout-Video. Du brauchst kein Entwicklerwissen. Alles, was 3DBE zum Laufen braucht, liegt im Paket.
foot: 3DBE Schnellstart
meta: Stand = 18. Dezember 2026 | Version = 0.18.0 | Für = Einsteiger
cover: media/themes/editor-nebula.png
---

# Starten

> **TL;DR:** Ordner an einen festen Platz legen, Doppelklick auf `Start 3DBE.cmd`, das schwarze Fenster offen lassen. Der Editor öffnet sich im Browser.

## Was im Paket liegt

| Teil | Wofür |
|---|---|
| `Start 3DBE.cmd` | startet den Editor |
| `app\` | der Editor mit fünf Beispielszenen |
| `runtime\` | Node.js, ffmpeg und ffprobe; hier startest du nichts |
| `Anleitung 3DBE.html` | diese Anleitung zum Klicken |

Du musst nichts installieren. Voraussetzung ist Windows 10 oder 11 mit Microsoft Edge oder Google Chrome. Edge ist auf jedem Windows vorhanden.

## Die drei Schritte

1. Das ZIP freigeben, bevor du es entpackst: Rechtsklick auf die ZIP-Datei, „Eigenschaften“, unten den Haken bei „Zulassen“ setzen, „OK“. Fehlt der Haken, ist nichts zu tun.
2. Das ZIP entpacken und den Ordner an einen festen Platz legen, zum Beispiel `C:\3DBE`. Nicht direkt aus dem ZIP starten.
3. Doppelklick auf `Start 3DBE.cmd`.
4. Ein schwarzes Fenster erscheint und bleibt offen. Nach zwei Sekunden öffnet sich der Editor im Browser unter `http://localhost:5811`.

> **Achtung:** Beim ersten Start meldet Windows eventuell „Der Computer wurde durch Windows geschützt“. Klicke auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“. Die Meldung kommt, weil die Startdatei keine gekaufte Signatur trägt.

## Wenn Windows die Startdatei nicht öffnet

Windows markiert Dateien aus dem Internet und sperrt dann Startdateien. Das zeigt sich als Meldung wie „kann nicht geöffnet werden“, oder die Datei öffnet sich als Text im Editor, statt zu starten. Schritt 1 oben verhindert das. Ist der Ordner schon entpackt, hebst du die Sperre so auf:

1. Im Explorer den entpackten 3DBE-Ordner öffnen, in die Adresszeile klicken, `powershell` tippen und Enter drücken.
2. Diesen Befehl eingeben und Enter drücken:

```powershell
Get-ChildItem -Recurse | Unblock-File
```

3. Danach `Start 3DBE.cmd` erneut doppelklicken.

Öffnet sich die Datei weiter als Text im Editor, ist auf dem Rechner der Dateityp `.cmd` umgestellt. Dann Rechtsklick auf `Start 3DBE.cmd` und „Öffnen“ wählen, nicht „Bearbeiten“ und nicht „Öffnen mit“.

## Beenden

Das schwarze Fenster schließen. Es ist der Server des Editors: Solange es offen ist, läuft 3DBE. Ein zweiter Doppelklick auf die Startdatei öffnet nur die Seite erneut.

# Die ersten zehn Minuten

> **TL;DR:** Szene öffnen, abspielen, Kamera ändern, einen Ausschnitt wählen, als Video exportieren. Das kostet nichts und sendet nichts.

## Wozu 3DBE da ist

Du baust in einer groben 3D-Szene eine exakte Kamerafahrt. Das Ergebnis ist ein graues Vorlagevideo, das Blockout. Ein Videomodell wie Seedance 2.5 bekommt es als Kameravorlage und folgt der Fahrt, statt sie zu erraten.

## Erste Runde

1. Auf der Startseite die Szene **Street POV** öffnen.
2. Unten in der Werkzeugzeile den runden **Play**-Knopf drücken. Rechts oben siehst du das Bild der Kamera, links die Szene von außen.
3. Den Abspielkopf in der Zeitleiste an eine Stelle ziehen, die Kamera in der 3D-Ansicht bewegen und mit **Set key** festhalten. Mit eingeschaltetem **Auto-key** entsteht der Key von selbst.
4. Strg+Z nimmt jeden Schritt zurück.

## Szenen ordnen

Auf der Startseite stehen oben zwei Karten zum Anlegen, darunter vier Reiter: **My scenes**, **Generations**, **Assets** und **Template Library**. Unter „My scenes“ liegt jede deiner Szenen als Kachel mit Bild.

| Du willst | So geht es |
|---|---|
| eine Szene als Favorit merken | Stern an der Kachel anklicken, ein zweiter Klick nimmt ihn weg |
| Szenen farbig markieren | Farbpunkt an der Kachel, dann eine der fünf Farben. Der leere Kreis entfernt die Marke. |
| umbenennen, kopieren, in eine Sammlung legen, archivieren, löschen | Knopf „⋯“ an der Kachel |
| eine Szene wiederfinden | Suchfeld, die Filter darüber, Sortierung nach Datum, Name oder Farbe |

Löschen ist nie endgültig: Die Szene wandert in den Ordner `app\projects\_trash`, und direkt nach dem Löschen bietet die Seite „Undo“ an. Im Editor öffnet **Umschalt+S** dieselbe Übersicht als Fenster.

## Figuren, Orte und Requisiten einmal anlegen

Was in vielen Szenen vorkommt, legst du einmal an: Startseite, Reiter **Assets**. Es gibt drei Arten.

| Art | Was sie enthält |
|---|---|
| **Character** | Bilder, eine Stimme, Videos |
| **Location** | Bilder des leeren Orts, die Hauptansicht zuerst |
| **Prop** | Bilder des Gegenstands allein |

1. Oben die Art wählen (Characters, Locations, Props) und auf **+** drücken.
2. Namen eintippen, **Create** drücken.
3. Dateien auf das gestrichelte Feld ziehen.
4. Im Editor **Cast** öffnen, eine Figur, ein Objekt oder einen Ort wählen oder anlegen, bei „Asset library“ das Asset wählen und **From library** drücken, dann „Save“. Angeboten werden nur Assets der passenden Art.

Für einen Character gilt:

| Was du hineinlegst | Was eine Szene davon mitnimmt |
|---|---|
| Bilder: JPG, PNG, WebP | das Hauptbild und bis zu acht weitere |
| Stimme: MP3, WAV, M4A bis 30 s | eine Stimme |
| Video mit Ton (Voicesheet): MP4 oder MOV, 2 bis 30 s | 3DBE zieht daraus die Stimme und ein Standbild. Beides geht mit. |
| weitere Videos (Bewegung, Gang, Gestik) | gehen als Kopie in die Szene. Gesendet werden sie erst, wenn du sie im Entwurf hinzufügst. |

„From library“ füllt nur leere Felder. Was du im Cast schon getippt hast, bleibt stehen. Die Szene bekommt Kopien der Dateien: Änderst oder löschst du die Figur später in der Bibliothek, sendet eine bestehende Szene unverändert. Der Cast zeigt dann „The library changed“ und bietet „Update from library“ an.

### Videos einer Figur als Referenz mitsenden

Auf **Check it and send** stehen unter „Sent with the take“ die Videos der Figuren dieser Szene. Ein Video geht nur mit, wenn du **Add** drückst.

- Das Video bekommt eine Marke (`@Video2`, `@Video3` …) und eine Zeile im Prompt. `@Video1` ist immer dein Blockout.
- Daneben steht, was das Video kostet. Bei Tein und Magnific zählt jede Sekunde eines Referenzvideos wie eine Sekunde des Takes.
- **Remove** nimmt das Video und seine Zeile wieder heraus.
- Steht statt **Add** ein Grund da, passt das Video nicht: Tein nimmt Blockout und Referenzvideos zusammen nur bis 30 Sekunden.

| Anbieter | Referenzvideos |
|---|---|
| Tein | ja, zusammen mit dem Blockout bis 30 s |
| Higgsfield | ja. Der Preis wird nach dem Hochladen noch einmal gefragt; liegt er höher als angezeigt, stoppt die Sendung ohne Belastung und zeigt den neuen Preis. |
| Magnific | ja |
| Topview, ComfyUI, Frames-Modus | nein. Die Seite sagt es, statt das Video still wegzulassen. |

## Einen kürzeren Clip wählen

Die Szene ist 30 Sekunden lang. Auf dem Lineal der Zeitleiste liegt ein blaues Band, das Take-Fenster. Es bestimmt, welcher Teil gerendert, bepreist und gesendet wird.

| Geste | Wirkung |
|---|---|
| Ende des Bands ziehen | Fenster kürzen oder verlängern, mindestens 1 Sekunde |
| Band in der Mitte ziehen | Fenster verschieben, Länge bleibt |
| Doppelklick auf das Band | wieder der ganze Take |
| Taste X | Fenster auf den Shot unter dem Abspielkopf |

Links unter „Shots“ steht zum Beispiel „Take 10:00 of 30:00“: zehn Sekunden von dreißig.

## Als Video exportieren

1. Oben rechts auf **Export blockout** klicken.
2. Die erste Zeile im Menü nennt das Fenster, zum Beispiel „Window 2.0–12.0 s“.
3. Eine Ansicht wählen. **Neutral** ist die Fassung, die das Videomodell bekommt.
4. Der Knopf zeigt den Fortschritt, danach startet der Download von selbst.

Die Datei liegt im Download-Ordner und zusätzlich unter `app\projects\<szene>\exports\`. Dieses Video kannst du in jeder Anbieter-App von Hand als Referenz hochladen.

# Eigene Szene bauen lassen

> **TL;DR:** Ist Claude Code auf deinem Rechner installiert und angemeldet, drückst du auf der Startseite **Build with Claude**: 3DBE startet den Bau selbst und zeigt, was Claude gerade tut. Ohne Claude Code kopierst du die Nachricht von der Startseite und fügst sie in deinen eigenen Agenten ein, der im Ordner `app` geöffnet ist. Solange nichts davon passiert ist, steht dort „Waiting for your agent“ und es läuft nichts.

## Was auf der Startseite passiert

Links unter „Write your 30-second video“ tippst du deine Idee und drückst „Build my video“. 3DBE legt dafür einen Projektordner an. Danach hast du zwei Wege. Beide nutzen dein eigenes Claude Code mit deinem eigenen Claude-Konto.

## Weg A: Build with Claude

Der Knopf **Build with Claude** erscheint über den drei Schritten, sobald 3DBE Claude Code auf deinem Rechner findet (siehe „Claude Code, Lucia und der Prompt-Schreiber“).

1. Bei „Model“ nichts ändern („Your default“) oder ein Modell wählen. Opus baut am gründlichsten, Haiku am schnellsten.
2. **Build with Claude** drücken.
3. Die Zeile darunter zeigt, was Claude gerade tut, und die Minuten. Darunter wächst die Bauansicht mit den sieben Schritten und den ersten Standbildern.
4. Ist die Szene fertig, wird „Open in the editor“ anklickbar.

**Stop** bricht den Bau ab. Was bis dahin entstanden ist, bleibt im Projektordner, und „Try again with Claude“ setzt neu an.

| Gut zu wissen | |
|---|---|
| Was der Lauf darf | Lesen, Dateien nur in diesem einen Projektordner ändern, die Szene prüfen und Standbilder rendern. Mehr nicht: kein anderer Ordner, kein Videoanbieter, kein Netz für die gebaute Seite. |
| Dauer | meist 10 bis 20 Minuten, nach 45 Minuten endet der Lauf von selbst |
| Kosten | Kontingent deines Claude-Kontos. Bei Tein, Seedance oder einem anderen Videoanbieter kostet er nichts. |
| Wie viele gleichzeitig | einer. Eine zweite Szene wartet, bis die erste fertig oder gestoppt ist. |
| Löschen und Kopieren | geht für diese Szene erst wieder, wenn der Bau beendet ist |

## Weg B: Die Nachricht in deinen eigenen Agenten einfügen

Ohne den Knopf, oder wenn du dem Agenten beim Bauen selbst zusehen und antworten willst:

1. Auf der Startseite bei „Copy this message“ auf **Copy** klicken.
2. Im Explorer den Ordner `app` in deinem 3DBE-Ordner öffnen, in die Adresszeile klicken, `powershell` tippen und Enter drücken. Das blaue Fenster startet direkt in diesem Ordner.
3. Im blauen Fenster `claude` eingeben und Enter drücken.
4. Die kopierte Nachricht einfügen (Strg+V) und Enter drücken.
5. Claude Code fragt zwischendurch nach Erlaubnis für Dateien und Befehle im Ordner. Zustimmen, sonst bleibt es stehen.
6. Zurück im Browser zeigt die Startseite den Fortschritt. Ist die Szene fertig, wird „Open in the editor“ anklickbar.

> **Achtung:** Claude Code muss im Ordner `app` laufen, nicht eine Ebene darüber. Dort liegt die Bauanleitung `BUILD-PROMPT.md`, auf die sich die Nachricht bezieht. Im falschen Ordner findet Claude die Datei nicht.

Auch dieser Weg dauert etliche Minuten und verbraucht Kontingent deines Claude-Kontos. Bei Tein, Seedance oder einem anderen Videoanbieter kostet er nichts: Die Bauanleitung verbietet dem Agenten jeden bezahlten Aufruf. Der Unterschied zu Weg A: Hier hat dein Agent die Rechte, die du ihm im Fenster gibst, bei Weg A legt 3DBE sie fest.

Solange keiner der beiden Wege läuft, steht auf der Seite „Waiting for your agent“ und es passiert nichts.

## Was „Claude chat“ in den Settings ist

Unter Settings steht der Punkt „Claude chat“ mit „Connect Tein“. Das ist etwas anderes: eine freiwillige Verbindung, mit der ein Claude-Chat Bilder und Videos bei Tein erzeugen kann. Für das Bauen einer Szene, für Lucia und für den Prompt-Schreiber brauchst du sie nicht.

# Eigene Konten und bezahltes Senden

> **TL;DR:** 3DBE sendet nur mit deinen eigenen Konten und nur, wenn du den Schieber neben dem Sendeknopf selbst einschaltest. Er ist bei jedem Start aus und springt nach jeder Sendung zurück.

## Anbieter einrichten

Oben rechts **Settings** öffnen, dann **Video platforms**. Dort stehen Tein, Higgsfield, Topview, Magnific, OpenArt und der lokale Weg über ComfyUI. Jeder Anbieter hat dort seine eigene Einrichtung: Schlüssel eintragen oder anmelden, dann mit **Check** prüfen. „Check“ fragt den Anbieter nur, ob die Verbindung steht, und kostet nichts.

Deine Schlüssel liegen verschlüsselt in deinem Windows-Benutzerprofil, nie im Ordner von 3DBE. Du kannst den Ordner also weitergeben oder löschen, ohne einen Schlüssel mitzugeben.

## Der Weg einer Sendung

1. Im Editor **Generate** klicken. Es entsteht ein Entwurf mit Prompt, Referenzen und dem gewählten Fenster.
2. Auf der Entwurfsseite den Abschnitt **Check it and send** öffnen.
3. Anbieter wählen und den Preis lesen. Er rechnet mit der Länge des Fensters.
4. Unten neben dem Sendeknopf den Schieber **Paid sending** einschalten. Erst dann wird der Sendeknopf farbig und anklickbar.
5. Senden und den Preis bestätigen.

Der Schieber springt nach jeder Sendung von selbst auf „off“ zurück. Ein Schub ist also genau eine bezahlte Sendung.

> **Achtung:** Mit eingeschaltetem Schieber kostet der nächste Lauf Geld oder Credits bei deinem Anbieter. Lies den Preis vor jeder Bestätigung. Ohne den Schieber kann 3DBE nichts Bezahltes auslösen.

### Den Prompt mit Lucia überarbeiten

Auf **Check it and send** öffnet **Revise with Lucia** den Prompt zum Bearbeiten, mit Lucias Kasten darunter.

- **Defuse copyright** ersetzt Marken, Titel und echte Namen durch neutrale Beschreibungen.
- **Shorten** kürzt den Prompt, bei Anbietern mit Zeichengrenze auf diese Grenze.
- **Defuse faces and content** entschärft, was Inhaltsfilter ablehnen.
- Im Feld daneben schreibst du eine eigene Anweisung und drückst **Ask Lucia**.

Lucia ändert nichts von selbst. Sie zeigt einen Vorschlag: Grün ist neu, Rot fällt weg. **Accept** übernimmt und speichert ihn, **Undo** holt den alten Text zurück. Lehnt ein Anbieter eine Sendung wegen Copyright oder Inhalt ab, steht neben der Meldung **Fix with Lucia**. Der Lauf geht über dein eigenes Claude Code und sendet nichts an einen Videoanbieter.

## Ohne Senden arbeiten

**Export package** auf der Entwurfsseite schreibt alles, was eine Sendung bräuchte, in einen Ordner: Vorlagevideo, Prompt, Referenzbilder und eine Anleitung zum Hochladen von Hand. Das kostet nichts.

# Claude Code, Lucia und der Prompt-Schreiber

> **TL;DR:** Der Editor läuft ohne Claude Code. Mit Claude Code kommen Lucia, der Prompt-Schreiber und die Kamera-Kritik dazu.

3DBE sucht beim Start das Programm `claude` auf deinem Rechner. Ist es da, nutzen diese Funktionen dein eigenes Claude-Konto:

| Funktion | Was sie tut |
|---|---|
| Lucia | die Assistentin im Editor: beantwortet Fragen und ändert auf Zuruf Kamera und Zeitleiste |
| Prompt-Schreiber | schreibt den Prompt zum Entwurf aus Szene, Shots und Notizen |
| Kamera-Kritik | sieht sich die Fahrt an und legt Hinweise als Notizen ab |

## Wenn Claude Code nicht gefunden wird

So sieht es aus: Lucia, der Prompt-Schreiber oder die Kamera-Kritik melden „Claude Code was not found on this computer“. Der Rest des Editors läuft normal weiter.

Die Ursache ist fast immer dieselbe: Claude Code ist zwar installiert, aber Windows findet das Programm `claude` nicht mehr. Das prüfst du in einer Minute.

1. Windows-Taste drücken, `powershell` tippen, Enter. Es öffnet sich ein blaues Fenster.
2. Diesen Befehl eintippen und Enter drücken:

```powershell
claude --version
```

| Was erscheint | Bedeutung | Was du tust |
|---|---|---|
| eine Versionsnummer, zum Beispiel `2.1.4 (Claude Code)` | Claude Code ist da | 3DBE neu starten: schwarzes Fenster schließen, Startdatei doppelklicken |
| roter Text, „claude“ wurde nicht erkannt | Windows findet Claude Code nicht | Claude Code neu installieren, siehe unten |

## Claude Code neu installieren

1. Im selben blauen Fenster diesen Befehl eingeben. Er ist der offizielle Installer von Anthropic:

```powershell
irm https://claude.ai/install.ps1 | iex
```

2. Das blaue Fenster schließen und ein neues öffnen. Erst ein neues Fenster kennt den neuen Pfad.
3. Noch einmal `claude --version` eingeben. Jetzt muss eine Versionsnummer erscheinen.
4. Einmal `claude` eingeben und anmelden, falls Claude Code danach fragt.
5. Das schwarze Fenster von 3DBE schließen und `Start 3DBE.cmd` neu starten. 3DBE sucht Claude Code nur beim Start.

> **Achtung:** Der Neustart von 3DBE ist Pflicht. Ein Fenster, das vor der Installation offen war, findet Claude Code auch danach nicht.

Meldet 3DBE stattdessen „Claude Code is not signed in on this computer“, ist das Programm da, aber nicht angemeldet: im blauen Fenster `claude` eingeben und anmelden.

# Deine Arbeit, Updates und Hilfe

> **TL;DR:** Deine Szenen und Entwürfe liegen in zwei Ordnern. Bei einem Update kopierst du genau diese zwei in den neuen Ordner.

## Wo deine Arbeit liegt

| Ordner | Inhalt |
|---|---|
| `app\projects\` | deine Szenen mit Kamera und Zeitleiste |
| `app\drafts\` | deine Entwürfe mit Prompts, Referenzen und Ergebnisvideos |
| `app\characters\` | deine Figuren mit Bildern, Stimmen und Videos |

## Update auf eine neue Version

1. 3DBE beenden, also das schwarze Fenster schließen.
2. Das neue ZIP in einen neuen Ordner entpacken.
3. Aus dem alten Ordner `app\projects`, `app\drafts` und, falls vorhanden, `app\characters` in den neuen kopieren. Vorhandene Dateien nicht überschreiben lassen, wenn Windows fragt und es um die fünf Beispielszenen geht.
4. Den neuen Ordner starten. Der alte kann bleiben, bis alles läuft.

Deine Schlüssel und Anmeldungen bleiben erhalten, weil sie im Benutzerprofil liegen.

## Wenn etwas hakt

| Was du siehst | Was hilft |
|---|---|
| „kann nicht geöffnet werden“, oder die Startdatei öffnet sich als Text | Kapitel „Starten“, Abschnitt „Wenn Windows die Startdatei nicht öffnet“ |
| Das schwarze Fenster schließt sich sofort | Ordner liegt noch im ZIP: erst entpacken, dann starten |
| „Port 5811 is already in use“ | 3DBE läuft schon in einem anderen Fenster, oder ein anderes Programm nutzt die Adresse: Rechner neu starten |
| Export meldet „Google Chrome was not found“ | Edge oder Chrome installieren, dann neu starten |
| Die Seite bleibt leer | im Browser Strg+F5 drücken |
| „Claude Code was not found on this computer“ | Kapitel „Claude Code, Lucia und der Prompt-Schreiber“: mit `claude --version` prüfen, bei Bedarf neu installieren, 3DBE neu starten |
| Strg+Z macht nichts rückgängig | du hast eine Fassung vor 0.5.1: Update holen |
| Der Knopf „Build with Claude“ fehlt | 3DBE hat Claude Code beim Start nicht gefunden: wie in der Zeile darüber prüfen, dann 3DBE neu starten. Bis dahin geht Weg B. |
| „Claude Code is not signed in on this computer“ | im blauen Fenster `claude` eingeben und mit `/login` anmelden, dann noch einmal bauen |
| „Your Claude plan has reached its limit for now“ | das Kontingent deines Claude-Kontos ist erschöpft: später noch einmal, oder ein kleineres Modell wählen |
| Beim Bauen steht minutenlang derselbe Schritt | kein Hänger: Claude plant oder schreibt eine lange Antwort. Die Zeile zeigt „Thinking“ oder „Writing … characters so far“. Erst bei „no sign for … min“ über viele Minuten lohnt „Stop“ und ein neuer Versuch. |
| Das Video auf der Startseite stört | Knopf unten rechts im Video hält es an; die Wahl bleibt gespeichert |
| „Claude ended without marking the scene as built“ | „Open build view“ zeigt, wie weit der Bau kam; „Try again with Claude“ setzt neu an |
| Der Sendeknopf bleibt grau | der Schieber „Paid sending“ daneben ist aus |
| Eine Szene lässt sich nicht löschen | Claude baut sie gerade: erst „Stop“, oder das Ende abwarten |
| Etwas anderes | Screenshot vom schwarzen Fenster und von der Seite an Christian schicken |

## Weiterlesen

In der Fußzeile jeder Seite öffnet **Docs** die Doku im Browser: Bedienung, Changelog mit Suche und die Liste der verbundenen Anbieter. Ein Klick auf die Versionsnummer links unten zeigt, was sich geändert hat.

Das vollständige Handbuch liegt im Paket: `app\docs\lesefassung\HANDBUCH_de.html`. Die Tastenkürzel zeigt der Editor selbst über das Fragezeichen in der Kopfzeile.
