/** Schiebt Beschriftungen senkrecht auseinander, damit sie sich nicht überlappen. */
export function spreadLabels<T extends { y: number }>(items: T[], minGap: number): T[] {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].y - sorted[i - 1].y < minGap) sorted[i] = { ...sorted[i], y: sorted[i - 1].y + minGap };
  }
  return sorted;
}

export function points(xs: number[], ys: number[]): string {
  return xs.map((x, i) => `${x.toFixed(1)},${ys[i].toFixed(1)}`).join(" ");
}

export function linear(d0: number, d1: number, r0: number, r1: number) {
  return (v: number) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
}

// Gemeinsame Klassen für Text in Diagrammen
export const TICK = "fill-muted text-[11px] tabular-nums";
export const DIRECT = "fill-ink text-[12px] font-semibold tabular-nums";
export const NOTE = "fill-ink text-[12px]";
export const NOTE_MUTED = "fill-muted text-[12px]";
