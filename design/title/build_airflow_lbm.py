"""Prototyp: echte 2D-Strömungsrechnung (Lattice-Boltzmann, D2Q9) um den Titelwagen, plus Vergleichsseite.

Ausgabe:
    design/title/variants/airflow-lbm.html      Lattice-Boltzmann-Prototyp
    design/title/variants/compare-airflow.html  jetzige stilisierte Strömung und LBM untereinander

Grenzen (stehen auch auf der Seite): nur 2D (Seitenansicht = unendlich breiter Wagen), stark herunterskalierte
Reynoldszahl (ca. 450 bis 700 statt ca. 27 Millionen), kein echter Wagen, keine Messdaten zum Abgleich.
"""
import json
from pathlib import Path

from build_airflow_cfd import STEPS
from build_svg_variants import CARBON, RED, TITAN, TITAN_LIGHT, WHEEL_R, WHEELS
from export_car_paths import car_paths

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "design/title/variants/airflow-lbm.html"
COMPARE = ROOT / "design/title/variants/compare-airflow.html"

TEMPLATE = r"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Titelwagen · Lattice-Boltzmann (Prototyp)</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&family=Source+Serif+4:wght@400;700&display=swap" rel="stylesheet">
<style>
:root { color-scheme: dark; --paper:#121211; --ink:#ece8df; --muted:#9b978d; --rule:#34332f; }
* { box-sizing: border-box; }
html, body { margin: 0; background: var(--paper); color: var(--ink); overflow-x: clip; }
body { font: 14px/1.5 "IBM Plex Sans", system-ui, sans-serif; }
.page { max-width: 1360px; margin: 0 auto; padding: 16px 24px 20px; }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; font-size: 13px; color: var(--muted); }
.bar b { color: var(--ink); font: 700 18px/1.2 "Source Serif 4", Georgia, serif; margin-right: 8px; }
.bar button { font: inherit; color: var(--ink); background: none; border: 1px solid var(--rule); padding: 3px 10px; cursor: pointer; }
.bar button[aria-pressed="true"] { border-color: var(--ink); }
.stage { position: relative; margin-top: 10px; border-bottom: 1px solid var(--ink); }
.stage canvas { display: block; width: 100%; height: auto; }
.car { position: absolute; pointer-events: none; }
.car svg { display: block; width: 100%; height: auto; overflow: visible; }
.foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 16px; margin-top: 8px; font-size: 12px; color: var(--muted); }
.legend { display: flex; align-items: center; gap: 5px; }
.legend i { display: inline-block; width: 14px; height: 6px; }
</style></head>
<body><div class="page">
  <div class="bar">
    <b>Lattice-Boltzmann</b>
    <span>Darstellung:</span>
    <button type="button" data-view="lines" aria-pressed="true">Stromlinien</button>
    <button type="button" data-view="speed" aria-pressed="false">Geschwindigkeit</button>
    <button type="button" data-view="curl" aria-pressed="false">Wirbelstärke</button>
    <button type="button" id="go">Losfahren</button>
    <button type="button" id="reset">Zurücksetzen</button>
    <span id="stats" aria-live="off"></span>
  </div>
  <div class="stage" id="stage">
    <canvas id="air" aria-hidden="true"></canvas>
    <div class="car" id="car">
      <svg viewBox="0 0 __W__ __H__" aria-label="Formel-1-Wagen" role="img">
        <path d="__BODY__" fill="__CARBON__" fill-rule="evenodd"/>
        <path d="__TITAN__" fill="__TITANC__" fill-rule="evenodd"/>
        <path d="__LIGHT__" fill="__LIGHTC__" fill-rule="evenodd"/>
        <path d="__RED__" fill="__REDC__" fill-rule="evenodd"/>
        <path d="__BODY__" fill="none" stroke="#5a5954" stroke-width="1" stroke-linejoin="round" fill-rule="evenodd"/>
        <g id="wheels"></g>
      </svg>
    </div>
  </div>
  <div class="foot">
    <span class="legend">Luftgeschwindigkeit relativ zur Anströmung: <span>gestaut</span>__SWATCHES__<span>schneller</span></span>
    <span>Echte 2D-Strömungsrechnung, aber stark vereinfacht: Seitenansicht, Reynoldszahl ca. <span id="re"></span> statt ca. 27 Mio.</span>
  </div>
