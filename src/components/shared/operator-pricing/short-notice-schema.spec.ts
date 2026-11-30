import { describe, expect, it } from "vitest";
import {
  chartBars,
  checkDraft,
  DEFAULT_CURVE,
  draftFromCurve,
  exampleLine,
  factorFor,
  presetCurve,
  sortRows,
  toBody,
  windowDays,
} from "./short-notice-schema";

const draft = (rows: [string, string][], enabled = true) => ({
  inherit: false,
  enabled,
  rows: rows.map(([minDays, factor]) => ({ minDays, factor })),
});

describe("presets", () => {
  it("1 month is 30+ at 1.0, 3 to 29 at 1.5, 0 to 2 at 2.0", () => {
    const month = presetCurve("month");
    expect(factorFor(month, 35)).toBe(1);
    expect(factorFor(month, 30)).toBe(1);
    expect(factorFor(month, 20)).toBe(1.5);
    expect(factorFor(month, 3)).toBe(1.5);
    expect(factorFor(month, 2)).toBe(2);
    expect(factorFor(month, 0)).toBe(2);
  });

  it("1 week applies nothing at 10 days and 1.3 inside a week", () => {
    const week = presetCurve("week");
    expect(factorFor(week, 10)).toBe(1);
    expect(factorFor(week, 6)).toBe(1.3);
  });

  it("the default preset uses the platform default it is given", () => {
    const custom = { enabled: false, steps: [{ minDays: 5, factor: 1.1 }] };
    expect(presetCurve("default", custom)).toEqual({
      enabled: true,
      steps: custom.steps,
    });
    expect(presetCurve("default")).toEqual(DEFAULT_CURVE);
  });
});

describe("factorFor", () => {
  it("follows the contract default at each band", () => {
    const expected: [number, number][] = [
      [20, 1],
      [12, 1.2],
      [8, 1.3],
      [5, 1.4],
      [2, 1.5],
      [1, 1.8],
      [0, 2],
    ];
    for (const [days, factor] of expected) {
      expect(factorFor(DEFAULT_CURVE, days)).toBe(factor);
    }
  });

  it("is 1 when off", () => {
    expect(factorFor({ ...DEFAULT_CURVE, enabled: false }, 0)).toBe(1);
  });
});

describe("checkDraft", () => {
  it("sorts a valid draft by days, highest first", () => {
    const check = checkDraft(
      draft([
        ["0", "2"],
        ["14", "1"],
        ["7", "1.3"],
      ]),
    );
    expect(check.curve?.steps.map((step) => step.minDays)).toEqual([14, 7, 0]);
    expect(check.formError).toBeNull();
  });

  it("refuses days that are not whole numbers or above 365", () => {
    const check = checkDraft(
      draft([
        ["1.5", "1.2"],
        ["400", "1.2"],
      ]),
    );
    expect(check.curve).toBeNull();
    expect(check.rowErrors[0].minDays).toMatch(/Whole days/);
    expect(check.rowErrors[1].minDays).toMatch(/At most 365/);
  });

  it("refuses factors outside 1 to 3 or with more than two decimals", () => {
    const check = checkDraft(
      draft([
        ["5", "0.9"],
        ["3", "3.5"],
        ["1", "1.234"],
      ]),
    );
    expect(check.rowErrors[0].factor).toMatch(/Between/);
    expect(check.rowErrors[1].factor).toMatch(/Between/);
    expect(check.rowErrors[2].factor).toMatch(/two decimals/);
  });

  it("refuses a repeated number of days on the second row", () => {
    const check = checkDraft(
      draft([
        ["5", "1.2"],
        ["5", "1.4"],
      ]),
    );
    expect(check.rowErrors[1].minDays).toMatch(/own number of days/);
  });

  it("refuses more than 12 steps", () => {
    const rows = Array.from({ length: 13 }, (_, i) => [String(i), "1.1"]) as [
      string,
      string,
    ][];
    expect(checkDraft(draft(rows)).formError).toMatch(/At most 12/);
  });

  it("needs a step when on, and none when off", () => {
    expect(checkDraft(draft([])).formError).toMatch(/at least one step/);
    expect(checkDraft(draft([], false)).curve).toEqual({
      enabled: false,
      steps: [],
    });
  });

  it("warns, without refusing, when a factor drops closer to departure", () => {
    const check = checkDraft(
      draft([
        ["10", "1.5"],
        ["2", "1.2"],
      ]),
    );
    expect(check.curve).not.toBeNull();
    expect(check.warning).toMatch(/drops from 1.50 to 1.20/);
    expect(checkDraft(draftFromCurve(DEFAULT_CURVE)).warning).toBeNull();
  });
});

