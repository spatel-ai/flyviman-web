"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LoadError } from "@/components/shared/load-error";
import { AircraftPricingForm } from "@/components/shared/operator-pricing/aircraft-pricing-form";
import { LastChangedByFlyviman } from "@/components/shared/operator-pricing/flyviman-change";
import { ShortNoticeCard } from "@/components/shared/operator-pricing/short-notice-editor";
import { OperatorPricingEditor } from "@/components/shared/operator-pricing/operator-pricing-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import type { Schemas } from "@/lib/api/types";
import { formatMoney } from "@/lib/format/money";

type OperatorPricing = Schemas["AdminOperatorPricingDto"];
type Defaults = OperatorPricing["operator"];
type AircraftRate = OperatorPricing["aircraft"][number];

/** "₹1,80,000", or "Not set". */
function money(amountMinor: number | null, currency: string): string {
  return amountMinor == null
    ? "Not set"
    : formatMoney(amountMinor, currency, { dropZeroDecimals: true });
}

/** The operator-wide defaults as label and value pairs, in a fixed order. */
export function describeDefaults(
  defaults: Defaults,
): { label: string; value: string }[] {
  const c = defaults.currency;
  const hours =
    defaults.minBillableHours == null
      ? "Not set"
      : `${defaults.minBillableHours} h ${defaults.minBillableHoursPer === "DAY" ? "per day" : "per flight"}`;
  return [
    { label: "Minimum billable hours", value: hours },
    {
      label: "Positioning",
      value:
        defaults.positioningRateFactor == null
          ? "Not set"
          : `${Math.round(defaults.positioningRateFactor * 100)}% of the hourly rate${defaults.freeWithinKm ? `, free within ${defaults.freeWithinKm} km` : ""}`,
    },
    {
      label: "Landing (fallback)",
      value: money(defaults.landingFallbackMinor, c),
    },
    {
      label: "Handling (fallback)",
      value: money(defaults.handlingFallbackMinor, c),
    },
    {
      label: "Waiting per hour",
      value:
        defaults.waitingHourlyMinor == null
          ? "Not set"
          : `${money(defaults.waitingHourlyMinor, c)}, ${defaults.waitingFreeHours ?? 0} h free`,
    },
    { label: "Overnight", value: money(defaults.overnightMinor, c) },
    { label: "Crew per night", value: money(defaults.crewNightMinor, c) },
    {
      label: "Fuel surcharge per flight",
      value: money(defaults.fuelSurchargePerFlightMinor, c),
    },
    {
      label: "Permits per flight",
      value: money(defaults.permitPerFlightMinor, c),
    },
    {
      label: "Navigation per flight",
      value: money(defaults.navigationPerFlightMinor, c),
    },
    {
      label: defaults.otherChargeLabel ?? "Other charge",
      value: money(defaults.otherChargeMinor, c),
    },
  ];
}

const MODEL_LABELS: Record<string, string> = {
  HOURLY: "Hourly",
  SECTOR: "Per sector",
  FIXED_ROUTE: "Fixed routes",
};

/** The rate the engine uses for the aircraft's pricing model. */
export function describeRate(aircraft: AircraftRate): string {
  const c = aircraft.currency;
  switch (aircraft.pricingModel) {
    case "SECTOR":
      return aircraft.sectorRateMinor == null
        ? "No sector rate: price on request"
        : `${formatMoney(aircraft.sectorRateMinor, c, { dropZeroDecimals: true })} per sector`;
    case "FIXED_ROUTE": {
      const routes = aircraft.fixedRoutes ?? [];
      return routes.length === 0
        ? "No routes: price on request"
        : `${routes.length} route${routes.length === 1 ? "" : "s"}, from ${formatMoney(Math.min(...routes.map((r) => r.amountMinor)), c, { dropZeroDecimals: true })}`;
    }
    case "HOURLY":
      return aircraft.hourlyRateMinor == null
        ? "No hourly rate: price on request"
        : `${formatMoney(aircraft.hourlyRateMinor, c, { dropZeroDecimals: true })} per hour`;
    default:
      return "—";
  }
}

