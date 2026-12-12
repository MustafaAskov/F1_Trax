"""Baut den Prototyp der Luftströmung im CFD-Look (siehe PROMPT_AIRFLOW_CFD.md).

Ausgabe: design/title/variants/airflow-cfd.html (eigenständig, im Browser zu öffnen)
"""
import json
from pathlib import Path

from build_svg_variants import CARBON, RED, TITAN, TITAN_LIGHT, WHEEL_R, WHEELS
from export_car_paths import car_paths

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "design/title/variants/airflow-cfd.html"

# Farbstufen nach Geschwindigkeit relativ zur Anströmung: gestaut ... deutlich schneller
STEPS = ["#24408f", "#2f6fd0", "#3fb4d8", "#9fd8d6", "#ece8df", "#f2c879", "#f2994a", "#e0261f"]

TEMPLATE = r"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Titelwagen · Strömung im CFD-Look (Prototyp)</title>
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
.dek { margin: 12px 0 0; max-width: 640px; font: 19px/1.45 "Source Serif 4", Georgia, serif; color: #cfcac0; }
.stage { position: relative; margin-top: 8px; padding-top: 90px; border-bottom: 1px solid var(--ink); }
.stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.car { position: relative; display: block; width: 100%; max-width: 960px; margin-left: auto; padding: 0; border: 0;
       background: none; cursor: pointer; color: inherit; }
.car:focus-visible { outline: 2px solid var(--ink); outline-offset: 8px; }
.car svg { display: block; width: 100%; height: auto; overflow: visible; }
.car:hover:not(.go) .shake, .car:focus-visible:not(.go) .shake { animation: idle 90ms steps(2) infinite; }
@keyframes idle { to { transform: translateY(-0.6px); } }
.foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; margin-top: 8px; font-size: 12px; color: var(--muted); }
.legend { display: flex; align-items: center; gap: 6px; }
.legend i { display: inline-block; width: 16px; height: 6px; }
.foot button { font: inherit; color: var(--ink); background: none; border: 1px solid var(--rule); padding: 2px 10px; cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .car .shake { animation: none !important; } }
/* Eingebettet (z. B. in der Vergleichsseite): nur Bühne und Fußzeile */
.embed .mast, .embed .label, .embed h1, .embed .dek { display: none; }
.embed .page { padding-top: 8px; }
</style>
<script>if (location.hash === "#embed") document.documentElement.classList.add("embed");</script>
</head>
<body><div class="page">
  <header class="mast"><span>Rennanalysen aus offenen Daten</span><b>F1_Trax</b><span>Prototyp</span></header>
  <div class="label">Prototyp · Strömung im CFD-Look</div>
  <h1>Rennanalysen aus offenen Telemetriedaten</h1>
  <p class="dek">Stromlinien um den stehenden Wagen, eingefärbt nach Luftgeschwindigkeit. Beim Klick drehen die Räder durch,
    er fährt los, und hinter dem Heck lösen sich immer mehr Wirbel.</p>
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
    <span class="legend">Luftgeschwindigkeit relativ zur Anströmung (stilisiert):
      <span>gestaut</span>__SWATCHES__<span>schneller</span> · keine Simulation der echten Aerodynamik</span>
    <span><span data-status>Wagen anklicken zum Starten</span> <button type="button" data-reset>Zurücksetzen</button></span>
  </div>
</div>
<script>
const CAR = { w: __W__, h: __H__, body: "__BODY__", wheels: __WHEELS__, r: __R__ };
const RED = "__REDC__";
const STEPS = __STEPS__;
const GROUND = CAR.wheels[0][1] + CAR.r;            // Fahrbahn in Wagen-Einheiten
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Räder ----------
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

