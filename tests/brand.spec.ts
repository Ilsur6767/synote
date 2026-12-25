import { test, expect } from "@playwright/test";

const skipName = "Пропустить заставку";
test("лента уходит в шапку и не повторяется при работе с редактором", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 375, height: 812 });
  // На холодном старте CSS может отыграть раньше события load.
  await page.addInitScript((name) => {
    document.addEventListener("animationstart", (event) => {
      if (
        event.target instanceof Element &&
        event.target.getAttribute("aria-label") === name
      )
        performance.mark("intro-start");
    });
  }, skipName);
  await page.goto("/");
  const curtain = page.getByRole("button", { name: skipName });
  await page.waitForFunction(
    () => performance.getEntriesByName("intro-start").length > 0,
  );
  await expect(curtain).toBeHidden();
  const logo = page.getByRole("img", { name: "Synote" });
  const rect = await logo.boundingBox();
  expect(rect!.x).toBeCloseTo(20, 0);
  expect(rect!.y + rect!.height).toBeLessThan(64);
  await page.getByText("Вставить пример").click();
  await expect(curtain).toBeHidden();
  await expect(page.getByRole("textbox")).not.toHaveValue("");
});
test("Esc и нажатие позволяют сразу перейти к вводу", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.target instanceof HTMLButtonElement)
        event.target.style.animationPlayState = "paused";
    });
  });
  for (const action of ["escape", "click"]) {
    await page.goto("/");
    const curtain = page.getByRole("button", { name: skipName });
    await expect(curtain).toBeVisible();
    if (action === "escape") await page.keyboard.press("Escape");
    else await curtain.click();
    await expect(curtain).toBeHidden({ timeout: 700 });
    await expect(page.getByRole("textbox")).toBeEditable();
  }
});
test("уменьшенное движение отключает заставку", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: skipName })).toBeHidden();
  expect(
    await page
      .getByRole("img", { name: "Synote" })
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
});
