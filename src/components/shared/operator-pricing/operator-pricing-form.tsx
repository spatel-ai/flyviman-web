"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { FormAlert } from "@/components/shared/form-alert";
import { LoadError } from "@/components/shared/load-error";
import { useUnsavedChangesWarning } from "@/components/shared/use-unsaved-changes-warning";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { applyApiError } from "@/lib/api/messages";
import type { Schemas } from "@/lib/api/types";
import {
  LastChangedByFlyviman,
  ReasonField,
  reasonProblem,
  reasonRefusal,
  staleAdminChange,
} from "./flyviman-change";
import {
  fromOperatorPricing,
  OPERATOR_PRICING_ALIASES,
  operatorPricingSchema,
  toOperatorPricingBody,
  type OperatorPricingValues,
} from "./schema";

type Pricing = Schemas["OperatorPricingResponseDto"];

/** Fields the API may name in a validation error, mapped to form fields. */
const FIELDS = [
  "minBillableHours",
  "freeWithinKm",
  "waitingFreeHours",
  "minBillableHoursPer",
  "otherChargeLabel",
] as const;

const MINIMUM_PER = [
  { value: "LEG", label: "Per flight" },
  { value: "DAY", label: "Per day" },
];

interface Target {
  /** Where the defaults are saved (PUT): the operator's own route or the admin one. */
  endpoint: string;
  /** Refetched after a save. */
  queryKey: QueryKey;
  /** Flyviman's changes on the operator's behalf need a reason (CR-3 F3). */
  reasonRequired: boolean;
}

/**
 * Defaults that apply to every aircraft of the organisation unless an
 * aircraft sets its own, loaded from `endpoint`. Each save is a new
 * version, kept for audit (business rule 6); estimates already shown keep
 * the values they used.
 */
export function OperatorPricingForm({
  endpoint,
  queryKey,
  reasonRequired,
  suspended = false,
}: Target & {
  /** A suspended organisation reads its pricing; the API refuses changes. */
  suspended?: boolean;
}) {
  const pricing = useQuery({
    queryKey,
    queryFn: () => apiFetch<Pricing>(endpoint),
  });
  if (pricing.isPending)
    return (
      <div role="status" aria-label="Loading your pricing">
        <Skeleton className="mt-6 h-[150rem]" />
      </div>
    );
  if (pricing.isError) {
    return (
      <LoadError
        what="your pricing"
        error={pricing.error}
        onRetry={() => void pricing.refetch()}
      />
    );
  }
  return (
    <OperatorPricingEditor
      initial={pricing.data.data}
      endpoint={endpoint}
      queryKey={queryKey}
      reasonRequired={reasonRequired}
      suspended={suspended}
    />
  );
}

