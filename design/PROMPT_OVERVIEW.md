# Prompt: Saisonübersicht nach der Titelanimation

Nach der Titelanimation (Wagen fährt los, Stromlinien fließen in ein rotes F1) folgt eine Übersicht mit Kategorien,
statt direkt die Rennliste zu zeigen. Dieser Prompt legt Gliederung, Inhalte und Datenregeln fest.
Stil: Datenjournalismus, Zeitungsseite, Nachtausgabe (siehe DESIGN_BRIEF.md, DESIGN_RUBRIC.md).

---

## Prompt

Baue für F1_Trax eine **Saisonübersicht** unter `/2026`. Sie erscheint, wenn das rote F1 der Titelanimation
verschwindet (die Titelseite leitet dorthin weiter statt nach `/rennen`). Sie ist die „Titelseite der Saison“:
Jede Kategorie ist ein Ressort mit einer klaren Kennzahl und wenigen Fakten, die auf eine eigene Seite führen.
Alle Aussagen kommen aus den exportierten Daten unter `public/data/`.

### Gliederung (Reihenfolge auf der Übersicht)

| # | Ressort | Seite | Kennzahl auf der Übersicht | Inhalt der Seite | Datenbasis |
|---|---------|-------|---------------------------|------------------|------------|
| 1 | **Rennen** | `/2026/rennen` (ersetzt `/rennen`, alte URL leitet weiter) | Zahl der Rennen, letzter Sieger | Kalender: je Rennen Datum, Ort, Sieger, Pole (Startplatz 1), schnellste Runde, Link zur Rennanalyse | `index.json`, `results.json`, `session.json` |
| 2 | **Fahrer** | `/2026/fahrer`, `/2026/fahrer/[code]` | WM-Führender mit Punkten, Abstand auf Platz 2 | Fahrerwertung; je Fahrer: Ergebnis pro Rennen (Start → Ziel), Punkteverlauf über die Saison, Duell gegen den Teamkollegen (wer kam öfter vor dem anderen ins Ziel), Ausfälle, schnellste Runden | `results.json` (offizielle Punkte), `laps.json` |
| 3 | **Teams** | `/2026/teams` | Führendes Team in der Konstrukteurswertung | Konstrukteurswertung (Summe der Fahrerpunkte), Punkteverlauf, Teamduelle, schnellster Boxenstopp je Team | `results.json`, `pits.json` |
| 4 | **Saison in Zahlen** (Eckdaten) | `/2026/zahlen` | Eine überraschende Zahl, z. B. meiste Positionsgewinne in einem Rennen | Meiste Siege, Pole-Siege vs. Siege von weiter hinten, größte Aufholjagden, schnellster Boxenstopp, höchste Speedtrap, Safety-Car- und Rote-Flaggen-Phasen, Führungswechsel je Rennen, Reifenmischungen, Regenrennen | alle Dateien, `race_control.json`, `weather.json` |
| 5 | **Strecken** | `/2026/strecken` | Kleinmultiple der 23 Streckenkarten | Je Strecke: Karte, Länge, Höchstgeschwindigkeit der schnellsten Runde, Zahl der Bremszonen, Wetter am Renntag, Link zum Rennen | `track.json`, `telemetry/*.json`, `weather.json` |
| 6 | **Über die Daten** | `/ueber` | – (kleiner Link im Fuß) | Quelle OpenF1, was gemessen und was berechnet ist, Genauigkeit (ca. 3,7 Messungen pro Sekunde), Lücken (siehe unten), inoffizielles Projekt | – |

Begründung der Reihenfolge: Rennen sind der Einstieg und verlinken auf die bestehenden Analysen. Fahrer und Teams
beantworten die häufigste Frage („Wer führt?“). „Saison in Zahlen“ liefert die Geschichten. Strecken sind
Nachschlagestoff, „Über die Daten“ ist Pflicht für Glaubwürdigkeit.

### Übersichtsseite `/2026`
- Kopf wie die übrigen Seiten (Zeitungskopf „F1_Trax“, Ressortleiste mit den Kategorien 1–5).
- **Aufmacher** oben über volle Breite: Stand nach N Rennen. Links Fahrerwertung Top 3 mit Punkten, rechts das letzte
  Rennen (Sieger, Ort, Link zur Analyse). Überschrift aus den Daten, z. B. „Verstappen führt nach 23 Rennen mit
  12 Punkten Vorsprung“.
- Darunter die **Ressorts** im Zeitungsraster (keine gleich großen Kacheln): je Ressort Rubrik, eine Überschrift mit
  der Kennzahl, zwei bis drei Fakten, eine kleine Grafik (z. B. Punkteverlauf der Top 5, Kleinmultiple der Strecken)
  und ein Link „Alle Fahrer →“.
- Übergang von der Titelseite: Die Seite blendet nach dem Seitenwechsel kurz ein (ca. 300 ms, bei reduzierter
  Bewegung ohne Animation).

### Datenregeln
- **Punkte**: offizielle Punkte aus `results.json`. Sprints sind nicht exportiert, die Wertungen sind daher unvollständig.
  Solange das so ist, steht bei jeder Wertung „ohne Sprintrennen“. Wenn Sprints exportiert werden
  (`export_session.py 2026 Sprint --season`), fließen ihre Punkte ein und der Hinweis entfällt.
- **Qualifying** ist nicht exportiert: „Pole“ heißt hier „Startplatz 1“ (aus `grid`), inklusive Strafversetzungen.
- Abgesagte Rennen (Sakhir, Jeddah) erscheinen im Kalender als „abgesagt“, ohne Daten.
- Keine Fahrerfotos (`headshotUrl` zeigt auf Bilder, an denen wir keine Rechte haben), keine Team- oder F1-Logos.
  Teams erkennt man an ihrer Farbe (`teamColor`, über `onPaper` auf Kontrast geprüft).
- Jede Zahl ist aus den Dateien ableitbar. Berechnetes wird als berechnet gekennzeichnet (z. B. Zahl der Bremszonen).
- Texte geschlechtsneutral formulieren, wie auf den Rennseiten.

### Technik
- Next.js wie bisher: Server-Komponenten, Daten mit `"use cache"` und `cacheLife("max")` laden, statisch vorrendern.
  Gemeinsame Saisonberechnungen in `src/lib/season.ts` (Wertungen, Duelle, Rekorde).
- Neue Seiten in der Route Group `(site)`. `/rennen` leitet dauerhaft auf `/2026/rennen` weiter.
- Grafiken als SVG auf dem Server, im Stil der bestehenden Diagramme (direkte Beschriftung, keine Legenden, wo es geht).
- Die Titelseite leitet nach der Animation nach `/2026` statt nach `/rennen`.

### Reihenfolge der Umsetzung
1. `/2026` mit Aufmacher und den Ressort-Teasern, `/2026/rennen` als Kalender.
2. Fahrer- und Teamwertung, Fahrerseiten.
3. Saison in Zahlen.
4. Strecken, Über die Daten.

### Prüfen
- Jede Kennzahl stichprobenartig gegen die JSON-Dateien nachrechnen.
- Screenshots der Übersicht (Desktop und Handy) gegen DESIGN_RUBRIC.md prüfen: keine Überlappung, kein
  Kachel-Einheitsbrei, einheitliches Raster.
