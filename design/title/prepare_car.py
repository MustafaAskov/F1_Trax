"""Bereitet das Titelbild vor: freistellen, Markenzeichen entfernen, zuschneiden.

Eingabe:  design/title/car_original.png (generiertes Bild, Wagen schaut nach links)
Ausgabe:  design/title/car_cutout.png (RGBA), Grundlage für export_car_paths.py
Benötigt: pip install "rembg[cpu]" pillow numpy  (nur für dieses Skript)
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "design/title/car_original.png"
OUT = ROOT / "design/title/car_cutout.png"

# Radmitten im Originalbild (x, y) und Sektoren mit Reifenschrift,
# gemessen als Winkel von der Senkrechten (oben bzw. unten)
TYRES = [(286, 374), (807, 377)]
TOP_SECTOR, BOTTOM_SECTOR = 28, 58
R_MIN, R_MAX = 26, 60
TYRE_BLACK = np.array([24, 22, 24])
RINGS_BOX = (603, 287, 647, 308)
CLONE_GAP = 4
FEATHER = 3  # x0, y0, x1, y1


def reddish(px: np.ndarray) -> np.ndarray:
    r, g, b = px[..., 0].astype(int), px[..., 1].astype(int), px[..., 2].astype(int)
    return (r - np.maximum(g, b)) > 22


def main() -> None:
    img = remove(Image.open(SRC).convert("RGB"), session=new_session("isnet-general-use"))
    a = np.array(img)
    rgb = a[..., :3]
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]

    # Reifenschrift: rote Pixel oben und unten auf der Flanke übermalen
    for cx, cy in TYRES:
        dx, dy = xx - cx, yy - cy
        r = np.hypot(dx, dy)
        ang = np.degrees(np.arctan2(np.abs(dx), np.abs(dy)))  # 0 = senkrecht
        top = (dy < 0) & (ang < TOP_SECTOR)
        bottom = (dy > 0) & (ang < BOTTOM_SECTOR)
        mask = (r > R_MIN) & (r < R_MAX) & (top | bottom) & reddish(rgb)
        rgb[mask] = TYRE_BLACK

    # Ringe: Carbon-Struktur direkt rechts daneben auf die Fläche kopieren (Kopierstempel),
    # die Ränder weich überblenden, damit keine Kante entsteht
    x0, y0, x1, y1 = RINGS_BOX
    bw = x1 - x0
    patch = rgb[y0:y1, x1 + CLONE_GAP : x1 + CLONE_GAP + bw].astype(float)
    target = rgb[y0:y1, x0:x1].astype(float)
    ramp = np.minimum(np.arange(bw) + 1, np.arange(bw)[::-1] + 1) / FEATHER
    vr = np.minimum(np.arange(y1 - y0) + 1, np.arange(y1 - y0)[::-1] + 1) / FEATHER
    alpha = np.clip(np.minimum.outer(vr, ramp), 0, 1)[..., None]
    rgb[y0:y1, x0:x1] = (alpha * patch + (1 - alpha) * target).astype(np.uint8)

    out = Image.fromarray(a)
    left, top_, right, bottom_ = out.getbbox()
    pad = 12
    out = out.crop((max(0, left - pad), max(0, top_ - pad), min(w, right + pad), min(h, bottom_ + pad)))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out.save(OUT, optimize=True)
    print("gespeichert:", OUT, out.size)


if __name__ == "__main__":
    main()
