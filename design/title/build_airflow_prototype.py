"""Baut den Prototyp der Luftströmung um den Titelwagen (siehe PROMPT_AIRFLOW.md).

Ausgabe: design/title/variants/airflow.html (eigenständig, ohne Build-Schritt im Browser zu öffnen)
"""
import json
from pathlib import Path

from build_svg_variants import CARBON, RED, TITAN, TITAN_LIGHT, WHEEL_R, WHEELS
from export_car_paths import car_paths

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "design/title/variants/airflow.html"

TEMPLATE = r"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Titelwagen · Luftströmung (Prototyp)</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&family=Source+Serif+4:wght@400;700&display=swap" rel="stylesheet">
<style>
:root { color-scheme: dark; --paper:#121211; --ink:#ece8df; --muted:#9b978d; --rule:#34332f; }
* { box-sizing: border-box; }
html, body { margin: 0; background: var(--paper); color: var(--ink); overflow-x: clip; }
body { font: 15px/1.5 "IBM Plex Sans", system-ui, sans-serif; }
.page { max-width: 1360px; margin: 0 auto; padding: 24px 40px 32px; }
.mast { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; padding-bottom: 8px; border-bottom: 3px double var(--ink); }
.mast b { font: 700 40px/1 "Source Serif 4", Georgia, serif; letter-spacing: -0.02em; }
.mast span { font-size: 12px; color: var(--muted); }
.mast span:last-child { text-align: right; }
.label { margin: 40px 0 8px; max-width: 760px; border-top: 2px solid var(--ink); padding-top: 6px; font-size: 11px;
         font-weight: 600; letter-spacing: .02em; text-transform: uppercase; color: var(--muted); }
h1 { margin: 0; max-width: 760px; font: 700 44px/1.08 "Source Serif 4", Georgia, serif; letter-spacing: -0.015em; }
.dek { margin: 12px 0 0; max-width: 620px; font: 19px/1.45 "Source Serif 4", Georgia, serif; color: #cfcac0; }
.stage { position: relative; margin-top: 8px; padding-top: 70px; border-bottom: 1px solid var(--ink); }
.stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.car { position: relative; display: block; width: 100%; max-width: 960px; margin-left: auto; padding: 0; border: 0;
       background: none; cursor: pointer; color: inherit; }
.car:focus-visible { outline: 2px solid var(--ink); outline-offset: 8px; }
.car svg { display: block; width: 100%; height: auto; overflow: visible; }
.car:hover:not(.go) .shake, .car:focus-visible:not(.go) .shake { animation: idle 90ms steps(2) infinite; }
@keyframes idle { to { transform: translateY(-0.6px); } }
.foot { display: flex; justify-content: space-between; gap: 16px; margin-top: 8px; font-size: 13px; color: var(--muted); }
.foot button { font: inherit; color: var(--ink); background: none; border: 1px solid var(--rule); padding: 2px 10px; cursor: pointer; }
.caption { font-size: 11px; color: var(--muted); }
@media (prefers-reduced-motion: reduce) { .car .shake { animation: none !important; } }
</style></head>
<body><div class="page">
  <header class="mast"><span>Rennanalysen aus offenen Daten</span><b>F1_Trax</b><span>Prototyp</span></header>
  <div class="label">Prototyp · Luftströmung</div>
  <h1>Rennanalysen aus offenen Telemetriedaten</h1>
  <p class="dek">Die Luft strömt schon um den stehenden Wagen. Beim Klick drehen die Räder durch, er fährt los, und die Strömung wird schneller und unruhiger.</p>
  <div class="stage" id="stage">
    <canvas id="air" aria-hidden="true"></canvas>
    <button class="car" id="car" type="button" aria-label="Formel-1-Wagen. Anklicken, um loszufahren.">
      <svg viewBox="0 0 __W__ __H__" aria-hidden="true">
        <g id="drive"><g class="shake"><g id="body">
          <path d="__BODY__" fill="__CARBON__" fill-rule="evenodd"/>
          <path d="__TITAN__" fill="__TITANC__" fill-rule="evenodd"/>
          <path d="__LIGHT__" fill="__LIGHTC__" fill-rule="evenodd"/>
          <path d="__RED__" fill="__REDC__" fill-rule="evenodd"/>
          <path d="__BODY__" fill="none" stroke="#5a5954" stroke-width="1" stroke-linejoin="round" fill-rule="evenodd"/>
          <g id="wheels"></g>
        </g></g></g>
      </svg>
    </button>
  </div>
  <div class="foot">
    <span class="caption">Stilisierte Luftströmung, keine Simulation der echten Aerodynamik</span>
    <span><span data-status>Wagen anklicken zum Starten</span> <button type="button" data-reset>Zurücksetzen</button></span>
  </div>
</div>
<script>
const CAR = { w: __W__, h: __H__, body: "__BODY__", wheels: __WHEELS__, r: __R__ };
const RED = "__REDC__";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Räder als eigene Gruppen ----------
const NS = "http://www.w3.org/2000/svg";
const spinEls = CAR.wheels.map(([cx, cy]) => {
  const g = document.createElementNS(NS, "g");
  g.setAttribute("transform", `translate(${cx},${cy})`);
  const arc = (a0, a1, r = 46) => {
    const p = (a) => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)].map((v) => v.toFixed(1));
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`;
  };
  let spokes = "";
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 2 * Math.PI;
    spokes += `<line x1="0" y1="0" x2="${(30 * Math.cos(a)).toFixed(1)}" y2="${(30 * Math.sin(a)).toFixed(1)}"/>`;
  }
  g.innerHTML = `<g class="spin">
    <circle r="${CAR.r}" fill="#151517"/><circle r="${CAR.r - 1}" fill="none" stroke="#2a2a2d" stroke-width="2"/>
    <path d="${arc(125, 235)} ${arc(-55, 55)}" fill="none" stroke="${RED}" stroke-width="4.5" stroke-linecap="round"/>
    <circle r="35" fill="#0b0b0c" stroke="#2c2c30" stroke-width="2"/>
    <g stroke="#3a3a3f" stroke-width="2.2">${spokes}</g><circle r="7" fill="${RED}"/></g>`;
  document.getElementById("wheels").appendChild(g);
  return g.firstElementChild;
});

// ---------- Distanzfeld der Karosserie (im Koordinatensystem des Wagens) ----------
const F = { x0: -160, y0: -100, x1: CAR.w + 200, y1: CAR.h + 40, cell: 2 };
F.gw = Math.ceil((F.x1 - F.x0) / F.cell); F.gh = Math.ceil((F.y1 - F.y0) / F.cell);
const field = (() => {
  const c = document.createElement("canvas"); c.width = F.gw; c.height = F.gh;
  const x = c.getContext("2d");
  x.setTransform(1 / F.cell, 0, 0, 1 / F.cell, -F.x0 / F.cell, -F.y0 / F.cell);
  x.fill(new Path2D(CAR.body));
  for (const [cx, cy] of CAR.wheels) { x.beginPath(); x.arc(cx, cy, CAR.r, 0, 2 * Math.PI); x.fill(); }
  const a = x.getImageData(0, 0, F.gw, F.gh).data;
  const n = F.gw * F.gh, d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = a[i * 4 + 3] > 40 ? 0 : 1e6;
  // Chamfer-Distanz, zwei Durchläufe
  const W = F.gw, H = F.gh, D2 = Math.SQRT2;
  for (let y = 0; y < H; y++) for (let x2 = 0; x2 < W; x2++) {
    const i = y * W + x2; let v = d[i];
    if (x2 > 0) v = Math.min(v, d[i - 1] + 1);
    if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x2 > 0) v = Math.min(v, d[i - W - 1] + D2); if (x2 < W - 1) v = Math.min(v, d[i - W + 1] + D2); }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x2 = W - 1; x2 >= 0; x2--) {
    const i = y * W + x2; let v = d[i];
    if (x2 < W - 1) v = Math.min(v, d[i + 1] + 1);
    if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x2 < W - 1) v = Math.min(v, d[i + W + 1] + D2); if (x2 > 0) v = Math.min(v, d[i + W - 1] + D2); }
    d[i] = v;
  }
  const nx = new Float32Array(n), ny = new Float32Array(n);
  for (let y = 1; y < H - 1; y++) for (let x2 = 1; x2 < W - 1; x2++) {
    const i = y * W + x2, gx = d[i + 1] - d[i - 1], gy = d[i + W] - d[i - W], l = Math.hypot(gx, gy) || 1;
    nx[i] = gx / l; ny[i] = gy / l;
  }
  return { d, nx, ny };
})();
function sampleField(ux, uy) {
  const gx = Math.floor((ux - F.x0) / F.cell), gy = Math.floor((uy - F.y0) / F.cell);
  if (gx < 1 || gy < 1 || gx >= F.gw - 1 || gy >= F.gh - 1) return null;
  const i = gy * F.gw + gx;
  return { d: field.d[i] * F.cell, nx: field.nx[i], ny: field.ny[i] };
}

// ---------- Bühne, Teilchen, Fahrt ----------
const stage = document.getElementById("stage"), canvas = document.getElementById("air"), ctx = canvas.getContext("2d");
const carBtn = document.getElementById("car"), svg = carBtn.querySelector("svg");
const drive = document.getElementById("drive"), bodyG = document.getElementById("body");
const status = document.querySelector("[data-status]");
let W = 0, H = 0, dpr = 1, ox = 0, oy = 0, s = 1;  // s: Pixel pro Wagen-Einheit
function layout() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = stage.getBoundingClientRect(), c = svg.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  s = c.width / CAR.w; ox = c.left - r.left; oy = c.top - r.top;  // das SVG selbst bewegt sich nicht, nur die Gruppe darin
  ctx.clearRect(0, 0, W, H);
  if (reduced) drawStatic();
}

const U0 = 60;            // Grundströmung in Wagen-Einheiten pro Sekunde
const INFLUENCE = 40;     // Reichweite der Umlenkung an der Kontur
let particles = [], smoke = [];
let offset = 0, vCar = 0, wheelAngle = 0, launchT = null, hover = 0, hoverTarget = 0, born = performance.now();
const smooth = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

const MAX_TRAIL = 30;
function spawn(p, anywhere) {
  // Nicht in der Karosserie starten; beim Nachsetzen zeitlich verteilt links außerhalb
  for (let k = 0; k < 20; k++) {
    p.x = anywhere ? Math.random() * W : -4 - Math.random() * W * 0.3;
    p.y = Math.random() * (H - 4);
    if (airAt(p.x, p.y, U0, 0)) break;
  }
  p.hx = new Float32Array(MAX_TRAIL); p.hy = new Float32Array(MAX_TRAIL);
  p.hx.fill(p.x); p.hy.fill(p.y); p.head = 0; p.count = 1;
  return p;
}
function resetParticles() {
  const n = Math.round(Math.min(900, Math.max(250, W * H / 260)));
  particles = Array.from({ length: n }, () => spawn({}, true));
}

// Geschwindigkeit der Luft in der Welt (Pixel/s) an einem Punkt, plus Nähe zur Kontur
function airAt(px, py, uRel, t) {
  const ux = (px - ox - offset) / s, uy = (py - oy) / s;
  let vx = uRel, vy = 0, near = 0;
  const f = sampleField(ux, uy);
  if (f) {
    if (f.d < 0.5) return null; // in der Karosserie
    near = smooth(1 - f.d / INFLUENCE);
    if (near > 0) {
      const vn = vx * f.nx + vy * f.ny;
      if (vn < 0) { vx -= vn * f.nx * near; vy -= vn * f.ny * near; }
      const k = 1 + 0.35 * near; vx *= k; vy *= k;
    }
  }
  // Nachlauf hinter dem Heck: Verwirbelung, wächst mit der Anströmung
  const behind = ux - (CAR.w - 20);
  if (behind > 0 && behind < 260 && uy > 30 && uy < CAR.h) {
    const a = uRel * 0.45 * (1 - behind / 260);
    vy += a * Math.sin(uy * 0.08 + t * 7 + behind * 0.05);
    vx -= a * 0.25 * (1 + Math.cos(uy * 0.11 + t * 5));
    near = Math.max(near, 0.35 * (1 - behind / 260));
  }
  const cap = Math.abs(vx) * 0.6 + 20;
  vy = Math.max(-cap, Math.min(cap, vy));
  return { vx: vx * s - vCar, vy: vy * s, near };
}

function drawStatic() {
  ctx.clearRect(0, 0, W, H);
  ctx.lineWidth = 1;
  for (let k = 0; k < 40; k++) {
    let x = 0, y = (k + 0.5) / 40 * (H - 4);
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let i = 0; i < 900 && x < W; i++) {
      const a = airAt(x, y, U0, 0); if (!a) break;
      const l = Math.hypot(a.vx, a.vy) || 1; x += a.vx / l * 3; y += a.vy / l * 3; ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(236,232,223,0.22)"; ctx.stroke();
  }
}

// Fahrt: kurzer Schlupf, dann Beschleunigung nach links aus dem Bild
const T_DRIVE = 1.25, T_GRIP = 0.14;
function carPos(t) {
  const dist = ox + CAR.w * s + 80;
  const u = Math.max(0, (t - T_GRIP) / (T_DRIVE - T_GRIP));
  return -dist * Math.pow(Math.min(u, 1.15), 2.6);
}

let last = performance.now(), running = true;
function frame(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = (now - born) / 1000;
  hover += (hoverTarget - hover) * Math.min(1, dt * 6);

  // Wagen
  let slip = 0;
  if (launchT != null) {
    const lt = (now - launchT) / 1000;
    const next = carPos(lt);
    vCar = (offset - next) / Math.max(dt, 1e-3);
    offset = next;
    slip = 46 * Math.exp(-lt / 0.22);                        // rad/s zusätzlich: Räder drehen durch
    drive.setAttribute("transform", `translate(${(offset / s).toFixed(2)},0)`);
    const squat = Math.min(1, slip / 30) * 0.7;
    bodyG.setAttribute("transform", `rotate(${(-squat).toFixed(3)} ${CAR.wheels[1][0]} ${CAR.wheels[1][1] + CAR.r})`);
    if (-offset > ox + CAR.w * s + 60) finish();
  }
  const omega = vCar / (CAR.r * s) + slip;                    // rad/s, Wagen fährt nach links
  wheelAngle -= omega * dt * 180 / Math.PI;
  for (const el of spinEls) el.setAttribute("transform", `rotate(${wheelAngle.toFixed(1)})`);

  // Reifenrauch am Hinterrad, solange die Räder durchdrehen
  if (slip > 8) {
    const [rx, ry] = CAR.wheels[1];
    for (let i = 0; i < 2; i++) smoke.push({
      x: ox + offset + (rx + (Math.random() - 0.3) * 30) * s, y: oy + (ry + CAR.r - 4) * s,
      vx: 30 + Math.random() * 60, vy: -10 - Math.random() * 25, life: 0, max: 0.5 + Math.random() * 0.4, r: 2 + Math.random() * 3,
    });
  }

  // Strömung: Anströmung relativ zum Wagen
  const uRel = U0 * (1 + 0.35 * hover) + vCar / s;
  const fast = Math.min(1, (vCar / s) / 900);
  // Jedes Teilchen zieht eine Spur aus seinen letzten Positionen; die Fläche wird jeden Frame
  // komplett geleert, damit nichts stehen bleibt. Schneller: längere Spuren.
  ctx.clearRect(0, 0, W, H);
  const trail = Math.round(24 + 6 * fast);
  const fadeIn = Math.min(1, t / 1.0);
  ctx.lineWidth = 1.2;
  for (const p of particles) {
    const a = airAt(p.x, p.y, uRel, t);
    if (!a) { spawn(p, false); continue; }
    p.x += a.vx * dt; p.y += a.vy * dt;
    p.head = (p.head + 1) % MAX_TRAIL; p.hx[p.head] = p.x; p.hy[p.head] = p.y;
    p.count = Math.min(MAX_TRAIL, p.count + 1);
    p.near = p.near == null ? a.near : p.near + (a.near - p.near) * 0.2;
    if (p.x > W + 10 || p.x < -W * 0.35 || p.y < -10 || p.y > H) { spawn(p, false); continue; }
    const n = Math.min(trail, p.count);
    if (n < 2 || p.x < -2) continue;
    const alpha = (0.2 + (0.5 - 0.3 * fast) * p.near + 0.1 * fast) * fadeIn;
    ctx.strokeStyle = `rgba(236,232,223,${alpha.toFixed(3)})`;
    ctx.beginPath();
    let i = p.head; ctx.moveTo(p.hx[i], p.hy[i]);
    for (let k = 1; k < n; k++) { i = (i - 1 + MAX_TRAIL) % MAX_TRAIL; ctx.lineTo(p.hx[i], p.hy[i]); }
    ctx.stroke();
  }
  for (const m of smoke) {
    m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.r += 9 * dt;
    const al = 0.1 * (1 - m.life / m.max);
    if (al > 0) { ctx.fillStyle = `rgba(155,151,141,${al.toFixed(3)})`; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill(); }
  }
  smoke = smoke.filter((m) => m.life < m.max);
  requestAnimationFrame(frame);
}

function finish() {
  launchT = null; vCar = 0;
  status.textContent = "Hier würde die Seite zu /rennen wechseln";
}
carBtn.addEventListener("click", () => {
  if (reduced) { status.textContent = "Reduzierte Bewegung: würde direkt zu /rennen wechseln"; return; }
  if (launchT != null || offset < 0) return;
  carBtn.classList.add("go"); hoverTarget = 0; launchT = performance.now();
});
carBtn.addEventListener("pointerenter", () => { hoverTarget = 1; });
carBtn.addEventListener("pointerleave", () => { hoverTarget = 0; });
carBtn.addEventListener("focus", () => { hoverTarget = 1; });
carBtn.addEventListener("blur", () => { hoverTarget = 0; });
document.querySelector("[data-reset]").addEventListener("click", () => {
  launchT = null; offset = 0; vCar = 0; carBtn.classList.remove("go");
  drive.removeAttribute("transform"); bodyG.removeAttribute("transform");
  status.textContent = "Wagen anklicken zum Starten";
});
document.addEventListener("visibilitychange", () => {
  running = !document.hidden;
  if (running && !reduced) { last = performance.now(); requestAnimationFrame(frame); }
});
window.addEventListener("resize", () => { layout(); resetParticles(); });

layout(); resetParticles();
if (!reduced) requestAnimationFrame(frame);
</script></body></html>
"""


def main() -> None:
    w, h, paths = car_paths()
    html = (
        TEMPLATE.replace("__W__", str(w)).replace("__H__", str(h))
        .replace("__BODY__", paths["body"]).replace("__TITAN__", paths["titan"])
        .replace("__LIGHT__", paths["titanLight"]).replace("__RED__", paths["red"])
        .replace("__CARBON__", CARBON).replace("__TITANC__", TITAN).replace("__LIGHTC__", TITAN_LIGHT)
        .replace("__REDC__", RED).replace("__WHEELS__", json.dumps(WHEELS)).replace("__R__", str(WHEEL_R))
    )
    OUT.write_text(html, encoding="utf-8")
    print("geschrieben:", OUT.relative_to(ROOT), f"{OUT.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
