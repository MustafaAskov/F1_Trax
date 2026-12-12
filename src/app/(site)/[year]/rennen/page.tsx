import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Masthead } from "@/components/Masthead";
import { LABEL, SOURCE } from "@/components/typography";
import { getSeason, getSeasonYears } from "@/lib/season";

type Params = { year: string };

export async function generateStaticParams(): Promise<Params[]> {
  return (await getSeasonYears()).map((year) => ({ year }));
}

export async function generateMetadata({ params }: PageProps<"/[year]/rennen">): Promise<Metadata> {
  const { year } = await params;
  return { title: `Rennkalender ${year}` };
}

const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", timeZone: "UTC" });
const TH = "border-b border-ink pb-2 text-left text-[12px] font-semibold text-muted";
const TD = "border-b border-rule py-2 pr-4 align-baseline";

export default async function CalendarPage({ params }: PageProps<"/[year]/rennen">) {
  const { year } = await params;
  if (!(await getSeasonYears()).includes(year)) notFound();
  const season = await getSeason(year);
  const rows = season.calendar;
  const done = rows.filter((r) => r.status === "done").length;

  return (
    <>
      <Masthead
        right={`Saison ${year}`}
        sections={[
          { label: "Übersicht", href: `/${year}` },
          { label: "Rennen", current: true },
        ]}
      />
      <section className="mt-6">
        <div className={LABEL}>Rennkalender</div>
        <h1 className="mb-5 font-serif text-[36px] leading-[1.1] font-bold text-balance">
          {done} Rennen gefahren{season.complete ? ", die Saison ist beendet" : ""}
        </h1>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-[14px] tabular-nums">
            <thead>
              <tr>
                <th className={`${TH} pr-4`}>Nr.</th>
                <th className={`${TH} pr-4`}>Datum</th>
                <th className={`${TH} pr-4`}>Grand Prix</th>
                <th className={`${TH} pr-4`}>Sieger</th>
                <th className={`${TH} pr-4`}>Startplatz 1</th>
                <th className={`${TH} pr-4`}>Schnellste Runde</th>
                <th className={TH}>Sprint</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const off = r.status !== "done";
                return (
                  <tr key={`${r.date}-${r.location}`} className={off ? "text-muted" : ""}>
                    <td className={`${TD} text-muted`}>{r.round ?? "–"}</td>
                    <td className={TD}>{r.date ? dateFormat.format(new Date(r.date)) : ""}</td>
                    <td className={TD}>
                      {r.racePath ? (
                        <Link href={`/${r.racePath}`} className="font-serif text-[16px] font-bold hover:underline">{r.eventName}</Link>
                      ) : (
                        <span className="font-serif text-[16px] font-bold">{r.eventName}</span>
                      )}
                      <span className="ml-2 text-[12px] text-muted">{r.location}</span>
                    </td>
                    {r.status === "cancelled" ? (
                      <td className={TD} colSpan={4}>abgesagt</td>
                    ) : r.status === "upcoming" ? (
                      <td className={TD} colSpan={4}>noch nicht gefahren</td>
                    ) : (
                      <>
                        <td className={`${TD} font-semibold`}>{r.winner ?? "–"}</td>
                        <td className={TD}>{r.gridOne ?? "–"}</td>
                        <td className={TD}>{r.fastestLap ?? "–"}</td>
                        <td className={TD}>
                          {r.sprintPath ? (
                            <Link href={`/${r.sprintPath}`} className="hover:underline">{r.sprintWinner ?? "Ergebnis"}</Link>
                          ) : (
                            <span className="text-muted">–</span>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={SOURCE}>
          Quelle: OpenF1 · „Startplatz 1“ ist die tatsächliche Startposition, inklusive Strafversetzungen. Das Qualifying ist
          nicht exportiert.
        </p>
      </section>
    </>
  );
}
