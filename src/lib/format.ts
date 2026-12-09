// Zahlen im deutschen Format. Zwischen Zahl und Einheit steht ein geschütztes
// Leerzeichen (NBSP), damit "0,350 s" nie über zwei Zeilen umbricht.

export const NBSP = " ";

const formatters = new Map<number, Intl.NumberFormat>();

export function de(value: number, digits = 0): string {
  let f = formatters.get(digits);
  if (!f) {
    f = new Intl.NumberFormat("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    formatters.set(digits, f);
  }
  return f.format(value);
}

export function unit(value: number, u: string, digits = 0): string {
  return `${de(value, digits)}${NBSP}${u}`;
}

export function seconds(ms: number, digits = 3): string {
  return unit(ms / 1000, "s", digits);
}

export function laptime(ms: number): string {
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${de(s, 3).padStart(6, "0")}`;
}

export function signed(value: number, u: string, digits = 0): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  return `${sign}${de(Math.abs(value), digits)}${NBSP}${u}`;
}

const SESSION_NAMES: Record<string, string> = {
  Race: "Rennen",
  Qualifying: "Qualifying",
  Sprint: "Sprint",
  "Sprint Qualifying": "Sprint-Qualifying",
  "Practice 1": "1. Training",
  "Practice 2": "2. Training",
  "Practice 3": "3. Training",
};

export function sessionName(name: string): string {
  return SESSION_NAMES[name] ?? name;
}

/** "Abu Dhabi Grand Prix" -> "Abu Dhabi" */
export function shortEventName(name: string): string {
  return name.replace(/\s*Grand Prix\s*/i, "").trim() || name;
}

/** Zusammenzählung: ["A", "B", "C"] -> "A, B und C" */
export function listing(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} und ${items[items.length - 1]}`;
}

const NUMBER_WORDS = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];

/** Zahlen bis zwölf als Wort, wie im Zeitungsstil üblich. */
export function numberWord(n: number, capitalize = false): string {
  const word = n >= 0 && n < NUMBER_WORDS.length ? NUMBER_WORDS[n] : String(n);
  const w = word === "eins" ? "ein" : word;
  return capitalize ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}
