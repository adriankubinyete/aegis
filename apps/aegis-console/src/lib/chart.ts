// Numbers behind the day bars. Pure: no DOM, no React.

/** A round top for the axis, never below the data: 7 -> 10, 34 -> 40. Even, so its middle line is a whole number. */
export function niceMax(max: number): number {
  if (max <= 2) return 2;
  const p = 10 ** Math.floor(Math.log10(max));
  const top = [1, 2, 4, 6, 8, 10].map((k) => k * p).find((v) => v >= max) ?? 10 * p;
  return Math.max(top, 2);
}

const at = (day: string) => new Date(`${day}T00:00:00Z`);
/** "2026-12-16" -> "16/12" (the day as given: no time zone moves it) */
export const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
/** "2026-12-16" -> "quarta-feira, 16/12" */
export const longDay = (day: string) =>
  `${new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(at(day))}, ${shortDay(day)}`;

/** "1 acesso", "2 acessos", "1.234 acessos" */
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