function inclusive(aircraft: AircraftRate): string {
  const parts = [
    aircraft.taxInclusive ? "includes GST" : null,
    aircraft.commissionInclusive ? "includes commission" : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Exclusive";
}

/**
 * An operator's own pricing inputs (M10): what it charges. Finance and super
 * administrators (the only roles shown this panel) may change them on an
 * approved operator's behalf, with a reason the operator is told (CR-3 F3).
 * Flyviman's commission, tax and promotions are not here.
 */
export function OperatorPricingPanel({
  operatorId,
  editable,
}: {
  operatorId: string;
  /** The operator is approved: the API refuses changes otherwise. */
  editable: boolean;
}) {
  const queryClient = useQueryClient();
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.adminOperatorPricing(operatorId),
    queryFn: () =>
      apiFetch<OperatorPricing>(
        `admin/operators/${encodeURIComponent(operatorId)}/pricing`,
      ).then((result) => result.data),
  });

  if (isPending) return <Skeleton className="mt-3 h-40" />;
  if (isError) {
    return (
      <div className="mt-3">
        <LoadError
          what="the operator's pricing"
          error={error}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-body-sm text-muted">
          {editable
            ? "Set by the operator. You can change them on its behalf with a reason, which the operator is told."
            : "Set by the operator. They can be changed here only while the operator is approved."}{" "}
          Amounts exclude tax and Flyviman’s charges unless a rate says
          otherwise.
        </p>
        <LastChangedByFlyviman at={data.operator.lastChangedByFlyvimanAt} />
      </div>
      <dl className="grid gap-x-6 gap-y-3 text-body-sm sm:grid-cols-2">
        {describeDefaults(data.operator).map((item) => (
          <div key={item.label} className="flex flex-col">
            <dt className="text-muted">{item.label}</dt>
            <dd className="tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
      {editable ? (
        <div>
          <ChangeDefaults operatorId={operatorId} defaults={data.operator} />
        </div>
      ) : null}
      <ShortNoticeCard
        endpoint={`admin/operators/${encodeURIComponent(operatorId)}/pricing/short-notice`}
        queryKey={queryKeys.adminOperatorShortNotice(operatorId)}
        readOnly={!editable}
        title="Short-notice pricing (fleet)"
        description={
          editable
            ? "Flyviman's curve for this operator's fleet. Operators do not see it; the reason is kept in the audit record."
            : "Flyviman's curve for this operator's fleet. It can be changed here only while the operator is approved."
        }
        onStale={() =>
          void queryClient.invalidateQueries({
            queryKey: queryKeys.adminOperator(operatorId),
          })
        }
      />
      {data.aircraft.length === 0 ? (
        <p className="text-body-sm text-muted">No aircraft yet.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <h3 className="text-body font-medium">Aircraft rates</h3>
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Aircraft</TableHeaderCell>
                <TableHeaderCell>Priced</TableHeaderCell>
                <TableHeaderCell>Rate</TableHeaderCell>
                <TableHeaderCell>Tax and commission</TableHeaderCell>
                <TableHeaderCell>Short-notice</TableHeaderCell>
                {editable ? (
                  <TableHeaderCell>
                    <span className="sr-only">Actions</span>
                  </TableHeaderCell>
                ) : null}
              </TableRow>
            </TableHead>
            <TableBody>
              {data.aircraft.map((aircraft) => (
                <TableRow key={aircraft.aircraftId}>
                  <TableCell>
                    <span className="font-medium">{aircraft.registration}</span>
                    <span className="block text-caption text-muted">
                      {aircraft.manufacturer} {aircraft.model}
                    </span>
                  </TableCell>
                  <TableCell>
                    {MODEL_LABELS[aircraft.pricingModel] ??
                      aircraft.pricingModel}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {describeRate(aircraft)}
                  </TableCell>
                  <TableCell>{inclusive(aircraft)}</TableCell>
                  <TableCell>
                    <AircraftShortNotice
                      operatorId={operatorId}
                      aircraft={aircraft}
                      editable={editable}
                    />
                  </TableCell>
                  {editable ? (
                    <TableCell className="text-right">
                      <ChangeAircraftRates
                        operatorId={operatorId}
                        aircraft={aircraft}
                      />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {data.aircraftTotal > data.aircraft.length ? (
            <p className="text-caption text-muted">
              Showing {data.aircraft.length} of {data.aircraftTotal} aircraft.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** The operator's defaults, changed in a dialog with a reason. */
function ChangeDefaults({
  operatorId,
  defaults,
}: {
  operatorId: string;
  defaults: Defaults;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  // The operator's status decides whether its rates can be changed here.
  const refresh = () =>
    void queryClient.invalidateQueries({
      queryKey: queryKeys.adminOperator(operatorId),
    });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">Change defaults</Button>
      </DialogTrigger>
      <DialogContent
        title="Change the operator’s defaults"
        description="A new version takes effect at once for new estimates. The operator’s administrators are told the date and your reason, not the amounts."
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
      >
        {open ? (
          <OperatorPricingEditor
            initial={defaults}
            endpoint={`admin/operators/${encodeURIComponent(operatorId)}/pricing`}
            queryKey={queryKeys.adminOperatorPricing(operatorId)}
            reasonRequired
            onSaved={() => setOpen(false)}
            onStale={refresh}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** One aircraft's rates, changed in a dialog with a reason. */
function ChangeAircraftRates({
  operatorId,
  aircraft,
}: {
  operatorId: string;
  aircraft: AircraftRate;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  // The operator's status decides whether its rates can be changed here.
  const refresh = () =>
    void queryClient.invalidateQueries({
      queryKey: queryKeys.adminOperator(operatorId),
    });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          aria-label={`Change the rates of ${aircraft.registration}`}
        >
          Change rates
        </Button>
      </DialogTrigger>
      <DialogContent
        title={`Change the rates of ${aircraft.registration}`}
        description="A new version takes effect at once for new estimates. The operator’s administrators are told the date and your reason, not the amounts."
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
      >
        {open ? (
          <AircraftPricingForm
            endpoint={`admin/operators/${encodeURIComponent(operatorId)}/aircraft/${encodeURIComponent(aircraft.aircraftId)}/pricing`}
            queryKey={queryKeys.adminAircraftPricing(
              operatorId,
              aircraft.aircraftId,
            )}
            reasonRequired
            model={aircraft.pricingModel}
            onSaved={() => {
              setOpen(false);
              void queryClient.invalidateQueries({
                queryKey: queryKeys.adminOperatorPricing(operatorId),
              });
            }}
            onStale={refresh}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** One aircraft's short-notice curve, in a dialog; changed with a reason. */
function AircraftShortNotice({
  operatorId,
  aircraft,
  editable,
}: {
  operatorId: string;
  aircraft: AircraftRate;
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  // TODO-merge: `category` is read from the API's aircraft row once the contract
  // carries it. Short-notice pricing never applies to air ambulance (the API refuses it).
  const category = (aircraft as { category?: string }).category;
  if (category?.startsWith("AIR_AMBULANCE")) {
    return <span className="text-body-sm text-muted">Not applicable</span>;
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          aria-label={`${editable ? "Change" : "View"} the short-notice pricing of ${aircraft.registration}`}
        >
          {editable ? "Change" : "View"}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={`Short-notice pricing of ${aircraft.registration}`}
        description="A new version takes effect at once for new estimates. Operators do not see it; the reason is kept in the audit record."
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
      >
        {open ? (
          <ShortNoticeCard
            endpoint={`admin/operators/${encodeURIComponent(operatorId)}/aircraft/${encodeURIComponent(aircraft.aircraftId)}/pricing/short-notice`}
            queryKey={queryKeys.adminAircraftShortNotice(
              operatorId,
              aircraft.aircraftId,
            )}
            readOnly={!editable}
            level="aircraft"
            description="Flyviman's curve for this aircraft. Without one, it follows the operator's fleet curve. Operators do not see it."
            title={`${aircraft.registration}`}
            onSaved={() => setOpen(false)}
            onStale={() =>
              void queryClient.invalidateQueries({
                queryKey: queryKeys.adminOperator(operatorId),
              })
            }
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
