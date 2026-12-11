# Prompt: Der Luftstrom formt den Schriftzug

Erweiterung von `PROMPT_AIRFLOW_CFD.md`. Nachdem der Wagen das Bild verlassen hat, sammelt sich der Luftstrom aus
seinem Nachlauf und formt den Schriftzug der Seite. Verwendet wird der eigene Schriftzug **„F1_Trax“**,
nicht das offizielle F1-Logo: Das ist eine geschützte Marke, und die Seite ist ein inoffizielles Projekt
ohne Verbindung zur Formel 1 (siehe DESIGN_BRIEF.md, keine Markenzeichen).

---

## Prompt

Erweitere das Strömungsbild der Titelseite von F1_Trax (CFD-Look, Teilchen mit Spuren, siehe `PROMPT_AIRFLOW_CFD.md`):
Fährt der Wagen aus dem Bild, formt der Luftstrom hinter ihm den Schriftzug **„F1_Trax“**. Danach wechselt die
Seite zu `/rennen`.

**Zielform**
- Zeichne „F1_Trax“ einmal unsichtbar auf eine Offscreen-Canvas, in der Schrift des Seitenkopfs (Source Serif 4, fett),
  so groß, dass der Schriftzug etwa 60 % der Bühnenbreite einnimmt. Er steht mittig auf der Bühne, auf derselben
  Grundlinie wie die Fahrbahn.
- Taste die gefüllten Pixel in einem Raster von ca. 3 px ab, das ergibt die Zielpunkte. Nimm so viele Zielpunkte,
  wie es Teilchen gibt. Sind es mehr, wähle sie gleichmäßig aus, damit alle Buchstaben gleich dicht wirken.
- Ordne Teilchen und Zielpunkte jeweils nach x und paare sie in dieser Reihenfolge. So strömen die Teilchen von rechts
  nach links in die Buchstaben ein, in Richtung des Nachlaufs, statt sich zu kreuzen.

**Ablauf** (an die Fahrt aus PROMPT_AIRFLOW_CFD.md anschließend)
1. **Sammeln (ab ca. 0,8 s nach dem Start, wenn der Wagen die Bildmitte passiert, ca. 0,9 s):** Jedes Teilchen mischt
   seine Strömungsgeschwindigkeit mit einer Federkraft zum Zielpunkt:
   `v = mix(v_strömung, (ziel − p) · k − v · d, blend)`. `blend` steigt mit smoothstep von 0 auf 1.
   Die Wirbel aus dem Nachlauf laufen weiter und lassen die Teilchen auf dem Weg noch kreisen. Die Spuren bleiben,
   dadurch zeichnen die Teilchen die Buchstaben wie Rauchfäden nach.
2. **Halten (ca. 1,2 s):** Der Schriftzug steht. Die Teilchen schwingen leicht um ihre Zielpunkte (Rauschen mit
   wenigen Pixeln) und driften minimal in Strömungsrichtung, damit er lebendig wirkt. Farbe: die warmen Stufen der
   Geschwindigkeitsskala. Das „F1“ leuchtet heller, das „_Trax“ etwas ruhiger, passend zum Seitenkopf.
3. **Auflösen und Wechsel:** `blend` fällt in ca. 0,4 s zurück, die Teilchen werden wieder vom Luftstrom nach rechts
   mitgenommen. Gleichzeitig wechselt die Seite zu `/rennen`. Insgesamt dauert alles ab dem Klick etwa 3 s.

**Bedienung und Zugänglichkeit**
- Ein zweiter Klick oder Enter während der Formation überspringt den Rest und wechselt sofort zu `/rennen`.
  Darauf weist ein kleiner Hinweis hin: „Klicken zum Überspringen“.
- Der Schriftzug ist Dekoration (`aria-hidden`). Die eigentliche Navigation ist der Link auf dem Wagen.
- `prefers-reduced-motion`: keine Formation, der Klick führt direkt zu `/rennen` (wie bisher).
- Wird die Bühne schmaler (Handy), passt sich die Schriftgröße an. Unter ca. 480 px Bühnenbreite reicht „F1“ allein.
- Erst wenn die Schrift geladen ist (`document.fonts.ready`), werden die Zielpunkte berechnet, damit die Form stimmt.
- Keine Bibliothek, Canvas 2D in derselben `requestAnimationFrame`-Schleife wie Wagen und Strömung.
- Prüfe per Screenshot: Sammeln (Buchstaben halb fertig), Halten (Schriftzug klar lesbar) und Auflösen, bevor du es zeigst.
