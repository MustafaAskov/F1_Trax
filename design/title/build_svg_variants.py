"""Zeichnet den Titelwagen als Vektorgrafik nach und baut drei animierte Vorlagen.

Quelle:  design/title/car_cutout.png (freigestellt, Logos entfernt, Wagen schaut nach links)
Ausgabe: design/title/variants/car-a.html  Linienzeichnung
         design/title/variants/car-b.html  Flächige Illustration
         design/title/variants/car-c.html  Silhouette mit Geschwindigkeitskurve

Die Karosserie wird aus den Farbflächen des Bildes nachgezogen (Konturen je Farbklasse).
Die Räder werden nicht nachgezogen, sondern neu gebaut, damit sie sich drehen können.
Benötigt: pip install opencv-python-headless pillow numpy (nur für dieses Skript)
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "design/title/car_cutout.png"
OUT = ROOT / "design/title/variants"
TEL = ROOT / "public/data/2026/yas-marina/race/telemetry/VER.json"

# Radmitten und Radius im freigestellten Bild (per Hough-Kreissuche ermittelt)
WHEELS = [(194.5, 132.5), (714.5, 134.5)]
WHEEL_R = 57
# Lackierung: Titan nur vorn, bis zur senkrechten Kante, an der das Rot beginnt.
# Dahinter ist alles Carbon; dort sind graue Pixel Glanzlichter der Carbon-Struktur.
LIVERY_SPLIT_X = 507

# Palette der Nachtausgabe plus Lackierung
PAPER, INK, MUTED, RULE = "#121211", "#ece8df", "#9b978d", "#34332f"
CARBON, TITAN, TITAN_LIGHT, RED = "#1d1d1f", "#a8a7a2", "#d3d2cc", "#e0261f"


def masks(img: np.ndarray) -> dict[str, np.ndarray]:
    h, w = img.shape[:2]
    rgb = img[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    body = img[..., 3] > 128
    yy, xx = np.mgrid[0:h, 0:w]
    for cx, cy in WHEELS:
        body &= np.hypot(xx - cx, yy - cy) > WHEEL_R + 2
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    red = body & (r - np.maximum(g, b) > 50) & (r > 120)
    dark = body & ~red & (np.maximum(np.maximum(r, g), b) < 70)
    silver = body & ~red & ~dark & (xx < LIVERY_SPLIT_X)
    light = silver & (lum > 175)
    return {"body": body, "silver": silver, "light": light, "red": red}


def smooth(pts: np.ndarray) -> str:
    """Geschlossener Polygonzug als Catmull-Rom-Kurve (kubische Béziers), damit keine Treppen bleiben."""
    n = len(pts)
    d = f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = p1 + (p2 - p0) / 6
        c2 = p2 - (p3 - p1) / 6
        d += f" C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"
    return d + "Z"


def to_path(mask: np.ndarray, min_area: float = 60, eps: float = 1.4, close: int = 3, blur: float = 1.2) -> str:
    m = mask.astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close, close), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    # Weichzeichnen und neu schwellen glättet die Kanten vor dem Nachziehen
    m = (cv2.GaussianBlur(m, (0, 0), blur) > 127).astype(np.uint8) * 255
    contours, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    parts = []
    for c in contours:
        if abs(cv2.contourArea(c)) < min_area:
            continue
        pts = cv2.approxPolyDP(c, eps, True).reshape(-1, 2).astype(float)
        if len(pts) >= 3:
            parts.append(smooth(pts))
    return " ".join(parts)


def wheel(cx: float, cy: float, style: str) -> str:
    """Rad als eigene Gruppe; .spin dreht sich beim Losfahren."""
    spokes = "".join(
        f'<line x1="0" y1="0" x2="{30 * np.cos(a):.1f}" y2="{30 * np.sin(a):.1f}"/>'
        for a in np.linspace(0, 2 * np.pi, 10, endpoint=False)
    )
    # Rote Flankenstreifen links und rechts (wie Soft-Reifen), keine Schrift
    def arc(a0: float, a1: float, r: float = 46) -> str:
        p0 = (r * np.cos(np.radians(a0)), r * np.sin(np.radians(a0)))
        p1 = (r * np.cos(np.radians(a1)), r * np.sin(np.radians(a1)))
        return f'M{p0[0]:.1f},{p0[1]:.1f} A{r},{r} 0 0 1 {p1[0]:.1f},{p1[1]:.1f}'

    stripes = arc(125, 235) + " " + arc(-55, 55)
    if style == "line":
        return f'''<g transform="translate({cx},{cy})"><g class="spin">
  <circle r="{WHEEL_R}" fill="{PAPER}" stroke="{INK}" stroke-width="1.6"/>
  <circle r="36" fill="none" stroke="{INK}" stroke-width="1"/>
  <path d="{stripes}" fill="none" stroke="{RED}" stroke-width="3"/>
  <g stroke="{MUTED}" stroke-width="1">{spokes}</g>
  <circle r="6" fill="none" stroke="{RED}" stroke-width="2"/>
</g></g>'''
    if style == "silhouette":
        return f'''<g transform="translate({cx},{cy})"><g class="spin">
  <circle r="{WHEEL_R}" fill="{PAPER}" stroke="{INK}" stroke-width="2.5"/>
  <g stroke="{INK}" stroke-width="1.2" opacity="0.6">{spokes}</g>
  <circle r="6" fill="{INK}"/>
</g></g>'''
    return f'''<g transform="translate({cx},{cy})"><g class="spin">
  <circle r="{WHEEL_R}" fill="#151517"/>
  <circle r="{WHEEL_R - 1}" fill="none" stroke="#2a2a2d" stroke-width="2"/>
  <path d="{stripes}" fill="none" stroke="{RED}" stroke-width="4.5" stroke-linecap="round"/>
  <circle r="35" fill="#0b0b0c" stroke="#2c2c30" stroke-width="2"/>
  <g stroke="#3a3a3f" stroke-width="2.2">{spokes}</g>
  <circle r="7" fill="{RED}"/>
</g></g>'''


def speed_trace(width: float, base_y: float, height: float) -> str:
    t = json.loads(TEL.read_text(encoding="utf-8"))
    d, v = np.array(t["distance"]), np.array(t["speed"])
    # Läuft von rechts nach links, in Fahrtrichtung des Wagens
    x = width - d / d[-1] * (width + 300)
    y = base_y - (v - 50) / (350 - 50) * height
    return " ".join(f"{a:.1f},{b:.1f}" for a, b in zip(x, y)), t["lapTimeMs"]


CSS = f"""
:root {{ color-scheme: dark; }}
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; background: {PAPER}; color: {INK}; overflow-x: clip; }}
body {{ font: 15px/1.5 "IBM Plex Sans", system-ui, sans-serif; }}
.page {{ max-width: 1360px; margin: 0 auto; padding: 24px 40px 32px; }}
.mast {{ display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; padding-bottom: 8px;
         border-bottom: 3px double {INK}; }}
