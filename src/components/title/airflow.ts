// Luftströmung der Titelseite: eine echte, aber stark vereinfachte 2D-Strömungsrechnung (Lattice-Boltzmann, D2Q9,
// mit Smagorinsky-Turbulenzmodell) um die Silhouette des Wagens, im Web Worker. Die Seite zeigt das Feld als
// Stromlinien im CFD-Look; eine requestAnimationFrame-Schleife steuert Wagen, Räder, Flügel und die Formation des
// roten „F1“ (siehe design/title/PROMPT_AIRFLOW_F1.md, build_airflow_lbm.py).
// Grenzen: nur 2D (Seitenansicht), Reynoldszahl ca. 450 bis 700 statt ca. 27 Millionen, feste Räder.
// Keine Aerodynamiksimulation des echten Wagens.

import { CAR_PATHS, CAR_VIEWBOX, WHEEL_RADIUS, WHEELS } from "./carPaths";

/** Farbstufen nach Luftgeschwindigkeit relativ zur Anströmung: gestaut ... deutlich schneller */
export const FLOW_STEPS = ["#24408f", "#2f6fd0", "#3fb4d8", "#9fd8d6", "#ece8df", "#f2c879", "#f2994a", "#e0261f"];

export type AirflowOptions = {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Das SVG des Wagens (bewegt sich selbst nicht) und die Gruppen, die verschoben, geneigt und gedreht werden */
  svg: SVGSVGElement;
  drive: SVGGElement;
  body: SVGGElement;
  spins: SVGGElement[];
  /** Drehbares Flügelblatt am Heckflügel (optional) */
  wing?: SVGGElement | null;
  reducedMotion: boolean;
  /** Schriftfamilie für das F1 (CSS-Wert, z. B. aus --font-source-serif) */
  fontFamily: string;
  /** Optionaler Hinweistext während der Fahrt (z. B. „Klicken zum Überspringen“) */
  onHint?: (text: string) => void;
  /** Formation fertig oder übersprungen: jetzt zur Zielseite wechseln */
  onDone: () => void;
};

export type Airflow = {
  launch: () => void;
  skip: () => void;
  setHover: (on: boolean) => void;
  destroy: () => void;
};

type Sample = { u: number; v: number; solid: boolean };
type Target = { x: number; y: number };
type Particle = {
  x: number; y: number;
  hx: Float32Array; hy: Float32Array; hq: Uint8Array; head: number; count: number; slow: number;
  state?: "approach" | "discard" | "glyph";
  target?: Target;
  speed?: number; life?: number; maxLife?: number; seed?: number;
};
type Smoke = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number };
type Glyph = {
  G: number; gw: number; gh: number; mask: Uint8Array; pts: number[];
  dx: Float32Array; dy: Float32Array; minX: number; maxX: number; minY: number; maxY: number;
};

const CAR_W = CAR_VIEWBOX.width;
const R = WHEEL_RADIUS;
const GROUND = WHEELS[0][1] + R; // Fahrbahn in Wagen-Einheiten

// Strömung
const U0 = 95; // Anströmung in Ruhe, Wagen-Einheiten pro Sekunde
const MAX_TRAIL = 96;
const N_RAKE = 64; // Rauchrechen: feste Starthöhen

// Rechengitter der Strömung: der Wagen ist CAR_LEN Zellen lang, die Fahrbahn ist die unterste Zeile
const GW = 320, GH = 120, NCELL = GW * GH, CAR_LEN = 170, CAR_X0 = 50;
const GSCALE = CAR_LEN / CAR_W; // Zellen pro Wagen-Einheit
const CAR_Y0 = GH - 1 - GROUND * GSCALE;
const TAU = 0.6;
// Anströmung im Gitter (klein für die Stabilität); beim Losfahren steigt sie, die Strömung wird unruhiger
const LU_IDLE = 0.09, LU_LAUNCH = 0.135;

// Fahrt
const T_DRIVE = 1.3;
const T_GRIP = 0.16;

