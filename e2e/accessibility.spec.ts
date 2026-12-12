import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectButtonContrast } from "./support/buttonContrast";
import type { Result } from "axe-core";
import {
  expectSafeAuthenticatedRequests,
  loginToDashboard,
  stubAuthenticatedSupabase,
  stubExternalServices,
} from "./support/supabaseMock";

const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

function conciseViolations(violations: Result[]) {
  return violations.map(({ id, impact, description, nodes }) => ({
    id,
    impact,
    description,
    selectors: nodes.flatMap((node) => node.target),
  }));
}

async function expectNoAccessibilityViolations(page: Page, state: string) {
  await page.locator("body").evaluate(async (body) => {
    await Promise.all(
      body
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
  const { violations } = await new AxeBuilder({ page })
    .withTags(wcagTags)
    .analyze();

  expect(
    violations,
    `${state} のアクセシビリティ違反:\n${JSON.stringify(conciseViolations(violations), null, 2)}`,
  ).toEqual([]);
}

async function tabUntilFocused(
  page: Page,
  target: ReturnType<Page["getByRole"]>,
) {
  for (let tabCount = 0; tabCount < 30; tabCount += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
  }

  throw new Error("30回のTab操作で対象要素へフォーカスできませんでした。");
}

test.beforeEach(async ({ page }) => {
  await stubExternalServices(page);
});

test("既存ユーザー向けログイン画面にWCAG A・AA違反がない", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "おかえりなさい🌷" }),
  ).toBeVisible();
  await expect(page.getByLabel("メールアドレス")).toBeVisible();
  await expect(page.getByLabel("パスワード")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "ログイン", exact: true }),
  ).toBeVisible();
  await expectNoAccessibilityViolations(page, "公開ログイン画面");

  await expect(page.getByText(/新規登録は受け付けていません。/)).toBeVisible();
  await expect(page.getByRole("button", { name: /新規登録|確認メール/ })).toHaveCount(0);
});

test("キーボードだけでログインしダッシュボードのタブを切り替えられる", async ({
  page,
}) => {
  const supabaseMock = await stubAuthenticatedSupabase(page);
  await page.goto("/login");

  const emailInput = page.getByLabel("メールアドレス");
  const passwordInput = page.getByLabel("パスワード");
  const googleButton = page.getByRole("button", {
    name: "Googleでログイン",
    exact: true,
  });
  const loginButton = page.getByRole("button", {
    name: "ログイン",
    exact: true,
  });

  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "メインコンテンツへ移動" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(googleButton).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(emailInput).toBeFocused();
  await page.keyboard.type("e2e-user@example.com");
  await page.keyboard.press("Tab");
  await expect(passwordInput).toBeFocused();
  await page.keyboard.type("e2e-password");
  await page.keyboard.press("Tab");
  await expect(loginButton).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "パスワードを忘れた方" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "プライバシーとデータについて" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(loginButton).toBeFocused();
  const appOrigin = new URL(page.url()).origin;
  const loginResponsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === "POST" &&
      url.pathname === "/auth/v1/token" &&
      url.searchParams.get("grant_type") === "password"
    );
  });
  const dashboardResponsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.origin === appOrigin && url.pathname === "/dashboard";
  });
  await page.keyboard.press("Enter");

  expect((await loginResponsePromise).ok()).toBe(true);
  expect((await dashboardResponsePromise).ok()).toBe(true);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("ログイン情報を確認しています...")).toBeHidden();

  const homeTab = page.getByRole("tab", { name: "ホーム" });
  const workTab = page.getByRole("tab", { name: "ワーク" });
  const amuletTab = page.getByRole("tab", { name: "お守り" });

  await tabUntilFocused(page, homeTab);
  await expect(homeTab).toBeFocused();
  await page.keyboard.press("Space");
  await expect(homeTab).toBeFocused();
  await expect(homeTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "よかったことを記録する" })).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(workTab).toBeFocused();
  await expect(workTab).toHaveAttribute("aria-selected", "true");
  await expect(homeTab).toHaveAttribute("aria-selected", "false");
  await expect(page.getByText("優しい翻訳機")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(amuletTab).toBeFocused();
  await expect(amuletTab).toHaveAttribute("aria-selected", "true");
  await expect(workTab).toHaveAttribute("aria-selected", "false");
  await expect(page.getByText("失敗の救急箱")).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(workTab).toBeFocused();
  await page.keyboard.press("Home");
  await expect(homeTab).toBeFocused();

  expectSafeAuthenticatedRequests(supabaseMock);
});

test("認証済みダッシュボードの各タブにWCAG A・AA違反がない", async ({
  page,
}) => {
  const supabaseMock = await loginToDashboard(page);

  await expect(page.getByRole("button", { name: "👋 ログアウト", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "ホーム" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByRole("button", { name: "言葉を受け取る" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "よかったことを記録する" })).toBeVisible();
  await expectNoAccessibilityViolations(page, "ダッシュボードのホームタブ");

  await page.getByRole("tab", { name: "ワーク" }).click();
  await expect(page.getByRole("tab", { name: "ワーク" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("優しい翻訳機")).toBeVisible();
  await expectNoAccessibilityViolations(page, "ダッシュボードのワークタブ");

  await page.getByRole("tab", { name: "お守り" }).click();
  await expect(page.getByRole("tab", { name: "お守り" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("失敗の救急箱")).toBeVisible();
  await expectNoAccessibilityViolations(page, "ダッシュボードのお守りタブ");

  expectSafeAuthenticatedRequests(supabaseMock);
});

test("ワークで入力後の主要ボタンの文字を通常時もホバー時も読める", async ({ page }, info) => {
  const mock = await loginToDashboard(page);
  await page.getByRole("tab", { name: /ワーク/ }).click();
  await expect(page.getByRole("region", { name: "心を整えるワーク" })).toHaveCSS("opacity", "1");
  await page.getByLabel("空に放ちたい決めつけ").fill("失敗する");
  await page.getByLabel("起きた事実・ネガティブな思考").fill("雨だった");
  await page.getByLabel("並列する、もう一つの事実").fill("傘を持っていた");
  for (const name of ["放つ", "天秤でバランスを取る"]) {
    const button = page.getByRole("button", { name, exact: true });
    await expect(button).toBeEnabled();
    await expectButtonContrast(page, button, name, info);
  }
  expectSafeAuthenticatedRequests(mock);
});
