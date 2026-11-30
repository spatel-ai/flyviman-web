"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  checkDraft,
  chartBars,
  DEFAULT_CURVE,
  draftFromCurve,
  exampleLine,
  MAX_STEPS,
  presetCurve,
  PRESET_LABELS,
  sortRows,
  windowDays,
  type PresetId,
  type ShortNoticeCurve,
  type ShortNoticeDraft,
  type ShortNoticeRow,
} from "./short-notice-schema";

const FIELD =
  "h-10 w-full rounded-sm border border-border-control bg-surface px-3 text-body tabular-nums text-foreground disabled:cursor-not-allowed disabled:border-border disabled:text-muted aria-[invalid=true]:border-danger";

/** The bars of the curve by days before departure, in design tokens only. */
export function ShortNoticeChart({ curve }: { curve: ShortNoticeCurve }) {
  const bars = chartBars(curve);
  const width = 300;
  const height = 80;
  const slot = width / bars.length;
  const summary = curve.enabled
    ? `Multiplier by days before departure: ${bars
        .filter(
          (bar, index) => index === 0 || bar.factor !== bars[index - 1].factor,
        )
        .map((bar) => `from ${bar.days} days ${bar.factor.toFixed(2)}`)
        .join(", ")}.`
    : "Short-notice pricing is off. Prices do not change.";
  return (
    <figure className="flex flex-col gap-1">
      <svg
        role="img"
        aria-label={summary}
        viewBox={`0 0 ${width} ${height}`}
        className="h-24 w-full max-w-sm"
        preserveAspectRatio="none"
      >
        <line
          x1="0"
          x2={width}
          y1={height - 0.5}
          y2={height - 0.5}
          className="stroke-border"
        />
        {bars.map((bar, index) => (
          <rect
            key={bar.days}
            data-testid="short-notice-bar"
            data-days={bar.days}
            x={index * slot + 0.5}
            width={Math.max(slot - 1, 1)}
            y={height - bar.height * (height - 2)}
            height={bar.height * (height - 2)}
            className={bar.factor > 1 ? "fill-accent" : "fill-border-control"}
          />
        ))}
      </svg>
      <figcaption className="flex max-w-sm justify-between text-caption text-muted">
        <span>{bars[0].days} days before</span>
        <span>Departure day</span>
      </figcaption>
    </figure>
  );
}

/**
 * The curve editor, without a save button: the window field, the steps
 * table, presets, a live chart and a worked example. Shared by the
 * operator and admin portals and by the new-aircraft form. `value` is kept
 * by the caller so each can save it its own way.
 */
