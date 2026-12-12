import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PointsChart } from "@/components/charts/PointsChart";
import { PositionChart } from "@/components/charts/PositionChart";
import { Masthead } from "@/components/Masthead";
import { driverHref, seasonSections } from "@/components/seasonNav";
import { Fact } from "@/components/tables";
import { H2, LABEL, SOURCE, SUB } from "@/components/typography";
import { onPaper } from "@/lib/colors";
import { de, numberWord, signed } from "@/lib/format";
import { duelFor, getSeason, getSeasonYears } from "@/lib/season";

export async function generateStaticParams() {
  const out: { year: string; driver: string }[] = [];
  for (const year of await getSeasonYears()) {
    for (const d of (await getSeason(year)).drivers) out.push({ year, driver: d.code.toLowerCase() });
  }
  return out;
}

async function load(year: string, driver: string) {
  if (!(await getSeasonYears()).includes(year) || !/^[a-z0-9]{1,4}$/.test(driver)) return null;
  const season = await getSeason(year);
  const idx = season.drivers.findIndex((d) => d.code.toLowerCase() === driver);
  return idx < 0 ? null : { season, d: season.drivers[idx], pos: idx + 1 };
}

export async function generateMetadata({ params }: PageProps<"/[year]/fahrer/[driver]">): Promise<Metadata> {
  const { year, driver } = await params;
  const x = await load(year, driver);
  return x ? { title: `${x.d.firstName ?? ""} ${x.d.lastName ?? x.d.code}, Saison ${year}`.trim() } : {};
}

const TH = "border-b border-ink pb-2 text-[12px] font-semibold text-muted";
const TD = "border-b border-rule py-2 align-baseline";
const plural = (n: number, one: string, many: string, capital = false) => `${numberWord(n, capital)} ${n === 1 ? one : many}`;
/** „einmal“, „zweimal“ … „15-mal“ */
const times = (n: number) => (n === 1 ? "einmal" : /^\d+$/.test(numberWord(n)) ? `${n}-mal` : `${numberWord(n)}mal`);

