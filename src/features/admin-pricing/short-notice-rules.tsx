"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FormAlert } from "@/components/shared/form-alert";
import { LoadError } from "@/components/shared/load-error";
import { ShortNoticeFields } from "@/components/shared/operator-pricing/short-notice-fields";
import {
  checkDraft,
  draftFromCurve,
  type ShortNoticeDraft,
} from "@/components/shared/operator-pricing/short-notice-schema";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { messageFor } from "@/lib/api/messages";
import { queryKeys } from "@/lib/api/query-keys";
import type { AircraftCategory } from "@/lib/api/types";
import {
  CATEGORY_LABELS,
  listIsStale,
  REASON_MAX,
  REASON_MIN,
  type PricingRule,
} from "@/lib/pricing-rules";
import {
  curveFromConfig,
  DEFAULT_CURVE,
  describeShortNotice,
  SHORT_NOTICE_CATEGORIES,
} from "./short-notice-rules-schema";

type Target = { scope: "PLATFORM" } | { scope: "CATEGORY"; category: string };

const isShortNotice = (rule: PricingRule) =>
  (rule.type as string) === "SHORT_NOTICE";

/**
 * The platform and category short-notice curves (CR-4), with a master
 * switch per category. They are ordinary pricing rules of type SHORT_NOTICE,
 * so each change is a new version with a reason, kept in the audit record.
 * An "off" at the platform or a category wins over every operator's curve.
 */
export function ShortNoticeRules() {
  const [target, setTarget] = useState<Target | null>(null);
  const rules = useQuery({
    queryKey: queryKeys.adminPricingRules({ view: "short-notice" }),
    queryFn: () =>
      apiFetch<PricingRule[]>("admin/pricing-rules", {
        query: { active: "true", type: "SHORT_NOTICE", pageSize: 50 },
      }),
  });
  if (rules.isPending) return <Skeleton className="mt-6 h-64" />;
  if (rules.isError) {
    return (
      <div className="mt-6">
        <LoadError
          what="short-notice pricing"
          error={rules.error}
          onRetry={() => void rules.refetch()}
        />
      </div>
    );
  }
  const current = rules.data.data.filter(isShortNotice);
  const platform = current.find((rule) => rule.scope === "PLATFORM") ?? null;
  const byCategory = new Map(
    current
      .filter((rule) => rule.scope === "CATEGORY")
      .map((rule) => [rule.scopeRef, rule]),
  );
  const ruleFor = (t: Target) =>
    t.scope === "PLATFORM" ? platform : (byCategory.get(t.category) ?? null);

  return (
    <Card
      variant="raised"
      role="region"
      aria-label="Short-notice pricing"
      className="mt-6 flex flex-col gap-4"
    >
      <h2 className="text-title">Short-notice pricing</h2>
      <p className="max-w-reading text-body-sm text-muted">
        Charter and helicopter estimates rise as departure nears. A curve for a
        category replaces the one for all aircraft. Turning it off for a
        category, or for all aircraft, wins over every operator&apos;s curve.
        Scheduled flights, empty legs and air ambulance are never changed.
      </p>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Applies to</TableHeaderCell>
            <TableHeaderCell>Setting</TableHeaderCell>
            <TableHeaderCell>
              <span className="sr-only">Actions</span>
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {[
            { scope: "PLATFORM" } as Target,
            ...SHORT_NOTICE_CATEGORIES.map((category): Target => ({
              scope: "CATEGORY",
              category,
            })),
          ].map((t) => {
            const rule = ruleFor(t);
            const name =
              t.scope === "PLATFORM"
                ? "All aircraft"
                : CATEGORY_LABELS[t.category as AircraftCategory];
            return (
              <TableRow key={t.scope === "PLATFORM" ? "all" : t.category}>
                <TableCell className="font-medium">{name}</TableCell>
                <TableCell className="tabular-nums">
                  {rule
                    ? describeShortNotice(rule.config)
                    : t.scope === "PLATFORM"
                      ? "Not set"
                      : "Uses the curve for all aircraft"}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="secondary"
                    className="h-10"
                    aria-label={`Change short-notice pricing for ${name.toLowerCase()}`}
                    onClick={() => setTarget(t)}
                  >
                    Change
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Dialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
      >
        <DialogContent
          title="Short-notice pricing"
          description="Takes effect for new estimates at once. Estimates already given keep the curve they were made with."
          className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        >
          {target ? (
            <RuleForm
              target={target}
              rule={ruleFor(target)}
              platform={platform}
              onDone={() => setTarget(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function RuleForm({
  target,
  rule,
  platform,
  onDone,
}: {
  target: Target;
  rule: PricingRule | null;
  platform: PricingRule | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const name =
    target.scope === "PLATFORM"
      ? "all aircraft"
      : CATEGORY_LABELS[target.category as AircraftCategory].toLowerCase();
  // Shown first: this level's curve, else what it falls back to.
  const shown =
    curveFromConfig(rule?.config) ??
    (target.scope === "CATEGORY" ? curveFromConfig(platform?.config) : null) ??
    DEFAULT_CURVE;
  const [draft, setDraft] = useState<ShortNoticeDraft>(draftFromCurve(shown));
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const canInherit = target.scope === "CATEGORY" && rule !== null;

  const save = useMutation({
    mutationFn: async () => {
      const text = reason.trim();
      if (draft.inherit && rule) {
        return apiFetch<PricingRule>(
          `admin/pricing-rules/${rule.id}/deactivate`,
          { method: "POST", body: { reason: text } },
        );
      }
      const curve = checkDraft(draft).curve;
      if (!curve) throw new Error("invalid");
      return rule
        ? apiFetch<PricingRule>(`admin/pricing-rules/${rule.id}`, {
            method: "PATCH",
            body: { config: curve, reason: text },
          })
        : apiFetch<PricingRule>("admin/pricing-rules", {
            method: "POST",
            body: {
              type: "SHORT_NOTICE",
              scope: target.scope,
              scopeRef: target.scope === "CATEGORY" ? target.category : null,
              config: curve,
              reason: text,
            },
          });
    },
    onSuccess: () => {
      toast({ title: "Short-notice pricing saved", tone: "success" });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.adminPricingRulesAll,
      });
      onDone();
    },
    onError: (error) => {
      if (listIsStale(error)) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.adminPricingRulesAll,
        });
      }
      setFormError(messageFor(error));
    },
  });

  function submit() {
    setFormError(null);
    if (!draft.inherit && !checkDraft(draft).curve) return;
    const length = reason.trim().length;
    if (length < REASON_MIN || length > REASON_MAX) {
      setReasonError(`Say why, in ${REASON_MIN} to ${REASON_MAX} characters.`);
      return;
    }
    setReasonError(null);
    save.mutate();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body-sm font-medium">
        Short-notice pricing for {name}
      </p>
      <FormAlert message={formError} />
      <ShortNoticeFields
        value={draft}
        onChange={setDraft}
        platformDefault={curveFromConfig(platform?.config) ?? DEFAULT_CURVE}
        allowInherit={canInherit}
        inheritLabel="Use the curve for all aircraft"
        toggleLabel={`Short-notice pricing is on for ${name}`}
        inheritedHidden
      />
      <Textarea
        label="Reason"
        hint="Kept in the audit record with the change."
        rows={2}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setReasonError(null);
        }}
        error={reasonError ?? undefined}
      />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" className="h-10">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="button"
          className="h-10"
          loading={save.isPending}
          onClick={submit}
        >
          Save new version
        </Button>
      </DialogFooter>
    </div>
  );
}
