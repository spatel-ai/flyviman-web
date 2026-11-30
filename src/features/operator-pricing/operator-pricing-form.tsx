import { OperatorPricingForm as SharedOperatorPricingForm } from "@/components/shared/operator-pricing/operator-pricing-form";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * The organisation's own pricing defaults, for its administrator. The
 * editor is shared with the admin portal, where Flyviman changes them on
 * the operator's behalf with a reason.
 */
export function OperatorPricingForm({
  suspended,
}: {
  /** A suspended organisation reads its pricing; the API refuses changes. */
  suspended: boolean;
}) {
  return (
    <SharedOperatorPricingForm
      endpoint="operator/pricing"
      queryKey={queryKeys.operatorPricing}
      reasonRequired={false}
      suspended={suspended}
    />
  );
}
