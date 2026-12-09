"use client";

import { useMemo, useRef, useState } from "react";

import { DeltaChart } from "@/components/charts/DeltaChart";
import { sampleAt, SpeedTrace } from "@/components/charts/SpeedTrace";
import { TrackMap } from "@/components/charts/TrackMap";
import { BrakingTable } from "@/components/tables";
import { H2, LABEL, SOURCE, SUB } from "@/components/typography";
import { pairZones } from "@/lib/analysis";
import { INK } from "@/lib/colors";
import { laptime, NBSP, numberWord, unit } from "@/lib/format";
import { brakingSummary, telemetryStory } from "@/lib/story";
import type { SessionData, Telemetry, Track } from "@/lib/types";

export type DriverOption = { code: string; name: string; color: string; lapTimeMs: number };

type Props = {
  /** z. B. "2026/yas-marina/race", für das Nachladen aus /data */
  dataPath: string;
  /** Alle Fahrer mit Telemetrie, schnellste Runde zuerst */
  drivers: DriverOption[];
  initial: [Telemetry, Telemetry];
  /** Ergebnis und die Runden, zu denen Telemetrie existiert (für die Sektorzeiten) */
  storyData: Pick<SessionData, "results" | "laps">;
  track: Track | null;
  circuit: string | null;
  source: string;
  /** false: gleiche Darstellung wie bisher, ohne Auswahl und Cursor */
  interactive: boolean;
};

type Point = { x: number; y: number };

/** Kumulierte Länge entlang der Streckenkarte, um eine Distanz auf die Karte zu legen. */
function trackLengths(track: Track): number[] {
  const out = [0];
  for (let i = 1; i < track.x.length; i++) {
    out.push(out[i - 1] + Math.hypot(track.x[i] - track.x[i - 1], track.y[i] - track.y[i - 1]));
  }
  return out;
}

export function TelemetryExplorer({ dataPath, drivers, initial, storyData, track, circuit, source, interactive }: Props) {
  const [loaded, setLoaded] = useState<Record<string, Telemetry>>(() =>
    Object.fromEntries(initial.map((t) => [t.driver, t])),
  );
  const [selected, setSelected] = useState<[string, string]>([initial[0].driver, initial[1].driver]);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cursorM, setCursorM] = useState<number | null>(null);
  const request = useRef(0);

  const byCode = useMemo(() => new Map(drivers.map((d) => [d.code, d])), [drivers]);
  const lengths = useMemo(() => (track ? trackLengths(track) : null), [track]);

  async function choose(slot: 0 | 1, code: string) {
    const other = selected[slot === 0 ? 1 : 0];
    // Gleicher Fahrer auf beiden Seiten: die beiden tauschen
    const next: [string, string] =
      code === other ? [selected[1], selected[0]] : slot === 0 ? [code, other] : [other, code];
    const id = ++request.current;
    setError(null);
    const missing = next.find((c) => !loaded[c]);
    if (missing) {
      setLoading(missing);
      try {
        const res = await fetch(`/data/${dataPath}/telemetry/${missing}.json`);
        if (!res.ok) throw new Error(String(res.status));
        const tel = (await res.json()) as Telemetry;
        setLoaded((prev) => ({ ...prev, [missing]: tel }));
      } catch {
        if (id === request.current) {
          setError(`Die Telemetrie von ${byCode.get(missing)?.name ?? missing} ließ sich nicht laden.`);
          setLoading(null);
        }
        return;
      }
      if (id !== request.current) return; // inzwischen wurde etwas anderes gewählt
    }
    setLoading(null);
    setSelected(next);
  }

  // Die schnellere Runde ist immer A: Bremszonen, Texte und Vorzeichen beziehen sich auf sie
  const [fast, slow] = useMemo(() => {
    const [x, y] = selected.map((c) => loaded[c]);
    return x.lapTimeMs <= y.lapTimeMs ? [x, y] : [y, x];
  }, [selected, loaded]);
  const pairs = useMemo(() => pairZones(fast, slow), [fast, slow]);
  const story = useMemo(() => telemetryStory(storyData, fast, slow, pairs), [storyData, fast, slow, pairs]);

  const nameOf = (code: string) => byCode.get(code)?.name ?? code;
  const colorOf = (code: string) => byCode.get(code)?.color ?? INK;
  const a = { tel: fast, color: colorOf(fast.driver), name: nameOf(fast.driver) };
  // Teamkollegen haben dieselbe Farbe: der zweite wird gestrichelt, wie im Positionsverlauf
  const b = { tel: slow, color: colorOf(slow.driver), name: nameOf(slow.driver), dashed: colorOf(slow.driver) === a.color };
  const lapLen = fast.distance.at(-1)!;

  // Cursor auf der Karte: eigene Positionsdaten der Runde, sonst anteilig entlang der Kartenrunde
  const hasXY = fast.x.length === fast.distance.length;
  let mapCursor: Point | null = null;
  if (cursorM != null && track && lengths) {
    if (hasXY) {
      const { i } = sampleAt(fast, cursorM);
      mapCursor = { x: fast.x[i], y: fast.y[i] };
    } else {
      const target = (cursorM / lapLen) * lengths.at(-1)!;
      const j = Math.max(0, lengths.findIndex((l) => l >= target));
      mapCursor = { x: track.x[j], y: track.y[j] };
    }
  }

  const onMapHover = (p: Point | null) => {
    if (!p || !track || !lengths) return setCursorM(null);
    const [xs, ys] = hasXY ? [fast.x, fast.y] : [track.x, track.y];
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < xs.length; i++) {
      const d = (xs[i] - p.x) ** 2 + (ys[i] - p.y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    setCursorM(hasXY ? fast.distance[best] : (lengths[best] / lengths.at(-1)!) * lapLen);
  };

  const activeZone =
    cursorM == null ? null : pairs.find((p) => cursorM >= p.a.startM - fast.stepM && cursorM <= p.a.endM)?.index ?? null;

  const onCursor = interactive ? setCursorM : undefined;

  return (
    <section className="mt-8 grid grid-cols-12 gap-x-8 border-t border-ink pt-6">
      <div className="col-span-12 lg:col-span-7">
        <div className={LABEL}>Telemetrie · schnellste Runde</div>
        {interactive && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px]">
            <DriverSelect label="Erster Fahrer" value={selected[0]} drivers={drivers} onChange={(c) => choose(0, c)} />
            <span className="text-muted">gegen</span>
            <DriverSelect label="Zweiter Fahrer" value={selected[1]} drivers={drivers} onChange={(c) => choose(1, c)} />
            <span className="text-[13px] text-muted" aria-live="polite">
              {loading ? `Lade ${nameOf(loading)} …` : error}
            </span>
          </div>
        )}
        <h2 className={H2}>{story.title}</h2>
        <div className={SUB}>
          Geschwindigkeit {a.name} gegen {b.name} · graue Bänder: Bremszonen {a.name}
          {b.dashed && ` · ${b.name} gestrichelt`}
        </div>
        {interactive && <Readout cursorM={cursorM} drivers={[a, b]} />}
        <SpeedTrace a={a} b={b} annotation={story.annotation} cursorM={cursorM} onCursor={onCursor} />
        <DeltaChart a={a} b={b} cursorM={cursorM} onCursor={onCursor} />
        <div className={SOURCE}>
          {source} · Schnellste Runden: {fast.driver} Runde {fast.lap} ({laptime(fast.lapTimeMs)}), {slow.driver} Runde{" "}
          {slow.lap} ({laptime(slow.lapTimeMs)})
        </div>
      </div>

      <div className="col-span-12 mt-8 lg:col-span-5 lg:mt-0">
        <div className={LABEL}>Strecke</div>
        {pairs.length > 0 ? (
          <>
            <h2 className={H2}>
              {numberWord(pairs.length, true)} Bremszonen auf {unit((track?.lengthM ?? lapLen) / 1000, "km", 1)}
            </h2>
            <div className={SUB}>
              {brakingSummary(pairs, a.name, b.name)}
              {fast.brakingZones.some((z) => z.placedByDistance) &&
                " Für diese Runde fehlen Positionsdaten. Die Punkte auf der Karte sind über die Distanz geschätzt."}
            </div>
          </>
        ) : (
          <>
            <h2 className={H2}>{circuit ?? "Streckenverlauf"}</h2>
            <div className={SUB}>Für diese Runden liegen keine auswertbaren Bremsdaten vor.</div>
          </>
        )}
        {track && (
          <TrackMap
            track={track}
            zones={fast.brakingZones}
            cursor={mapCursor}
            activeZone={activeZone}
            onHover={interactive ? onMapHover : undefined}
          />
        )}
        {pairs.length > 0 && (
          <BrakingTable
            pairs={pairs}
            codeA={fast.driver}
            codeB={slow.driver}
            activeIndex={activeZone}
            onZone={interactive ? (p) => setCursorM(p ? p.a.startM : null) : undefined}
          />
        )}
      </div>
    </section>
  );
}

