# Prompt: Startseite als reine Simulation, mit drehendem Heckflügel

Reduziert die Titelseite auf die Simulation und ergänzt einen Heckflügel, der sich beim Losfahren öffnet.
Baut auf `PROMPT_AIRFLOW_CFD.md` und `PROMPT_AIRFLOW_F1.md` auf (Strömung, Losfahren, Stromlinien fließen in ein rotes F1).

---

## Prompt

**1. Die ganze Fläche für die Simulation**
- Die Startseite (`/`) zeigt **nur** die Bühne mit Wagen und Luftströmung. Sie füllt das ganze Fenster
  (`min-h-svh`, volle Breite). Kein sichtbarer Text: kein „F1“ oben, kein Zeitungskopf, keine Legende,
  keine Hinweiszeile unten.
- Für Screenreader bleibt eine unsichtbare `<h1>` („F1_Trax, Rennanalysen aus offenen Telemetriedaten“), und der
  Wagen ist ein Link auf `/rennen` mit verständlichem `aria-label`. Der Hinweis auf das inoffizielle Projekt steht
  weiterhin in der Fußzeile aller anderen Seiten.
- Die übrigen Seiten liegen in der Route Group `(site)` mit Rahmen und Fußzeile. Das Root-Layout enthält nur
  `<html>` und `<body>`, die URLs bleiben gleich.
- Der Wagen steht waagerecht mittig, höchstens 960 px bzw. 80 % breit, im unteren Teil auf einer dünnen
  Fahrbahnlinie. Das rote F1 der Formation erscheint in der Mitte der Bühne. Bis zu ca. 800 Stromlinien.

**2. Heckflügel, der sich beim Losfahren öffnet (Bauart „Macarena“)**
- Vorbild ist das Prinzip des drehbaren Heckflügel-Elements der Saison 2026: Auf der Geraden dreht sich das obere
  Flügelblatt um seine Querachse und überschlägt sich, damit der Wagen weniger Luftwiderstand hat. Dargestellt wird
  das Prinzip, kein bestimmtes Teamteil, ohne Logos.
- Das Flügelblatt ist ein eigenes SVG-Element über der Endplatte des nachgezeichneten Heckflügels: ein schlankes
  Profil (Carbon `#1d1d1f`, feine helle Kontur), Vorderkante vorn (links, der Wagen schaut nach links), Hinterkante
  hinten etwas höher, wie ein Abtriebsflügel. Dazu ein kleiner Drehpunkt in Titan.
  Lage im Wagen-Koordinatensystem: etwa von x = 748 bis 822 an der Oberkante der Endplatte (y ≈ 36 bis 54),
  Drehpunkt in der Profilmitte bei ca. (785, 43).
- Ablauf: 0,1 s nach dem Klick dreht sich das Blatt in ca. 0,4 s um 180° (ease-in-out) und bleibt offen.
  Gesteuert in derselben `requestAnimationFrame`-Schleife wie Fahrt und Räder, damit alles synchron bleibt.
- Wirkung auf die Strömung: Mit offenem Flügel lösen sich an der Heckflügelkante nur noch schwächere Wirbel
  (Stärke etwa 40 % des geschlossenen Zustands). Die Wirbel am Diffusor bleiben.
- Reduzierte Bewegung: Der Flügel bleibt geschlossen, der Klick führt direkt zu `/rennen`.

**Prüfen**
- Screenshots: Startseite in Ruhe (nur Wagen und Strömung, kein Text), Flügel halb und ganz gedreht kurz nach dem
  Klick, fertiges F1 in der Mitte, Handy-Breite. Rennverzeichnis und Rennseite mit unverändertem Rahmen.
- Kein waagerechtes Scrollen, keine Fehler in der Konsole.
