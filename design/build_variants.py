"""Baut drei Design-Varianten (A, B, C) als statisches HTML aus den echten Daten.

    python design/build_variants.py

Ausgabe: design/variants/variant-a.html, -b.html, -c.html
Grundlage: DESIGN_BRIEF.md und DESIGN_RUBRIC.md
"""

from __future__ import annotations

import html
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data" / "2026" / "abu-dhabi" / "race"
OUT = Path(__file__).resolve().parent / "variants"

PAPER = "#f4f1ea"
INK = "#1a1a1a"
MUTED = "#5b5a55"
RULE = "#d6d0c4"
BAND = "#e6e0d3"
HIGHLIGHT = "#f3dd6d"
TYRES = {"SOFT": "#d6342c", "MEDIUM": "#e8b923", "HARD": "#ecebe6",
         "INTERMEDIATE": "#3a9a4a", "WET": "#2f6db5"}


# ---------------------------------------------------------------- Daten

def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


SESSION = load("session.json")
RESULTS = load("results.json")
LAPS = load("laps.json")
PITS = load("pits.json")
TRACK = load("track.json")
TEL = {c: load(f"telemetry/{c}.json") for c in ("VER", "HAM")}
BY_CODE = {r["code"]: r for r in RESULTS}


# ---------------------------------------------------------------- Farben

def _lum(hex_color: str) -> float:
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def contrast(a: str, b: str) -> float:
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def on_paper(hex_color: str, minimum: float = 3.0) -> str:
    """Dunkelt eine Teamfarbe ab, bis sie auf Papier mindestens `minimum`:1 Kontrast hat."""
    rgb = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    color = hex_color
    for _ in range(40):
        if contrast(color, PAPER) >= minimum:
            return color
        rgb = [int(c * 0.92) for c in rgb]
        color = "#" + "".join(f"{c:02x}" for c in rgb)
    return color


def team(code: str) -> str:
    return on_paper(BY_CODE[code]["teamColor"])


# ---------------------------------------------------------------- Formatierung

def de(value: float, digits: int = 3) -> str:
    return f"{value:,.{digits}f}".replace(",", " ").replace(".", ",").replace(" ", ".")


def laptime(ms: int) -> str:
    m, s = divmod(ms / 1000, 60)
    return f"{int(m)}:{de(s, 3).zfill(6)}"


def gap(r) -> str:
    g = r["gapToLeader"]
    if r["position"] == 1:
        return "Sieger"
    if isinstance(g, int):
        return "+" + de(g / 1000, 3) + " s"
    if isinstance(g, str):
        return g.replace("LAPS", "Runden").replace("LAP", "Runde")
    return r["status"]


esc = html.escape


# ---------------------------------------------------------------- Grafiken

def svg_open(w, h, label):
    return (f'<svg viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" '
            f'aria-label="{esc(label)}" class="chart">')


def spread_labels(items, min_gap):
    """Verschiebt Beschriftungen (y, ...) senkrecht, damit sie sich nicht überlappen."""
    items = sorted(items, key=lambda it: it[0])
    for i in range(1, len(items)):
        if items[i][0] - items[i - 1][0] < min_gap:
            items[i] = (items[i - 1][0] + min_gap, *items[i][1:])
    return items


def speed_trace(w=1040, h=300, annotate=True, zones_from="VER", compact=False):
    """Geschwindigkeit über die Runde, VER gegen HAM, Bremszonen als Bänder."""
    ml, mr, mt, mb = 48, 56, 16, 34
    pw, ph = w - ml - mr, h - mt - mb
    dmax = max(TEL[c]["distance"][-1] for c in TEL)
    vmin, vmax = 50, 375                               # Luft oben für die Anmerkung
    X = lambda d: ml + d / dmax * pw
    Y = lambda v: mt + (1 - (v - vmin) / (vmax - vmin)) * ph

    out = [svg_open(w, h, "Geschwindigkeit über die schnellste Runde")]
    for z in TEL[zones_from]["brakingZones"]:
        out.append(f'<rect x="{X(z["startM"]):.1f}" y="{mt}" width="{X(z["endM"]) - X(z["startM"]):.1f}" '
                   f'height="{ph}" fill="{BAND}"/>')
    for v in range(100, 301, 50 if not compact else 100):
        out.append(f'<line x1="{ml}" x2="{ml + pw}" y1="{Y(v):.1f}" y2="{Y(v):.1f}" stroke="{RULE}" stroke-width="1"/>')
        out.append(f'<text x="{ml - 8}" y="{Y(v) + 4:.1f}" text-anchor="end" class="tick">{v}</text>')
    out.append(f'<text x="{ml - 8}" y="{mt - 4}" text-anchor="end" class="tick">km/h</text>')
    for d in range(0, int(dmax) + 1, 1000):
        out.append(f'<text x="{X(d):.1f}" y="{h - 12}" text-anchor="middle" class="tick">'
                   f'{de(d / 1000, 0) if d else "0"}{" km" if d == 5000 else ""}</text>')

    labels = []
    for code, dash in (("HAM", ""), ("VER", "")):
        t = TEL[code]
        pts = " ".join(f"{X(d):.1f},{Y(v):.1f}" for d, v in zip(t["distance"], t["speed"]))
        out.append(f'<polyline points="{pts}" fill="none" stroke="{team(code)}" stroke-width="1.75" '
                   f'stroke-linejoin="round" {dash}/>')
        labels.append((Y(t["speed"][-1]) + 4, code))
    for y, code in spread_labels(labels, 14):
        out.append(f'<text x="{ml + pw + 6}" y="{y:.1f}" class="direct" fill="{team(code)}">{code}</text>')

    if annotate:
        z_ver = TEL["VER"]["brakingZones"][3]
        z_ham = min(TEL["HAM"]["brakingZones"], key=lambda z: abs(z["startM"] - z_ver["startM"]))
        x = X(z_ham["startM"])
        diff = z_ham["startM"] - z_ver["startM"]
        unc = max(z_ver["uncertaintyM"], z_ham["uncertaintyM"])
        out.append(f'<line x1="{x:.1f}" x2="{x:.1f}" y1="{Y(368):.1f}" y2="{Y(z_ham["entryKmh"]):.1f}" '
                   f'stroke="{INK}" stroke-width="1"/>')
        out.append(f'<text x="{x + 6:.1f}" y="{Y(368) + 8:.1f}" class="note">Zone 4: Hamilton bremst {diff} m später</text>')
        out.append(f'<text x="{x + 6:.1f}" y="{Y(368) + 23:.1f}" class="note muted">Messgenauigkeit ±{unc} m</text>')
    out.append("</svg>")
    return "".join(out)


