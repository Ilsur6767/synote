import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { it, expect, vi } from "vitest";
import pages from "../cloudflare/pages";
import { preview } from "../lib/meeting";
import { reserve } from "../cloudflare/quota";

function adapter(db: DatabaseSync) {
  return {
    prepare: (sql: string) => ({
      bind: (visitor: string) => ({
        first: async () => db.prepare(sql).get({ "?1": visitor }),
      }),
    }),
  };
}

it("Pages проверяет источник и текст до списания квоты, передаёт один запрос и не записывает текст", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("cloudflare/schema.sql", "utf8"));
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      hash: "SHA-256",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["encrypt", "decrypt"],
  );
  const env = {
    SYN_UNWRAP: Buffer.from(
      await crypto.subtle.exportKey("pkcs8", pair.privateKey),
    ).toString("base64"),
    SYN_CIPHER: Buffer.from(
      await crypto.subtle.encrypt(
        "RSA-OAEP",
        pair.publicKey,
        new TextEncoder().encode("test-only"),
      ),
    ).toString("base64"),
    ASSETS: { fetch: async () => new Response("static") },
    IP_QUOTA_SECRET: "test-ip-secret",
    QUOTAS: adapter(db),
  };
  const mock = vi.fn(async () =>
    Response.json({
      type: "message",
      role: "assistant",
      stop_reason: "end_turn",
      content: [
        { type: "text", text: JSON.stringify({ ...preview, tasks: [] }) },
      ],
    }),
  );
  vi.stubGlobal("fetch", mock);
  try {
    const origin = "https://test.example";
    const post = (text: string, from = origin) =>
      pages.fetch(
        new Request(origin + "/api/summarize", {
          method: "POST",
          headers: {
            origin: from,
            "content-type": "application/json",
            "cf-connecting-ip": "192.0.2.1",
          },
          body: JSON.stringify({ text }),
        }),
        env,
      );
    expect((await post("  ")).status).toBe(400);
    expect((await post("x", "https://other.example")).status).toBe(403);
    expect(mock).not.toHaveBeenCalled();
    expect((await post("Текст теста")).status).toBe(200);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(
      db.prepare("SELECT day_count FROM synote_quota").get()?.day_count,
    ).toBe(1);
    db.exec("UPDATE synote_quota SET day_count=100");
    expect((await post("Текст теста")).status).toBe(429);
    expect(mock).toHaveBeenCalledTimes(1);
    db.exec("UPDATE synote_quota SET day_count=1");
    for (let i = 1; i < 5; i++)
      expect((await post("Встреча")).status).toBe(200);
    expect((await post("Шестая встреча")).status).toBe(429);
    expect(mock).toHaveBeenCalledTimes(5);
    expect(
      db.prepare("SELECT day_count FROM synote_quota").get()?.day_count,
    ).toBe(5);
    expect(
      JSON.stringify(db.prepare("SELECT * FROM synote_ip_usage").all()),
    ).not.toMatch(/192\.0\.2\.1|Текст теста|Встреча/);
  } finally {
    vi.unstubAllGlobals();
    db.close();
  }
});

function setup() {
  const db = new DatabaseSync(":memory:");
  const schema = readFileSync("cloudflare/schema.sql", "utf8");
  let now = 86400 * 20000 + 58;
  db.function("unixepoch", () => BigInt(now));
  db.exec(schema);
  const call = (ip: string | null = "192.0.2.1") =>
    reserve(adapter(db), ip, "test-ip-secret");
  const step = (seconds: number) => {
    now += seconds;
  };
  const count = () =>
    db.prepare("SELECT day_count FROM synote_quota").get()?.day_count;
  return { db, call, step, count };
}

it("допускает только пять одновременных запросов и отделяет разные IP", async () => {
  const { db, call, step, count } = setup();
  try {
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () => call()),
    );
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(5);
    step(3);
    await expect(call()).rejects.toMatchObject({
      status: 429,
      message: expect.stringContaining("5 встреч"),
    });
    await call("2001:db8::1");
    expect(count()).toBe(6);
    step(57);
    await call();
    expect(count()).toBe(7);
  } finally {
    db.close();
  }
});

it("сбрасывает дневную квоту в полночь UTC и удаляет устаревшие записи", async () => {
  const { db, call, step, count } = setup();
  try {
    for (let i = 0; i < 20; i++) {
      await call();
      step(61);
    }
    await expect(call()).rejects.toMatchObject({
      status: 429,
      message: expect.stringContaining("20 встреч"),
    });
    expect(count()).toBe(20);
    await call("192.0.2.2");
    expect(count()).toBe(21);
    step(86400 - 58 - 20 * 61);
    await call();
    expect(count()).toBe(1);
    step(86400);
    await call();
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM synote_ip_usage").get()?.n,
    ).toBe(1);
  } finally {
    db.close();
  }
});

it("учитывает уже потраченный общий лимит и не списывает заблокированные попытки", async () => {
  const { db, call, step, count } = setup();
  try {
    await expect(call(null)).rejects.toMatchObject({ status: 503 });
    for (let i = 1; i <= 15; i++) await call("192.0.2." + i);
    await expect(call("192.0.2.16")).rejects.toMatchObject({ status: 429 });
    expect(count()).toBe(15);
    step(60);
    db.exec("UPDATE synote_quota SET day_count=99");
    db.exec(readFileSync("cloudflare/schema.sql", "utf8"));
    await call();
    await expect(call("192.0.2.17")).rejects.toMatchObject({ status: 429 });
    expect(count()).toBe(100);
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM synote_ip_usage").get()?.n,
    ).toBe(16);
  } finally {
    db.close();
  }
});
