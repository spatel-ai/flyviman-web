import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll } from "./support/api";

/** CR-4: the fare calendar shows the short-notice curve (stubbed API). */

function indiaDay(offset: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    date,
  );
}

const FACTORS: [number, number | null][] = [
  [1, 2.0],
  [2, 1.5],
  [4, 1.4],
  [7, 1.3],
  [10, 1.2],
  [20, null],
  [21, null],
];

async function stubCalendar(page: Page) {
  await page.route(/\/search\/calendar\?/, async (route) => {
    const url = new URL(route.request().url());
    const month = url.searchParams.get("month");
    const days = FACTORS.map(([offset, factor]) => ({
      date: indiaDay(offset),
      availableCount: 2,
      lowest: {
        amountMinor: (factor ?? 1) * 300_000_00,
        currency: "INR",
        priceType: "ESTIMATE",
      },
      shortNoticeFactor: factor,
    })).filter((day) => day.date.startsWith(month ?? ""));
    await route.fulfill({ json: { data: { month, days } } });
  });
}

for (const width of [390, 1280]) {
  test(`the calendar marks short-notice days at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await stubCalendar(page);
    await page.goto("/search");
    const bom = page.getByRole("option", { name: /BOM/ });
    await expect(async () => {
      if (!(await bom.isVisible()))
        await page.getByRole("button", { name: /^From:/ }).click();
      await expect(bom).toBeVisible({ timeout: 1000 });
    }).toPass();
    await bom.click();
    await page.getByRole("button", { name: /^To:/ }).click();
    await page
      .getByRole("combobox", { name: "Search to airports" })
      .fill("GOI");
    await page.getByRole("option", { name: /GOI/ }).click();
    await page.getByRole("button", { name: /^Departure:/ }).click();

    const dialog = page.getByRole("dialog");
    // One month shows on a phone: move on when this month has no near day.
    const legend = dialog.getByText(/Prices rise for short-notice departures/);
    if (width < 768 && !(await legend.isVisible())) {
      await page.waitForTimeout(500);
      if (!(await legend.isVisible()))
        await dialog.getByRole("button", { name: "Next month" }).click();
    }
    await expect(
      dialog.getByText(/Prices rise for short-notice departures/),
    ).toBeVisible();
    const marked = dialog.getByRole("button", {
      name: /estimate from .*short-notice \+40%/,
    });
    await expect(marked.first()).toBeVisible();
    await expect(marked.first()).toContainText("+40%");
    await expect(
      dialog.getByRole("button", { name: /short-notice \+100%/ }).first(),
    ).toBeVisible();
    // Days with no factor carry no marker and keep the estimate label.
    const far = dialog.getByRole("button", {
      name: /^(?!.*short-notice).*estimate from/,
    });
    expect(await far.count()).toBeGreaterThan(0);
    await expectNoSidewaysScroll(page);
    await page.screenshot({
      path: `../../../reports/screenshots/cr4-calendar-${width}.png`,
    });
  });
}
