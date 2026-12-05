import { expect, test, type Page } from "@playwright/test";

async function loginAsTestAccount(page: Page, email: string) {
  await page.goto("/login");
  const btn = page.locator(`button[name="demoEmail"][value="${email}"]`);
  await expect(btn).toBeVisible();
  await btn.click();
  await page.waitForURL((url) => url.pathname !== "/login");
}

test.describe("Tumbled Cafe core E2E flows", () => {
  test("guest browses menu, customizes a drink with add-ons, and adds it to the bag", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "House signatures" })).toBeVisible();

    // Filter by Coffee and open Spanish Latte.
    await page.getByRole("button", { name: /^Coffee\b/ }).click();
    await page.getByRole("button", { name: "Spanish Latte" }).first().click();

    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Add-ons")).toBeVisible();

    // Select an add-on checkbox and add to bag.
    await dialog.getByLabel(/Extra espresso shot/).check();
    await dialog.getByRole("button", { name: /Add to bag/i }).click();
    await expect(dialog).toBeHidden();

    // Open bag drawer and confirm item + add-on summary appear.
    await page.getByRole("button", { name: /bag/i }).first().click();
    await expect(page.getByRole("heading", { name: "Your bag" })).toBeVisible();
    await expect(page.locator("#bag-drawer")).toContainText("Spanish Latte");
    await expect(page.locator("#bag-drawer")).toContainText("Extra espresso shot");
  });

  test("customer books a scheduled pickup order and cancels it for a refund", async ({ page }) => {
    await loginAsTestAccount(page, "customer@tumbled.test");
    await expect(page).toHaveURL(/\/$/);

    // Add a drink via the product dialog.
    await page.getByRole("button", { name: "Spanish Latte" }).first().click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /Add to bag/i }).click();
    await expect(dialog).toBeHidden();

    // Go to checkout, choose Pickup, pick the first available time slot, and place the order.
    await page.goto("/checkout");
    await page.getByRole("radio", { name: /^Pickup/i }).check();
    const firstSlot = page.getByRole("group", { name: /pickup slots/i }).locator('input[type="radio"]').first();
    await expect(firstSlot).toBeAttached();
    await firstSlot.check({ force: true });

    await page.getByRole("button", { name: /Place order/i }).click();
    await page.waitForURL(/\/orders\/TC-/);
    await expect(page.getByText(/Placed/i).first()).toBeVisible();

    // Cancel while still placed.
    await page.getByRole("button", { name: /Cancel order/i }).click();
    const confirmBtn = page.locator("dialog[open]").getByRole("button", { name: /Cancel order/i });
    if (await confirmBtn.isVisible()) {
      await confirmBtn.click();
    }
    await expect(page.getByText(/Cancelled/i).first()).toBeVisible();
  });

  test("staff roles see only their work navigation and cannot access unauthorized areas", async ({ page }) => {
    // Cashier lands on POS, sees POS/Kitchen/Shifts only, no customer Menu/Wallet/Bag, blocked from /admin.
    await loginAsTestAccount(page, "cashier@tumbled.test");
    await expect(page).toHaveURL(/\/staff\/pos/);
    const headerNav = page.locator("header nav");
    await expect(headerNav.getByRole("link", { name: "POS" })).toBeVisible();
    await expect(headerNav.getByRole("link", { name: "Kitchen" })).toBeVisible();
    await expect(headerNav.getByRole("link", { name: "Shifts" })).toBeVisible();
    await expect(headerNav.getByRole("link", { name: "Menu" })).toHaveCount(0);
    await expect(headerNav.getByRole("link", { name: "Wallet" })).toHaveCount(0);
    await expect(page.locator('header button[aria-label*="bag" i]')).toHaveCount(0);

    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin$/);

    // Log out before switching to Owner (signed-in users hitting /login are redirected to their workspace).
    await page.goto("/account");
    await page.getByRole("button", { name: /Log out/i }).click();
    await page.waitForURL((url) => url.pathname === "/");

    // Owner lands on /admin and can open wallets & reports.
    await loginAsTestAccount(page, "owner@tumbled.test");
    await expect(page).toHaveURL(/\/admin/);
    await page.goto("/admin/wallets");
    await expect(page.getByRole("heading", { name: /Wallet top-ups/i })).toBeVisible();
  });

  test("daily reset cron endpoint rejects unauthenticated calls", async ({ request }) => {
    const res = await request.get("/api/cron/reset-demo");
    expect([401, 503]).toContain(res.status());
  });
});
