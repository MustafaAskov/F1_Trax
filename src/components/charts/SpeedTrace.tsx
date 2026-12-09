import type { KeyboardEvent, PointerEvent } from "react";

import type { MatchedPair } from "@/lib/analysis";
import { BAND, INK, PAPER, RULE } from "@/lib/colors";
import { de, unit } from "@/lib/format";
import type { Telemetry } from "@/lib/types";

import { DIRECT, linear, NOTE, NOTE_MUTED, points, spreadLabels, TICK } from "./util";

type Driver = { tel: Telemetry; color: string; name: string; /** z. B. für Teamkollegen mit gleicher Farbe */ dashed?: boolean };

type Props = {
  a: Driver;
  b: Driver;
  annotation: MatchedPair | null;
  /** Position des Cursors in Metern ab Start/Ziel, null = kein Cursor */
  cursorM?: number | null;
  /** Wenn gesetzt, reagiert das Diagramm auf Maus, Touch und Pfeiltasten. */
  onCursor?: (m: number | null) => void;
  width?: number;
  height?: number;
};

/** Messwerte am nächsten Punkt des 10-m-Rasters. */
export function sampleAt(tel: Telemetry, m: number) {
  const i = Math.max(0, Math.min(tel.distance.length - 1, Math.round(m / tel.stepM)));
  return { i, speed: tel.speed[i], gear: tel.gear[i], throttle: tel.throttle[i], brake: tel.brake[i] > 0 };
}

const KEY_STEP_M = 50;

/** Geschwindigkeit über die Runde für zwei Fahrer, Bremszonen von A als Bänder. */
export function SpeedTrace({ a, b, annotation, cursorM = null, onCursor, width = 740, height = 250 }: Props) {
  const ml = 48, mr = 56, mt = 16, mb = 34;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const dmax = Math.max(a.tel.distance.at(-1)!, b.tel.distance.at(-1)!);
  const vmax = 400; // Luft über 340 km/h für Anmerkung und Messwerte
  const X = linear(0, dmax, ml, ml + pw);
  const Y = linear(50, vmax, mt + ph, mt);

  const labels = spreadLabels(
    [b, a].map((d) => ({ y: Y(d.tel.speed.at(-1)!) + 4, code: d.tel.driver, color: d.color })),
    14,
  );
  const kms = Array.from({ length: Math.floor(dmax / 1000) + 1 }, (_, i) => i * 1000);

  const interactive = onCursor != null;
  const toMeters = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * width;
    return Math.max(0, Math.min(dmax, ((sx - ml) / pw) * dmax));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const step = e.key === "ArrowRight" ? KEY_STEP_M : -KEY_STEP_M;
      onCursor?.(Math.max(0, Math.min(dmax, (cursorM ?? 0) + step)));
    } else if (e.key === "Escape") onCursor?.(null);
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`block h-auto w-full overflow-visible ${interactive ? "cursor-crosshair touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink" : ""}`}
      role="img"
      aria-label={
        interactive
          ? "Geschwindigkeit über die Runde. Mit Maus oder Pfeiltasten die Stelle auf der Strecke wählen."
          : "Geschwindigkeit über die Runde"
      }
      tabIndex={interactive ? 0 : undefined}
      onPointerMove={interactive ? (e) => onCursor(toMeters(e)) : undefined}
      onPointerDown={interactive ? (e) => onCursor(toMeters(e)) : undefined}
      onPointerLeave={interactive ? (e) => e.pointerType === "mouse" && onCursor(null) : undefined}
      onKeyDown={interactive ? onKey : undefined}
    >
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
          {d === 0 ? "0" : de(d / 1000)}{d === kms.at(-1) ? " km" : ""}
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
          strokeDasharray={d.dashed ? "5 3" : undefined}
        />
      ))}
      {labels.map((l) => (
        <text key={l.code} x={ml + pw + 6} y={l.y} className={DIRECT} style={{ fill: l.color }}>{l.code}</text>
      ))}
      {annotation && cursorM == null && (() => {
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
      {cursorM != null && (() => {
        // Die Messwerte stehen als Zeile über dem Diagramm, damit sie keine Kurve verdecken
        const x = X(cursorM);
        const rows = [a, b].map((d) => ({ d, s: sampleAt(d.tel, cursorM) }));
        return (
          <g pointerEvents="none">
            <line x1={x} x2={x} y1={mt} y2={mt + ph} stroke={INK} />
            {rows.map(({ d, s }) => (
              <circle key={d.tel.driver} cx={x} cy={Y(s.speed)} r={3.5} fill={PAPER} stroke={d.color} strokeWidth={2} />
            ))}
          </g>
        );
      })()}
    </svg>
  );
}
