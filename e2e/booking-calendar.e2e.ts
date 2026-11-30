import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "./support/api";

/** The booking calendar picks dates only:  no prices. */
for (const width of [390, 1280]) {
  test(`the departure calendar shows dates, not prices, at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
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
    await expect(
      dialog.getByText("Choose your departure date, then a time."),
    ).toBeVisible();
    await expect(dialog.getByRole("grid").first()).toBeVisible();
    await expect(dialog.getByText(/₹|estimate/i)).toHaveCount(0);
    // Past days cannot be picked; later days can.
    await expect(
      dialog.getByRole("button", { name: /\d{4}$|^\w{3}, \d+ \w{3}/ }).last(),
    ).toBeEnabled();
    await expectNoSidewaysScroll(page);
    await page.screenshot({
      path: `../../../reports/screenshots/cr4-calendar-${width}.png`,
    });
  });
}
