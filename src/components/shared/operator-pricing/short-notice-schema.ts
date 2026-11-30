import { z } from "zod";
import { formatMoney } from "@/lib/format/money";

/**
 * Short-notice pricing (CR-4): a curve of factors by days before departure.
 * Limits mirror the API's rule config; the API remains the judge.
 *
 * TODO-merge: these shapes are typed locally from the CR-4 contract
 * (BRIEF-cr4.md). After the merger regenerates the API types, replace them
 * with the generated schemas (`ShortNoticeView`).
 */
export interface ShortNoticeStep {
  minDays: number;
  factor: number;
}

export interface ShortNoticeCurve {
  enabled: boolean;
  steps: ShortNoticeStep[];
}

export type ShortNoticeSource =
  "AIRCRAFT" | "OPERATOR" | "CATEGORY" | "PLATFORM";

export interface ShortNoticeView {
  /** The curve set at this level; null when it inherits. */
  own: ShortNoticeCurve | null;
  effective: ShortNoticeCurve & { source: ShortNoticeSource };
  /** False when Flyviman has switched the rule off for this category or for all. */
  masterEnabled: boolean;
  platformDefault: ShortNoticeCurve;
}

export const MAX_STEPS = 12;
export const MAX_DAYS = 365;
export const MIN_FACTOR = 1;
export const MAX_FACTOR = 3;

/** What the form holds: text as typed, so a half-typed number is not lost. */
export interface ShortNoticeRow {
  minDays: string;
  factor: string;
}

export interface ShortNoticeDraft {
  /** True: no curve of its own; the next level up applies. */
  inherit: boolean;
  enabled: boolean;
  rows: ShortNoticeRow[];
}

/** The platform default (contract), used until the API's own is known. */
export const DEFAULT_CURVE: ShortNoticeCurve = {
  enabled: true,
  steps: [
    { minDays: 14, factor: 1 },
    { minDays: 10, factor: 1.2 },
    { minDays: 7, factor: 1.3 },
    { minDays: 4, factor: 1.4 },
    { minDays: 2, factor: 1.5 },
    { minDays: 1, factor: 1.8 },
    { minDays: 0, factor: 2 },
  ],
};

export type PresetId = "default" | "month" | "week" | "off" | "inherit";

export const PRESET_LABELS: Record<PresetId, string> = {
  default: "2 weeks (default)",
  month: "1 month",
  week: "1 week",
  off: "Off",
  inherit: "Use the default",
};

const MONTH: ShortNoticeStep[] = [
  { minDays: 30, factor: 1 },
  { minDays: 3, factor: 1.5 },
  { minDays: 0, factor: 2 },
];
const WEEK: ShortNoticeStep[] = [
  { minDays: 7, factor: 1 },
  { minDays: 0, factor: 1.3 },
];

const rowSchema = z.object({
  minDays: z
    .string()
    .trim()
    .regex(/^\d+$/, "Whole days, for example 7.")
    .refine((value) => Number(value) <= MAX_DAYS, `At most ${MAX_DAYS} days.`),
  factor: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "A multiplier such as 1.4, to two decimals.")
    .refine(
      (value) => Number(value) >= MIN_FACTOR && Number(value) <= MAX_FACTOR,
      `Between ${MIN_FACTOR.toFixed(2)} and ${MAX_FACTOR.toFixed(2)}.`,
    ),
});

export const shortNoticeSchema = z
  .object({
    enabled: z.boolean(),
    rows: z.array(rowSchema).max(MAX_STEPS, `At most ${MAX_STEPS} steps.`),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<number>();
    value.rows.forEach((row, index) => {
      const days = Number(row.minDays);
      if (!Number.isInteger(days)) return;
      if (seen.has(days)) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", index, "minDays"],
          message: "Each step needs its own number of days.",
        });
      }
      seen.add(days);
    });
    if (value.enabled && value.rows.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["rows"],
        message: "Add at least one step, or turn short-notice pricing off.",
      });
    }
  });

export function toRows(steps: ShortNoticeStep[]): ShortNoticeRow[] {
  return steps.map((step) => ({
    minDays: String(step.minDays),
    factor: step.factor.toFixed(2).replace(/0$/, ""),
  }));
}

/** The draft for a loaded view: its own curve, or the inherited one shown as is. */
export function draftFromView(view: ShortNoticeView): ShortNoticeDraft {
  const shown = view.own ?? view.effective;
  return {
    inherit: view.own === null,
    enabled: shown.enabled,
    rows: toRows(shown.steps),
  };
}

export function draftFromCurve(curve: ShortNoticeCurve): ShortNoticeDraft {
  return { inherit: false, enabled: curve.enabled, rows: toRows(curve.steps) };
}

/** Rows highest first, rows without a whole number of days last. */
export function sortRows(rows: ShortNoticeRow[]): ShortNoticeRow[] {
  return [...rows].sort((a, b) => {
    const x = /^\d+$/.test(a.minDays.trim()) ? Number(a.minDays) : -1;
    const y = /^\d+$/.test(b.minDays.trim()) ? Number(b.minDays) : -1;
    return y - x;
  });
}

