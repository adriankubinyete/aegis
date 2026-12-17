// One bar per day. Pointer or arrow keys pick a day and show its numbers; screen readers get the same data as a table.
import { useState } from "react";
import { longDay, niceMax, plural, shortDay } from "@/lib/chart";
import { cn } from "@/lib/utils";

export type DayValue = { day: string; count: number; people: number };

const text = (d: DayValue) => `${plural(d.count, "acesso", "acessos")} · ${plural(d.people, "pessoa", "pessoas")}`;

export function DayBars({ days, label }: { days: DayValue[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceMax(Math.max(0, ...days.map((d) => d.count)));
  const last = days.length - 1;
  const onKeyDown = (e: React.KeyboardEvent) => {
    const from = active ?? last;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, to)));
  };
  const day = active === null ? undefined : days[active];
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative h-44 w-8 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums" aria-hidden>
          {[top, top / 2, 0].map((v, i) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>
              {v.toLocaleString("pt-BR")}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${label}: escolha um dia com as setas`}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={active ?? last}
          aria-valuetext={days[active ?? last] && `${longDay(days[active ?? last]!.day)}: ${text(days[active ?? last]!)}`}
          onKeyDown={onKeyDown}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && setActive((a) => a ?? last)}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className="relative h-44 min-w-0 flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          {[0, 50, 100].map((y) => (
            <div key={y} className="absolute inset-x-0 h-px bg-border" style={{ top: `${y}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {days.map((d, i) => (
              // the whole column answers the pointer, not only the bar
              <div key={d.day} className="flex min-w-0 flex-1 items-end justify-center px-px" onPointerEnter={() => setActive(i)}>
                <div
                  className={cn(
                    "w-full max-w-6 rounded-t-[4px] bg-link transition-opacity duration-100",
                    active !== null && active !== i && "opacity-45",
                  )}
                  style={{ height: d.count ? `max(2px, ${(d.count / top) * 100}%)` : 0 }}
                />
              </div>
            ))}
          </div>
          {day && active !== null && (
            <div
              className="pointer-events-none absolute bottom-full z-10 mb-1.5 rounded-md bg-foreground px-2.5 py-1.5 text-xs leading-snug whitespace-nowrap text-background shadow-(--elev-tip)"
              // slides from left-aligned to right-aligned, so it never leaves the card
              style={{ left: `${((active + 0.5) / days.length) * 100}%`, transform: `translateX(-${(active / Math.max(1, last)) * 100}%)` }}
            >
              <span className="block font-semibold">{text(day)}</span>
              <span className="block opacity-75">{longDay(day.day)}</span>
            </div>
          )}
        </div>
      </div>
      <div className="mt-2 ml-10 flex justify-between text-[11px] text-muted-foreground tabular-nums" aria-hidden>
        {[0, Math.round(last / 2), last].map((i) => (
          <span key={i}>{i === last ? "hoje" : days[i] && shortDay(days[i].day)}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th>Dia</th>
            <th>Acessos</th>
            <th>Pessoas</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <td>{shortDay(d.day)}</td>
              <td>{d.count}</td>
              <td>{d.people}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
