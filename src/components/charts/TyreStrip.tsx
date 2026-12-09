import { stints } from "@/lib/analysis";
import { INK, MUTED, RULE, TYRES } from "@/lib/colors";
import type { Lap } from "@/lib/types";

import { linear, TICK } from "./util";

type Props = { laps: Lap[]; drivers: string[]; totalLaps: number; width?: number; row?: number };

/** Reifenstrategie: ein Balken pro Stint, Farbe nach Mischung. */
export function TyreStrip({ laps, drivers, totalLaps, width = 740, row = 22 }: Props) {
  const ml = 44, mr = 12, mt = 4;
  const height = mt + row * drivers.length + 26;
  const X = linear(1, totalLaps + 1, ml, width - mr);
  const ticks = [1, ...[15, 30, 45].filter((t) => totalLaps - t >= 6), totalLaps];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label="Reifenstrategie">
      {drivers.map((code, i) => {
        const y = mt + i * row;
        return (
          <g key={code}>
            <text x={ml - 8} y={y + row / 2 + 4} textAnchor="end" className={TICK} style={{ fill: INK }}>{code}</text>
            {stints(laps, code).map((s) => (
              <rect
                key={s.from}
                x={X(s.from) + 1}
                y={y + 5}
                width={Math.max(X(s.to + 1) - X(s.from) - 2, 1)}
                height={row - 10}
                fill={TYRES[s.compound ?? ""] ?? RULE}
                stroke={s.compound === "HARD" ? MUTED : undefined}
              />
            ))}
          </g>
        );
      })}
      {ticks.map((t) => (
        <text key={t} x={X(t)} y={height - 8} textAnchor="middle" className={TICK}>{t}</text>
      ))}
    </svg>
  );
}
