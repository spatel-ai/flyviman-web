"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  addMonths,
  formatCalendarDay,
  formatMonth,
  monthGrid,
  monthStart,
} from "@/lib/format/zoned";
import { cn } from "@/lib/utils";
import { FieldTile } from "./field-tile";
import { ResponsivePicker, useIsDesktop } from "./responsive-picker";
import { useToday } from "./use-today";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
/** Hourly departures offered in the picker, India time. */
export const DEPARTURE_TIMES = Array.from(
  { length: 16 },
  (_, index) => `${String(index + 6).padStart(2, "0")}:00`,
);

/**
 * The departure date and time. Dates only: customers see no prices here, the
 * results carry them, labelled.
 */
export function FareCalendar({
  date,
  time,
  onDateChange,
  onTimeChange,
  error,
  label = "Departure",
  minDate,
  dateOnly = false,
}: {
  date: string;
  time: string;
  onDateChange: (date: string) => void;
  onTimeChange: (time: string) => void;
  error?: string;
  /** The tile's label; the return picker says "Return". */
  label?: string;
  /** Days before this one cannot be picked (the return is not before the departure). */
  minDate?: string;
  /**
   * A day, not a time (scheduled flights, where the airline sets the hour):
   * no time grid.
   */
  dateOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const desktop = useIsDesktop();
  const today = useToday();
  // The month the visitor moved to; reset on close, so the picker opens on
  // the chosen date's month (or today's) every time.
  const [moved, setMoved] = useState<string | null>(null);
  const start = date || (minDate && minDate > today ? minDate : today);
  const first = moved ?? (start ? monthStart(start) : null);
  const months = first
    ? desktop
      ? [first, addMonths(first, 1)]
      : [first]
    : [];
  const returning = label === "Return";

  return (
    <ResponsivePicker
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setMoved(null);
      }}
      title={dateOnly ? `${label} date` : `${label} date and time`}
      width="lg"
      room={500}
      align="center"
      trigger={
        <FieldTile
          label={label}
          icon={CalendarDays}
          value={date ? formatCalendarDay(date) : undefined}
          placeholder="Choose date"
          // Before a date is chosen, a time here read as already decided.
          hint={
            dateOnly
              ? date
                ? undefined
                : "Pick a day"
              : date
                ? `${time} · India time`
                : "Pick a date, then a time"
          }
          error={error}
        />
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Previous month"
            disabled={!today || !first || first <= monthStart(today)}
            onClick={() => first && setMoved(addMonths(first, -1))}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Button>
          <p className="text-caption text-muted">
            {returning
              ? "Choose when you fly back."
              : dateOnly
                ? "Choose your travel day."
                : "Choose your departure date, then a time."}
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Next month"
            // Bookable this month and the next twelve.
            disabled={
              !today ||
              !first ||
              addMonths(first, desktop ? 1 : 0) >=
                addMonths(monthStart(today), 12)
            }
            onClick={() => first && setMoved(addMonths(first, 1))}
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {months.map((month) => {
            return (
              <div key={month} className="flex min-w-0 flex-col gap-2">
                <p className="text-title">{formatMonth(month)}</p>
                <div
                  role="grid"
                  aria-label={formatMonth(month)}
                  className="grid grid-cols-7 gap-0.5"
                >
                  {WEEKDAYS.map((weekday) => (
                    <span
                      key={weekday}
                      role="columnheader"
                      className="text-center text-caption text-muted"
                    >
                      {weekday}
                    </span>
                  ))}
                  {monthGrid(month).map((day) => {
                    if (day.slice(0, 7) !== month.slice(0, 7)) {
                      return <span key={day} aria-hidden="true" />;
                    }
                    const selected = day === date;
                    const before =
                      day < today || Boolean(minDate && day < minDate);
                    return (
                      <button
                        key={day}
                        type="button"
                        disabled={before}
                        aria-pressed={selected}
                        aria-label={formatCalendarDay(day)}
                        onClick={() => onDateChange(day)}
                        className={cn(
                          "flex h-11 w-full flex-col items-center justify-center rounded-sm text-body-sm tabular-nums",
                          "transition-colors duration-150 ease-standard outline-none focus-visible:ring-2 focus-visible:ring-accent",
                          before
                            ? "cursor-not-allowed text-subtle"
                            : "hover:bg-surface",
                          selected &&
                            "bg-accent-fill text-accent-foreground hover:bg-accent-fill",
                        )}
                      >
                        <span className="font-medium">
                          {Number(day.slice(8))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {dateOnly ? (
          <div className="flex justify-end">
            <Button size="sm" disabled={!date} onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
              <legend className="text-caption font-medium tracking-wide text-muted uppercase">
                {label} time (India)
              </legend>
              <Button size="sm" disabled={!date} onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
              {DEPARTURE_TIMES.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={slot === time}
                  onClick={() => onTimeChange(slot)}
                  className={cn(
                    "h-9 rounded-pill text-body-sm tabular-nums transition-colors duration-150 ease-standard",
                    slot === time
                      ? "bg-accent-fill text-accent-foreground"
                      : "bg-surface hover:bg-border/60",
                  )}
                >
                  {slot}
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </ResponsivePicker>
  );
}
