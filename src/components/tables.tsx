import type { ZonePair } from "@/lib/analysis";
import { onPaper } from "@/lib/colors";
import { NBSP, seconds, signed, unit } from "@/lib/format";
import type { Result } from "@/lib/types";

const TH = "border-b border-ink pb-2 text-[12px] font-semibold text-muted";
const TD = "border-b border-rule py-1.5 whitespace-nowrap";

function gapText(r: Result): string {
  if (r.position === 1) return "Sieger";
  const g = r.gapToLeader;
  if (typeof g === "number") return `+${seconds(g)}`;
  if (typeof g === "string") return g.replace("LAPS", "Runden").replace("LAP", "Runde").replace(" ", NBSP);
  return r.status === "Finished" ? "–" : r.status;
}

export function ResultsTable({ results, limit = 10 }: { results: Result[]; limit?: number }) {
  return (
    <table className="w-full border-collapse text-[14px] tabular-nums">
      <thead>
        <tr>
          <th className={`${TH} pr-2 text-right`}>Pos.</th>
          <th className={`${TH} px-2 text-left`}>Fahrer</th>
          <th className={`${TH} px-2 text-right`}>Start</th>
          <th className={`${TH} px-2 text-right`}>+/−</th>
          <th className={`${TH} pl-2 text-right`}>Abstand</th>
        </tr>
      </thead>
      <tbody>
        {results.slice(0, limit).map((r) => {
          const change = r.grid != null && r.position != null ? r.grid - r.position : null;
          return (
            <tr key={r.code}>
              <td className={`${TD} pr-2 text-right`}>{r.position ?? r.status}</td>
              <td className={`${TD} px-2`} title={`${r.firstName ?? ""} ${r.lastName ?? ""}, ${r.team ?? ""}`}>
                <span className="mr-2 inline-block h-3.5 w-1 align-[-2px]" style={{ background: onPaper(r.teamColor) }} />
                <b className="font-semibold">{r.code}</b>
              </td>
              <td className={`${TD} px-2 text-right text-muted`}>{r.grid ?? "–"}</td>
              <td className={`${TD} px-2 text-right ${change == null ? "" : change > 0 ? "text-up" : change < 0 ? "text-down" : "text-muted"}`}>
                {change == null ? "–" : change === 0 ? "±0" : signed(change, "").trim()}
              </td>
              <td className={`${TD} pl-2 text-right`}>{gapText(r)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ZoneDot({ n }: { n: number }) {
  return (
    <span className="inline-block h-5 min-w-5 rounded-full border-[1.5px] border-paper bg-highlight text-center text-paper text-[11px] leading-[17px] font-bold">
      {n}
    </span>
  );
}

type BrakingTableProps = {
  pairs: ZonePair[];
  codeA: string;
  codeB: string;
  /** Hervorgehobene Zone (ab 1) */
  activeIndex?: number | null;
  /** Wenn gesetzt, meldet die Tabelle die Zone unter der Maus. */
  onZone?: (pair: ZonePair | null) => void;
};

export function BrakingTable({ pairs, codeA, codeB, activeIndex = null, onZone }: BrakingTableProps) {
  return (
    <table className="w-full border-collapse text-[14px] tabular-nums">
      <thead>
        <tr>
          <th className={`${TH} pr-2 text-left`}>Zone</th>
          <th className={`${TH} px-2 text-right`}>{codeA} bremst bei</th>
          <th className={`${TH} px-2 text-right`}>km/h</th>
          <th className={`${TH} px-2 text-right`}>{codeB} später um</th>
          <th className={`${TH} pl-2 text-right`}>Genauigkeit</th>
        </tr>
      </thead>
      <tbody>
        {pairs.map((p) => {
          const clear = p.laterM != null && Math.abs(p.laterM) > p.uncertaintyM;
          return (
            <tr
              key={p.index}
              className={`${activeIndex === p.index ? "bg-band" : ""} ${onZone ? "cursor-default" : ""}`}
              onMouseEnter={onZone ? () => onZone(p) : undefined}
              onMouseLeave={onZone ? () => onZone(null) : undefined}
            >
              <td className={`${TD} pr-2`}><ZoneDot n={p.index} /></td>
              <td className={`${TD} px-2 text-right`}>{unit(p.a.startM, "m")}</td>
              <td className={`${TD} px-2 text-right`}>{p.a.entryKmh} → {p.a.minKmh}</td>
              <td className={`${TD} px-2 text-right ${clear ? "font-semibold" : ""}`}>
                {p.laterM == null ? <span className="text-muted" title={`Bei ${codeB} keine Bremsung erkannt`}>nicht erkannt</span> : signed(p.laterM, "m")}
              </td>
              <td className={`${TD} pl-2 text-right text-muted`}>{p.laterM == null ? "–" : `±${unit(p.uncertaintyM, "m")}`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <b className="block font-serif text-[30px] leading-[1.1] font-bold tabular-nums">{value}</b>
      <span className="text-[12px] text-muted">{label}</span>
    </div>
  );
}
