// Überschriften und Texte im Stil einer Zeitungsseite, berechnet aus den Daten.
// Jede Aussage hier lässt sich auf eine Zahl in den exportierten Dateien zurückführen.

import {
  clearDifferences,
  lapOf,
  leaders,
  matched,
  type MatchedPair,
  sectorGains,
  stopsByDriver,
  type ZonePair,
} from "./analysis";
import { laptime, listing, NBSP, numberWord, seconds, shortEventName, unit } from "./format";
import type { Result, SessionData, Telemetry } from "./types";

function name(r: Result | undefined, fallback = "?"): string {
  return r?.lastName ?? r?.code ?? fallback;
}

export type Story = {
  headline: string;
  dek: string;
  lapChartTitle: string;
  paragraphs: string[];
  leadChanges: number;
  lastLeadChange: { lap: number; driver: string } | null;
};

export function raceStory({ meta, results, laps, pits }: SessionData): Story {
  const byCode = new Map(results.map((r) => [r.code, r]));
  const winner = results[0];
  const second = results[1];
  const third = results[2];
  // Ort statt Rennname: "Italian Grand Prix" ergäbe sonst "gewinnt in Italian"
  const place = meta.location ?? shortEventName(meta.eventName);
  const total = meta.totalLaps ?? 0;

  const lead = leaders(laps);
  const changes = Math.max(lead.length - 1, 0);
  const last = changes > 0 ? lead[lead.length - 1] : null;

  // Überschrift
  let headline: string;
  if (last && last.driver === winner.code && total - last.lap <= 3) {
    headline = `${name(winner)} holt sich die Führung in Runde ${last.lap} und gewinnt in ${place}`;
  } else if (changes === 0 && winner.grid === 1) {
    headline = `${name(winner)} gewinnt in ${place} von der Pole Position, ohne die Führung abzugeben`;
  } else if (winner.grid && winner.grid > 1) {
    headline = `${name(winner)} gewinnt in ${place} vom ${winner.grid}.${NBSP}Startplatz`;
  } else {
    headline = `${name(winner)} gewinnt in ${place}`;
  }

  const gap = typeof second?.gapToLeader === "number" ? seconds(second.gapToLeader) : null;
  let dek: string;
  if (winner.grid) {
    const start = winner.grid === 1 ? "Von der Pole Position" : `Vom ${winner.grid}.${NBSP}Startplatz`;
    dek = `${start} zum Sieg` + (gap ? `, am Ende mit ${gap} Vorsprung auf ${name(second)}.` : ".");
  } else {
    dek = second ? `Platz zwei geht an ${name(second)}${gap ? ` mit ${gap} Rückstand` : ""}.` : "";
  }
  if (third?.position === 3) dek += ` Platz drei geht an ${name(third)}.`;

  // Positionsverlauf
  let lapChartTitle: string;
  if (lead.length === 0) lapChartTitle = "Positionsverlauf der ersten fünf";
  else if (changes === 0) lapChartTitle = `${name(byCode.get(lead[0].driver))} führt das ganze Rennen an`;
  else lapChartTitle = `${numberWord(changes, true)} Führungswechsel, der letzte in Runde ${last!.lap} von ${total}`;

  // Fließtext
  const paragraphs: string[] = [];
  const stops = stopsByDriver(pits);
  if (lead.length > 0) {
    const first = byCode.get(lead[0].driver);
    if (lead.length > 1) {
      const until = lead[1].lap - 1;
      const pittedThen = (stops.get(lead[0].driver) ?? []).some((p) => p.lap === until || p.lap === lead[1].lap);
      const back = lapOf(laps, lead[0].driver, lead[1].lap)?.position;
      let s = `${name(first)} führte bis Runde ${until}`;
      if (pittedThen) s = `${name(first)} führte bis zum Boxenstopp in Runde ${until}`;
      if (pittedThen && back && back > 1) s += ` und fiel danach auf Platz ${back} zurück`;
      s += ".";
      const middle = [...new Set(lead.slice(1, -1).map((l) => l.driver))]
        .filter((c) => c !== lead[0].driver && c !== winner.code)
        .map((c) => name(byCode.get(c)));
      if (middle.length > 0) s += ` Danach wechselte die Führung zwischen ${listing(middle)}.`;
      paragraphs.push(s);
    } else {
      paragraphs.push(`${name(first)} lag von der ersten bis zur letzten Runde vorn.`);
    }
  }

  const winnerStops = stops.get(winner.code) ?? [];
  let p2 = "";
  if (winnerStops.length > 0) {
    const lapsText = listing(winnerStops.map((p) => String(p.lap)));
    p2 += `${name(winner)} kam ${winnerStops.length === 1 ? "einmal" : `${numberWord(winnerStops.length)}mal`} an die Box (Runde ${lapsText}).`;
  }
  if (meta.fastestLap) {
    const who = byCode.get(meta.fastestLap.driver);
    p2 += ` Die schnellste Runde fuhr ${name(who)} in Runde ${meta.fastestLap.lap} mit ${laptime(meta.fastestLap.timeMs)}.`;
  }
  if (last && last.driver === winner.code) {
    const overtaken = lead[lead.length - 2];
    p2 += ` In Runde ${last.lap} übernahm ${name(winner)} die Führung von ${name(byCode.get(overtaken.driver))}.`;
  }
  if (p2) paragraphs.push(p2.trim());

  return { headline, dek, lapChartTitle, paragraphs, leadChanges: changes, lastLeadChange: last };
}

