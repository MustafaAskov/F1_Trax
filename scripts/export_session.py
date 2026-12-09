"""Exportiert eine Session aus der OpenF1-API als JSON-Dateien für die Webseite.

OpenF1 (https://openf1.org) stellt historische Daten ab 2023 kostenlos und
ohne Anmeldung bereit. Erlaubt sind höchstens 3 Anfragen pro Sekunde, das
Skript hält sich daran. Alle Antworten werden in .cache/openf1/ gespeichert,
ein zweiter Lauf für dieselbe Session lädt also nichts neu.

Beispiel:
    python scripts/export_session.py 2026 "Abu Dhabi" Race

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
MIN_INTERVAL_S = 0.4          # höchstens 3 Anfragen pro Sekunde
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

    for attempt in range(6):
        wait = MIN_INTERVAL_S - (time.monotonic() - _last_request)
        if wait > 0:
            time.sleep(wait)
        _last_request = time.monotonic()
        req = urllib.request.Request(url, headers={"User-Agent": "f1-trax-export"})
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read())
            break
        except urllib.error.HTTPError as exc:
            if exc.code == 404:      # OpenF1 meldet "keine Treffer" als 404
                data = []
                break
            if exc.code in (429, 500, 502, 503, 504) and attempt < 5:
                time.sleep(2 ** attempt)
                continue
            raise RuntimeError(f"OpenF1 {endpoint}: HTTP {exc.code}") from exc

    if isinstance(data, dict):      # Fehlermeldung statt Liste
        raise RuntimeError(f"OpenF1 {endpoint}: {data}")
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file.write_text(json.dumps(data), encoding="utf-8")
    return data


# ---------------------------------------------------------------- Hilfen

def slugify(text: str) -> str:
    text = re.sub(r"grand prix", "", text, flags=re.IGNORECASE)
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
    loc = api("location", session_key=session_key, driver_number=driver_number, **window)
    if len(car) < 20 or len(loc) < 20:
        return None

    car.sort(key=lambda c: c["date"])
    loc.sort(key=lambda c: c["date"])
    # doppelte Zeitstempel entfernen, sonst teilt die Beschleunigung durch null
    car = [c for i, c in enumerate(car) if i == 0 or c["date"] != car[i - 1]["date"]]
    t = np.array([(parse_date(c["date"]) - start).total_seconds() for c in car])
    speed = np.array([c.get("speed") or 0 for c in car], dtype=float)

    # Distanz: Trapezregel über km/h -> m/s
    v = speed / 3.6
    dist = np.concatenate([[0.0], np.cumsum((v[1:] + v[:-1]) / 2 * np.diff(t))])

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
        "x": interp(x_at_car, 1),
        "y": interp(y_at_car, 1),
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


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("year", type=int, help="Saison, z. B. 2026 (ab 2023 verfügbar)")
    parser.add_argument("gp", help='Ort oder Land, z. B. "Abu Dhabi", "Monza", "Japan"')
    parser.add_argument("session", nargs="?", default="Race",
                        help='Race, Qualifying, Sprint, "Sprint Qualifying", '
                             '"Practice 1" ... (Standard: Race)')
    args = parser.parse_args()

    session = find_session(args.year, args.gp, args.session)
    key = session["session_key"]
    meeting = next(iter(api("meetings", meeting_key=session["meeting_key"])), {})
    event_name = meeting.get("meeting_name") or session["location"]
    print(f"{event_name} {args.year} - {session['session_name']} (session_key {key})")

    rel_path = (f"{args.year}/{slugify(event_name)}/"
                f"{SESSION_SLUGS.get(session['session_name'], slugify(session['session_name']))}")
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
    overview, tel_bytes, track = {}, 0, None
    overall = min(best.values(), key=lambda l: l["lap_duration"]) if best else None
    for i, (num, lap) in enumerate(sorted(best.items(), key=lambda kv: kv[1]["lap_duration"]), 1):
        code = drivers.get(num, {}).get("code") or str(num)
        print(f"  Telemetrie {i:>2}/{len(best)}: {code} Runde {lap['lap_number']}")
        data = lap_telemetry(key, num, lap)
        if data is None:
            print(f"    {code}: zu wenige Messpunkte, übersprungen")
            continue
        payload = {"driver": code, "lap": lap["lap_number"],
                   "lapTimeMs": sec_to_ms(lap["lap_duration"]),
                   "stepM": TELEMETRY_STEP_M, **data}
        tel_bytes += write_json(out_dir / "telemetry" / f"{code}.json", payload)
        overview[code] = {"lap": payload["lap"], "lapTimeMs": payload["lapTimeMs"],
                          "points": len(data["distance"]), **data["summary"]}
        if lap is overall:
            track = {"driver": code, "x": data["x"], "y": data["y"],
                     "lengthM": round(data["distance"][-1] + TELEMETRY_STEP_M)}
    sizes["telemetry/*.json"] = tel_bytes
    if track:
        sizes["track.json"] = write_json(out_dir / "track.json", track)

    meta = {
        "year": args.year,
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

    update_index({k: meta[k] for k in ("year", "eventName", "country", "location",
                                       "circuit", "session", "sessionDate")} | {"path": rel_path})

    print("\nFertig:")
    print(f"  Fahrer: {len(results)} | Runden: {len(laps)} | "
          f"Telemetrie: {len(overview)} Fahrer")
    for name, size in sizes.items():
        print(f"  {name:<20} {size / 1024:8.1f} KB")
    print(f"  {'gesamt':<20} {sum(sizes.values()) / 1024:8.1f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
