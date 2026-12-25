import { test, expect } from "@playwright/test";
import { EXAMPLE, preview } from "../lib/meeting";
import { readFileSync } from "node:fs";
import { captureClipboard, copiedText } from "./clipboard";
test("длинная расшифровка уходит целиком и остаётся при отказе хостинга", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const text =
    "Обсуждение текущих вопросов.\n".repeat(2500) +
    "Юлия: Закрою смету завтра.";
  let transmitted = false;
  await page.route("**/api/summarize", async (route) => {
    transmitted = route.request().postDataJSON().text === text;
    await route.fulfill({
      status: 413,
      contentType: "text/plain",
      body: "Payload too large",
    });
  });
  await page.goto("/");
  const input = page.getByRole("textbox");
  await input.fill(text);
  await page.getByRole("button", { name: "Подвести итоги" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "размера",
  );
  expect(transmitted).toBe(true);
  expect((await input.inputValue()) === text).toBe(true);
  await expect(input).toBeEditable();
});
test("длинный текст остаётся после ограничения ответа и после отмены", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const text = readFileSync("tests/fixtures/restaurant.txt", "utf8").replace(
    /\r\n/g,
    "\n",
  );
  let calls = 0;
  await page.route("**/api/summarize", async (route) => {
    calls++;
    expect(route.request().postDataJSON().text).toBe(text);
    if (calls === 1) {
      await route.fulfill({
        status: 422,
        json: {
          error:
            "Итоги не поместились в один ответ. Разделите встречу по темам и обработайте каждую часть отдельно.",
        },
      });
    } else {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.fulfill({ json: preview }).catch(() => {});
    }
  });
  await page.goto("/");
  const editor = page.getByRole("textbox");
  const submit = page.getByRole("button", { name: "Подвести итоги" });
  await editor.fill(text);
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Разделите встречу",
  );
  await expect(editor).toHaveValue(text);
  expect(calls).toBe(1);
  await submit.click();
  await expect.poll(() => calls).toBe(2);
  await page.getByRole("button", { name: "Остановить" }).click();
  await expect(editor).toBeEditable();
  await expect(editor).toHaveValue(text);
  await expect(submit).toBeEnabled();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});
