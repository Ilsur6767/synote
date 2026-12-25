import { analyze } from "@/lib/analyze";
import { invalidText } from "@/lib/meeting";
import { body, failure, json, quota, PublicError } from "@/lib/server/http";
import {
  APIConnectionTimeoutError,
  APIConnectionError,
} from "@anthropic-ai/sdk";
import { ZodError } from "zod";
const fail = (error: string, status: number) => json({ error }, status);
// Общий обработчик для Next.js и Cloudflare Pages.
export async function summarize(
  request: Request,
  backend?: { key: () => Promise<string>; reserve: () => Promise<void> },
) {
  let text = "";
  try {
    const data = await body(request);
    if (
      data &&
      typeof data === "object" &&
      "text" in data &&
      typeof data.text === "string"
    )
      text = data.text;
  } catch (e) {
    return failure(e);
  }
  const error = invalidText(text);
  if (error) return fail(error, 400);
  if (!backend && !process.env.ANTHROPIC_API_KEY?.trim())
    return fail(
      "Haiku пока не подключён. Для анализа своего текста добавьте ключ Anthropic на сервере.",
      503,
    );
  try {
    if (backend) await backend.reserve();
    else {
      await quota("analysis", 60, 15);
      await quota("daily", 86400, 100);
    }
  } catch (e) {
    return failure(e);
  }
  try {
    const result = await analyze(text, request.signal, await backend?.key());
    return json(result);
  } catch (e) {
    if (e instanceof PublicError) return failure(e);
    const { status, apiMessage } =
      (e as { status?: number; apiMessage?: string }) ?? {};
    if (
      status === 413 ||
      (status === 400 &&
        /prompt is too long|context (?:window|length)|input is too long/i.test(
          apiMessage ?? "",
        ))
    )
      return fail(
        "Текст не поместился в запрос к модели. Разделите встречу по темам и отправьте части по очереди.",
        413,
      );
    if (
      e instanceof APIConnectionTimeoutError ||
      status === 408 ||
      status === 504
    )
      return fail(
        "Модель не успела завершить обработку. Повторите запрос или разделите встречу на части.",
        504,
      );
    if (e instanceof APIConnectionError)
      return fail(
        "Не удалось связаться с Anthropic. Попробуйте ещё раз через минуту.",
        503,
      );
    if (e instanceof SyntaxError || e instanceof ZodError)
      return fail(
        "Модель вернула ответ в неверном формате. Повторите запрос.",
        502,
      );
    if (status === 429)
      return fail("Сервис перегружен. Повторите через минуту.", 429);
    if (status === 401 || status === 403 || status === 404)
      return fail(
        "Сервер не получил доступ к Haiku. Проверьте настройки Anthropic.",
        503,
      );
    return fail(
      "Сервис анализа временно недоступен. Повторите попытку позже.",
      502,
    );
  }
}
