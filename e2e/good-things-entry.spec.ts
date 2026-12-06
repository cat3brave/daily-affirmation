import { expect, test } from "@playwright/test";
import { expectSafeAuthenticatedRequests, loginToDashboard } from "./support/supabaseMock";
import { checkGoodThingsEntry } from "./support/goodThingsEntry";

for (const fontSize of [100, 200]) {
for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`ホームから1つだけ記録する（320px・文字${fontSize}%・${reducedMotion}）`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion });
    const mock = await loginToDashboard(page);
    await page.evaluate(size => { document.documentElement.style.fontSize = `${size}%`; }, fontSize);
    await checkGoodThingsEntry(page, testInfo);
    expectSafeAuthenticatedRequests(mock);
  });
}
}

test("文字200%でもホームの記録ボタン全体が固定ナビの上に収まる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const mock = await loginToDashboard(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const entry = page.getByRole("button", { name: "よかったことを記録する" });
  const navigation = page.getByRole("tablist", { name: "ダッシュボード" });
  await expect(entry).toBeInViewport({ ratio: 1 });
  const box = (await entry.boundingBox())!;
  const nav = (await navigation.boundingBox())!;
  expect(box.y + box.height).toBeLessThan(nav.y);
  expectSafeAuthenticatedRequests(mock);
});
