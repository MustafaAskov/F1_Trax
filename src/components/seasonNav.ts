// Ressortleiste der Saisonseiten (Übersicht, Rennen, Fahrer, Teams).
export type SeasonSection = "uebersicht" | "rennen" | "fahrer" | "teams";

const SECTIONS: { key: SeasonSection; label: string; path: string }[] = [
  { key: "uebersicht", label: "Übersicht", path: "" },
  { key: "rennen", label: "Rennen", path: "/rennen" },
  { key: "fahrer", label: "Fahrer", path: "/fahrer" },
  { key: "teams", label: "Teams", path: "/teams" },
];

/** Einträge für den Zeitungskopf; `current` wird nicht verlinkt, `linkCurrent` verlinkt ihn trotzdem (Unterseiten). */
export function seasonSections(year: string, current: SeasonSection, linkCurrent = false) {
  return SECTIONS.map((s) => ({
    label: s.label,
    href: `/${year}${s.path}`,
    current: s.key === current && !linkCurrent,
  }));
}

export const driverHref = (year: string, code: string) => `/${year}/fahrer/${code.toLowerCase()}`;