// Heckflügel: Das obere Blatt dreht sich beim Losfahren um 180° (Prinzip „Macarena“-Flügel)
export const WING_PIVOT = { x: 785, y: 43 };
/** Profil des drehbaren Flügelblatts in Wagen-Einheiten (Vorderkante links, Hinterkante höher) */
export const WING_PATH = "M748,51 C748,47 752,45 757,45 L818,34 C821,33.5 823,35 821,37 L760,53 C754,54.5 748,54 748,51 Z";
/** Festes unteres Hauptblatt des Heckflügels */
export const WING_MAIN_PATH = "M752,64 C752,60 757,58 763,58 L812,55 C816,55 817,58 814,60 L762,67 C756,68 752,67 752,64 Z";
/** Bereich der Endplatte: wird nur als Umriss gezeichnet und in der Rechnung ausgespart, damit Luft hindurchströmt
 *  (wie in der Mitte eines echten Wagens zwischen den beiden Endplatten) */
export const ENDPLATE_PATH = "M738,40 L832,34 L832,118 L786,118 L764,100 L744,72 Z";
const WING_GRID_STEP = 15; // in so großen Winkelschritten wird das Gitter beim Drehen neu belegt
const WING_DELAY = 0.1, WING_TURN = 0.4;

// Formation des F1
const FORM_DELAY = 0.7, RELEASE = 0.5, CAPTURE = 0.9, EMIT_END = 1.1, LIVE = 2.4;
const MAX_TARGETS = 2200, V_ATTRACT = 420, FLOW_TRAIL = 70, APPROACH_TRAIL = 28, GLYPH_TRAIL = 26;
// Farbcodes 0–7: Geschwindigkeitsstufen, 8: kurz vor dem Ziel, 9: F1, 10: F1 schneller
const COLORS = [...FLOW_STEPS, "#f2775f", "#e0261f", "#ff8f7f"];

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Rechenkern der Strömung (Lattice-Boltzmann, D2Q9) als Web Worker; übernommen aus design/title/build_airflow_lbm.py
const SOLVER = `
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


let resets = 0, paused = false, warm = 0, timer = 0;
// Rechnet in Stücken von höchstens 12 ms und lässt dazwischen Luft, damit der Rechner nicht dauerhaft voll läuft
function loop() {
  timer = 0;
  if (paused) return;
  const t0 = performance.now();
  let n = 0;
  do { step(); n++; } while (performance.now() - t0 < 12);
  // Wächter: sollte die Rechnung auseinanderlaufen, neu aufsetzen statt NaN zu liefern
  if (!Number.isFinite(ux[(GH >> 1) * GW + GW - 2]) || !Number.isFinite(rho[(GH >> 2) * GW + GW - 20])) { init(); resets++; }
  warm += n;
  const a = ux.slice(), b = uy.slice();
  postMessage({ ux: a, uy: b, steps: n, warm }, [a.buffer, b.buffer]);
  timer = setTimeout(loop, 4);
}
onmessage = (e) => {
  const m = e.data;
  if (m.type === "init") {
    ({ GW, GH, TAU, U0 } = m); N = GW * GH; solid = m.solid;
    f = new Float32Array(9 * N); f2 = new Float32Array(9 * N);
    ux = new Float32Array(N); uy = new Float32Array(N); rho = new Float32Array(N);
    buildDest(); init();
    loop();
  } else if (m.type === "u0") U0 = m.value;
  else if (m.type === "solid") {
    // Neue Form (gedrehtes Flügelblatt): frei gewordene Zellen mit ruhender Luft füllen, Richtungen neu verknüpfen
    const next = m.solid;
    for (let k = 0; k < N; k++) {
      if (solid[k] && !next[k]) { equilibrium(f, k, 1, 0, 0); equilibrium(f2, k, 1, 0, 0); }
      if (next[k]) { ux[k] = 0; uy[k] = 0; }
    }
    solid = next;
    buildDest();
  }
  else if (m.type === "pause") { paused = true; if (timer) { clearTimeout(timer); timer = 0; } }
  else if (m.type === "resume") { if (paused) { paused = false; if (!timer) loop(); } }
};
`;

