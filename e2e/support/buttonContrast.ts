import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";

async function buttonContrast(button: Locator) {
  return button.evaluate(async el => {
    const style = getComputedStyle(el);
    // Flush hover styling, then sample the settled transition.
    void style.backgroundColor;
    await Promise.all(el.getAnimations().map(animation => animation.finished));
    const context = document.createElement("canvas").getContext("2d")!;
    function luminance(color: string) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, alpha] = context.getImageData(0, 0, 1, 1).data;
      if (alpha !== 255) throw new Error("Expected opaque button colors");
      const linear = [r, g, b].map(channel => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    }
    const foreground = luminance(style.color);
    const background = luminance(style.backgroundColor);
    return {
      color: style.color, background: style.backgroundColor,
      ratio: (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05),
    };
  });
}

export async function expectButtonContrast(page: Page, button: Locator, name: string, info?: TestInfo) {
  await page.mouse.move(0, 0);
  expect(await button.evaluate(el => el.matches(":hover"))).toBe(false);
  const normal = await buttonContrast(button);
  await button.hover();
  expect(await button.evaluate(el => el.matches(":hover"))).toBe(true);
  const hovered = await buttonContrast(button);
  const measurement = JSON.stringify({ normal, hovered });
  await info?.attach(name, { body: measurement, contentType: "application/json" });
  expect(Math.min(normal.ratio, hovered.ratio), measurement).toBeGreaterThanOrEqual(4.5);
}
