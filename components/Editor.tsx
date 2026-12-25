import { useEffect, useRef, useState } from "react";
import { ArrowRight, Paperclip, X, LoaderCircle } from "lucide-react";
import Image from "next/image";
import { EXAMPLE, invalidText, preview, type Meeting } from "@/lib/meeting";
import { formats, readDocument } from "@/lib/documents";
import type { Draft } from "./useDraft";
import Writing from "./Writing";
import s from "./Workspace.module.css";

type Props = {
  demo: boolean;
  draft: Draft;
  setDraft: (value: Draft) => void;
  restored: boolean;
  draftFailed: boolean;
  onComplete: (m: Meeting) => void;
};
export default function Editor({
  demo,
  draft,
  setDraft,
  restored,
  draftFailed,
  onComplete,
}: Props) {
  const { text, file } = draft;
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(false);
  const [busy, setBusy] = useState<"reading" | "processing" | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [longWait, setLongWait] = useState(false);
  useEffect(() => {
    if (busy !== "processing") return;
    const timer = setTimeout(() => setLongWait(true), 15000);
    return () => clearTimeout(timer);
  }, [busy]);
  // Демонстрация работает только без ключа и только по явной команде.
  const sample = demo && draft.example;
  function change(value: string, filename = file, example = false) {
    setDraft({ text: value, file: value ? filename : undefined, example });
    setError("");
    setRetry(false);
  }
  async function upload(f?: File) {
    if (!f || busy) return;
    setError("");
    setBusy("reading");
    try {
      const contents = await readDocument(f);
      if (
        text.trim() &&
        !window.confirm("Заменить введённый текст содержимым файла?")
      )
        return;
      change(contents, f.name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function submit() {
    if (busy) return;
    const problem = invalidText(text);
    if (problem) {
      setError(problem);
      input.current?.focus();
      return;
    }
    setError("");
    setLongWait(false);
    setBusy("processing");
    try {
      let result = preview;
      if (!sample) {
        pending.current = new AbortController();
        const res = await fetch("/api/summarize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: AbortSignal.any([
            pending.current.signal,
            AbortSignal.timeout(190_000),
          ]),
        });
        const body = await res.json().catch(() => null);
        if (pending.current.signal.aborted) return;
        if (!res.ok || !body?.tasks) {
          setError(
            body?.error ||
              (res.status === 413
                ? "Сервер отклонил запрос из-за размера. Текст остался в поле. Отправьте его по частям."
                : "Сервис временно недоступен. Повторите попытку."),
          );
          setRetry(res.status !== 422 && res.status !== 413);
          return;
        }
        result = body;
      }
      onComplete({
        id: crypto.randomUUID(),
        created: Date.now(),
        text,
        result,
        demo: !!sample,
      });
    } catch (e) {
      if (pending.current?.signal.aborted) return;
      setError(
        e instanceof Error && e.name === "TimeoutError"
          ? "Сервер не успел ответить. Текст сохранён в поле. Попробуйте ещё раз."
          : "Нет ответа от сервера. Проверьте соединение и попробуйте ещё раз.",
      );
      setRetry(true);
    } finally {
      pending.current = null;
      setBusy(null);
    }
  }
  return (
    <div className={s.start}>
      <div className={s.intro}>
        <div>
          <h1>Новая встреча</h1>
          <p>Synote выделит главное и составит список задач.</p>
        </div>
        {busy === "processing" ? (
          <Writing />
        ) : (
          <Image
            src="/notes.png"
            width={270}
            height={135}
            sizes="(max-width: 700px) 100px, 250px"
            alt=""
            priority
          />
        )}
      </div>
      <div
        className={s.editor}
        data-drag={drag}
        data-error={!!error}
        aria-busy={!!busy}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDrag(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setDrag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files.length > 1)
            setError("Загрузите один файл за раз.");
          else void upload(e.dataTransfer.files[0]);
        }}
      >
        {file && (
          <div className={s.filename}>
            <Paperclip />
            <span>{file}</span>
            <button
              aria-label="Убрать файл и текст"
              onClick={() => change("")}
              disabled={!!busy}
            >
              <X />
            </button>
          </div>
        )}
        <textarea
          ref={input}
          aria-label="Текст встречи"
          placeholder="Вставьте расшифровку или перетащите сюда файл"
          value={text}
          readOnly={!!busy}
          aria-invalid={!!error}
          aria-describedby="hint"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        {drag && <div className={s.drop}>Отпустите файл, чтобы загрузить</div>}
        <div className={s.toolbar}>
          <input
            type="file"
            hidden
            ref={picker}
            accept={formats}
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            disabled={!!busy}
            title="TXT, DOCX, PDF, MD, SRT, VTT"
            onClick={() => picker.current?.click()}
          >
            <Paperclip />
            Загрузить файл
          </button>
          <i />
          {busy === "processing" ? (
            <button className={s.link} onClick={() => pending.current?.abort()}>
              Остановить
            </button>
          ) : !text.trim() ? (
            <button
              className={s.link}
              disabled={!!busy}
              onClick={() => {
                change(EXAMPLE, "", demo);
                input.current?.focus();
              }}
            >
              Вставить пример
            </button>
          ) : (
            <button
              className={s.link}
              disabled={!!busy}
              onClick={() => {
                change("");
                input.current?.focus();
              }}
            >
              Очистить
            </button>
          )}
          <button
            className={s.primary}
            disabled={!!busy}
            title="Ctrl + Enter или ⌘ + Enter"
            onClick={submit}
          >
            {busy ? (
              <>
                {busy === "reading" && <LoaderCircle className={s.spin} />}
                {busy === "reading" ? "Читаем файл…" : "Анализируем…"}
              </>
            ) : (
              <>
                {retry ? "Повторить" : "Подвести итоги"}
                <ArrowRight />
              </>
            )}
          </button>
        </div>
      </div>
      <div className={s.hint} id="hint" aria-live="polite">
        {error ? (
          <span role="alert">{error}</span>
        ) : busy ? (
          <span>
            {busy === "reading"
              ? "Извлекаем текст документа…"
              : longWait
                ? "Ещё работаем над протоколом. Разбор длинной встречи может занять до трёх минут."
                : "Выделяем решения и проверяем, кто за что отвечает…"}
          </span>
        ) : sample ? (
          "Нажмите «Подвести итоги», чтобы посмотреть готовый пример."
        ) : demo ? (
          "В деморежиме доступен готовый пример. Для своей встречи нужен ключ Claude API."
        ) : null}
        {!busy && !error && draftFailed && (
          <span role="alert">
            Браузер не сохранил черновик. Скопируйте текст перед обновлением
            страницы.
          </span>
        )}
        {!busy && !error && restored && (
          <span className={s.restored}>Черновик восстановлен</span>
        )}
      </div>
    </div>
  );
}
