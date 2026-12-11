"""Baut den Prototyp „Luftstrom formt den Schriftzug“ (siehe PROMPT_AIRFLOW_LOGO.md).

Grundlage ist der CFD-Prototyp (build_airflow_cfd.py). Nach dem Losfahren sammeln sich Luftfäden aus dem
Nachlauf zum Schriftzug „F1_Trax“, halten kurz und lösen sich wieder auf. Kein offizielles F1-Logo.
Ausgabe: design/title/variants/airflow-logo.html
"""
import json
from pathlib import Path

from build_airflow_cfd import STEPS, TEMPLATE
from build_svg_variants import CARBON, RED, TITAN, TITAN_LIGHT, WHEEL_R, WHEELS
from export_car_paths import car_paths

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "design/title/variants/airflow-logo.html"

LOGO_JS = r"""
// ---------- Schriftzug aus dem Luftstrom ----------
const smooth = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const FORM_DELAY = 0.85, GATHER = 1.1, HOLD = 1.2, DISSOLVE = 0.5, LOGO_TRAIL = 14;
let logo = [], formT = null, finished = false, formBlend = 0, logoAlpha = 0;
const logoPaths = [new Path2D(), new Path2D()];

// Zielpunkte: Schriftzug unsichtbar zeichnen und gefüllte Pixel im 4-px-Raster abtasten
function logoTargets() {
  const c = document.createElement("canvas"); c.width = Math.ceil(W); c.height = Math.ceil(H);
  const x = c.getContext("2d");
  const parts = W < 480 ? ["F1"] : ["F1", "_Trax"];
  const full = parts.join(""), font = (px) => `700 ${px}px "Source Serif 4", Georgia, serif`;
  x.font = font(100);
  const size = Math.min(H * 0.75, 100 * (W * (W < 480 ? 0.45 : 0.6)) / x.measureText(full).width);
  x.font = font(size);
  const total = x.measureText(full).width, x0 = (W - total) / 2, base = H - size * 0.26;
  const w1 = x.measureText(parts[0]).width;
  x.fillStyle = "#f00"; x.fillText(parts[0], x0, base);
  if (parts[1]) { x.fillStyle = "#00f"; x.fillText(parts[1], x0 + w1, base); }
  const d = x.getImageData(0, 0, c.width, c.height).data, pts = [];
  for (let yy = 0; yy < c.height; yy += 4) for (let xx = 0; xx < c.width; xx += 4) {
    const k = (yy * c.width + xx) * 4;
    if (d[k + 3] > 128) pts.push({ x: xx + (Math.random() - 0.5) * 1.5, y: yy + (Math.random() - 0.5) * 1.5, f1: d[k] > d[k + 2] });
  }
  return pts;
}

// Fäden entstehen im Nachlauf hinter dem Wagen; nach x sortiert gepaart, damit sie sich nicht kreuzen
function startFormation() {
  formT = performance.now();
  const targets = logoTargets().sort((a, b) => a.x - b.x);
  const rear = Math.max(0, ox + offset + CAR.w * s);
  // Gleichmäßig gestreut über den ganzen Nachlauf hinter dem Heck, dichter auf Wagenhöhe
  const span = Math.max(160, W - rear);
  const starts = targets.map(() => ({
    x: Math.min(W - 4, rear + Math.random() * span),
    y: oy + (GROUND * 0.55 + (Math.random() + Math.random() + Math.random() - 1.5) * GROUND * 0.35) * s,
  })).sort((a, b) => a.x - b.x);
  logo = targets.map((t, i) => {
    const p = starts[i];
    // Welle: rechte Buchstaben zuerst, der Schriftzug baut sich gegen die Fahrtrichtung auf
    return { x: p.x, y: p.y, tx: t.x, ty: t.y, f1: t.f1, seed: Math.random() * 6.283, delay: 0.5 * (1 - t.x / W),
             hx: new Float32Array(LOGO_TRAIL).fill(p.x), hy: new Float32Array(LOGO_TRAIL).fill(p.y), head: 0, count: 1 };
  });
  status.textContent = "Klicken zum Überspringen";
}

function updateLogo(now, dt, uRel) {
  logoPaths[0] = new Path2D(); logoPaths[1] = new Path2D();
  if (formT == null) { formBlend = 0; logoAlpha = 0; return; }
  const ft = (now - formT) / 1000;
  formBlend = ft < GATHER ? smooth(ft / GATHER)
            : ft < GATHER + HOLD ? 1
            : Math.max(0, 1 - smooth((ft - GATHER - HOLD) / DISSOLVE));
  const appear = Math.min(1, ft / 0.35);
  const vanish = ft < GATHER + HOLD ? 1 : Math.max(0, 1 - (ft - GATHER - HOLD) / (DISSOLVE + 0.7));
  logoAlpha = appear * vanish;
  if (!finished && ft > GATHER + HOLD + DISSOLVE * 0.5) finish();
  for (const q of logo) {
    // Luftstrom (inklusive Wirbel) gemischt mit einem Zug zum Zielpunkt, der leicht schwingt
    const a = sampleAir(q.x, q.y, uRel);
    const fx = a ? a.vx : 0, fy = a ? a.vy : 0;
    // Im Stand flattern die Fäden waagerecht wie im Wind, so bleiben ihre Spuren sichtbar
    const jx = Math.sin(ft * 9 + q.seed) * 3.5, jy = Math.cos(ft * 2.5 + q.seed * 1.3) * 0.8;
    const sx = (q.tx + jx - q.x) * 6, sy = (q.ty + jy - q.y) * 6;
    const b = ft < GATHER + HOLD ? smooth((ft - q.delay) / (GATHER - 0.5)) : formBlend;
    q.x += (fx * (1 - b) + sx * b) * dt;
    q.y += (fy * (1 - b) + sy * b) * dt;
    q.head = (q.head + 1) % LOGO_TRAIL; q.hx[q.head] = q.x; q.hy[q.head] = q.y;
    q.count = Math.min(LOGO_TRAIL, q.count + 1);
    const path = logoPaths[q.f1 ? 0 : 1];
    let i = q.head;
    path.moveTo(q.hx[i], q.hy[i]);
    for (let k = 1; k < q.count; k++) { i = (i - 1 + LOGO_TRAIL) % LOGO_TRAIL; path.lineTo(q.hx[i], q.hy[i]); }
  }
  if (logoAlpha <= 0 && finished) { logo = []; formT = null; }
}

function drawLogo() {
  if (logoAlpha <= 0) return;
  ctx.globalCompositeOperation = "lighter";
  // Leichtes Leuchten: breiter, sehr blasser Durchgang unter den eigentlichen Fäden
  ctx.lineWidth = 4;
  ctx.strokeStyle = STEPS[5]; ctx.globalAlpha = 0.1 * logoAlpha; ctx.stroke(logoPaths[0]);
  ctx.strokeStyle = STEPS[4]; ctx.globalAlpha = 0.07 * logoAlpha; ctx.stroke(logoPaths[1]);
  ctx.lineWidth = 1.4;
  // „F1“ heller (Bernstein), „_Trax“ ruhiger (Papierweiß)
  ctx.strokeStyle = STEPS[5]; ctx.globalAlpha = 0.85 * logoAlpha; ctx.stroke(logoPaths[0]);
  ctx.strokeStyle = STEPS[4]; ctx.globalAlpha = 0.62 * logoAlpha; ctx.stroke(logoPaths[1]);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
"""