describe("rows and window", () => {
  it("sorts by days with unfinished rows last", () => {
    expect(
      sortRows([
        { minDays: "", factor: "" },
        { minDays: "2", factor: "1.5" },
        { minDays: "14", factor: "1" },
      ]).map((row) => row.minDays),
    ).toEqual(["14", "2", ""]);
  });

  it("the window is the highest step", () => {
    expect(windowDays(draftFromCurve(presetCurve("month")))).toBe(30);
    expect(windowDays(draft([]))).toBeNull();
  });

  it("round-trips a curve through the form's text", () => {
    const back = checkDraft(draftFromCurve(DEFAULT_CURVE)).curve;
    expect(back).toEqual(DEFAULT_CURVE);
  });
});

describe("chartBars", () => {
  it("draws one bar per day from the window's edge to departure", () => {
    const bars = chartBars(DEFAULT_CURVE);
    expect(bars[0].days).toBe(14);
    expect(bars.at(-1)?.days).toBe(0);
    expect(bars).toHaveLength(15);
  });

  it("scales to the highest factor, tallest bar full height", () => {
    const bars = chartBars(DEFAULT_CURVE);
    expect(bars.at(-1)?.height).toBe(1);
    expect(bars[0].height).toBeCloseTo(0.5);
    for (const bar of bars) {
      expect(bar.height).toBeGreaterThan(0);
      expect(bar.height).toBeLessThanOrEqual(1);
    }
  });

  it("does not stretch a gentle curve: the scale never drops below 1.5", () => {
    const bars = chartBars({
      enabled: true,
      steps: [{ minDays: 3, factor: 1.1 }],
    });
    expect(Math.max(...bars.map((bar) => bar.height))).toBeCloseTo(1.1 / 1.5);
  });

  it("caps the bars on a long window", () => {
    expect(chartBars(presetCurve("month"), 31)).toHaveLength(31);
    expect(
      chartBars({ enabled: true, steps: [{ minDays: 300, factor: 2 }] }),
    ).toHaveLength(31);
  });

  it("is flat when off", () => {
    for (const bar of chartBars({ ...DEFAULT_CURVE, enabled: false })) {
      expect(bar.factor).toBe(1);
    }
  });
});

describe("exampleLine", () => {
  it("shows the worked example for the default curve", () => {
    expect(exampleLine(DEFAULT_CURVE)).toBe(
      "Example: ₹1,00,000 operator price, departing in 5 days → ₹1,40,000",
    );
  });

  it("shows no change when the curve is off", () => {
    expect(exampleLine({ ...DEFAULT_CURVE, enabled: false })).toMatch(
      /₹1,00,000 operator price, departing in 5 days → ₹1,00,000$/,
    );
  });
});

describe("toBody", () => {
  it("sends only inherit when inheriting", () => {
    expect(
      toBody(
        { ...draftFromCurve(DEFAULT_CURVE), inherit: true },
        DEFAULT_CURVE,
      ),
    ).toEqual({
      inherit: true,
    });
  });
  it("sends the curve otherwise", () => {
    expect(toBody(draftFromCurve(DEFAULT_CURVE), DEFAULT_CURVE)).toEqual(
      DEFAULT_CURVE,
    );
  });
});