export function createAirflow(o: AirflowOptions): Airflow {
  const ctx = o.canvas.getContext("2d")!;
  let destroyed = false;
  let rafId = 0;
  let worker: Worker | null = null;

  // ---------- Strömungsfeld (laufend vom Worker) ----------
  const solid = new Uint8Array(NCELL);
  const LUX = new Float32Array(NCELL).fill(LU_IDLE), LUY = new Float32Array(NCELL);
  let latticeU = LU_IDLE, fieldSteps = 0, sentU = LU_IDLE;

  let gridWingAngle = 0;
  /** Karosserie, Räder und Flügelblatt (um den Drehpunkt gedreht) aufs Gitter rastern */
  function rasterize(wingAngle: number) {
    const c = document.createElement("canvas");
    c.width = GW; c.height = GH;
    const x = c.getContext("2d")!;
    x.setTransform(GSCALE, 0, 0, GSCALE, CAR_X0, CAR_Y0);
    x.fill(new Path2D(CAR_PATHS.body));
    // Endplatte aussparen, dann Räder und die beiden Flügelblätter als feste Körper
    x.globalCompositeOperation = "destination-out";
    x.fill(new Path2D(ENDPLATE_PATH));
    x.globalCompositeOperation = "source-over";
    for (const [cx, cy] of WHEELS) { x.beginPath(); x.arc(cx, cy, R, 0, 2 * Math.PI); x.fill(); }
    x.fill(new Path2D(WING_MAIN_PATH));
    x.translate(WING_PIVOT.x, WING_PIVOT.y);
    x.rotate((wingAngle * Math.PI) / 180);
    x.translate(-WING_PIVOT.x, -WING_PIVOT.y);
    x.fill(new Path2D(WING_PATH));
    const a = x.getImageData(0, 0, GW, GH).data;
    for (let i = 0; i < NCELL; i++) solid[i] = a[i * 4 + 3] > 100 ? 1 : 0;
    gridWingAngle = wingAngle;
  }
  /** Flügelwinkel ins Gitter übernehmen, sobald er sich um einen ganzen Schritt geändert hat */
  function updateWingGrid(angle: number) {
    const q = Math.round(angle / WING_GRID_STEP) * WING_GRID_STEP;
    if (!worker || q === gridWingAngle) return;
    rasterize(q);
    worker.postMessage({ type: "solid", solid: solid.slice() });
  }

  function startSolver(onReady: () => void) {
    rasterize(0);
    const url = URL.createObjectURL(new Blob([SOLVER], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    let ready = false;
    worker.onmessage = (e: MessageEvent<{ ux: Float32Array; uy: Float32Array; warm: number }>) => {
      LUX.set(e.data.ux); LUY.set(e.data.uy); fieldSteps = e.data.warm;
      // Erst wenn die Luft einmal am Wagen vorbeigeströmt ist, gilt das Feld als ausgebildet
      if (!ready && fieldSteps > CAR_LEN / LU_IDLE) { ready = true; onReady(); }
    };
    worker.postMessage({ type: "init", GW, GH, TAU, U0: LU_IDLE, solid: solid.slice() });
  }
  function stopSolver() { worker?.terminate(); worker = null; }

  /** Geschwindigkeit relativ zur Anströmung (= 1) im Wagen-Koordinatensystem, bilinear aus dem Gitter */
  function flowAt(ux: number, uy: number, out: Sample): Sample {
    const gx = CAR_X0 + ux * GSCALE, gy = CAR_Y0 + uy * GSCALE;
    if (gy >= GH - 1) { out.u = 1; out.v = 0; out.solid = true; return out; } // Fahrbahn
    if (gx < 0 || gx >= GW - 1 || gy < 0) { out.u = 1; out.v = 0; out.solid = false; return out; }
    const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * GW + i;
    if (solid[k] && solid[k + 1] && solid[k + GW] && solid[k + GW + 1]) { out.solid = true; return out; }
    out.solid = false;
    const b = (A: Float32Array) => (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + GW] * (1 - fx) + A[k + GW + 1] * fx) * fy;
    out.u = b(LUX) / latticeU; out.v = b(LUY) / latticeU;
    return out;
  }

  let wingOpen = 0; // 0 geschlossen, 1 offen

  // ---------- Bühne ----------
  let W = 0, H = 0, ox = 0, oy = 0, s = 1;
  function layout() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = o.stage.getBoundingClientRect(), c = o.svg.getBoundingClientRect();
    W = r.width; H = r.height;
    o.canvas.width = Math.round(W * dpr); o.canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    s = c.width / CAR_W; ox = c.left - r.left; oy = c.top - r.top;
  }

  let particles: Particle[] = [], smoke: Smoke[] = [];
  let offset = 0, vCar = 0, wheelAngle = 0, launchT: number | null = null, hover = 0, hoverTarget = 0;
  let born = performance.now();
  const tmp: Sample = { u: 0, v: 0, solid: false };
  const stageTopUnits = () => -oy / s;

  function spawn(anywhere: boolean): Particle {
    // Drei Viertel der Linien starten an festen Höhen im Band um den Wagen (Rauchrechen)
    const top = stageTopUnits(), bottom = GROUND - 2, band = Math.max(top, -70);
    const rake = Math.random() < 0.75;
    const yU = rake
      ? band + ((Math.floor(Math.random() * N_RAKE) + 0.5) / N_RAKE) * (bottom - band) + (Math.random() - 0.5) * 0.8
      : top + Math.random() * (bottom - top);
    let x = 0;
    const y = oy + yU * s;
    for (let k = 0; k < 20; k++) {
      x = anywhere ? Math.random() * W : -2 - Math.random() * W * 0.25;
      if (!flowAt((x - ox - offset) / s, yU, tmp).solid) break;
    }
    const p: Particle = {
      x, y, hx: new Float32Array(MAX_TRAIL), hy: new Float32Array(MAX_TRAIL), hq: new Uint8Array(MAX_TRAIL),
      head: 0, count: 1, slow: 0,
    };
    p.hx.fill(x); p.hy.fill(y); p.hq.fill(4);
    return p;
  }
  function resetParticles() {
    const n = Math.round(Math.min(800, Math.max(220, (W * H) / 520)));
    particles = Array.from({ length: n }, () => spawn(true));
  }

  /** Geschwindigkeit der Luft in der Welt (px/s) und Farbstufe */
  function sampleAir(px: number, py: number, uRel: number) {
    const ux = (px - ox - offset) / s, uy = (py - oy) / s;
    flowAt(ux, uy, tmp);
    if (tmp.solid) return null;
    const q = Math.hypot(tmp.u, tmp.v);
    const step = q < 0.25 ? 0 : q < 0.5 ? 1 : q < 0.75 ? 2 : q < 0.92 ? 3 : q < 1.08 ? 4 : q < 1.25 ? 5 : q < 1.45 ? 6 : 7;
    const vy = Math.max(-1.2, Math.min(1.2, tmp.v)); // keine senkrechten „Haare“ bei voller Fahrt
    return { vx: tmp.u * uRel * s - vCar, vy: vy * uRel * s, step, q };
  }

  /** Bei reduzierter Bewegung: einmalig ruhige, eingefärbte Stromlinien */
  function drawStatic() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter"; ctx.lineWidth = 1;
    const top = stageTopUnits();
    for (let k = 0; k < 70; k++) {
      let x = 0, y = oy + (top + ((k + 0.5) / 70) * (GROUND - 2 - top)) * s;
      for (let i = 0; i < 1600 && x < W; i++) {
        const a = sampleAir(x, y, U0);
        if (!a) break;
        const l = Math.hypot(a.vx, a.vy) || 1, nx = x + (a.vx / l) * 2, ny = y + (a.vy / l) * 2;
        ctx.strokeStyle = FLOW_STEPS[a.step]; ctx.globalAlpha = 0.28;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
        x = nx; y = ny;
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }

  /** Fahrt: kurzer Schlupf, dann Beschleunigung nach links aus dem Bild */
  function carPos(t: number) {
    const dist = ox + CAR_W * s + 80;
    const u = Math.max(0, (t - T_GRIP) / (T_DRIVE - T_GRIP));
    return -dist * Math.pow(Math.min(u, 1.15), 2.6);
  }

  // ---------- Formation: die Stromlinien fließen in ein rotes „F1“ ----------
  let formT: number | null = null, finished = false, glyph: Glyph | null = null;
  let targets: Target[] = [], emitBudget = 0, emitted = 0, glyphDoneT: number | null = null, totalTargets = 0;
  let discardAlpha = 1;
  const fpaths: Path2D[] = [];

  /** Form von „F1“ im 2-px-Raster, dazu je Pixel die Strichrichtung aus waagerechtem und senkrechtem Lauf */
  function buildGlyph(): Glyph {
    const G = 2, gw = Math.ceil(W / G), gh = Math.ceil(H / G), n = gw * gh;
    const c = document.createElement("canvas");
    c.width = gw; c.height = gh;
    const x = c.getContext("2d")!;
    const font = (px: number) => `700 ${px}px ${o.fontFamily}`;
    x.font = font(100);
    const size = Math.min(gh * 0.9, (100 * (gw * 0.34)) / x.measureText("F1").width);
    x.font = font(size);
    // Mittig auf der Bühne (Versalhöhe ≈ 0,7 · Schriftgröße), höchstens bis knapp über den unteren Rand
    x.fillText("F1", (gw - x.measureText("F1").width) / 2, Math.min(gh - size * 0.08, gh / 2 + size * 0.35));
    const d = x.getImageData(0, 0, gw, gh).data, mask = new Uint8Array(n), pts: number[] = [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let i = 0; i < n; i++) {
      if (d[i * 4 + 3] <= 128) continue;
      mask[i] = 1; pts.push(i);
      const px = (i % gw) * G, py = Math.floor(i / gw) * G;
      minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
    const rh = new Uint16Array(n), rv = new Uint16Array(n);
    for (let j = 0; j < gh; j++) {
      let i = 0;
      while (i < gw) {
        if (!mask[j * gw + i]) { i++; continue; }
        let e = i;
        while (e < gw && mask[j * gw + e]) e++;
        for (let k = i; k < e; k++) rh[j * gw + k] = e - i;
        i = e;
      }
    }
    for (let i = 0; i < gw; i++) {
      let j = 0;
      while (j < gh) {
        if (!mask[j * gw + i]) { j++; continue; }
        let e = j;
        while (e < gh && mask[e * gw + i]) e++;
        for (let k = j; k < e; k++) rv[k * gw + i] = e - j;
        j = e;
      }
    }
    // Lange waagerechte Läufe strömen nach rechts, lange senkrechte nach oben, dazwischen schräg
    const dx = new Float32Array(n), dy = new Float32Array(n);
    for (const i of pts) {
      const a = rh[i] * rh[i], b = rv[i] * rv[i], l = Math.hypot(a, b) || 1;
      dx[i] = a / l; dy[i] = -b / l;
    }
    return { G, gw, gh, mask, pts, dx, dy, minX, maxX, minY, maxY };
  }
  function glyphIndex(g: Glyph, px: number, py: number) {
    const i = Math.floor(px / g.G), j = Math.floor(py / g.G);
    return i < 0 || j < 0 || i >= g.gw || j >= g.gh ? -1 : j * g.gw + i;
  }
  function resetTrail(p: Particle, code: number) { p.hx.fill(p.x); p.hy.fill(p.y); p.hq.fill(code); p.count = 1; }
  function randomInside(g: Glyph, p: Particle) {
    const i = g.pts[(Math.random() * g.pts.length) | 0];
    p.x = ((i % g.gw) + Math.random()) * g.G; p.y = (Math.floor(i / g.gw) + Math.random()) * g.G;
    resetTrail(p, 9); p.life = 0; p.maxLife = 1.5 + Math.random() * 1.5;
  }
  function makeResident(p: Particle) {
    p.state = "glyph"; p.speed = 12 + Math.random() * 16; p.life = 0; p.maxLife = 1.5 + Math.random() * 1.5;
    p.seed = Math.random() * 6.283;
  }
  /** Zielpunkt mit möglichst ähnlicher Höhe aus den noch freien wählen */
  function takeTarget(y: number): Target | null {
    if (!targets.length) return null;
    let best = 0, bd = Infinity;
    for (let k = 0; k < 12; k++) {
      const i = (Math.random() * targets.length) | 0, d = Math.abs(targets[i].y - y);
      if (d < bd) { bd = d; best = i; }
    }
    const t = targets[best];
    targets[best] = targets[targets.length - 1]; targets.pop();
    return t;
  }

  function startFormation() {
    formT = performance.now();
    const g = (glyph = buildGlyph());
    const stride = Math.max(1, g.pts.length / MAX_TARGETS);
    targets = [];
    for (let k = 0; k < g.pts.length && targets.length < MAX_TARGETS; k += stride) {
      const i = g.pts[Math.floor(k)];
      targets.push({ x: ((i % g.gw) + 0.5) * g.G, y: (Math.floor(i / g.gw) + 0.5) * g.G });
    }
    totalTargets = targets.length;
    // Vorhandene Linien links vom F1 nach Höhe mit Zielpunkten paaren; rechts davon strömen sie aus
    targets.sort((a, b) => a.y - b.y);
    const conv = particles.filter((p) => p.x < g.maxX + 40).sort((a, b) => a.y - b.y);
    const n = Math.min(conv.length, Math.floor(targets.length * 0.45));
    const used = new Uint8Array(targets.length);
    for (let k = 0; k < n; k++) {
      const idx = Math.floor(((k + 0.5) * targets.length) / n);
      conv[k].target = targets[idx]; used[idx] = 1;
    }
    targets = targets.filter((_, i) => !used[i]);
    for (const p of particles) p.state = p.target ? "approach" : "discard";
    emitBudget = targets.length; emitted = 0;
  }

  /** Nachschub: neue Stromlinie links vom F1 auf Höhe ihres Zielpunkts */
  function newApproacher(g: Glyph) {
    const t = takeTarget(g.minY + Math.random() * (g.maxY - g.minY));
    if (!t) return;
    const p = spawn(false);
    p.x = Math.random() * Math.max(40, g.minX - 120); p.y = t.y + (Math.random() - 0.5) * 60;
    resetTrail(p, 4); p.target = t; p.state = "approach";
    particles.push(p);
  }

  function updateFormation(now: number, dt: number, uRel: number) {
    for (let i = 0; i < COLORS.length * 2; i++) fpaths[i] = new Path2D();
    if (formT == null || !glyph) return;
    const g = glyph;
    const ft = (now - formT) / 1000;
    const m = smooth(ft / RELEASE); // 0: Strömung des Wagens, 1: ruhige Anströmung
    const w = smooth((ft - 0.15) / CAPTURE); // Zug in die Buchstaben
    discardAlpha = 1 - smooth(ft / 0.9);
    if (ft < EMIT_END && emitted < emitBudget) {
      const want = Math.min(emitBudget, Math.ceil((emitBudget * ft) / EMIT_END));
      while (emitted < want) { newApproacher(g); emitted++; }
    }
    let residents = 0;
    const free = U0 * s * 1.3;
    for (let idx = particles.length - 1; idx >= 0; idx--) {
      const p = particles[idx];
      let vx = 0, vy = 0, code = 4;
      if (p.state === "glyph") {
        residents++;
        const gi = glyphIndex(g, p.x, p.y);
        p.life = (p.life ?? 0) + dt;
        if (gi < 0 || !g.mask[gi] || p.life > (p.maxLife ?? 2)) { randomInside(g, p); continue; }
        const wob = Math.sin(ft * 2 + (p.seed ?? 0)) * 0.2, sp = p.speed ?? 20;
        vx = (g.dx[gi] - g.dy[gi] * wob) * sp; vy = (g.dy[gi] + g.dx[gi] * wob) * sp;
        code = sp > 22 ? 10 : 9;
      } else {
        // Grundströmung: vom Wagen gelöst in eine ruhige Anströmung nach rechts überblenden
        const a = sampleAir(p.x, p.y, uRel);
        const bx = (a ? a.vx : free) * (1 - m) + free * m, by = (a ? a.vy : 0) * (1 - m);
        code = a && m < 0.5 ? a.step : 4;
        if (p.state === "approach" && p.target) {
          const dx = p.target.x - p.x, dy = p.target.y - p.y, d = Math.hypot(dx, dy) || 1;
          const pull = Math.min(V_ATTRACT, d * 3.2);
          vx = bx * (1 - w) + (dx / d) * pull * w; vy = by * (1 - w) + (dy / d) * pull * w;
          if (d < 90 && w > 0.3) code = 8;
          if (d < 6 && w > 0.5) { p.x = p.target.x; p.y = p.target.y; makeResident(p); }
        } else {
          vx = bx; vy = by;
          if (p.x > W + 20 || discardAlpha <= 0) { particles.splice(idx, 1); continue; }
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
  }

  function drawFormation() {
    if (formT == null) return;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 5; // rotes Leuchten unter dem F1
    ctx.strokeStyle = COLORS[9]; ctx.globalAlpha = 0.13; ctx.stroke(fpaths[9]); ctx.stroke(fpaths[10]);
    ctx.lineWidth = 1.4;
    for (let c = 0; c < COLORS.length; c++) {
      ctx.strokeStyle = COLORS[c];
      ctx.globalAlpha = c >= 9 ? 0.9 : 0.38; ctx.stroke(fpaths[c]);
      ctx.globalAlpha = 0.6 * discardAlpha; ctx.stroke(fpaths[c + COLORS.length]);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }

  // ---------- Schleife ----------
  const paths = Array.from({ length: 16 }, () => new Path2D());
  let last = performance.now();

  function frame(now: number) {
    if (destroyed || document.hidden) return;
    const dt = Math.min(0.04, (now - last) / 1000); last = now;
    const t = (now - born) / 1000;
    hover += (hoverTarget - hover) * Math.min(1, dt * 6);

    let slip = 0;
    if (launchT != null) {
      const lt = (now - launchT) / 1000, next = carPos(lt);
      vCar = (offset - next) / Math.max(dt, 1e-3); offset = next;
      slip = 46 * Math.exp(-lt / 0.22); // Räder drehen durch
      o.drive.setAttribute("transform", `translate(${(offset / s).toFixed(2)},0)`);
      const squat = Math.min(1, slip / 30) * 0.7;
      o.body.setAttribute("transform", `rotate(${(-squat).toFixed(3)} ${WHEELS[1][0]} ${GROUND})`);
      wingOpen = smooth((lt - WING_DELAY) / WING_TURN);
      o.wing?.setAttribute("transform", `rotate(${(180 * wingOpen).toFixed(1)} ${WING_PIVOT.x} ${WING_PIVOT.y})`);
      updateWingGrid(180 * wingOpen); // das Flügelblatt dreht sich auch im Rechengitter
      if (formT == null && !finished && lt > FORM_DELAY) startFormation();
      if (-offset > ox + CAR_W * s + 60) { launchT = null; vCar = 0; }
    }
    wheelAngle -= ((vCar / (R * s) + slip) * dt * 180) / Math.PI;
    for (const el of o.spins) el.setAttribute("transform", `rotate(${wheelAngle.toFixed(1)})`);
    if (slip > 8) {
      for (let i = 0; i < 2; i++) smoke.push({
        x: ox + offset + (WHEELS[1][0] + (Math.random() - 0.3) * 30) * s, y: oy + (GROUND - 4) * s,
        vx: 30 + Math.random() * 60, vy: -10 - Math.random() * 25, life: 0, max: 0.5 + Math.random() * 0.4, r: 2 + Math.random() * 3,
      });
    }

    const uRel = U0 * (1 + 0.35 * hover) + vCar / s;
    const fast = Math.min(1, vCar / s / 900);
    // Beim Losfahren steigt die Anströmung auch in der Rechnung; ab der Formation wird nicht mehr gerechnet
    if (launchT != null && formT == null) latticeU = LU_IDLE + (LU_LAUNCH - LU_IDLE) * smooth((now - launchT) / 1000 / FORM_DELAY);
    if (worker && Math.abs(latticeU - sentU) > 0.002) { worker.postMessage({ type: "u0", value: latticeU }); sentU = latticeU; }
    if (worker && formT != null && (now - formT) / 1000 > RELEASE) stopSolver();

    // Stromlinien (RK2), Spuren nach Farbstufe und Alter gebündelt; während der Formation übernimmt updateFormation
    for (let i = 0; i < 16; i++) paths[i] = new Path2D();
    if (formT == null) {
      const trail = Math.round(70 + 26 * fast);
      for (let idx = 0; idx < particles.length; idx++) {
        const p = particles[idx];
        const a1 = sampleAir(p.x, p.y, uRel);
        if (!a1) { particles[idx] = spawn(false); continue; }
        const a2 = sampleAir(p.x + a1.vx * dt * 0.5, p.y + a1.vy * dt * 0.5, uRel) || a1;
        p.x += a2.vx * dt; p.y += a2.vy * dt;
        p.head = (p.head + 1) % MAX_TRAIL; p.hx[p.head] = p.x; p.hy[p.head] = p.y; p.hq[p.head] = a2.step;
        p.count = Math.min(MAX_TRAIL, p.count + 1);
        p.slow = a2.q < 0.05 ? p.slow + dt : 0;
        if (p.x > W + 20 || p.x < -W * 0.3 || p.y < -20 || p.y > H + 5 || p.slow > 1) { particles[idx] = spawn(false); continue; }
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
    }
    updateFormation(now, dt, uRel);

    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    const baseA = (0.62 + 0.15 * fast) * Math.min(1, t / 1.2);
    for (let b = 0; b < 16; b++) {
      ctx.strokeStyle = FLOW_STEPS[b % 8];
      ctx.globalAlpha = b < 8 ? baseA : baseA * 0.4;
      ctx.stroke(paths[b]);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    drawFormation();

    for (const m of smoke) {
      m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.r += 9 * dt;
      const al = 0.1 * (1 - m.life / m.max);
      if (al > 0) { ctx.fillStyle = `rgba(155,151,141,${al.toFixed(3)})`; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill(); }
    }
    smoke = smoke.filter((m) => m.life < m.max);
    rafId = requestAnimationFrame(frame);
  }

  function finish() {
    if (finished) return;
    finished = true;
    o.onDone();
  }

  // ---------- Start, Größe, Sichtbarkeit ----------
  const onResize = () => {
    if (formT != null) return; // während der Formation nicht neu aufbauen
    layout(); resetParticles();
    if (o.reducedMotion) drawStatic();
  };
  const onVisibility = () => {
    // Im Hintergrund-Tab pausiert auch die Strömungsrechnung
    worker?.postMessage({ type: document.hidden ? "pause" : "resume" });
    if (!document.hidden && !o.reducedMotion && !destroyed) {
      cancelAnimationFrame(rafId);
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  };
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);

  layout();
  resetParticles();
  // Die Strömung startet sofort und bildet sich in den ersten Sekunden aus (wie ein Windkanal, der anläuft).
  // Bei reduzierter Bewegung wird gewartet, bis das Feld ausgebildet ist, dann einmal gezeichnet und die Rechnung beendet.
  startSolver(() => {
    if (destroyed || !o.reducedMotion) return;
    drawStatic();
    stopSolver();
  });
  if (o.reducedMotion) drawStatic(); // sofort ruhige Linien, ersetzt, sobald das Feld ausgebildet ist
  else { born = last = performance.now(); rafId = requestAnimationFrame(frame); }

  return {
    launch() {
      if (o.reducedMotion || launchT != null || offset < 0 || finished) return;
      hoverTarget = 0;
      launchT = performance.now();
      o.onHint?.("Klicken zum Überspringen");
    },
    skip() {
      if (launchT != null || formT != null) finish();
    },
    setHover(on: boolean) { hoverTarget = on ? 1 : 0; },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      stopSolver();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
