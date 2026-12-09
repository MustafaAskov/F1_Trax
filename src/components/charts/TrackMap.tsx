import { useMemo, type PointerEvent } from "react";

import { HIGHLIGHT, INK, PAPER } from "@/lib/colors";
import type { BrakingZone, Track } from "@/lib/types";

import { DIRECT, points } from "./util";

type Point = { x: number; y: number };

type Props = {
  track: Track;
  zones: BrakingZone[];
  /** Cursor in Koordinaten der Daten (wie track.x / track.y) */
  cursor?: Point | null;
  /** Nummer der Zone, in der der Cursor steht (ab 1) */
  activeZone?: number | null;
  /** Wenn gesetzt, meldet die Karte die Mausposition in Koordinaten der Daten. */
  onHover?: (p: Point | null) => void;
  width?: number;
  height?: number;
};

/**
 * Projektion und Beschriftung der Karte. OpenF1 liefert keine Ausrichtung;
 * wir drehen die Strecke so, dass ihre längste Ausdehnung waagerecht liegt (Hauptachse).
 */
function layout(track: Track, zones: BrakingZone[], width: number, height: number) {
  const n = track.x.length;
  const cx = track.x.reduce((s, v) => s + v, 0) / n;
  const cy = track.y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = track.x[i] - cx, dy = track.y[i] - cy;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const cos = Math.cos(-angle), sin = Math.sin(-angle);
  const rotate = (x: number, y: number): [number, number] => {
    const dx = x - cx, dy = y - cy;
    return [dx * cos - dy * sin, -(dx * sin + dy * cos)]; // SVG zählt y nach unten
  };

  const raw = track.x.map((x, i) => rotate(x, track.y[i]));
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 34;
  const scale = Math.min((width - 2 * pad) / (maxX - minX), (height - 2 * pad) / (maxY - minY));
  const ox = width / 2 - ((minX + maxX) / 2) * scale;
  const oy = height / 2 - ((minY + maxY) / 2) * scale;
  const project = (x: number, y: number): [number, number] => {
    const [rx, ry] = rotate(x, y);
    return [rx * scale + ox, ry * scale + oy];
  };
  /** Umkehrung von project: Bildpunkt zurück in Koordinaten der Daten. */
  const unproject = (sx: number, sy: number): Point => {
    const u = (sx - ox) / scale, v = -(sy - oy) / scale;
    return { x: u * cos + v * sin + cx, y: -u * sin + v * cos + cy };
  };

  const pts = track.x.map((x, i) => project(x, track.y[i]));
  const zonePts = zones
    .filter((z): z is BrakingZone & { x: number; y: number } => z.x != null && z.y != null)
    .map((z) => project(z.x, z.y));

  // Nummern dort hinsetzen, wo sie am weitesten von Strecke und anderen Punkten entfernt sind
  const placed: [number, number][] = [];
  const labels = zonePts.map(([zx, zy], i) => {
    const obstacles = [...pts, ...zonePts.filter((_, j) => j !== i), ...placed];
    let best: [number, number] = [zx + 16, zy];
    let bestScore = -Infinity;
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * 2 * Math.PI;
      for (const r of [16, 22]) {
        const c: [number, number] = [zx + Math.cos(ang) * r, zy + Math.sin(ang) * r];
        if (c[0] < 10 || c[0] > width - 10 || c[1] < 12 || c[1] > height - 6) continue;
        let min = Infinity;
        for (const o of obstacles) min = Math.min(min, Math.hypot(o[0] - c[0], o[1] - c[1]));
        const score = min - (r - 16) * 0.2;
        if (score > bestScore) { bestScore = score; best = c; }
      }
    }
    placed.push(best);
    return best;
  });

  return { project, unproject, pts, zonePts, labels };
}

export function TrackMap({ track, zones, cursor = null, activeZone = null, onHover, width = 520, height = 230 }: Props) {
  // Die Beschriftungssuche ist teuer; sie hängt nicht vom Cursor ab
  const { project, unproject, pts, zonePts, labels } = useMemo(
    () => layout(track, zones, width, height),
    [track, zones, width, height],
  );

  const interactive = onHover != null;
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onHover?.(unproject(((e.clientX - r.left) / r.width) * width, ((e.clientY - r.top) / r.height) * height));
  };
  const c = cursor ? project(cursor.x, cursor.y) : null;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`block h-auto w-full ${interactive ? "cursor-crosshair touch-pan-y" : ""}`}
      role="img"
      aria-label="Streckenkarte mit Bremszonen"
      onPointerMove={interactive ? onMove : undefined}
      onPointerDown={interactive ? onMove : undefined}
      onPointerLeave={interactive ? (e) => e.pointerType === "mouse" && onHover(null) : undefined}
    >
      <polyline points={points(pts.map((p) => p[0]), pts.map((p) => p[1]))} fill="none" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <line x1={pts[0][0]} y1={pts[0][1] - 8} x2={pts[0][0]} y2={pts[0][1] + 8} stroke={INK} strokeWidth={2} />
      {zonePts.map(([x, y], i) => {
        const active = activeZone === i + 1;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={active ? 7 : 4.5} fill={HIGHLIGHT} stroke={PAPER} strokeWidth={active ? 2.5 : 1.5} />
            <text x={labels[i][0]} y={labels[i][1] + 4} textAnchor="middle" className={DIRECT}>{i + 1}</text>
          </g>
        );
      })}
      {c && (
        <circle cx={c[0]} cy={c[1]} r={6} fill={PAPER} stroke={INK} strokeWidth={3} pointerEvents="none" />
      )}
    </svg>
  );
}
