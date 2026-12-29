import { test, expect } from "@playwright/test";

const RUN_ID = Date.now().toString().slice(-6);
const USER_A = {
  first: `Priya${RUN_ID}`,
  last: "Nair",
  email: `priya.${RUN_ID}@e2e.homiego.example.com`,
  pass: "StrongPass123!",
};
const USER_B = {
  first: `Rohan${RUN_ID}`,
  last: "Verma",
  email: `rohan.${RUN_ID}@e2e.homiego.example.com`,
  pass: "StrongPass123!",
};

test.describe("HomieGo Complete Production User Journey", () => {
  test("full two-user lifecycle, household finances, chores, persistence & responsive check", async ({
    browser,
  }) => {
    const consoleErrors = [];

    // Context A: User A
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageA = await ctxA.newPage();
    pageA.on("pageerror", (err) => consoleErrors.push(err.message));

    // 1. Visit Landing Page & capture screenshot
    await pageA.goto("/");
    await expect(pageA.getByText("Find the right roommate. Build a better home.")).toBeVisible();
    await pageA.screenshot({ path: "docs/screenshots/01-landing.png", fullPage: false });

    // 2. Register User A
    await pageA.goto("/signup");
    await pageA.fill("#s-first", USER_A.first);
    await pageA.fill("#s-last", USER_A.last);
    await pageA.fill("#s-email", USER_A.email);
    await pageA.fill("#s-password", USER_A.pass);
    await pageA.fill("#s-confirm", USER_A.pass);
    await pageA.locator('input[type="checkbox"]').nth(0).check();
    await pageA.locator('input[type="checkbox"]').nth(1).check();
    await pageA.getByRole("button", { name: "Create account" }).click();
    await expect(pageA).toHaveURL(/\/onboarding/);

    // 3. Complete 5-step onboarding for User A
    await pageA.fill("#ob-age", "26");
    await pageA.fill("#ob-occ", "Product Designer");
    await pageA.fill("#ob-bio", "Calm designer looking for a respectful flatshare in Koramangala.");
    await pageA.getByRole("button", { name: /Save & continue/i }).click();
    await pageA.getByRole("button", { name: /Save & continue/i }).click();
    await pageA.getByRole("button", { name: /Save & continue/i }).click();
    await pageA.getByRole("button", { name: /Save & continue/i }).click();
    await pageA.getByRole("button", { name: /Complete onboarding/i }).click();
    await expect(pageA).toHaveURL(/\/dashboard/);
    await expect(pageA.getByText(`Hello, ${USER_A.first}`)).toBeVisible();
    await pageA.screenshot({ path: "docs/screenshots/02-dashboard.png" });

    // 4. Context B: Register User B & complete onboarding
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageB = await ctxB.newPage();
    pageB.on("pageerror", (err) => consoleErrors.push(err.message));

    await pageB.goto("/signup");
    await pageB.fill("#s-first", USER_B.first);
    await pageB.fill("#s-last", USER_B.last);
    await pageB.fill("#s-email", USER_B.email);
    await pageB.fill("#s-password", USER_B.pass);
    await pageB.fill("#s-confirm", USER_B.pass);
    await pageB.locator('input[type="checkbox"]').nth(0).check();
    await pageB.locator('input[type="checkbox"]').nth(1).check();
    await pageB.getByRole("button", { name: "Create account" }).click();
    await expect(pageB).toHaveURL(/\/onboarding/);

    await pageB.fill("#ob-age", "27");
    await pageB.fill("#ob-occ", "Software Engineer");
    await pageB.fill("#ob-bio", "Tidy engineer looking in Koramangala.");
    for (let i = 0; i < 4; i++) {
      await pageB.getByRole("button", { name: /Save & continue/i }).click();
    }
    await pageB.getByRole("button", { name: /Complete onboarding/i }).click();
    await expect(pageB).toHaveURL(/\/dashboard/);

    // 5. User A discovers User B, views compatibility, and sends connection request
    await pageA.goto("/discover");
    await pageA.fill('input[aria-label="Search roommates"]', USER_B.first);
    await expect(pageA.getByText(USER_B.first).first()).toBeVisible();
    await pageA.screenshot({ path: "docs/screenshots/03-discover.png" });

    await pageA.getByRole("link", { name: "View profile" }).first().click();
    await expect(pageA.getByText("Deterministic Compatibility")).toBeVisible();
    await pageA.screenshot({ path: "docs/screenshots/04-compatibility-profile.png" });

    await pageA.getByRole("button", { name: /^Connect$/i }).click();
    await pageA.fill("#pd-intro", "Hi Rohan! Would love to connect about Koramangala.");
    await pageA.getByRole("button", { name: "Send request" }).click();
    await expect(pageA.getByText("Connection request sent", { exact: true })).toBeVisible();

    // 6. User B accepts connection request & exchanges messages
    await pageB.goto("/connections");
    await expect(pageB.getByText(USER_A.first).first()).toBeVisible();
    await pageB.getByRole("button", { name: /Accept/i }).first().click();
    await expect(pageB).toHaveURL(/\/messages/);

    await pageB.fill('input[aria-label="Message text"]', "Hi Priya! Excited to chat.");
    await pageB.getByRole("button", { name: /^Send$/i }).click();
    await expect(pageB.getByText("Hi Priya! Excited to chat.")).toBeVisible();

    // User A sees message and replies
    await pageA.goto("/messages");
    await pageA.getByText(USER_B.first).first().click();
    await expect(pageA.getByText("Hi Priya! Excited to chat.")).toBeVisible();
    await pageA.fill('input[aria-label="Message text"]', "Awesome, let's check out a 2BHK!");
    await pageA.getByRole("button", { name: /^Send$/i }).click();
    await expect(pageA.getByText("Awesome, let's check out a 2BHK!")).toBeVisible();
    await pageA.screenshot({ path: "docs/screenshots/05-messages.png" });

    // 7. User A creates a property listing; User B discovers & saves it
    const propTitle = `Sunlit Loft ${RUN_ID}`;
    await pageA.goto("/properties");
    await pageA.getByRole("button", { name: /List a property/i }).click();
    await pageA.fill("#p-title", propTitle);
    await pageA.fill("#p-rent", "24000");
    await pageA.fill("#p-dep", "60000");
    await pageA.fill("#p-desc", "Bright 2BHK corner apartment with balcony and fiber Wi-Fi.");
    await pageA.getByRole("button", { name: "Publish listing" }).click();
    await expect(pageA.getByText(propTitle).first()).toBeVisible();
    await pageA.screenshot({ path: "docs/screenshots/06-properties.png" });

    await pageB.goto("/properties");
    await pageB.fill('input[aria-label="Search properties"]', propTitle);
    await expect(pageB.getByText(propTitle).first()).toBeVisible();
    await pageB.getByRole("link", { name: "Details" }).first().click();
    await pageB.getByRole("button", { name: /^Save$/i }).click();
    await expect(pageB.getByRole("button", { name: /^Saved$/i })).toBeVisible();

    // 8. User A creates household & invites User B; User B joins
    const hhName = `Loft ${RUN_ID}`;
    await pageA.goto("/household");
    await pageA.getByRole("button", { name: /New household/i }).click();
    await pageA.fill("#hh-name", hhName);
    await pageA.getByRole("dialog").getByRole("button", { name: "Create household" }).click();
    await expect(pageA.getByRole("heading", { name: hhName })).toBeVisible();

    await pageA.getByRole("button", { name: /Invite member/i }).click();
    await pageA.getByRole("button", { name: /Generate invite code/i }).click();
    const codeText = await pageA.locator("code").filter({ hasText: /^HG-/ }).first().textContent();
    expect(codeText).toMatch(/^HG-/);

    await pageB.goto("/household");
    await pageB.getByRole("button", { name: /Join via code/i }).click();
    await pageB.fill("#join-code", codeText.trim());
    await pageB.getByRole("dialog").getByRole("button", { name: "Join household" }).click();
    await expect(pageB.getByRole("heading", { name: hhName })).toBeVisible();

    // 9. User A adds shared expense, verifies balances & records settlement
    await pageA.goto("/expenses");
    await pageA.getByRole("button", { name: /Add expense/i }).click();
    await pageA.fill("#ex-label", "Monthly Groceries");
    await pageA.fill("#ex-amt", "2000");
    await pageA.getByRole("button", { name: "Save expense" }).click();
    await expect(pageA.getByText("Monthly Groceries").first()).toBeVisible();
    await pageA.waitForTimeout(600);
    await pageA.screenshot({ path: "docs/screenshots/07-expenses.png" });

    await pageA.getByRole("button", { name: /Record settlement/i }).first().click();
    await pageA.getByRole("button", { name: /Confirm settlement record/i }).click();
    await expect(pageA.getByText("Everyone is completely settled up!")).toBeVisible();

    // 10. Create & complete a chore
    await pageA.goto("/household");
    await pageA.getByRole("button", { name: "Chores Board" }).click();
    await pageA.fill("#ch-title", "Clean common kitchen");
    await pageA.getByRole("button", { name: "Add chore" }).click();
    await expect(pageA.getByText("Clean common kitchen").first()).toBeVisible();
    await pageA.screenshot({ path: "docs/screenshots/08-household-chores.png" });
    const choreBox = pageA.locator('input[type="checkbox"]').first();
    await choreBox.click();
    await expect(choreBox).toBeChecked();

    // 11. Verify notifications & settings update
    await pageB.goto("/notifications");
    await expect(pageB.getByRole("heading", { name: "Notifications" })).toBeVisible();

    await pageA.goto("/settings");
    await pageA.getByRole("button", { name: "Appearance" }).click();
    await pageA.getByRole("button", { name: "Dark mode" }).click();
    await pageA.waitForTimeout(400);
    await pageA.screenshot({ path: "docs/screenshots/09-settings-dark.png" });
    await pageA.getByRole("button", { name: "Light mode" }).click();

    // 12. Logout, log back in, verify persistence
    await pageA.getByRole("button", { name: "Sign out" }).click();
    await expect(pageA).toHaveURL(/\/login/);

    await pageA.fill("#l-email", USER_A.email);
    await pageA.fill("#l-password", USER_A.pass);
    await pageA.getByRole("button", { name: /^Sign in$/i }).click();
    await expect(pageA).toHaveURL(/\/dashboard/);

    // 13. Verify unauthorized user cannot access /admin
    await pageA.goto("/admin");
    await expect(pageA).toHaveURL(/\/dashboard/);

    // 14. Responsive mobile viewport check (360px & 390px) — no horizontal overflow
    await pageA.setViewportSize({ width: 390, height: 844 });
    await pageA.goto("/dashboard");
    await expect(pageA.getByText(`Hello, ${USER_A.first}`)).toBeVisible();
    const overflow390 = await pageA.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow390).toBe(false);
    await pageA.screenshot({ path: "docs/screenshots/10-mobile-dashboard.png" });

    await pageA.setViewportSize({ width: 360, height: 800 });
    const overflow360 = await pageA.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow360).toBe(false);

    expect(consoleErrors).toEqual([]);
    await ctxA.close();
    await ctxB.close();
  });
});
