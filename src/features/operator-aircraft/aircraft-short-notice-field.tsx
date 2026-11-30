"use client";

import { useQuery } from "@tanstack/react-query";
import { ShortNoticeFields } from "@/components/shared/operator-pricing/short-notice-fields";
import { sourceLabel } from "@/components/shared/operator-pricing/short-notice-editor";
import {
  draftFromView,
  type ShortNoticeDraft,
  type ShortNoticeView,
} from "@/components/shared/operator-pricing/short-notice-schema";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * The "Short-notice pricing" step of the new-aircraft form: the fleet's
 * effective curve, prefilled. The parent keeps the draft and sends
 * `shortNotice` only when it is no longer "inherit".
 */
export function AircraftShortNoticeField({
  draft,
  onChange,
}: {
  /** Null until the user has touched it: the fleet curve is shown as loaded. */
  draft: ShortNoticeDraft | null;
  onChange: (next: ShortNoticeDraft) => void;
}) {
  const view = useQuery({
    queryKey: queryKeys.operatorShortNotice,
    queryFn: () => apiFetch<ShortNoticeView>("operator/pricing/short-notice"),
  });
  return (
    <fieldset className="flex flex-col gap-4 rounded-lg bg-surface p-4">
      <legend className="px-1 text-title">Short-notice pricing</legend>
      {view.isPending ? (
        <Skeleton className="h-40" />
      ) : view.isError ? (
        <p className="text-body-sm text-muted">
          Could not load your fleet curve. The aircraft will follow it once
          saved; change it on the aircraft&apos;s page.
        </p>
      ) : (
        <>
          <p
            className="text-body-sm font-medium"
            data-testid="short-notice-source"
          >
            {sourceLabel(view.data.data)}
          </p>
          <p className="text-body-sm text-muted">
            Estimates for a short-notice departure rise by a multiplier on your
            price. This aircraft follows your fleet curve unless you change it
            here.
          </p>
          <ShortNoticeFields
            value={draft ?? draftFromView(view.data.data)}
            onChange={onChange}
            platformDefault={view.data.data.platformDefault}
            readOnly={!view.data.data.masterEnabled}
            inheritLabel="Use the fleet curve"
          />
        </>
      )}
    </fieldset>
  );
}
