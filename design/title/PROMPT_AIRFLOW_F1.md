# Prompt: Die Stromlinien fließen in ein rotes „F1“ und strömen darin weiter

Zweite Fassung. Die erste Fassung ließ nach der Fahrt einen neuen Schwarm aus dem Nachlauf aufsteigen, der dem
Wagen folgte und das F1 von überall her formte. Jetzt werden **die vorhandenen Stromlinien selbst** zum F1.
„F1“ wird in der Schrift der Seite gesetzt (Source Serif 4, fett). Das offizielle Formel-1-Logo wird nicht
nachgebildet, es ist eine geschützte Marke.
Prototyp: `variants/airflow-f1.html`, gebaut von `build_airflow_f1.py`.

---

## Prompt

Erweitere das Strömungsbild der Titelseite von F1_Trax (CFD-Look, siehe `PROMPT_AIRFLOW_CFD.md`). Nach dem Losfahren
fließen die sichtbaren Stromlinien in ein **rotes „F1“** und strömen darin langsam weiter. Danach ist außer dem F1
nichts mehr zu sehen.

**1. Strömung vom Wagen lösen (ab ca. 0,7 s nach dem Start, ca. 0,5 s)**
- Sobald der Wagen etwa die Bildmitte passiert, blendet die Strömung vom Bezugssystem des Wagens in eine ruhige,
  gleichmäßige Anströmung von links nach rechts über (Wagen-Einfluss, Nachlauf und Wirbel klingen aus).
  Der Luftstrom folgt dem Wagen also **nicht** mehr, der Wagen fährt allein aus dem Bild.

**2. Trichter in die Buchstaben (ca. 1,0 s, mit Nachschub bis ca. 1,6 s)**
- Form: „F1“ unsichtbar auf eine Offscreen-Canvas setzen (ca. ein Drittel der Bühnenbreite, mittig), im 2-px-Raster
  abtasten. Daraus gleichmäßig verteilte Zielpunkte ziehen (ca. 2.200, damit das F1 dicht und kräftig wirkt).
- **Dieselben Teilchen weiterverwenden**, die schon als Stromlinien zu sehen sind, mit ihren Spuren. So geht jede
  Linie ohne Bruch in den Buchstaben über.
  - Teilchen links vom rechten Rand des F1 bekommen einen Zielpunkt. Die Zuordnung erfolgt nach Höhe: Teilchen nach y
    sortiert, Zielpunkte nach y sortiert, in dieser Reihenfolge gepaart. So laufen die Linien trichterförmig
    zusammen, ohne sich zu kreuzen.
  - Teilchen, die schon rechts am F1 vorbei sind, strömen ungestört aus und verblassen.
- Geschwindigkeit eines Teilchens: `mix(Strömung, Zug zum Ziel, w)`. Der Zug zum Ziel ist auf ca. 280 px/s begrenzt
  und wird kurz vor dem Ziel langsamer. `w` steigt mit smoothstep von 0 auf 1. Dadurch biegen die Linien erst sanft
  und dann entschieden in die Buchstaben ein.
- Nachschub: Während der ersten ca. 1,6 s kommen neue Stromlinien vom linken Rand nach, auf der Höhe ihrer
  Zielpunkte, bis alle Zielpunkte vergeben sind.
- Farbe unterwegs: die bisherige Farbe nach Geschwindigkeit. Kurz vor dem Ziel (unter ca. 90 px) ein helles Rot.

**3. Lebendiges F1**
- Erreicht ein Teilchen seinen Zielpunkt (unter ca. 6 px), gehört es zum F1. Es strömt dann **langsam** (12 bis 28 px/s)
  entlang der Strichrichtung: waagerechte Läufe nach rechts, senkrechte nach oben, schräge schräg
  (`normalize(rh², −rv²)` aus den Lauflängen der Form). Wer die Form verlässt oder seine Lebensdauer (1,5 bis 3 s)
  erreicht, startet an einem zufälligen Punkt im Inneren neu.
- Farbe: Rot der Lackierung (`#e0261f`), schnellere Fäden heller (`#ff8f7f`), dazu ein leichtes rotes Leuchten.
  Etwas längere Spuren (ca. 26 Punkte), damit die langsame Bewegung als Fließen lesbar bleibt.
- Nach ca. 2,6 s mit fertigem F1 wechselt die Seite zu `/rennen`. Ein Klick auf die Bühne wechselt sofort.

**Technik und Zugänglichkeit**
- Canvas 2D in derselben `requestAnimationFrame`-Schleife, Segmente nach Farbe gebündelt (wenige `stroke`-Aufrufe).
- `prefers-reduced-motion`: keine Formation, der Klick führt direkt zu `/rennen`.
- Das F1 ist Dekoration (`aria-hidden`).
- Prüfe per Screenshot: Linien lösen sich vom Wagen, Trichter in die Buchstaben, fertiges rotes F1 mit langsamer
  Strömung, bevor du es zeigst.
