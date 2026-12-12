import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PointsChart } from "@/components/charts/PointsChart";
import { Masthead } from "@/components/Masthead";
import { driverHref, seasonSections } from "@/components/seasonNav";
import { H2, LABEL, SOURCE, SUB } from "@/components/typography";
import { onPaper } from "@/lib/colors";
import { de, seconds } from "@/lib/format";
import { getSeason, getSeasonYears } from "@/lib/season";

export async function generateStaticParams() {
  return (await getSeasonYears()).map((year) => ({ year }));
}

export async function generateMetadata({ params }: PageProps<"/[year]/teams">): Promise<Metadata> {
  const { year } = await params;
  return { title: `Teamwertung ${year}` };
}

export default async function TeamsPage({ params }: PageProps<"/[year]/teams">) {
  const { year } = await params;
  if (!(await getSeasonYears()).includes(year)) notFound();
  const season = await getSeason(year);
  const teams = season.teams;
  if (teams.length === 0) notFound();
  const n = season.weekends.filter((w) => w.race).length;
  const hasSprints = season.weekends.some((w) => w.sprint);
  const [first, second] = teams;
  const lastName = (code: string) => season.drivers.find((d) => d.code === code)?.lastName ?? code;
  const series = teams.slice(0, 6).map((t) => ({ code: t.team, label: t.team, color: onPaper(t.teamColor), dashed: false, values: t.progression }));
  const max = first.points || 1;

  return (
    <>
      <Masthead right={`Saison ${year}`} sections={seasonSections(year, "teams")} />
      <section className="mt-6 grid grid-cols-12 gap-y-8 md:gap-x-8">
        <div className="col-span-12 lg:col-span-7">
          <div className={LABEL}>{season.complete ? `Teamwertung, Endstand nach ${n} Rennen` : `Teamwertung nach ${n} Rennen`}</div>
          <h1 className="font-serif text-[32px] leading-[1.1] font-bold text-balance sm:text-[40px]">
            {first.team} {season.complete ? "beendet die Saison" : "führt"} mit {de(first.points)} Punkten
            {second ? `, ${de(first.points - second.points)} vor ${second.team}` : ""}
          </h1>
          <p className="mt-3 font-serif text-[17px] leading-[1.5] text-ink-soft">
            Die Teamwertung zählt die Punkte aller Fahrer eines Teams aus {hasSprints ? "Rennen und Sprints" : "Rennen"}.
          </p>
        </div>
        <div className="col-span-12 lg:col-span-5">
          <h2 className={H2}>Punkteverlauf der ersten sechs</h2>
          <div className={SUB}>Punkte nach jedem Rennwochenende</div>
          <PointsChart series={series} rounds={season.weekends.map((w) => w.location ?? w.eventName)} width={560} height={300} />
        </div>
      </section>

      <section className="mt-8 border-t border-ink pt-6">
        <ol>
          {teams.map((t, i) => {
            const duel = t.duel;
            return (
              <li key={t.team} className="grid grid-cols-12 items-baseline gap-y-2 border-b border-rule py-4 md:gap-x-8">
                <div className="col-span-12 md:col-span-4">
                  <div className="flex items-baseline gap-3">
                    <span className="w-6 text-right text-[14px] text-muted tabular-nums">{i + 1}</span>
                    <span className="inline-block h-4 w-1.5 self-center" style={{ background: onPaper(t.teamColor) }} />
                    <span className="font-serif text-[21px] font-bold">{t.team}</span>
                  </div>
                  <div className="mt-2 ml-9 h-2 bg-band">
                    <div className="h-2" style={{ width: `${(t.points / max) * 100}%`, background: onPaper(t.teamColor) }} />
                  </div>
                </div>
                <div className="col-span-6 text-[14px] tabular-nums md:col-span-2">
                  <b className="block font-serif text-[24px] leading-none font-bold">{de(t.points)}</b>
                  <span className="text-[12px] text-muted">Punkte{t.wins ? `, ${t.wins} ${t.wins === 1 ? "Sieg" : "Siege"}` : ""}</span>
                </div>
                <div className="col-span-6 text-[14px] md:col-span-3">
                  {t.drivers.map((d) => (
                    <div key={d.code} className="flex justify-between gap-3 tabular-nums">
                      <Link href={driverHref(year, d.code)} className="hover:underline">{d.lastName}</Link>
                      <span className="text-muted">{de(d.points)}</span>
                    </div>
                  ))}
                </div>
                <div className="col-span-12 text-[13px] text-muted md:col-span-3">
                  {duel && (
                    <div>
                      Teamduell:{" "}
                      <span className="text-ink">
                        {duel.aAhead >= duel.bAhead
                          ? `${lastName(duel.a)} ${duel.aAhead}:${duel.bAhead} ${lastName(duel.b)}`
                          : `${lastName(duel.b)} ${duel.bAhead}:${duel.aAhead} ${lastName(duel.a)}`}
                      </span>
                      <span className="block text-[12px]">vorn im Ziel, {duel.shared} Rennen mit beiden gewertet</span>
                    </div>
                  )}
                  {t.fastestStop && (
                    <div className="mt-1">
                      Schnellster Stopp: <span className="text-ink">{seconds(t.fastestStop.ms, 1)}</span>, {t.fastestStop.driver},{" "}
                      <Link href={`/${t.fastestStop.path}`} className="hover:underline">{t.fastestStop.eventName}</Link>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <p className={SOURCE}>
          Quelle: OpenF1 · offizielle Punkte · Teamduell: wer in Rennen, in denen beide ins Ziel kamen, weiter vorn lag ·
          Stopp: Standzeit an der Box
        </p>
      </section>
    </>
  );
}
