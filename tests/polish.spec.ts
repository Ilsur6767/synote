import { test, expect, type Page } from "@playwright/test";
import { preview, EXAMPLE } from "../lib/meeting";
import { captureClipboard, copiedText } from "./clipboard";
test.use({ reducedMotion: "reduce" });

async function load(page: Page) {
  let calls = 0;
  await page.route("**/api/summarize", (route) => {
    calls++;
    return route.fulfill({ json: preview });
  });
  await captureClipboard(page);
  await page.goto("/");
  await expect(page.getByRole("textbox")).toBeEditable();
  return () => calls;
}
function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}
test("черновик восстанавливается после обновления и исчезает после очистки и успеха", async ({
  page,
}) => {
  const calls = await load(page);
  const input = page.getByRole("textbox");
  await input.fill("Тестовая реплика");
  await page.reload();
  await expect(input).toHaveValue("Тестовая реплика");
  await expect(page.getByText("Черновик восстановлен")).toBeVisible();
  await button(page, "Очистить").click();
  await page.reload();
  await expect(input).toHaveValue("");
  await input.fill(EXAMPLE);
  await button(page, "Подвести итоги").click();
  await expect(page.getByRole("article")).toHaveCount(2);
  expect(calls()).toBe(1);
  await page.reload();
  await expect(input).toHaveValue("");
});
test("при ошибке черновик остаётся, при закрытой памяти можно продолжать", async ({
  page,
}) => {
  await page.route("**/api/summarize", (route) =>
    route.fulfill({ status: 503, json: { error: "Повторите позже" } }),
  );
  await page.goto("/");
  await page.getByRole("textbox").fill("Договорённость");
  await button(page, "Подвести итоги").click();
  await expect(button(page, "Повторить")).toBeEnabled();
  await page.reload();
  await expect(page.getByRole("textbox")).toHaveValue("Договорённость");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("storage blocked");
    };
  });
  await page.getByRole("textbox").fill("Новая реплика");
  await expect(page.getByText(/Браузер не сохранил/)).toBeVisible();
  await expect(button(page, "Подвести итоги")).toBeEnabled();
});
test("правка, проверка цитаты, добавление, удаление и отмена без повторного анализа", async ({
  page,
}) => {
  const calls = await load(page);
  await page.getByRole("textbox").fill(EXAMPLE);
  await button(page, "Подвести итоги").click();
  await button(page, "Редактировать итоги").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Название встречи").fill("  ");
  await button(page, "Сохранить").click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByLabel("Название встречи").fill("Запуск портала");
  await dialog.getByLabel("Резюме").fill("Обновлённое резюме.");
  await dialog.getByText("Подготовить макет").click();
  await dialog
    .getByRole("textbox", { name: "Задача", exact: true })
    .fill("Подготовить три макета");
  await dialog.getByLabel("Ответственные").fill("Ирина");
  await dialog.getByLabel("Срок", { exact: true }).fill("до пятницы");
  await dialog.getByText("Примерный срок").click();
  await dialog.getByText("Расписание и условия").click();
  await dialog.getByLabel("Условие").fill("После согласования");
  await dialog.getByText("Проверить форму регистрации").click();
  await button(page, "Удалить задачу").click();
  await button(page, "Добавить задачу").click();
  await button(page, "Сохранить").click();
  await expect(dialog.getByRole("alert")).toContainText("название задачи");
  await dialog.getByLabel("Задача", { exact: true }).fill("Проверить ссылки");
  await button(page, "Сохранить").click();
  await expect(
    page.getByRole("heading", { name: "Запуск портала" }),
  ).toBeVisible();
  const tasks = page.getByRole("article");
  await expect(tasks).toHaveCount(2);
  await expect(tasks.first()).toContainText("Ирина · Ориентир — до пятницы");
  await expect(tasks.last()).toContainText("Добавлено вручную");
  await expect(button(page, "Фрагмент встречи")).toHaveCount(1);
  await button(page, "Фрагмент встречи").click();
  await expect(page.locator("blockquote")).toContainText("Максим");
  await button(page, "Редактировать итоги").click();
  await dialog.getByLabel("Название встречи").fill("Не сохранять");
  await button(page, "Отмена").click();
  await button(page, "Копировать итоги").click();
  const message = await copiedText(page);
  expect(message).toContain("Запуск портала");
  expect(message).toContain("Обновлённое резюме.");
  expect(message).toContain("Ирина · Ориентир — до пятницы");
  expect(message).toContain("После согласования");
  expect(message).toContain("Проверить ссылки");
  expect(message).not.toContain("Борис");
  expect(message).not.toContain("Денис");
  await button(page, "Копировать задачу 1").click();
  const task = await copiedText(page);
  expect(task).toContain("Подготовить три макета");
  expect(task).not.toContain("Проверить ссылки");
  expect(task).not.toContain("Запуск портала");
  expect(calls()).toBe(1);
  await button(page, "История").click();
  await expect(page.getByText("Сохранённых встреч пока нет.")).toBeVisible();
});
test("история сохраняет исправления, находит по имени и не теряет другой черновик", async ({
  page,
}) => {
  await load(page);
  await button(page, "История").click();
  await page.getByRole("checkbox").check();
  await page.keyboard.press("Escape");
  await page.getByRole("textbox").fill(EXAMPLE);
  await button(page, "Подвести итоги").click();
  await button(page, "Редактировать итоги").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Название встречи").fill("Весенний релиз");
  await dialog.getByText("Подготовить макет").click();
  await dialog.getByLabel("Ответственные").fill("Константин");
  await button(page, "Сохранить").click();
  await expect(page.getByText("Итоги обновлены в истории")).toBeVisible();
  await page.reload();
  await page.getByRole("textbox").fill("Текущая работа");
  await button(page, "История").click();
  await expect(dialog.getByText("Сегодня")).toBeVisible();
  await dialog.getByRole("searchbox").fill("нет такой задачи");
  await expect(dialog.getByText("По этому запросу встреч нет.")).toBeVisible();
  await dialog.getByRole("searchbox").fill("конСТАНТИН");
  await dialog.getByText("Весенний релиз").click();
  await expect(page.getByRole("article").first()).toContainText("Константин");
  await button(page, "К черновику").click();
  await expect(page.getByRole("textbox")).toHaveValue("Текущая работа");
});
test("мобильная правка доступна с клавиатуры, длинные слова не расширяют окно", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await load(page);
  await page.getByRole("textbox").fill(EXAMPLE);
  await button(page, "Подвести итоги").click();
  await button(page, "Редактировать итоги").click();
  const dialog = page.getByRole("dialog");
  await button(page, "Добавить задачу").click();
  const input = dialog.getByLabel("Задача", { exact: true });
  await expect(input).toBeFocused();
  await input.fill("Оченьдлинноеслово".repeat(12));
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("article")).toHaveCount(2);
});
