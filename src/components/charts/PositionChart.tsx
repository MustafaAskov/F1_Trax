import { MUTED, PAPER, RULE } from "@/lib/colors";
import type { DriverWeekend } from "@/lib/season";

import { linear, TICK } from "./util";

type Props = {
  weekends: DriverWeekend[];
  /** Zahl der Wochenenden der Saison, damit fehlende Rennen als Lücke sichtbar bleiben */
  rounds: number;
  color: string;
  width?: number;
  height?: number;
};

/**
 * Saisonbilanz eines Fahrers: je Rennen eine senkrechte Linie vom Startplatz (offener Kreis) zum Zielplatz
 * (gefüllter Punkt). Oben ist Platz eins. Ausfälle stehen als Kreuz unter der Achse.
 */
export function PositionChart({ weekends, rounds, color, width = 860, height = 260 }: Props) {
  const ml = 40, mr = 16, mt = 12, mb = 46;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const maxPos = Math.max(20, ...weekends.flatMap((w) => [w.race?.grid ?? 0, w.race?.position ?? 0]));
  const X = linear(0.5, rounds + 0.5, ml, ml + pw);
  const Y = linear(1, maxPos, mt, mt + ph);
  const yTicks = [1, 5, 10, 15, 20].filter((v) => v <= maxPos);
  const xTicks = [1, ...Array.from({ length: Math.floor((rounds - 1) / 5) }, (_, i) => (i + 1) * 5).filter((t) => rounds - t >= 2), rounds];
  const dnfY = mt + ph + 18;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" role="img" aria-label="Startplatz und Zielplatz in jedem Rennen">
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={ml} x2={ml + pw} y1={Y(v)} y2={Y(v)} stroke={RULE} />
          <text x={ml - 8} y={Y(v) + 4} textAnchor="end" className={TICK}>P{v}</text>
        </g>
      ))}
      {xTicks.map((r) => (
        <text key={r} x={X(r)} y={height - 6} textAnchor="middle" className={TICK}>{r === 1 ? "Rennen 1" : r}</text>
      ))}
      <text x={ml - 8} y={dnfY + 4} textAnchor="end" className={TICK}>Aus</text>
      {weekends.map((w) => {
        const r = w.race;
        if (!r) return null;
        const x = X(w.round);
        const grid = r.grid != null && r.grid > 0 ? r.grid : null;
        if (r.position == null) {
          // Ausfall: Startplatz als offener Kreis, Kreuz unten
          return (
            <g key={w.round}>
              <title>{`${w.eventName}: von Startplatz ${grid ?? "–"} ausgefallen (${r.status})`}</title>
              {grid && <circle cx={x} cy={Y(grid)} r={3.5} fill={PAPER} stroke={MUTED} strokeWidth={1.5} />}
              <path d={`M${x - 4},${dnfY - 4} L${x + 4},${dnfY + 4} M${x + 4},${dnfY - 4} L${x - 4},${dnfY + 4}`} stroke={MUTED} strokeWidth={1.75} />
            </g>
          );
        }
        return (
          <g key={w.round}>
            <title>{`${w.eventName}: Startplatz ${grid ?? "–"}, Ziel ${r.position}`}</title>
            {grid && <line x1={x} x2={x} y1={Y(grid)} y2={Y(r.position)} stroke={color} strokeWidth={2} opacity={0.55} />}
            {grid && <circle cx={x} cy={Y(grid)} r={3.5} fill={PAPER} stroke={color} strokeWidth={1.5} />}
            <circle cx={x} cy={Y(r.position)} r={4.5} fill={color} />
          </g>
        );
      })}
    </svg>
  );
}
