"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { FormAlert } from "@/components/shared/form-alert";
import { LoadError } from "@/components/shared/load-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { hintWithTyped } from "@/lib/format/money";
import { LocationField } from "@/components/shared/location-field";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api/client";
import { applyApiError } from "@/lib/api/messages";
import type { Schemas } from "@/lib/api/types";
import {
  AIRCRAFT_PRICING_ALIASES,
  aircraftPricingSchema,
  fromAircraftPricing,
  MAX_FIXED_ROUTES,
  toAircraftPricingBody,
  type AircraftPricingValues,
  type PricingModel,
} from "./aircraft-pricing-schema";
import {
  LastChangedByFlyviman,
  ReasonField,
  reasonProblem,
  reasonRefusal,
  staleAdminChange,
} from "./flyviman-change";

type Pricing = Schemas["AircraftPricingResponseDto"];

interface AircraftPricingFormProps {
  /** Where the rate is read (GET) and saved (PUT): the operator's own route or the admin one. */
  endpoint: string;
  /** Holds the GET; updated after a save. */
  queryKey: QueryKey;
  /** Flyviman's changes on the operator's behalf need a reason (CR-3 F3). */
  reasonRequired: boolean;
  /** How the aircraft is priced (set in its details). */
  model: PricingModel;
  /** Called after a save, for example to close the dialog holding it. */
  onSaved?: () => void;
  /** Called when Flyviman's change is refused because the screen is out of date. */
  onStale?: () => void;
}

/**
 * One aircraft's rate. Without one, customers see the aircraft as "price on
 * request". Each save is a new version, kept for audit (business rule 6).
 */
export function AircraftPricingForm(props: AircraftPricingFormProps) {
  const pricing = useQuery({
    queryKey: props.queryKey,
    queryFn: () => apiFetch<Pricing>(props.endpoint),
  });
  return (
    <>
      {pricing.isPending ? (
        <Skeleton className="h-48" />
      ) : pricing.isError ? (
        <LoadError
          what="this aircraft's pricing"
          error={pricing.error}
          onRetry={() => void pricing.refetch()}
        />
      ) : (
        <Editor {...props} initial={pricing.data.data} />
      )}
    </>
  );
}

const FIELDS = ["minBillableHours", "minBillableHoursPer"] as const;

const MINIMUM_PER = [
  { value: "LEG", label: "Per flight" },
  { value: "DAY", label: "Per day" },
];

