import type { Page } from "@playwright/test";

// Проверяем переданный текст, не затрагивая буфер обмена на компьютере.
type TestClipboard = { synoteCopy?: string };
export function captureClipboard(page: Page) {
  return page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        async writeText(text: string) {
          (window as TestClipboard).synoteCopy = text;
        },
      },
    });
  });
}
export function copiedText(page: Page) {
  return page.evaluate(() => (window as TestClipboard).synoteCopy ?? "");
}
