import { apiFetch } from "@/lib/api/client";
import type { Schemas } from "@/lib/api/types";

export type PublicContentItem = Schemas["PublicContentItemResponseDto"];
export type PublicOffer = Schemas["PublicOfferResponseDto"];

interface Kinds {
  banners: PublicContentItem;
  faqs: PublicContentItem;
  offers: PublicOffer;
}

/**
 * Published banners, questions or offers from the content module. Never
 * cached by the page: an unpublished banner must leave at once. A slow or
 * failed answer is an empty list, so a page that shows these never breaks
 * without them.
 */
export async function getPublicContent<K extends keyof Kinds>(
  kind: K,
): Promise<Kinds[K][]> {
  try {
    return (
      await apiFetch<Kinds[K][]>(`content/${kind}`, {
        signal: AbortSignal.timeout(3000),
      })
    ).data;
  } catch {
    return [];
  }
}
