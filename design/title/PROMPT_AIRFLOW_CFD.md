# Prompt: Luftströmung im CFD-Look

Weiterentwicklung von `PROMPT_AIRFLOW.md`. Ziel ist ein Strömungsbild, das wie eine Strömungssimulation (CFD) aussieht,
wie man sie aus Film und Fernsehen kennt, etwa aus der Windkanal- und Simulationsszene im Kinofilm *F1*. Gemeint ist
nur die allgemeine Bildsprache, keine Übernahme von Szenen, Bildern oder Marken aus dem Film. Es bleibt eine
stilisierte Darstellung, keine Aerodynamiksimulation des echten Wagens.
Prototyp: `variants/airflow-cfd.html`, gebaut von `build_airflow_cfd.py`.

---

## Prompt

Baue auf der Titelseite von F1_Trax ein Strömungsbild im **CFD-Look** um den Vektorwagen
(`src/components/title/carPaths.ts`, `viewBox 0 0 841 204`, Wagen schaut nach links, Fahrbahn bei y = 192).
Es startet sofort beim Öffnen und reagiert auf das Losfahren.

**Bildsprache**
- Lange, dünne, durchgehende **Stromlinien** statt kurzer Striche, wie Rauchfäden im Windkanal. Ein Großteil der
  Linien startet an festen Höhen (Rauchrechen), der Rest zufällig, damit Bänder und Schichten sichtbar werden.
- **Farbe nach Luftgeschwindigkeit relativ zur Anströmung**, in festen Stufen:
  gestaut = Dunkelblau, langsamer = Blau/Cyan, Anströmung = helles Papierweiß, schneller = Bernstein,
  deutlich schneller = Orange/Rot (das Rot der Lackierung `#e0261f`).
- Linien überlagern sich additiv (`globalCompositeOperation = "lighter"`), damit dichte Bereiche nahe der Kontur
  leuchten. Ältere Abschnitte einer Linie sind blasser als die neuen.
- Kleine Legende unter der Bühne: „Luftgeschwindigkeit relativ zur Anströmung (stilisiert)“ mit den Farbstufen
  als einzelne Felder, kein Verlauf. Dazu der Hinweis „keine Simulation der echten Aerodynamik“.

**Strömungsmodell (stilisiert, aber physikalisch plausibel)**
1. **Potentialströmung**: Rastere Karosserie und Räder auf ein Gitter (ca. 3 Einheiten pro Zelle, Bereich deutlich
   vor, über und hinter dem Wagen bis zur Fahrbahn). Löse beim Laden einmalig die Laplace-Gleichung für das
   Potential φ mit SOR (ca. 300 Iterationen, ω ≈ 1,85):
   links und rechts φ = x (gleichmäßige Anströmung), oben und an der Fahrbahn sowie an der Karosserie keine
   Strömung durch die Wand (Neumann-Rand). Geschwindigkeit = Gradient von φ. So entstehen ein Staupunkt vor der
   Nase, Beschleunigung über Cockpit und Airbox und ein schneller Kanal unter dem Unterboden (Bodeneffekt).
2. **Nachlauf**: Hinter dem Heck ist die Luft langsamer (Geschwindigkeitsdefizit, abklingend nach hinten).
3. **Wirbel**: An der Heckflügelkante und am Diffusor lösen sich abwechselnd links- und rechtsdrehende Wirbel
   (Wirbelkern ca. 18 Einheiten). Sie treiben mit ca. 75 % der Anströmung nach hinten, werden größer und schwächer.
   Wie oft sie sich ablösen, hängt von der zurückgelegten Strecke der Luft ab: schneller gleich häufiger.
4. Teilchen werden mit RK2 integriert. Wer in die Karosserie gerät oder hängen bleibt, startet links neu.

**Dynamik**
- Ruhe: langsame Anströmung wie im Windkanal. Beim Überfahren mit der Maus etwa 35 % schneller.
- Klick: Die Räder drehen in den ersten ca. 0,25 s durch (Schlupf), das Heck geht in die Knie, am Hinterrad steigt
  Reifenrauch auf. Danach beschleunigt der Wagen nach links aus dem Bild. Raddrehung = Fahrt / Radius.
- Die Anströmung relativ zum Wagen ist `U_rel = U0 + Fahrgeschwindigkeit`. Die Farben bleiben relativ zur Anströmung,
  aber Linien werden länger und heller, Wirbel lösen sich häufiger und kräftiger, der Nachlauf zieht mit dem Wagen mit.
- Am Ende wechselt die Seite zu `/rennen`. Fahrt, Räder und Strömung laufen in einer `requestAnimationFrame`-Schleife.

**Technik und Zugänglichkeit**
- Canvas 2D, ca. 400 Linien mit je bis zu 90 Punkten. Pro Frame nur ca. 16 Pfade zeichnen: Abschnitte nach
  Farbstufe und Alter bündeln. Geräte-Pixeldichte beachten, Hintergrund-Tab pausiert.
- `prefers-reduced-motion`: einmalig statische, eingefärbte Stromlinien, keine Animation, Klick führt direkt zu `/rennen`.
- Kein waagerechtes Scrollen, Strg-Klick öffnet in neuem Tab.
- Prüfe per Screenshot im Ruhezustand, beim Durchdrehen und mitten in der Fahrt, bevor du es zeigst.
