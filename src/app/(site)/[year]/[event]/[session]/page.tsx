import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LapChart } from "@/components/charts/LapChart";
import { TyreStrip } from "@/components/charts/TyreStrip";
import { Masthead } from "@/components/Masthead";
import { Fact, ResultsTable } from "@/components/tables";
import { type DriverOption, TelemetryExplorer } from "@/components/TelemetryExplorer";
import { H2, LABEL, SOURCE, SUB } from "@/components/typography";
import { comparisonPair, stopsByDriver } from "@/lib/analysis";
import { onPaper, TYRE_COLOR_WORDS, TYRE_NAMES } from "@/lib/colors";
import { getIndex, getSessionData, getTelemetry } from "@/lib/data";
import { laptime, sessionName } from "@/lib/format";
import { raceStory, strategyTitle } from "@/lib/story";
import type { Result } from "@/lib/types";

type Params = { year: string; event: string; session: string };

export async function generateStaticParams(): Promise<Params[]> {
  const index = await getIndex();
  return index.map((e) => {
    const [year, event, session] = e.path.split("/");
    return { year, event, session };
  });
}

export async function generateMetadata({ params }: PageProps<"/[year]/[event]/[session]">): Promise<Metadata> {
  const { year, event, session } = await params;
  const data = await getSessionData(year, event, session);
  if (!data) return {};
  return {
    title: `${data.meta.eventName} ${data.meta.year}, ${sessionName(data.meta.session)}`,
    description: data.meta.session === "Race" ? raceStory(data).headline : undefined,
  };
}

/** Seiten, auf denen Fahrerwahl und Cursor schon freigeschaltet sind. */
const INTERACTIVE = new Set(["2026/yas-marina/race"]);

