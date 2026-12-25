"use client";
import { useEffect, useRef, useState } from "react";
import { History, Moon, Sun, Check, CircleAlert } from "lucide-react";
import { MotionConfig } from "motion/react";
import { saveMeeting, updateSavedMeeting } from "@/lib/history";
import type { Meeting, Summary } from "@/lib/meeting";
import useDraft from "./useDraft";
import Editor from "./Editor";
import Results from "./Results";
import Archive from "./Archive";
import Brand from "./Brand";
import s from "./Workspace.module.css";

export default function Workspace({ demo }: { demo: boolean }) {
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [dark, setDark] = useState(false);
  const [archive, setArchive] = useState(false);
  const [remember, setRemember] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { draft, changeDraft, restored, failed } = useDraft();
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    try {
      setRemember(localStorage.getItem("synote.remember") === "yes");
    } catch {}
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  function notify(message: string, error = false) {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, error });
    timer.current = setTimeout(() => setToast(null), error ? 5000 : 2500);
  }
  function toggleTheme() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setDark(!dark);
    try {
      localStorage.setItem("synote.theme", next);
    } catch {}
  }
  function open(item: Meeting | null) {
    setMeeting(item);
    window.scrollTo(0, 0);
  }
  function complete(item: Meeting) {
    changeDraft({ text: "" });
    open(item);
    if (remember)
      saveMeeting(item).catch(() =>
        notify(
          "Не удалось сохранить встречу в истории. Скопируйте итоги перед выходом.",
          true,
        ),
      );
  }
  async function revise(result: Summary) {
    if (!meeting) return;
    const updated = { ...meeting, result };
    setMeeting(updated);
    try {
      const saved = await updateSavedMeeting(updated);
      notify(
        saved
          ? "Итоги обновлены в истории"
          : "Изменения применены к текущим итогам",
      );
    } catch {
      notify("Итоги изменены на экране. Не удалось обновить историю.", true);
    }
  }
  return (
    <MotionConfig reducedMotion="user">
      <header className={s.header}>
        <Brand />
        <div className={s.actions}>
          <button aria-label="История" onClick={() => setArchive(true)}>
            <History />
            <span className={s.wide}>История</span>
          </button>
          <i />
          <button
            aria-label={dark ? "Светлая тема" : "Тёмная тема"}
            onClick={toggleTheme}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main key={meeting?.id ?? "editor"}>
        {meeting ? (
          <Results
            meeting={meeting}
            hasDraft={!!draft.text}
            onRevise={revise}
            onNew={() => open(null)}
            onEdit={() => {
              if (
                draft.text &&
                draft.text !== meeting.text &&
                !window.confirm("Заменить текущий черновик этой расшифровкой?")
              )
                return;
              changeDraft({ text: meeting.text, example: meeting.demo });
              open(null);
            }}
            notify={notify}
          />
        ) : (
          <Editor
            draft={draft}
            setDraft={changeDraft}
            restored={restored}
            draftFailed={failed}
            demo={demo}
            onComplete={complete}
          />
        )}
      </main>
      {archive && (
        <Archive
          close={() => setArchive(false)}
          open={(item) => {
            open(item);
            setArchive(false);
          }}
          remember={remember}
          toggle={() => {
            try {
              localStorage.setItem("synote.remember", remember ? "no" : "yes");
              setRemember(!remember);
              return true;
            } catch {
              return false;
            }
          }}
        />
      )}
      <div className={s.toast} role="status">
        {toast && (
          <>
            {toast.error ? <CircleAlert /> : <Check />}
            {toast.message}
          </>
        )}
      </div>
    </MotionConfig>
  );
}