// ---------- Potentialströmung um die Karosserie (einmal beim Laden) ----------
const F = { x0: -460, y0: -170, x1: CAR.w + 460, y1: GROUND, cell: 4 };
F.gw = Math.ceil((F.x1 - F.x0) / F.cell) + 1; F.gh = Math.ceil((F.y1 - F.y0) / F.cell) + 1;
let U = null, V = null, SOLID = null;
// Die Laplace-Gleichung läuft in einem Web Worker, damit die Seite beim Laden nicht stockt.
const SOLVER = `onmessage = (e) => {
  const { W, H, cell, solid } = e.data, n = W * H, S = solid;
  const phi = new Float32Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) phi[j * W + i] = i * cell;
  const w = 1.85;
  for (let it = 0; it < 260; it++) for (let j = 0; j < H; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i; if (S[k]) continue;
    const p = phi[k];
    const l = S[k - 1] ? p : phi[k - 1], r = S[k + 1] ? p : phi[k + 1];
    const u = j === 0 || S[k - W] ? p : phi[k - W], d = j === H - 1 || S[k + W] ? p : phi[k + W];
    phi[k] = p + w * ((l + r + u + d) / 4 - p);
  }
  const U = new Float32Array(n), V = new Float32Array(n);
  for (let j = 0; j < H; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i; if (S[k]) continue;
    const p = phi[k];
    const l = S[k - 1] ? p : phi[k - 1], r = S[k + 1] ? p : phi[k + 1];
    const u = j === 0 || S[k - W] ? p : phi[k - W], d = j === H - 1 || S[k + W] ? p : phi[k + W];
    U[k] = (r - l) / (2 * cell); V[k] = (d - u) / (2 * cell);
  }
  for (let j = 0; j < H; j++) { U[j * W] = U[j * W + 1]; U[j * W + W - 1] = U[j * W + W - 2]; }
  postMessage({ U, V }, [U.buffer, V.buffer]);
};`;
function solveField() {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const W = F.gw, H = F.gh, n = W * H;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    x.setTransform(1 / F.cell, 0, 0, 1 / F.cell, -F.x0 / F.cell, -F.y0 / F.cell);
    x.fill(new Path2D(CAR.body));
    for (const [cx, cy] of CAR.wheels) { x.beginPath(); x.arc(cx, cy, CAR.r, 0, 2 * Math.PI); x.fill(); }
    const a = x.getImageData(0, 0, W, H).data;
    SOLID = new Uint8Array(n);
    for (let i = 0; i < n; i++) SOLID[i] = a[i * 4 + 3] > 60 ? 1 : 0;
    const worker = new Worker(URL.createObjectURL(new Blob([SOLVER], { type: "text/javascript" })));
    worker.onmessage = (e) => {
      U = e.data.U; V = e.data.V; worker.terminate();
      console.info(`Strömungsfeld ${W}×${H} in ${(performance.now() - t0).toFixed(0)} ms (Worker)`);
      resolve();
    };
    worker.postMessage({ W, H, cell: F.cell, solid: SOLID.slice() });
  });
}

// Geschwindigkeit (relativ zur Anströmung = 1) im Wagen-Koordinatensystem, bilinear
function flowAt(ux, uy, out) {
  const gx = (ux - F.x0) / F.cell, gy = (uy - F.y0) / F.cell;
  if (gx < 0 || gx >= F.gw - 1 || gy < 0 || gy >= F.gh - 1) { out.u = 1; out.v = 0; out.solid = gy >= F.gh - 1; return out; }
  const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * F.gw + i;
  if (SOLID[k] && SOLID[k + 1] && SOLID[k + F.gw] && SOLID[k + F.gw + 1]) { out.solid = true; return out; }
  out.solid = false;
  const b = (A) => (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + F.gw] * (1 - fx) + A[k + F.gw + 1] * fx) * fy;
  out.u = b(U); out.v = b(V);
  return out;
}

// ---------- Wirbel im Nachlauf ----------
let vortices = [], shedDist = 0, shedSign = 1;
const SHED = [ { x: CAR.w - 8, y: 30, s: 1 }, { x: CAR.w + 2, y: GROUND - 26, s: -1 } ]; // Heckflügel, Diffusor
function updateVortices(dt, uRel) {
  shedDist += uRel * dt;
  if (shedDist > 34) {
    shedDist = 0;
    for (const src of SHED) vortices.push({ x: src.x, y: src.y + (Math.random() - 0.5) * 6, g: src.s * shedSign * 0.38, rc: 14, age: 0 });
    shedSign *= -1;
  }
  for (const v of vortices) {
    v.age += dt; v.x += 0.75 * uRel * dt; v.y += Math.sin(v.age * 3 + v.x * 0.02) * 6 * dt;
    v.rc = 14 + v.age * 10; v.g *= Math.exp(-dt * 0.35);
  }
  vortices = vortices.filter((v) => v.x < F.x1 + 200 && Math.abs(v.g) > 0.02);
}
// Zusätzliche Geschwindigkeit durch Wirbel und Nachlauf, relativ zur Anströmung
function wakeAt(ux, uy, out) {
  let du = 0, dv = 0;
  const behind = ux - (CAR.w - 30);
  if (behind > -60) {
    for (const v of vortices) {
      const dx = ux - v.x, dy = uy - v.y, r2 = dx * dx + dy * dy + v.rc * v.rc;
      if (r2 > 25000) continue;
      const k = v.g * v.rc / r2 * 18;
      du += -dy * k / 18; dv += dx * k / 18;
    }
    if (behind > 0) {
      // Geschwindigkeitsdefizit hinter dem Heck, nach hinten abklingend
      const deficit = 0.45 * Math.exp(-behind / 380) * Math.exp(-(((uy - 110) / 70) ** 2));
      du -= deficit;
    }
  }
  out.u += du; out.v += dv;
  return out;
}

