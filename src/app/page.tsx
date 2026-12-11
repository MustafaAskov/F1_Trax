import { TitleCar } from "@/components/TitleCar";

/** Startseite als Vollbild: nur der Wagen in der Luftströmung, kein sichtbarer Text. */
export default function TitlePage() {
  return (
    <main className="flex min-h-svh flex-col">
      <h1 className="sr-only">F1_Trax, Rennanalysen aus offenen Telemetriedaten</h1>
      <TitleCar href="/rennen" label="Formel-1-Wagen. Anklicken, um zum Rennverzeichnis zu fahren." />
    </main>
  );
}
