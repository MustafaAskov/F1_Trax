// Saisonweite Kennzahlen aus den exportierten Rennen und Sprints: Wertungen, Punkteverlauf, Kalender, Rekorde.
// Alles wird aus public/data abgeleitet; Punkte sind die offiziellen Punkte aus results.json.

import { cacheLife } from "next/cache";

import { getCalendar, getIndex, getSessionSummary } from "./data";
import type { CalendarRound, Result, SessionData } from "./types";

type Summary = Pick<SessionData, "meta" | "results" | "pits" | "track">;

export type Weekend = {
  /** Ordner des Rennwochenendes, z. B. "2026/yas-marina" */
  key: string;
  /** Laufende Nummer unter den gefahrenen Wochenenden */
  round: number;
  eventName: string;
  location: string | null;
  date: string | null;
  race: (Summary & { path: string }) | null;
  sprint: (Summary & { path: string }) | null;
};

export type DriverStanding = {
  code: string;
  firstName: string | null;
  lastName: string | null;
  team: string | null;
  teamColor: string | null;
  points: number;
  wins: number;
  podiums: number;
  sprintWins: number;
  starts: number;
  dnfs: number;
  /** Punkte nach jedem Wochenende, kumuliert */
  progression: number[];
};

export type TeamStanding = {
  team: string;
  teamColor: string | null;
  points: number;
  wins: number;
  progression: number[];
};

export type CalendarRow = {
  round: number | null;
  date: string;
  eventName: string;
  location: string;
  status: CalendarRound["status"];
  racePath: string | null;
  sprintPath: string | null;
  winner: string | null;
  gridOne: string | null;
  fastestLap: string | null;
  sprintWinner: string | null;
};

export type SeasonFacts = {
  differentWinners: number;
  winsFromGridOne: number;
  comeback: { driver: string; gained: number; grid: number; position: number; eventName: string; path: string } | null;
  fastestStop: { driver: string; team: string | null; ms: number; eventName: string; path: string } | null;
  dnfs: number;
};

export type Season = {
  year: string;
  weekends: Weekend[];
  calendar: CalendarRow[];
  drivers: DriverStanding[];
  teams: TeamStanding[];
  facts: SeasonFacts;
  /** true, wenn alle Termine des Kalenders gefahren oder abgesagt sind */
  complete: boolean;
};

const lastName = (r: Result | undefined) => r?.lastName ?? r?.code ?? null;
const pts = (r: Result) => r.points ?? 0;

