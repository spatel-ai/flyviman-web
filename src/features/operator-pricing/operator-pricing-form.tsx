import { OperatorPricingForm as SharedOperatorPricingForm } from "@/components/shared/operator-pricing/operator-pricing-form";
import { ShortNoticeCard } from "@/components/shared/operator-pricing/short-notice-editor";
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
    <>
      <SharedOperatorPricingForm
        endpoint="operator/pricing"
        queryKey={queryKeys.operatorPricing}
        reasonRequired={false}
        suspended={suspended}
      />
      <div className="mt-6 max-w-reading">
        <ShortNoticeCard
          endpoint="operator/pricing/short-notice"
          queryKey={queryKeys.operatorShortNotice}
          reasonRequired={false}
          readOnly={suspended}
        />
      </div>
    </>
  );
}
