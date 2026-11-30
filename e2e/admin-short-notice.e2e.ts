import { expect, test, type Page } from "@playwright/test";
import { API_URL } from "./support/api";
import { approvedAircraft, asStaff, csrf } from "./support/operators";

/**
 * CR-4 short-notice pricing, admin only (owner, 2026-11-30), against the real
 * API. The category switch changes what every helicopter estimate pays, so it
 * runs in one project only and ends its rule afterwards; no other journey
 * prices helicopters.
 */

/** Ends the helicopter short-notice rule this test (or an interrupted run) left. */
async function clearHelicopter(page: Page) {
  const list = await page.request.get(`${API_URL}admin/pricing-rules`, {
    params: { scope: "CATEGORY", type: "SHORT_NOTICE", active: "true" },
  });
  for (const rule of (await list.json()).data as {
    id: string;
    scopeRef: string;
  }[]) {
    if (rule.scopeRef !== "HELICOPTER") continue;
    await page.request.post(
      `${API_URL}admin/pricing-rules/${rule.id}/deactivate`,
      {
        headers: await csrf(page),
        data: { reason: "Left by an end-to-end test" },
      },
    );
  }
}

test("finance turns short-notice pricing off for a category, with a reason", async ({
  browser,
}) => {
  test.skip(
    test.info().project.name === "mobile",
    "One platform-wide category switch per run; desktop covers it",
  );
  const finance = await asStaff(browser, "finance");
  await clearHelicopter(finance.page);
  const posts: Record<string, unknown>[] = [];
  finance.page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/admin/pricing-rules")
    ) {
      posts.push(request.postDataJSON() as Record<string, unknown>);
    }
  });

  try {
    await finance.page.goto("/admin/pricing/rules");
    const section = finance.page.getByRole("region", {
      name: "Short-notice pricing",
    });
    await section
      .getByRole("button", {
        name: "Change short-notice pricing for helicopter",
      })
      .click();
    const dialog = finance.page.getByRole("dialog");
    await dialog
      .getByRole("checkbox", {
        name: "Short-notice pricing is on for helicopter",
      })
      .click();
    // The reason is required.
    await dialog.getByRole("button", { name: "Save new version" }).click();
    await expect(dialog.getByText(/Say why/)).toBeVisible();
    expect(posts).toHaveLength(0);
    await dialog
      .getByRole("textbox", { name: "Reason" })
      .fill("Helicopters are priced by quote only");
    await dialog.getByRole("button", { name: "Save new version" }).click();
    await expect(
      finance.page.getByText("Short-notice pricing saved").first(),
    ).toBeVisible();
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      type: "SHORT_NOTICE",
      scope: "CATEGORY",
      scopeRef: "HELICOPTER",
      config: { enabled: false },
      reason: "Helicopters are priced by quote only",
    });
    // The API kept it: the helicopter row now reads off.
    await expect(
      section.getByRole("row", { name: /^Helicopter/ }).getByRole("cell", {
        name: "Off",
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await clearHelicopter(finance.page);
    await finance.context.close();
  }
});

test("finance changes an operator's fleet curve on its behalf, with a reason", async ({
  page,
  browser,
}) => {
  test.slow();
  const aircraft = await approvedAircraft(page, browser);
  const me = await page.request.get(`${API_URL}operator/me`);
  const operatorId = (await me.json()).data.operatorId as string;
  const finance = await asStaff(browser, "finance");
  const puts: Record<string, unknown>[] = [];
  finance.page.on("request", (request) => {
    if (
      request.method() === "PUT" &&
      request
        .url()
        .endsWith(`/admin/operators/${operatorId}/pricing/short-notice`)
    ) {
      puts.push(request.postDataJSON() as Record<string, unknown>);
    }
  });
  await finance.page.goto(`/admin/operators/${operatorId}`);
  const card = finance.page.getByRole("region", {
    name: "Short-notice pricing (fleet)",
  });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "1 week" }).click();
  await card.getByRole("button", { name: "Save short-notice pricing" }).click();
  await expect(card.getByText(/Say why/)).toBeVisible();
  expect(puts).toHaveLength(0);
  await card
    .getByRole("textbox", { name: "Reason for the change" })
    .fill("Agreed on the phone with the operator");
  await card.getByRole("button", { name: "Save short-notice pricing" }).click();
  await expect(
    finance.page.getByText("Short-notice pricing saved").first(),
  ).toBeVisible();
  expect(puts[0]).toMatchObject({
    enabled: true,
    reason: "Agreed on the phone with the operator",
  });
  // Stored as the operator's own fleet curve (1 week: 7 days and in).
  const stored = await finance.page.request.get(
    `${API_URL}admin/operators/${operatorId}/pricing/short-notice`,
  );
  expect((await stored.json()).data).toMatchObject({
    own: { enabled: true },
    effective: { source: "OPERATOR" },
  });
  // Each aircraft has its own, opened from the table.
  await expect(
    finance.page.getByRole("button", {
      name: new RegExp(`short-notice pricing of ${aircraft.registration}`),
    }),
  ).toBeVisible();
  await finance.context.close();
});
