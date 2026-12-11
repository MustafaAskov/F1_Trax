# Prompt: Der Luftstrom wird zu „F1“ und strömt darin weiter

Weiterentwicklung von `PROMPT_AIRFLOW_LOGO.md`. Nach der Fahrt bleibt nur noch „F1“ stehen. Die übrige
Strömung verschwindet, im F1 bewegt sich die Luft aber weiter. „F1“ wird in der Schrift der Seite gesetzt
(Source Serif 4, fett). Das offizielle Formel-1-Logo wird nicht nachgebildet, es ist eine geschützte Marke.
Prototyp: `variants/airflow-f1.html`, gebaut von `build_airflow_f1.py`.

---

## Prompt

Erweitere das Strömungsbild der Titelseite von F1_Trax (CFD-Look, siehe `PROMPT_AIRFLOW_CFD.md`):
Fährt der Wagen aus dem Bild, sammelt sich der Luftstrom zu den Buchstaben **„F1“**. Danach ist **keine
Hintergrundströmung** mehr zu sehen, nur noch das F1, in dem die Luft weiterströmt.

**Form**
- Setze „F1“ unsichtbar auf eine Offscreen-Canvas (Source Serif 4, fett, ca. ein Drittel der Bühnenbreite,
  höchstens so hoch wie die Bühne, mittig). Taste die Form in einem Raster von 2 px ab: Maske plus Liste der
  Pixel im Inneren. Warte vorher auf `document.fonts.ready`.
- Bestimme für jeden Pixel der Form die **Strichrichtung**: die Länge des durchgehenden Laufs waagerecht (`rh`) und
  senkrecht (`rv`). Die Strömungsrichtung ist `normalize(rh², −rv²)`. Waagerechte Balken strömen nach rechts,
  senkrechte Stämme nach oben, das schräge Fähnchen der „1“ schräg nach oben.

**Ablauf** (an die Fahrt anschließend)
1. **Sammeln (ab ca. 0,85 s nach dem Start, ca. 1,2 s):** Luftfäden steigen im Nachlauf hinter dem Wagen auf und
   ziehen als Welle zu Zielpunkten in der F1-Form (Mischung aus Strömung und Federkraft, wie im Vorgänger).
2. **Hintergrund ausblenden:** Gleichzeitig blendet die übrige Strömung samt Wirbeln und Rauch aus.
   Am Ende der Sammelphase ist außer dem F1 nichts mehr zu sehen. Die Hintergrundteilchen werden dann nicht mehr
   berechnet.
3. **Lebendiges F1 (ca. 2,6 s):** Die Fäden lösen sich von ihren Zielpunkten und strömen entlang der Strichrichtung
   durch die Buchstaben. Wer die Form verlässt oder seine Lebensdauer (0,8 bis 2 s) erreicht, startet an einem
   zufälligen Punkt im Inneren neu. Die Geschwindigkeit schwankt leicht von Faden zu Faden, schnellere Fäden sind
   heller. Farbe: Bernstein (`#f2c879`), schnelle Fäden Papierweiß, dazu ein leichtes Leuchten (breiter,
   sehr blasser Durchgang). Der Übergang von der Federkraft zur Strömung im Buchstaben dauert ca. 0,3 s.
4. Danach wechselt die Seite zu `/rennen`. Ein Klick auf die Bühne während Fahrt, Sammeln oder lebendigem F1
   wechselt sofort.

**Technik und Zugänglichkeit**
- Canvas 2D in derselben `requestAnimationFrame`-Schleife wie Wagen und Strömung, keine Bibliothek.
- Ca. 1.400 Fäden mit kurzen Spuren (16 Punkte), gebündelt in wenige Pfade pro Farbe.
- `prefers-reduced-motion`: keine Formation, der Klick führt direkt zu `/rennen`.
- Das F1 ist Dekoration (`aria-hidden`). Bei Größenänderung wird die Form neu berechnet.
- Prüfe per Screenshot: Sammeln, Hintergrund weg, F1 mit sichtbarer Strömung, bevor du es zeigst.