def patch(t: str) -> str:
    def sub(a: str, b: str) -> None:
        nonlocal t
        assert a in t, a
        t = t.replace(a, b)

    sub("<title>Titelwagen · Strömung im CFD-Look (Prototyp)</title>",
        "<title>Titelwagen · Luftstrom formt den Schriftzug (Prototyp)</title>")
    sub('<div class="label">Prototyp · Strömung im CFD-Look</div>',
        '<div class="label">Prototyp · Luftstrom formt den Schriftzug</div>')
    sub("""Stromlinien um den stehenden Wagen, eingefärbt nach Luftgeschwindigkeit. Beim Klick drehen die Räder durch,
    er fährt los, und hinter dem Heck lösen sich immer mehr Wirbel.""",
        """Beim Klick drehen die Räder durch, der Wagen fährt los, und aus dem Luftstrom hinter ihm
    formt sich der Schriftzug der Seite, bevor es weitergeht.""")
    # Logik vor der Animationsschleife einfügen
    sub("const paths = Array.from({ length: 16 }, () => new Path2D());",
        LOGO_JS + "\nconst paths = Array.from({ length: 16 }, () => new Path2D());")
    # Formation starten, sobald der Wagen etwa die Bildmitte passiert; Ausfahrt beendet nur die Fahrt
    sub("    if (-offset > ox + CAR.w * s + 60) finish();",
        "    if (formT == null && !finished && lt > FORM_DELAY) startFormation();\n"
        "    if (-offset > ox + CAR.w * s + 60) { launchT = null; vCar = 0; }")
    # Schriftzug berechnen und die Stromlinien während der Formation abdunkeln
    sub("  updateVortices(dt, uRel);", "  updateVortices(dt, uRel);\n  updateLogo(now, dt, uRel);")
    sub("  const baseA = (0.62 + 0.15 * fast) * fadeIn;",
        "  const baseA = (0.62 + 0.15 * fast) * fadeIn * (1 - 0.6 * formBlend);")
    sub("  ctx.globalAlpha = 1; ctx.globalCompositeOperation = \"source-over\";\n\n  for (const m of smoke) {",
        "  ctx.globalAlpha = 1; ctx.globalCompositeOperation = \"source-over\";\n  drawLogo();\n\n  for (const m of smoke) {")
    sub('function finish() { launchT = null; vCar = 0; status.textContent = "Hier würde die Seite zu /rennen wechseln"; }',
        'function finish() { finished = true; status.textContent = "Hier würde die Seite zu /rennen wechseln"; }\n'
        "// Während Fahrt und Formation überspringt ein Klick auf die Bühne den Rest\n"
        'stage.addEventListener("click", (e) => {\n'
        "  if (finished || carBtn.contains(e.target)) return;\n"
        "  // Schon während der Fahrt oder der Formation: sofort weiter; ein laufender Schriftzug löst sich auf\n"
        "  if (formT != null) { finish(); formT = performance.now() - (GATHER + HOLD) * 1000; }\n"
        "  else if (launchT != null) finish();\n"
        "});")
    sub("  launchT = null; offset = 0; vCar = 0; vortices = []; carBtn.classList.remove(\"go\");",
        "  launchT = null; offset = 0; vCar = 0; vortices = []; logo = []; formT = null; finished = false;\n"
        "  carBtn.classList.remove(\"go\");")
    sub('  carBtn.classList.add("go"); hoverTarget = 0; launchT = performance.now();',
        '  if (finished) return;\n  carBtn.classList.add("go"); hoverTarget = 0; launchT = performance.now();')
    return t


def main() -> None:
    w, h, paths = car_paths()
    swatches = "".join(f'<i style="background:{c}"></i>' for c in STEPS)
    html = (
        patch(TEMPLATE).replace("__W__", str(w)).replace("__H__", str(h))
        .replace("__BODY__", paths["body"]).replace("__TITAN__", paths["titan"])
        .replace("__LIGHT__", paths["titanLight"]).replace("__RED__", paths["red"])
        .replace("__CARBON__", CARBON).replace("__TITANC__", TITAN).replace("__LIGHTC__", TITAN_LIGHT)
        .replace("__REDC__", RED).replace("__WHEELS__", json.dumps(WHEELS)).replace("__R__", str(WHEEL_R))
        .replace("__STEPS__", json.dumps(STEPS)).replace("__SWATCHES__", swatches)
    )
    OUT.write_text(html, encoding="utf-8")
    print("geschrieben:", OUT.relative_to(ROOT), f"{OUT.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