test("пустое поле, ожидание, ошибка и повтор без потери текста", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/summarize", async (route) => {
    calls++;
    expect(route.request().postDataJSON().text).toBe("Поговорили о погоде.");
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.fulfill(
      calls === 1
        ? { status: 502, json: { error: "Не удалось получить итоги." } }
        : {
            json: { title: "Прогноз", summary: "Обсудили погоду.", tasks: [] },
          },
    );
  });
  await page.goto("/");
  const editor = page.getByRole("textbox");
  await editor.fill("    ");
  await page.getByText("Подвести итоги", { exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  expect(calls).toBe(0);
  await editor.fill("Поговорили о погоде.");
  await editor.press("Control+Enter");
  await expect(page.getByText("Анализируем…")).toBeDisabled();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Не удалось",
  );
  await expect(editor).toHaveValue("Поговорили о погоде.");
  await page.getByText("Повторить", { exact: true }).click();
  await expect(
    page.getByText("На встрече задачи не обсуждали.", { exact: true }),
  ).toBeVisible();
  expect(calls).toBe(2);
});
test("пример, подсветка, история и тема", async ({ page }) => {
  await page.route("**/api/summarize", (route) =>
    route.fulfill({ json: preview }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "История" }).click();
  await page.getByRole("checkbox").check();
  await page.keyboard.press("Escape");
  await page.getByText("Вставить пример").click();
  await expect(page.getByRole("textbox")).toHaveValue(EXAMPLE);
  await page.getByText("Подвести итоги", { exact: true }).click();
  await page.getByText("Фрагмент встречи").first().click();
  await expect(page.locator("mark")).toHaveCount(2);
  await expect(page.locator("blockquote")).toContainText("четвергу");
  await page.getByRole("button", { name: "Тёмная тема" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "История" }).click();
  await page.getByText(preview.title).click();
  await expect(
    page.getByRole("heading", { name: preview.title }),
  ).toBeVisible();
  await page.getByRole("button", { name: "История" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Очистить историю").click();
  await expect(page.getByText("Сохранённых встреч пока нет.")).toBeVisible();
});
test("малый экран и переход к исходнику", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await page.route("**/api/summarize", (route) =>
    route.fulfill({ json: preview }),
  );
  await page.goto("/");
  await page.getByText("Вставить пример").click();
  await page.getByText("Подвести итоги", { exact: true }).click();
  await page.getByText("Фрагмент встречи").first().click();
  await page.getByText("К расшифровке").click();
  await expect(page.locator("mark").last()).toBeVisible();
  await page.getByText("Итоги", { exact: true }).click();
  await expect(page.locator("blockquote")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});
test("проверка файла и субтитров", async ({ page }) => {
  await page.goto("/");
  const upload = page.locator("input[type=file]");
  await upload.setInputFiles({
    name: "notes.vtt",
    mimeType: "text/vtt",
    buffer: Buffer.from(
      "WEBVTT\n\n00:01.100 --> 00:09.200\n<v Ира>Пришлю отчёт.",
    ),
  });
  await expect(page.getByRole("textbox")).toHaveValue(
    "[00:01] Ира: Пришлю отчёт.",
  );
  await upload.setInputFiles({
    name: "broken.docx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("broken"),
  });
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Не удалось прочитать",
  );
  await expect(page.getByRole("textbox")).toHaveValue(
    "[00:01] Ира: Пришлю отчёт.",
  );
});
test("сервер проверяет запрос до обращения к модели", async ({ request }) => {
  const response = await request.post("/api/summarize", {
    data: { text: "   " },
  });
  expect(response.status()).toBe(400);
});
test("расписание и условие видны в интерфейсе и копируются вместе с задачей", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const task = {
    ...preview.tasks[0],
    title: "Собирать отчёты",
    tentative: true,
    deadline: "до обеда",
    frequency: "раз в неделю",
    startsAt: "с мая",
    condition: "После проверки данных",
  };
  await page.route("**/api/summarize", (route) =>
    route.fulfill({
      json: { title: "Отчёты", summary: "Выбрали график.", tasks: [task] },
    }),
  );
  await captureClipboard(page);
  await page.goto("/");
  await page
    .getByRole("textbox")
    .fill(
      "С мая Максим собирает отчёты раз в неделю после проверки данных, желательно до обеда.",
    );
  await page.getByRole("button", { name: "Подвести итоги" }).click();
  await expect(page.getByRole("article")).toContainText("Ориентир — до обеда");
  await expect(page.getByRole("article")).toContainText(
    "Начало — с мая · раз в неделю · После проверки данных",
  );
  await page.getByRole("button", { name: "Копировать задачу 1" }).click();
  expect(await copiedText(page)).toMatch(
    /Ориентир — до обеда\s+Начало — с мая · раз в неделю · После проверки данных/,
  );
});
test("на телефоне видны роли, а цитата остаётся за пределами скопированных итогов", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 740 });
  const input =
    "Вадим отвечает за настройку света.\nИрина поможет ему к 12 мая.";
  await page.route("**/api/summarize", (route) =>
    route.fulfill({
      json: {
        title: "Свет в галерее",
        summary: "Согласовали настройку света.",
        tasks: [
          {
            title: "Настроить свет",
            assignees: ["Вадим"],
            helpers: ["Ирина"],
            deadline: "к 12 мая",
            sourceIds: [1, 2],
          },
        ],
      },
    }),
  );
  await captureClipboard(page);
  await page.goto("/");
  await page.getByRole("textbox").fill(input);
  await page.getByRole("button", { name: "Подвести итоги" }).click();
  await expect(page.getByRole("article")).toContainText(
    "Отвечает Вадим · Помогает Ирина · к 12 мая",
  );
  await page.getByText("Фрагмент встречи").click();
  await expect(page.locator("blockquote")).toContainText("Ирина поможет");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page.getByRole("button", { name: "Копировать итоги" }).click();
  const copied = await copiedText(page);
  expect(copied).not.toContain("Ирина поможет");
  expect(copied).toMatch(
    /Настроить свет — Отвечает Вадим · Помогает Ирина · к 12 мая/,
  );
});
