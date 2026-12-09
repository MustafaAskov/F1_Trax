// Kennzahlen, die aus den exportierten Daten abgeleitet werden.
// Alles hier ist rein rechnerisch, damit Texte und Grafiken nichts behaupten,
// was die Daten nicht hergeben.

import type { BrakingZone, Lap, PitStop, Result, Telemetry } from "./types";

export type LeadChange = { lap: number; driver: string };

/** Wer führt nach welcher Runde. Erster Eintrag: Führender nach Runde 1. */
export function leaders(laps: Lap[]): LeadChange[] {
  const firsts = laps.filter((l) => l.position === 1).sort((a, b) => a.lap - b.lap);
  const out: LeadChange[] = [];
  for (const l of firsts) {
    if (out.length === 0 || out[out.length - 1].driver !== l.driver) out.push({ lap: l.lap, driver: l.driver });
  }
  return out;
}

export function stopsByDriver(pits: PitStop[]): Map<string, PitStop[]> {
  const map = new Map<string, PitStop[]>();
  for (const p of pits) map.set(p.driver, [...(map.get(p.driver) ?? []), p]);
  for (const list of map.values()) list.sort((a, b) => (a.lap ?? 0) - (b.lap ?? 0));
  return map;
}

export type Stint = { compound: string | null; from: number; to: number };

export function stints(laps: Lap[], driver: string): Stint[] {
  const out: Stint[] = [];
  for (const l of laps.filter((x) => x.driver === driver).sort((a, b) => a.lap - b.lap)) {
    const last = out[out.length - 1];
    if (!last || last.compound !== l.compound || l.pitOut) out.push({ compound: l.compound, from: l.lap, to: l.lap });
    else last.to = l.lap;
  }
  return out;
}

export function lapOf(laps: Lap[], driver: string, lap: number): Lap | undefined {
  return laps.find((l) => l.driver === driver && l.lap === lap);
}

/** Sektorvorteil von A gegenüber B in ms (positiv = A schneller). */
export function sectorGains(a: Lap | undefined, b: Lap | undefined): (number | null)[] {
  const keys = ["s1Ms", "s2Ms", "s3Ms"] as const;
  return keys.map((k) => (a?.[k] != null && b?.[k] != null ? (b[k] as number) - (a[k] as number) : null));
}

/** Höchster Abstand, bei dem zwei Bremszonen noch als dieselbe Kurve gelten. */
export const MAX_PAIR_DISTANCE_M = 80;

export type ZonePair = {
  index: number;
  a: BrakingZone;
  /** null: B hat an dieser Stelle keine erkannte Bremszone */
  b: BrakingZone | null;
  laterM: number | null;
  uncertaintyM: number;
};

export type MatchedPair = ZonePair & { b: BrakingZone; laterM: number };

/**
 * Ordnet jeder Bremszone von A die nächstgelegene von B zu, aber nur innerhalb
 * von MAX_PAIR_DISTANCE_M. Sonst würde eine fehlende Zone bei B (kurzes Antippen
 * zwischen zwei Messpunkten) mit der nächsten Kurve verglichen. laterM > 0: B bremst später.
 */
export function pairZones(a: Telemetry, b: Telemetry): ZonePair[] {
  return a.brakingZones.map((za, i) => {
    const zb = b.brakingZones.reduce<BrakingZone | null>(
      (best, z) => (best == null || Math.abs(z.startM - za.startM) < Math.abs(best.startM - za.startM) ? z : best),
      null,
    );
    const matched = zb != null && Math.abs(zb.startM - za.startM) <= MAX_PAIR_DISTANCE_M ? zb : null;
    return {
      index: i + 1,
      a: za,
      b: matched,
      laterM: matched ? matched.startM - za.startM : null,
      uncertaintyM: Math.max(za.uncertaintyM, matched?.uncertaintyM ?? 0),
    };
  });
}

export function matched(pairs: ZonePair[]): MatchedPair[] {
  return pairs.filter((p): p is MatchedPair => p.b != null && p.laterM != null);
}

/** Paare, bei denen der Unterschied größer ist als die Messgenauigkeit. */
export function clearDifferences(pairs: ZonePair[]): MatchedPair[] {
  return matched(pairs).filter((p) => Math.abs(p.laterM) > p.uncertaintyM);
}

/**
 * Zeitabstand A minus B über die Runde (negativ = A vorn).
 * Die verstrichene Zeit wird aus dem Tempo aufsummiert und dann auf die echte
 * Rundenzeit skaliert, damit das Ende exakt dem Unterschied der Rundenzeiten entspricht.
 */
export function timeDelta(a: Telemetry, b: Telemetry, samples = 600): { d: number[]; dt: number[] } {
  const elapsed = (t: Telemetry) => {
    const dist = t.distance;
    const secs = [0];
    for (let i = 1; i < dist.length; i++) {
      const v = Math.max(((t.speed[i] + t.speed[i - 1]) / 2) / 3.6, 1);
      secs.push(secs[i - 1] + (dist[i] - dist[i - 1]) / v);
    }
    const total = secs[secs.length - 1];
    const len = dist[dist.length - 1];
    return { rel: dist.map((x) => x / len), t: secs.map((s) => (s / total) * (t.lapTimeMs / 1000)) };
  };
  const ea = elapsed(a);
  const eb = elapsed(b);
  const d: number[] = [];
  const dt: number[] = [];
  for (let i = 0; i < samples; i++) {
    const r = i / (samples - 1);
    d.push(r * a.distance[a.distance.length - 1]);
    dt.push(interp(r, ea.rel, ea.t) - interp(r, eb.rel, eb.t));
  }
  return { d, dt };
}

export function interp(x: number, xs: number[], ys: number[]): number {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const f = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + f * (ys[hi] - ys[lo]);
}

/** Die zwei schnellsten Runden zweier verschiedener Fahrer, für den Telemetrie-Vergleich. */
export function comparisonPair(telemetry: Record<string, { lapTimeMs: number }>): [string, string] | null {
  const codes = Object.entries(telemetry)
    .sort((x, y) => x[1].lapTimeMs - y[1].lapTimeMs)
    .map(([code]) => code);
  return codes.length >= 2 ? [codes[0], codes[1]] : null;
}

export function finishers(results: Result[]): Result[] {
  return results.filter((r) => r.position != null);
}
