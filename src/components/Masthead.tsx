import Link from "next/link";

import { getSeasonYears } from "@/lib/season";

type Props = {
  right?: string;
  sections?: { label: string; href?: string; current?: boolean }[];
};

/** Zeitungskopf: Name in der Mitte, doppelte Linie, darunter die Ressortleiste. */
export async function Masthead({ right, sections = [] }: Props) {
  // Das Logo führt zur Übersicht der neuesten Saison
  const home = `/${(await getSeasonYears()).at(-1) ?? "2026"}`;
  return (
    <header>
      <div className="grid grid-cols-[1fr_auto_1fr] items-end border-b-[3px] border-double border-ink pb-2">
        <span className="text-[12px] text-muted">Rennanalysen aus offenen Daten</span>
        <Link href={home} className="font-serif text-[40px] leading-none font-bold tracking-[-0.02em]">
          F1_Trax
        </Link>
        <span className="text-right text-[12px] text-muted">{right}</span>
      </div>
      {sections.length > 0 && (
        <nav className="flex gap-6 border-b border-ink py-2 text-[13px] font-semibold">
          {sections.map((s) =>
            s.href && !s.current ? (
              <Link key={s.label} href={s.href} className="text-muted hover:text-ink">
                {s.label}
              </Link>
            ) : (
              <span key={s.label} className={s.current ? "text-ink" : "text-muted"} aria-current={s.current ? "page" : undefined}>
                {s.label}
              </span>
            ),
          )}
        </nav>
      )}
    </header>
  );
}
