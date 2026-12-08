import { expect, test, type Page } from "@playwright/test";

import { checkGoodThingsEntry } from "../e2e/support/goodThingsEntry";

const appOrigin = "http://127.0.0.1:3200";
const mockOrigin = "http://127.0.0.1:54321";
const externalRequests: string[] = [];

test.beforeEach(async ({ context }) => {
  externalRequests.length = 0;
  // Observe and block browser egress; do not replace any app/Server Action responses.
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if ([appOrigin, mockOrigin].includes(url.origin)) return route.continue();
    externalRequests.push(`${route.request().method()} ${url.origin}${url.pathname}`);
    await route.abort();
  });
});

test.afterEach(async ({ request }) => {
  expect(externalRequests).toEqual([]);
  const audit = await request.get(`${mockOrigin}/__requests`);
  expect(audit.ok()).toBe(true);
  expect((await audit.json()).unexpected).toEqual([]);
});

function securityHeaders(headers: Record<string, string>) {
  for (const [name, value] of Object.entries({
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  })) expect(headers[name]).toBe(value);
  for (const directive of ["base-uri 'self'", "frame-ancestors 'none'", "object-src 'none'"]) {
    expect(headers["content-security-policy"]).toContain(directive);
  }
  expect(headers["x-powered-by"]).toBeUndefined();
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("メールアドレス").fill("e2e-user@example.com");
  await page.getByLabel("パスワード").fill("e2e-password");
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("button", { name: "👋 ログアウト", exact: true })).toBeVisible();
}

async function action(page: Page, buttonName: string) {
  const responsePromise = page.waitForResponse((response) =>
    response.url() === `${appOrigin}/dashboard` &&
    response.request().method() === "POST" &&
    !!response.request().headers()["next-action"],
  );
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/x-component");
}

