# Prompt: Auswahl in der Bildschirmmitte statt Ressortleiste oben

Nach der Titelanimation landet man auf der Saisonübersicht (`/2026`). Dort sollen die Bereiche nicht als kleine
Leiste am oberen Rand stehen, sondern groß in der Mitte des Bildschirms erscheinen. Vorbild ist das Prinzip der
Startseite von formula-telemetry.com (zentrierter Einstieg mit großen Auswahlpunkten, Inhalte darunter). Übernommen
wird nur dieses Prinzip, nicht deren Gestaltung: F1_Trax bleibt im Zeitungsstil der Nachtausgabe.

---

## Prompt

Gestalte den Einstieg der Saisonübersicht `/[year]` als **zentriertes Menü**.

**Erster Bildschirm**
- Oben nur der Zeitungskopf „F1_Trax“ mit „Saison 2026“ rechts, **ohne** Ressortleiste.
- Darunter füllt das Menü den restlichen Bildschirm (`min-h-[calc(100svh-…)]`) und steht senkrecht und waagerecht
  mittig, höchstens ca. 760 px breit.
- Über dem Menü eine kleine Rubrik: „Saison 2026 · Endstand nach 23 Rennen“ (bzw. „Stand nach N Rennen“).
- Vier Einträge untereinander, wie ein Inhaltsverzeichnis, durch feine Linien getrennt:
  1. **Rennen** → `/2026/rennen`, daneben z. B. „23 Rennen, sechs verschiedene Sieger“
  2. **Fahrer** → `/2026/fahrer`, daneben „Antonelli vorn mit 442 Punkten“
  3. **Teams** → `/2026/teams`, daneben „Mercedes vorn mit 736 Punkten“
  4. **Saison im Überblick** → springt zur Übersicht darunter (`#ueberblick`), daneben „Punkteverlauf, Rekorde, Strecken“
- Eintrag: Name groß in Source Serif 4 fett (ca. 40 px auf dem Handy, 56 px ab `sm`), die Kennzahl klein und
  gedämpft rechtsbündig, dazu ein Pfeil. Alle Zahlen kommen aus `getSeason()`.
- Überfahren oder Fokus: Ein roter Balken (`#e0261f`, das Rot der Lackierung) wächst links vor dem Namen, der Pfeil
  rückt ein Stück nach rechts. Gut sichtbarer Fokusrahmen für die Tastatur.

**Auftauchen**
- Die Einträge erscheinen nach dem Laden nacheinander: von unten eingeblendet, ca. 500 ms, je 90 ms versetzt
  (nur CSS, `animation-fill-mode: forwards`).
- Bei `prefers-reduced-motion` sofort sichtbar, ohne Bewegung.

**Darunter**
- Die bisherige Übersicht (Aufmacher, Punkteverlauf, Fahrerwertung, Ressorts, Strecken) folgt beim Scrollen,
  in einem Abschnitt mit `id="ueberblick"`.
- Die Unterseiten (Rennen, Fahrer, Teams, Rennanalysen) behalten ihre Ressortleiste oben; dort braucht man sie zum
  Wechseln. Das Logo führt weiter zur Übersicht und damit zum Menü.

**Zugänglichkeit**
- Das Menü ist ein `<nav aria-label="Bereiche der Saison">` mit einer Liste von Links. Die Seite hat weiterhin eine
  `<h1>` (im Aufmacher darunter).

**Prüfen**
- Screenshots: Menü direkt nach dem Laden und nach dem Einblenden (Desktop und Handy), Überfahren eines Eintrags,
  Sprung zu „Saison im Überblick“. Kein Querscrollen, keine Überlappung.
