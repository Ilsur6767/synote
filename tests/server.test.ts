import { afterEach, expect, it, vi } from "vitest";
import { withinLimit } from "../lib/server/store";
import { body } from "../lib/server/http";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("локальная квота исчерпывается и восстанавливается", async () => {
  vi.stubEnv("VERCEL", "")
    .stubEnv("UPSTASH_REDIS_REST_URL", "")
    .stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  vi.useFakeTimers();
  const key = crypto.randomUUID();
  expect(await withinLimit(key, 60, 1)).toBe(true);
  expect(await withinLimit(key, 60, 1)).toBe(false);
  vi.advanceTimersByTime(60000);
  expect(await withinLimit(key, 60, 1)).toBe(true);
});
it("не переключается на память процесса при отсутствии общей квоты на Vercel", async () => {
  vi.stubEnv("VERCEL", "1")
    .stubEnv("UPSTASH_REDIS_REST_URL", "")
    .stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  await expect(withinLimit(crypto.randomUUID(), 60, 2)).rejects.toThrow(
    "Shared store required",
  );
});
it("отклоняет запросы с неверным форматом тела", async () => {
  const make = (type: string) =>
    new Request("http://localhost", {
      method: "POST",
      headers: { "content-type": type },
      body: "{",
    });
  await expect(body(make("text/plain"))).rejects.toMatchObject({ status: 415 });
  await expect(body(make("application/json"))).rejects.toMatchObject({
    status: 400,
  });
});
