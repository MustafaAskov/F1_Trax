# Prüfregeln: F1_Trax

Jede Regel ist mit Ja oder Nein prüfbar. Eine Variante wird erst gezeigt, wenn alle Regeln erfüllt sind oder eine Abweichung begründet ist.

## Basis

- [ ] keine Standard-Farbverläufe, kein Glas-Look
- [ ] kein zentrierter Allerwelts-Hero
- [ ] keine Emojis als Icons
- [ ] kein übermäßiger Weißraum: kein Abschnitt mit mehr als 30 % Leerfläche ohne Grund
- [ ] einheitliches Abstandsraster (Vielfache von 4 px, Abschnitte in Vielfachen von 8 px)
- [ ] kein Text überlappt einen anderen, auch nicht Beschriftungen in Diagrammen
- [ ] keine kaputten Zeilenumbrüche (keine einzelnen Wörter in der letzten Zeile von Überschriften, keine abgeschnittenen Zahlen)
- [ ] Logo und Bedienelemente stoßen nirgends an Ränder oder aneinander

## Farbe

- [ ] Nachtausgabe: Hintergrund ist ein dunkler, leicht warmer Ton (`#121211`), nicht reines `#000000`; Schrift `#ece8df`
- [ ] Fließtext hat mindestens 7:1 Kontrast, Beschriftungen mindestens 4,5:1
- [ ] Teamfarben erscheinen nur als Linie, Punkt oder schmale Markierung, nie als Fläche über 8 px Breite
- [ ] Teamfarben, die auf dem dunklen Grund zu dunkel sind (z. B. Dunkelblau), bekommen eine hellere Variante (mind. 3:1)
- [ ] Reifenfarben sind fest: Soft rot, Medium gelb, Hard hellgrau mit dunkler Kontur, Intermediate grün, Wet blau
- [ ] höchstens eine Akzentfarbe außerhalb von Team- und Reifenfarben

## Schrift

- [ ] Überschriften in einer Serifenschrift, Bedienelemente und Tabellen serifenlos
- [ ] alle Zahlen in Tabellen und Diagrammen mit gleich breiten Ziffern (`font-variant-numeric: tabular-nums`)
- [ ] Fließtext höchstens 70 Zeichen pro Zeile
- [ ] Schriften frei lizenziert (z. B. Google Fonts), keine Markenschriften

## Diagramme

- [ ] jede Grafik hat eine Überschrift mit Aussage, nicht nur ein Thema („Verstappen bremst später“ statt „Bremsvergleich“)
- [ ] jede Achse hat eine Einheit
- [ ] Linien sind direkt beschriftet, ein Legenden-Kasten nur, wenn es nicht anders geht
- [ ] unter jeder Grafik steht die Quelle (OpenF1) und welche Runde gezeigt wird
- [ ] berechnete Werte (Bremspunkte, Beschleunigung) zeigen ihre Ungenauigkeit (z. B. ±8 m) oder tragen einen Hinweis
- [ ] keine Torten-, Ring- oder 3D-Diagramme

## Pflichtelemente

- [ ] Kopf mit Rennen, Jahr und Session, ohne Logos der Formel 1, der FIA oder von Teams
- [ ] Fußzeile mit „Inoffizielles Hobbyprojekt, keine Verbindung zur Formel 1“ und Quellenangabe OpenF1
- [ ] bei 1440 px Breite kein waagerechtes Scrollen