/** The defaults editor, for values the caller has loaded. */
export function OperatorPricingEditor({
  initial,
  endpoint,
  queryKey,
  reasonRequired,
  suspended = false,
  onSaved,
  onStale,
}: Target & {
  initial: Pricing;
  suspended?: boolean;
  /** Called after a save, for example to close the dialog holding it. */
  onSaved?: () => void;
  /** Called when Flyviman's change is refused because the screen is out of date. */
  onStale?: () => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm<OperatorPricingValues>({
    resolver: zodResolver(operatorPricingSchema),
    defaultValues: fromOperatorPricing(initial),
  });
  useUnsavedChangesWarning(isDirty);
  const save = useMutation({
    mutationFn: (values: OperatorPricingValues) =>
      apiFetch<Pricing>(endpoint, {
        method: "PUT",
        body: {
          ...toOperatorPricingBody(values),
          ...(reasonRequired ? { reason: reason.trim() } : {}),
        },
      }),
    onSuccess: ({ data }) => {
      void queryClient.invalidateQueries({ queryKey });
      reset(fromOperatorPricing(data));
      setReason("");
      toast({ title: "Pricing saved", tone: "success" });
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
      setFormError(
        stale ??
          applyApiError(error, setError, FIELDS, OPERATOR_PRICING_ALIASES),
      );
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) =>
        void handleSubmit((values) => {
          setFormError(null);
          if (reasonRequired) {
            const problem = reasonProblem(reason);
            setReasonError(problem);
            if (problem) return;
          }
          save.mutate(values);
        })(event)
      }
      className="mt-6 flex max-w-reading flex-col gap-6"
    >
      <LastChangedByFlyviman at={initial.lastChangedByFlyvimanAt} />
      <FormAlert message={formError} />
      <Card variant="raised" className="flex flex-col gap-5">
        <h2 className="text-title">Flight time</h2>
        <Input
          label="Minimum billable hours"
          hint="Charged per flight even when it is shorter. Leave empty for Flyviman's default."
          inputMode="decimal"
          error={errors.minBillableHours?.message}
          {...register("minBillableHours")}
        />
        <Controller
          control={control}
          name="minBillableHoursPer"
          render={({ field }) => (
            <Select
              label="The minimum applies"
              hint="Per flight: each flight bills at least the minimum. Per day: the flights of a day together do."
              options={MINIMUM_PER}
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              error={errors.minBillableHoursPer?.message}
            />
          )}
        />
      </Card>
      <Card variant="raised" className="flex flex-col gap-5">
        <h2 className="text-title">Positioning</h2>
        <p className="text-body-sm text-muted">
          Flying to the customer&apos;s airport and back to base, charged as a
          share of the aircraft&apos;s hourly rate.
        </p>
        <Input
          label="Positioning rate (% of hourly rate)"
          inputMode="decimal"
          error={errors.positioningPercent?.message}
          {...register("positioningPercent")}
        />
        <Input
          label="Free positioning distance (km)"
          hint="Positioning within this distance is not charged."
          inputMode="numeric"
          error={errors.freeWithinKm?.message}
          {...register("freeWithinKm")}
        />
      </Card>
      <Card variant="raised" className="flex flex-col gap-5">
        <h2 className="text-title">Airport charges you assume</h2>
        <p className="text-body-sm text-muted">
          Used only where Flyviman has no charges on record for an airport.
        </p>
        <Input
          label="Landing charge (₹)"
          inputMode="decimal"
          error={errors.landingFallback?.message}
          {...register("landingFallback")}
        />
        <Input
          label="Handling charge per stop (₹)"
          inputMode="decimal"
          error={errors.handlingFallback?.message}
          {...register("handlingFallback")}
        />
      </Card>
      <Card variant="raised" className="flex flex-col gap-5">
        <h2 className="text-title">Round trips</h2>
        <p className="text-body-sm text-muted">
          Charged when a customer flies out and back with time away from base.
          Leave a charge empty if you do not make it.
        </p>
        <Input
          label="Waiting at destination, per hour (₹)"
          hint="Per hour on the ground between a same-day outbound and return."
          inputMode="decimal"
          error={errors.waitingHourly?.message}
          {...register("waitingHourly")}
        />
        <Input
          label="Free waiting hours"
          hint="Hours of waiting not charged. Empty means none."
          inputMode="decimal"
          error={errors.waitingFreeHours?.message}
          {...register("waitingFreeHours")}
        />
        <Input
          label="Overnight charge, per night (₹)"
          hint="Per night the aircraft spends away from base."
          inputMode="decimal"
          error={errors.overnight?.message}
          {...register("overnight")}
        />
        <Input
          label="Crew charge, per night (₹)"
          hint="Crew allowance and accommodation. Enter 0 if it is in the overnight charge."
          inputMode="decimal"
          error={errors.crewNight?.message}
          {...register("crewNight")}
        />
      </Card>
      <Card variant="raised" className="flex flex-col gap-5">
        <h2 className="text-title">Trip charges</h2>
        <p className="text-body-sm text-muted">
          Added to every estimate, per flight of the customer. Leave a charge
          empty if you do not make it.
        </p>
        <Input
          label="Fuel surcharge, per flight (₹)"
          inputMode="decimal"
          error={errors.fuelSurcharge?.message}
          {...register("fuelSurcharge")}
        />
        <Input
          label="Permits, per flight (₹)"
          inputMode="decimal"
          error={errors.permit?.message}
          {...register("permit")}
        />
        <Input
          label="Navigation charges, per flight (₹)"
          inputMode="decimal"
          error={errors.navigation?.message}
          {...register("navigation")}
        />
        <Input
          label="Other charge, per trip (₹)"
          hint="One more charge, once per trip, shown to customers under the name below."
          inputMode="decimal"
          error={errors.otherCharge?.message}
          {...register("otherCharge")}
        />
        <Input
          label="Name of the other charge"
          hint="For example Catering. Needed when there is an other charge."
          error={errors.otherChargeLabel?.message}
          {...register("otherChargeLabel")}
        />
      </Card>
      {reasonRequired ? (
        <ReasonField
          value={reason}
          onChange={(value) => {
            setReason(value);
            setReasonError(null);
          }}
          error={reasonError}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="submit"
          loading={save.isPending}
          disabled={!isDirty || suspended}
          aria-describedby={suspended ? "pricing-suspended" : undefined}
        >
          Save pricing
        </Button>
        {suspended && (
          <p id="pricing-suspended" className="text-body-sm text-muted">
            Pricing cannot be changed while your organisation is suspended.
          </p>
        )}
      </div>
    </form>
  );
}
