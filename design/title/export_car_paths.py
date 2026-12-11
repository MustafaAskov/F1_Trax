"""Schreibt die nachgezeichneten Karosseriepfade (Vorlage B) als TypeScript für die Titelseite.

Ausgabe: src/components/title/carPaths.ts
Ablauf:  prepare_car.py (freistellen, Logos entfernen) -> export_car_paths.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

from build_svg_variants import SRC, WHEEL_R, WHEELS, masks, to_path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/components/title/carPaths.ts"


def car_paths() -> tuple[int, int, dict[str, str]]:
    """Breite, Höhe und die geglätteten Pfade der Karosserie (Vorlage B)."""
    img = np.array(Image.open(SRC).convert("RGBA"))
    h, w = img.shape[:2]
    m = masks(img)
    return w, h, {
        "body": to_path(m["body"], min_area=20, eps=1.0, blur=0.8),
        # Stärker geglättet als in der Vorlage, damit Spiegelungen keine Flecken bilden
        "titan": to_path(m["silver"], close=13, min_area=300, blur=2.2),
        "titanLight": to_path(m["light"], close=9, min_area=220, blur=2.2),
        "red": to_path(m["red"], close=5),
    }


def main() -> None:
    w, h, paths = car_paths()
    lines = [
        "// Automatisch erzeugt von design/title/export_car_paths.py, nicht von Hand bearbeiten.",
        "// Karosserie des Titelwagens, nachgezeichnet aus dem freigestellten Bild (Vorlage B).",
        "",
        f"export const CAR_VIEWBOX = {{ width: {w}, height: {h} }} as const;",
        f"export const WHEEL_RADIUS = {WHEEL_R};",
        "export const WHEELS: readonly (readonly [number, number])[] = ["
        + ", ".join(f"[{x}, {y}]" for x, y in WHEELS)
        + "];",
        "",
        "export const CAR_PATHS = {",
        *[f'  {k}: "{v}",' for k, v in paths.items()],
        "} as const;",
        "",
    ]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print("geschrieben:", OUT.relative_to(ROOT), f"{OUT.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
