import type { PointerEvent } from "react";

import { interp, timeDelta } from "@/lib/analysis";
import { INK, PAPER, RULE } from "@/lib/colors";
import { de, NBSP } from "@/lib/format";
import type { Telemetry } from "@/lib/types";

import { DIRECT, linear, NOTE, NOTE_MUTED, points, TICK } from "./util";

type Props = {
  a: { tel: Telemetry; name: string };
  b: { tel: Telemetry; name: string };
  cursorM?: number | null;
  onCursor?: (m: number | null) => void;
  width?: number;
  height?: number;
};

/** Zeitabstand A zu B über die Runde. Oberhalb der Nulllinie liegt A vorn. */
export function DeltaChart({ a, b, cursorM = null, onCursor, width = 740, height = 130 }: Props) {
  const ml = 48, mr = 92, mt = 18, mb = 30;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const { d, dt } = timeDelta(a.tel, b.tel);
  const peak = Math.max(...dt.map(Math.abs));
  const lim = Math.max(0.2, Math.ceil(peak * 10 + 1) / 10);
  const step = lim > 0.6 ? 0.4 : 0.2;
  const ticks: number[] = [];
  for (let v = -Math.floor(lim / step) * step; v <= lim + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);

  const dmax = d.at(-1)!;
  const X = linear(0, dmax, ml, ml + pw);
  const Y = linear(-lim, lim, mt, mt + ph); // negativ (A vorn) liegt oben
  const end = dt.at(-1)!;
  const leader = end <= 0 ? a.tel.driver : b.tel.driver;

  const interactive = onCursor != null;
  const toMeters = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * width;
    return Math.max(0, Math.min(dmax, ((sx - ml) / pw) * dmax));
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`block h-auto w-full overflow-visible ${interactive ? "cursor-crosshair touch-pan-y" : ""}`}
      role="img"
      aria-label={`Zeitabstand ${a.name} zu ${b.name}`}
      onPointerMove={interactive ? (e) => onCursor(toMeters(e)) : undefined}
      onPointerDown={interactive ? (e) => onCursor(toMeters(e)) : undefined}
      onPointerLeave={interactive ? (e) => e.pointerType === "mouse" && onCursor(null) : undefined}
    >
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
      {cursorM != null && (() => {
        const m = Math.min(cursorM, dmax);
        const v = interp(m, d, dt);
        const x = X(m);
        const label = `${v <= 0 ? a.tel.driver : b.tel.driver} +${de(Math.abs(v), 3)}${NBSP}s`;
        const flip = x > ml + pw - 110;
        // Wert auf der Seite der Nulllinie zeigen, auf der gerade Platz ist
        const ty = v <= 0 ? Y(v) + 18 : Y(v) - 8;
        return (
          <g pointerEvents="none">
            <line x1={x} x2={x} y1={mt} y2={mt + ph} stroke={INK} />
            <circle cx={x} cy={Y(v)} r={3.5} fill={PAPER} stroke={INK} strokeWidth={2} />
            <text
              x={flip ? x - 8 : x + 8}
              y={Math.max(mt + 10, Math.min(mt + ph - 2, ty))}
              textAnchor={flip ? "end" : "start"}
              className={`${NOTE} font-semibold tabular-nums`}
              paintOrder="stroke"
              stroke={PAPER}
              strokeWidth={4}
            >
              {label}
            </text>
          </g>
        );
      })()}
    </svg>
  );
}