</div>
<script type="text/js-worker" id="lbm-worker">
// Lattice-Boltzmann-Rechenkern (D2Q9) im Web Worker, damit die Darstellung flüssig bleibt
let GW, GH, N, TAU, U0, solid, f, f2, ux, uy, rho, DEST;
const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1], EY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const WT = [4/9, 1/9, 1/9, 1/9, 1/9, 1/36, 1/36, 1/36, 1/36];
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
function equilibrium(out, k, r, u, v) {
  const uu = 1.5 * (u * u + v * v);
  for (let i = 0; i < 9; i++) {
    const eu = 3 * (EX[i] * u + EY[i] * v);
    out[i * N + k] = WT[i] * r * (1 + eu + 0.5 * eu * eu - uu);
  }
}
function init() {
  for (let k = 0; k < N; k++) { equilibrium(f, k, 1, solid[k] ? 0 : U0, 0); equilibrium(f2, k, 1, solid[k] ? 0 : U0, 0); ux[k] = solid[k] ? 0 : U0; uy[k] = 0; rho[k] = 1; }
}

// Zielzelle je Zelle und Richtung, einmal vorab: Strömen zum Nachbarn, Rückprall an der Karosserie,
// reibungsfreie Spiegelung am oberen Rand; -1 = verlässt das Gitter (Einlass, Auslass, Fahrbahn)
function buildDest() {
  DEST = new Int32Array(9 * N).fill(-1);
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
  const k = y * GW + x;
  if (solid[k]) continue;
  for (let i = 0; i < 9; i++) {
    const nx = x + EX[i], ny = y + EY[i];
    if (nx < 0 || nx >= GW || ny >= GH) continue;
    if (ny < 0) { DEST[i * N + k] = (i === 4 ? 2 : i === 7 ? 6 : 5) * N + k; continue; }
    const nk = ny * GW + nx;
    DEST[i * N + k] = solid[nk] ? OPP[i] * N + k : i * N + nk;
  }
}

}

