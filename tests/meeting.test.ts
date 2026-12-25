import { describe, it, expect } from "vitest";
import {
  EXAMPLE,
  transcript,
  invalidText,
  preview,
  plainText,
  formatTask,
} from "../lib/meeting";
import { checkedSummary } from "../lib/analyze";
import { readDocument, subtitles } from "../lib/documents";
describe("Встреча", () => {
  it("отсекает пустые строки и принимает длинные расшифровки", () => {
    expect(invalidText(" \t\n ")).toBeTruthy();
    expect(invalidText("я".repeat(60001))).toBe("");
    expect(invalidText(EXAMPLE)).toBe("");
  });
  it("читает TXT больше 5 МБ до последней реплики", async () => {
    const text =
      "Лена: Проверяем протокол.\n".repeat(140000) + "Саша: Финальная реплика.";
    const file = new File([text], "long.txt");
    expect(file.size).toBeGreaterThan(5 * 1024 * 1024);
    expect((await readDocument(file)) === text).toBe(true);
  });
  it("сохраняет авторов и время", () => {
    const lines = transcript(EXAMPLE);
    expect(lines[3]).toMatchObject({
      id: 4,
      speaker: "Максим",
      time: "00:24",
      body: "Хорошо, я подготовлю макет к четвергу.",
    });
    expect(transcript("Первая тема. Вторая тема.")[1].body).toBe(
      "Вторая тема.",
    );
  });
  it("отклоняет чужие или отсутствующие ссылки", () => {
    for (const sourceIds of [[], [0], [1, 8], [1.5]])
      expect(() =>
        checkedSummary(
          { ...preview, tasks: [{ ...preview.tasks[0], sourceIds }] },
          6,
        ),
      ).toThrow();
    expect(checkedSummary(preview, 6)).toEqual(preview);
  });
  it("не добавляет сроки и пустые поля при копировании", () => {
    expect(plainText(preview)).toContain("форму регистрации — Борис");
    expect(plainText(preview)).not.toContain("null");
    expect(plainText({ ...preview, tasks: [] })).toContain(
      "задачи не обсуждали",
    );
  });
  it("читает субтитры с именем и без", () => {
    expect(
      subtitles("WEBVTT\n\n00:03.100 --> 00:04.900\n<v Аня>Я сделаю.</v>"),
    ).toBe("[00:03] Аня: Я сделаю.");
    expect(subtitles("1\r\n00:00:10,000 --> 00:00:12,000\r\nПривет!")).toBe(
      "[00:00:10] Привет!",
    );
  });
  it("различает помощь, равное участие и старые записи без поля helpers", () => {
    const task = {
      title: "Настроить свет",
      assignees: ["Вадим"],
      deadline: null,
      sourceIds: [1],
    };
    expect(formatTask(task)).toBe("Настроить свет — Вадим");
    expect(
      formatTask({ ...task, assignees: ["Вадим", "Роман"], helpers: [] }),
    ).toBe("Настроить свет — Вадим, Роман");
    expect(formatTask({ ...task, helpers: ["Ирина"] })).toBe(
      "Настроить свет — Отвечает Вадим · Помогает Ирина",
    );
    expect(
      formatTask({ ...task, assignees: [], helpers: ["Ирина", "Егор"] }),
    ).toBe("Настроить свет — Помогают Ирина, Егор");
  });
  it("при копировании различает пожелание, начало, повторяемость и условие", () => {
    const task = {
      ...preview.tasks[0],
      deadline: "до обеда",
      tentative: true,
      startsAt: "с 15 марта",
      frequency: "ежемесячно",
      condition: "После проверки данных",
    };
    const text = plainText({ ...preview, tasks: [task] });
    expect(text).toContain("Ориентир — до обеда");
    expect(text).toContain(
      "Начало — с 15 марта · ежемесячно · После проверки данных",
    );
  });
});