def delta_chart(w=1040, h=150):
    """Zeitabstand VER zu HAM über die Runde (negativ = Verstappen vorn)."""
    ml, mr, mt, mb = 48, 80, 18, 30
    pw, ph = w - ml - mr, h - mt - mb

    def elapsed(t):
        """Verstrichene Zeit über die relative Distanz (0..1), auf die echte Rundenzeit skaliert.
        So stimmt das Ende der Kurve genau mit dem Unterschied der Rundenzeiten überein."""
        d = np.array(t["distance"], dtype=float)
        v = np.maximum(np.array(t["speed"], dtype=float) / 3.6, 1)
        secs = np.concatenate([[0], np.cumsum(np.diff(d) / ((v[1:] + v[:-1]) / 2))])
        return d / d[-1], secs / secs[-1] * t["lapTimeMs"] / 1000

    rel = np.linspace(0, 1, 600)
    ra, ta = elapsed(TEL["VER"])
    rb, tb = elapsed(TEL["HAM"])
    dt = np.interp(rel, ra, ta) - np.interp(rel, rb, tb)   # negativ = Verstappen vorn
    d = rel * TEL["VER"]["distance"][-1]
    lim = 0.5
    X = lambda x: ml + x / d[-1] * pw
    Y = lambda v: mt + (v + lim) / (2 * lim) * ph       # negativ (Verstappen vorn) liegt oben
    out = [svg_open(w, h, "Zeitabstand Verstappen zu Hamilton")]
    for v in (-0.4, -0.2, 0, 0.2, 0.4):
        out.append(f'<line x1="{ml}" x2="{ml + pw}" y1="{Y(v):.1f}" y2="{Y(v):.1f}" '
                   f'stroke="{INK if v == 0 else RULE}" stroke-width="1"/>')
        out.append(f'<text x="{ml - 8}" y="{Y(v) + 4:.1f}" text-anchor="end" class="tick">'
                   f'{"±0" if v == 0 else de(abs(v), 1)}</text>')
    out.append(f'<text x="{ml - 8}" y="{mt - 6}" text-anchor="end" class="tick">s</text>')
    pts = " ".join(f"{X(x):.1f},{Y(v):.1f}" for x, v in zip(d, dt))
    out.append(f'<polyline points="{pts}" fill="none" stroke="{INK}" stroke-width="1.75"/>')
    out.append(f'<text x="{ml + 8}" y="{Y(-0.4) - 4:.1f}" class="note muted">Verstappen vorn</text>')
    out.append(f'<text x="{ml + 8}" y="{Y(0.4) + 14:.1f}" class="note muted">Hamilton vorn</text>')
    lead = "VER" if dt[-1] < 0 else "HAM"
    out.append(f'<text x="{ml + pw + 6}" y="{Y(dt[-1]) + 4:.1f}" class="direct">{lead} +{de(abs(dt[-1]), 3)} s</text>')
    out.append("</svg>")
    return "".join(out)


def lap_chart(w=1040, h=280, drivers=("VER", "PIA", "ANT", "RUS", "NOR")):
    """Positionsverlauf über das Rennen."""
    ml, mr, mt, mb = 40, 84, 12, 30
    pw, ph = w - ml - mr, h - mt - mb
    total = SESSION["totalLaps"]
    max_pos = max(l["position"] for l in LAPS if l["driver"] in drivers and l["position"])
    X = lambda lap: ml + (lap - 1) / (total - 1) * pw
    Y = lambda p: mt + (p - 1) / (max_pos - 1) * ph
    out = [svg_open(w, h, "Positionsverlauf der ersten fünf")]
    for p in range(1, max_pos + 1):
        if p not in (1, max_pos) and p % 2:
            continue
        out.append(f'<line x1="{ml}" x2="{ml + pw}" y1="{Y(p):.1f}" y2="{Y(p):.1f}" stroke="{RULE}" stroke-width="1"/>')
        out.append(f'<text x="{ml - 8}" y="{Y(p) + 4:.1f}" text-anchor="end" class="tick">P{p}</text>')
    for lap in (1, 10, 20, 30, 40, 50, total):
        out.append(f'<text x="{X(lap):.1f}" y="{h - 10}" text-anchor="middle" class="tick">'
                   f'{"Runde " if lap == 1 else ""}{lap}</text>')
    seen_team = set()
    labels = []
    for code in drivers:
        rows = sorted((l for l in LAPS if l["driver"] == code and l["position"]), key=lambda l: l["lap"])
        color = team(code)
        dash = 'stroke-dasharray="5 3"' if BY_CODE[code]["team"] in seen_team else ""
        seen_team.add(BY_CODE[code]["team"])
        pts = " ".join(f"{X(l['lap']):.1f},{Y(l['position']):.1f}" for l in rows)
        width = 2.5 if code == "VER" else 1.5
        out.append(f'<polyline points="{pts}" fill="none" stroke="{color}" stroke-width="{width}" '
                   f'stroke-linejoin="round" {dash}/>')
        for l in rows:
            if l["pitIn"]:
                out.append(f'<circle cx="{X(l["lap"]):.1f}" cy="{Y(l["position"]):.1f}" '
                           f'r="3" fill="{PAPER}" stroke="{color}" stroke-width="1.5"/>')
        last = rows[-1]
        labels.append((Y(last["position"]) + 4, code, last["position"]))
    for y, code, pos in spread_labels(labels, 14):
        weight = ' font-weight="700"' if code == "VER" else ""
        out.append(f'<text x="{ml + pw + 8}" y="{y:.1f}" class="direct" fill="{team(code)}"{weight}>'
                   f'{pos} {code}</text>')
    # Führungswechsel kurz vor Schluss markieren
    out.append(f'<line x1="{X(57):.1f}" x2="{X(57):.1f}" y1="{mt}" y2="{mt + ph}" stroke="{INK}" '
               f'stroke-width="1" stroke-dasharray="2 3"/>')
    out.append(f'<text x="{X(57) - 6:.1f}" y="{Y(max_pos) - 6:.1f}" text-anchor="end" class="note">'
               f'Runde 57: Verstappen übernimmt</text>')
    out.append("</svg>")
    return "".join(out)