function Editor({
  endpoint,
  queryKey,
  reasonRequired,
  model,
  onSaved,
  onStale,
  initial,
}: AircraftPricingFormProps & { initial: Pricing }) {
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
  } = useForm<AircraftPricingValues>({
    resolver: zodResolver(aircraftPricingSchema),
    defaultValues: fromAircraftPricing(initial),
  });
  const routes = useFieldArray({ control, name: "routes" });
  const [hourlyRate, sectorRate] = useWatch({
    control,
    name: ["hourlyRate", "sectorRate"],
  });
  const missingPrice =
    model === "HOURLY"
      ? initial.hourlyRateMinor == null
      : model === "SECTOR"
        ? initial.sectorRateMinor == null
        : (initial.fixedRoutes ?? []).length === 0;
  const save = useMutation({
    mutationFn: (values: AircraftPricingValues) =>
      apiFetch<Pricing>(endpoint, {
        method: "PUT",
        body: {
          ...toAircraftPricingBody(values, model),
          ...(reasonRequired ? { reason: reason.trim() } : {}),
        },
      }),
    onSuccess: ({ data }) => {
      queryClient.setQueryData(queryKey, { data });
      reset(fromAircraftPricing(data));
      setReason("");
      toast({ title: "Aircraft pricing saved", tone: "success" });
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
          applyApiError(error, setError, FIELDS, AIRCRAFT_PRICING_ALIASES),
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
      className="flex max-w-reading flex-col gap-4"
    >
      <LastChangedByFlyviman at={initial.lastChangedByFlyvimanAt} />
      {missingPrice ? (
        <p className="text-body-sm text-muted">
          {model === "HOURLY"
            ? "No rate yet"
            : model === "SECTOR"
              ? "No price yet"
              : "No routes yet"}
          : customers see this aircraft as &ldquo;price on request&rdquo;.
        </p>
      ) : null}
      <FormAlert message={formError} />
      {model === "HOURLY" ? (
        <Input
          label="Hourly rate (₹)"
          hint={hintWithTyped(
            "Leave empty to price this aircraft on request.",
            hourlyRate,
          )}
          inputMode="decimal"
          error={errors.hourlyRate?.message}
          {...register("hourlyRate")}
        />
      ) : null}
      {model === "SECTOR" ? (
        <Input
          label="Price per flight (₹)"
          hint={hintWithTyped(
            "One price for each flight of the customer. Leave empty to price this aircraft on request.",
            sectorRate,
          )}
          inputMode="decimal"
          error={errors.sectorRate?.message}
          {...register("sectorRate")}
        />
      ) : null}
      {model === "FIXED_ROUTE" ? (
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="text-body font-medium">Fixed routes</legend>
          <p className="text-body-sm text-muted">
            A price per flight on each route, the same in either direction.
            Trips on other routes are priced on request.
          </p>
          {routes.fields.map((field, index) => (
            <div
              key={field.id}
              role="group"
              aria-label={`Route ${index + 1}`}
              className="flex min-w-0 flex-col gap-3 rounded-md bg-surface p-4 [&>*]:min-w-0"
            >
              <Controller
                control={control}
                name={`routes.${index}.originId`}
                render={({ field: input }) => (
                  <LocationField
                    label={`Route ${index + 1} from`}
                    searchLabel={`Find route ${index + 1} start`}
                    value={input.value}
                    onChange={input.onChange}
                    error={errors.routes?.[index]?.originId?.message}
                  />
                )}
              />
              <Controller
                control={control}
                name={`routes.${index}.destinationId`}
                render={({ field: input }) => (
                  <LocationField
                    label={`Route ${index + 1} to`}
                    searchLabel={`Find route ${index + 1} end`}
                    value={input.value}
                    onChange={input.onChange}
                    error={errors.routes?.[index]?.destinationId?.message}
                  />
                )}
              />
              <Input
                label={`Route ${index + 1} price per flight (₹)`}
                inputMode="decimal"
                error={errors.routes?.[index]?.amount?.message}
                {...register(`routes.${index}.amount`)}
              />
              <div>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => routes.remove(index)}
                >
                  Remove route {index + 1}
                </Button>
              </div>
            </div>
          ))}
          {errors.routes?.message ? (
            <p role="alert" className="text-body-sm text-danger">
              {errors.routes.message}
            </p>
          ) : null}
          <div>
            <Button
              type="button"
              variant="secondary"
              disabled={routes.fields.length >= MAX_FIXED_ROUTES}
              onClick={() =>
                routes.append({ originId: "", destinationId: "", amount: "" })
              }
            >
              Add route
            </Button>
          </div>
        </fieldset>
      ) : null}
      <Controller
        control={control}
        name="taxInclusive"
        render={({ field }) => (
          <Checkbox
            label={
              model === "HOURLY"
                ? "The rate includes GST"
                : "The prices include GST"
            }
            checked={field.value}
            onCheckedChange={(checked) => field.onChange(checked === true)}
          />
        )}
      />
      <Controller
        control={control}
        name="commissionInclusive"
        render={({ field }) => (
          <Checkbox
            label={
              model === "HOURLY"
                ? "The rate includes Flyviman's commission"
                : "The prices include Flyviman's commission"
            }
            checked={field.value}
            onCheckedChange={(checked) => field.onChange(checked === true)}
          />
        )}
      />
      {model === "HOURLY" ? (
        <>
          <Input
            label="Minimum billable hours for this aircraft"
            hint={`Overrides ${reasonRequired ? "the operator's" : "your organisation's"} default. Leave empty to use it.`}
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
                hint="Per day: the flights of a day together bill at least the minimum."
                options={MINIMUM_PER}
                name={field.name}
                value={field.value}
                onValueChange={field.onChange}
                error={errors.minBillableHoursPer?.message}
              />
            )}
          />
        </>
      ) : null}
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
      <div>
        <Button
          type="submit"
          variant="secondary"
          loading={save.isPending}
          disabled={!isDirty}
        >
          Save pricing
        </Button>
      </div>
    </form>
  );
}