/** Messwerte an der Cursorstelle; ohne Cursor der Bedienhinweis. Feste Höhe, damit nichts springt. */
function Readout({ cursorM, drivers }: { cursorM: number | null; drivers: { tel: Telemetry; color: string; dashed?: boolean }[] }) {
  return (
    <div className="mb-1 flex min-h-[22px] flex-wrap items-baseline gap-x-5 text-[13px] tabular-nums" aria-live="off">
      {cursorM == null ? (
        <span className="text-muted">Maus, Finger oder Pfeiltasten über Diagramm, Karte oder Tabelle bewegen</span>
      ) : (
        <>
          <span className="text-muted">{unit(cursorM / 1000, "km", 2)} nach Start/Ziel</span>
          {drivers.map(({ tel, color, dashed }) => {
            const s = sampleAt(tel, cursorM);
            return (
              <span key={tel.driver}>
                <b className="font-semibold" style={{ color }}>{tel.driver}</b>{dashed && <span className="text-muted"> (gestrichelt)</span>} {unit(s.speed, "km/h")} · {s.gear}.{NBSP}Gang ·{" "}
                {s.brake ? <b className="font-semibold">Bremse</b> : `Gas ${unit(s.throttle, "%")}`}
              </span>
            );
          })}
        </>
      )}
    </div>
  );
}

function DriverSelect({
  label,
  value,
  drivers,
  onChange,
}: {
  label: string;
  value: string;
  drivers: DriverOption[];
  onChange: (code: string) => void;
}) {
  const color = drivers.find((d) => d.code === value)?.color;
  return (
    <label className="inline-flex items-center gap-2">
      <span className="inline-block h-4 w-1" style={{ background: color }} aria-hidden />
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border-b-2 border-ink bg-transparent py-0.5 pr-1 font-serif text-[17px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {drivers.map((d) => (
          <option key={d.code} value={d.code}>
            {d.name} · {laptime(d.lapTimeMs)}
          </option>
        ))}
      </select>
    </label>
  );
}
