import Link from "next/link";

import { Masthead } from "@/components/Masthead";
import { getIndex } from "@/lib/data";
import { sessionName } from "@/lib/format";

const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const metadata = { title: "Alle Rennen" };

export default async function RaceIndex() {
  const index = await getIndex();
  const sessions = [...index].sort((a, b) => (b.sessionDate ?? "").localeCompare(a.sessionDate ?? ""));

  return (
    <>
      <Masthead right={`${sessions.length} ${sessions.length === 1 ? "Session" : "Sessions"}`} />
      <section className="mt-6 max-w-[860px]">
        <div className="mb-2 border-t-2 border-ink pt-1.5 text-[11px] font-semibold tracking-[0.02em] text-muted uppercase">
          Alle Analysen
        </div>
        <ul>
          {sessions.map((s) => (
            <li key={s.path} className="border-b border-rule">
              <Link href={`/${s.path}`} className="flex items-baseline gap-6 py-3 hover:bg-band/50">
                <span className="w-40 shrink-0 text-[13px] text-muted tabular-nums">
                  {s.sessionDate ? dateFormat.format(new Date(s.sessionDate)) : s.year}
                </span>
                <span className="font-serif text-[21px] font-bold">{s.eventName}</span>
                <span className="text-[13px] text-muted">{sessionName(s.session)} · {s.circuit}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
