import { INK, PAPER, RULE } from "@/lib/colors";
import type { Lap } from "@/lib/types";

import { DIRECT, linear, NOTE, points, spreadLabels, TICK } from "./util";

type Props = {
  laps: Lap[];
  drivers: { code: string; color: string; dashed: boolean; emphasis: boolean }[];
  totalLaps: number;
  marker?: { lap: number; label: string } | null;
  width?: number;
  height?: number;
};

/** Positionsverlauf: eine Linie pro Fahrer, oben Platz eins, Kreise markieren Boxenstopps. */
export function LapChart({ laps, drivers, totalLaps, marker, width = 860, height = 260 }: Props) {
  const ml = 40, mr = 84, mt = 12, mb = 30;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const codes = new Set(drivers.map((d) => d.code));
  const maxPos = Math.max(2, ...laps.filter((l) => codes.has(l.driver) && l.position).map((l) => l.position!));
  const X = linear(1, totalLaps, ml, ml + pw);
  const Y = linear(1, maxPos, mt, mt + ph);

  const ticks = Array.from({ length: maxPos }, (_, i) => i + 1).filter((p) => p === 1 || p === maxPos || p % 2 === 0);
  const lapTicks = [1, ...Array.from({ length: Math.floor((totalLaps - 1) / 10) }, (_, i) => (i + 1) * 10).filter((t) => totalLaps - t >= 4), totalLaps];

  const series = drivers.map((d) => {
    const rows = laps.filter((l) => l.driver === d.code && l.position != null).sort((a, b) => a.lap - b.lap);
    return { ...d, rows };
  });
  const labels = spreadLabels(
    series
      .filter((s) => s.rows.length > 0)
      .map((s) => ({ y: Y(s.rows[s.rows.length - 1].position!) + 4, code: s.code, color: s.color, pos: s.rows[s.rows.length - 1].position!, emphasis: s.emphasis })),
    14,
  );

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" role="img" aria-label="Positionsverlauf">
      {ticks.map((p) => (
        <g key={p}>
          <line x1={ml} x2={ml + pw} y1={Y(p)} y2={Y(p)} stroke={RULE} />
          <text x={ml - 8} y={Y(p) + 4} textAnchor="end" className={TICK}>P{p}</text>
        </g>
      ))}
      {lapTicks.map((lap) => (
        <text key={lap} x={X(lap)} y={height - 10} textAnchor="middle" className={TICK}>
          {lap === 1 ? "Runde 1" : lap}
        </text>
      ))}
      {series.map((s) => (
        <g key={s.code}>
          <polyline
            points={points(s.rows.map((r) => X(r.lap)), s.rows.map((r) => Y(r.position!)))}
            fill="none"
            stroke={s.color}
            strokeWidth={s.emphasis ? 2.5 : 1.5}
            strokeLinejoin="round"
            strokeDasharray={s.dashed ? "5 3" : undefined}
          />
          {s.rows.filter((r) => r.pitIn).map((r) => (
            <circle key={r.lap} cx={X(r.lap)} cy={Y(r.position!)} r={3} fill={PAPER} stroke={s.color} strokeWidth={1.5} />
          ))}
        </g>
      ))}
      {labels.map((l) => (
        <text key={l.code} x={ml + pw + 8} y={l.y} className={DIRECT} style={{ fill: l.color }} fontWeight={l.emphasis ? 700 : 600}>
          {l.pos} {l.code}
        </text>
      ))}
      {marker && (
        <g>
          <line x1={X(marker.lap)} x2={X(marker.lap)} y1={mt} y2={mt + ph} stroke={INK} strokeDasharray="2 3" />
          <text x={X(marker.lap) - 6} y={mt + ph - 6} textAnchor="end" className={NOTE}>{marker.label}</text>
        </g>
      )}
    </svg>
  );
}
