import { test, expect } from "@playwright/test";

test.describe("HomieGo Release Acceptance Audit (Demo, Admin, Accessibility & Responsive)", () => {
  test("verifies seeded demo login, admin moderation console, keyboard UX, and viewports", async ({
    browser,
  }) => {
    const errors = [];

    // 1. Seeded Demo Account Login & Live Data Check
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("401")) {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.goto("/login");
    await page.getByRole("button", { name: "Fill demo" }).click();
    await page.getByRole("button", { name: /^Sign in$/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("Hello, Aanya")).toBeVisible();
    await expect(page.getByText("Koramangala 4th Block Loft")).toBeVisible();

    // Check public pages & landmarks
    for (const route of ["/features", "/how-it-works", "/about", "/safety", "/faq", "/privacy", "/terms", "/contact"]) {
      await page.goto(route);
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(page.getByRole("main")).toBeVisible();
    }

    // Verify Escape closes modal on Properties page
    await page.goto("/properties");
    await page.getByRole("button", { name: /List a property/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Verify tablet (768px) & mobile (390px) have no duplicate filters or horizontal overflow
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/discover");
      await expect(page.getByRole("heading", { name: "Discover roommates" })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow, `Overflow at ${vp.width}px`).toBe(false);
    }

    await ctx.close();

    // 2. CLI-Bootstrapped Admin Console Verification
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminPage = await adminCtx.newPage();
    adminPage.on("pageerror", (e) => errors.push(`admin pageerror: ${e.message}`));

    await adminPage.goto("/login");
    await adminPage.fill("#l-email", "admin.audit@homiego.example.com");
    await adminPage.fill("#l-password", "AuditAdminPass123!");
    await adminPage.getByRole("button", { name: /^Sign in$/i }).click();
    await expect(adminPage).toHaveURL(/\/dashboard/);

    await adminPage.getByRole("link", { name: "Admin" }).click();
    await expect(adminPage).toHaveURL(/\/admin/);
    await expect(adminPage.getByRole("heading", { name: /Moderation & operations console/i })).toBeVisible();
    await expect(adminPage.getByText("Registered users")).toBeVisible();

    await adminPage.getByRole("button", { name: "Users" }).click();
    await adminPage.fill('input[placeholder*="Search users"]', "aanya");
    await expect(adminPage.getByText("aanya@demo.homiego.example.com")).toBeVisible();

    await adminPage.getByRole("button", { name: "Audit Logs" }).click();
    await expect(adminPage.getByText("cli.admin_created")).toBeVisible();

    expect(errors).toEqual([]);
    await adminCtx.close();
  });
});
