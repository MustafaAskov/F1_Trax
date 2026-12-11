"""Baut den Prototyp „Luftstrom wird zu F1 und strömt darin weiter“ (siehe PROMPT_AIRFLOW_F1.md).

Grundlage ist der CFD-Prototyp (build_airflow_cfd.py). Nach der Fahrt sammeln sich Luftfäden zu „F1“
(Schrift der Seite, nicht das offizielle Logo), die übrige Strömung blendet aus, und im F1 strömt die Luft
entlang der Strichrichtung weiter.
Ausgabe: design/title/variants/airflow-f1.html
"""
import json
from pathlib import Path

from build_airflow_cfd import STEPS, TEMPLATE
from build_svg_variants import CARBON, RED, TITAN, TITAN_LIGHT, WHEEL_R, WHEELS
from export_car_paths import car_paths

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "design/title/variants/airflow-f1.html"

F1_JS = r"""
// ---------- Luftstrom wird zu „F1“ ----------
const smooth = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const FORM_DELAY = 0.85, GATHER = 1.2, LIVE = 2.6, LOGO_TRAIL = 16, MAX_LOGO = 1400;
let logo = [], formT = null, finished = false, bgFade = 0, logoAlpha = 0, glyph = null;
const logoPaths = [new Path2D(), new Path2D()];

// Form von „F1“ im 2-px-Raster, dazu je Pixel die Strichrichtung aus waagerechtem und senkrechtem Lauf
function buildGlyph() {
  const G = 2, gw = Math.ceil(W / G), gh = Math.ceil(H / G), n = gw * gh;
  const c = document.createElement("canvas"); c.width = gw; c.height = gh;
  const x = c.getContext("2d");
  const font = (px) => `700 ${px}px "Source Serif 4", Georgia, serif`;
  x.font = font(100);
  const size = Math.min(gh * 1.05, 100 * (gw * 0.34) / x.measureText("F1").width);
  x.font = font(size);
  const tw = x.measureText("F1").width;
  x.fillText("F1", (gw - tw) / 2, gh - size * 0.08);
  const d = x.getImageData(0, 0, gw, gh).data, mask = new Uint8Array(n), pts = [];
  for (let i = 0; i < n; i++) if (d[i * 4 + 3] > 128) { mask[i] = 1; pts.push(i); }
  const rh = new Uint16Array(n), rv = new Uint16Array(n);
  for (let j = 0; j < gh; j++) {
    let i = 0;
    while (i < gw) {
      if (!mask[j * gw + i]) { i++; continue; }
      let e = i; while (e < gw && mask[j * gw + e]) e++;
      for (let k = i; k < e; k++) rh[j * gw + k] = e - i;
      i = e;
    }
  }
  for (let i = 0; i < gw; i++) {
    let j = 0;
    while (j < gh) {
      if (!mask[j * gw + i]) { j++; continue; }
      let e = j; while (e < gh && mask[e * gw + i]) e++;
      for (let k = j; k < e; k++) rv[k * gw + i] = e - j;
      j = e;
    }
  }
  // Richtung: lange waagerechte Läufe nach rechts, lange senkrechte nach oben, dazwischen schräg
  const dx = new Float32Array(n), dy = new Float32Array(n);
  for (const i of pts) {
    const a = rh[i] * rh[i], b = rv[i] * rv[i], l = Math.hypot(a, b) || 1;
    dx[i] = a / l; dy[i] = -b / l;
  }
  return { G, gw, gh, mask, pts, dx, dy };
}
const glyphIndex = (px, py) => {
  const i = Math.floor(px / glyph.G), j = Math.floor(py / glyph.G);
  return i < 0 || j < 0 || i >= glyph.gw || j >= glyph.gh ? -1 : j * glyph.gw + i;
};
function randomInside(q) {
  const i = glyph.pts[(Math.random() * glyph.pts.length) | 0];
  q.x = (i % glyph.gw + Math.random()) * glyph.G; q.y = (Math.floor(i / glyph.gw) + Math.random()) * glyph.G;
  q.hx.fill(q.x); q.hy.fill(q.y); q.count = 1; q.life = 0; q.maxLife = 0.8 + Math.random() * 1.2;
}

function startFormation() {
  formT = performance.now();
  glyph = buildGlyph();
  // Zielpunkte gleichmäßig aus der Form wählen, nach x sortiert mit den Startpunkten gepaart
  const stride = Math.max(1, glyph.pts.length / MAX_LOGO), targets = [];
  for (let k = 0; k < glyph.pts.length && targets.length < MAX_LOGO; k += stride) {
    const i = glyph.pts[Math.floor(k)];
    targets.push({ x: (i % glyph.gw + 0.5) * glyph.G, y: (Math.floor(i / glyph.gw) + 0.5) * glyph.G });
  }
  targets.sort((a, b) => a.x - b.x);
  const rear = Math.max(0, ox + offset + CAR.w * s), span = Math.max(160, W - rear);
  const starts = targets.map(() => ({
    x: Math.min(W - 4, rear + Math.random() * span),
    y: oy + (GROUND * 0.55 + (Math.random() + Math.random() + Math.random() - 1.5) * GROUND * 0.35) * s,
  })).sort((a, b) => a.x - b.x);
  logo = targets.map((t, i) => {
    const p = starts[i];
    return { x: p.x, y: p.y, tx: t.x, ty: t.y, seed: Math.random() * 6.283, delay: 0.45 * (1 - t.x / W),
             speed: 55 + Math.random() * 50, life: 0, maxLife: 1 + Math.random(),
             hx: new Float32Array(LOGO_TRAIL).fill(p.x), hy: new Float32Array(LOGO_TRAIL).fill(p.y), head: 0, count: 1 };
  });
  status.textContent = "Klicken zum Überspringen";
}

function updateLogo(now, dt, uRel) {
  logoPaths[0] = new Path2D(); logoPaths[1] = new Path2D();
  if (formT == null) { bgFade = 0; logoAlpha = 0; return; }
  const ft = (now - formT) / 1000;
  bgFade = smooth((ft - 0.3) / (GATHER - 0.1));         // Hintergrund ist am Ende der Sammelphase weg
  // Beim Sammeln gedämpft, damit die Fäden keinen grellen Block bilden; voll erst am F1
  logoAlpha = Math.min(1, ft / 0.35) * (0.35 + 0.65 * smooth((ft - GATHER * 0.55) / (GATHER * 0.45)));
  const live = smooth((ft - GATHER) / 0.3);               // Übergang Federkraft -> Strömung im Buchstaben
  if (!finished && ft > GATHER + LIVE) finish();
  for (const q of logo) {
    let vx, vy;
    if (live < 1) {
      const a = sampleAir(q.x, q.y, uRel);
      const fx = a ? a.vx : 0, fy = a ? a.vy : 0;
      const b = smooth((ft - q.delay) / (GATHER - 0.45));
      const sx = (q.tx - q.x) * 6, sy = (q.ty - q.y) * 6;
      vx = fx * (1 - b) + sx * b; vy = fy * (1 - b) + sy * b;
    } else { vx = 0; vy = 0; }
    if (live > 0) {
      const gi = glyphIndex(q.x, q.y);
      if (gi < 0 || !glyph.mask[gi]) {
        if (live >= 1) { randomInside(q); continue; }
      } else {
        const wob = Math.sin(ft * 4 + q.seed) * 0.25;
        const gx = (glyph.dx[gi] - glyph.dy[gi] * wob) * q.speed, gy = (glyph.dy[gi] + glyph.dx[gi] * wob) * q.speed;
        vx = vx * (1 - live) + gx * live; vy = vy * (1 - live) + gy * live;
      }
      q.life += dt * live;
      if (q.life > q.maxLife) { randomInside(q); continue; }
    }
    q.x += vx * dt; q.y += vy * dt;
    q.head = (q.head + 1) % LOGO_TRAIL; q.hx[q.head] = q.x; q.hy[q.head] = q.y;
    q.count = Math.min(LOGO_TRAIL, q.count + 1);
    const path = logoPaths[q.speed > 90 ? 1 : 0];
    let i = q.head;
    path.moveTo(q.hx[i], q.hy[i]);
    for (let k = 1; k < q.count; k++) { i = (i - 1 + LOGO_TRAIL) % LOGO_TRAIL; path.lineTo(q.hx[i], q.hy[i]); }
  }
}

function drawLogo() {
  if (logoAlpha <= 0) return;
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 4.5;                                    // Leuchten
  ctx.strokeStyle = STEPS[5]; ctx.globalAlpha = 0.09 * logoAlpha; ctx.stroke(logoPaths[0]); ctx.stroke(logoPaths[1]);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = STEPS[5]; ctx.globalAlpha = 0.8 * logoAlpha; ctx.stroke(logoPaths[0]);
  ctx.strokeStyle = STEPS[4]; ctx.globalAlpha = 0.85 * logoAlpha; ctx.stroke(logoPaths[1]);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
"""


