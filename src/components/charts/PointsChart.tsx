import { INK, RULE } from "@/lib/colors";
import { de } from "@/lib/format";

import { DIRECT, linear, points, spreadLabels, TICK } from "./util";

type Series = { code: string; label: string; color: string; dashed: boolean; values: number[] };

type Props = {
  series: Series[];
  /** Beschriftung der x-Achse je Wochenende, z. B. Ortsnamen; gezeigt werden nur einige */
  rounds: string[];
  width?: number;
  height?: number;
};

/** Punkteverlauf über die Saison, kumuliert nach jedem Wochenende, direkt am Linienende beschriftet. */
export function PointsChart({ series, rounds, width = 860, height = 280 }: Props) {
  const ml = 40, mr = 120, mt = 12, mb = 30;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const n = Math.max(2, rounds.length);
  const maxPts = Math.max(10, ...series.flatMap((s) => s.values));
  const step = maxPts > 300 ? 100 : maxPts > 120 ? 50 : 20;
  const top = Math.ceil(maxPts / step) * step;
  const X = linear(1, n, ml, ml + pw);
  const Y = linear(0, top, mt + ph, mt);
  const yTicks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const xTicks = [1, ...Array.from({ length: Math.floor((n - 1) / 5) }, (_, i) => (i + 1) * 5).filter((t) => n - t >= 2), n];

  const labels = spreadLabels(
    series.map((s) => ({ y: Y(s.values.at(-1) ?? 0) + 4, text: `${s.label} ${de(s.values.at(-1) ?? 0)}`, color: s.color, code: s.code })),
    14,
  );

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" role="img" aria-label="Punkteverlauf der Saison">
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={ml} x2={ml + pw} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? INK : RULE} />
          <text x={ml - 8} y={Y(v) + 4} textAnchor="end" className={TICK}>{de(v)}</text>
        </g>
      ))}
      {xTicks.map((r) => (
        <text key={r} x={X(r)} y={height - 10} textAnchor="middle" className={TICK}>
          {r === 1 ? "Rennen 1" : r}
        </text>
      ))}
      {[...series].reverse().map((s) => (
        <polyline
          key={s.code}
          points={points(s.values.map((_, i) => X(i + 1)), s.values.map(Y))}
          fill="none"
          stroke={s.color}
          strokeWidth={2}
          strokeDasharray={s.dashed ? "5 3" : undefined}
          strokeLinejoin="round"
        />
      ))}
      {labels.map((l) => (
        <text key={l.code} x={ml + pw + 6} y={l.y} className={DIRECT} style={{ fill: l.color }}>{l.text}</text>
      ))}
    </svg>
  );
}