test("public pages, headers and HTTP authentication redirect", async ({ page, request }) => {
  const redirect = await request.get("/dashboard", { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(new URL(redirect.headers().location, redirect.url()).pathname).toBe("/login");
  securityHeaders(redirect.headers());
  for (const path of ["/login", "/privacy"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    securityHeaders(response!.headers());
    if (path === "/login") await expect(page.getByLabel("メールアドレス")).toBeVisible();
    else await expect(page.getByRole("heading", { level: 1 })).toHaveText("プライバシーとデータ");
  }
  await page.goto("/account/delete");
  await expect(page.getByRole("status")).toHaveText("現在、アカウント削除は準備中です。保存済みのデータは引き続き利用できます。");
});

test("login, tabs, unsaved draft, reload and logout", async ({ page }) => {
  await login(page);
  await page.getByRole("tab", { name: /ワーク/ }).click();
  const drafts = ["花を見つけた", "お茶がおいしかった", "よく休めた"];
  for (const [index, draft] of drafts.entries()) {
    await page.getByRole("textbox", { name: `${index + 1}つ目のよかったこと` }).fill(draft);
  }
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem("daily-affirmation:three-good-things-draft:e2e-user-id") ?? "{}"),
  )).toMatchObject({ things: drafts });
  for (const tab of [/ホーム/, /お守り/, /ワーク/]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }
  for (const [index, draft] of drafts.entries()) {
    await expect(page.getByRole("textbox", { name: `${index + 1}つ目のよかったこと` })).toHaveValue(draft);
  }
  await page.reload();
  await expect(page.getByRole("button", { name: "👋 ログアウト", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /ワーク/ }).click();
  for (const [index, draft] of drafts.entries()) {
    await expect(page.getByRole("textbox", { name: `${index + 1}つ目のよかったこと` })).toHaveValue(draft);
  }
  const dialogPromise = page.waitForEvent("dialog");
  const logoutClick = page.getByRole("button", { name: "👋 ログアウト" }).click();
  const dialog = await dialogPromise;
  expect(dialog.type()).toBe("confirm");
  expect(dialog.message()).toContain("e2e-user@example.com");
  expect(dialog.message()).toContain("未保存の下書きが削除");
  await dialog.accept();
  await logoutClick;
  await expect(page).toHaveURL(/\/login$/);
  const redirect = await page.request.get("/dashboard", { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(new URL(redirect.headers().location, redirect.url()).pathname).toBe("/login");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("real production Server Actions: repeatable AI fallback", async ({ page, request }, testInfo) => {
  await login(page);
  const baseline = (await (await request.get(`${mockOrigin}/__requests`)).json()).requests.length;
  for (let repeat = 0; repeat < 2; repeat++) {
    await action(page, "言葉を受け取る");
    await expect(page.getByRole("status").filter({ hasText: "自分に向ける言葉を、少し穏やかにしてもいいですね。" })).toBeVisible();
    await expect(page.getByText("AIの応答を取得できなかったため、用意した言葉を表示しています。", { exact: false })).toBeVisible();
    await expect(page.getByText(/出典：AI|AIによる提案/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "言葉を受け取る", exact: true })).toBeEnabled();
    if (repeat === 0) {
      const path = testInfo.outputPath("affirmation-real-action-fallback.png");
      await page.screenshot({ path, fullPage: true, animations: "disabled" });
      await testInfo.attach("affirmation-real-action-fallback", { path, contentType: "image/png" });
    }
  }
  await page.getByRole("tab", { name: /ワーク/ }).click();
  for (const input of ["少し失敗した", "今日は疲れた"]) {
    const textbox = page.getByLabel("優しい言葉に翻訳したい自分への厳しい声");
    await textbox.fill(input);
    await action(page, "優しい言葉に翻訳する 🪄");
    await expect(page.getByRole("status").filter({ hasText: "ひとつの出来事だけで、自分のすべてを決めなくてもいいですね。" })).toBeVisible();
    await expect(page.getByText("AIの応答を取得できなかったため、用意した言葉を表示しています。", { exact: true })).toBeVisible();
    await expect(page.getByText(/AIによる提案/)).toHaveCount(0);
    await expect(textbox).toHaveValue(input);
    await expect(textbox).toBeEnabled();
    await expect(page.getByRole("button", { name: "優しい言葉に翻訳する 🪄" })).toBeEnabled();
  }
  const audit = await (await request.get(`${mockOrigin}/__requests`)).json();
  const serverRequests = audit.requests.slice(baseline).filter((entry: { source: string }) => entry.source === "server");
  expect(serverRequests.filter((entry: { path: string }) => entry.path === "/auth/v1/user").length).toBeGreaterThanOrEqual(4);
});

test("password recovery responses prohibit shared caching and use fixed redirects", async ({ request }) => {
  const callback = await request.get("/auth/recovery?code=invalid-test-code&next=https://example.invalid", { maxRedirects: 0 });
  expect(callback.status()).toBe(303);
  expect(callback.headers().location).toBe("/reset-password/invalid");
  expect(callback.headers()["cache-control"]).toContain("no-store");
  expect(await callback.text()).not.toContain("invalid-test-code");
  for (const path of ["/forgot-password", "/reset-password", "/reset-password/invalid"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
});

for (const width of [320, 1280]) {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`home entry to one good thing (${reducedMotion}, ${width}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion });
      await login(page);
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await checkGoodThingsEntry(page, testInfo);
    });
  }
}

// Production bundle UI only: these cases replace the Action response, unlike
// the real missing-key Action test above. Never call Gemini or spend usage.
for (const enlarged of [false, true]) {
  test(`production UI AI sources: 320px, enlarged=${enlarged} (mock actions)`, async ({ page }, info) => {
    const { checkAiSources } = await import("../e2e/support/aiSources");
    await page.setViewportSize({ width: 320, height: 720 });
    await login(page);
    if (enlarged) await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await checkAiSources(page, info);
  });
}

test("bounded good things reads with capped historical data and failed day switch", async ({ page }) => {
  const { checkBoundedGoodThingsLoad } = await import("../e2e/support/goodThingsLoad");
  await checkBoundedGoodThingsLoad(page);
});
