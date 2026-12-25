import { PublicError } from "../lib/server/http";

export type QuotaDB = {
  prepare(sql: string): {
    bind(visitor: string): { first(): Promise<unknown> };
  };
};

// Баланс проверяется в том же SQL-запросе, который резервирует место для анализа.
// Повторно читаем причину только после отказа, без изменения счётчиков.
const limitCheck = `SELECT CASE
 WHEN (SELECT count(*) FROM synote_ip_usage WHERE visitor=?1 AND at_sec>=unixepoch()/86400*86400) >= 20 THEN 'ipDay'
 WHEN day_bucket=unixepoch()/86400 AND day_count>=100 THEN 'day'
 WHEN (SELECT count(*) FROM synote_ip_usage WHERE visitor=?1 AND at_sec>unixepoch()-60) >= 5 THEN 'ipMinute'
 WHEN minute_bucket=unixepoch()/60 AND minute_count>=15 THEN 'minute'
 ELSE 'ok' END AS reason FROM synote_quota WHERE id=1`;

const reserveSql = `INSERT INTO synote_ip_usage(visitor,at_sec)
 SELECT ?1,unixepoch() FROM (${limitCheck}) WHERE reason='ok'
 RETURNING at_sec`;

const messages: Record<string, string> = {
  ipDay:
    "С этого IP уже отправлено 20 встреч за сутки. Лимит обновится в 00:00 UTC.",
  ipMinute:
    "С этого IP уже отправлено 5 встреч за последнюю минуту. Повторите через минуту.",
  day: "Достигнут общий лимит в 100 встреч за сутки. Лимит обновится в 00:00 UTC.",
  minute: "Сервис обрабатывает много встреч. Повторите через минуту.",
};

export async function reserve(db: QuotaDB, ip: string | null, secret: string) {
  if (!ip?.trim() || !secret)
    throw new PublicError(
      "Не удалось проверить лимит запросов. Попробуйте позже.",
      503,
    );
  const encode = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encode.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    encode.encode(ip.trim().toLowerCase()),
  );
  const visitor = btoa(String.fromCharCode(...new Uint8Array(mac)));
  if (await db.prepare(reserveSql).bind(visitor).first()) return;
  const denied = (await db.prepare(limitCheck).bind(visitor).first()) as {
    reason: string;
  } | null;
  if (!denied)
    throw new PublicError(
      "Счётчик запросов недоступен. Попробуйте позже.",
      503,
    );
  throw new PublicError(messages[denied.reason] ?? messages.minute, 429);
}
