import { summarize } from "../lib/server/summarize";
import { json, PublicError } from "../lib/server/http";
import { reserve, type QuotaDB } from "./quota";

type Bindings = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  QUOTAS: QuotaDB;
  IP_QUOTA_SECRET: string;
  SYN_UNWRAP?: string;
  SYN_CIPHER?: string;
  ANTHROPIC_API_KEY?: string;
};

// Зашифрованный перенос из локальной формы. Оба значения доступны только на сервере.
const decode = (encoded: string) =>
  Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
async function getKey(env: Bindings) {
  if (env.ANTHROPIC_API_KEY?.trim()) return env.ANTHROPIC_API_KEY.trim();
  if (!env.SYN_UNWRAP || !env.SYN_CIPHER)
    throw new PublicError("Сервис анализа не настроен.", 503);
  const key = await crypto.subtle.importKey(
    "pkcs8",
    decode(env.SYN_UNWRAP),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["decrypt"],
  );
  const bytes = await crypto.subtle.decrypt(
    "RSA-OAEP",
    key,
    decode(env.SYN_CIPHER),
  );
  return new TextDecoder().decode(bytes);
}

export default {
  async fetch(request: Request, env: Bindings) {
    const { origin, pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (request.method !== "POST")
      return json({ error: "Используйте POST." }, 405);
    if (
      request.headers.get("origin") &&
      request.headers.get("origin") !== origin
    )
      return json({ error: "Запрос с другого сайта отклонён." }, 403);
    if (pathname !== "/api/summarize")
      return json({ error: "Страница не найдена." }, 404);
    return summarize(request, {
      key: () => getKey(env),
      reserve: () =>
        reserve(
          env.QUOTAS,
          request.headers.get("CF-Connecting-IP"),
          env.IP_QUOTA_SECRET,
        ),
    });
  },
};
