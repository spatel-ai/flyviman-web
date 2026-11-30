import {
  expect,
  test,
  type Browser,
  type Page,
  type Route,
} from "@playwright/test";
import {
  API_URL,
  latestPasswordLink,
  PASSWORD,
  signIn,
  uniqueEmail,
} from "./support/api";
import {
  approvedAircraft,
  approvedOperator,
  asStaff,
  csrf,
} from "./support/operators";
import { requestedTrip } from "./support/requests";

/**
 * CR-4 short-notice pricing, operator and admin web. The curve endpoints are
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

test("an operator administrator sets the fleet curve from a preset and sees the chart and example", async ({
  page,
  browser,
}) => {
  test.slow();
  await approvedOperator(page, browser);
  const puts = await stubCurve(page, /\/operator\/pricing\/short-notice$/);

  await page.goto("/operator/pricing");
  const card = page.getByRole("region", { name: "Short-notice pricing" });
  await expect(card.getByTestId("short-notice-source")).toHaveText(
    "Using Flyviman's default",
  );
  await expect(
    card.getByText(
      "Example: ₹1,00,000 operator price, departing in 5 days → ₹1,40,000",
    ),
  ).toBeVisible();
  await expect(card.getByTestId("short-notice-bar")).toHaveCount(15);

  await card.getByRole("button", { name: "1 week" }).click();
  await expect(
    card.getByRole("textbox", { name: "Applies from N days before departure" }),
  ).toHaveValue("7");
  await expect(card.getByText(/departing in 5 days → ₹1,30,000/)).toBeVisible();
  await card.getByRole("button", { name: "Save short-notice pricing" }).click();
  await expect(
    page.getByText("Short-notice pricing saved").first(),
  ).toBeVisible();
  expect(puts).toEqual([
    {
      enabled: true,
      steps: [
        { minDays: 7, factor: 1 },
        { minDays: 0, factor: 1.3 },
      ],
    },
  ]);
});

test("a step that falls closer to departure is a warning, not an error", async ({
  page,
  browser,
}) => {
  test.slow();
  await approvedOperator(page, browser);
  await stubCurve(page, /\/operator\/pricing\/short-notice$/);
  await page.goto("/operator/pricing");
  const card = page.getByRole("region", { name: "Short-notice pricing" });
  await card.getByLabel("Step 7, multiplier").fill("1.1");
  await expect(
    card.getByText(/The multiplier drops from 1.80 to 1.10/),
  ).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Save short-notice pricing" }),
  ).toBeEnabled();
  await card.getByLabel("Step 7, multiplier").fill("3.5");
  await expect(card.getByText(/Between 1.00 and 3.00/)).toBeVisible();
});

test("a new aircraft carries its own curve only when changed from the fleet curve", async ({
  page,
  browser,
}) => {
  test.slow();
  await approvedOperator(page, browser);
  await stubCurve(page, /\/operator\/pricing\/short-notice$/);
  // The create route is real; the curve is read, then removed before it is forwarded.
  const bodies: Record<string, unknown>[] = [];
  await page.route(/\/operator\/aircraft$/, async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    const body = request.postDataJSON() as Record<string, unknown>;
    bodies.push(body);
    const { shortNotice: _ignored, ...rest } = body;
    void _ignored;
    return route.continue({ postData: JSON.stringify(rest) });
  });

  async function fill(registration: string) {
    await page.goto("/operator/aircraft/new");
    await page
      .getByRole("textbox", { name: "Registration" })
      .fill(registration);
    await page.getByRole("textbox", { name: "Manufacturer" }).fill("Bell");
    await page.getByRole("textbox", { name: "Model" }).fill("407");
    await page
      .getByRole("spinbutton", { name: "Passenger capacity" })
      .fill("5");
    await page.getByRole("spinbutton", { name: "Range (km)" }).fill("600");
    await page.getByRole("textbox", { name: "Find the home base" }).fill("BOM");
    await page.getByRole("combobox", { name: "Home base" }).click();
    await page
      .getByRole("option", { name: /Mumbai/ })
      .first()
      .click();
  }

  // Untouched: inherit, nothing sent.
  await fill(`VT-${Date.now().toString(36).toUpperCase().slice(-6)}`);
  await expect(page.getByTestId("short-notice-source")).toHaveText(
    "Using Flyviman's default",
  );
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(/\/operator\/aircraft\/[0-9a-f-]{36}$/);
  expect(bodies[0]).not.toHaveProperty("shortNotice");

  // Changed: the curve is sent.
  await fill(`VT-${(Date.now() + 1).toString(36).toUpperCase().slice(-6)}`);
  await page.getByRole("button", { name: "1 month" }).click();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(/\/operator\/aircraft\/[0-9a-f-]{36}$/);
  expect(bodies[1].shortNotice).toEqual({
    enabled: true,
    steps: [
      { minDays: 30, factor: 1 },
      { minDays: 3, factor: 1.5 },
      { minDays: 0, factor: 2 },
    ],
  });
});

/** Invites staff through the API (the administrator is signed in on `admin`), accepts the link and signs in. */
async function staffMember(
  browser: Browser,
  admin: Page,
  access: { aircraftIds: string[]; capabilities: string[] },
) {
  const email = uniqueEmail("staff");
  const invited = await admin.request.post(`${API_URL}operator/staff`, {
    headers: await csrf(admin),
    data: {
      email,
      allAircraft: access.aircraftIds.length === 0,
      ...access,
    },
  });
  expect(invited.status()).toBe(201);
  const context = await browser.newContext();
  const staff = await context.newPage();
  await staff.goto(await latestPasswordLink(staff.request, email));
  await staff
    .getByRole("textbox", { name: "New password", exact: true })
    .fill(PASSWORD);
  await staff
    .getByRole("textbox", { name: "Repeat the new password" })
    .fill(PASSWORD);
  await staff.getByRole("button", { name: "Set password" }).click();
  await signIn(staff, { email, password: PASSWORD });
  await expect(staff).toHaveURL(/\/operator$/);
  return { context, staff };
}

