import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/errors";
import { formatDateTime } from "@/lib/format/date";

/** The API's limits for the reason Flyviman gives (CR-3 F3). */
export const REASON_MIN = 10;
export const REASON_MAX = 500;

/** The message for a reason the API would refuse, or null when it is fine. */
export function reasonProblem(value: string): string | null {
  const length = value.trim().length;
  if (length < REASON_MIN || length > REASON_MAX) {
    return `Say why, in ${REASON_MIN} to ${REASON_MAX} characters.`;
  }
  return null;
}

/**
 * Why Flyviman changes an operator's rates on its behalf. Kept in the audit
 * record and sent to the operator's administrators with the date; the new
 * amounts are not in the message.
 */
export function ReasonField({
  value,
  onChange,
  error,
  hint = "Kept in the audit record and sent to the operator's administrators. Do not include amounts: the operator sees them on its pricing page.",
}: {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  hint?: string;
}) {
  return (
    <Textarea
      label="Reason for the change"
      hint={hint}
      rows={3}
      maxLength={REASON_MAX}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error ?? undefined}
    />
  );
}

/** "Last changed by Flyviman on …", when Flyviman has changed these values. */
export function LastChangedByFlyviman({ at }: { at: string | null }) {
  if (!at) return null;
  return (
    <p className="text-body-sm text-muted">
      Last changed by Flyviman on {formatDateTime(at)}.
    </p>
  );
}

/**
 * The form message for a refused admin change that the screen no longer
 * reflects (the operator is no longer approved, or the aircraft is gone),
 * or null for any other error.
 */
export function staleAdminChange(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === "OPERATOR_NOT_APPROVED") {
    return "This operator is no longer approved, so its rates cannot be changed.";
  }
  if (error.code === "NOT_FOUND") {
    return "This aircraft is no longer the operator's.";
  }
  return null;
}

/**
 * The message for a reason the API refused (it also refuses control and
 * text-direction characters), or null when the reason was not the problem.
 */
export function reasonRefusal(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") {
    return null;
  }
  return error.details.some((detail) => detail.field === "reason")
    ? `Use plain text of ${REASON_MIN} to ${REASON_MAX} characters, without control or text-direction characters.`
    : null;
}
