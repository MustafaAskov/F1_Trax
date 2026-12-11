// Stilisierte Luftströmung der Titelseite (CFD-Look), siehe design/title/PROMPT_AIRFLOW_CFD.md und
// PROMPT_AIRFLOW_F1.md. Läuft nur im Browser: Canvas 2D, ein Web Worker für das Strömungsfeld, eine
// requestAnimationFrame-Schleife für Wagen, Räder, Strömung und die Formation des roten „F1“.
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
type Vortex = { x: number; y: number; g: number; rc: number; age: number };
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
const F = { x0: -460, y0: -170, x1: CAR_W + 460, y1: GROUND, cell: 4, gw: 0, gh: 0 };
F.gw = Math.ceil((F.x1 - F.x0) / F.cell) + 1;
F.gh = Math.ceil((F.y1 - F.y0) / F.cell) + 1;
const SHED = [
  { x: CAR_W - 8, y: 30, s: 1 }, // Heckflügel
  { x: CAR_W + 2, y: GROUND - 26, s: -1 }, // Diffusor
];

// Fahrt
const T_DRIVE = 1.3;
const T_GRIP = 0.16;

// Heckflügel: Das obere Blatt dreht sich beim Losfahren um 180° (Prinzip „Macarena“-Flügel)
export const WING_PIVOT = { x: 785, y: 43 };
const WING_DELAY = 0.1, WING_TURN = 0.4;

// Formation des F1
const FORM_DELAY = 0.7, RELEASE = 0.5, CAPTURE = 0.9, EMIT_END = 1.1, LIVE = 2.4;
const MAX_TARGETS = 2200, V_ATTRACT = 420, FLOW_TRAIL = 70, APPROACH_TRAIL = 28, GLYPH_TRAIL = 26;
// Farbcodes 0–7: Geschwindigkeitsstufen, 8: kurz vor dem Ziel, 9: F1, 10: F1 schneller
const COLORS = [...FLOW_STEPS, "#f2775f", "#e0261f", "#ff8f7f"];

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Die Laplace-Gleichung für die Potentialströmung läuft in einem Web Worker, damit die Seite nicht stockt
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

export function createAirflow(o: AirflowOptions): Airflow {
  const ctx = o.canvas.getContext("2d")!;
  let destroyed = false;
  let rafId = 0;
  let worker: Worker | null = null;

  // ---------- Strömungsfeld ----------
  let U: Float32Array | null = null, V: Float32Array | null = null, SOLID: Uint8Array | null = null;

  function solveField(): Promise<void> {
    return new Promise((resolve) => {
      const W = F.gw, H = F.gh, n = W * H;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const x = c.getContext("2d")!;
      x.setTransform(1 / F.cell, 0, 0, 1 / F.cell, -F.x0 / F.cell, -F.y0 / F.cell);
      x.fill(new Path2D(CAR_PATHS.body));
      for (const [cx, cy] of WHEELS) { x.beginPath(); x.arc(cx, cy, R, 0, 2 * Math.PI); x.fill(); }
      const a = x.getImageData(0, 0, W, H).data;
      const solid = new Uint8Array(n);
      for (let i = 0; i < n; i++) solid[i] = a[i * 4 + 3] > 60 ? 1 : 0;
      SOLID = solid;
      const url = URL.createObjectURL(new Blob([SOLVER], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = (e: MessageEvent<{ U: Float32Array; V: Float32Array }>) => {
        U = e.data.U; V = e.data.V;
        worker?.terminate(); worker = null; URL.revokeObjectURL(url);
        resolve();
      };
      worker.postMessage({ W, H, cell: F.cell, solid: solid.slice() });
    });
  }

  /** Geschwindigkeit relativ zur Anströmung (= 1) im Wagen-Koordinatensystem, bilinear */
  function flowAt(ux: number, uy: number, out: Sample): Sample {
    const gx = (ux - F.x0) / F.cell, gy = (uy - F.y0) / F.cell;
    if (!U || !V || !SOLID || gx < 0 || gx >= F.gw - 1 || gy < 0 || gy >= F.gh - 1) {
      out.u = 1; out.v = 0; out.solid = gy >= F.gh - 1; return out;
    }
    const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * F.gw + i;
    if (SOLID[k] && SOLID[k + 1] && SOLID[k + F.gw] && SOLID[k + F.gw + 1]) { out.solid = true; return out; }
    out.solid = false;
    const b = (A: Float32Array) =>
      (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + F.gw] * (1 - fx) + A[k + F.gw + 1] * fx) * fy;
    out.u = b(U); out.v = b(V);
    return out;
  }

  // ---------- Wirbel im Nachlauf ----------
  let vortices: Vortex[] = [], shedDist = 0, shedSign = 1;
  let wingOpen = 0; // 0 geschlossen, 1 offen
  function updateVortices(dt: number, uRel: number) {
    shedDist += uRel * dt;
    if (shedDist > 34) {
      shedDist = 0;
      for (const [k, src] of SHED.entries()) {
        // Offener Heckflügel: weniger Widerstand, schwächere Wirbel an der Flügelkante
        const strength = k === 0 ? 1 - 0.6 * wingOpen : 1;
        vortices.push({ x: src.x, y: src.y + (Math.random() - 0.5) * 6, g: src.s * shedSign * 0.38 * strength, rc: 14, age: 0 });
      }
      shedSign *= -1;
    }
    for (const v of vortices) {
      v.age += dt; v.x += 0.75 * uRel * dt; v.y += Math.sin(v.age * 3 + v.x * 0.02) * 6 * dt;
      v.rc = 14 + v.age * 10; v.g *= Math.exp(-dt * 0.35);
    }
    vortices = vortices.filter((v) => v.x < F.x1 + 200 && Math.abs(v.g) > 0.02);
  }
  /** Zusätzliche Geschwindigkeit durch Wirbel und Nachlauf, relativ zur Anströmung */
  function wakeAt(ux: number, uy: number, out: Sample) {
    let du = 0, dv = 0;
    const behind = ux - (CAR_W - 30);
    if (behind > -60) {
      for (const v of vortices) {
        const dx = ux - v.x, dy = uy - v.y, r2 = dx * dx + dy * dy + v.rc * v.rc;
        if (r2 > 25000) continue;
        const k = (v.g * v.rc) / r2;
        du += -dy * k; dv += dx * k;
      }
      // Geschwindigkeitsdefizit hinter dem Heck, nach hinten abklingend
      if (behind > 0) du -= 0.45 * Math.exp(-behind / 380) * Math.exp(-(((uy - 110) / 70) ** 2));
    }
    out.u += du; out.v += dv;
  }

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
    wakeAt(ux, uy, tmp);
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
    updateVortices(dt, uRel);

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
    if (!document.hidden && !o.reducedMotion && !destroyed) {
      cancelAnimationFrame(rafId);
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  };
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);

  layout();
  solveField().then(() => {
    if (destroyed) return;
    resetParticles();
    if (o.reducedMotion) drawStatic();
    else { born = last = performance.now(); rafId = requestAnimationFrame(frame); }
  });

  return {
    launch() {
      if (o.reducedMotion || launchT != null || offset < 0 || finished) return;
      hoverTarget = 0;
      launchT = performance.now();
      o.onHint?.("Klicken zum Überspringen");
      // Falls das Strömungsfeld noch rechnet, läuft die Schleife noch nicht: dann sofort weiter
      if (!U) finish();
    },
    skip() {
      if (launchT != null || formT != null) finish();
    },
    setHover(on: boolean) { hoverTarget = on ? 1 : 0; },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      worker?.terminate();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
