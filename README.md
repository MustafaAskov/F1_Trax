# F1_Trax

Eine Webseite zur Analyse von Rennsport-Telemetrie: Rundenzeiten, Fahrervergleiche und Streckenkarten für einzelne Rennen.

> Inoffizielles Hobbyprojekt. Keine Verbindung zur Formula 1, zur FIA oder zu einem Team.

## Aufbau

| Teil | Technik |
|---|---|
| Webseite | Next.js (App Router), TypeScript, Tailwind CSS |
| Daten | Python-Skript, das die [OpenF1-API](https://openf1.org) abfragt |

## Voraussetzungen

- Node.js (LTS) und npm
- Python 3.10 oder neuer (getestet mit 3.14)

## Einrichten

```bash
# Web-Abhängigkeiten
npm install

# Python-Umgebung (Windows)
py -3.14 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# Python-Umgebung (macOS / Linux)
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Starten

```bash
npm run dev
```

Danach läuft die Seite unter http://localhost:3000.

## Daten

Die Daten stammen von [OpenF1](https://openf1.org). Historische Daten ab 2023 gibt es dort kostenlos und ohne Anmeldung. Ein Skript lädt eine Session und legt sie als JSON-Dateien unter `public/data/` ab. Die Webseite liest nur diese Dateien, einen eigenen Server braucht sie nicht.

```bash
# Rennen exportieren (Ort oder Land, dann die Session)
python scripts/export_session.py 2026 "Abu Dhabi" Race
python scripts/export_session.py 2026 Monza Qualifying
```

Pro Session entstehen:

| Datei | Inhalt |
|---|---|
| `session.json` | Eckdaten, schnellste Runde |
| `results.json` | Ergebnis mit Startplatz, Punkten und Status |
| `laps.json` | jede Runde jedes Fahrers: Zeit, Sektoren, Position, Reifen |
| `pits.json` | Boxenstopps |
| `race_control.json` | Flaggen, Strafen, Safety Car |
| `weather.json` | Wetterverlauf |
| `track.json` | Streckenverlauf aus der schnellsten Runde |
| `telemetry/<KÜRZEL>.json` | schnellste Runde pro Fahrer, alle 10 m: Geschwindigkeit, Gas, Bremse, Gang, Drehzahl, DRS, Längsbeschleunigung, Position. Dazu Bremszonen, Lift & Coast und eine Zusammenfassung (Vollgas-Anteil, Höchstwerte). |

Bremspunkte und Beschleunigung sind berechnet, nicht gemessen. OpenF1 misst etwa 3,7-mal pro Sekunde, und die Bremse nur als an/aus. Bremspunkte sind deshalb auf etwa ±5–15 m genau, sehr kurze Bremsmanöver können fehlen.

`public/data/index.json` listet alle exportierten Sessions. API-Antworten werden in `.cache/` zwischengespeichert. Dieser Ordner ist nicht im Repository.

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Für die Daten gelten die Bedingungen ihrer jeweiligen Quellen.