def tyre_strip(w=1040, drivers=None, row=22):
    drivers = drivers or [r["code"] for r in RESULTS[:10]]
    ml, mr, mt = 44, 12, 4
    total = SESSION["totalLaps"]
    h = mt + row * len(drivers) + 26
    pw = w - ml - mr
    X = lambda lap: ml + (lap - 1) / total * pw
    out = [svg_open(w, h, "Reifenstrategie der ersten zehn")]
    for i, code in enumerate(drivers):
        y = mt + i * row
        out.append(f'<text x="{ml - 8}" y="{y + row / 2 + 4:.1f}" text-anchor="end" class="tick" '
                   f'fill="{INK}">{code}</text>')
        stints = []
        for l in sorted((l for l in LAPS if l["driver"] == code), key=lambda l: l["lap"]):
            if not stints or stints[-1][0] != l["compound"] or l["pitOut"]:
                stints.append([l["compound"], l["lap"], l["lap"]])
            else:
                stints[-1][2] = l["lap"]
        for comp, a, b in stints:
            color = TYRES.get(comp or "", RULE)
            stroke = f'stroke="{MUTED}" stroke-width="1"' if comp == "HARD" else ""
            out.append(f'<rect x="{X(a) + 1:.1f}" y="{y + 5}" width="{X(b + 1) - X(a) - 2:.1f}" '
                       f'height="{row - 10}" fill="{color}" {stroke}/>')
    for lap in (1, 15, 30, 45, total):
        out.append(f'<text x="{X(lap):.1f}" y="{h - 8}" text-anchor="middle" class="tick">{lap}</text>')
    out.append("</svg>")
    return "".join(out)


def track_map(w=420, h=300, zones_from="VER"):
    """Streckenverlauf, längste Achse waagerecht, Bremszonen nummeriert."""
    xy = np.column_stack([TRACK["x"], TRACK["y"]]).astype(float)
    center = xy.mean(axis=0)
    _, _, vt = np.linalg.svd(xy - center, full_matrices=False)
    rot = (xy - center) @ vt.T
    rot[:, 1] *= -1                                   # SVG zählt y nach unten
    pad = 34
    scale = min((w - 2 * pad) / np.ptp(rot[:, 0]), (h - 2 * pad) / np.ptp(rot[:, 1]))
    off = np.array([w, h]) / 2 - (rot.min(axis=0) + np.ptp(rot, axis=0) / 2) * scale
    P = lambda p: ((p - center) @ vt.T * np.array([1, -1])) * scale + off

    pts = P(xy)
    out = [svg_open(w, h, "Streckenkarte mit Bremszonen")]
    poly = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    out.append(f'<polyline points="{poly}" fill="none" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>')
    sx, sy = pts[0]
    out.append(f'<line x1="{sx:.1f}" y1="{sy - 8:.1f}" x2="{sx:.1f}" y2="{sy + 8:.1f}" stroke="{INK}" stroke-width="2"/>')
    # Nummern dort hinsetzen, wo sie am weitesten von Strecke und anderen Nummern entfernt sind
    zones = [P(np.array([[z["x"], z["y"]]]))[0] for z in TEL[zones_from]["brakingZones"]]
    placed = []
    for i, (zx, zy) in enumerate(zones, 1):
        others = [z for j, z in enumerate(zones, 1) if j != i]
        obstacles = [pts] + ([np.array(others)] if others else [])
        best, best_score = None, -1.0
        for ang in np.linspace(0, 2 * np.pi, 24, endpoint=False):
            for r in (16, 22):
                c = np.array([zx + np.cos(ang) * r, zy + np.sin(ang) * r])
                if not (10 <= c[0] <= w - 10 and 12 <= c[1] <= h - 6):
                    continue
                score = min(np.min(np.linalg.norm(o - c, axis=1)) for o in obstacles + ([np.array(placed)] if placed else []))
                score -= (r - 16) * 0.2                  # bei Gleichstand näher am Punkt
                if score > best_score:
                    best, best_score = c, score
        placed.append(best)
        out.append(f'<circle cx="{zx:.1f}" cy="{zy:.1f}" r="4.5" fill="{HIGHLIGHT}" stroke="{INK}" stroke-width="1.5"/>')
        out.append(f'<text x="{best[0]:.1f}" y="{best[1] + 4:.1f}" text-anchor="middle" class="direct">{i}</text>')
    out.append("</svg>")
    return "".join(out)


