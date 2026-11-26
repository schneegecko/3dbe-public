---
title: 3DBE v0.12.0 - Erklärvideo, Storyboard
date: 2026-11-23
stand: gebaut, Freigabe Christian 23.11.2026 (kopflos, 3:10, Repo github.com/schneegecko/3dbe)
---

## Ergebnis (gemessen 23.11.2026)

| Datei | Werte |
|---|---|
| `3dbe-v0.12.0_explainer_FINAL.mp4` | 190,2 s, 1920×1080, 30 fps, H.264 CRF 20, AAC 48 kHz, -14,1 LUFS, True Peak -0,9 dBFS, 43 MB, 33 Blasen |
| `out\explainer\3dbe-v0.12.0_explainer_rohaufnahme.mp4` (lokal) | Screencast 30 fps, 3:56 |
| `kontaktbogen.jpg` | 12 Standbilder; alle 33 Blasen einzeln in `out\explainer\rec\abnahme\sheet00-08.jpg` (lokal) |
| `out\explainer\blasen.tsv` (lokal) | Zeit von/bis und Text je Blase |
| `out\explainer\rec\rec.mjs` (lokal) | Aufnahme (puppeteer, Ablauf und Ziele) |
| `out\explainer\rec\cut.py` (lokal) | Schnitt, Blasen, Ring, Musik (Vorlage `schnitt_blasen.py`) |
| `out\explainer\rec\abnahme.py` (lokal) | Standbilder, Kontaktbogen, Messung |

Abweichungen vom Entwurf: Startseite hat eine Blase mehr (Vergleichs-Schieber Blockout/Seedance), der Vorher/Nachher-Clip hat drei statt zwei Blasen, der Abspann ist zweizeilig. Neu aufnehmen: Server `s3dbe-explainer` starten (Port 5861), in `out\explainer\rec\`: `node rec.mjs take2`, dann `py -3.13 cut.py take2` und `py -3.13 abnahme.py`; das neue FINAL landet in `out\explainer\` und wird von Hand hierher kopiert.

# 3DBE v0.12.0 - Erklärvideo, Storyboard

> **TL;DR:** 10 Stationen, 31 englische Blasen, Länge 3:10 (= Länge des Songs). Aufnahme kopflos per Chrome-Screencast aus einer App-Kopie, nicht per OBS: kein Übernehmen des Rechners, keine Browser-Leisten, kein Debug-Banner, nichts wird ins Repo gespeichert.

## Rahmen

| Punkt | Festlegung |
|---|---|
| Bild | 1920×1080, 30 fps, H.264 CRF 20 |
| Quelle | Kopie der App unter `out\explainer\app\` (Port 5861/5862, `TEIN_SEND=0`, kein Schlüssel, eigener leerer Schlüsselordner) |
| Aufnahme | Headless Chrome (puppeteer-core aus dem Repo), CDP-Screencast JPEG q90, gemessen 28 fps im Editor |
| Maus | eingeblendeter Zeiger (Kreis) folgt den Klicks, weil headless keinen Systemzeiger hat |
| Musik | `Gasoline Queen_remaster_b10_FINAL.wav` (22.11.2026, 190,2 s, -13,1 LUFS), auf -14 LUFS, 0,5 s Ein-, 4 s Ausblende |
| Privat | Szenen mit Namen von Privatpersonen, Dubletten und die Salzsee-Szene aus der Kopie entfernt, ebenso ein Entwurf mit einem solchen Namen im Prompt; kein Schlüssel, keine Guthaben-Anzeige |
| Vorher/Nachher | `docs\media\chase-blockout-vs-seedance.mp4` direkt im Schnitt eingesetzt (1920×540, oben/unten dunkel) |

## Stationen

| # | Zeit | Dauer | Was geklickt wird | Blasen (englisch) |
|---|---|---|---|---|
| 1 | 0:00 | 22 s | Startseite: Willkommen-Dialog „Skip for now“, Marke, Textfeld, Stil-Chips | „This is 3DBE: you plan the camera, Seedance films it.“ · „Describe your video in one line …“ · „… and your Claude agent builds the 3D blockout.“ (Zeiger auf „Build my video“, **nicht geklickt**) |
| 2 | 0:22 | 8 s | Vier Reiter, Szenenliste | „Four tabs: scenes, generations, assets, templates.“ · „My scenes: favourites, colour marks, sorting.“ |
| 3 | 0:30 | 22 s | Reiter „Template Library“, langsam scrollen | „Template Library: ready-made camera moves.“ · „Bullet time, vertigo, the dive …“ · „Each one opens as a new project.“ (Use template) · „Flat placeholder props. No 3D skills needed.“ |
| 4 | 0:52 | 12 s | Reiter „Assets“ | „Assets: characters, locations and props.“ · „Vio: 3 pictures, a voice, 3 videos. Made once, used everywhere.“ |
| 5 | 1:04 | 42 s | Szene „Street POV“ öffnen; Tour „Skip“; Play; Moves-Menü; Take-Spur | „The editor: 3D view, final shot, map.“ · „The red frame is your camera.“ · „30 seconds on one timeline.“ · „Blue blocks: slow motion exactly where you want it.“ · „Press play: the blockout runs in real time.“ · „Moves: crane, orbit, whip pan in one click.“ · „Take window: only this part gets sent.“ |
| 6 | 1:46 | 20 s | „Cast“ öffnen, Figur „Trout“, „From library“, Vio wählen | „Cast: who the placeholders really are.“ · „From library: Vio comes in ready-made …“ · „… with her pictures, voice and videos.“ |
| 7 | 2:06 | 26 s | „Generate“: Stufen 1-5 zeigen, fertigen Entwurf (englischer Prompt) bei „Check“ öffnen | „Generate: from plan to video in five steps.“ · „Check it: provider and price before anything goes out.“ · „Paid sending is off. Nothing leaves without you.“ · „Revise with Lucia polishes the prompt.“ |
| 8 | 2:32 | 16 s | eingesetzter Clip Vorher/Nachher | „Left: the blockout. Right: what Seedance made of it.“ · „Same camera, second by second.“ |
| 9 | 2:48 | 10 s | Start → Reiter „Generations“ | „Generations: every take in one place.“ |
| 10 | 2:58 | 12 s | Docs: in die Suche „changelog“ tippen, Changelog öffnen; Ende Abspann | „Docs built in, with search.“ · „Changelog: what changed in every version.“ · Abspann ohne Ziel: „3DBE vio edition · open source · <Repo-Adresse>“ |

Summe: 31 Blasen, 3:10.

## Nicht im Bild

- „Build my video“, „Write the prompt“, „Revise with Lucia“ und „Send“ werden nur gezeigt, nie ausgelöst (Modell oder Kosten).
- Kein Anmelden, kein Schlüssel, „Paid sending“ bleibt gesperrt (Testserver `TEIN_SEND=0`).
- Keine Szenen mit echten Personennamen, keine deutschen Prompts.

## Offen vor der Aufnahme

1. Christians Ja zum Storyboard.
2. Länge: Song hat 3:10, gewünscht waren etwa 3:30.
3. Repo-Adresse für den Abspann.