// ---------- Bühne ----------
const stage = document.getElementById("stage"), canvas = document.getElementById("air"), ctx = canvas.getContext("2d");
const carBtn = document.getElementById("car"), svg = carBtn.querySelector("svg");
const drive = document.getElementById("drive"), bodyG = document.getElementById("body");
const status = document.querySelector("[data-status]");
let W = 0, H = 0, dpr = 1, ox = 0, oy = 0, s = 1;
function layout() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = stage.getBoundingClientRect(), c = svg.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  s = c.width / CAR.w; ox = c.left - r.left; oy = c.top - r.top;
}

const U0 = 95;                         // Anströmung in Ruhe, Wagen-Einheiten pro Sekunde
const MAX_TRAIL = 96;
const N_RAKE = 64;                     // Rauchrechen: feste Starthöhen
let particles = [], smoke = [];
let offset = 0, vCar = 0, wheelAngle = 0, launchT = null, hover = 0, hoverTarget = 0, born = performance.now();
const tmp = { u: 0, v: 0, solid: false };

const stageTopUnits = () => (0 - oy) / s;
function spawn(p, anywhere) {
  // Drei Viertel der Linien starten an festen Höhen im Band um den Wagen (Rauchrechen)
  const top = stageTopUnits(), bottom = GROUND - 2, band = Math.max(top, -70);
  p.rake = Math.random() < 0.75;
  const yU = p.rake ? band + ((Math.floor(Math.random() * N_RAKE) + 0.5) / N_RAKE) * (bottom - band) + (Math.random() - 0.5) * 0.8
                    : top + Math.random() * (bottom - top);
  for (let k = 0; k < 20; k++) {
    p.x = anywhere ? Math.random() * W : -2 - Math.random() * W * 0.25;
    p.y = oy + yU * s;
    if (!flowAt((p.x - ox - offset) / s, yU, tmp).solid) break;
  }
  p.hx = new Float32Array(MAX_TRAIL); p.hy = new Float32Array(MAX_TRAIL); p.hq = new Uint8Array(MAX_TRAIL);
  p.hx.fill(p.x); p.hy.fill(p.y); p.hq.fill(4); p.head = 0; p.count = 1; p.slow = 0;
  return p;
}
function resetParticles() {
  const n = Math.round(Math.min(520, Math.max(220, W * H / 520)));
  particles = Array.from({ length: n }, () => spawn({}, true));
}

// Geschwindigkeit der Luft in der Welt (px/s) und Farbstufe
function sampleAir(px, py, uRel) {
  const ux = (px - ox - offset) / s, uy = (py - oy) / s;
  flowAt(ux, uy, tmp);
  if (tmp.solid) return null;
  wakeAt(ux, uy, tmp);
  const q = Math.hypot(tmp.u, tmp.v);                 // relativ zur Anströmung
  const step = q < 0.25 ? 0 : q < 0.5 ? 1 : q < 0.75 ? 2 : q < 0.92 ? 3 : q < 1.08 ? 4 : q < 1.25 ? 5 : q < 1.45 ? 6 : 7;
  const vy = Math.max(-1.2, Math.min(1.2, tmp.v));       // keine senkrechten "Haare" bei voller Fahrt
  return { vx: tmp.u * uRel * s - vCar, vy: vy * uRel * s, step, q };
}

