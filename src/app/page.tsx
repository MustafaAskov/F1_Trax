import Link from "next/link";

import { Masthead } from "@/components/Masthead";
import { TitleCar } from "@/components/TitleCar";
import { getIndex } from "@/lib/data";

export default async function TitlePage() {
  const index = await getIndex();
  const races = index.filter((e) => e.session === "Race");
  const year = Math.max(...races.map((e) => Number(e.year)));

  return (
    <>
      <Masthead right={`Saison ${year}`} />
      <section className="mt-10 grid grid-cols-12 gap-x-8">
        <div className="col-span-12 lg:col-span-7">
          <div className="mb-2 border-t-2 border-ink pt-1.5 text-[11px] font-semibold tracking-[0.02em] text-muted uppercase">
            Saison {year} · {races.length} Rennen
          </div>
          <h1 className="font-serif text-[44px] leading-[1.08] font-bold tracking-[-0.015em] text-balance">
            Rennanalysen aus offenen Telemetriedaten
          </h1>
          <p className="mt-3 max-w-[620px] font-serif text-[19px] leading-[1.45] text-ink-soft">
            Positionsverlauf, Reifenstrategie und Bremsvergleich für jedes Rennen. Klick auf den Wagen, und er fährt dich
            zum Rennverzeichnis.
          </p>
        </div>
      </section>

      <section className="-mt-4 border-b border-ink">
        <div className="ml-auto max-w-[960px]">
          <TitleCar href="/rennen" label="Formel-1-Wagen in Seitenansicht. Anklicken, um zum Rennverzeichnis zu fahren." />
        </div>
      </section>
      <div className="mt-2 flex justify-between text-[13px] text-muted">
        <span>Wagen anklicken zum Starten</span>
        <Link href="/rennen" className="font-semibold hover:text-ink">
          Direkt zum Rennverzeichnis →
        </Link>
      </div>
    </>
  );
}
