# F1_Trax

Eine Webseite zur Analyse von Rennsport-Telemetrie: Rundenzeiten, Fahrervergleiche und Streckenkarten für einzelne Rennen.

> Inoffizielles Hobbyprojekt. Keine Verbindung zur Formula 1, zur FIA oder zu einem Team.

## Aufbau

| Teil | Technik |
|---|---|
| Webseite | Next.js (App Router), TypeScript, Tailwind CSS |
| Daten | Python mit [FastF1](https://docs.fastf1.dev/) |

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

Die Daten stammen aus öffentlich zugänglichen Quellen, die FastF1 abfragt. FastF1 speichert Downloads im Ordner `.fastf1-cache/`. Der Ordner ist nicht im Repository.

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Für die Daten gelten die Bedingungen ihrer jeweiligen Quellen.
