// Farben aus DESIGN_RUBRIC.md. Die gleichen Werte stehen als Tailwind-Tokens in globals.css.

// Nachtausgabe: PAPER ist der dunkle Grund, INK die helle Schrift.
export const PAPER = "#121211";
export const INK = "#ece8df";
export const MUTED = "#9b978d";
export const RULE = "#34332f";
export const BAND = "#262521";
export const HIGHLIGHT = "#f3dd6d";

export const TYRES: Record<string, string> = {
  SOFT: "#d6342c",
  MEDIUM: "#e8b923",
  HARD: "#ecebe6",
  INTERMEDIATE: "#3a9a4a",
  WET: "#2f6db5",
};

export const TYRE_COLOR_WORDS: Record<string, string> = {
  SOFT: "rot",
  MEDIUM: "gelb",
  HARD: "grau",
  INTERMEDIATE: "grün",
  WET: "blau",
};

export const TYRE_NAMES: Record<string, string> = {
  SOFT: "Soft",
  MEDIUM: "Medium",
  HARD: "Hard",
  INTERMEDIATE: "Intermediate",
  WET: "Wet",
};

function luminance(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Hellt eine Teamfarbe auf, bis sie auf dem dunklen Grund mindestens 3:1 Kontrast hat (Regel für Linien und Punkte). */
export function onPaper(hex: string | null | undefined, minimum = 3): string {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return MUTED;
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  let color = hex;
  for (let i = 0; i < 40 && contrast(color, PAPER) < minimum; i++) {
    rgb = rgb.map((c) => Math.ceil(c + (255 - c) * 0.08));
    color = "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");
  }
  return color;
}