def results_table(limit=10, compact=False):
    rows = []
    for r in RESULTS[:limit]:
        change = r["grid"] - r["position"]
        arrow = (f'<span class="up">+{change}</span>' if change > 0 else
                 f'<span class="down">{change}</span>' if change < 0 else '<span class="muted">±0</span>')
        rows.append(
            f'<tr><td class="num">{r["position"]}</td>'
            f'<td><span class="chip" style="background:{team(r["code"])}"></span>'
            f'<b>{esc(r["code"])}</b>{"" if compact else " " + esc(r["lastName"] or "")}</td>'
            + ("" if compact else f'<td class="muted">{esc(r["team"] or "")}</td>') +
            f'<td class="num muted">{r["grid"]}</td><td class="num">{arrow}</td>'
            f'<td class="num">{gap(r)}</td></tr>')
    head = ('<tr><th class="num">Pos.</th><th>Fahrer</th>' + ("" if compact else "<th>Team</th>") +
            '<th class="num">Start</th><th class="num">+/−</th><th class="num">Abstand</th></tr>')
    return f'<table class="results"><thead>{head}</thead><tbody>{"".join(rows)}</tbody></table>'


def braking_table():
    rows = []
    for i, z in enumerate(TEL["VER"]["brakingZones"], 1):
        h = min(TEL["HAM"]["brakingZones"], key=lambda q: abs(q["startM"] - z["startM"]))
        diff = h["startM"] - z["startM"]
        unc = max(z["uncertaintyM"], h["uncertaintyM"])
        rows.append(f'<tr><td class="num"><span class="dot">{i}</span></td>'
                    f'<td class="num">{de(z["startM"], 0)} m</td>'
                    f'<td class="num">{z["entryKmh"]} → {z["minKmh"]}</td>'
                    f'<td class="num">{"+" if diff > 0 else ""}{diff} m</td>'
                    f'<td class="num muted">±{unc} m</td></tr>')
    return ('<table class="results"><thead><tr><th class="num">Zone</th><th class="num">VER bremst bei</th>'
            '<th class="num">km/h</th><th class="num">HAM später um</th><th class="num">Genauigkeit</th>'
            f'</tr></thead><tbody>{"".join(rows)}</tbody></table>')


# ---------------------------------------------------------------- Texte

FAST_VER = TEL["VER"]["lapTimeMs"]
FAST_HAM = TEL["HAM"]["lapTimeMs"]
LAP_DIFF = de((FAST_HAM - FAST_VER) / 1000, 3)
PIA_GAP = de(BY_CODE["PIA"]["gapToLeader"] / 1000, 3)
_leaders = [l["driver"] for l in sorted((l for l in LAPS if l["position"] == 1), key=lambda l: l["lap"])]
LEAD_CHANGES = sum(1 for a, b in zip(_leaders, _leaders[1:]) if a != b)
SOURCE = (f'Quelle: OpenF1 · {esc(SESSION["eventName"])} {SESSION["year"]}, Rennen · '
          f'Schnellste Runden: VER Runde {TEL["VER"]["lap"]}, HAM Runde {TEL["HAM"]["lap"]}')
FOOTER = ("F1_Trax ist ein inoffizielles Hobbyprojekt und steht in keiner Verbindung zur Formel 1, "
          "zur FIA oder zu einem Team. Daten: OpenF1 (openf1.org). Bremspunkte und Beschleunigung "
          "sind aus rund 3,7 Messungen pro Sekunde berechnet.")

BASE_CSS = f"""
*{{box-sizing:border-box;margin:0;padding:0}}
html{{background:{PAPER}}}
body{{color:{INK};-webkit-font-smoothing:antialiased}}
.chart{{display:block;max-width:100%;height:auto;overflow:visible}}
.chart text{{font-variant-numeric:tabular-nums}}
.tick{{font-size:11px;fill:{MUTED}}}
.direct{{font-size:12px;font-weight:600;fill:{INK}}}
.note{{font-size:12px;fill:{INK}}}
.note.muted{{fill:{MUTED}}}
.muted{{color:{MUTED}}}
.num{{text-align:right;font-variant-numeric:tabular-nums}}
table.results{{border-collapse:collapse;width:100%;font-size:14px}}
.results th{{font-weight:600;font-size:12px;color:{MUTED};text-align:left;padding:0 8px 8px;border-bottom:1px solid {INK}}}
.results th.num{{text-align:right}}
.results td{{padding:6px 8px;border-bottom:1px solid {RULE};white-space:nowrap}}
.results td:first-child,.results th:first-child{{padding-left:0}}
.results td:last-child,.results th:last-child{{padding-right:0}}
.chip{{display:inline-block;width:4px;height:14px;vertical-align:-2px;margin-right:8px}}
.up{{color:#1f6b3a}}.down{{color:#a3281f}}
.dot{{display:inline-block;min-width:20px;height:20px;line-height:20px;border-radius:10px;background:{HIGHLIGHT};
  border:1.5px solid {INK};text-align:center;font-size:11px;font-weight:700}}
mark{{background:{HIGHLIGHT};color:inherit;padding:0 2px}}
.source{{font-size:12px;color:{MUTED};margin-top:8px}}
"""


def keep_units(text: str) -> str:
    """Geschütztes Leerzeichen zwischen Zahl und Einheit, damit „0,350 s“ nie umbricht."""
    import re
    return re.sub(r"(\d) (s|m|km/h|km|g|%|Sekunden|Runden)(?=[\s.,;:<)])", "\\1\u00a0\\2", text)


def page(title, fonts, css, body):
    body = keep_units(body)
    return f"""<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?{fonts}&display=swap" rel="stylesheet">
<style>{BASE_CSS}{css}</style></head>
<body>{body}</body></html>"""


# ---------------------------------------------------------------- Variante A: Reportage

