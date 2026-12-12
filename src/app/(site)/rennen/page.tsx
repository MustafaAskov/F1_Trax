import { redirect } from "next/navigation";

import { getSeasonYears } from "@/lib/season";

// Alte Adresse des Rennverzeichnisses: weiter zum Kalender der neuesten Saison
export default async function RaceIndexRedirect() {
  const years = await getSeasonYears();
  redirect(`/${years.at(-1) ?? "2026"}/rennen`);
}
