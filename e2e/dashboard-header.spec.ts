import { expect, test, type Locator, type Page } from "@playwright/test";
import { loginToDashboard, stubExternalServices } from "./support/supabaseMock";

async function expectHeaderLayout(page: Page, logout: Locator) {
  const header = page.locator("header");
  const content = page.locator("#main-content");
  await expect(logout).toBeVisible();
  await expect(header.getByRole("link", { name: "プライバシーとデータ" })).toHaveCount(0);
  await expect(header.getByRole("button", { name: "👋 ログアウト" })).toBeVisible();
  await expect(page.getByRole("button", { name: "データを書き出す" })).toHaveCount(0);
  await expect(page.getByText("Supabaseへ保存済みのデータのみ")).toHaveCount(0);
  await expect.poll(async () => {
    const [headerBox, contentBox, logoutBox] = await Promise.all([
      header.boundingBox(), content.boundingBox(), logout.boundingBox(),
    ]);
    if (!headerBox || !contentBox || !logoutBox) return false;
    return headerBox.y + headerBox.height + 16 <= contentBox.y &&
      logoutBox.y >= headerBox.y && logoutBox.y + logoutBox.height <= headerBox.y + headerBox.height &&
      logoutBox.x >= headerBox.x && logoutBox.x + logoutBox.width <= headerBox.x + headerBox.width;
  }).toBe(true);
  await expect.poll(() => header.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  const controls = header.locator("a, button");
  const boxes = await controls.evaluateAll((elements) => elements.map((element) => {
    const box = element.getBoundingClientRect();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
  }));
  const width = page.viewportSize()!.width;
  for (const [index, box] of boxes.entries()) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(width);
    for (const other of boxes.slice(index + 1)) {
      expect(box.right <= other.left || other.right <= box.left ||
        box.bottom <= other.top || other.bottom <= box.top).toBe(true);
    }
  }
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
    document.body.scrollWidth <= document.body.clientWidth,
  )).toBe(true);
}

for (const width of [320, 390, 1280]) {
  for (const enlargedText of [false, true]) {
    test(`${width}x720・文字拡大${enlargedText}でヘッダーと本文が重ならず、長いメールを確認だけに表示する`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await stubExternalServices(page);
      const flowerRequests: string[] = [];
      page.on("request", request => {
        if (new URL(request.url()).pathname === "/rest/v1/bloom_logs") flowerRequests.push(request.method());
      });
      const mock = await loginToDashboard(page);
      const name = "long-user-name-".repeat(20);
      await mock.changeAuthUser(name);
      const logout = page.getByRole("button", { name: "👋 ログアウト" });
      await expect(page.locator("header")).not.toContainText(name);
      await expect(logout).toBeVisible();
      if (enlargedText) {
        await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      }
      await expectHeaderLayout(page, logout);
      await page.screenshot({ path: `/tmp/dashboard-header-${width}-${enlargedText ? "200" : "100"}.png`, fullPage: true });
      await page.getByRole("button", { name: /鳥の目線になる/ }).focus();
      await page.keyboard.press("Tab");
      await expect(logout).toBeFocused();
      const confirmation = page.waitForEvent("dialog").then(async dialog => {
        const message = dialog.message();
        await dialog.dismiss();
        return message;
      });
      await page.keyboard.press("Enter");
      expect(await confirmation).toBe(`${name}@example.com\nログアウトしますか？`);
      await expect(logout).toHaveCSS("outline-style", "solid");
      const toggle = page.getByRole("button", { name: /鳥の目線になる|地上に戻る/ });
      const entry = page.getByRole("button", { name: "よかったことを記録する" });
      const skip = page.locator('a[href="#main-content"]');
      const main = page.locator("#main-content");
      await skip.focus();
      await page.keyboard.press("Enter");
      await expect(main).toBeFocused();
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(toggle).toBeFocused();
      await expect(entry).toHaveCount(0);
      await skip.focus();
      await page.keyboard.press("Enter");
      await expect(main).toBeFocused();
      await expect(page.getByRole("button", { name: "🌱 地上に戻る" })).toHaveAttribute("aria-pressed", "true");
      const bird = page.getByRole("heading", { name: "少しだけ、空を眺めてひと息。" });
      await expect(bird).toBeVisible();
      await expect.poll(async () => {
        const [headerBox, birdBox] = await Promise.all([page.locator("header").boundingBox(), bird.boundingBox()]);
        return Boolean(headerBox && birdBox && headerBox.y + headerBox.height < birdBox.y);
      }).toBe(true);
      await bird.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `/tmp/bird-sky-${width}-${enlargedText ? "200" : "100"}.png`, fullPage: true });
      await toggle.focus();
      await page.keyboard.press("Space");
      await expect(toggle).toBeFocused();
      await expect(entry).toBeVisible();
      await expectHeaderLayout(page, logout);
      for (const tab of ["ワーク", "お守り"]) {
        await toggle.click();
        await page.getByRole("tab", { name: tab, exact: true }).click();
        await expectHeaderLayout(page, logout);
        await page.getByRole("tab", { name: "ホーム", exact: true }).click();
        await expect(toggle).toHaveAttribute("aria-pressed", "false");
        await expect(entry).toBeVisible();
      }
      expect(flowerRequests).toEqual([]);
    });
  }
}
