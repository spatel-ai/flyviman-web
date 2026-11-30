/**
 * The date shown as an offer's end: its own end, the promotion's, or the
 * earlier when both are set. Null when neither ends.
 */
export function offerEnd(offer: {
  endsAt?: string | null;
  promoEndsAt?: string | null;
}): string | null {
  const { endsAt, promoEndsAt } = offer;
  if (endsAt && promoEndsAt) {
    return new Date(endsAt) <= new Date(promoEndsAt) ? endsAt : promoEndsAt;
  }
  return endsAt ?? promoEndsAt ?? null;
}
