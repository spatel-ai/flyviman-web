import {
  DEFAULT_CURVE,
  type ShortNoticeCurve,
} from "@/components/shared/operator-pricing/short-notice-schema";

/** The stored config of a SHORT_NOTICE rule, read defensively. */
export function curveFromConfig(
  config: Record<string, unknown> | undefined,
): ShortNoticeCurve | null {
  if (!config || typeof config.enabled !== "boolean") return null;
  const raw = Array.isArray(config.steps) ? config.steps : [];
  const steps = raw
    .filter(
      (step): step is { minDays: number; factor: number } =>
        typeof step?.minDays === "number" && typeof step?.factor === "number",
    )
    .map((step) => ({ minDays: step.minDays, factor: step.factor }));
  return { enabled: config.enabled, steps };
}

/** "Off", or "On, from 14 days, up to ×2". */
export function describeShortNotice(config: Record<string, unknown>): string {
  const curve = curveFromConfig(config);
  if (!curve) return "Not set";
  if (!curve.enabled) return "Off";
  if (curve.steps.length === 0) return "On, no steps";
  const days = Math.max(...curve.steps.map((step) => step.minDays));
  const top = Math.max(...curve.steps.map((step) => step.factor));
  return `On, from ${days} days, up to ×${top}`;
}

/** Charter and helicopter only: short-notice pricing never applies to air ambulance. */
export const SHORT_NOTICE_CATEGORIES = [
  "TURBOPROP",
  "LIGHT_JET",
  "MIDSIZE_JET",
  "HEAVY_JET",
  "HELICOPTER",
] as const;

export { DEFAULT_CURVE };