function drawStatic() {
  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = "lighter"; ctx.lineWidth = 1;
  const top = stageTopUnits();
  for (let k = 0; k < 70; k++) {
    let x = 0, y = oy + (top + (k + 0.5) / 70 * (GROUND - 2 - top)) * s;
    for (let i = 0; i < 1600 && x < W; i++) {
      const a = sampleAir(x, y, U0); if (!a) break;
      const l = Math.hypot(a.vx, a.vy) || 1, nx = x + a.vx / l * 2, ny = y + a.vy / l * 2;
      ctx.strokeStyle = STEPS[a.step]; ctx.globalAlpha = 0.28;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      x = nx; y = ny;
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}

// Fahrt: kurzer Schlupf, dann Beschleunigung nach links aus dem Bild
const T_DRIVE = 1.3, T_GRIP = 0.16;
function carPos(t) {
  const dist = ox + CAR.w * s + 80;
  const u = Math.max(0, (t - T_GRIP) / (T_DRIVE - T_GRIP));
  return -dist * Math.pow(Math.min(u, 1.15), 2.6);
}

const paths = Array.from({ length: 16 }, () => new Path2D());
let last = performance.now(), running = true;
function frame(now) {
  if (!running) return;
  const dt = Math.min(0.04, (now - last) / 1000); last = now;
  const t = (now - born) / 1000;
  hover += (hoverTarget - hover) * Math.min(1, dt * 6);

  let slip = 0;
  if (launchT != null) {
    const lt = (now - launchT) / 1000, next = carPos(lt);
    vCar = (offset - next) / Math.max(dt, 1e-3); offset = next;
    slip = 46 * Math.exp(-lt / 0.22);
    drive.setAttribute("transform", `translate(${(offset / s).toFixed(2)},0)`);
    const squat = Math.min(1, slip / 30) * 0.7;
    bodyG.setAttribute("transform", `rotate(${(-squat).toFixed(3)} ${CAR.wheels[1][0]} ${GROUND})`);
    if (-offset > ox + CAR.w * s + 60) finish();
  }
  wheelAngle -= (vCar / (CAR.r * s) + slip) * dt * 180 / Math.PI;
  for (const el of spinEls) el.setAttribute("transform", `rotate(${wheelAngle.toFixed(1)})`);
  if (slip > 8) {
    const [rx] = CAR.wheels[1];
    for (let i = 0; i < 2; i++) smoke.push({
      x: ox + offset + (rx + (Math.random() - 0.3) * 30) * s, y: oy + (GROUND - 4) * s,
      vx: 30 + Math.random() * 60, vy: -10 - Math.random() * 25, life: 0, max: 0.5 + Math.random() * 0.4, r: 2 + Math.random() * 3,
    });
  }

  const uRel = U0 * (1 + 0.35 * hover) + vCar / s;
  const fast = Math.min(1, (vCar / s) / 900);
  updateVortices(dt, uRel);

  // Teilchen bewegen (RK2) und Spuren nach Farbstufe und Alter bündeln
  for (let i = 0; i < 16; i++) paths[i] = new Path2D();
  const trail = Math.round(70 + 26 * fast);
  for (const p of particles) {
    const a1 = sampleAir(p.x, p.y, uRel);
    if (!a1) { spawn(p, false); continue; }
    const mx = p.x + a1.vx * dt * 0.5, my = p.y + a1.vy * dt * 0.5;
    const a2 = sampleAir(mx, my, uRel) || a1;
    p.x += a2.vx * dt; p.y += a2.vy * dt;
    p.head = (p.head + 1) % MAX_TRAIL; p.hx[p.head] = p.x; p.hy[p.head] = p.y; p.hq[p.head] = a2.step;
    p.count = Math.min(MAX_TRAIL, p.count + 1);
    p.slow = a2.q < 0.05 ? p.slow + dt : 0;
    if (p.x > W + 20 || p.x < -W * 0.3 || p.y < -20 || p.y > H + 5 || p.slow > 1) { spawn(p, false); continue; }
    const n = Math.min(trail, p.count);
    let i = p.head;
    for (let k = 1; k < n; k++) {
      const j = (i - 1 + MAX_TRAIL) % MAX_TRAIL;
      if (p.hx[i] > -2 || p.hx[j] > -2) {
        const path = paths[p.hq[i] + (k > n / 2 ? 8 : 0)];
        path.moveTo(p.hx[i], p.hy[i]); path.lineTo(p.hx[j], p.hy[j]);
      }
      i = j;
    }
  }

  ctx.clearRect(0, 0, W, H);
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 1;
  const fadeIn = Math.min(1, t / 1.2);
  const baseA = (0.62 + 0.15 * fast) * fadeIn;
  for (let b = 0; b < 16; b++) {
    ctx.strokeStyle = STEPS[b % 8];
    ctx.globalAlpha = b < 8 ? baseA : baseA * 0.4;
    ctx.stroke(paths[b]);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";

  for (const m of smoke) {
    m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.r += 9 * dt;
    const al = 0.1 * (1 - m.life / m.max);
    if (al > 0) { ctx.fillStyle = `rgba(155,151,141,${al.toFixed(3)})`; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill(); }
  }
  smoke = smoke.filter((m) => m.life < m.max);
  requestAnimationFrame(frame);
}

function finish() { launchT = null; vCar = 0; status.textContent = "Hier würde die Seite zu /rennen wechseln"; }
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
  launchT = null; offset = 0; vCar = 0; vortices = []; carBtn.classList.remove("go");
  drive.removeAttribute("transform"); bodyG.removeAttribute("transform");
  status.textContent = "Wagen anklicken zum Starten";
});
document.addEventListener("visibilitychange", () => {
  running = !document.hidden;
  if (running && !reduced) { last = performance.now(); requestAnimationFrame(frame); }
});
window.addEventListener("resize", () => { layout(); resetParticles(); if (reduced) drawStatic(); });

layout();
// Feld erst nach dem ersten Bild rechnen, damit Text und Wagen sofort sichtbar sind
solveField().then(() => {
  resetParticles();
  if (reduced) drawStatic(); else { born = last = performance.now(); requestAnimationFrame(frame); }
});
</script></body></html>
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
    print("geschrieben:", OUT.relative_to(ROOT), f"{OUT.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