.mast b {{ font: 700 40px/1 "Source Serif 4", Georgia, serif; letter-spacing: -0.02em; }}
.mast span {{ font-size: 12px; color: {MUTED}; }}
.mast span:last-child {{ text-align: right; }}
.label {{ margin: 40px 0 8px; max-width: 760px; border-top: 2px solid {INK}; padding-top: 6px;
          font-size: 11px; font-weight: 600; letter-spacing: .02em; text-transform: uppercase; color: {MUTED}; }}
h1 {{ margin: 0; max-width: 760px; font: 700 44px/1.08 "Source Serif 4", Georgia, serif; letter-spacing: -0.015em; }}
.dek {{ margin: 12px 0 0; max-width: 620px; font: 19px/1.45 "Source Serif 4", Georgia, serif; color: #cfcac0; }}
.stage {{ position: relative; margin-top: 8px; border-bottom: 1px solid {INK}; }}
.car {{ display: block; width: 100%; max-width: 960px; margin-left: auto; cursor: pointer; background: none;
        border: 0; padding: 0; color: inherit; }}
.car:focus-visible {{ outline: 2px solid {INK}; outline-offset: 8px; }}
.car svg {{ display: block; width: 100%; height: auto; overflow: visible; }}
.body {{ transform-box: view-box; transform-origin: 50% 100%; }}
.spin {{ transform-box: fill-box; transform-origin: center; }}
.foot {{ display: flex; justify-content: space-between; margin-top: 8px; font-size: 13px; color: {MUTED}; }}
.foot button {{ font: inherit; color: {INK}; background: none; border: 1px solid {RULE}; padding: 2px 10px; cursor: pointer; }}
.note {{ margin-top: 24px; max-width: 760px; font-size: 13px; color: {MUTED}; }}

/* Leerlauf beim Überfahren */
.car:hover:not(.go) .body, .car:focus-visible:not(.go) .body {{ animation: idle 90ms steps(2) infinite; }}
@keyframes idle {{ to {{ transform: translateY(-0.6px); }} }}

/* Losfahren: Räder drehen hoch, Heck geht kurz in die Knie, dann nach links aus dem Bild */
.car.go .spin {{ animation: spin 1.1s cubic-bezier(.5,0,.9,.5) forwards; }}
@keyframes spin {{ to {{ transform: rotate(-2160deg); }} }}
.car.go .body {{ animation: squat 1.1s ease-out forwards; }}
@keyframes squat {{ 0% {{ transform: rotate(0); }} 12% {{ transform: rotate(-0.6deg); }} 30%,100% {{ transform: rotate(0); }} }}
.car.go .drive {{ animation: drive 1.1s cubic-bezier(.55,0,.85,.3) 120ms forwards; }}
@keyframes drive {{ 0% {{ transform: translateX(0); }} 100% {{ transform: translateX(-125vw); }} }}

.streaks line {{ stroke: {INK}; stroke-width: 1.5; opacity: 0; stroke-dasharray: 260; stroke-dashoffset: 260; }}
.car.go .streaks line {{ animation: streak 700ms ease-out forwards; }}
@keyframes streak {{ 30% {{ opacity: .5; }} 100% {{ opacity: 0; stroke-dashoffset: 0; }} }}

.trace {{ fill: none; stroke: {MUTED}; stroke-width: 1.2; opacity: .7; }}
.trace-label {{ fill: {MUTED}; font-size: 11px; }}

@media (prefers-reduced-motion: reduce) {{
  .car .body, .car.go .spin, .car.go .drive, .car.go .streaks line {{ animation: none !important; }}
}}
"""

JS = """
const car = document.querySelector('.car');
const status = document.querySelector('[data-status]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
car.addEventListener('click', () => {
  if (car.classList.contains('go')) return;
  if (reduced) { status.textContent = 'Reduzierte Bewegung: würde direkt zu /rennen wechseln'; return; }
  car.classList.add('go');
  car.querySelector('.drive').addEventListener('animationend', () => {
    status.textContent = 'Hier würde die Seite zu /rennen wechseln';
  }, { once: true });
});
document.querySelector('[data-reset]').addEventListener('click', () => {
  car.classList.remove('go'); status.textContent = 'Wagen anklicken zum Starten';
});
"""


def page(key: str, title: str, idea: str, svg_inner: str, extra_svg: str = "", note: str = "") -> str:
    streaks = "".join(
        f'<line x1="{560 + i * 20}" y1="{y}" x2="{860 + i * 20}" y2="{y}" style="animation-delay:{i * 40 + 200}ms"/>'
        for i, y in enumerate([40, 70, 100, 130, 160])
    )
    return f"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Titelwagen {key} · {title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&family=Source+Serif+4:wght@400;700&display=swap" rel="stylesheet">
<style>{CSS}</style></head>
<body><div class="page">
  <header class="mast"><span>Rennanalysen aus offenen Daten</span><b>F1_Trax</b><span>Vorlage {key}</span></header>
  <div class="label">Vorlage {key} · {title}</div>
  <h1>Rennanalysen aus offenen Telemetriedaten</h1>
  <p class="dek">{idea}</p>
  <div class="stage">
    <button class="car" type="button" aria-label="Formel-1-Wagen. Anklicken, um loszufahren.">
      <svg viewBox="0 0 841 204" role="img" aria-hidden="true">
        {extra_svg}
        <g class="streaks">{streaks}</g>
        <g class="drive"><g class="body">{svg_inner}</g></g>
      </svg>
    </button>
  </div>
  <div class="foot"><span data-status>Wagen anklicken zum Starten</span><button type="button" data-reset>Zurücksetzen</button></div>
  <p class="note">{note}</p>
</div><script>{JS}</script></body></html>
"""


def main() -> None:
    img = np.array(Image.open(SRC).convert("RGBA"))
    m = masks(img)
    body = to_path(m["body"], min_area=20, eps=1.0, blur=0.8)
    silver = to_path(m["silver"], close=7, min_area=120)
    light = to_path(m["light"], close=5, min_area=80)
    red = to_path(m["red"], close=5)
    OUT.mkdir(parents=True, exist_ok=True)

    # A: Linienzeichnung. Konturen statt Flächen, Rot nur als Akzent, Maßlinie für den Radstand
    (fx, fy), (rx, ry) = WHEELS
    dim_y = 196
    a_inner = (
        f'<path d="{body}" fill="{PAPER}" stroke="{INK}" stroke-width="1.4" fill-rule="evenodd" stroke-linejoin="round"/>'
        f'<path d="{silver}" fill="none" stroke="{MUTED}" stroke-width="0.8" fill-rule="evenodd"/>'
        f'<path d="{red}" fill="{RED}" fill-opacity="0.85" stroke="{RED}" stroke-width="0.8" fill-rule="evenodd"/>'
        + "".join(wheel(x, y, "line") for x, y in WHEELS)
        + f'<g stroke="{MUTED}" stroke-width="1"><line x1="{fx}" y1="{dim_y}" x2="{rx}" y2="{dim_y}"/>'
        f'<line x1="{fx}" y1="{dim_y - 5}" x2="{fx}" y2="{dim_y + 5}"/><line x1="{rx}" y1="{dim_y - 5}" x2="{rx}" y2="{dim_y + 5}"/></g>'
        f'<text x="{(fx + rx) / 2}" y="{dim_y - 5}" text-anchor="middle" fill="{MUTED}" font-size="11">Radstand</text>'
    )
    (OUT / "car-a.html").write_text(page(
        "A", "Linienzeichnung",
        "Der Wagen als technische Zeichnung: helle Konturen, Rot nur als Akzent, eine Maßlinie wie im Datenblatt.",
        a_inner,
        note="Kernidee: passt zur Zeitungs- und Datenoptik, wirkt leicht und technisch. Räder sind eigene Bauteile und drehen sich beim Losfahren.",
    ), encoding="utf-8")

    # B: Flächige Illustration. Carbon als Grundfläche, darauf Titan, helles Titan und Rot
    b_inner = (
        f'<path d="{body}" fill="{CARBON}" fill-rule="evenodd"/>'
        f'<path d="{silver}" fill="{TITAN}" fill-rule="evenodd"/>'
        f'<path d="{light}" fill="{TITAN_LIGHT}" fill-rule="evenodd"/>'
        f'<path d="{red}" fill="{RED}" fill-rule="evenodd"/>'
        f'<path d="{body}" fill="none" stroke="#000" stroke-opacity="0.5" stroke-width="0.8" fill-rule="evenodd"/>'
        + "".join(wheel(x, y, "flat") for x, y in WHEELS)
    )
    (OUT / "car-b.html").write_text(page(
        "B", "Flächige Illustration",
        "Der Wagen in seinen Farben, flach gezeichnet: Carbon, Titan und Rot ohne Fotoeffekte.",
        b_inner,
        note="Kernidee: am nächsten am Foto, aber scharf in jeder Größe und nur wenige Kilobyte groß.",
    ), encoding="utf-8")

    # C: Silhouette auf einer echten Geschwindigkeitskurve (Verstappen, schnellste Runde Abu Dhabi 2026)
    pts, lap_ms = speed_trace(841, 150, 120)
    lap = f"{lap_ms // 60000}:{(lap_ms % 60000) / 1000:06.3f}".replace(".", ",")
    c_extra = (
        f'<polyline class="trace" points="{pts}"/>'
        f'<text class="trace-label" x="-280" y="14">Geschwindigkeit, schnellste Runde Abu Dhabi 2026 ({lap})</text>'
    )
    c_inner = (
        f'<path d="{body}" fill="{INK}" fill-rule="evenodd"/>'
        f'<path d="{red}" fill="{RED}" fill-rule="evenodd"/>'
        + "".join(wheel(x, y, "silhouette") for x, y in WHEELS)
    )
    (OUT / "car-c.html").write_text(page(
        "C", "Silhouette mit Messkurve",
        "Der Wagen als helle Silhouette vor seiner eigenen Geschwindigkeitskurve. Die Seite zeigt sofort, worum es geht: Daten.",
        c_inner, extra_svg=c_extra,
        note="Kernidee: verbindet Titelbild und Inhalt. Die Kurve ist echt (Verstappen, schnellste Runde Abu Dhabi 2026) und bleibt stehen, wenn der Wagen losfährt.",
    ), encoding="utf-8")

    for k, v in (("body", body), ("silver", silver), ("light", light), ("red", red)):
        print(f"{k:7} {len(v):>6} Zeichen Pfad")
    print("geschrieben:", *sorted(p.name for p in OUT.glob("*.html")))


if __name__ == "__main__":
    main()