export type TelemetryStory = {
  title: string;
  annotation: MatchedPair | null;
  sectorNote: string | null;
};

export function telemetryStory(
  data: Pick<SessionData, "results" | "laps">,
  a: Telemetry,
  b: Telemetry,
  pairs: ZonePair[],
): TelemetryStory {
  const byCode = new Map(data.results.map((r) => [r.code, r]));
  const nameA = name(byCode.get(a.driver), a.driver);
  const nameB = name(byCode.get(b.driver), b.driver);
  const gains = sectorGains(lapOf(data.laps, a.driver, a.lap), lapOf(data.laps, b.driver, b.lap));

  let title = `Die schnellste Runde von ${nameA} ist ${seconds(b.lapTimeMs - a.lapTimeMs)} schneller als die von ${nameB}`;
  let sectorNote: string | null = null;
  if (gains.every((g) => g != null)) {
    const g = gains as number[];
    const best = g.indexOf(Math.max(...g));
    if (g.every((x) => x > 0)) {
      title = `${nameA} ist in allen drei Sektoren schneller als ${nameB}`;
    } else {
      title = `${nameA} holt ${seconds(g[best], 2)} im ${best + 1}.${NBSP}Sektor`;
      const lost = g.filter((x) => x < 0).reduce((s, x) => s + x, 0);
      const lostIn = g.map((x, i) => (x < 0 ? i + 1 : 0)).filter(Boolean);
      sectorNote =
        `In Sektor ${listing(lostIn.map(String))} ist ${nameB} zusammen ${seconds(-lost)} schneller, ` +
        `im ${best + 1}.${NBSP}Sektor holt ${nameA} ${seconds(g[best])}.`;
    }
  }

  const clear = clearDifferences(pairs).sort((x, y) => Math.abs(y.laterM) - Math.abs(x.laterM));
  return { title, annotation: clear[0] ?? null, sectorNote };
}

export function strategyTitle(results: Result[], stopCount: Map<string, number>): string {
  const top = results.slice(0, 10).filter((r) => r.position != null);
  if (top.length === 0) return "Reifenstrategie";
  const counts = top.map((r) => stopCount.get(r.code) ?? 0);
  if (counts.every((c) => c === 0)) return "Keine Boxenstopps in den Daten";
  const ones = counts.filter((c) => c === 1).length;
  const allSame = counts.every((c) => c === counts[0]);
  const n = numberWord(top.length);
  if (allSame) return `Alle der ersten ${n} kamen ${counts[0] === 1 ? "einmal" : `${numberWord(counts[0])}mal`} an die Box`;
  if (ones > 0) return `${numberWord(ones, true)} der ersten ${n} kamen mit einem Stopp aus`;
  return `Keiner der ersten ${n} kam mit einem Stopp aus`;
}

export function brakingSummary(pairs: ZonePair[], nameA: string, nameB: string): string {
  const both = matched(pairs);
  const later = both.filter((p) => p.laterM > 0).length;
  const clear = clearDifferences(pairs);
  let s = `${nameB} bremst in ${numberWord(later)} von ${numberWord(both.length)} vergleichbaren Zonen später als ${nameA}.`;
  const missing = pairs.length - both.length;
  if (missing > 0) {
    s += ` In ${numberWord(missing)} ${missing === 1 ? "Zone" : "Zonen"} wurde bei ${nameB} keine Bremsung erkannt.`;
  }
  if (clear.length === 0) s += " Alle Unterschiede liegen innerhalb der Messgenauigkeit.";
  else if (clear.length === 1) s += ` Deutlich über der Messgenauigkeit liegt nur Zone ${clear[0].index} mit ${unit(Math.abs(clear[0].laterM), "m")}.`;
  else s += ` Deutlich über der Messgenauigkeit liegen die Zonen ${listing(clear.map((p) => String(p.index)))}.`;
  return s;
}
