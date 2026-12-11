# Prompt: Luftströmung um den Titelwagen

Dieser Prompt beschreibt ein animiertes Strömungsbild für die Titelseite von F1_Trax. Er ist für einen
Coding-Assistenten (z. B. Claude Code) gedacht und baut auf dem Vektorwagen aus Vorlage B auf.
Der Prototyp `variants/airflow.html` ist nach diesem Prompt entstanden, siehe `build_airflow_prototype.py`.

---

## Prompt

Erzeuge auf der Titelseite eine **stilisierte Luftströmung** um den Formel-1-Wagen. Sie startet sofort beim Öffnen der
Seite und reagiert dynamisch, wenn der Wagen losfährt.

**Grundlage**
- Der Wagen ist bereits eine Vektorgrafik: Karosseriepfade in `src/components/title/carPaths.ts`
  (`viewBox 0 0 841 204`, Wagen schaut nach links, Räder als eigene Gruppen, Radmitten und Radius dort definiert).
- Die Strömung läuft auf einem `<canvas>` **hinter** dem Wagen, über die ganze Breite der Bühne und etwas
  über den Wagen hinaus nach oben. Fahrbahnlinie und Text werden nicht überdeckt.

**Strömungsbild (kein CFD, ehrlich beschriften)**
- Das Strömungsfeld ist stilisiert, es ist keine Aerodynamiksimulation. Unter der Bühne steht klein:
  „Stilisierte Luftströmung, keine Simulation der echten Aerodynamik“.
- Rastere die Karosserie (plus Räder) einmal auf ein Gitter (ca. 2 Einheiten pro Zelle) und berechne
  ein Distanzfeld mit Normalen (Chamfer-Distanztransformation, zwei Durchläufe).
- Rechne im Bezugssystem des Wagens: Anströmung von vorn, also von links nach rechts, mit Geschwindigkeit `U_rel`.
  - Nahe der Karosserie (Abstand < ca. 40 Einheiten) wird die Komponente in den Wagen hinein entfernt, sodass die
    Teilchen um die Kontur gleiten, und die Strömung wird leicht beschleunigt.
  - Hinter dem Heck gibt es einen Nachlauf mit Verwirbelung, deren Stärke mit `U_rel` wächst und nach hinten abklingt.
  - Teilchen, die in die Karosserie geraten, werden neu am linken Rand eingesetzt.
- Die Teilchen sind kurze, helle Striche (`#ece8df`, geringe Deckkraft) mit Nachleuchten. Dafür wird die
  Fläche jedes Frame halbtransparent in der Grundfarbe `#121211` übermalt. Nahe am Wagen sind die Striche heller.
- Beim Öffnen blenden die Teilchen innerhalb von etwa einer Sekunde ein.

**Ruhe und Leerlauf**
- Der Wagen steht, die Luft strömt langsam (`U_rel = U0`), wie in einem Windkanal.
- Fährt die Maus über den Wagen oder hat er den Tastaturfokus, vibriert der Wagen leicht, und die
  Strömung wird etwa 35 % schneller.

**Losfahren (Klick oder Enter)**
1. Durchdrehende Räder: In den ersten ca. 0,25 s drehen die Räder deutlich schneller, als der Wagen fährt
   (Schlupf, klingt exponentiell ab). Das Heck geht kurz in die Knie. Am Hinterrad steigt etwas Reifenrauch auf
   (graue, wachsende, verblassende Partikel).
2. Danach beschleunigt der Wagen nach links aus dem Bild (ca. 1,2 s, ease-in). Raddrehung = Fahrgeschwindigkeit / Radius.
3. Die Strömung passt sich laufend an. `U_rel = U0 + Fahrgeschwindigkeit`: Die Umlenkung an der Kontur wird stärker,
   der Nachlauf turbulenter, die Striche länger (weniger Übermalen pro Frame). Die Teilchen bewegen sich in der Welt
   mit Strömung minus Wagengeschwindigkeit. Weit weg vom Wagen bleibt die ruhige Grundströmung, der Nachlauf zieht
   mit dem Wagen mit.
4. Hat der Wagen das Bild verlassen, wechselt die Seite zu `/rennen`.
- Fahrt, Raddrehung und Strömung laufen über **eine** `requestAnimationFrame`-Schleife, damit alles synchron bleibt.

**Technik und Zugänglichkeit**
- Kein Framework für die Animation, nur Canvas 2D und SVG-Transforms. Etwa 600 Teilchen, angepasst an die
  Bühnenfläche. Geräte-Pixeldichte berücksichtigen, bei Größenänderung neu aufbauen.
- Läuft der Tab im Hintergrund (`document.hidden`), pausiert die Schleife.
- `prefers-reduced-motion: reduce`: keine Animation. Stattdessen werden einmalig etwa 40 statische Stromlinien
  gezeichnet, und ein Klick führt direkt zu `/rennen`.
- Strg- oder Cmd-Klick öffnet `/rennen` in einem neuen Tab, ohne Animation.
- Farben aus der Nachtausgabe, keine Farbverläufe als Dekoration, kein waagerechtes Scrollen.
- Prüfe per Screenshot im Ruhezustand, beim Durchdrehen und mitten in der Fahrt, bevor du es zeigst.
