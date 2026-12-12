import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PointsChart } from "@/components/charts/PointsChart";
import { Masthead } from "@/components/Masthead";
import { driverHref, seasonSections } from "@/components/seasonNav";
import { H2, LABEL, SOURCE, SUB } from "@/components/typography";
import { onPaper } from "@/lib/colors";
import { de } from "@/lib/format";
import { getSeason, getSeasonYears } from "@/lib/season";

export async function generateStaticParams() {
  return (await getSeasonYears()).map((year) => ({ year }));
}

export async function generateMetadata({ params }: PageProps<"/[year]/fahrer">): Promise<Metadata> {
  const { year } = await params;
  return { title: `Fahrerwertung ${year}` };
}

const TH = "border-b border-ink pb-2 text-[12px] font-semibold text-muted";
const TD = "border-b border-rule py-2 align-baseline";

export default async function DriversPage({ params }: PageProps<"/[year]/fahrer">) {
  const { year } = await params;
  if (!(await getSeasonYears()).includes(year)) notFound();
  const season = await getSeason(year);
  if (season.drivers.length === 0) notFound();
  const n = season.weekends.filter((w) => w.race).length;
  const hasSprints = season.weekends.some((w) => w.sprint);
  const [first, second] = season.drivers;

  // Punkteverlauf der ersten sechs, zweiter Fahrer eines Teams gestrichelt
  const seen = new Set<string | null>();
  const series = season.drivers.slice(0, 6).map((d) => {
    const dashed = seen.has(d.team);
    seen.add(d.team);
    return { code: d.code, label: d.lastName ?? d.code, color: onPaper(d.teamColor), dashed, values: d.progression };
  });

  return (
    <>
      <Masthead right={`Saison ${year}`} sections={seasonSections(year, "fahrer")} />
      <section className="mt-6">
        <div className={LABEL}>{season.complete ? `Fahrerwertung, Endstand nach ${n} Rennen` : `Fahrerwertung nach ${n} Rennen`}</div>
        <h1 className="font-serif text-[32px] leading-[1.1] font-bold text-balance sm:text-[40px]">
          {first.lastName} {season.complete ? "beendet die Saison" : "führt"} mit {de(first.points)} Punkten
          {second ? `, ${de(first.points - second.points)} vor ${second.lastName}` : ""}
        </h1>

        <div className="mt-6 grid grid-cols-12 gap-y-8 md:gap-x-8">
          <div className="col-span-12 lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-[14px] tabular-nums">
                <thead>
                  <tr>
                    <th className={`${TH} pr-2 text-right`}>Pos.</th>
                    <th className={`${TH} px-2 text-left`}>Fahrer</th>
                    <th className={`${TH} px-2 text-right`}>Siege</th>
                    <th className={`${TH} px-2 text-right`}>Podien</th>
                    {hasSprints && <th className={`${TH} px-2 text-right`}>Sprintsiege</th>}
                    <th className={`${TH} px-2 text-right`}>Ausfälle</th>
                    <th className={`${TH} pl-2 text-right`}>Punkte</th>
                  </tr>
                </thead>
                <tbody>
                  {season.drivers.map((d, i) => (
                    <tr key={d.code}>
                      <td className={`${TD} pr-2 text-right text-muted`}>{i + 1}</td>
                      <td className={`${TD} px-2`}>
                        <span className="mr-2 inline-block h-3.5 w-1 align-[-2px]" style={{ background: onPaper(d.teamColor) }} />
                        <Link href={driverHref(year, d.code)} className="font-semibold hover:underline">
                          {d.firstName} {d.lastName}
                        </Link>
                        <span className="ml-2 text-[12px] text-muted">{d.team}</span>
                      </td>
                      <td className={`${TD} px-2 text-right`}>{d.wins || "–"}</td>
                      <td className={`${TD} px-2 text-right`}>{d.podiums || "–"}</td>
                      {hasSprints && <td className={`${TD} px-2 text-right`}>{d.sprintWins || "–"}</td>}
                      <td className={`${TD} px-2 text-right`}>{d.dnfs || "–"}</td>
                      <td className={`${TD} pl-2 text-right font-semibold`}>{de(d.points)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={SOURCE}>
              Quelle: OpenF1 · Punkte aus {hasSprints ? "Rennen und Sprints" : "Rennen"}, offizielle Werte · Ausfälle: als
              „nicht im Ziel“ gewertete Rennen
            </p>
          </div>
          <div className="col-span-12 lg:col-span-5">
            <h2 className={H2}>Punkteverlauf der ersten sechs</h2>
            <div className={SUB}>Punkte nach jedem Rennwochenende · gestrichelt: zweiter Fahrer eines Teams</div>
            <PointsChart series={series} rounds={season.weekends.map((w) => w.location ?? w.eventName)} width={560} height={320} />
          </div>
        </div>
      </section>
    </>
  );
}
