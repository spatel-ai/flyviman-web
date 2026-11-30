import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import {
  API_URL,
  expectNoSidewaysScroll,
  PASSWORD,
  signIn,
  unique,
  uniqueEmail,
} from "./support/api";

/**
 * CR-3 F2: operations add an operator from the operators list; its
 * administrator follows the emailed link, accepts the terms with a password
 * and reaches onboarding.
 */

/** A GSTIN that passes the format check, different on every call. */
function uniqueGstin(): string {
  const hex = crypto.randomUUID().replaceAll("-", "");
  const n = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  const digit = (i: number) => String(n(i) % 10);
  const letter = (i: number) => String.fromCharCode(65 + (n(i) % 26));
  return [
    digit(0),
    digit(2),
    letter(4),
    letter(6),
    letter(8),
    letter(10),
    letter(12),
    digit(14),
    digit(16),
    digit(18),
    digit(20),
    letter(22),
    "123456789"[n(24) % 9],
    "Z",
    letter(26),
  ].join("");
}

/** The emailed invitation link exactly as sent, query string included. */
async function invitationLink(
  request: APIRequestContext,
  to: string,
): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(async () => {
      const response = await request.get(`${API_URL}dev/outbox`, {
        params: { to },
      });
      const messages = (await response.json()).data as { body: string }[];
      link = messages
        .map((m) => /(\/reset-password\?[^\s]+)/.exec(m.body)?.[1])
        .find(Boolean);
      return link;
    })
    .toBeTruthy();
  return link!;
}

async function addOperator(
  page: Page,
  values: { legalName: string; gstin: string; email: string },
) {
  await page.getByRole("button", { name: "Add operator" }).click();
  const dialog = page.getByRole("dialog", { name: "Add operator" });
  await dialog
    .getByRole("textbox", { name: "Legal name" })
    .fill(values.legalName);
  await dialog
    .getByRole("textbox", { name: "Trading name (optional)" })
    .fill("Coastal Rotors");
  await dialog
    .getByRole("textbox", { name: "GSTIN (optional)" })
    .fill(values.gstin);
  await dialog
    .getByRole("textbox", { name: "Registration number (optional)" })
    .fill(unique("U62100KL2019PTC").slice(0, 40));
  await dialog
    .getByRole("textbox", { name: "Company phone (optional)" })
    .fill("+91 484 200 1234");
  await dialog
    .getByRole("textbox", { name: "Administrator's name" })
    .fill("Meera Nair");
  await dialog
    .getByRole("textbox", { name: "Administrator's email" })
    .fill(values.email);
  await dialog.getByRole("button", { name: "Add and send invitation" }).click();
  return dialog;
}

test("operations add an operator; its administrator accepts the terms with a password and reaches onboarding", async ({
  page,
  browser,
}) => {
  test.slow();
  const legalName = unique("Coastal Rotors");
  const email = uniqueEmail("invited-admin");
  await signIn(page, "ops", "/admin/operators");
  await expect(
    page.getByRole("heading", { level: 1, name: "Operators" }),
  ).toBeVisible();

  await addOperator(page, { legalName, gstin: uniqueGstin(), email });
  await expect(page).toHaveURL(/\/admin\/operators\/[0-9a-f-]{36}$/);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: legalName }),
  ).toBeVisible();
  await expect(
    main.getByText("Invited, pending", { exact: true }),
  ).toBeVisible();
  await expect(main.getByText("Draft", { exact: true }).first()).toBeVisible();
  // Operations see no rates on the way (D-179).
  await expect(main.getByRole("heading", { name: "Pricing" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  // Sending it again replaces the link.
  await main.getByRole("button", { name: "Resend invite" }).click();
  await page
    .getByRole("dialog", { name: "Send the invitation again?" })
    .getByRole("button", { name: "Send invitation" })
    .click();
  await expect(
    page.getByText("Invitation sent again", { exact: true }).first(),
  ).toBeVisible();

  // The administrator opens the link as emailed: it asks for the terms.
  const link = await invitationLink(page.request, email);
  expect(link).toContain("terms=1");
  const context = await browser.newContext();
  const invitee = await context.newPage();
  await invitee.goto(link);
  await invitee
    .getByRole("textbox", { name: "New password", exact: true })
    .fill(PASSWORD);
  await invitee
    .getByRole("textbox", { name: "Repeat the new password" })
    .fill(PASSWORD);
  await invitee.getByRole("button", { name: "Set password" }).click();
  await expect(
    invitee
      .getByText("Accept the terms and the privacy policy to continue.", {
        exact: true,
      })
      .first(),
  ).toBeVisible();

  await invitee.getByRole("checkbox", { name: /I accept the/ }).check();
  await invitee.getByRole("button", { name: "Set password" }).click();
  await expect(
    invitee.getByText(/Your password has been set/).first(),
  ).toBeVisible();
  await invitee.getByRole("link", { name: "Sign in" }).click();
  await invitee.getByRole("textbox", { name: "Email" }).fill(email);
  await invitee.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await invitee.getByRole("button", { name: "Sign in" }).click();
  await expect(invitee).toHaveURL(/\/operator\/onboarding$/);
  await expect(
    invitee
      .getByRole("region", { name: "Application status" })
      .getByText("Draft", { exact: true })
      .first(),
  ).toBeVisible();
  await context.close();

  // Accepted: the badge and the action are gone.
  await page.reload();
  await expect(
    main.getByRole("heading", { level: 1, name: legalName }),
  ).toBeVisible();
  await expect(main.getByText("Invited, pending", { exact: true })).toHaveCount(
    0,
  );
  await expect(main.getByRole("button", { name: "Resend invite" })).toHaveCount(
    0,
  );
});

test("adding an operator whose GSTIN is registered says so under the field and links to that operator", async ({
  page,
}) => {
  test.slow();
  const gstin = uniqueGstin();
  await signIn(page, "ops", "/admin/operators");
  await addOperator(page, {
    legalName: unique("Coastal Rotors"),
    gstin,
    email: uniqueEmail("invited-admin"),
  });
  await expect(page).toHaveURL(/\/admin\/operators\/[0-9a-f-]{36}$/);
  const first = page.url();

  await page.goto("/admin/operators");
  const dialog = await addOperator(page, {
    legalName: unique("Coastal Rotors Again"),
    gstin: gstin.toLowerCase(),
    email: uniqueEmail("invited-admin"),
  });
  await expect(
    dialog
      .getByText("An operator with this GSTIN is already registered.", {
        exact: true,
      })
      .first(),
  ).toBeVisible();
  await dialog
    .getByRole("link", { name: "Open the operator already registered" })
    .click();
  await expect(page).toHaveURL(first);
});

test("finance sees the operators list without the Add operator button", async ({
  page,
}) => {
  await signIn(page, "finance");
  await expect(page).toHaveURL("/admin");
  // The button depends on the role, so wait until the page knows it.
  const me = page.waitForResponse(
    (response) =>
      /\/api\/v1\/me(\?|$)/.test(response.url()) && response.status() === 200,
  );
  await page.goto("/admin/operators");
  await me;
  await expect(
    page.getByRole("heading", { level: 1, name: "Operators" }),
  ).toBeVisible();
  await expect(
    page.getByRole("searchbox", { name: "Search by company name" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Add operator" })).toHaveCount(
    0,
  );
});
