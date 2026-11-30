import { describe, expect, it } from "vitest";
import { offerEnd } from "./offer-end";

const OFFER = "2027-12-07T18:29:59.000Z";
const PROMO = "2027-11-30T18:29:59.000Z";

describe("offerEnd", () => {
  it("shows the offer's own end when only it is set", () => {
    expect(offerEnd({ endsAt: OFFER, promoEndsAt: null })).toBe(OFFER);
  });
  it("shows the promotion's end when only it is set", () => {
    expect(offerEnd({ endsAt: null, promoEndsAt: PROMO })).toBe(PROMO);
  });
  it("shows the earlier when both are set", () => {
    expect(offerEnd({ endsAt: OFFER, promoEndsAt: PROMO })).toBe(PROMO);
    expect(offerEnd({ endsAt: PROMO, promoEndsAt: OFFER })).toBe(PROMO);
  });
  it("shows nothing when neither ends", () => {
    expect(offerEnd({ endsAt: null, promoEndsAt: null })).toBeNull();
  });
});
