import { AircraftPricingForm } from "@/components/shared/operator-pricing/aircraft-pricing-form";
import type { PricingModel } from "@/components/shared/operator-pricing/aircraft-pricing-schema";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * The aircraft's rate, for the organisation's administrator. The editor is
 * shared with the admin portal, where Flyviman changes it on the
 * operator's behalf with a reason.
 */
export function AircraftPricing({
  aircraftId,
  model,
}: {
  aircraftId: string;
  /** How the aircraft is priced (set in its details). */
  model: PricingModel;
}) {
  return (
    <section aria-labelledby="aircraft-pricing" className="flex flex-col gap-4">
      <h2 id="aircraft-pricing" className="text-title">
        Pricing
      </h2>
      <AircraftPricingForm
        endpoint={`operator/aircraft/${encodeURIComponent(aircraftId)}/pricing`}
        queryKey={queryKeys.aircraftPricing(aircraftId)}
        reasonRequired={false}
        model={model}
      />
    </section>
  );
}
