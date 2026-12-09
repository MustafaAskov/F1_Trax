import type { MatchedPair } from "@/lib/analysis";
import { BAND, INK, RULE } from "@/lib/colors";
import { de, unit } from "@/lib/format";
import type { Telemetry } from "@/lib/types";

import { DIRECT, linear, NOTE, NOTE_MUTED, points, spreadLabels, TICK } from "./util";

type Driver = { tel: Telemetry; color: string; name: string };

type Props = {
  a: Driver;
  b: Driver;
  annotation: MatchedPair | null;
  width?: number;
  height?: number;
};

/** Geschwindigkeit über die Runde für zwei Fahrer, Bremszonen von A als Bänder. */
export function SpeedTrace({ a, b, annotation, width = 740, height = 250 }: Props) {
  const ml = 48, mr = 56, mt = 16, mb = 34;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const dmax = Math.max(a.tel.distance.at(-1)!, b.tel.distance.at(-1)!);
  const vmax = 400; // Luft über 340 km/h für die zweizeilige Anmerkung
  const X = linear(0, dmax, ml, ml + pw);
  const Y = linear(50, vmax, mt + ph, mt);

  const labels = spreadLabels(
    [b, a].map((d) => ({ y: Y(d.tel.speed.at(-1)!) + 4, code: d.tel.driver, color: d.color })),
    14,
  );
  const kms = Array.from({ length: Math.floor(dmax / 1000) + 1 }, (_, i) => i * 1000);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" role="img" aria-label="Geschwindigkeit über die Runde">
      {a.tel.brakingZones.map((z) => (
        <rect key={z.startM} x={X(z.startM)} y={mt} width={X(z.endM) - X(z.startM)} height={ph} fill={BAND} />
      ))}
      {[100, 150, 200, 250, 300].map((v) => (
        <g key={v}>
          <line x1={ml} x2={ml + pw} y1={Y(v)} y2={Y(v)} stroke={RULE} />
          <text x={ml - 8} y={Y(v) + 4} textAnchor="end" className={TICK}>{v}</text>
        </g>
      ))}
      <text x={ml - 8} y={mt - 4} textAnchor="end" className={TICK}>km/h</text>
      {kms.map((d) => (
        <text key={d} x={X(d)} y={height - 12} textAnchor="middle" className={TICK}>
          {d === 0 ? "0" : de(d / 1000)}{d === kms.at(-1) ? " km" : ""}
        </text>
      ))}
      {[b, a].map((d) => (
        <polyline
          key={d.tel.driver}
          points={points(d.tel.distance.map(X), d.tel.speed.map(Y))}
          fill="none"
          stroke={d.color}
          strokeWidth={1.75}
          strokeLinejoin="round"
        />
      ))}
      {labels.map((l) => (
        <text key={l.code} x={ml + pw + 6} y={l.y} className={DIRECT} style={{ fill: l.color }}>{l.code}</text>
      ))}
      {annotation && (() => {
        const later = annotation.laterM > 0 ? b : a;
        const zone = later === b ? annotation.b : annotation.a;
        const x = X(zone.startM);
        // Anmerkung nach links setzen, wenn sie rechts aus dem Diagramm laufen würde
        const flip = x > ml + pw - 230;
        const tx = flip ? x - 6 : x + 6;
        const anchor = flip ? "end" : "start";
        return (
          <g>
            <line x1={x} x2={x} y1={Y(396)} y2={Y(zone.entryKmh)} stroke={INK} />
            <text x={tx} y={Y(396) + 8} textAnchor={anchor} className={NOTE}>
              Zone {annotation.index}: {later.name} bremst {unit(Math.abs(annotation.laterM), "m")} später
            </text>
            <text x={tx} y={Y(396) + 23} textAnchor={anchor} className={NOTE_MUTED}>
              Messgenauigkeit ±{unit(annotation.uncertaintyM, "m")}
            </text>
          </g>
        );
      })()}
    </svg>
  );
}
