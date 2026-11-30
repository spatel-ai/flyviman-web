import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OFFER_ARTWORKS, OfferArt, isOfferArtwork } from "./offer-art";

describe("OfferArt", () => {
  it.each(OFFER_ARTWORKS.map((option) => option.key))(
    "draws %s as a decorative 16:10 svg with the route arc",
    (key) => {
      const { container } = render(<OfferArt artwork={key} />);
      const svg = container.querySelector("svg");
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("viewBox", "0 0 320 200");
      expect(svg).toHaveAttribute("data-offer-art", key);
      expect(container.querySelector(".offer-art__draw")).not.toBeNull();
      expect(container.querySelector(".offer-art__glide")).not.toBeNull();
    },
  );

  it.each([null, undefined, "", "desert", "toString"])(
    "draws nothing for %s",
    (key) => {
      const { container } = render(<OfferArt artwork={key} />);
      expect(container).toBeEmptyDOMElement();
      expect(isOfferArtwork(key)).toBe(false);
    },
  );

  it("gives two drawings of the same artwork their own gradient and mask ids", () => {
    const { container } = render(
      <>
        <OfferArt artwork="coast" />
        <OfferArt artwork="coast" />
      </>,
    );
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
