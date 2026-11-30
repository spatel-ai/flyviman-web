import { expect, test } from "@playwright/test";

/**
 * The home page assistant against the real API's mock assistant. The API's
 * own suite covers the gate, masking and limits.
 */

test.describe("desktop", () => {
  test.skip(({ isMobile }) => isMobile, "desktop layout");

  test("opens, answers and offers a link", async ({ page }) => {
    await page.goto("/");
    const launcher = page.getByTestId("chat-launcher");
    await expect(launcher).toBeVisible();
    await launcher.click();

    const panel = page.getByRole("dialog", { name: "Ask Flyviman" });
    await expect(panel).toBeVisible();
    await expect(
      panel.getByText("Medical emergency? Call 112 now."),
    ).toBeVisible();

    await panel.getByLabel("Your message").fill("How do empty legs work?");
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(panel.getByText(/repositioning flights/)).toBeVisible();
    await expect(
      panel.getByRole("link", { name: "Search flights" }),
    ).toHaveAttribute("href", "/search");
    // Still there with a conversation going.
    await expect(
      panel.getByText("Medical emergency? Call 112 now."),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });

  test("a suggested question can be tapped, and no amount is ever shown", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByTestId("chat-launcher").click();
    const panel = page.getByRole("dialog", { name: "Ask Flyviman" });
    await panel
      .getByRole("button", { name: "What is the cancellation policy?" })
      .click();
    await expect(
      panel.getByRole("link", { name: "Read the terms" }),
    ).toHaveAttribute("href", "/legal/terms");
    await expect(panel).not.toContainText(/₹|INR|Rs\./);
  });

  test("says so when the assistant cannot be reached", async ({ page }) => {
    await page.route("**/chat/messages", (route) => route.abort());
    await page.goto("/");
    await page.getByTestId("chat-launcher").click();
    const panel = page.getByRole("dialog", { name: "Ask Flyviman" });
    await panel.getByLabel("Your message").fill("hello");
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(panel.getByText(/could not answer just now/)).toBeVisible();
    await expect(
      panel.getByRole("link", { name: "Send an enquiry" }),
    ).toBeVisible();
  });
});

test.describe("phone", () => {
  test.skip(({ isMobile }) => isMobile, "sized explicitly below");
  test.use({ viewport: { width: 390, height: 844 } });

  test("is hidden over the hero film, appears after it, opens full screen", async ({
    page,
  }) => {
    await page.goto("/");
    const launcher = page.getByTestId("chat-launcher");
    await expect(launcher).toBeHidden();

    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight }),
    );
    await expect(launcher).toBeVisible();
    // Clear of the tab bar.
    const bar = page.getByRole("navigation").last();
    const [launcherBox, barBox] = [
      await launcher.boundingBox(),
      await bar.boundingBox(),
    ];
    expect(launcherBox!.y + launcherBox!.height).toBeLessThanOrEqual(barBox!.y);

    await launcher.click();
    const panel = page.getByRole("dialog", { name: "Ask Flyviman" });
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(389);
    expect(box!.height).toBeGreaterThanOrEqual(843);
    await expect(
      panel.getByText("Medical emergency? Call 112 now."),
    ).toBeVisible();

    // Scrolling back to the film hides the launcher again.
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.scrollTo({ top: 0 }));
    await expect(launcher).toBeHidden();
  });
});

test.describe("turned phone", () => {
  test.skip(({ isMobile }) => isMobile, "sized explicitly below");
  test.use({ viewport: { width: 852, height: 393 } });

  test("is hidden over the hero and the search card, appears after them", async ({
    page,
  }) => {
    await page.goto("/");
    const launcher = page.getByTestId("chat-launcher");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(launcher).toBeHidden();

    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight }),
    );
    await expect(launcher).toBeVisible();
    // Past the hero: nothing of the search card is on screen under it.
    await expect(page.locator(".hero-track")).not.toBeInViewport();
  });
});