export function presetCurve(
  id: Exclude<PresetId, "inherit" | "off">,
  platformDefault: ShortNoticeCurve = DEFAULT_CURVE,
): ShortNoticeCurve {
  if (id === "default") return { ...platformDefault, enabled: true };
  return { enabled: true, steps: id === "month" ? MONTH : WEEK };
}

export interface DraftCheck {
  /** Set when every field is valid. Steps are sorted, highest days first. */
  curve: ShortNoticeCurve | null;
  /** Messages by row index and field. */
  rowErrors: Record<number, Partial<Record<keyof ShortNoticeRow, string>>>;
  /** Problems with the table as a whole. */
  formError: string | null;
  /** Advice, not a refusal. */
  warning: string | null;
}

/** Checks the draft as the API would, and says what is wrong where. */
export function checkDraft(draft: ShortNoticeDraft): DraftCheck {
  const result = shortNoticeSchema.safeParse({
    enabled: draft.enabled,
    rows: draft.rows,
  });
  if (result.success) {
    const steps = result.data.rows
      .map((row) => ({
        minDays: Number(row.minDays),
        factor: Number(row.factor),
      }))
      .sort((a, b) => b.minDays - a.minDays);
    const curve = { enabled: draft.enabled, steps };
    return {
      curve,
      rowErrors: {},
      formError: null,
      warning: dropWarning(curve),
    };
  }
  const rowErrors: DraftCheck["rowErrors"] = {};
  let formError: string | null = null;
  for (const issue of result.error.issues) {
    if (issue.path[0] === "rows" && typeof issue.path[1] === "number") {
      const field = issue.path[2] as keyof ShortNoticeRow;
      (rowErrors[issue.path[1]] ??= {})[field] ??= issue.message;
    } else {
      formError ??= issue.message;
    }
  }
  return { curve: null, rowErrors, formError, warning: null };
}

/** A factor that falls as departure nears is allowed but probably a mistake. */
export function dropWarning(curve: ShortNoticeCurve): string | null {
  const steps = [...curve.steps].sort((a, b) => b.minDays - a.minDays);
  for (let i = 1; i < steps.length; i += 1) {
    if (steps[i].factor < steps[i - 1].factor) {
      return `The multiplier drops from ${steps[i - 1].factor.toFixed(2)} to ${steps[i].factor.toFixed(2)} closer to departure. Check this is what you want.`;
    }
  }
  return null;
}

/** The factor for a departure `days` days away; 1 when no step applies. */
export function factorFor(curve: ShortNoticeCurve, days: number): number {
  if (!curve.enabled) return 1;
  let best: ShortNoticeStep | null = null;
  for (const step of curve.steps) {
    if (step.minDays <= days && (!best || step.minDays > best.minDays)) {
      best = step;
    }
  }
  return best ? best.factor : 1;
}

/** "N days before departure" the curve starts to apply, or null when none. */
export function windowDays(draft: ShortNoticeDraft): number | null {
  const days = draft.rows
    .map((row) => (/^\d+$/.test(row.minDays.trim()) ? Number(row.minDays) : -1))
    .filter((value) => value >= 0);
  return days.length ? Math.max(...days) : null;
}

export interface ChartBar {
  days: number;
  factor: number;
  /** Bar height as a share of the chart, 0 to 1. */
  height: number;
}

/**
 * One bar per day from the start of the window to departure day, tallest
 * on the left, so the picture reads as time running out. The scale tops out
 * at the highest factor, never below 1.5, so a gentle curve is not stretched.
 */
export function chartBars(curve: ShortNoticeCurve, maxBars = 31): ChartBar[] {
  const span = Math.max(...curve.steps.map((step) => step.minDays), 0);
  const first = Math.min(Math.max(span + 1, 8), maxBars) - 1;
  const factors = Array.from({ length: first + 1 }, (_, index) =>
    factorFor(curve, first - index),
  );
  const top = Math.max(...factors, 1.5);
  return factors.map((factor, index) => ({
    days: first - index,
    factor,
    height: factor / top,
  }));
}

export const EXAMPLE_PRICE_MINOR = 10_000_000;
export const EXAMPLE_DAYS = 5;

/** "Example: ₹1,00,000 operator price, departing in 5 days → ₹1,40,000". */
export function exampleLine(
  curve: ShortNoticeCurve,
  days = EXAMPLE_DAYS,
): string {
  const before = formatMoney(EXAMPLE_PRICE_MINOR, "INR", {
    dropZeroDecimals: true,
  });
  const after = formatMoney(
    Math.round(EXAMPLE_PRICE_MINOR * factorFor(curve, days)),
    "INR",
    { dropZeroDecimals: true },
  );
  return `Example: ${before} operator price, departing in ${days} days → ${after}`;
}

/** The PUT body for a draft that passed `checkDraft`. */
export function toBody(
  draft: ShortNoticeDraft,
  curve: ShortNoticeCurve | null,
): { inherit: true } | ShortNoticeCurve | null {
  if (draft.inherit) return { inherit: true };
  return curve;
}
