# Design-Brief: F1_Trax

## Vorbild und Stimmung

**Datenjournalismus.** Gemeint sind die Grafik-Ressorts großer Zeitungen und Datengeschichten im Netz: Jede Grafik hat eine Aussage, Beschriftungen sitzen direkt an den Linien, der Text führt durch die Zahlen.

- **Stimmung:** ruhig, genau, gut lesbar. Eher Sonntagszeitung als Boxenfunk.
- **Fläche:** Nachtausgabe: dunkler, leicht warmer Grund statt reinem Schwarz, helle Schrift. (Ursprünglich heller Papierton, auf Wunsch umgestellt.)
- **Farbe:** sparsam. Teamfarben markieren Fahrer (Linie, Punkt, Kürzel), füllen aber keine Flächen. Eine Akzentfarbe für Hervorhebungen.
- **Typografie:** Serifenschrift für Überschriften mit Aussage, serifenlose Schrift für Bedienelemente und Tabellen, gleich breite Ziffern für alle Zahlen.
- **Erzählweise:** Erst die Aussage („Verstappen bremst in Kurve 5 zwölf Meter später“), dann die Grafik, dann die Details zum Aufklappen oder Erkunden.

## Verbotsliste

Immer:

- weiche Standard-Farbverläufe
- große leere Weißflächen
- zentrierter Allerwelts-Hero
- kitschige Überschriften („Unleash the speed“, „Where data meets passion“)
- alles, was nach KI-generiert aussieht

Für dieses Projekt:

- Logos, Schriften und Markenzeichen der Formel 1, der FIA oder von Teams
- Nachbau von formula-telemetry.com (Aufbau, Farben, Navigation)
- Rennsport-Klischees als Deko: Karbon-Muster, Zielflaggen-Karos, Tachometer-Anzeigen, Reifenspuren, Helm- oder Lenkrad-Fotos
- Neon auf Schwarz, Gaming-Look
- Wüste aus gleich großen Dashboard-Kacheln
- Teamfarben als große Flächen oder Hintergründe
- 3D-Diagramme, Torten- und Ringdiagramme
- Legenden-Kästen, wo eine Beschriftung direkt an der Linie reicht
- Zahlen ohne Einheit, berechnete Werte ohne Hinweis auf ihre Ungenauigkeit

## Format

- **Medium:** Webseite (Next.js mit Tailwind)
- **Optimiert für:** Desktop, 1280–1600 px breit. Auf dem Handy lesbar, aber nicht das Hauptziel.
- **Varianten-Entwürfe:** statisches HTML mit echten Daten aus `public/data/2026/abu-dhabi/race/`, gerendert als Screenshot in 1440 px Breite
- **Erste Seite:** Rennanalyse einer Session (Ergebnis, Rundenzeiten, Telemetrie-Vergleich zweier Fahrer, Streckenkarte mit Bremszonen)

## Zielgruppe

Motorsport-Fans, die neugierig auf Daten sind, aber keine Renningenieure. Sie kennen Begriffe wie Stint oder DRS. Bei Begriffen wie Lift & Coast oder Längsbeschleunigung brauchen sie einen Satz Erklärung. Sie kommen meist nach einem Rennen und wollen wissen, warum es so ausgegangen ist.

## Varianten

Höchstens 3, beschriftet A, B, C, je eine Zeile Kernidee. Jede wird vor dem Zeigen gerendert und gegen [DESIGN_RUBRIC.md](DESIGN_RUBRIC.md) geprüft.
