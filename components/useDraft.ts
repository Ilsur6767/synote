import { useCallback, useEffect, useRef, useState } from "react";

export type Draft = { text: string; file?: string; example?: boolean };
const key = "synote.draft";

// Вкладки независимы. Не пишем расшифровку в постоянную историю автоматически.
export default function useDraft() {
  const [draft, setDraft] = useState<Draft>({ text: "" });
  const [restored, setRestored] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    const value = pending.current;
    if (!value) return;
    try {
      if (value.text.trim()) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
      setFailed(false);
    } catch {
      // Если вкладка исчерпала квоту, не восстанавливаем предыдущий текст вместо нового.
      try {
        sessionStorage.removeItem(key);
      } catch {}
      setFailed(!!value.text.trim());
    }
    pending.current = null;
  }, []);
  useEffect(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem(key) || "null");
      if (typeof data?.text === "string" && data.text.trim()) {
        setDraft({
          text: data.text,
          file: typeof data.file === "string" ? data.file : undefined,
          example: data.example === true,
        });
        setRestored(true);
      }
    } catch {}
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  function changeDraft(next: Draft) {
    setRestored(false);
    setDraft(next);
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    if (!next.text) flush();
    else timer.current = setTimeout(flush, 250);
  }
  return { draft, changeDraft, restored, failed };
}
