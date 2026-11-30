import { describe, expect, it } from "vitest";
import { fromLocalParts, looksInternal, toLocalParts } from "./offer-schedule";

describe("offer schedule parts", () => {
  it("round-trips a local date and time", () => {
    const iso = fromLocalParts("2026-12-05", "18:30")!;
    expect(toLocalParts(iso)).toEqual({ date: "2026-12-05", time: "18:30" });
  });

  it("uses midnight without a time and null without a date", () => {
    expect(toLocalParts(fromLocalParts("2026-12-05", ""))).toEqual({
      date: "2026-12-05",
      time: "00:00",
    });
    expect(fromLocalParts("", "10:00")).toBeNull();
    expect(toLocalParts(null)).toEqual({ date: "", time: "" });
  });
});

describe("looksInternal", () => {
  it("accepts site paths only", () => {
    expect(looksInternal("/search?service=charter")).toBe(true);
    for (const bad of ["search", "//evil.com", "https://x.com", "/\\x"]) {
      expect(looksInternal(bad)).toBe(false);
    }
  });
});