export async function getSeason(year: string): Promise<Season> {
  "use cache";
  cacheLife("max");

  const index = (await getIndex()).filter((e) => String(e.year) === year && (e.session === "Race" || e.session === "Sprint"));
  const groups = new Map<string, { race?: (typeof index)[number]; sprint?: (typeof index)[number] }>();
  for (const e of index) {
    const key = e.path.split("/").slice(0, 2).join("/");
    const g = groups.get(key) ?? {};
    if (e.session === "Race") g.race = e; else g.sprint = e;
    groups.set(key, g);
  }

  const loaded = await Promise.all(
    [...groups.entries()].map(async ([key, g]) => {
      const [race, sprint] = await Promise.all([
        g.race ? getSessionSummary(g.race.path) : null,
        g.sprint ? getSessionSummary(g.sprint.path) : null,
      ]);
      const ref = g.race ?? g.sprint!;
      return {
        key, round: 0, eventName: ref.eventName, location: ref.location,
        date: g.race?.sessionDate ?? g.sprint?.sessionDate ?? null,
        race: race && g.race ? { ...race, path: g.race.path } : null,
        sprint: sprint && g.sprint ? { ...sprint, path: g.sprint.path } : null,
      } satisfies Weekend;
    }),
  );
  const weekends = loaded.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  weekends.forEach((w, i) => (w.round = i + 1));

  // Wertungen: Rennen und Sprints, Punkteverlauf nach jedem Wochenende
  const drivers = new Map<string, DriverStanding>();
  const teams = new Map<string, TeamStanding>();
  weekends.forEach((w, wi) => {
    for (const [session, isRace] of [[w.sprint, false], [w.race, true]] as const) {
      for (const r of session?.results ?? []) {
        const d = drivers.get(r.code) ?? {
          code: r.code, firstName: r.firstName, lastName: r.lastName, team: r.team, teamColor: r.teamColor,
          points: 0, wins: 0, podiums: 0, sprintWins: 0, starts: 0, dnfs: 0, progression: [],
        };
        // Name und Team vom jüngsten Auftritt
        d.firstName = r.firstName ?? d.firstName; d.lastName = r.lastName ?? d.lastName;
        d.team = r.team ?? d.team; d.teamColor = r.teamColor ?? d.teamColor;
        d.points += pts(r);
        if (isRace) {
          d.starts += r.status === "DNS" ? 0 : 1;
          if (r.position === 1) d.wins++;
          if (r.position != null && r.position <= 3) d.podiums++;
          if (r.status === "DNF") d.dnfs++;
        } else if (r.position === 1) d.sprintWins++;
        drivers.set(r.code, d);
        if (r.team) {
          const t = teams.get(r.team) ?? { team: r.team, teamColor: r.teamColor, points: 0, wins: 0, progression: [] };
          t.points += pts(r);
          if (isRace && r.position === 1) t.wins++;
          t.teamColor = r.teamColor ?? t.teamColor;
          teams.set(r.team, t);
        }
      }
    }
    for (const d of drivers.values()) d.progression[wi] = d.points;
    for (const t of teams.values()) t.progression[wi] = t.points;
  });
  // Wer erst später einsteigt, hat davor 0 Punkte
  for (const s of [...drivers.values(), ...teams.values()]) {
    for (let i = 0; i < weekends.length; i++) s.progression[i] ??= i > 0 ? s.progression[i - 1] : 0;
  }
  const byPoints = <T extends { points: number; wins: number }>(a: T, b: T) => b.points - a.points || b.wins - a.wins;

  // Kalender: aus calendar.json, sonst aus den exportierten Wochenenden
  const byRacePath = new Map(weekends.filter((w) => w.race).map((w) => [w.race!.path, w]));
  const calendarRounds = await getCalendar(year);
  let roundNo = 0;
  const calendar: CalendarRow[] = (calendarRounds.length
    ? calendarRounds.map((c) => ({ c, w: c.path ? byRacePath.get(c.path) : undefined }))
    : weekends.map((w) => ({
        c: { eventName: w.eventName, country: null, location: w.location ?? "", circuit: null, date: w.date ?? "",
             status: "done" as const, sprint: !!w.sprint, path: w.race?.path ?? null },
        w,
      }))
  ).map(({ c, w }) => {
    const race = w?.race, sprint = w?.sprint;
    const winner = race?.results.find((r) => r.position === 1);
    const gridOne = race?.results.find((r) => r.grid === 1);
    const fl = race?.meta.fastestLap ? race.results.find((r) => r.code === race.meta.fastestLap!.driver) : undefined;
    return {
      round: c.status === "cancelled" ? null : ++roundNo,
      date: c.date, eventName: c.eventName, location: c.location, status: c.status,
      racePath: race?.path ?? null, sprintPath: sprint?.path ?? null,
      winner: lastName(winner), gridOne: lastName(gridOne), fastestLap: lastName(fl),
      sprintWinner: lastName(sprint?.results.find((r) => r.position === 1)),
    };
  });

  // Rekorde und Kennzahlen aus den Rennen
  const races = weekends.filter((w) => w.race);
  const winners = new Set(races.map((w) => w.race!.results.find((r) => r.position === 1)?.code).filter(Boolean));
  let comeback: SeasonFacts["comeback"] = null;
  let fastestStop: SeasonFacts["fastestStop"] = null;
  let winsFromGridOne = 0, dnfs = 0;
  for (const w of races) {
    const race = w.race!;
    for (const r of race.results) {
      if (r.status === "DNF") dnfs++;
      if (r.position === 1 && r.grid === 1) winsFromGridOne++;
      if (r.position != null && r.grid != null && r.grid > 0) {
        const gained = r.grid - r.position;
        if (!comeback || gained > comeback.gained) {
          comeback = { driver: r.lastName ?? r.code, gained, grid: r.grid, position: r.position, eventName: w.eventName, path: race.path };
        }
      }
    }
    for (const p of race.pits) {
      // Standzeit; sehr kurze oder lange Werte sind Messfehler bzw. Reparaturen
      if (p.stopMs == null || p.stopMs < 1500 || p.stopMs > 30000) continue;
      if (!fastestStop || p.stopMs < fastestStop.ms) {
        const r = race.results.find((x) => x.code === p.driver);
        fastestStop = { driver: r?.lastName ?? p.driver, team: r?.team ?? null, ms: p.stopMs, eventName: w.eventName, path: race.path };
      }
    }
  }

  return {
    year,
    weekends,
    calendar,
    drivers: [...drivers.values()].sort(byPoints),
    teams: [...teams.values()].sort(byPoints),
    facts: { differentWinners: winners.size, winsFromGridOne, comeback, fastestStop, dnfs },
    complete: calendar.length > 0 && calendar.every((c) => c.status !== "upcoming"),
  };
}

/** Jahre, für die exportierte Rennen vorliegen. */
export async function getSeasonYears(): Promise<string[]> {
  const index = await getIndex();
  return [...new Set(index.map((e) => String(e.year)))].sort();
}
