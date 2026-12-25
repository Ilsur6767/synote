import { withinLimit } from "./store";
export class PublicError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function failure(e: unknown) {
  if (e instanceof PublicError) return json({ error: e.message }, e.status);
  return json(
    { error: "Сервис временно недоступен. Повторите попытку позже." },
    503,
  );
}
export async function body(request: Request) {
  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
    "application/json"
  )
    throw new PublicError("Ожидается JSON.", 415);
  if (!request.body) throw new PublicError("Тело запроса пустое.");
  try {
    return (await request.json()) as unknown;
  } catch {
    throw new PublicError("Не удалось прочитать запрос.");
  }
}
export async function quota(name: string, seconds: number, count: number) {
  if (!(await withinLimit(name, seconds, count)))
    throw new PublicError(
      seconds === 86400
        ? "Достигнут дневной лимит обработки. Повторите завтра."
        : "Слишком много запросов. Повторите через минуту.",
      429,
    );
}