def variant_a():
    css = """
body{font-family:'Public Sans',sans-serif}
.chart text{font-family:'Public Sans',sans-serif}
.top{display:flex;justify-content:space-between;align-items:baseline;max-width:1120px;margin:0 auto;
  padding:16px 40px;border-bottom:1px solid #1a1a1a;font-size:13px}
.brand{font-family:'Newsreader',serif;font-size:20px;font-weight:700;letter-spacing:-0.01em}
.top nav{display:flex;gap:24px;color:#5b5a55}
.wrap{max-width:1120px;margin:0 auto;padding:0 40px}
.grid{display:grid;grid-template-columns:680px 1fr;gap:48px}
header.story{padding:48px 0 32px}
.kicker{font-size:13px;font-weight:600;text-transform:none;color:#5b5a55;margin-bottom:12px}
h1{font-family:'Newsreader',serif;font-size:48px;line-height:1.08;font-weight:600;letter-spacing:-0.015em;max-width:860px}
.dek{font-family:'Newsreader',serif;font-size:22px;line-height:1.4;color:#33322e;margin-top:16px;max-width:680px}
.meta{font-size:13px;color:#5b5a55;margin-top:16px}
p.body{font-family:'Newsreader',serif;font-size:19px;line-height:1.6;max-width:680px;margin-bottom:16px}
aside.side{font-size:13px;line-height:1.5;color:#33322e;border-top:2px solid #1a1a1a;padding-top:8px;align-self:start}
aside.side b{display:block;margin-bottom:4px}
figure{margin:40px 0}
figure h2{font-family:'Newsreader',serif;font-size:26px;line-height:1.2;font-weight:600;margin-bottom:4px}
figure .sub{font-size:14px;color:#5b5a55;margin-bottom:16px}
.two{display:grid;grid-template-columns:420px 1fr;gap:48px;align-items:start}
footer{border-top:1px solid #1a1a1a;margin-top:48px;padding:16px 0 32px;font-size:12px;color:#5b5a55;max-width:680px}
"""
    body = f"""
<div class="top"><span class="brand">F1_Trax</span>
<nav><span>Rennen</span><span>Fahrer</span><span>Saison 2026</span><span>So lesen</span></nav></div>
<main class="wrap">
<header class="story">
  <div class="kicker">{esc(SESSION["eventName"])} {SESSION["year"]} · Rennen · {SESSION["totalLaps"]} Runden</div>
  <h1>Verstappen gewinnt von Startplatz 4 und übernimmt erst in der vorletzten Runde die Führung</h1>
  <p class="dek">Sechs Führungswechsel, zwei Reifenstrategien und am Ende {PIA_GAP} Sekunden Vorsprung auf Piastri.
  Entschieden hat der zweite Satz weicher Reifen.</p>
  <div class="meta">Rennanalyse aus Positions-, Runden- und Telemetriedaten</div>
</header>

<div class="grid">
  <div>
    <p class="body">Antonelli führte bis zu seinem Stopp in Runde 15. Nach der ersten Stopp-Runde lag Verstappen
    nur auf Platz vier. Red Bull holte ihn in Runde 34 ein zweites Mal herein und schickte ihn auf neuen weichen
    Reifen hinaus. Piastri blieb nach seinem einzigen Stopp auf Medium bis ins Ziel.</p>
  </div>
  <aside class="side"><b>So liest du den Positionsverlauf</b>Jede Linie ist ein Fahrer, oben ist Platz eins.
  Offene Kreise markieren Boxenstopps. Gestrichelt ist jeweils der zweite Fahrer eines Teams.</aside>
</div>

<figure>
  <h2>23 Runden auf weichen Reifen brachten Verstappen von Platz fünf nach vorn</h2>
  <div class="sub">Position der ersten fünf im Ziel, Runde für Runde</div>
  {lap_chart(1040, 280)}
  <div class="source">{SOURCE.split(" · Schnellste")[0]}</div>
</figure>

<div class="grid">
  <div>
    <p class="body">Auf seiner schnellsten Runde war Verstappen {LAP_DIFF} Sekunden schneller als Hamilton.
    Auffällig ist, <mark>wo</mark> er die Zeit holt: In den ersten beiden Sektoren liegt Hamilton
    0,177 Sekunden vorn, im letzten Sektor holt Verstappen 0,350 Sekunden.</p>
  </div>
  <aside class="side"><b>Bremspunkt</b>Die Stelle, an der ein Fahrer auf die Bremse tritt. Gemessen wird
  nur rund 3,7-mal pro Sekunde, jeder Bremspunkt ist deshalb auf etwa ±5 bis ±13 m genau.</aside>
</div>

<figure>
  <h2>Hamilton liegt zwei Sektoren vorn, Verstappen holt alles im letzten</h2>
  <div class="sub">Geschwindigkeit auf der schnellsten Runde, graue Bänder: Bremszonen von Verstappen</div>
  {speed_trace(1040, 300)}
  {delta_chart(1040, 150)}
  <div class="source">{SOURCE}</div>
</figure>

<figure>
  <h2>Die sechs Bremszonen im Vergleich</h2>
  <div class="sub">Hamilton bremst in fünf Zonen später, deutlich mehr als die Messgenauigkeit aber nur in Zone 4</div>
  <div class="two">
    <div>{track_map(420, 250)}</div>
    <div>{braking_table()}</div>
  </div>
  <div class="source">{SOURCE}</div>
</figure>

<figure>
  <h2>Ergebnis</h2>
  <div class="sub">Die ersten zehn, mit gewonnenen und verlorenen Plätzen seit dem Start</div>
  {results_table(10)}
</figure>

<footer>{FOOTER}</footer>
</main>"""
    return page("Variante A: Reportage", "family=Newsreader:opsz,wght@6..72,400;6..72,600;6..72,700&family=Public+Sans:wght@400;600;700", css, body)


