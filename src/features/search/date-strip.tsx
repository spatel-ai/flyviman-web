"use client";

import { addDays, formatCalendarDay } from "@/lib/format/zoned";
import { cn } from "@/lib/utils";

/**
 * Three days either side of the chosen one, as plain date chips (no prices:
 * a customer sees the price only for the date they chose). Choosing a day
 * runs the same search for that day.
 */
export function DateStrip({
  date,
  today,
  busy,
  onChoose,
}: {
  date: string;
  today: string;
  busy: boolean;
  onChoose: (date: string) => void;
}) {
  const days = Array.from({ length: 7 }, (_, index) =>
    addDays(date, index - 3),
  );
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="group"
        aria-label="Nearby dates"
        className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0"
      >
        {days.map((day) => {
          const past = Boolean(today) && day < today;
          const selected = day === date;
          return (
            <button
              key={day}
              type="button"
              disabled={past || busy}
              aria-pressed={selected}
              onClick={() => onChoose(day)}
              className={cn(
                "flex min-w-24 flex-1 flex-col items-center gap-0.5 rounded-md px-3 py-2 text-center",
                "transition-colors duration-150 ease-standard outline-none focus-visible:ring-2 focus-visible:ring-accent",
                selected
                  ? "bg-accent-fill text-accent-foreground"
                  : "bg-surface hover:bg-border/60 disabled:cursor-not-allowed disabled:opacity-50",
              )}
            >
              <span className="text-body-sm font-medium">
                {formatCalendarDay(day)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
