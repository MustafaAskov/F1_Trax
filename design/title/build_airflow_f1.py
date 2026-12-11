"""Baut den Prototyp „Stromlinien fließen in ein rotes F1“ (siehe PROMPT_AIRFLOW_F1.md, zweite Fassung).

Grundlage ist der CFD-Prototyp (build_airflow_cfd.py). Nach dem Losfahren löst sich die Strömung vom Wagen,
die vorhandenen Stromlinien laufen trichterförmig in „F1“ (Schrift der Seite, nicht das offizielle Logo)
und strömen dort langsam weiter.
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
// ---------- Stromlinien fließen in „F1“ ----------
const smooth = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const FORM_DELAY = 0.7, RELEASE = 0.5, CAPTURE = 0.9, EMIT_END = 1.1, LIVE = 2.4;
const MAX_TARGETS = 2200, V_ATTRACT = 420, FLOW_TRAIL = 70, APPROACH_TRAIL = 28, GLYPH_TRAIL = 26;
// Farbcodes 0–7: Geschwindigkeitsstufen, 8: kurz vor dem Ziel, 9: F1, 10: F1 schneller
const COLORS = [...STEPS, "#f2775f", "#e0261f", "#ff8f7f"];
let formT = null, finished = false, glyph = null, targets = [], emitBudget = 0, emitted = 0, glyphDoneT = null, totalTargets = 0;
let fpaths = [];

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
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < n; i++) if (d[i * 4 + 3] > 128) {
    mask[i] = 1; pts.push(i);
    const px = (i % gw) * G, py = Math.floor(i / gw) * G;
    minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
  }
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
  const dx = new Float32Array(n), dy = new Float32Array(n);
  for (const i of pts) {
    const a = rh[i] * rh[i], b = rv[i] * rv[i], l = Math.hypot(a, b) || 1;
    dx[i] = a / l; dy[i] = -b / l;
  }
  return { G, gw, gh, mask, pts, dx, dy, minX, maxX, minY, maxY };
}
const glyphIndex = (px, py) => {
  const i = Math.floor(px / glyph.G), j = Math.floor(py / glyph.G);
  return i < 0 || j < 0 || i >= glyph.gw || j >= glyph.gh ? -1 : j * glyph.gw + i;
};
function resetTrail(p) { p.hx.fill(p.x); p.hy.fill(p.y); p.hq.fill(9); p.count = 1; }
function randomInside(p) {
  const i = glyph.pts[(Math.random() * glyph.pts.length) | 0];
  p.x = (i % glyph.gw + Math.random()) * glyph.G; p.y = (Math.floor(i / glyph.gw) + Math.random()) * glyph.G;
  resetTrail(p); p.life = 0; p.maxLife = 1.5 + Math.random() * 1.5;
}
function makeResident(p) {
  p.state = "glyph"; p.speed = 12 + Math.random() * 16; p.life = 0; p.maxLife = 1.5 + Math.random() * 1.5;
  p.seed = Math.random() * 6.283;
}
// Zielpunkt mit möglichst ähnlicher Höhe aus den noch freien wählen
function takeTarget(y) {
  if (!targets.length) return null;
  let best = 0, bd = Infinity;
  for (let k = 0; k < 12; k++) {
    const i = (Math.random() * targets.length) | 0, d = Math.abs(targets[i].y - y);
    if (d < bd) { bd = d; best = i; }
  }
  const t = targets[best]; targets[best] = targets[targets.length - 1]; targets.pop();
  return t;
}

function startFormation() {
  formT = performance.now();
  glyph = buildGlyph();
  const stride = Math.max(1, glyph.pts.length / MAX_TARGETS);
  targets = [];
  for (let k = 0; k < glyph.pts.length && targets.length < MAX_TARGETS; k += stride) {
    const i = glyph.pts[Math.floor(k)];
    targets.push({ x: (i % glyph.gw + 0.5) * glyph.G, y: (Math.floor(i / glyph.gw) + 0.5) * glyph.G });
  }
  totalTargets = targets.length;
  // Vorhandene Linien links vom F1 nach Höhe mit Zielpunkten paaren; rechts davon strömen sie aus
  targets.sort((a, b) => a.y - b.y);
  const conv = particles.filter((p) => p.x < glyph.maxX + 40).sort((a, b) => a.y - b.y);
  const n = Math.min(conv.length, Math.floor(targets.length * 0.45));
  const used = new Uint8Array(targets.length);
  for (let k = 0; k < n; k++) {
    const idx = Math.floor((k + 0.5) * targets.length / n);
    conv[k].target = targets[idx]; used[idx] = 1;
  }
  targets = targets.filter((_, i) => !used[i]);
  for (const p of particles) { p.state = p.target ? "approach" : "discard"; }
  emitBudget = targets.length; emitted = 0;
  status.textContent = "Klicken zum Überspringen";
}

function newApproacher() {
  const yGuess = glyph.minY + Math.random() * (glyph.maxY - glyph.minY);
  const t = takeTarget(yGuess);
  if (!t) return;
  const p = spawn({}, false);
  p.x = Math.random() * Math.max(40, glyph.minX - 120); p.y = t.y + (Math.random() - 0.5) * 60;
  resetTrail(p); p.hq.fill(4); p.target = t; p.state = "approach";
  particles.push(p);
}

function updateFormation(now, dt, uRel) {
  for (let i = 0; i < COLORS.length * 2; i++) fpaths[i] = new Path2D();
  if (formT == null) return;
  const ft = (now - formT) / 1000;
  const m = smooth(ft / RELEASE);                        // 0: Strömung des Wagens, 1: ruhige Anströmung
  const w = smooth((ft - 0.15) / CAPTURE);               // Zug in die Buchstaben
  const discardA = 1 - smooth(ft / 0.9);
  if (ft < EMIT_END && emitted < emitBudget) {
    const want = Math.min(emitBudget, Math.ceil(emitBudget * ft / EMIT_END));
    while (emitted < want) { newApproacher(); emitted++; }
  }
  let residents = 0;
  const free = U0 * s * 1.3;
  for (let idx = particles.length - 1; idx >= 0; idx--) {
    const p = particles[idx];
    let vx = 0, vy = 0, code = 4;
    if (p.state === "glyph") {
      residents++;
      const gi = glyphIndex(p.x, p.y);
      p.life += dt;
      if (gi < 0 || !glyph.mask[gi] || p.life > p.maxLife) { randomInside(p); continue; }
      const wob = Math.sin(ft * 2 + p.seed) * 0.2;
      vx = (glyph.dx[gi] - glyph.dy[gi] * wob) * p.speed; vy = (glyph.dy[gi] + glyph.dx[gi] * wob) * p.speed;
      code = p.speed > 22 ? 10 : 9;
    } else {
      // Grundströmung: vom Wagen gelöst in eine ruhige Anströmung nach rechts überblenden
      const a = sampleAir(p.x, p.y, uRel);
      const bx = (a ? a.vx : free) * (1 - m) + free * m, by = (a ? a.vy : 0) * (1 - m);
      code = a && m < 0.5 ? a.step : 4;
      if (p.state === "approach") {
        const dx = p.target.x - p.x, dy = p.target.y - p.y, d = Math.hypot(dx, dy) || 1;
        const pull = Math.min(V_ATTRACT, d * 3.2);
        vx = bx * (1 - w) + dx / d * pull * w; vy = by * (1 - w) + dy / d * pull * w;
        if (d < 90 && w > 0.3) code = 8;
        if (d < 6 && w > 0.5) { p.x = p.target.x; p.y = p.target.y; makeResident(p); }
      } else {
        vx = bx; vy = by;
        if (p.x > W + 20 || discardA <= 0) { particles.splice(idx, 1); continue; }
      }
    }
    p.x += vx * dt; p.y += vy * dt;
    p.head = (p.head + 1) % MAX_TRAIL; p.hx[p.head] = p.x; p.hy[p.head] = p.y; p.hq[p.head] = code;
    p.count = Math.min(MAX_TRAIL, p.count + 1);
    const n = Math.min(p.state === "glyph" ? GLYPH_TRAIL : p.state === "approach" ? APPROACH_TRAIL : FLOW_TRAIL, p.count);
    const tier = p.state === "discard" ? COLORS.length : 0;
    let i = p.head;
    for (let k = 1; k < n; k++) {
      const j = (i - 1 + MAX_TRAIL) % MAX_TRAIL;
      const path = fpaths[p.hq[i] + tier];
      path.moveTo(p.hx[i], p.hy[i]); path.lineTo(p.hx[j], p.hy[j]);
      i = j;
    }
  }
  // F1 gilt als fertig, wenn fast alle Fäden angekommen sind (spätestens 3 s nach Beginn)
  if (glyphDoneT == null && (residents > totalTargets * 0.9 || ft > 3)) glyphDoneT = now;
  if (!finished && glyphDoneT != null && (now - glyphDoneT) / 1000 > LIVE) finish();
  updateFormation.discardA = discardA;
}

function drawFormation() {
  if (formT == null) return;
  ctx.globalCompositeOperation = "lighter";
  // Rotes Leuchten unter dem F1
  ctx.lineWidth = 5;
  ctx.strokeStyle = COLORS[9]; ctx.globalAlpha = 0.13; ctx.stroke(fpaths[9]); ctx.stroke(fpaths[10]);
  ctx.lineWidth = 1.4;
  for (let c = 0; c < COLORS.length; c++) {
    ctx.strokeStyle = COLORS[c];
    ctx.globalAlpha = c >= 9 ? 0.9 : 0.38; ctx.stroke(fpaths[c]);
    ctx.globalAlpha = 0.6 * (updateFormation.discardA ?? 1); ctx.stroke(fpaths[c + COLORS.length]);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
"""


