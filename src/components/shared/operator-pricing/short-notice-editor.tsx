"use client";

import {
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { FormAlert } from "@/components/shared/form-alert";
import { LoadError } from "@/components/shared/load-error";
import { useUnsavedChangesWarning } from "@/components/shared/use-unsaved-changes-warning";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { messageFor } from "@/lib/api/messages";
import {
  ReasonField,
  reasonProblem,
  reasonRefusal,
  staleAdminChange,
} from "./flyviman-change";
import { ShortNoticeFields } from "./short-notice-fields";
import {
  checkDraft,
  draftFromView,
  toBody,
  type ShortNoticeDraft,
  type ShortNoticeSource,
  type ShortNoticeView,
} from "./short-notice-schema";

/** Where the curve in force comes from, in words. */
export function sourceLabel(
  view: ShortNoticeView,
  who: "own" | "operator" = "own",
): string {
  if (!view.masterEnabled) return "Turned off by Flyviman";
  const labels: Record<ShortNoticeSource, string> =
    who === "own"
      ? {
          AIRCRAFT: "Using this aircraft's own curve",
          OPERATOR: "Using your fleet curve",
          CATEGORY: "Using Flyviman's default",
          PLATFORM: "Using Flyviman's default",
        }
      : {
          AIRCRAFT: "Using this aircraft's own curve",
          OPERATOR: "Using the operator's fleet curve",
          CATEGORY: "Using Flyviman's default",
          PLATFORM: "Using Flyviman's default",
        };
  return labels[view.effective.source];
}

/**
 * The short-notice curve at one level (the fleet, or one aircraft),
 * loaded from `endpoint` and saved to it. Operators save without a reason;
 * Flyviman's changes on their behalf need one (`reasonRequired`).
 */
export function ShortNoticeCard({
  endpoint,
  queryKey,
  reasonRequired,
  readOnly = false,
  title = "Short-notice pricing",
  description,
  level = "fleet",
  who = "own",
  onSaved,
  onStale,
}: {
  endpoint: string;
  queryKey: QueryKey;
  reasonRequired: boolean;
  /** Shown but not changeable (suspended, not allowed, or not approved). */
  readOnly?: boolean;
  title?: string;
  description?: string;
  level?: "fleet" | "aircraft";
  who?: "own" | "operator";
  onSaved?: () => void;
  onStale?: () => void;
}) {
  const view = useQuery({
    queryKey,
    queryFn: () => apiFetch<ShortNoticeView>(endpoint),
  });
  const heading = <h2 className="text-title">{title}</h2>;
  if (view.isPending) {
    return (
      <div role="status" aria-label="Loading short-notice pricing">
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (view.isError) {
    return (
      <LoadError
        what="short-notice pricing"
        error={view.error}
        onRetry={() => void view.refetch()}
      />
    );
  }
  return (
    <Card
      variant="raised"
      role="region"
      aria-label={title}
      className="flex flex-col gap-4"
    >
      {heading}
      <ShortNoticeBody
        // A refetch after a save, or another change, starts the form afresh.
        key={JSON.stringify(view.data.data)}
        view={view.data.data}
        endpoint={endpoint}
        queryKey={queryKey}
        reasonRequired={reasonRequired}
        readOnly={readOnly}
        description={description}
        level={level}
        who={who}
        onSaved={onSaved}
        onStale={onStale}
      />
    </Card>
  );
}

function ShortNoticeBody({
  view,
  endpoint,
  queryKey,
  reasonRequired,
  readOnly,
  description,
  level,
  who,
  onSaved,
  onStale,
}: {
  view: ShortNoticeView;
  endpoint: string;
  queryKey: QueryKey;
  reasonRequired: boolean;
  readOnly: boolean;
  description?: string;
  level: "fleet" | "aircraft";
  who: "own" | "operator";
  onSaved?: () => void;
  onStale?: () => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const initial = draftFromView(view);
  const [draft, setDraft] = useState<ShortNoticeDraft>(initial);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  useUnsavedChangesWarning(dirty);
  // Flyviman has switched it off: nothing below it can be changed.
  const locked = readOnly || !view.masterEnabled;

  const save = useMutation({
    mutationFn: (body: object) =>
      apiFetch<ShortNoticeView>(endpoint, {
        method: "PUT",
        body: { ...body, ...(reasonRequired ? { reason: reason.trim() } : {}) },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      toast({ title: "Short-notice pricing saved", tone: "success" });
      setReason("");
      onSaved?.();
    },
    onError: (error) => {
      const refused = reasonRequired ? reasonRefusal(error) : null;
      if (refused) {
        setReasonError(refused);
        return;
      }
      const stale = reasonRequired ? staleAdminChange(error) : null;
      if (stale) {
        void queryClient.invalidateQueries({ queryKey });
        onStale?.();
      }
      setFormError(stale ?? messageFor(error));
    },
  });

  function submit() {
    setFormError(null);
    const check = checkDraft(draft);
    if (!draft.inherit && !check.curve) return;
    if (reasonRequired) {
      const problem = reasonProblem(reason);
      setReasonError(problem);
      if (problem) return;
    }
    const body = toBody(draft, check.curve);
    if (body) save.mutate(body);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body-sm font-medium" data-testid="short-notice-source">
        {sourceLabel(view, who)}
      </p>
      <p className="max-w-reading text-body-sm text-muted">
        {description ??
          (level === "fleet"
            ? "Estimates for a short-notice departure rise by a multiplier on your price. Aircraft without a curve of their own follow this one. Quotes you send are never changed."
            : "Estimates for a short-notice departure rise by a multiplier on your price. Without a curve of its own, this aircraft follows your fleet curve.")}
      </p>
      {!view.masterEnabled ? (
        <p role="status" className="text-body-sm text-muted">
          Flyviman has turned short-notice pricing off for this
          {level === "fleet"
            ? " category or for all aircraft"
            : " aircraft's category"}
          , so your curve does not apply and cannot be changed. Prices stay as
          you set them.
        </p>
      ) : null}
      <FormAlert message={formError} />
      <ShortNoticeFields
        value={draft}
        onChange={(next) => {
          setFormError(null);
          setDraft(next);
        }}
        platformDefault={view.platformDefault}
        readOnly={locked}
        inheritLabel={
          level === "aircraft" ? "Use the fleet curve" : "Use the default"
        }
        inheritedHidden={view.own !== null}
      />
      {reasonRequired && !locked ? (
        <ReasonField
          value={reason}
          onChange={(value) => {
            setReason(value);
            setReasonError(null);
          }}
          error={reasonError}
        />
      ) : null}
      {locked ? null : (
        <div>
          <Button
            type="button"
            loading={save.isPending}
            disabled={!dirty}
            onClick={submit}
          >
            Save short-notice pricing
          </Button>
        </div>
      )}
    </div>
  );
}
