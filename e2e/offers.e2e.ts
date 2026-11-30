import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { API_URL, expectNoSidewaysScroll, signIn } from "./support/api";
import { setDate } from "./support/pickers";

/**
 * Offers: staff publish them with a picture or a built-in illustration;
 * visitors see them on the home page in a grid with no half-empty rows.
 */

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
  options: { from?: string; artwork?: string } = {},
) {
  await page.getByRole("button", { name: "Add offer" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("One line").fill("Fly the winter routes.");
  if (options.artwork) {
    const picker = dialog.getByRole("group", { name: "Illustration" });
    await picker.getByText(options.artwork, { exact: true }).click();
    await expect(
      picker.getByRole("radio", { name: options.artwork }),
    ).toBeChecked();
  } else {
    await dialog
      .getByLabel("Upload a picture instead")
      .setInputFiles({ name: "offer.png", mimeType: "image/png", buffer: PNG });
    await expect(dialog.getByText("A picture is attached.")).toBeVisible();
  }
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

test("an offer with an illustration and no picture shows its artwork", async ({
  page,
  context,
}) => {
  const title = `Mountain sale ${letters(randomUUID().slice(0, 8))}`;
  await signIn(page, "ops", "/admin/content?tab=offers");
  await expect(page.getByRole("button", { name: "Add offer" })).toBeVisible();
  try {
    await addOffer(page, title, { artwork: "Mountains" });
    await page.goto("/");
    const card = page
      .getByTestId("offer-card")
      .filter({ has: page.getByRole("heading", { name: title }) });
    await expect(card.locator('svg[data-offer-art="mountains"]')).toBeVisible();
    await expect(card.locator("img")).toHaveCount(0);
  } finally {
    await removeOffers(context, [title]);
  }
});

test("the offer grid fills its rows at every width", async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "sets its own widths");
  test.slow();
  // Four published illustration offers, so there are always enough to lay
  // out; other offers may come and go while this runs.
  await signIn(page, "ops", "/admin");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/admin$/);
  const csrf = (await context.cookies()).find(
    (c) => c.name === "csrf_token",
  )?.value;
  const titles = ["coast", "mountains", "empty-leg", "skyline"].map(
    (artwork) => [
      artwork,
      `Grid ${artwork} ${letters(randomUUID().slice(0, 6))}`,
    ],
  );
  try {
    for (const [artwork, title] of titles) {
      const created = await context.request.post(
        `${API_URL}admin/content/offers`,
        {
          headers: { "X-CSRF-Token": csrf ?? "" },
          data: {
            title,
            body: "Fly the winter routes.",
            artwork,
            ctaLabel: "Search flights",
            ctaPath: "/search",
            published: true,
          },
        },
      );
      expect(created.ok(), await created.text()).toBe(true);
    }
    // Reduced motion: no card waits below the screen, offset by its reveal.
    await page.emulateMedia({ reducedMotion: "reduce" });

    const layout = async (width: number) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      // Visible ones only: a streamed page may hold a hidden copy for a moment.
      const cards = page.getByTestId("offer-card").filter({ visible: true });
      await expect(cards.nth(3)).toBeAttached();
      await expectNoSidewaysScroll(page);
      const boxes = await cards.evaluateAll((elements) =>
        elements.map((element) => {
          const box = element.getBoundingClientRect();
          return { top: Math.round(box.top), height: Math.round(box.height) };
        }),
      );
      expect(boxes.length).toBeGreaterThanOrEqual(4);
      // Every card the same height, wherever its row.
      for (const box of boxes) {
        expect(Math.abs(box.height - boxes[0].height)).toBeLessThanOrEqual(1);
      }
      return boxes.map((box) => box.top);
    };

    // Phones: one swipeable row.
    const phone = await layout(390);
    expect(new Set(phone).size).toBe(1);
    // Tablets: two per row.
    const tablet = await layout(768);
    expect(tablet[1]).toBe(tablet[0]);
    expect(tablet[2]).toBeGreaterThan(tablet[0]);
    // Laptops and desktops: four in one row.
    for (const width of [1280, 1440]) {
      const desktop = await layout(width);
      expect(new Set(desktop.slice(0, 4)).size).toBe(1);
    }
  } finally {
    await removeOffers(
      context,
      titles.map(([, title]) => title),
    );
  }
});
