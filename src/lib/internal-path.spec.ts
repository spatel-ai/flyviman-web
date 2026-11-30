import { describe, expect, it } from "vitest";
import { isInternal } from "./internal-path";

describe("isInternal", () => {
  it.each(["/", "/search", "/search?category=CHARTER"])("keeps %s", (path) =>
    expect(isInternal(path)).toBe(true),
  );

  it.each(["", "search", "//evil.com", "https://evil.com", "/\\evil.com"])(
    "drops %j",
    (path) => expect(isInternal(path)).toBe(false),
  );
});
