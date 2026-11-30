import { AircraftPricingForm } from "@/components/shared/operator-pricing/aircraft-pricing-form";
import { ShortNoticeCard } from "@/components/shared/operator-pricing/short-notice-editor";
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
  showRate = true,
  readOnly = false,
}: {
  aircraftId: string;
  /** How the aircraft is priced (set in its details). */
  model: PricingModel;
  /** The rate itself is for administrators; staff with "manage aircraft" see only the curve. */
  showRate?: boolean;
  /** The curve is shown but not changeable (the organisation is not approved). */
  readOnly?: boolean;
}) {
  return (
    <section aria-labelledby="aircraft-pricing" className="flex flex-col gap-4">
      <h2 id="aircraft-pricing" className="text-title">
        Pricing
      </h2>
      {showRate ? (
        <AircraftPricingForm
          endpoint={`operator/aircraft/${encodeURIComponent(aircraftId)}/pricing`}
          queryKey={queryKeys.aircraftPricing(aircraftId)}
          reasonRequired={false}
          model={model}
        />
      ) : null}
      <div className="max-w-reading">
        <ShortNoticeCard
          endpoint={`operator/aircraft/${encodeURIComponent(aircraftId)}/pricing/short-notice`}
          queryKey={queryKeys.aircraftShortNotice(aircraftId)}
          reasonRequired={false}
          readOnly={readOnly}
          level="aircraft"
        />
      </div>
    </section>
  );
}