export default async function SessionPage({ params }: PageProps<"/[year]/[event]/[session]">) {
  const { year, event, session } = await params;
  const data = await getSessionData(year, event, session);
  if (!data) notFound();

  const { meta, results, laps, pits, track } = data;
  const byCode = new Map(results.map((r) => [r.code, r]));
  const nameOf = (code: string) => byCode.get(code)?.lastName ?? code;
  const colorOf = (code: string) => onPaper(byCode.get(code)?.teamColor);
  const total = meta.totalLaps ?? Math.max(1, ...laps.map((l) => l.lap));
  const source = `Quelle: OpenF1 · ${meta.eventName} ${meta.year}, ${sessionName(meta.session)}`;

  // Vorheriges und nächstes Rennen derselben Art, nach Datum
  const index = (await getIndex())
    .filter((e) => e.session === meta.session)
    .sort((x, y) => (x.sessionDate ?? "").localeCompare(y.sessionDate ?? ""));
  const pos = index.findIndex((e) => e.path === `${year}/${event}/${session}`);
  const prev = pos > 0 ? index[pos - 1] : null;
  const next = pos >= 0 && pos < index.length - 1 ? index[pos + 1] : null;

  const masthead = (
    <Masthead
      right={`Saison ${meta.year}`}
      sections={[
        { label: meta.eventName, current: true },
        { label: sessionName(meta.session), current: true },
        { label: "Übersicht", href: `/${year}` },
        { label: "Alle Rennen", href: `/${year}/rennen` },
        ...(prev ? [{ label: `← ${prev.eventName}`, href: `/${prev.path}` }] : []),
        ...(next ? [{ label: `${next.eventName} →`, href: `/${next.path}` }] : []),
      ]}
    />
  );

  if (meta.session !== "Race" || results.length === 0 || results[0].position == null) {
    return (
      <>
        {masthead}
        <p className="mt-6 max-w-[680px] font-serif text-[19px]">
          Für diese Session gibt es noch keine Analyse.
          {results.length > 0 ? " Hier ist das Ergebnis." : " Es liegen keine Ergebnisse vor."}
        </p>
        {results.length > 0 && (
          <div className="mt-6 max-w-[480px]"><ResultsTable results={results} limit={results.length} /></div>
        )}
      </>
    );
  }

  const compounds = [...new Set(laps.map((l) => l.compound).filter((c): c is string => !!c && c in TYRE_NAMES))];
  const tyreLegend = ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"]
    .filter((c) => compounds.includes(c))
    .map((c) => `${TYRE_COLOR_WORDS[c]} ${TYRE_NAMES[c]}`)
    .join(", ");

  const story = raceStory(data);
  const stops = stopsByDriver(pits);
  const stopCount = new Map([...stops].map(([code, list]) => [code, list.length]));

  // Positionsverlauf: die ersten fünf im Ziel, zweiter Fahrer eines Teams gestrichelt
  const seenTeams = new Set<string | null>();
  const lapDrivers = results
    .filter((r) => r.position != null)
    .slice(0, 5)
    .map((r: Result) => {
      const dashed = seenTeams.has(r.team);
      seenTeams.add(r.team);
      return { code: r.code, color: colorOf(r.code), dashed, emphasis: r.position === 1 };
    });
  const marker =
    story.lastLeadChange && story.lastLeadChange.driver === results[0].code
      ? { lap: story.lastLeadChange.lap, label: `Runde ${story.lastLeadChange.lap}: ${nameOf(results[0].code)} übernimmt` }
      : null;

  // Telemetrie-Vergleich: zu Beginn die zwei schnellsten Runden
  const pair = comparisonPair(meta.telemetry);
  const [telA, telB] = pair
    ? await Promise.all(pair.map((code) => getTelemetry(year, event, session, code)))
    : [null, null];
  const telDrivers: DriverOption[] = Object.entries(meta.telemetry)
    .sort((x, y) => x[1].lapTimeMs - y[1].lapTimeMs)
    .map(([code, t]) => ({ code, name: nameOf(code), color: colorOf(code), lapTimeMs: t.lapTimeMs }));
  // Nur die Runden mit Telemetrie gehen an den Browser, nicht alle Rundenzeiten
  const telLaps = laps.filter((l) => meta.telemetry[l.driver]?.lap === l.lap);

  const dnfs = results.filter((r) => r.status !== "Finished").length;

  return (
    <>
      {masthead}

      <div className="mt-6 grid grid-cols-12 md:gap-x-8">
        <article className="col-span-12 lg:col-span-8">
          <h1 className="font-serif text-[44px] leading-[1.08] font-bold tracking-[-0.015em] text-balance">{story.headline}</h1>
          <p className="mt-3 mb-5 max-w-[680px] font-serif text-[19px] leading-[1.45] text-ink-soft">{story.dek}</p>

          <div className={LABEL}>Positionsverlauf</div>
          <h2 className={H2}>{story.lapChartTitle}</h2>
          <div className={SUB}>Position der ersten fünf im Ziel · offene Kreise: Boxenstopp</div>
          <LapChart laps={laps} drivers={lapDrivers} totalLaps={total} marker={marker} />
          <div className={SOURCE}>{source}</div>

          <div className="mt-5 columns-2 gap-8 font-serif text-[16px] leading-[1.55]">
            {story.paragraphs.map((p) => (
              <p key={p} className="mb-3 break-inside-avoid-column">{p}</p>
            ))}
          </div>
        </article>

        <aside className="col-span-12 mt-8 lg:col-span-4 lg:mt-0 lg:border-l lg:border-rule lg:pl-8">
          <div className={LABEL}>Ergebnis</div>
          <ResultsTable results={results} />
          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4">
            {meta.fastestLap && (
              <Fact
                value={laptime(meta.fastestLap.timeMs)}
                label={`Schnellste Runde, ${nameOf(meta.fastestLap.driver)}, Runde ${meta.fastestLap.lap}`}
              />
            )}
            <Fact value={String(pits.length)} label="Boxenstopps im Feld" />
            <Fact value={String(story.leadChanges)} label="Führungswechsel" />
            <Fact value={String(dnfs)} label={dnfs === 1 ? "Ausfall" : "Ausfälle"} />
          </div>
        </aside>
      </div>

      {telA && telB && (
        <TelemetryExplorer
          dataPath={`${year}/${event}/${session}`}
          drivers={telDrivers}
          initial={[telA, telB]}
          storyData={{ results, laps: telLaps }}
          track={track}
          circuit={meta.circuit ?? null}
          source={source}
          interactive={INTERACTIVE.has(`${year}/${event}/${session}`)}
        />
      )}

      <section className="mt-8 grid grid-cols-12 md:gap-x-8 border-t border-ink pt-6">
        <div className="col-span-12 lg:col-span-7">
          <div className={LABEL}>Strategie</div>
          <h2 className={H2}>{strategyTitle(results, stopCount)}</h2>
          <div className={SUB}>Reifen der ersten zehn{tyreLegend ? ` · ${tyreLegend}` : ""}</div>
          <TyreStrip laps={laps} drivers={results.slice(0, 10).map((r) => r.code)} totalLaps={total} />
        </div>
        <div className="col-span-12 mt-8 lg:col-span-5 lg:mt-0">
          <div className={LABEL}>So liest du diese Seite</div>
          <div className="space-y-3 font-serif text-[15px] leading-[1.55]">
            <p>
              <b>Bremspunkt:</b> Stelle, an der der Fahrer auf die Bremse tritt. Auf etwa ±5 bis ±15{" "}m genau,
              weil nur rund 3,7-mal pro Sekunde gemessen wird.
            </p>
            <p>
              <b>Zeitabstand:</b> Aufsummierter Unterschied zweier Runden über die Strecke. Steigt die Linie, holt der
              erstgenannte Fahrer auf.
            </p>
            <p>
              <b>Positionsverlauf:</b> Jede Linie ist ein Fahrer, oben ist Platz eins. Offene Kreise markieren
              Boxenstopps, gestrichelt ist jeweils der zweite Fahrer eines Teams.
            </p>
            <p>
              <b>Sektor:</b> Die Strecke ist für die Zeitnahme in drei Abschnitte geteilt. Sektorzeiten sind gemessen,
              nicht berechnet.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
