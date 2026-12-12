import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { MiniTrack } from "@/components/charts/MiniTrack";
import { PointsChart } from "@/components/charts/PointsChart";
import { Masthead } from "@/components/Masthead";
import { driverHref } from "@/components/seasonNav";
import { Fact } from "@/components/tables";
import { H2, LABEL, SOURCE, SUB } from "@/components/typography";
import { onPaper } from "@/lib/colors";
import { de, numberWord, seconds } from "@/lib/format";
import { getSeason, getSeasonYears, type DriverStanding } from "@/lib/season";

type Params = { year: string };

export async function generateStaticParams(): Promise<Params[]> {
  return (await getSeasonYears()).map((year) => ({ year }));
}

export async function generateMetadata({ params }: PageProps<"/[year]">): Promise<Metadata> {
  const { year } = await params;
  return { title: `Saison ${year}` };
}

const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "UTC" });
const name = (d: DriverStanding | undefined) => d?.lastName ?? d?.code ?? "";
const MORE = "mt-3 inline-block text-[13px] font-semibold text-muted hover:text-ink";

export default async function SeasonPage({ params }: PageProps<"/[year]">) {
  const { year } = await params;
  if (!(await getSeasonYears()).includes(year)) notFound();
  const season = await getSeason(year);
  const races = season.weekends.filter((w) => w.race);
  if (races.length === 0) notFound();

  const [first, second, third] = season.drivers;
  const gap = first.points - (second?.points ?? 0);
  const n = races.length;
  const headline = !second
    ? `${name(first)} führt die Fahrerwertung an`
    : gap === 0
      ? `${name(first)} und ${name(second)} sind nach ${n} Rennen punktgleich`
      : season.complete
        ? `${name(first)} beendet die Saison mit ${de(gap)} ${gap === 1 ? "Punkt" : "Punkten"} Vorsprung`
        : `${name(first)} führt nach ${n} Rennen mit ${de(gap)} ${gap === 1 ? "Punkt" : "Punkten"} Vorsprung`;
  const dek =
    `${de(first.points)} Punkte und ${numberWord(first.wins)} ${first.wins === 1 ? "Sieg" : "Siege"} für ${name(first)}.` +
    (second ? ` Dahinter ${name(second)} mit ${de(second.points)}` : "") +
    (third ? ` und ${name(third)} mit ${de(third.points)} Punkten.` : second ? " Punkten." : "");

  const lastRace = races.at(-1)!;
  const lastWinner = lastRace.race!.results.find((r) => r.position === 1);

  // Punkteverlauf der ersten fünf, zweiter Fahrer eines Teams gestrichelt
  const seenTeams = new Set<string | null>();
  const series = season.drivers.slice(0, 5).map((d) => {
    const dashed = seenTeams.has(d.team);
    seenTeams.add(d.team);
    return { code: d.code, label: name(d), color: onPaper(d.teamColor), dashed, values: d.progression };
  });

  const doneRows = season.calendar.filter((c) => c.status === "done" && c.racePath);
  const recent = doneRows.slice(-4).reverse();
  const cancelled = season.calendar.filter((c) => c.status === "cancelled").length;
  const teamMax = season.teams[0]?.points || 1;
  const { facts } = season;
  const hasSprints = season.weekends.some((w) => w.sprint);
  const points = `Punkte aus ${hasSprints ? "Rennen und Sprints" : "Rennen"}, offizielle Werte laut OpenF1`;

  // Einträge des Menüs, jeweils mit einer Kennzahl aus den Daten
  const team = season.teams[0];
  const menu = [
    { label: "Rennen", href: `/${year}/rennen`, fact: `${numberWord(n, true)} Rennen, ${numberWord(facts.differentWinners)} verschiedene Sieger` },
    { label: "Fahrer", href: `/${year}/fahrer`, fact: `${name(first)} vorn mit ${de(first.points)} Punkten` },
    ...(team ? [{ label: "Teams", href: `/${year}/teams`, fact: `${team.team} vorn mit ${de(team.points)} Punkten` }] : []),
    { label: "Saison im Überblick", href: "#ueberblick", fact: "Punkteverlauf, Rekorde, Strecken" },
  ];

  return (
    <>
      <Masthead right={`Saison ${year}`} />

      {/* Einstieg: die Bereiche der Saison groß in der Mitte des Bildschirms */}
      <section className="flex min-h-[calc(100svh-150px)] flex-col justify-center py-10">
        <div className="mx-auto w-full max-w-[760px]">
          <div className="menu-item mb-4 text-center text-[11px] font-semibold tracking-[0.02em] text-muted uppercase">
            Saison {year} · {season.complete ? `Endstand nach ${n} Rennen` : `Stand nach ${n} Rennen`}
          </div>
          <nav aria-label="Bereiche der Saison">
            <ul className="border-t border-ink">
              {menu.map((item, i) => (
                <li key={item.label} className="menu-item border-b border-rule" style={{ animationDelay: `${120 + i * 90}ms` }}>
                  <Link
                    href={item.href}
                    className="group grid grid-cols-[1fr_auto] items-center gap-6 py-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
                  >
                    <span className="flex items-center font-serif text-[40px] leading-none font-bold tracking-[-0.015em] sm:text-[56px]">
                      <span aria-hidden className="mr-0 inline-block h-[0.62em] w-0 bg-[#e0261f] transition-all duration-200 group-hover:mr-4 group-hover:w-2 group-focus-visible:mr-4 group-focus-visible:w-2" />
                      {item.label}
                    </span>
                    <span className="flex items-center gap-4 text-right text-[13px] text-muted">
                      <span className="max-w-[220px]">{item.fact}</span>
                      <span aria-hidden className="text-[20px] text-ink transition-transform duration-200 group-hover:translate-x-1">
                        {item.href.startsWith("#") ? "↓" : "→"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>

      {/* Aufmacher: Stand der Fahrerwertung und das letzte Rennen */}
      <section id="ueberblick" className="mt-6 grid scroll-mt-6 grid-cols-12 md:gap-x-8">
        <article className="col-span-12 lg:col-span-8">
          <div className={LABEL}>{season.complete ? `Endstand nach ${n} Rennen` : `Stand nach ${n} Rennen`}</div>
          <h1 className="font-serif text-[32px] leading-[1.08] font-bold tracking-[-0.015em] text-balance sm:text-[44px]">{headline}</h1>
          <p className="mt-3 mb-5 max-w-[680px] font-serif text-[19px] leading-[1.45] text-ink-soft">{dek}</p>
          <h2 className={H2}>Punkteverlauf der ersten fünf</h2>
          <div className={SUB}>Punkte nach jedem Rennwochenende · gestrichelt: zweiter Fahrer eines Teams</div>
          <PointsChart series={series} rounds={season.weekends.map((w) => w.location ?? w.eventName)} />
          <div className={SOURCE}>Quelle: OpenF1 · {points}</div>
        </article>

        <aside className="col-span-12 mt-8 lg:col-span-4 lg:mt-0 lg:border-l lg:border-rule lg:pl-8">
          <div className={LABEL}>Zuletzt</div>
          <h2 className={H2}>
            <Link href={`/${lastRace.race!.path}`} className="hover:underline">{lastRace.eventName}</Link>
          </h2>
          <div className={SUB}>{lastRace.date ? dateFormat.format(new Date(lastRace.date)) : ""} · {lastRace.location}</div>
          <p className="font-serif text-[16px] leading-[1.55]">
            Sieg für {lastWinner?.lastName ?? lastWinner?.code}
            {lastWinner?.grid != null ? ` vom ${lastWinner.grid}. Startplatz` : ""}.
          </p>
          <Link href={`/${lastRace.race!.path}`} className={MORE}>Zur Rennanalyse →</Link>

          <div className={`${LABEL} mt-8`}>Fahrerwertung</div>
          <ol className="text-[14px] tabular-nums">
            {season.drivers.slice(0, 10).map((d, i) => (
              <li key={d.code} className="flex items-baseline gap-2 border-b border-rule py-1.5">
                <span className="w-5 text-right text-muted">{i + 1}</span>
                <span className="inline-block h-3.5 w-1 self-center" style={{ background: onPaper(d.teamColor) }} />
                <span className="flex-1">
                  <Link href={driverHref(year, d.code)} className="font-semibold hover:underline">{name(d)}</Link>{" "}
                  <span className="text-muted">{d.team}</span>
                </span>
                <span>{de(d.points)}</span>
              </li>
            ))}
          </ol>
          <div className={SOURCE}>{points}</div>
          <Link href={`/${year}/fahrer`} className={MORE}>Alle Fahrer →</Link>
        </aside>
      </section>

      {/* Ressorts */}
      <section className="mt-8 grid grid-cols-12 gap-y-8 md:gap-x-8 border-t border-ink pt-6">
        <div className="col-span-12 md:col-span-6 lg:col-span-4">
          <div className={LABEL}>Rennen</div>
          <h2 className={H2}>
            {numberWord(n, true)} Rennen, {numberWord(facts.differentWinners)} verschiedene Sieger
          </h2>
          <div className={SUB}>
            {cancelled > 0 ? `${numberWord(cancelled, true)} ${cancelled === 1 ? "Rennen wurde" : "Rennen wurden"} abgesagt.` : ""}
          </div>
          <ul className="text-[14px]">
            {recent.map((c) => (
              <li key={c.racePath} className="flex items-baseline justify-between gap-3 border-b border-rule py-1.5">
                <Link href={`/${c.racePath}`} className="font-semibold hover:underline">{c.eventName}</Link>
                <span className="text-muted">{c.winner}</span>
              </li>
            ))}
          </ul>
          <Link href={`/${year}/rennen`} className={MORE}>Kalender mit allen Rennen →</Link>
        </div>

        <div className="col-span-12 md:col-span-6 lg:col-span-4">
          <div className={LABEL}>Teams</div>
          <h2 className={H2}>
            {season.complete
              ? `${season.teams[0]?.team} liegt am Saisonende in der Teamwertung vorn`
              : `${season.teams[0]?.team} führt die Teamwertung an`}
          </h2>
          <div className={SUB}>Summe der Punkte beider Fahrer</div>
          <ul className="space-y-2 text-[13px] tabular-nums">
            {season.teams.slice(0, 6).map((t) => (
              <li key={t.team}>
                <div className="flex justify-between"><span className="font-semibold">{t.team}</span><span>{de(t.points)}</span></div>
                <div className="mt-1 h-2 bg-band">
                  <div className="h-2" style={{ width: `${(t.points / teamMax) * 100}%`, background: onPaper(t.teamColor) }} />
                </div>
              </li>
            ))}
          </ul>
          <Link href={`/${year}/teams`} className={MORE}>Zur Teamwertung →</Link>
        </div>

        <div className="col-span-12 lg:col-span-4">
          <div className={LABEL}>Saison in Zahlen</div>
          <h2 className={H2}>
            {facts.winsFromGridOne} von {n} Rennen gewann, wer von Startplatz 1 losfuhr
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
            {facts.comeback && facts.comeback.gained > 0 && (
              <Fact
                value={`+${facts.comeback.gained}`}
                label={`Größte Aufholjagd: ${facts.comeback.driver} von Startplatz ${facts.comeback.grid} auf ${facts.comeback.position}, ${facts.comeback.eventName}`}
              />
            )}
            {facts.fastestStop && (
              <Fact
                value={seconds(facts.fastestStop.ms, 1)}
                label={`Kürzeste Standzeit beim Boxenstopp: ${facts.fastestStop.driver}, ${facts.fastestStop.eventName}`}
              />
            )}
            <Fact value={String(facts.dnfs)} label="Ausfälle in allen Rennen" />
            <Fact value={String(facts.differentWinners)} label="verschiedene Rennsieger" />
          </div>
        </div>
      </section>

      <section className="mt-8 border-t border-ink pt-6">
        <div className={LABEL}>Strecken</div>
        <h2 className={H2}>{numberWord(n, true)} Strecken im Überblick</h2>
        <div className={SUB}>Jede Karte führt zur Analyse des Rennens</div>
        <ul className="mt-3 grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {races.map((w) =>
            w.race!.track ? (
              <li key={w.key}>
                <Link href={`/${w.race!.path}`} className="group block">
                  <MiniTrack track={w.race!.track} label={`Streckenkarte ${w.location ?? w.eventName}`} />
                  <span className="mt-1 block text-[12px] text-muted group-hover:text-ink">{w.location}</span>
                </Link>
              </li>
            ) : null,
          )}
        </ul>
      </section>
    </>
  );
}
