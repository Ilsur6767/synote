import { afterEach, expect, it, vi } from "vitest";
import { EXAMPLE, preview } from "../lib/meeting";
import { analyze, sourceTime } from "../lib/analyze";
import { POST } from "../app/api/summarize/route";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
// Используем реальный SDK с подменой HTTP-ответа, без платных вызовов.
function fixture(text: string, stopReason = "end_turn") {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only").stubEnv("ANTHROPIC_MODEL", "");
  const fetchMock = vi.fn(async (_url: unknown, _options: RequestInit) =>
    Response.json({
      id: "test",
      type: "message",
      role: "assistant",
      stop_reason: stopReason,
      content: [{ type: "text", text }],
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
it("Haiku получает все реплики, формат JSON и системные правила", async () => {
  const fetchMock = fixture(JSON.stringify(preview));
  const result = await analyze(EXAMPLE, new AbortController().signal);
  expect(result).toEqual(preview);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
  expect(body.model).toBe("claude-haiku-5-5");
  expect(body.max_tokens).toBeGreaterThan(6000);
  expect(body.output_config.format.type).toBe("json_schema");
  expect(JSON.parse(body.messages[0].content)).toHaveLength(6);
  expect(body.system).not.toContain(EXAMPLE);
  expect(
    body.output_config.format.schema.properties.tasks.items.required,
  ).toContain("helpers");
});
it.each(["", '{"title":"Обр', JSON.stringify(preview)])(
  "не принимает обрыв по лимиту за корректный ответ или ошибку JSON",
  async (text) => {
    const request = fixture(text, "max_tokens");
    await expect(
      analyze(EXAMPLE, new AbortController().signal),
    ).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining("не поместились"),
    });
    expect(request).toHaveBeenCalledOnce();
  },
);
it("проверяет полный ответ и сохраняет последнее поручение длинного разговора", async () => {
  const lines = Array.from(
    { length: 160 },
    (_, i) => "Говорящий: Реплика " + (i + 1),
  );
  const tasks = lines
    .filter((_, i) => i % 4 === 3)
    .map((_, i) => ({
      ...preview.tasks[0],
      title: "Проверить пункт " + (i + 1),
      deadline: null,
      sourceIds: [4 * (i + 1)],
    }));
  const request = fixture(JSON.stringify({ ...preview, tasks }));
  const data = await analyze(lines.join("\n"), new AbortController().signal);
  expect(data.tasks).toEqual(tasks);
  expect(request).toHaveBeenCalledOnce();
});
it("передаёт в SDK весь текст больше 500 КБ одним запросом", async () => {
  vi.stubEnv("VERCEL", "")
    .stubEnv("UPSTASH_REDIS_REST_URL", "")
    .stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  const text =
    "Собеседник: Обсуждаем дальнейшую работу команды.\n".repeat(6500) +
    "Марина: Я отправлю письмо завтра.";
  const payload = JSON.stringify({ text });
  expect(Buffer.byteLength(payload)).toBeGreaterThan(500000);
  const mock = fixture(
    JSON.stringify({
      ...preview,
      tasks: [
        {
          ...preview.tasks[0],
          title: "Отправить письмо",
          assignees: ["Марина"],
          deadline: "завтра",
          sourceIds: [6501],
        },
      ],
    }),
  );
  const res = await POST(
    new Request("http://localhost/api/summarize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(Buffer.byteLength(payload)),
      },
      body: payload,
    }),
  );
  expect(res.status).toBe(200);
  expect(mock).toHaveBeenCalledOnce();
  const sent = JSON.parse(String(mock.mock.calls[0][1].body));
  const lines = JSON.parse(sent.messages[0].content) as {
    id: number;
    raw: string;
  }[];
  expect(lines.map((line) => line.raw).join("\n") === text).toBe(true);
  expect((await res.json()).tasks[0]).toMatchObject({
    deadline: "завтра",
    sourceIds: [6501],
  });
});
it("отличает нехватку контекста модели от обрыва ответа", async () => {
  fixture("", "model_context_window_exceeded");
  await expect(
    analyze(EXAMPLE, new AbortController().signal),
  ).rejects.toMatchObject({
    status: 422,
    message: expect.stringContaining("контекст"),
  });
});
it("оставляет помощника в той же задаче и убирает повторы имён между ролями", async () => {
  const task = {
    ...preview.tasks[0],
    assignees: ["Игорь", "игорь"],
    helpers: ["Дмитрий", "Игорь", "дмитрий"],
    title: "Завершить интеграцию",
    deadline: null,
    sourceIds: [1, 2],
  };
  fixture(JSON.stringify({ ...preview, tasks: [task] }));
  const result = await analyze(
    "Игорь отвечает за интеграцию.\nДмитрий ему поможет.",
    new AbortController().signal,
  );
  expect(result.tasks).toEqual([
    { ...task, assignees: ["Игорь"], helpers: ["Дмитрий"] },
  ]);
});
it("отбрасывает повреждённый ответ модели", async () => {
  fixture("не JSON");
  await expect(
    analyze(EXAMPLE, new AbortController().signal),
  ).rejects.toThrow();
});
it("не переносит срок проекта в неподтверждённое поручение", async () => {
  fixture(
    JSON.stringify({
      ...preview,
      tasks: [{ ...preview.tasks[0], deadline: "в пятницу" }],
    }),
  );
  const result = await analyze(EXAMPLE, new AbortController().signal);
  expect(result.tasks[0].deadline).toBeNull();
});

it("сохраняет подтверждённое расписание и снимает неподкреплённый ориентир", async () => {
  const task = {
    ...preview.tasks[0],
    title: "Сверять поступления",
    deadline: "к среде",
    tentative: true,
    startsAt: "с мая",
    frequency: "раз в неделю",
    timeSlots: ["в 09:00", "в 09:00", "в 19:00"],
    sourceIds: [1],
  };
  fixture(JSON.stringify({ ...preview, tasks: [task] }));
  const result = await analyze(
    "Максим: С мая я раз в неделю сверяю поступления в 09:00.\nК среде ждём врача в 19:00.",
    new AbortController().signal,
  );
  expect(result.tasks[0]).toMatchObject({
    deadline: null,
    tentative: false,
    startsAt: "с мая",
    frequency: "раз в неделю",
    timeSlots: ["в 09:00"],
  });
});
it("для встроенного примера с ключом используется ответ API", async () => {
  const custom = {
    title: "Другая формулировка",
    summary: "Тестовый ответ API.",
    tasks: [],
  };
  const mock = fixture(JSON.stringify(custom));
  expect(await analyze(EXAMPLE, new AbortController().signal)).toEqual(custom);
  expect(mock).toHaveBeenCalledOnce();
});
it("проверяет даты целиком и возвращает исходный порядок слов для одной точной группы", () => {
  expect(sourceTime("1 марта", ["Дедлайн 11 марта."])).toBeNull();
  expect(sourceTime("8:00", ["В 18:00."])).toBeNull();
  expect(
    sourceTime("сегодня после обеда", ["Отправлю после обеда сегодня."]),
  ).toBe("после обеда сегодня");
  expect(
    sourceTime("завтра вечером", ["Завтра созвонимся. Вечером узнаем."]),
  ).toBeNull();
  expect(sourceTime("до четверга", ["Обсудим до пятницы."])).toBeNull();
});
