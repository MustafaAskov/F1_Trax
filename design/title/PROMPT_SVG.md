# Prompt: Titelwagen als animierte Vektorgrafik

Dieser Prompt beschreibt, wie der Wagen der Titelseite als SVG nachgebaut und animiert wird,
statt als PNG eingebunden zu werden. Er ist für einen Coding-Assistenten (z. B. Claude Code)
oder eine Designerin gedacht. Die Vorlagen A, B und C in `variants/` sind nach diesem Prompt
entstanden, siehe `build_svg_variants.py`.

---

## Prompt

Baue den Formel-1-Wagen aus `public/title/car.png` als **inline-SVG** nach. Binde dabei kein Rasterbild ein, und animiere ihn
für die Titelseite von F1_Trax.

**Vorlage und Geometrie**
- Quelle ist das freigestellte PNG (841 × 204 px, Wagen schaut nach links, Logos bereits entfernt).
- Zeichne die Karosserie aus dem Bild nach: Umriss und die Farbflächen Carbon, Titan, helles Titan und Rot,
  jeweils als eigener `<path>`. Glätte die Konturen zu Bézierkurven, damit keine Treppenkanten bleiben.
- Das SVG nutzt dasselbe Koordinatensystem wie das Bild (`viewBox="0 0 841 204"`), damit Proportionen stimmen.
- Die Räder werden **nicht** nachgezogen, sondern neu gebaut, jedes als eigene Gruppe:
  Reifen (Radius 57), rote Flankenstreifen links und rechts, Felge mit 10 Speichen, rote Nabe.
  Radmitten: vorne (194,5 | 132,5), hinten (714,5 | 134,5).
- Keine Logos, keine Schrift, keine Startnummer, keine Herstellerringe, keine Reifenschrift.

**Stil** (eine Variante wählen)
- A, Linienzeichnung: helle Konturen (`#ece8df`) auf dunklem Grund, Rot nur als Fläche am Seitenkasten,
  Maßlinie „Radstand“ unter dem Wagen.
- B, flächig: Carbon `#1d1d1f`, Titan `#a8a7a2`, helles Titan `#d3d2cc`, Rot `#e0261f`, ohne Verläufe.
- C, Silhouette: Wagen als helle Fläche, Rot als einziger Akzent, dahinter eine echte Geschwindigkeitskurve
  aus `public/data/2026/yas-marina/race/telemetry/VER.json`, mit Quellenangabe.

**Animation**
1. Ruhe: Der Wagen steht auf einer dünnen Linie (Fahrbahn). Fährt die Maus darüber oder hat er den Tastaturfokus,
   vibriert er leicht wie im Leerlauf (unter 1 px).
2. Klick oder Enter: Die Räder drehen hoch (gegen den Uhrzeigersinn, weil der Wagen nach links fährt),
   das Heck geht kurz in die Knie, dann beschleunigt der Wagen nach links aus dem Bild (ca. 1,1 s, ease-in).
   Hinter dem Wagen erscheinen kurz waagerechte Fahrtwind-Linien.
3. Nach dem Ende der Fahrt wechselt die Seite zu `/rennen`.
- Nur CSS-Transforms und -Animationen, keine Animationsbibliothek.
- `prefers-reduced-motion: reduce`: keine Bewegung, direkt zu `/rennen`.
- Strg- oder Cmd-Klick öffnet `/rennen` in einem neuen Tab, ohne Animation.
- Kein waagerechtes Scrollen, während der Wagen das Bild verlässt.

**Rahmen**
- Farben aus der Nachtausgabe: Grund `#121211`, Schrift `#ece8df`, Grau `#9b978d`, Linien `#34332f`.
- Das SVG ist ein Link bzw. Button mit verständlichem `aria-label`, die Grafik selbst ist `aria-hidden`.
- Ziel: unter 20 KB, scharf in jeder Größe, in React als Client-Komponente einsetzbar.
- Prüfe das Ergebnis per Screenshot im Ruhezustand und mitten in der Fahrt, bevor du es zeigst.