// Ein Zeitschritt: Kollision (BGK mit Smagorinsky-Turbulenzmodell) und Strömen
const CS2 = 0.12 * 0.12, W0 = 4 / 9, W1 = 1 / 9, W5 = 1 / 36;
function step() {
  // Alles Benötigte lokal halten: Zugriffe auf äußere Variablen bremsen die heiße Schleife stark
  const F = f, F2 = f2, D = DEST, S = solid, RX = ux, RY = uy, RR = rho, n = N, gw = GW, gh1 = GH - 1, u0 = U0, T = TAU;
  let x = -1, y = 0;
  for (let k = 0; k < n; k++) {
    if (++x === gw) { x = 0; y++; }
    if (S[k]) continue;
    const f0 = F[k], f1 = F[n + k], fb = F[2 * n + k], f3 = F[3 * n + k], f4 = F[4 * n + k];
    const f5 = F[5 * n + k], f6 = F[6 * n + k], f7 = F[7 * n + k], f8 = F[8 * n + k];
    let r = f0 + f1 + fb + f3 + f4 + f5 + f6 + f7 + f8;
    let u = (f1 - f3 + f5 - f6 - f7 + f8) / r, v = (fb - f4 + f5 + f6 - f7 - f8) / r;
    const edge = x === 0 || y === gh1; // Einlass links, Fahrbahn unten (rollendes Band)
    if (edge) { u = u0; v = 0; r = 1; }
    RR[k] = r; RX[k] = u; RY[k] = v;
    // Gleichgewicht ausgeschrieben (D2Q9)
    const uu = 1.5 * (u * u + v * v), a = 3 * u, b = 3 * v, c = 3 * (u + v), d = 3 * (v - u);
    const e0 = W0 * r * (1 - uu);
    const e1 = W1 * r * (1 + a + 0.5 * a * a - uu), e3 = W1 * r * (1 - a + 0.5 * a * a - uu);
    const e2 = W1 * r * (1 + b + 0.5 * b * b - uu), e4 = W1 * r * (1 - b + 0.5 * b * b - uu);
    const e5 = W5 * r * (1 + c + 0.5 * c * c - uu), e7 = W5 * r * (1 - c + 0.5 * c * c - uu);
    const e6 = W5 * r * (1 + d + 0.5 * d * d - uu), e8 = W5 * r * (1 - d + 0.5 * d * d - uu);
    let p0, p1, p2, p3, p4, p5, p6, p7, p8;
    if (edge) { p0 = e0; p1 = e1; p2 = e2; p3 = e3; p4 = e4; p5 = e5; p6 = e6; p7 = e7; p8 = e8; }
    else {
      const n1 = f1 - e1, n2 = fb - e2, n3 = f3 - e3, n4 = f4 - e4, n5 = f5 - e5, n6 = f6 - e6, n7 = f7 - e7, n8 = f8 - e8;
      // Smagorinsky: lokale Scherung erhöht die Viskosität, das hält die Rechnung bei höherer Anströmung stabil
      const pxx = n1 + n3 + n5 + n6 + n7 + n8, pyy = n2 + n4 + n5 + n6 + n7 + n8, pxy = n5 - n6 + n7 - n8;
      const q = Math.sqrt(pxx * pxx + pyy * pyy + 2 * pxy * pxy);
      const om = 2 / (T + Math.sqrt(T * T + 18 * CS2 * q / r));
      p0 = f0 - om * (f0 - e0); p1 = f1 - om * n1; p2 = fb - om * n2; p3 = f3 - om * n3; p4 = f4 - om * n4;
      p5 = f5 - om * n5; p6 = f6 - om * n6; p7 = f7 - om * n7; p8 = f8 - om * n8;
    }
    let t;
    t = D[k]; if (t >= 0) F2[t] = p0;
    t = D[n + k]; if (t >= 0) F2[t] = p1;
    t = D[2 * n + k]; if (t >= 0) F2[t] = p2;
    t = D[3 * n + k]; if (t >= 0) F2[t] = p3;
    t = D[4 * n + k]; if (t >= 0) F2[t] = p4;
    t = D[5 * n + k]; if (t >= 0) F2[t] = p5;
    t = D[6 * n + k]; if (t >= 0) F2[t] = p6;
    t = D[7 * n + k]; if (t >= 0) F2[t] = p7;
    t = D[8 * n + k]; if (t >= 0) F2[t] = p8;
  }
  // Auslass rechts: Spalte davor übernehmen; Einlass: fehlende Zuflüsse mit Gleichgewicht der Anströmung
  for (let y = 0; y < GH; y++) {
    const k = y * GW + GW - 1, kp = k - 1, k0 = y * GW;
    for (let i = 0; i < 9; i++) f2[i * N + k] = f2[i * N + kp];
    if (!solid[k0]) equilibrium(f2, k0, 1, U0, 0);
  }
  const t = f; f = f2; f2 = t;
}


let resets = 0;
function loop() {
  const t0 = performance.now();
  let n = 0;
  do { step(); n++; } while (performance.now() - t0 < 14);
  // Wächter: sollte die Rechnung auseinanderlaufen, neu aufsetzen statt NaN zu liefern
  if (!Number.isFinite(ux[(GH >> 1) * GW + GW - 2]) || !Number.isFinite(rho[(GH >> 2) * GW + GW - 20])) { init(); resets++; }
  const a = ux.slice(), b = uy.slice();
  postMessage({ ux: a, uy: b, steps: n, msPerStep: (performance.now() - t0) / n, resets }, [a.buffer, b.buffer]);
  setTimeout(loop, 0);
}
onmessage = (e) => {
  const m = e.data;
  if (m.type === "init") {
    ({ GW, GH, TAU, U0 } = m); N = GW * GH; solid = m.solid;
    f = new Float32Array(9 * N); f2 = new Float32Array(9 * N);
    ux = new Float32Array(N); uy = new Float32Array(N); rho = new Float32Array(N);
    buildDest(); init();
    for (let s = 0; s < 1400; s++) step(); // einschwingen: einmal am Wagen vorbei
    loop();
  } else if (m.type === "u0") U0 = m.value;
  else if (m.type === "reset") { U0 = m.value; init(); }
};
</script>
<script>
const CAR = { w: __W__, h: __H__, body: "__BODY__", wheels: __WHEELS__, r: __R__ };
const STEPS = __STEPS__;
const RED = "__REDC__";
const GROUND = CAR.wheels[0][1] + CAR.r;