test("staff with manage aircraft see the aircraft's curve, without its rate; others do not see it", async ({
  page,
  browser,
}) => {
  test.slow();
  const aircraft = await approvedAircraft(page, browser);
  const manager = await staffMember(browser, page, {
    aircraftIds: [aircraft.id],
    capabilities: ["MANAGE_AIRCRAFT"],
  });
  const bookings = await staffMember(browser, page, {
    aircraftIds: [],
    capabilities: ["MANAGE_BOOKINGS"],
  });
  const curve = new RegExp(
    `/operator/aircraft/${aircraft.id}/pricing/short-notice$`,
  );
  await stubCurve(manager.staff, curve);
  await stubCurve(bookings.staff, curve);

  await manager.staff.goto(`/operator/aircraft/${aircraft.id}`);
  const card = manager.staff.getByRole("region", {
    name: "Short-notice pricing",
  });
  await expect(card).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Use the fleet curve" }),
  ).toBeVisible();
  // The hourly rate stays with the administrator.
  await expect(
    manager.staff.getByRole("button", { name: "Save pricing" }),
  ).toHaveCount(0);

  await bookings.staff.goto(`/operator/aircraft/${aircraft.id}`);
  await expect(
    bookings.staff.getByRole("region", { name: "Short-notice pricing" }),
  ).toHaveCount(0);
  await manager.context.close();
  await bookings.context.close();
});

test("finance turns short-notice pricing off for a category, with a reason", async ({
  browser,
}) => {
  const finance = await asStaff(browser, "finance");
  const posts: Record<string, unknown>[] = [];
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

test("the quote form shows a suggested price that includes the short-notice factor, and the typed price stays final", async ({
  page,
  browser,
}) => {
  test.slow();
  const trip = await requestedTrip(page, browser, { priced: true });
  await page.route(
    new RegExp(`/operator/booking-requests/${trip.reference}$`),
    async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const response = await route.fetch();
      const json = await response.json();
      json.data.suggestedOperatorPriceMinor = 8_400_000;
      json.data.shortNoticeFactor = 1.4;
      await route.fulfill({ response, json });
    },
  );
  await page.goto(`/operator/requests/${trip.reference}`);
  await page.getByRole("button", { name: "Send a quote" }).click();
  const dialog = page.getByRole("dialog");
  const suggestion = dialog.getByTestId("quote-suggestion");
  await expect(
    suggestion.getByText("Suggested price (includes short-notice ×1.4)"),
  ).toBeVisible();
  await expect(suggestion.getByText("₹84,000")).toBeVisible();
  await expect(suggestion.getByText("Estimate")).toBeVisible();
  // Nothing is filled in for the operator.
  await expect(
    dialog.getByRole("textbox", { name: "Your price (₹)" }),
  ).toHaveValue("");
});