export function ShortNoticeFields({
  value,
  onChange,
  platformDefault = DEFAULT_CURVE,
  readOnly = false,
  allowInherit = true,
  inheritLabel,
  toggleLabel = "Charge more for short-notice departures",
  inheritedHidden = false,
}: {
  value: ShortNoticeDraft;
  onChange: (next: ShortNoticeDraft) => void;
  platformDefault?: ShortNoticeCurve;
  readOnly?: boolean;
  /** Offer "Use the default" (not for the platform curve itself). */
  allowInherit?: boolean;
  inheritLabel?: string;
  toggleLabel?: string;
  /** The curve it would inherit is not known here; show no table or chart. */
  inheritedHidden?: boolean;
}) {
  const check = checkDraft(value);
  const edit = (next: Partial<ShortNoticeDraft>) =>
    onChange({ ...value, inherit: false, ...next });
  const setRow = (index: number, patch: Partial<ShortNoticeRow>) =>
    edit({
      rows: value.rows.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    });
  const apply = (id: PresetId) => {
    if (id === "inherit") onChange({ ...value, inherit: true });
    else if (id === "off") edit({ enabled: false });
    else onChange(draftFromCurve(presetCurve(id, platformDefault)));
  };
  const window = windowDays(value);
  const presets = (Object.keys(PRESET_LABELS) as PresetId[]).filter(
    (id) => allowInherit || id !== "inherit",
  );
  const hideDetail = value.inherit && inheritedHidden;
  const disabled = readOnly;

  return (
    <div className="flex flex-col gap-5">
      {readOnly ? null : (
        <div role="group" aria-label="Presets" className="flex flex-wrap gap-2">
          {presets.map((id) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => apply(id)}
            >
              {id === "inherit" && inheritLabel
                ? inheritLabel
                : PRESET_LABELS[id]}
            </Button>
          ))}
        </div>
      )}
      <Checkbox
        label={toggleLabel}
        checked={value.enabled}
        disabled={readOnly}
        onCheckedChange={(checked) => edit({ enabled: checked === true })}
      />
      {hideDetail ? (
        <p className="text-body-sm text-muted">
          The curve you inherit is shown after you save.
        </p>
      ) : (
        <>
          <div className="flex max-w-xs flex-col gap-1.5">
            <label
              htmlFor="short-notice-window"
              className="text-body-sm font-medium"
            >
              Applies from N days before departure
            </label>
            <input
              id="short-notice-window"
              inputMode="numeric"
              className={FIELD}
              disabled={disabled || !value.enabled}
              value={window === null ? "" : String(window)}
              onChange={(event) => {
                const text = event.target.value.replace(/\s/g, "");
                const rows = sortRows(value.rows);
                if (rows.length === 0) {
                  edit({ rows: [{ minDays: text, factor: "1.0" }] });
                } else {
                  edit({
                    rows: [{ ...rows[0], minDays: text }, ...rows.slice(1)],
                  });
                }
              }}
            />
            <p className="text-caption text-muted">
              Earlier than this, the price is not changed.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <table className="w-full max-w-md text-body-sm">
              <caption className="sr-only">
                Multiplier by days before departure
              </caption>
              <thead>
                <tr className="text-left text-muted">
                  <th scope="col" className="pb-1 font-medium">
                    Days before departure
                  </th>
                  <th scope="col" className="pb-1 font-medium">
                    Multiplier
                  </th>
                  <th scope="col" className="pb-1">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {value.rows.map((row, index) => {
                  const errors = check.rowErrors[index] ?? {};
                  return (
                    <tr key={index} className="align-top">
                      <td className="pr-2 pb-2">
                        <input
                          aria-label={`Step ${index + 1}, days before departure`}
                          inputMode="numeric"
                          className={cn(FIELD)}
                          disabled={disabled || !value.enabled}
                          aria-invalid={errors.minDays ? true : undefined}
                          value={row.minDays}
                          onChange={(event) =>
                            setRow(index, { minDays: event.target.value })
                          }
                          onBlur={() => edit({ rows: sortRows(value.rows) })}
                        />
                        {errors.minDays ? (
                          <p role="alert" className="text-caption text-danger">
                            {errors.minDays}
                          </p>
                        ) : null}
                      </td>
                      <td className="pr-2 pb-2">
                        <input
                          aria-label={`Step ${index + 1}, multiplier`}
                          inputMode="decimal"
                          className={FIELD}
                          disabled={disabled || !value.enabled}
                          aria-invalid={errors.factor ? true : undefined}
                          value={row.factor}
                          onChange={(event) =>
                            setRow(index, { factor: event.target.value })
                          }
                        />
                        {errors.factor ? (
                          <p role="alert" className="text-caption text-danger">
                            {errors.factor}
                          </p>
                        ) : null}
                      </td>
                      <td className="pb-2">
                        {disabled ? null : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            aria-label={`Remove step ${index + 1}`}
                            onClick={() =>
                              edit({
                                rows: value.rows.filter((_, i) => i !== index),
                              })
                            }
                          >
                            Remove
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {check.formError ? (
              <p role="alert" className="text-body-sm text-danger">
                {check.formError}
              </p>
            ) : null}
            {disabled || value.rows.length >= MAX_STEPS ? null : (
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    edit({
                      rows: [...value.rows, { minDays: "", factor: "" }],
                    })
                  }
                >
                  Add a step
                </Button>
              </div>
            )}
            <p className="text-caption text-muted">
              A step applies from its day until the next step. Several
              multipliers are not added together: the highest step reached is
              used.
            </p>
          </div>
          {check.warning ? (
            <p role="status" className="text-body-sm text-warning">
              {check.warning}
            </p>
          ) : null}
          {check.curve ? (
            <div className="flex flex-col gap-2">
              <ShortNoticeChart curve={check.curve} />
              <p className="text-body-sm text-muted">
                {exampleLine(check.curve)}
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
