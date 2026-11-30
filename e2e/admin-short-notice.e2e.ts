import { expect, test, type Page, type Route } from "@playwright/test";
import { API_URL } from "./support/api";
import { approvedAircraft, asStaff } from "./support/operators";

/**
 * CR-4 short-notice pricing, admin only (owner, 2026-11-30). The curve endpoints are
 * built in parallel (slot 7), so they are stubbed here with `page.route`;
 * TODO-merge: swap the stubs for the real API once both are merged.
 */

const DEFAULT = {
  enabled: true,
  steps: [
    { minDays: 14, factor: 1 },
    { minDays: 10, factor: 1.2 },
    { minDays: 7, factor: 1.3 },
    { minDays: 4, factor: 1.4 },
    { minDays: 2, factor: 1.5 },
    { minDays: 1, factor: 1.8 },
    { minDays: 0, factor: 2 },
  ],
};

const VIEW = {
  own: null,
  effective: { ...DEFAULT, source: "PLATFORM" },
  masterEnabled: true,
  platformDefault: DEFAULT,
};

function cors(route: Route) {
  const origin = route.request().headers()["origin"] ?? "*";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET,PUT,POST,PATCH,OPTIONS",
  };
}

/** Serves a curve at `pattern`: GET gives `view`, PUT is recorded and echoed as set. */
async function stubCurve(
  page: Page,
  pattern: string | RegExp,
  view: unknown = VIEW,
) {
  const puts: Record<string, unknown>[] = [];
  await page.route(pattern, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: cors(route) });
    } else if (request.method() === "PUT") {
      const body = request.postDataJSON() as Record<string, unknown>;
      puts.push(body);
      await route.fulfill({
        status: 200,
        headers: cors(route),
        json: {
          data: { ...(view as object), own: body.inherit ? null : body },
          meta: { requestId: "stub" },
        },
      });
    } else {
      await route.fulfill({
        status: 200,
        headers: cors(route),
        json: { data: view, meta: { requestId: "stub" } },
      });
    }
  });
  return puts;
}

test("finance turns short-notice pricing off for a category, with a reason", async ({
  browser,
}) => {
  const finance = await asStaff(browser, "finance");
  const posts: Record<string, unknown>[] = [];
  // TODO-merge: the real API accepts type=SHORT_NOTICE once slot 7 is merged.
  await finance.page.route(/\/admin\/pricing-rules\?.*SHORT_NOTICE/, (route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers: cors(route) })
      : route.fulfill({
          status: 200,
          headers: cors(route),
          json: { data: [], meta: { requestId: "stub", total: 0 } },
        }),
  );
  await finance.page.route(/\/admin\/pricing-rules$/, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: cors(route) });
    }
    if (request.method() !== "POST") return route.fallback();
    posts.push(request.postDataJSON() as Record<string, unknown>);
    return route.fulfill({
      status: 201,
      headers: cors(route),
      json: { data: {}, meta: { requestId: "stub" } },
    });
  });

  await finance.page.goto("/admin/pricing/rules");
  const section = finance.page.getByRole("region", {
    name: "Short-notice pricing",
  });
  await section
    .getByRole("button", { name: "Change short-notice pricing for helicopter" })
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
  await finance.context.close();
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
  const puts = await stubCurve(
    finance.page,
    new RegExp(`/admin/operators/${operatorId}/pricing/short-notice$`),
  );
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
  // Each aircraft has its own, opened from the table.
  await expect(
    finance.page.getByRole("button", {
      name: new RegExp(`short-notice pricing of ${aircraft.registration}`),
    }),
  ).toBeVisible();
  await finance.context.close();
});
