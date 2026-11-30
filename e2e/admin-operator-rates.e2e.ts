import { expect, test } from "@playwright/test";
import { API_URL, expectNoSidewaysScroll } from "./support/api";
import {
  approvedAircraft,
  approvedOperator,
  asStaff,
  csrf,
} from "./support/operators";

/**
 * Finance changes an approved operator's rates on its behalf, with a
 * reason, and the operator sees the change and is told (CR-3 F3).
 */

test("finance changes an aircraft's rate with a reason; the operator sees it and is told", async ({
  page,
  browser,
}) => {
  test.slow();
  const { id, registration } = await approvedAircraft(page, browser);
  const own = await page.request.put(
    `${API_URL}operator/aircraft/${id}/pricing`,
    {
      headers: await csrf(page),
      data: {
        hourlyRateMinor: 18_000_000,
        taxInclusive: false,
        commissionInclusive: false,
        minBillableHours: null,
      },
    },
  );
  expect(own.status()).toBe(200);
  const operatorId = (
    await (await page.request.get(`${API_URL}operator/me`)).json()
  ).data.operatorId as string;

  const finance = await asStaff(browser, "finance");
  await finance.page.goto(`/admin/operators/${operatorId}`);
  const heading = finance.page.getByRole("heading", {
    name: "Pricing",
    exact: true,
  });
  const section = heading.locator("..");
  await expect(section.getByText(/1,80,000 per hour/)).toBeVisible();
  await section
    .getByRole("button", { name: `Change the rates of ${registration}` })
    .click();

  const dialog = finance.page.getByRole("dialog", {
    name: `Change the rates of ${registration}`,
  });
  const rate = dialog.getByRole("textbox", { name: "Hourly rate (₹)" });
  await expect(rate).toHaveValue("180000");
  await rate.fill("3,60,000");
  await dialog.getByRole("button", { name: "Save pricing" }).click();
  // The reason comes first, before anything is sent.
  await expect(
    dialog.getByText("Say why, in 10 to 500 characters."),
  ).toBeVisible();
  await dialog
    .getByRole("textbox", { name: "Reason for the change" })
    .fill("Rates agreed with the operator by email");
  await dialog.getByRole("button", { name: "Save pricing" }).click();
  await expect(dialog).toBeHidden();
  await expect(section.getByText(/3,60,000 per hour/)).toBeVisible();
  await expectNoSidewaysScroll(finance.page);
  await finance.context.close();

  // The operator sees the new rate and when Flyviman changed it.
  await page.goto(`/operator/aircraft/${id}`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("textbox", { name: "Hourly rate (₹)" }),
  ).toHaveValue("360000");
  await expect(main.getByText(/^Last changed by Flyviman on /)).toBeVisible();

  // And is told why, without the amount.
  await page.goto("/operator/notifications");
  const item = page
    .getByRole("list", { name: "Notifications" })
    .getByRole("listitem")
    .filter({ hasText: "Rates changed by Flyviman" });
  await expect(item).toContainText(registration);
  await expect(item).toContainText("Rates agreed with the operator by email");
  await expect(item).not.toContainText("3,60,000");
});

test("finance changes an operator's defaults with a reason; the operator's pricing page says so", async ({
  page,
  browser,
}) => {
  test.slow();
  await approvedOperator(page, browser);
  const operatorId = (
    await (await page.request.get(`${API_URL}operator/me`)).json()
  ).data.operatorId as string;

  const finance = await asStaff(browser, "finance");
  await finance.page.goto(`/admin/operators/${operatorId}`);
  const section = finance.page
    .getByRole("heading", { name: "Pricing", exact: true })
    .locator("..");
  await section.getByRole("button", { name: "Change defaults" }).click();
  const dialog = finance.page.getByRole("dialog", {
    name: "Change the operator’s defaults",
  });
  await dialog
    .getByRole("textbox", { name: "Landing charge (₹)" })
    .fill("15,000");
  await dialog
    .getByRole("textbox", { name: "Reason for the change" })
    .fill("Landing charge agreed with the operator");
  await dialog.getByRole("button", { name: "Save pricing" }).click();
  await expect(dialog).toBeHidden();
  await expect(section.getByText(/15,000/)).toBeVisible();
  await expect(
    section.getByText(/^Last changed by Flyviman on /),
  ).toBeVisible();
  await finance.context.close();

  await page.goto("/operator/pricing");
  const main = page.getByRole("main");
  await expect(main.getByText(/^Last changed by Flyviman on /)).toBeVisible();
  await expect(
    main.getByRole("textbox", { name: "Landing charge (₹)" }),
  ).toHaveValue("15000");
});