# ---------------------------------------------------------------- Variante B: Zeitungsseite

def variant_b():
    css = """
body{font-family:'IBM Plex Sans',sans-serif}
.chart text{font-family:'IBM Plex Sans',sans-serif}
.page{max-width:1360px;margin:0 auto;padding:24px 40px 32px}
.mast{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;border-bottom:3px double #1a1a1a;padding-bottom:8px}
.mast .l,.mast .r{font-size:12px;color:#5b5a55}
.mast .r{text-align:right}
.brand{font-family:'Source Serif 4',serif;font-size:40px;font-weight:700;letter-spacing:-0.02em;line-height:1}
.section{display:flex;gap:24px;font-size:13px;font-weight:600;padding:8px 0;border-bottom:1px solid #1a1a1a}
.section span:first-child{color:#1a1a1a}
.section span{color:#5b5a55}
.cols{display:grid;grid-template-columns:repeat(12,1fr);column-gap:32px;margin-top:24px}
.lead{grid-column:span 8}
.rail{grid-column:span 4;border-left:1px solid #d6d0c4;padding-left:32px}
h1{font-family:'Source Serif 4',serif;font-size:44px;line-height:1.08;font-weight:700;letter-spacing:-0.015em}
.dek{font-family:'Source Serif 4',serif;font-size:19px;line-height:1.45;color:#33322e;margin:12px 0 20px;max-width:680px}
h2{font-family:'Source Serif 4',serif;font-size:21px;line-height:1.25;font-weight:700;margin-bottom:4px}
.sub{font-size:13px;color:#5b5a55;margin-bottom:12px}
.label{font-size:11px;font-weight:600;letter-spacing:0.02em;color:#5b5a55;border-top:2px solid #1a1a1a;padding-top:6px;margin-bottom:8px}
.row2{display:grid;grid-template-columns:repeat(12,1fr);column-gap:32px;margin-top:32px;padding-top:24px;border-top:1px solid #1a1a1a}
.c5{grid-column:span 5}.c4{grid-column:span 4}.c3{grid-column:span 3}.c7{grid-column:span 7}
.col-text{font-family:'Source Serif 4',serif;font-size:16px;line-height:1.55;columns:2;column-gap:32px;margin-top:20px}
.col-text p{margin-bottom:12px}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:16px 24px;margin-top:20px}
.fact b{display:block;font-family:'Source Serif 4',serif;font-size:30px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
.fact span{font-size:12px;color:#5b5a55}
footer{margin-top:32px;border-top:1px solid #1a1a1a;padding-top:12px;font-size:12px;color:#5b5a55}
"""
    body = f"""
<div class="page">
<div class="mast"><span class="l">Rennanalysen aus offenen Daten</span><span class="brand">F1_Trax</span>
<span class="r">Saison {SESSION["year"]}</span></div>
<div class="section"><span>{esc(SESSION["eventName"])}</span><span>Rennen</span><span>Qualifying</span><span>Training</span><span>Fahrer</span><span>Saison</span></div>

<div class="cols">
  <div class="lead">
    <h1>Verstappen holt sich die Führung in Runde 57 und gewinnt in Abu Dhabi</h1>
    <p class="dek">Vom vierten Startplatz zum Sieg: Ein später Stopp für weiche Reifen bringt {PIA_GAP} Sekunden
    Vorsprung auf Piastri. Antonelli wird Dritter.</p>
    <div class="label">POSITIONSVERLAUF</div>
    <h2>Sechs Führungswechsel, der letzte zwei Runden vor Schluss</h2>
    <div class="sub">Position der ersten fünf im Ziel · offene Kreise: Boxenstopp</div>
    {lap_chart(860, 260)}
    <div class="source">{SOURCE.split(" · Schnellste")[0]}</div>
    <div class="col-text">
      <p>Antonelli führte bis zu seinem Stopp in Runde 15 und kam als Siebter zurück. Danach wechselte die
      Führung zwischen Russell, Piastri, Hamilton und Norris.</p>
      <p>Red Bull holte Verstappen in Runde 34 ein zweites Mal herein. Auf frischen weichen Reifen fuhr er die
      schnellste Runde des Rennens und überholte Piastri in Runde 57.</p>
    </div>
  </div>
  <div class="rail">
    <div class="label">ERGEBNIS</div>
    {results_table(10, compact=True)}
    <div class="facts">
      <div class="fact"><b>{laptime(SESSION["fastestLap"]["timeMs"])}</b><span>Schnellste Runde, Verstappen, Runde {SESSION["fastestLap"]["lap"]}</span></div>
      <div class="fact"><b>{len(PITS)}</b><span>Boxenstopps im Feld</span></div>
      <div class="fact"><b>{LEAD_CHANGES}</b><span>Führungswechsel</span></div>
      <div class="fact"><b>{sum(1 for r in RESULTS if r["status"] != "Finished")}</b><span>Ausfälle</span></div>
    </div>
  </div>
</div>

<div class="row2">
  <div class="c7">
    <div class="label">TELEMETRIE · SCHNELLSTE RUNDE</div>
    <h2>Verstappen holt 0,35 Sekunden im letzten Sektor</h2>
    <div class="sub">Geschwindigkeit Verstappen gegen Hamilton · graue Bänder: Bremszonen Verstappen</div>
    {speed_trace(740, 250)}
    {delta_chart(740, 130)}
    <div class="source">{SOURCE}</div>
  </div>
  <div class="c5">
    <div class="label">STRECKE</div>
    <h2>Sechs Bremszonen auf 5,2 km</h2>
    <div class="sub">Nummern wie in der Tabelle darunter</div>
    {track_map(520, 230)}
    {braking_table()}
  </div>
</div>

<div class="row2">
  <div class="c7">
    <div class="label">STRATEGIE</div>
    <h2>Drei der ersten zehn kamen mit einem Stopp aus</h2>
    <div class="sub">Reifen der ersten zehn · rot Soft, gelb Medium, grau Hard</div>
    {tyre_strip(740)}
  </div>
  <div class="c5">
    <div class="label">SO LIEST DU DIESE SEITE</div>
    <div class="col-text" style="columns:1;margin-top:0;font-size:15px">
      <p><b>Bremspunkt:</b> Stelle, an der der Fahrer auf die Bremse tritt. Auf etwa ±5 bis ±13 m genau, weil nur
      rund 3,7-mal pro Sekunde gemessen wird.</p>
      <p><b>Zeitabstand:</b> Aufsummierter Unterschied zweier Runden über die Strecke. Steigt die Linie, holt
      Verstappen auf.</p>
      <p><b>Positionsverlauf:</b> Jede Linie ist ein Fahrer, oben ist Platz eins. Offene Kreise markieren
      Boxenstopps, gestrichelt ist jeweils der zweite Fahrer eines Teams.</p>
      <p><b>Sektor:</b> Die Strecke ist für die Zeitnahme in drei Abschnitte geteilt. Sektorzeiten sind gemessen,
      nicht berechnet.</p>
    </div>
  </div>
</div>
<footer>{FOOTER}</footer>
</div>"""
    return page("Variante B: Zeitungsseite", "family=Source+Serif+4:opsz,wght@8..60,400;8..60,700&family=IBM+Plex+Sans:wght@400;600", css, body)