def patch(t: str) -> str:
    def sub(a: str, b: str) -> None:
        nonlocal t
        assert a in t, a
        t = t.replace(a, b)

    sub("<title>Titelwagen · Strömung im CFD-Look (Prototyp)</title>",
        "<title>Titelwagen · Luftstrom wird zu F1 (Prototyp)</title>")
    sub('<div class="label">Prototyp · Strömung im CFD-Look</div>',
        '<div class="label">Prototyp · Luftstrom wird zu F1</div>')
    sub("""Stromlinien um den stehenden Wagen, eingefärbt nach Luftgeschwindigkeit. Beim Klick drehen die Räder durch,
    er fährt los, und hinter dem Heck lösen sich immer mehr Wirbel.""",
        """Beim Klick fährt der Wagen los. Aus dem Luftstrom hinter ihm wird ein F1, die übrige Strömung verschwindet,
    und im F1 strömt die Luft weiter.""")
    sub("const paths = Array.from({ length: 16 }, () => new Path2D());",
        F1_JS + "\nconst paths = Array.from({ length: 16 }, () => new Path2D());")
    sub("    if (-offset > ox + CAR.w * s + 60) finish();",
        "    if (formT == null && !finished && lt > FORM_DELAY) startFormation();\n"
        "    if (-offset > ox + CAR.w * s + 60) { launchT = null; vCar = 0; }")
    sub("  updateVortices(dt, uRel);", "  updateVortices(dt, uRel);\n  updateLogo(now, dt, uRel);")
    # Hintergrundströmung ausblenden und danach nicht mehr berechnen
    sub("  for (const p of particles) {\n    const a1 = sampleAir(p.x, p.y, uRel);",
        "  for (const p of particles) {\n    if (bgFade >= 1) break;\n    const a1 = sampleAir(p.x, p.y, uRel);")
    sub("  const baseA = (0.62 + 0.15 * fast) * fadeIn;",
        "  const baseA = (0.62 + 0.15 * fast) * fadeIn * (1 - bgFade);")
    sub("    const al = 0.1 * (1 - m.life / m.max);", "    const al = 0.1 * (1 - m.life / m.max) * (1 - bgFade);")
    sub("  ctx.globalAlpha = 1; ctx.globalCompositeOperation = \"source-over\";\n\n  for (const m of smoke) {",
        "  ctx.globalAlpha = 1; ctx.globalCompositeOperation = \"source-over\";\n  drawLogo();\n\n  for (const m of smoke) {")
    sub('function finish() { launchT = null; vCar = 0; status.textContent = "Hier würde die Seite zu /rennen wechseln"; }',
        'function finish() { finished = true; status.textContent = "Hier würde die Seite zu /rennen wechseln"; }\n'
        "// Während Fahrt, Sammeln und lebendigem F1 wechselt ein Klick auf die Bühne sofort\n"
        'stage.addEventListener("click", (e) => {\n'
        "  if (finished || carBtn.contains(e.target)) return;\n"
        "  if (formT != null || launchT != null) finish();\n"
        "});")
    sub("  launchT = null; offset = 0; vCar = 0; vortices = []; carBtn.classList.remove(\"go\");",
        "  launchT = null; offset = 0; vCar = 0; vortices = []; logo = []; formT = null; finished = false; bgFade = 0;\n"
        "  resetParticles(); carBtn.classList.remove(\"go\");")
    sub('  carBtn.classList.add("go"); hoverTarget = 0; launchT = performance.now();',
        '  if (finished) return;\n  carBtn.classList.add("go"); hoverTarget = 0; launchT = performance.now();')
    sub('window.addEventListener("resize", () => { layout(); resetParticles(); if (reduced) drawStatic(); });',
        'window.addEventListener("resize", () => {\n'
        "  layout(); resetParticles(); if (reduced) drawStatic();\n"
        "  if (glyph) { glyph = buildGlyph(); for (const q of logo) randomInside(q); }\n"
        "});")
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
