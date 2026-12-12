import { INK } from "@/lib/colors";
import type { Track } from "@/lib/types";

import { points } from "./util";

/** Kleine Streckenkarte ohne Beschriftung, gedreht wie die große Karte (längste Ausdehnung waagerecht). */
export function MiniTrack({ track, size = 72, label }: { track: Track; size?: number; label: string }) {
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
  // Als Rundkurs schließen: Start und Ziel liegen in den Daten wenige Meter auseinander
  const rot = [...track.x, track.x[0]].map((x, i) => {
    const dx = x - cx, dy = (track.y[i] ?? track.y[0]) - cy;
    return [dx * cos - dy * sin, -(dx * sin + dy * cos)] as const;
  });
  const xs = rot.map((p) => p[0]), ys = rot.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = size * 1.6, h = size, pad = 4;
  const scale = Math.min((w - 2 * pad) / (maxX - minX), (h - 2 * pad) / (maxY - minY));
  const ox = w / 2 - ((minX + maxX) / 2) * scale, oy = h / 2 - ((minY + maxY) / 2) * scale;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block h-auto w-full" role="img" aria-label={label}>
      <polyline points={points(xs.map((x) => x * scale + ox), ys.map((y) => y * scale + oy))} fill="none" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
    </svg>
  );
}