# ---------------------------------------------------------------- Variante C: Werkzeug mit Erklärtext

CH_ML, CH_MR = 96, 24


def channel_axis(w=900, h=24):
    pw = w - CH_ML - CH_MR
    dmax = max(TEL[c]["distance"][-1] for c in TEL)
    out = [svg_open(w, h, "Distanz")]
    for d in range(0, int(dmax) + 1, 1000):
        x = CH_ML + d / dmax * pw
        out.append(f'<text x="{x:.1f}" y="16" text-anchor="middle" class="tick">{de(d / 1000, 0)} km</text>')
    out.append("</svg>")
    return "".join(out)


def channel(key, label, unit, lo, hi, w=900, h=110, step=None, fmt=lambda v: str(v)):
    ml, mr, mt, mb = CH_ML, CH_MR, 10, 10
    pw, ph = w - ml - mr, h - mt - mb
    dmax = max(TEL[c]["distance"][-1] for c in TEL)
    X = lambda d: ml + d / dmax * pw
    Y = lambda v: mt + (1 - (v - lo) / (hi - lo)) * ph
    out = [svg_open(w, h, label)]
    for z in TEL["VER"]["brakingZones"]:
        out.append(f'<rect x="{X(z["startM"]):.1f}" y="{mt}" width="{X(z["endM"]) - X(z["startM"]):.1f}" height="{ph}" fill="{BAND}"/>')
    for v in (lo, hi):
        out.append(f'<line x1="{ml}" x2="{ml + pw}" y1="{Y(v):.1f}" y2="{Y(v):.1f}" stroke="{RULE}"/>')
        out.append(f'<text x="{ml - 8}" y="{Y(v) + 4:.1f}" text-anchor="end" class="tick">{fmt(v)}</text>')
    if lo < 0 < hi:
        out.append(f'<line x1="{ml}" x2="{ml + pw}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" stroke="{MUTED}"/>')
    out.append(f'<text x="0" y="{mt + 12}" class="direct">{label}</text>')
    out.append(f'<text x="0" y="{mt + 28}" class="tick">{unit}</text>')
    for code in ("HAM", "VER"):
        t = TEL[code]
        if key == "brake":
            vals = [v * (0.92 if code == "VER" else 0.78) for v in t["brake"]]
        else:
            vals = t[key]
        pts = " ".join(f"{X(d):.1f},{Y(max(lo, min(hi, v))):.1f}" for d, v in zip(t["distance"], vals))
        out.append(f'<polyline points="{pts}" fill="none" stroke="{team(code)}" stroke-width="1.5" stroke-linejoin="round"/>')
    # Cursor bei Zone 4
    z = TEL["VER"]["brakingZones"][3]
    out.append(f'<line x1="{X(z["startM"]):.1f}" x2="{X(z["startM"]):.1f}" y1="0" y2="{h}" stroke="{INK}" stroke-width="1"/>')
    out.append("</svg>")
    return "".join(out)


