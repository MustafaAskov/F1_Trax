import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeltaChart } from "@/components/charts/DeltaChart";
import { LapChart } from "@/components/charts/LapChart";
import { SpeedTrace } from "@/components/charts/SpeedTrace";
import { TrackMap } from "@/components/charts/TrackMap";
import { TyreStrip } from "@/components/charts/TyreStrip";
import { Masthead } from "@/components/Masthead";
import { BrakingTable, Fact, ResultsTable } from "@/components/tables";
import { comparisonPair, pairZones, stopsByDriver } from "@/lib/analysis";
import { onPaper, TYRE_COLOR_WORDS, TYRE_NAMES } from "@/lib/colors";
import { getIndex, getSessionData, getTelemetry } from "@/lib/data";
import { laptime, numberWord, sessionName, unit } from "@/lib/format";
import { brakingSummary, raceStory, strategyTitle, telemetryStory } from "@/lib/story";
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

const LABEL = "mb-2 border-t-2 border-ink pt-1.5 text-[11px] font-semibold tracking-[0.02em] text-muted uppercase";
const H2 = "mb-1 font-serif text-[21px] leading-tight font-bold text-balance";
const SUB = "mb-3 text-[13px] text-muted";
const SOURCE = "mt-2 text-[12px] text-muted";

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
        { label: "Alle Rennen", href: "/" },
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

  // Telemetrie-Vergleich: die zwei schnellsten Runden
  const pair = comparisonPair(meta.telemetry);
  const [telA, telB] = pair
    ? await Promise.all(pair.map((code) => getTelemetry(year, event, session, code)))
    : [null, null];
  const compare =
    telA && telB
      ? (() => {
          const pairs = pairZones(telA, telB);
          return { a: telA, b: telB, pairs, story: telemetryStory(data, telA, telB, pairs) };
        })()
      : null;

  const dnfs = results.filter((r) => r.status !== "Finished").length;

  return (
    <>
      {masthead}

      <div className="mt-6 grid grid-cols-12 gap-x-8">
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

      {compare && (
        <section className="mt-8 grid grid-cols-12 gap-x-8 border-t border-ink pt-6">
          <div className="col-span-12 lg:col-span-7">
            <div className={LABEL}>Telemetrie · schnellste Runde</div>
            <h2 className={H2}>{compare.story.title}</h2>
            <div className={SUB}>
              Geschwindigkeit {nameOf(compare.a.driver)} gegen {nameOf(compare.b.driver)} · graue Bänder: Bremszonen{" "}
              {nameOf(compare.a.driver)}
            </div>
            <SpeedTrace
              a={{ tel: compare.a, color: colorOf(compare.a.driver), name: nameOf(compare.a.driver) }}
              b={{ tel: compare.b, color: colorOf(compare.b.driver), name: nameOf(compare.b.driver) }}
              annotation={compare.story.annotation}
            />
            <DeltaChart
              a={{ tel: compare.a, name: nameOf(compare.a.driver) }}
              b={{ tel: compare.b, name: nameOf(compare.b.driver) }}
            />
            <div className={SOURCE}>
              {source} · Schnellste Runden: {compare.a.driver} Runde {compare.a.lap}, {compare.b.driver} Runde {compare.b.lap}
            </div>
          </div>

          <div className="col-span-12 mt-8 lg:col-span-5 lg:mt-0">
            <div className={LABEL}>Strecke</div>
            {compare.pairs.length > 0 ? (
              <>
                <h2 className={H2}>
                  {numberWord(compare.pairs.length, true)} Bremszonen auf{" "}
                  {unit((track?.lengthM ?? compare.a.distance.at(-1)!) / 1000, "km", 1)}
                </h2>
                <div className={SUB}>
                  {brakingSummary(compare.pairs, nameOf(compare.a.driver), nameOf(compare.b.driver))}
                  {compare.a.brakingZones.some((z) => z.placedByDistance) &&
                    " Für diese Runde fehlen Positionsdaten. Die Punkte auf der Karte sind über die Distanz geschätzt."}
                </div>
              </>
            ) : (
              <>
                <h2 className={H2}>{meta.circuit ?? "Streckenverlauf"}</h2>
                <div className={SUB}>Für diese Runden liegen keine auswertbaren Bremsdaten vor.</div>
              </>
            )}
            {track && <TrackMap track={track} zones={compare.a.brakingZones} />}
            {compare.pairs.length > 0 && (
              <BrakingTable pairs={compare.pairs} codeA={compare.a.driver} codeB={compare.b.driver} />
            )}
          </div>
        </section>
      )}

      <section className="mt-8 grid grid-cols-12 gap-x-8 border-t border-ink pt-6">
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
