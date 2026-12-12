"""Exportiert eine Session aus der OpenF1-API als JSON-Dateien für die Webseite.

OpenF1 (https://openf1.org) stellt historische Daten ab 2023 kostenlos und
ohne Anmeldung bereit. Erlaubt sind höchstens 3 Anfragen pro Sekunde, das
Skript hält sich daran. Alle Antworten werden in .cache/openf1/ gespeichert,
ein zweiter Lauf für dieselbe Session lädt also nichts neu.

Beispiele:
    python scripts/export_session.py 2026 "Abu Dhabi" Race
    python scripts/export_session.py 2026 --season            # alle Rennen der Saison
    python scripts/export_session.py 2026 Sprint --season     # alle Sprints der Saison

Ergebnis (unter public/data/<jahr>/<strecke>/<session>/):
    session.json              Eckdaten zur Session
    results.json              Endergebnis mit Startplatz
    laps.json                 alle Runden aller Fahrer (Zeit, Position, Reifen)
    pits.json                 Boxenstopps
    race_control.json         Meldungen der Rennleitung (Flaggen, Strafen, Safety Car)
    weather.json              Wetter im Verlauf der Session
    track.json                Streckenverlauf aus der schnellsten Runde
    telemetry/<KÜRZEL>.json   schnellste Runde pro Fahrer, alle 10 m ein Messpunkt
Zusätzlich wird public/data/index.json um die Session ergänzt.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from bisect import bisect_right
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
CACHE_DIR = ROOT / ".cache" / "openf1"

API = "https://api.openf1.org/v1/"
MIN_INTERVAL_S = 0.5          # unter der Grenze von 3 Anfragen pro Sekunde bleiben
TELEMETRY_STEP_M = 10.0       # Abstand der Messpunkte in der exportierten Telemetrie

SESSION_SLUGS = {
    "Race": "race",
    "Qualifying": "qualifying",
    "Sprint": "sprint",
    "Sprint Qualifying": "sprint-qualifying",
    "Sprint Shootout": "sprint-qualifying",
    "Practice 1": "practice-1",
    "Practice 2": "practice-2",
    "Practice 3": "practice-3",
}


# ---------------------------------------------------------------- API-Zugriff

_last_request = 0.0


def api(endpoint: str, **params) -> list[dict]:
    """GET auf einen OpenF1-Endpunkt, mit Datei-Cache und Ratenbegrenzung.

    Filter wie `date>...` werden als Schlüssel mit Operator übergeben,
    z. B. api("car_data", **{"date>": "...", "date<": "..."}).
    """
    global _last_request
    query = "&".join(f"{k}{'' if k[-1] in '<>' else '='}{urllib.parse.quote(str(v), safe=':-.')}"
                     for k, v in params.items())
    url = f"{API}{endpoint}?{query}"

    cache_file = CACHE_DIR / f"{endpoint}-{hashlib.sha1(url.encode()).hexdigest()[:16]}.json"
    if cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))

    attempts = 8
    for attempt in range(attempts):
        wait = MIN_INTERVAL_S - (time.monotonic() - _last_request)
        if wait > 0:
            time.sleep(wait)
        _last_request = time.monotonic()
        req = urllib.request.Request(url, headers={"User-Agent": "f1-trax-export"})
        backoff = min(60, 2 ** (attempt + 1))
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read())
            break
        except urllib.error.HTTPError as exc:
            if exc.code == 404:      # OpenF1 meldet "keine Treffer" als 404
                data = []
                break
            if exc.code in (429, 500, 502, 503, 504) and attempt < attempts - 1:
                retry_after = exc.headers.get("Retry-After") if exc.headers else None
                pause = int(retry_after) if retry_after and retry_after.isdigit() else backoff
                print(f"    OpenF1 {endpoint}: HTTP {exc.code}, neuer Versuch in {pause} s")
                time.sleep(pause)
                continue
            raise RuntimeError(f"OpenF1 {endpoint}: HTTP {exc.code}") from exc
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            # Netzwerk weg oder Name nicht auflösbar: warten und erneut versuchen
            if attempt < attempts - 1:
                print(f"    OpenF1 {endpoint}: Netzwerkfehler ({exc}), neuer Versuch in {backoff} s")
                time.sleep(backoff)
                continue
            raise RuntimeError(f"OpenF1 {endpoint}: Netzwerkfehler ({exc})") from exc

    if isinstance(data, dict):      # Fehlermeldung statt Liste
        raise RuntimeError(f"OpenF1 {endpoint}: {data}")
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file.write_text(json.dumps(data), encoding="utf-8")
    return data


# ---------------------------------------------------------------- Hilfen

def slugify(text: str) -> str:
    """"São Paulo" -> "sao-paulo", "Montréal" -> "montreal"."""
    import unicodedata
    text = re.sub(r"grand prix", "", text, flags=re.IGNORECASE)
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def parse_date(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def sec_to_ms(value) -> int | None:
    return int(round(value * 1000)) if isinstance(value, (int, float)) else None


def write_json(path: Path, data) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    path.write_text(raw, encoding="utf-8")
    return len(raw.encode("utf-8"))


def find_session(year: int, gp: str, session_name: str) -> dict:
    sessions = api("sessions", year=year, session_name=session_name)
    needle = gp.lower()
    matches = [s for s in sessions
               if needle in " ".join(str(s.get(k, "")) for k in
                                     ("location", "country_name", "circuit_short_name")).lower()]
    if not matches:
        # zweiter Versuch über den Namen des Rennwochenendes (z. B. "Abu Dhabi Grand Prix")
        meetings = {m["meeting_key"]: m for m in api("meetings", year=year)}
        matches = [s for s in sessions
                   if needle in meetings.get(s["meeting_key"], {}).get("meeting_name", "").lower()]
    if not matches:
        names = sorted({s.get("location", "?") for s in sessions})
        raise SystemExit(f'Keine Session "{session_name}" für "{gp}" {year} gefunden. '
                         f"Vorhanden: {', '.join(names)}")
    return matches[-1]


# ---------------------------------------------------------------- Export-Teile

def build_drivers(session_key: int) -> dict[int, dict]:
    drivers = {}
    for d in api("drivers", session_key=session_key):
        colour = d.get("team_colour")
        drivers[d["driver_number"]] = {
            "number": d["driver_number"],
            "code": d.get("name_acronym"),
            "firstName": d.get("first_name"),
            "lastName": d.get("last_name"),
            "team": d.get("team_name"),
            "teamColor": f"#{colour}" if colour else None,
            "headshotUrl": d.get("headshot_url"),
        }
    return drivers


def export_results(session: dict, drivers: dict[int, dict]) -> list[dict]:
    grid = {g["driver_number"]: g.get("position")
            for g in api("starting_grid", meeting_key=session["meeting_key"])}
    rows = []
    for r in api("session_result", session_key=session["session_key"]):
        num = r["driver_number"]
        status = ("DSQ" if r.get("dsq") else "DNS" if r.get("dns")
                  else "DNF" if r.get("dnf") else "Finished")
        duration, gap = r.get("duration"), r.get("gap_to_leader")
        rows.append({
            **drivers.get(num, {"number": num}),
            "position": r.get("position"),
            "grid": grid.get(num),
            "status": status,
            "points": r.get("points"),
            "laps": r.get("number_of_laps"),
            # im Rennen eine Zahl (Gesamtzeit), im Qualifying eine Liste (Q1, Q2, Q3)
            "durationMs": ([sec_to_ms(v) for v in duration] if isinstance(duration, list)
                           else sec_to_ms(duration)),
            "gapToLeader": ([sec_to_ms(v) if isinstance(v, (int, float)) else v for v in gap]
                            if isinstance(gap, list)
                            else sec_to_ms(gap) if isinstance(gap, (int, float)) else gap),
        })
    rows.sort(key=lambda d: (d["position"] is None, d["position"] or 0))
    return rows


def export_laps(session_key: int, drivers: dict[int, dict],
                raw_laps: list[dict], pits: list[dict]) -> list[dict]:
    stints = api("stints", session_key=session_key)

    # Positionsverlauf je Fahrer: sortierte Liste (Zeitpunkt, Position)
    positions: dict[int, list[tuple[datetime, int]]] = {}
    for p in api("position", session_key=session_key):
        positions.setdefault(p["driver_number"], []).append((parse_date(p["date"]), p["position"]))
    for seq in positions.values():
        seq.sort()

    pit_laps = {(p["driver_number"], p.get("lap_number")) for p in pits}

    rows = []
    for lap in sorted(raw_laps, key=lambda l: (l["driver_number"], l["lap_number"])):
        num, n = lap["driver_number"], lap["lap_number"]
        stint = next((s for s in stints if s["driver_number"] == num
                      and (s.get("lap_start") or 0) <= n <= (s.get("lap_end") or 10**6)), None)

        position = None
        start = parse_date(lap.get("date_start"))
        if start and lap.get("lap_duration") and num in positions:
            end = start + timedelta(seconds=lap["lap_duration"])
            seq = positions[num]
            i = bisect_right(seq, (end, 99)) - 1
            position = seq[i][1] if i >= 0 else None

        rows.append({
            "driver": drivers.get(num, {}).get("code") or str(num),
            "lap": n,
            "timeMs": sec_to_ms(lap.get("lap_duration")),
            "s1Ms": sec_to_ms(lap.get("duration_sector_1")),
            "s2Ms": sec_to_ms(lap.get("duration_sector_2")),
            "s3Ms": sec_to_ms(lap.get("duration_sector_3")),
            "position": position,
            "stint": stint.get("stint_number") if stint else None,
            "compound": stint.get("compound") if stint else None,
            "tyreAge": (stint["tyre_age_at_start"] + n - stint["lap_start"]
                        if stint and stint.get("tyre_age_at_start") is not None else None),
            "pitIn": (num, n) in pit_laps,
            "pitOut": bool(lap.get("is_pit_out_lap")),
            "speedTrap": lap.get("st_speed"),
        })
    return rows


def export_pits(pits: list[dict], drivers: dict[int, dict]) -> list[dict]:
    return [{
        "driver": drivers.get(p["driver_number"], {}).get("code") or str(p["driver_number"]),
        "lap": p.get("lap_number"),
        "laneMs": sec_to_ms(p.get("lane_duration", p.get("pit_duration"))),
        "stopMs": sec_to_ms(p.get("stop_duration")),
        "date": p.get("date"),
    } for p in pits]


def export_race_control(session_key: int, drivers: dict[int, dict]) -> list[dict]:
    return [{
        "date": m.get("date"),
        "lap": m.get("lap_number"),
        "category": m.get("category"),
        "flag": m.get("flag"),
        "scope": m.get("scope"),
        "driver": (drivers.get(m["driver_number"], {}).get("code")
                   if m.get("driver_number") else None),
        "message": m.get("message"),
    } for m in api("race_control", session_key=session_key)]


def export_weather(session_key: int) -> list[dict]:
    return [{
        "date": w.get("date"),
        "airTemp": w.get("air_temperature"),
        "trackTemp": w.get("track_temperature"),
        "humidity": w.get("humidity"),
        "rainfall": w.get("rainfall"),
        "windSpeed": w.get("wind_speed"),
        "windDirection": w.get("wind_direction"),
    } for w in api("weather", session_key=session_key)]


def smooth(values: np.ndarray, window: int = 3) -> np.ndarray:
    """Gleitender Mittelwert. Die Ränder werden mit dem Randwert aufgefüllt,
    damit am Anfang und Ende der Runde keine falschen Sprünge entstehen."""
    pad = window // 2
    padded = np.pad(values, pad, mode="edge")
    return np.convolve(padded, np.ones(window) / window, mode="valid")


def runs(mask: np.ndarray) -> list[tuple[int, int]]:
    """Zusammenhängende Abschnitte, in denen `mask` wahr ist: Liste von (erster, letzter) Index."""
    edges = np.diff(np.concatenate([[0], mask.astype(int), [0]]))
    return list(zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1) - 1))


def merge_runs(segments: list[tuple[int, int]], dist: np.ndarray, gap_m: float):
    """Verbindet Abschnitte, zwischen denen weniger als `gap_m` Meter liegen."""
    merged: list[list[int]] = []
    for a, b in segments:
        if merged and dist[a] - dist[merged[-1][1]] < gap_m:
            merged[-1][1] = b
        else:
            merged.append([a, b])
    return [tuple(m) for m in merged]


def driving_analysis(t, dist, speed_kmh, throttle, brake_on, x, y) -> dict:
    """Bremszonen, Lift & Coast und Beschleunigung aus den Original-Messpunkten.

    Genauigkeit: OpenF1 misst etwa 3,7-mal pro Sekunde, die Bremse nur als
    an/aus. Ein Bremspunkt liegt deshalb irgendwo zwischen dem letzten
    Messpunkt ohne und dem ersten mit Bremse; wir nehmen die Mitte und geben
    die halbe Lücke als Unsicherheit an.
    """
    v = speed_kmh / 3.6
    accel_g = smooth(np.gradient(v, t), 3) / 9.81

    def at(i: int) -> dict:
        if x is None or y is None:      # keine Positionsdaten: wird später über die Distanz ergänzt
            return {"x": None, "y": None}
        return {"x": round(float(x[i]), 1), "y": round(float(y[i]), 1)}

    zones = []
    for i0, i1 in merge_runs(runs(brake_on), dist, gap_m=25):
        prev = max(i0 - 1, 0)
        start_m = (dist[prev] + dist[i0]) / 2 if i0 > 0 else dist[i0]
        search_end = min(i1 + 4, len(speed_kmh))      # Scheitelpunkt liegt oft kurz nach dem Lösen
        k = i0 + int(np.argmin(speed_kmh[i0:search_end]))
        zones.append({
            "startM": round(float(start_m)),
            "uncertaintyM": round(float(dist[i0] - dist[prev]) / 2),
            "endM": round(float(dist[i1])),
            "entryKmh": int(speed_kmh[prev]),
            "minKmh": int(speed_kmh[k]),
            "minAtM": round(float(dist[k])),
            "maxDecelG": round(float(accel_g[prev:i1 + 2].min()), 2),
            **at(i0),
        })

    # Lift & Coast: Gas weg (< 10 %), keine Bremse, noch schnell unterwegs
    coast_mask = (throttle < 10) & ~brake_on & (speed_kmh > 120)
    coasting = [{"startM": round(float(dist[a])), "endM": round(float(dist[b]))}
                for a, b in runs(coast_mask) if dist[b] - dist[a] >= 15]

    seg = np.diff(dist, append=dist[-1])               # Strecke, die jeder Messpunkt abdeckt
    total = float(seg.sum()) or 1.0
    return {
        "accel_g": accel_g,
        "brakingZones": zones,
        "liftCoast": coasting,
        "summary": {
            "maxKmh": int(speed_kmh.max()),
            "minKmh": int(speed_kmh.min()),
            "fullThrottlePct": round(float(seg[throttle >= 98].sum()) / total * 100, 1),
            "brakingPct": round(float(seg[brake_on].sum()) / total * 100, 1),
            "liftCoastM": int(sum(c["endM"] - c["startM"] for c in coasting)),
            "brakingZones": len(zones),
            "maxDecelG": round(float(accel_g.min()), 2),
            "maxAccelG": round(float(accel_g.max()), 2),
        },
    }


def valid_locations(loc: list[dict]) -> list[dict]:
    """Entfernt Platzhalter-Punkte bei (0, 0), die OpenF1 manchmal am Rundenanfang liefert."""
    return [c for c in loc if c.get("x") is not None and c.get("y") is not None
            and not (c["x"] == 0 and c["y"] == 0)]


def longest_continuous(x: np.ndarray, y: np.ndarray, factor: float = 10) -> tuple[np.ndarray, np.ndarray]:
    """Trennt den Verlauf an unplausiblen Sprüngen und behält das längste zusammenhängende Stück."""
    step = np.hypot(np.diff(x), np.diff(y))
    if len(step) == 0:
        return x, y
    breaks = np.flatnonzero(step > factor * max(float(np.median(step)), 1.0)) + 1
    pieces = np.split(np.arange(len(x)), breaks)
    best = max(pieces, key=len)
    return x[best], y[best]


def lap_telemetry(session_key: int, driver_number: int, lap: dict) -> dict | None:
    """Telemetrie einer Runde, auf ein festes Raster von TELEMETRY_STEP_M Metern gebracht.

    Die Distanz wird aus der Geschwindigkeit über die Zeit aufsummiert.
    Stetige Werte werden interpoliert, Stufenwerte (Gang, Bremse, DRS)
    vom nächstliegenden Messpunkt übernommen. Kennzahlen wie Bremszonen
    werden vorher aus den Original-Messpunkten berechnet.
    """
    start = parse_date(lap["date_start"])
    end = start + timedelta(seconds=lap["lap_duration"])
    window = {"date>": start.isoformat(), "date<": end.isoformat()}

    car = api("car_data", session_key=session_key, driver_number=driver_number, **window)
    loc = valid_locations(api("location", session_key=session_key, driver_number=driver_number, **window))
    if len(car) < 20:
        return None
    has_loc = len(loc) >= 20          # OpenF1 hat nicht für jede Runde Positionsdaten (z. B. Monaco 2026)

    car.sort(key=lambda c: c["date"])
    loc.sort(key=lambda c: c["date"])
    # doppelte Zeitstempel entfernen, sonst teilt die Beschleunigung durch null
    car = [c for i, c in enumerate(car) if i == 0 or c["date"] != car[i - 1]["date"]]
    t = np.array([(parse_date(c["date"]) - start).total_seconds() for c in car])
    speed = np.array([c.get("speed") or 0 for c in car], dtype=float)

    # Distanz: Trapezregel über km/h -> m/s
    v = speed / 3.6
    dist = np.concatenate([[0.0], np.cumsum((v[1:] + v[:-1]) / 2 * np.diff(t))])

    x_at_car = y_at_car = None
    if has_loc:
        lt = np.array([(parse_date(c["date"]) - start).total_seconds() for c in loc])
        x_at_car = np.interp(t, lt, np.array([c["x"] for c in loc], dtype=float))
        y_at_car = np.interp(t, lt, np.array([c["y"] for c in loc], dtype=float))

    analysis = driving_analysis(
        t, dist, speed,
        throttle=np.array([c.get("throttle") or 0 for c in car], dtype=float),
        brake_on=np.array([(c.get("brake") or 0) >= 50 for c in car]),
        x=x_at_car, y=y_at_car)

    grid = np.arange(0.0, dist[-1], TELEMETRY_STEP_M)
    # nächstliegender Messpunkt (nicht nur der nächste dahinter)
    right = np.clip(np.searchsorted(dist, grid), 1, len(dist) - 1)
    idx = np.where(grid - dist[right - 1] < dist[right] - grid, right - 1, right)

    def interp(values, digits=0):
        out = np.interp(grid, dist, np.asarray(values, dtype=float))
        return [int(round(x)) for x in out] if digits == 0 else [round(float(x), digits) for x in out]

    def nearest(key):
        return [int(car[i].get(key) or 0) for i in idx]

    return {
        "distance": [round(float(d), 1) for d in grid],
        "speed": interp(speed),
        "throttle": interp([c.get("throttle") or 0 for c in car]),
        "rpm": interp([c.get("rpm") or 0 for c in car]),
        "gear": nearest("n_gear"),
        "brake": [1 if b >= 50 else 0 for b in nearest("brake")],
        "drs": nearest("drs"),
        "accelG": interp(analysis["accel_g"], 2),
        "x": interp(x_at_car, 1) if has_loc else [],
        "y": interp(y_at_car, 1) if has_loc else [],
        "summary": analysis["summary"],
        "brakingZones": analysis["brakingZones"],
        "liftCoast": analysis["liftCoast"],
    }


def fastest_laps(raw_laps: list[dict]) -> dict[int, dict]:
    best: dict[int, dict] = {}
    for lap in raw_laps:
        if not lap.get("lap_duration") or not lap.get("date_start"):
            continue
        num = lap["driver_number"]
        if num not in best or lap["lap_duration"] < best[num]["lap_duration"]:
            best[num] = lap
    return best


# ---------------------------------------------------------------- Hauptablauf

def update_index(entry: dict) -> None:
    index_path = DATA_DIR / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else []
    index = [e for e in index if e["path"] != entry["path"]]
    index.append(entry)
    index.sort(key=lambda e: (e["year"], e["sessionDate"] or ""))
    write_json(index_path, index)


def build_track(session_key: int, payloads: list[dict], raw_laps: list[dict],
                drivers: dict[int, dict], overall: dict | None) -> dict | None:
    """Streckenverlauf für die Karte.

    Bevorzugt die schnellste Runde mit Positionsdaten. Fehlen sie überall
    (Monaco 2026: nur Runde 1), wird eine frühe Runde des schnellsten Fahrers
    genommen. Die Form der Strecke ist dieselbe, die Länge kommt aus der
    Telemetrie der schnellsten Runde.
    """
    length = None
    if payloads:
        length = round(payloads[0]["distance"][-1] + TELEMETRY_STEP_M)
    for p in payloads:                                # nach Rundenzeit sortiert
        if p["x"]:
            x, y = longest_continuous(np.array(p["x"]), np.array(p["y"]))
            if len(x) < 0.9 * len(p["x"]):             # Runde mit Lücken: nächste versuchen
                continue
            return {"driver": p["driver"], "lap": p["lap"], "x": [float(v) for v in x],
                    "y": [float(v) for v in y],
                    "lengthM": length or round(p["distance"][-1] + TELEMETRY_STEP_M)}
    if overall is None:
        return None
    num = overall["driver_number"]
    for lap in sorted((l for l in raw_laps if l["driver_number"] == num
                       and l.get("date_start") and l.get("lap_duration")),
                      key=lambda l: l["lap_number"])[:5]:
        start = parse_date(lap["date_start"])
        end = start + timedelta(seconds=lap["lap_duration"])
        loc = valid_locations(api("location", session_key=session_key, driver_number=num,
                                  **{"date>": start.isoformat(), "date<": end.isoformat()}))
        if len(loc) >= 50:
            loc.sort(key=lambda c: c["date"])
            x, y = longest_continuous(np.array([c["x"] for c in loc], dtype=float),
                                      np.array([c["y"] for c in loc], dtype=float))
            if len(x) < 50:
                continue
            print(f"  Streckenkarte aus Runde {lap['lap_number']} (andere Runden ohne Positionsdaten)")
            return {"driver": drivers.get(num, {}).get("code") or str(num), "lap": lap["lap_number"],
                    "x": [float(v) for v in x], "y": [float(v) for v in y],
                    "lengthM": length}
    return None


def place_zones_on_track(zones: list[dict], track: dict) -> None:
    """Bremszonen ohne Koordinaten über ihren Anteil an der Rundenlänge auf die Strecke legen."""
    if not zones or all(z["x"] is not None for z in zones) or not track.get("lengthM"):
        return
    x, y = np.array(track["x"], dtype=float), np.array(track["y"], dtype=float)
    along = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    for z in zones:
        if z["x"] is None:
            pos = min(z["startM"] / track["lengthM"], 1.0) * along[-1]
            z["x"] = round(float(np.interp(pos, along, x)), 1)
            z["y"] = round(float(np.interp(pos, along, y)), 1)
            z["placedByDistance"] = True


def session_path(year: int, session: dict) -> str:
    """Ordner der Session, benannt nach dem Austragungsort (z. B. 2026/sao-paulo/race).
    Gibt es den Ort im Jahr schon für ein anderes Rennen, kommt das Datum dazu."""
    session_slug = SESSION_SLUGS.get(session["session_name"], slugify(session["session_name"]))
    rel_path = f"{year}/{slugify(session['location'])}/{session_slug}"
    index_path = DATA_DIR / "index.json"
    if index_path.exists():
        for e in json.loads(index_path.read_text(encoding="utf-8")):
            if e["path"] == rel_path and e.get("sessionKey") not in (None, session["session_key"]):
                return f"{year}/{slugify(session['location'])}-{session['date_start'][5:10]}/{session_slug}"
    return rel_path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("year", type=int, help="Saison, z. B. 2026 (ab 2023 verfügbar)")
    parser.add_argument("gp", nargs="?", help='Ort oder Land, z. B. "Abu Dhabi", "Monza", "Japan"')
    parser.add_argument("session", nargs="?", default="Race",
                        help='Race, Qualifying, Sprint, "Sprint Qualifying", '
                             '"Practice 1" ... (Standard: Race)')
    parser.add_argument("--season", action="store_true",
                        help="alle stattgefundenen Sessions dieses Typs der Saison exportieren")
    parser.add_argument("--calendar", action="store_true",
                        help="nur den Rennkalender (public/data/<jahr>/calendar.json) schreiben")
    args = parser.parse_args()

    if args.season:
        # „2026 Sprint --season“: ohne Ortsangabe ist das erste Wort der Session-Typ
        session_name = args.gp if args.gp and args.session == "Race" else args.session
        return export_season(args.year, session_name)
    if args.calendar:
        export_calendar(args.year)
        return 0
    if not args.gp:
        parser.error("Ort angeben oder --season verwenden")
    export_session(args.year, find_session(args.year, args.gp, args.session))
    return 0


def export_season(year: int, session_name: str) -> int:
    from datetime import timezone
    now = datetime.now(timezone.utc)
    sessions = sorted(api("sessions", year=year, session_name=session_name),
                      key=lambda s: s["date_start"])
    done, skipped, failed = [], [], []
    for s in sessions:
        label = f"{s['location']} ({s['date_start'][:10]})"
        if s.get("is_cancelled"):
            skipped.append(f"{label}: abgesagt")
            continue
        if parse_date(s["date_end"]) > now:
            skipped.append(f"{label}: noch nicht gefahren")
            continue
        print(f"\n===== {label}")
        try:
            export_session(year, s)
            done.append(label)
        except Exception as exc:          # ein kaputtes Rennen soll die Saison nicht stoppen
            failed.append(f"{label}: {exc}")
            print(f"FEHLER: {exc}")
    if session_name == "Race":
        export_calendar(year)
    print(f"\n===== Saison {year}: {len(done)} exportiert, {len(skipped)} übersprungen, {len(failed)} fehlgeschlagen")
    for line in skipped + failed:
        print("  " + line)
    return 1 if failed else 0


def export_calendar(year: int) -> None:
    """Alle Renntermine der Saison, auch abgesagte und noch nicht gefahrene, mit Pfad zu exportierten Daten."""
    from datetime import timezone
    now = datetime.now(timezone.utc)
    index_path = DATA_DIR / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else []
    by_key = {e.get("sessionKey"): e["path"] for e in index}
    sprint_meetings = {s["meeting_key"] for s in api("sessions", year=year, session_name="Sprint")}
    rounds = []
    for s in sorted(api("sessions", year=year, session_name="Race"), key=lambda s: s["date_start"]):
        meeting = next(iter(api("meetings", meeting_key=s["meeting_key"])), {})
        status = ("cancelled" if s.get("is_cancelled")
                  else "upcoming" if parse_date(s["date_end"]) > now else "done")
        rounds.append({
            "eventName": meeting.get("meeting_name") or s["location"],
            "country": s.get("country_name"),
            "location": s["location"],
            "circuit": s.get("circuit_short_name"),
            "date": s["date_start"],
            "status": status,
            "sprint": s["meeting_key"] in sprint_meetings,
            "path": by_key.get(s["session_key"]),
        })
    size = write_json(DATA_DIR / str(year) / "calendar.json", rounds)
    print(f"Kalender {year}: {len(rounds)} Termine ({size / 1024:.1f} KB)")


def export_session(year: int, session: dict) -> None:
    key = session["session_key"]
    meeting = next(iter(api("meetings", meeting_key=session["meeting_key"])), {})
    event_name = meeting.get("meeting_name") or session["location"]
    print(f"{event_name} {year} - {session['session_name']} (session_key {key})")

    rel_path = session_path(year, session)
    out_dir = DATA_DIR / rel_path
    print(f"Schreibe nach public/data/{rel_path}/\n")

    drivers = build_drivers(key)
    raw_laps = api("laps", session_key=key)
    pits = api("pit", session_key=key)

    sizes: dict[str, int] = {}
    results = export_results(session, drivers)
    sizes["results.json"] = write_json(out_dir / "results.json", results)

    laps = export_laps(key, drivers, raw_laps, pits)
    sizes["laps.json"] = write_json(out_dir / "laps.json", laps)
    sizes["pits.json"] = write_json(out_dir / "pits.json", export_pits(pits, drivers))
    sizes["race_control.json"] = write_json(out_dir / "race_control.json",
                                            export_race_control(key, drivers))
    sizes["weather.json"] = write_json(out_dir / "weather.json", export_weather(key))

    # Telemetrie: schnellste Runde pro Fahrer
    best = fastest_laps(raw_laps)
    overall = min(best.values(), key=lambda l: l["lap_duration"]) if best else None
    payloads = []
    for i, (num, lap) in enumerate(sorted(best.items(), key=lambda kv: kv[1]["lap_duration"]), 1):
        code = drivers.get(num, {}).get("code") or str(num)
        print(f"  Telemetrie {i:>2}/{len(best)}: {code} Runde {lap['lap_number']}")
        data = lap_telemetry(key, num, lap)
        if data is None:
            print(f"    {code}: zu wenige Messpunkte, übersprungen")
            continue
        if not data["x"]:
            print(f"    {code}: keine Positionsdaten für diese Runde")
        payloads.append({"driver": code, "lap": lap["lap_number"],
                         "lapTimeMs": sec_to_ms(lap["lap_duration"]),
                         "stepM": TELEMETRY_STEP_M, **data})

    track = build_track(key, payloads, raw_laps, drivers, overall)
    if track:
        sizes["track.json"] = write_json(out_dir / "track.json", track)
        for p in payloads:
            place_zones_on_track(p["brakingZones"], track)

    overview, tel_bytes = {}, 0
    for p in payloads:
        tel_bytes += write_json(out_dir / "telemetry" / f"{p['driver']}.json", p)
        overview[p["driver"]] = {"lap": p["lap"], "lapTimeMs": p["lapTimeMs"],
                                 "points": len(p["distance"]), **p["summary"]}
    sizes["telemetry/*.json"] = tel_bytes

    meta = {
        "year": year,
        "eventName": event_name,
        "officialName": meeting.get("meeting_official_name"),
        "country": session.get("country_name"),
        "location": session.get("location"),
        "circuit": session.get("circuit_short_name"),
        "session": session["session_name"],
        "sessionDate": session.get("date_start"),
        "sessionKey": key,
        "totalLaps": max((l["lap"] for l in laps), default=None),
        "drivers": len(results),
        "fastestLap": ({"driver": drivers.get(overall["driver_number"], {}).get("code"),
                        "lap": overall["lap_number"],
                        "timeMs": sec_to_ms(overall["lap_duration"])} if overall else None),
        "telemetry": overview,
        "source": "OpenF1 (openf1.org)",
    }
    sizes["session.json"] = write_json(out_dir / "session.json", meta)

    update_index({k: meta[k] for k in ("year", "eventName", "country", "location", "circuit",
                                       "session", "sessionDate", "sessionKey")} | {"path": rel_path})

    print(f"Fertig: {len(results)} Fahrer | {len(laps)} Runden | Telemetrie {len(overview)} Fahrer | "
          f"{sum(sizes.values()) / 1024:.0f} KB")


if __name__ == "__main__":
    sys.exit(main())
