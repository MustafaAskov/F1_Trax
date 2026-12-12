import { TitleCar } from "@/components/TitleCar";
import { getSeasonYears } from "@/lib/season";

/** Startseite als Vollbild: nur der Wagen in der Luftströmung, kein sichtbarer Text. Danach geht es zur Saisonübersicht. */
export default async function TitlePage() {
  const year = (await getSeasonYears()).at(-1) ?? "2026";
  return (
    <main className="flex min-h-svh flex-col">
      <h1 className="sr-only">F1_Trax, Rennanalysen aus offenen Telemetriedaten</h1>
      <TitleCar href={`/${year}`} label={`Formel-1-Wagen. Anklicken, um zur Übersicht der Saison ${year} zu fahren.`} />
    </main>
  );
}
