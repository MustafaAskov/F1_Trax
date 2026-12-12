// Formen der JSON-Dateien, die scripts/export_session.py nach public/data/ schreibt.

export type IndexEntry = {
  year: number;
  eventName: string;
  country: string | null;
  location: string | null;
  circuit: string | null;
  session: string;
  sessionDate: string | null;
  path: string; // z. B. "2026/abu-dhabi/race"
};

/** Ein Renntermin aus public/data/<jahr>/calendar.json (auch abgesagte und kommende). */
export type CalendarRound = {
  eventName: string;
  country: string | null;
  location: string;
  circuit: string | null;
  date: string;
  status: "done" | "cancelled" | "upcoming";
  sprint: boolean;
  path: string | null; // Pfad des exportierten Rennens, falls vorhanden
};

export type SessionMeta = {
  year: number;
  eventName: string;
  officialName: string | null;
  country: string | null;
  location: string | null;
  circuit: string | null;
  session: string;
  sessionDate: string | null;
  sessionKey: number;
  totalLaps: number | null;
  drivers: number;
  fastestLap: { driver: string; lap: number; timeMs: number } | null;
  telemetry: Record<string, TelemetrySummary & { lap: number; lapTimeMs: number; points: number }>;
  source: string;
};

export type Result = {
  number: number;
  code: string;
  firstName: string | null;
  lastName: string | null;
  team: string | null;
  teamColor: string | null;
  headshotUrl: string | null;
  position: number | null;
  grid: number | null;
  status: "Finished" | "DNF" | "DNS" | "DSQ";
  points: number | null;
  laps: number | null;
  durationMs: number | number[] | null;
  gapToLeader: number | string | (number | string | null)[] | null;
};

export type Lap = {
  driver: string;
  lap: number;
  timeMs: number | null;
  s1Ms: number | null;
  s2Ms: number | null;
  s3Ms: number | null;
  position: number | null;
  stint: number | null;
  compound: string | null;
  tyreAge: number | null;
  pitIn: boolean;
  pitOut: boolean;
  speedTrap: number | null;
};

export type PitStop = {
  driver: string;
  lap: number | null;
  laneMs: number | null;
  stopMs: number | null;
  date: string | null;
};

export type BrakingZone = {
  startM: number;
  uncertaintyM: number;
  endM: number;
  entryKmh: number;
  minKmh: number;
  minAtM: number;
  maxDecelG: number;
  /** null, wenn weder Positionsdaten noch Streckenkarte vorliegen */
  x: number | null;
  y: number | null;
  /** true: Position über die Distanz auf die Strecke gelegt, nicht gemessen */
  placedByDistance?: boolean;
};

export type TelemetrySummary = {
  maxKmh: number;
  minKmh: number;
  fullThrottlePct: number;
  brakingPct: number;
  liftCoastM: number;
  brakingZones: number;
  maxDecelG: number;
  maxAccelG: number;
};

export type Telemetry = {
  driver: string;
  lap: number;
  lapTimeMs: number;
  stepM: number;
  distance: number[];
  speed: number[];
  throttle: number[];
  rpm: number[];
  gear: number[];
  brake: number[];
  drs: number[];
  accelG: number[];
  x: number[];
  y: number[];
  summary: TelemetrySummary;
  brakingZones: BrakingZone[];
  liftCoast: { startM: number; endM: number }[];
};

export type Track = {
  driver: string;
  lap?: number;
  x: number[];
  y: number[];
  lengthM: number;
};

export type SessionData = {
  meta: SessionMeta;
  results: Result[];
  laps: Lap[];
  pits: PitStop[];
  track: Track | null;
};