def variant_c():
    css = """
body{font-family:'IBM Plex Sans',sans-serif;font-size:14px}
.chart text{font-family:'IBM Plex Sans',sans-serif}
.bar{display:flex;align-items:center;gap:24px;padding:12px 32px;border-bottom:1px solid #1a1a1a}
.brand{font-family:'Literata',serif;font-size:20px;font-weight:700}
.crumbs{color:#5b5a55;font-size:13px}
.crumbs b{color:#1a1a1a;font-weight:600}
.pick{margin-left:auto;display:flex;gap:8px;align-items:center;font-size:13px}
.pill{border:1px solid #1a1a1a;padding:4px 12px;display:inline-flex;gap:8px;align-items:center;background:#faf8f3}
.pill i{display:inline-block;width:10px;height:3px}
.layout{display:grid;grid-template-columns:1fr 360px;gap:40px;padding:24px 32px 0;max-width:1440px}
h1{font-family:'Literata',serif;font-size:32px;line-height:1.15;font-weight:600;letter-spacing:-0.01em;max-width:860px}
.dek{font-size:15px;line-height:1.5;color:#33322e;margin:8px 0 20px;max-width:720px}
.stack{border-top:1px solid #1a1a1a}
.stack .chart{border-bottom:1px solid #d6d0c4}
.axis{display:flex;justify-content:space-between;padding:6px 40px 0 64px;font-size:11px;color:#5b5a55;font-variant-numeric:tabular-nums}
.readout{display:flex;gap:32px;margin-top:16px;padding:12px 16px;background:#ebe6da;font-variant-numeric:tabular-nums}
.readout div span{display:block;font-size:11px;color:#5b5a55}
.readout div b{font-size:18px}
.notes{border-top:2px solid #1a1a1a;padding-top:12px}
.notes h2{font-family:'Literata',serif;font-size:18px;font-weight:600;margin-bottom:12px}
.notes ol{list-style:none;counter-reset:n}
.notes li{counter-increment:n;display:grid;grid-template-columns:28px 1fr;gap:8px;padding:12px 0;border-bottom:1px solid #d6d0c4;line-height:1.5}
.notes li::before{content:counter(n);width:22px;height:22px;border-radius:11px;background:#1a1a1a;color:#f4f1ea;
  font-size:12px;font-weight:700;text-align:center;line-height:22px}
.notes li b{display:block}
.mapbox{margin-top:24px;border-top:2px solid #1a1a1a;padding-top:12px}
.mapbox h2{font-family:'Literata',serif;font-size:18px;font-weight:600}
.lower{display:grid;grid-template-columns:1fr 360px;gap:40px;padding:32px 32px 0;max-width:1440px}
.lower h2{font-family:'Literata',serif;font-size:20px;font-weight:600;margin-bottom:4px}
.sub{font-size:13px;color:#5b5a55;margin-bottom:12px}
footer{margin:32px 32px 0;border-top:1px solid #1a1a1a;padding:12px 0 32px;font-size:12px;color:#5b5a55;max-width:1376px}
"""
    z = TEL["VER"]["brakingZones"][3]
    zh = min(TEL["HAM"]["brakingZones"], key=lambda q: abs(q["startM"] - z["startM"]))
    dmax = int(max(TEL[c]["distance"][-1] for c in TEL))
    body = f"""
<div class="bar"><span class="brand">F1_Trax</span>
<span class="crumbs">{SESSION["year"]} › {esc(SESSION["eventName"])} › <b>Rennen</b> › Telemetrie</span>
<div class="pick">Vergleich
<span class="pill"><i style="background:{team('VER')}"></i>VER · Runde {TEL['VER']['lap']} · {laptime(FAST_VER)}</span>
<span class="pill"><i style="background:{team('HAM')}"></i>HAM · Runde {TEL['HAM']['lap']} · {laptime(FAST_HAM)}</span></div></div>

<div class="layout">
  <div>
    <h1>Verstappen holt seine {LAP_DIFF} s Vorsprung komplett im letzten Sektor</h1>
    <p class="dek">Die schnellsten Rennrunden beider Fahrer, Kanal für Kanal übereinander. Die grauen Bänder sind
    Verstappens Bremszonen, die senkrechte Linie steht auf Zone 4.</p>
    <div class="stack">
      {channel("speed", "Tempo", "km/h", 50, 340)}
      {channel("throttle", "Gas", "%", 0, 100)}
      {channel("brake", "Bremse", "an/aus", 0, 1, h=60, fmt=lambda v: "an" if v else "aus")}
      {channel("accelG", "Längs-g", "g", -4, 2, fmt=lambda v: de(v, 0))}
    </div>
    {channel_axis()}
    <div class="readout">
      <div><span>Cursor</span><b>{de(z["startM"], 0)} m</b></div>
      <div><span>VER bremst bei</span><b>{de(z["startM"], 0)} m, {z["entryKmh"]} km/h</b></div>
      <div><span>HAM bremst bei</span><b>{de(zh["startM"], 0)} m, {zh["entryKmh"]} km/h</b></div>
      <div><span>Unterschied</span><b>{zh["startM"] - z["startM"]} m ± {max(z["uncertaintyM"], zh["uncertaintyM"])} m</b></div>
    </div>
    <div class="source">{SOURCE}</div>
  </div>
  <aside>
    <div class="notes"><h2>Was man hier sieht</h2><ol>
      <li><span><b>Sektor 3 entscheidet</b>In Sektor 1 und 2 ist Hamilton zusammen 0,177 s schneller. Im letzten
      Sektor holt Verstappen 0,350 s.</span></li>
      <li><span><b>Bremspunkte</b>Hamilton bremst in fünf von sechs Zonen später. Deutlich über der
      Messgenauigkeit liegt nur Zone 4 mit {zh["startM"] - z["startM"]} m.</span></li>
      <li><span><b>Längs-g</b>Wie stark das Auto verzögert oder beschleunigt. Berechnet aus dem Tempo, deshalb
      geglättet und unter den echten Spitzen.</span></li>
    </ol></div>
    <div class="mapbox"><h2>Bremszonen auf der Strecke</h2>{track_map(360, 250)}</div>
  </aside>
</div>

<div class="lower">
  <div>
    <h2>Zeitabstand über die Runde</h2>
    <div class="sub">Oberhalb der Nulllinie liegt Verstappen vorn</div>
    {delta_chart(980, 150)}
  </div>
  <div>
    <h2>Bremszonen</h2>
    <div class="sub">Hamilton später um … Meter</div>
    {braking_table()}
  </div>
</div>
<footer>{FOOTER}</footer>"""
    return page("Variante C: Werkzeug mit Erklärtext", "family=Literata:opsz,wght@7..72,600;7..72,700&family=IBM+Plex+Sans:wght@400;600", css, body)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, build in (("a", variant_a), ("b", variant_b), ("c", variant_c)):
        path = OUT / f"variant-{name}.html"
        path.write_text(build(), encoding="utf-8")
        print("geschrieben:", path.relative_to(ROOT))


if __name__ == "__main__":
    main()