// ---------- Räder (statisch; drehende Räder wären im Gitter eine bewegte Wand) ----------
(() => {
  const NS = "http://www.w3.org/2000/svg";
  for (const [cx, cy] of CAR.wheels) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("transform", `translate(${cx},${cy})`);
    let spokes = "";
    for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * Math.PI; spokes += `<line x1="0" y1="0" x2="${(30*Math.cos(a)).toFixed(1)}" y2="${(30*Math.sin(a)).toFixed(1)}"/>`; }
    const arc = (a0, a1, r = 46) => { const p = (a) => [r*Math.cos(a*Math.PI/180), r*Math.sin(a*Math.PI/180)].map((v) => v.toFixed(1)); const [x0,y0]=p(a0),[x1,y1]=p(a1); return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`; };
    g.innerHTML = `<circle r="${CAR.r}" fill="#151517"/><path d="${arc(125,235)} ${arc(-55,55)}" fill="none" stroke="${RED}" stroke-width="4.5" stroke-linecap="round"/>
      <circle r="35" fill="#0b0b0c" stroke="#2c2c30" stroke-width="2"/><g stroke="#3a3a3f" stroke-width="2.2">${spokes}</g><circle r="7" fill="${RED}"/>`;
    document.getElementById("wheels").appendChild(g);
  }
})();

// ---------- Gitter ----------
// Rechengitter in Zellen; der Wagen ist CAR_LEN Zellen lang, die Fahrbahn ist die unterste Zeile.
// Gröberes Gitter, damit die Strömung nach wenigen Sekunden ausgebildet ist (eine Überströmung braucht CAR_LEN / U0 Schritte)
const GW = 320, GH = 120, N = GW * GH, CAR_LEN = 170;
const SCALE = CAR_LEN / CAR.w;                   // Zellen pro Wagen-Einheit
const CAR_X0 = 50;                               // linke Kante des Wagens im Gitter
const CAR_Y0 = GH - 1 - GROUND * SCALE;          // so steht der Wagen auf der Fahrbahn
const TAU = 0.6, NU = (TAU - 0.5) / 3;
let U0 = 0.09, U_TARGET = 0.09;                  // Anströmung in Gittereinheiten (klein halten: Stabilität)

// D2Q9: Richtungen, Gewichte, Gegenrichtung
const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1], EY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const WT = [4/9, 1/9, 1/9, 1/9, 1/9, 1/36, 1/36, 1/36, 1/36];
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];

const solid = new Uint8Array(N);
(() => {
  const c = document.createElement("canvas"); c.width = GW; c.height = GH;
  const x = c.getContext("2d");
  x.setTransform(SCALE, 0, 0, SCALE, CAR_X0, CAR_Y0);
  x.fill(new Path2D(CAR.body));
  for (const [cx, cy] of CAR.wheels) { x.beginPath(); x.arc(cx, cy, CAR.r, 0, 2 * Math.PI); x.fill(); }
  const a = x.getImageData(0, 0, GW, GH).data;
  for (let i = 0; i < N; i++) solid[i] = a[i * 4 + 3] > 100 ? 1 : 0;
})();

// Geschwindigkeitsfeld, laufend vom Worker geliefert
const ux = new Float32Array(N).fill(0.09), uy = new Float32Array(N), rho = new Float32Array(N).fill(1);

// ---------- Darstellung ----------
const stage = document.getElementById("stage"), canvas = document.getElementById("air"), ctx = canvas.getContext("2d");
const carEl = document.getElementById("car");
const field = document.createElement("canvas"); field.width = GW; field.height = GH;
const fctx = field.getContext("2d"), img = fctx.createImageData(GW, GH);
let view = "lines", Wpx = 0, Hpx = 0, px = 1;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const STEP_RGB = STEPS.map(hex);
const stepOf = (q) => q < 0.25 ? 0 : q < 0.5 ? 1 : q < 0.75 ? 2 : q < 0.92 ? 3 : q < 1.08 ? 4 : q < 1.25 ? 5 : q < 1.45 ? 6 : 7;

function layout() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  Wpx = stage.clientWidth; px = Wpx / GW; Hpx = GH * px;
  canvas.width = Math.round(Wpx * dpr); canvas.height = Math.round(Hpx * dpr);
  canvas.style.height = Hpx + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Wagen-SVG genau über die Zellen legen
  carEl.style.left = CAR_X0 * px + "px"; carEl.style.top = CAR_Y0 * px + "px"; carEl.style.width = CAR.w * SCALE * px + "px";
}

// Spurteilchen im Gitter, bewegt mit der berechneten Geschwindigkeit
const NP = 1600, TRAIL = 34;
const P = Array.from({ length: NP }, () => ({ x: Math.random() * GW, y: Math.random() * (GH - 2), hx: new Float32Array(TRAIL), hy: new Float32Array(TRAIL), hq: new Uint8Array(TRAIL), head: 0, n: 0 }));
function respawn(p, anywhere) {
  for (let t = 0; t < 10; t++) {
    p.x = anywhere ? Math.random() * GW : Math.random() * 3; p.y = 1 + Math.random() * (GH - 3);
    if (!solid[(p.y | 0) * GW + (p.x | 0)]) break;
  }
  p.n = 0;
}
P.forEach((p) => respawn(p, true));
function velAt(x, y) {
  const i = Math.min(GW - 2, Math.max(0, x | 0)), j = Math.min(GH - 2, Math.max(0, y | 0)), fx = x - i, fy = y - j, k = j * GW + i;
  const b = (A) => (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + GW] * (1 - fx) + A[k + GW + 1] * fx) * fy;
  return [b(ux), b(uy)];
}

function drawField() {
  const d = img.data;
  for (let k = 0; k < N; k++) {
    let r = 18, g = 18, b = 17, a = 255;
    if (!solid[k]) {
      if (view === "speed") {
        // Stufengrenzen wie in der Legende, dazwischen weich überblendet
        const q = Math.hypot(ux[k], uy[k]) / U0;
        const edges = [0, 0.25, 0.5, 0.75, 0.92, 1.08, 1.25, 1.45, 1.8];
        let i = 0; while (i < 7 && q > edges[i + 1]) i++;
        const t = Math.max(0, Math.min(1, (q - edges[i]) / (edges[i + 1] - edges[i]))), j = Math.min(7, i + 1);
        const c0 = STEP_RGB[i], c1 = STEP_RGB[j], m = t > 0.5 ? (t - 0.5) * 2 : 0;
        r = (c0[0] + (c1[0] - c0[0]) * m) * 0.55 + 8; g = (c0[1] + (c1[1] - c0[1]) * m) * 0.55 + 8; b = (c0[2] + (c1[2] - c0[2]) * m) * 0.55 + 8;
      } else {
        // Wirbelstärke (Rotation des Geschwindigkeitsfelds), blau und rot nach Drehsinn
        const x = k % GW, y = (k / GW) | 0;
        if (x > 0 && x < GW - 1 && y > 0 && y < GH - 1) {
          const w = (uy[k + 1] - uy[k - 1]) - (ux[k + GW] - ux[k - GW]);
          const s = Math.max(-1, Math.min(1, w / (U0 * 0.35)));
          if (s > 0) { r = 18 + 200 * s; g = 18 + 30 * s; b = 17 + 20 * s; } else { r = 18 - 0 * s; g = 18 - 90 * s; b = 17 - 200 * s; }
        }
      }
    }
    d[k * 4] = r; d[k * 4 + 1] = g; d[k * 4 + 2] = b; d[k * 4 + 3] = a;
  }
  fctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(field, 0, 0, Wpx, Hpx);
}

function drawLines(dtSteps) {
  ctx.clearRect(0, 0, Wpx, Hpx);
  const paths = STEPS.map(() => new Path2D());
  for (const p of P) {
    const [u, v] = velAt(p.x, p.y);
    p.x += u * dtSteps; p.y += v * dtSteps;
    const k = (p.y | 0) * GW + (p.x | 0);
    if (p.x >= GW - 1 || p.x < 0 || p.y < 0.5 || p.y >= GH - 1.5 || solid[k]) { respawn(p, false); continue; }
    p.head = (p.head + 1) % TRAIL; p.hx[p.head] = p.x; p.hy[p.head] = p.y; p.hq[p.head] = stepOf(Math.hypot(u, v) / U0);
    p.n = Math.min(TRAIL, p.n + 1);
    let i = p.head;
    for (let s = 1; s < p.n; s++) {
      const j = (i - 1 + TRAIL) % TRAIL;
      const path = paths[p.hq[i]];
      path.moveTo(p.hx[i] * px, p.hy[i] * px); path.lineTo(p.hx[j] * px, p.hy[j] * px);
      i = j;
    }
  }
  ctx.globalCompositeOperation = "lighter"; ctx.lineWidth = 1; ctx.globalAlpha = 0.6;
  paths.forEach((path, b) => { ctx.strokeStyle = STEPS[b]; ctx.stroke(path); });
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}

// ---------- Schleife ----------
const worker = new Worker(URL.createObjectURL(new Blob([document.getElementById("lbm-worker").textContent], { type: "text/javascript" })));
let pendingSteps = 0, stepsPerSec = 0, msPerStep = 0, resets = 0, stepCount = 0, tStats = performance.now();
worker.onmessage = (e) => {
  ux.set(e.data.ux); uy.set(e.data.uy);
  pendingSteps += e.data.steps; stepCount += e.data.steps; msPerStep = e.data.msPerStep; resets = e.data.resets;
};
worker.postMessage({ type: "init", GW, GH, TAU, U0, solid });

let frames = 0, tFps = performance.now(), fps = 0, launchT = null;
const stats = document.getElementById("stats");
document.getElementById("re").textContent = Math.round(U0 * CAR_LEN / NU);
function frame(now) {
  if (launchT != null) {
    const t = (now - launchT) / 1000;
    U_TARGET = 0.09 + 0.045 * Math.min(1, t / 2.5);    // Losfahren: Anströmung steigt
  }
  const before = U0;
  U0 += (U_TARGET - U0) * 0.05;
  if (Math.abs(U0 - before) > 1e-5) worker.postMessage({ type: "u0", value: U0 });
  // Stromlinien rücken genau um die inzwischen gerechneten Zeitschritte weiter
  // Zeitraffer: Stromlinien laufen dreimal so schnell wie die Rechnung, sonst wären sie kaum zu sehen
  const adv = Math.min(pendingSteps, 40) * 3; pendingSteps = 0;
  if (view === "lines") drawLines(adv); else drawField();
  frames++;
  if (now - tFps > 500) {
    fps = frames * 1000 / (now - tFps); frames = 0; tFps = now;
    stepsPerSec = stepCount * 1000 / (now - tStats); stepCount = 0; tStats = now;
    stats.textContent = `${fps.toFixed(0)} Bilder/s · Rechnung ${stepsPerSec.toFixed(0)} Schritte/s (${msPerStep.toFixed(1)} ms je Schritt) · ${GW}×${GH} Zellen · Re ≈ ${Math.round(U0 * CAR_LEN / NU)}${resets ? ` · ${resets}× neu aufgesetzt` : ""}`;
  }
  if (!document.hidden) requestAnimationFrame(frame);
}
document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
  view = b.dataset.view;
  document.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
}));
document.getElementById("go").addEventListener("click", () => { launchT = performance.now(); });
document.getElementById("reset").addEventListener("click", () => {
  launchT = null; U0 = U_TARGET = 0.09; worker.postMessage({ type: "reset", value: U0 }); P.forEach((p) => respawn(p, true));
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) requestAnimationFrame(frame); });
addEventListener("resize", layout);
layout();
requestAnimationFrame(frame);
</script></body></html>
"""

COMPARE_HTML = r"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Strömung im Vergleich</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&family=Source+Serif+4:wght@400;700&display=swap" rel="stylesheet">
<style>
:root { color-scheme: dark; }
html, body { margin: 0; background: #121211; color: #ece8df; font: 15px/1.5 "IBM Plex Sans", system-ui, sans-serif; }
.page { max-width: 1360px; margin: 0 auto; padding: 24px 24px 40px; }
h1 { font: 700 34px/1.1 "Source Serif 4", Georgia, serif; margin: 0 0 6px; }
.dek { color: #cfcac0; font: 18px/1.45 "Source Serif 4", Georgia, serif; max-width: 820px; margin: 0 0 20px; }
section { border-top: 2px solid #ece8df; padding-top: 8px; margin-top: 24px; }
.label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .02em; color: #9b978d; }
h2 { font: 700 21px/1.2 "Source Serif 4", Georgia, serif; margin: 4px 0 8px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 32px; font-size: 14px; color: #cfcac0; margin-bottom: 10px; }
.grid b { color: #ece8df; }
iframe { display: block; width: 100%; border: 0; background: #121211; }
@media (max-width: 700px) { .grid { grid-template-columns: 1fr; } }
</style></head>
<body><div class="page">
  <h1>Strömung im Vergleich</h1>
  <p class="dek">Oben die Strömung, wie sie jetzt auf der Titelseite läuft. Unten eine echte, aber stark vereinfachte
    2D-Strömungsrechnung mit der Lattice-Boltzmann-Methode. Beide nutzen dieselbe Silhouette des Wagens.</p>

  <section>
    <div class="label">A · Jetzt auf der Titelseite</div>
    <h2>Stilisiert: Potentialströmung plus modellierte Wirbel</h2>
    <div class="grid">
      <div><b>Stärken:</b> läuft überall flüssig, auch auf Handys; ruhiges, kontrollierbares Bild; Losfahren und
        Formation des F1 lassen sich genau inszenieren.</div>
      <div><b>Grenzen:</b> keine Reibung, keine Turbulenz aus der Physik; die Wirbel hinter dem Heck sind von Hand
        gesetzt, nicht berechnet.</div>
    </div>
    <iframe src="airflow-cfd.html#embed" title="Stilisierte Strömung" style="height:460px"></iframe>
  </section>

  <section>
    <div class="label">B · Prototyp</div>
    <h2>Gerechnet: Lattice-Boltzmann (D2Q9) auf einem Gitter aus 320 × 120 Zellen</h2>
    <div class="grid">
      <div><b>Stärken:</b> Staudruck, Ablösung und Wirbel entstehen von selbst aus der Strömungsphysik; die Wirbel
        hinter Heck und Rädern pendeln und lösen sich unregelmäßig ab. Umschaltbar auf Geschwindigkeits- und Wirbelfeld.</div>
      <div><b>Grenzen:</b> nur 2D, also wie ein unendlich breiter Wagen; Reynoldszahl ca. 450 bis 700 statt ca. 27 Mio.
        (die Luft verhält sich eher zäh); feste Räder; Rechenlast auf dem Hauptprozessor, auf schwachen Geräten ruckelt es.</div>
    </div>
    <iframe src="airflow-lbm.html" title="Lattice-Boltzmann-Strömung" style="height:min(700px, calc(100vw * 0.42 + 90px))"></iframe>
  </section>
</div></body></html>
"""


def main() -> None:
    w, h, paths = car_paths()
    swatches = "".join(f'<i style="background:{c}"></i>' for c in STEPS)
    html = (
        TEMPLATE.replace("__W__", str(w)).replace("__H__", str(h))
        .replace("__BODY__", paths["body"]).replace("__TITAN__", paths["titan"])
        .replace("__LIGHT__", paths["titanLight"]).replace("__RED__", paths["red"])
        .replace("__CARBON__", CARBON).replace("__TITANC__", TITAN).replace("__LIGHTC__", TITAN_LIGHT)
        .replace("__REDC__", RED).replace("__WHEELS__", json.dumps(WHEELS)).replace("__R__", str(WHEEL_R))
        .replace("__STEPS__", json.dumps(STEPS)).replace("__SWATCHES__", swatches)
    )
    OUT.write_text(html, encoding="utf-8")
    COMPARE.write_text(COMPARE_HTML, encoding="utf-8")
    print("geschrieben:", OUT.relative_to(ROOT), "und", COMPARE.relative_to(ROOT))


if __name__ == "__main__":
    main()
