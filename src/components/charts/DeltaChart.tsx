import { timeDelta } from "@/lib/analysis";
import { INK, RULE } from "@/lib/colors";
import { de, NBSP } from "@/lib/format";
import type { Telemetry } from "@/lib/types";

import { DIRECT, linear, NOTE_MUTED, points, TICK } from "./util";

type Props = {
  a: { tel: Telemetry; name: string };
  b: { tel: Telemetry; name: string };
  width?: number;
  height?: number;
};

/** Zeitabstand A zu B über die Runde. Oberhalb der Nulllinie liegt A vorn. */
export function DeltaChart({ a, b, width = 740, height = 130 }: Props) {
  const ml = 48, mr = 92, mt = 18, mb = 30;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const { d, dt } = timeDelta(a.tel, b.tel);
  const peak = Math.max(...dt.map(Math.abs));
  const lim = Math.max(0.2, Math.ceil(peak * 10 + 1) / 10);
  const step = lim > 0.6 ? 0.4 : 0.2;
  const ticks: number[] = [];
  for (let v = -Math.floor(lim / step) * step; v <= lim + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);

  const X = linear(0, d.at(-1)!, ml, ml + pw);
  const Y = linear(-lim, lim, mt, mt + ph); // negativ (A vorn) liegt oben
  const end = dt.at(-1)!;
  const leader = end <= 0 ? a.tel.driver : b.tel.driver;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" role="img" aria-label={`Zeitabstand ${a.name} zu ${b.name}`}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={ml} x2={ml + pw} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? INK : RULE} />
          <text x={ml - 8} y={Y(v) + 4} textAnchor="end" className={TICK}>{v === 0 ? "±0" : de(Math.abs(v), 1)}</text>
        </g>
      ))}
      <text x={ml - 8} y={mt - 6} textAnchor="end" className={TICK}>s</text>
      <polyline points={points(d.map(X), dt.map(Y))} fill="none" stroke={INK} strokeWidth={1.75} strokeLinejoin="round" />
      <text x={ml + 8} y={Y(-lim) - 4} className={NOTE_MUTED}>{a.name} vorn</text>
      <text x={ml + 8} y={Y(lim) + 14} className={NOTE_MUTED}>{b.name} vorn</text>
      <text x={ml + pw + 6} y={Y(end) + 4} className={DIRECT}>{leader} +{de(Math.abs(end), 3)}{NBSP}s</text>
    </svg>
  );
}
