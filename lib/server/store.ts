// Только счётчики частоты запросов. Расшифровки и результаты сюда не попадают.
type Entry = { value: number; until: number };
const host = globalThis as typeof globalThis & {
  synoteCache?: Map<string, Entry>;
};
const memory = (host.synoteCache ??= new Map<string, Entry>());
const prefix = "synote:v1:";
function sharedStore() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token && url.startsWith("https://")) return { url, token };
  if (url || token || process.env.VERCEL === "1")
    throw Error("Shared store required");
  return null;
}
async function redis(args: (string | number)[]) {
  const config = sharedStore()!;
  const res = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + config.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
    redirect: "error",
  });
  if (!res.ok) throw Error("Storage unavailable");
  const { result, error } = await res.json();
  if (error) throw Error("Storage error");
  return result;
}
function current(key: string) {
  const entry = memory.get(key);
  if (entry && entry.until > Date.now()) return entry.value;
  memory.delete(key);
  return null;
}
// В Redis INCR и установка TTL выполняются одной атомарной операцией.
export async function withinLimit(
  name: string,
  seconds: number,
  limit: number,
) {
  const bucket = Math.floor(Date.now() / 1000 / seconds);
  const key = prefix + "limit:" + name + ":" + bucket;
  if (sharedStore()) {
    const result = await redis([
      "EVAL",
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
      1,
      key,
      seconds,
    ]);
    return Number(result) <= limit;
  }
  const next = Number(current(key)) + 1;
  if (memory.size > 500) for (const id of memory.keys()) current(id);
  memory.set(key, { value: next, until: Date.now() + seconds * 1000 });
  return next <= limit;
}
