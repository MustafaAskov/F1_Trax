// Liest die exportierten JSON-Dateien. Nur in Server-Komponenten verwenden.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";

import type { CalendarRound, IndexEntry, SessionData, Telemetry } from "./types";

const DATA_DIR = path.join(process.cwd(), "public", "data");

// Nur Kleinbuchstaben, Ziffern und Bindestriche: verhindert Pfade wie "../../".
const SEGMENT = /^[a-z0-9-]+$/;

async function readJson<T>(...segments: string[]): Promise<T> {
  const raw = await readFile(path.join(DATA_DIR, ...segments), "utf-8");
  return JSON.parse(raw) as T;
}

export async function getIndex(): Promise<IndexEntry[]> {
  "use cache";
  cacheLife("max");
  return readJson<IndexEntry[]>("index.json");
}

export function isValidPath(year: string, event: string, session: string): boolean {
  return /^\d{4}$/.test(year) && SEGMENT.test(event) && SEGMENT.test(session);
}

export async function getSessionData(
  year: string,
  event: string,
  session: string,
): Promise<SessionData | null> {
  "use cache";
  cacheLife("max");
  if (!isValidPath(year, event, session)) return null;
  const dir = [year, event, session];
  try {
    const [meta, results, laps, pits] = await Promise.all([
      readJson<SessionData["meta"]>(...dir, "session.json"),
      readJson<SessionData["results"]>(...dir, "results.json"),
      readJson<SessionData["laps"]>(...dir, "laps.json"),
      readJson<SessionData["pits"]>(...dir, "pits.json"),
    ]);
    const track = await readJson<SessionData["track"]>(...dir, "track.json").catch(() => null);
    return { meta, results, laps, pits, track };
  } catch {
    return null;
  }
}

export async function getTelemetry(
  year: string,
  event: string,
  session: string,
  driver: string,
): Promise<Telemetry | null> {
  "use cache";
  cacheLife("max");
  if (!isValidPath(year, event, session) || !/^[A-Z0-9]{1,4}$/.test(driver)) return null;
  return readJson<Telemetry>(year, event, session, "telemetry", `${driver}.json`).catch(() => null);
}

/** Rennkalender der Saison (auch abgesagte Rennen); leer, wenn noch nicht exportiert. */
export async function getCalendar(year: string): Promise<CalendarRound[]> {
  "use cache";
  cacheLife("max");
  if (!/^\d{4}$/.test(year)) return [];
  return readJson<CalendarRound[]>(year, "calendar.json").catch(() => []);
}

/** Nur die kleinen Dateien einer Session (ohne Runden und Telemetrie), für Saisonübersichten. */
export async function getSessionSummary(entryPath: string): Promise<Pick<SessionData, "meta" | "results" | "pits" | "track"> | null> {
  "use cache";
  cacheLife("max");
  const [year, event, session] = entryPath.split("/");
  if (!isValidPath(year, event, session)) return null;
  try {
    const [meta, results, pits] = await Promise.all([
      readJson<SessionData["meta"]>(year, event, session, "session.json"),
      readJson<SessionData["results"]>(year, event, session, "results.json"),
      readJson<SessionData["pits"]>(year, event, session, "pits.json"),
    ]);
    const track = await readJson<SessionData["track"]>(year, event, session, "track.json").catch(() => null);
    return { meta, results, pits, track };
  } catch {
    return null;
  }
}