export default async function DriverPage({ params }: PageProps<"/[year]/fahrer/[driver]">) {
  const { year, driver } = await params;
  const x = await load(year, driver);
  if (!x) notFound();
  const { season, d, pos } = x;
  const color = onPaper(d.teamColor);
  const name = d.lastName ?? d.code;
  const races = d.weekends.filter((w) => w.race);
  const duel = duelFor(season, d.code);
  const mate = duel ? season.drivers.find((m) => m.code === duel.mate) : undefined;
  const hasSprints = season.weekends.some((w) => w.sprint);

  // Text aus den Daten, geschlechtsneutral
  const results = [
    d.wins > 0 ? plural(d.wins, "Sieg", "Siege") : null,
    d.podiums > 0 ? plural(d.podiums, "Podestplatz", "Podestplätze") : null,
    d.sprintWins > 0 ? plural(d.sprintWins, "Sprintsieg", "Sprintsiege") : null,
  ].filter(Boolean);
  const dek =
    `Platz ${pos} der Fahrerwertung mit ${de(d.points)} ${d.points === 1 ? "Punkt" : "Punkten"}` +
    (results.length ? `, ${results.join(", ")}.` : ".") +
    (d.bestFinish != null && d.wins === 0 ? ` Bestes Rennergebnis: Platz ${d.bestFinish}.` : "") +
    (d.dnfs > 0 ? ` ${plural(d.dnfs, "Ausfall", "Ausfälle", true)} in ${races.length} Rennen.` : "");

  const progression = [
    { code: d.code, label: name, color, dashed: false, values: d.progression },
    ...(mate ? [{ code: mate.code, label: mate.lastName ?? mate.code, color, dashed: true, values: mate.progression }] : []),
  ];

  return (
    <>
      <Masthead right={`Saison ${year}`} sections={seasonSections(year, "fahrer", true)} />
      <section className="mt-6 grid grid-cols-12 gap-y-8 md:gap-x-8">
        <article className="col-span-12 lg:col-span-8">
          <div className={LABEL}>Fahrer · {d.team}</div>
          <h1 className="font-serif text-[36px] leading-[1.08] font-bold tracking-[-0.015em] sm:text-[44px]">
            <span className="mr-3 inline-block h-[0.8em] w-1.5 align-[-0.05em]" style={{ background: color }} />
            {d.firstName} {d.lastName}
          </h1>
          <p className="mt-3 mb-5 max-w-[680px] font-serif text-[19px] leading-[1.45] text-ink-soft">{dek}</p>

          <h2 className={H2}>Startplatz und Ziel in jedem Rennen</h2>
          <div className={SUB}>Offener Kreis: Startplatz · Punkt: Zielplatz · Kreuz: nicht im Ziel</div>
          <PositionChart weekends={d.weekends} rounds={season.weekends.length} color={color} />
          <div className={SOURCE}>Quelle: OpenF1 · Rennen ohne Sprints</div>
        </article>

        <aside className="col-span-12 lg:col-span-4 lg:border-l lg:border-rule lg:pl-8">
          <div className={LABEL}>Saison in Zahlen</div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <Fact value={de(d.points)} label={`Punkte, Platz ${pos}`} />
            <Fact value={String(d.wins)} label={d.wins === 1 ? "Sieg" : "Siege"} />
            <Fact value={String(d.podiums)} label="Podestplätze" />
            <Fact value={String(d.dnfs)} label={d.dnfs === 1 ? "Ausfall" : "Ausfälle"} />
          </div>

          {duel && mate && (
            <>
              <div className={`${LABEL} mt-8`}>Teamduell</div>
              <h2 className={H2}>
                {duel.ahead > duel.behind ? `${name} liegt vorn` : duel.ahead < duel.behind ? `${mate.lastName} liegt vorn` : "Unentschieden"},{" "}
                {duel.ahead}:{duel.behind}
              </h2>
              <p className="font-serif text-[16px] leading-[1.55]">
                In {duel.shared} Rennen kamen beide ins Ziel. {name} war {times(duel.ahead)} vor{" "}
                <Link href={driverHref(year, mate.code)} className="underline">{mate.lastName}</Link>.
              </p>
              <div className="mt-4">
                <PointsChart series={progression} rounds={season.weekends.map((w) => w.location ?? w.eventName)} width={420} height={220} />
              </div>
              <div className={SOURCE}>Punkte nach jedem Wochenende · gestrichelt: {mate.lastName}</div>
            </>
          )}
        </aside>
      </section>

      <section className="mt-8 border-t border-ink pt-6">
        <div className={LABEL}>Alle Ergebnisse</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[14px] tabular-nums">
            <thead>
              <tr>
                <th className={`${TH} pr-2 text-right`}>Nr.</th>
                <th className={`${TH} px-2 text-left`}>Grand Prix</th>
                <th className={`${TH} px-2 text-right`}>Start</th>
                <th className={`${TH} px-2 text-right`}>Ziel</th>
                <th className={`${TH} px-2 text-right`}>+/−</th>
                {hasSprints && <th className={`${TH} px-2 text-right`}>Sprint</th>}
                <th className={`${TH} pl-2 text-right`}>Punkte</th>
              </tr>
            </thead>
            <tbody>
              {d.weekends.map((w) => {
                const r = w.race, change = r?.grid && r.position ? r.grid - r.position : null;
                const total = (r?.points ?? 0) + (w.sprint?.points ?? 0);
                return (
                  <tr key={w.round}>
                    <td className={`${TD} pr-2 text-right text-muted`}>{w.round}</td>
                    <td className={`${TD} px-2`}>
                      {w.racePath ? <Link href={`/${w.racePath}`} className="font-semibold hover:underline">{w.eventName}</Link> : w.eventName}
                      {w.team !== d.team && w.team && <span className="ml-2 text-[12px] text-muted">für {w.team}</span>}
                    </td>
                    <td className={`${TD} px-2 text-right text-muted`}>{r?.grid || "–"}</td>
                    <td className={`${TD} px-2 text-right font-semibold`}>{r ? (r.position ?? r.status) : "–"}</td>
                    <td className={`${TD} px-2 text-right ${change == null ? "" : change > 0 ? "text-up" : change < 0 ? "text-down" : "text-muted"}`}>
                      {change == null ? "–" : change === 0 ? "±0" : signed(change, "").trim()}
                    </td>
                    {hasSprints && <td className={`${TD} px-2 text-right`}>{w.sprint ? (w.sprint.position ?? w.sprint.status) : "–"}</td>}
                    <td className={`${TD} pl-2 text-right`}>{total ? de(total) : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={SOURCE}>Quelle: OpenF1 · Punkte je Wochenende aus Rennen und Sprint, offizielle Werte</p>
      </section>
    </>
  );
}