def patch(t: str) -> str:
    def sub(a: str, b: str) -> None:
        nonlocal t
        assert a in t, a
        t = t.replace(a, b)

    sub("<title>Titelwagen · Strömung im CFD-Look (Prototyp)</title>",
        "<title>Titelwagen · Stromlinien fließen in F1 (Prototyp)</title>")
    sub('<div class="label">Prototyp · Strömung im CFD-Look</div>',
        '<div class="label">Prototyp · Stromlinien fließen in F1</div>')
    sub("""Stromlinien um den stehenden Wagen, eingefärbt nach Luftgeschwindigkeit. Beim Klick drehen die Räder durch,
    er fährt los, und hinter dem Heck lösen sich immer mehr Wirbel.""",
        """Beim Klick fährt der Wagen los. Die Stromlinien lösen sich von ihm, laufen in ein rotes F1 zusammen
    und strömen darin langsam weiter.""")
    sub("const paths = Array.from({ length: 16 }, () => new Path2D());",
        F1_JS + "\nconst paths = Array.from({ length: 16 }, () => new Path2D());")
    sub("    if (-offset > ox + CAR.w * s + 60) finish();",
        "    if (formT == null && !finished && lt > FORM_DELAY) startFormation();\n"
        "    if (-offset > ox + CAR.w * s + 60) { launchT = null; vCar = 0; }")
    # Während der Formation übernimmt updateFormation die Teilchen
    sub("  for (const p of particles) {\n    const a1 = sampleAir(p.x, p.y, uRel);",
        "  for (const p of particles) {\n    if (formT != null) break;\n    const a1 = sampleAir(p.x, p.y, uRel);")
    sub("  ctx.clearRect(0, 0, W, H);\n  ctx.globalCompositeOperation = \"lighter\";\n  ctx.lineWidth = 1;",
        "  updateFormation(now, dt, uRel);\n\n  ctx.clearRect(0, 0, W, H);\n  ctx.globalCompositeOperation = \"lighter\";\n  ctx.lineWidth = 1;")
    sub("  ctx.globalAlpha = 1; ctx.globalCompositeOperation = \"source-over\";\n\n  for (const m of smoke) {",
        "  ctx.globalAlpha = 1; ctx.globalCompositeOperation = \"source-over\";\n  drawFormation();\n\n  for (const m of smoke) {")
    sub('function finish() { launchT = null; vCar = 0; status.textContent = "Hier würde die Seite zu /rennen wechseln"; }',
        'function finish() { finished = true; status.textContent = "Hier würde die Seite zu /rennen wechseln"; }\n'
        "// Während Fahrt und Formation wechselt ein Klick auf die Bühne sofort\n"
        'stage.addEventListener("click", (e) => {\n'
        "  if (finished || carBtn.contains(e.target)) return;\n"
        "  if (formT != null || launchT != null) finish();\n"
        "});")
    sub("  launchT = null; offset = 0; vCar = 0; vortices = []; carBtn.classList.remove(\"go\");",
        "  launchT = null; offset = 0; vCar = 0; vortices = []; formT = null; finished = false; glyphDoneT = null;\n"
        "  resetParticles(); carBtn.classList.remove(\"go\");")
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
