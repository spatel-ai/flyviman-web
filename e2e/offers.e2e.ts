import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { API_URL, expectNoSidewaysScroll, signIn } from "./support/api";
import { setDate } from "./support/pickers";

/** Offers: staff publish them with a picture; visitors see them on the home page. */

// A real 1 x 1 PNG, so the browser can decode it.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function removeOffers(context: BrowserContext, titles: string[]) {
  const csrf = (await context.cookies()).find(
    (c) => c.name === "csrf_token",
  )?.value;
  const headers = { "X-CSRF-Token": csrf ?? "" };
  const listed = await context.request.get(`${API_URL}admin/content/offers`);
  for (const offer of (await listed.json()).data as {
    id: string;
    title: string;
  }[]) {
    if (titles.includes(offer.title)) {
      await context.request.delete(
        `${API_URL}admin/content/offers/${offer.id}`,
        {
          headers,
        },
      );
    }
  }
}

/** Digits read as an amount, which an offer title cannot state. */
const letters = (text: string) =>
  text.replace(/\d/g, (d) => "abcdefghij"[Number(d)]);

async function addOffer(
  page: Page,
  title: string,
  options: { from?: string } = {},
) {
  await page.getByRole("button", { name: "Add offer" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("One line").fill("Fly the winter routes.");
  await dialog
    .getByLabel("Picture")
    .setInputFiles({ name: "offer.png", mimeType: "image/png", buffer: PNG });
  await expect(dialog.getByText("A picture is attached.")).toBeVisible();
  await dialog.getByLabel("Button label").fill("Search flights");
  await dialog.getByLabel("Button path").fill("/search");
  if (options.from) await setDate(dialog, "Shows from", options.from);
  await dialog.getByRole("checkbox", { name: "Published" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("row", { name: new RegExp(title) }),
  ).toBeVisible();
}

test("a published offer shows on the home page with its picture; a scheduled one does not", async ({
  page,
  context,
}) => {
  test.slow();
  const live = `Winter sale ${letters(randomUUID().slice(0, 8))}`;
  const later = `Spring sale ${letters(randomUUID().slice(0, 8))}`;
  await signIn(page, "ops", "/admin/content?tab=offers");
  await expect(page.getByRole("button", { name: "Add offer" })).toBeVisible();
  try {
    await addOffer(page, live);
    await addOffer(page, later, {
      from: `${new Date().getFullYear() + 1}-06-15`,
    });

    await page.goto("/");
    const strip = page.getByTestId("offer-strip");
    await expect(strip.getByRole("heading", { name: live })).toBeVisible();
    await expect(strip.getByText(later)).toHaveCount(0);
    const image = strip.locator("img").first();
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(
      strip.getByRole("link", { name: "Search flights" }).first(),
    ).toHaveAttribute("href", "/search");
    await expectNoSidewaysScroll(page);
  } finally {
    await removeOffers(context, [live, later]);
  }
});

test("an offer does not scroll the page sideways on a phone", async ({
  page,
  context,
}) => {
  const title = `Phone sale ${letters(randomUUID().slice(0, 8))}`;
  await signIn(page, "ops", "/admin/content?tab=offers");
  await expect(page.getByRole("button", { name: "Add offer" })).toBeVisible();
  try {
    await addOffer(page, title);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expectNoSidewaysScroll(page);
  } finally {
    await removeOffers(context, [title]);
  }
});

test("only a super administrator sees the promotion code field", async ({
  page,
}) => {
  await signIn(page, "ops", "/admin/content?tab=offers");
  await page.getByRole("button", { name: "Add offer" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Button label")).toBeVisible();
  await expect(dialog.getByLabel("Promotion code")).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, "superAdmin", "/admin/content?tab=offers");
  await page.getByRole("button", { name: "Add offer" }).click();
  await expect(
    page.getByRole("dialog").getByLabel("Promotion code"),
  ).toBeVisible();
});
