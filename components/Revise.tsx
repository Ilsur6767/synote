import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Trash2, X } from "lucide-react";
import { editedSummary, editRow, newRow, type Row } from "@/lib/edits";
import type { Summary } from "@/lib/meeting";
import s from "./Revise.module.css";

type Props = {
  result: Summary;
  save: (next: Summary) => void;
  close: () => void;
};

export default function Revise({ result, save, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(result.title);
  const [summary, setSummary] = useState(result.summary);
  const [rows, setRows] = useState(() => result.tasks.map(editRow));
  const next = useRef(rows.length);
  const [active, setActive] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function patch(key: number, change: Partial<Row>) {
    setRows((old) => old.map((r) => (r.key === key ? { ...r, ...change } : r)));
    setError("");
  }
  function focusRow(key: number) {
    setActive(key);
    requestAnimationFrame(() => {
      const input = dialog.current?.querySelector<HTMLTextAreaElement>(
        "#row-" + key,
      );
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: "center" });
    });
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) {
      setError("Заполните название и резюме встречи.");
      dialog.current
        ?.querySelector<HTMLElement>(
          !title.trim() ? "#edit-title" : "#edit-summary",
        )
        ?.focus();
      return;
    }
    const empty = rows.find((row) => !row.title.trim());
    if (empty) {
      setError("Введите название задачи или удалите её.");
      focusRow(empty.key);
      return;
    }
    save(editedSummary(result, title, summary, rows));
  }
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className={s.dialog}
      aria-labelledby="edit-caption"
    >
      <form onSubmit={submit}>
        <header>
          <h2 id="edit-caption">Правка итогов</h2>
          <button
            type="button"
            aria-label="Закрыть без сохранения"
            onClick={close}
          >
            <X />
          </button>
        </header>
        <div className={s.body}>
          <p>
            Раскройте задачу, чтобы изменить её. Правки не затронут расшифровку.
          </p>
          <label>
            Название встречи
            <input
              id="edit-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError("");
              }}
            />
          </label>
          <label>
            Резюме
            <textarea
              id="edit-summary"
              rows={4}
              value={summary}
              onChange={(e) => {
                setSummary(e.target.value);
                setError("");
              }}
            />
          </label>
          <div className={s.taskBar}>
            <h3>
              Задачи <span>{rows.length}</span>
            </h3>
            <button
              type="button"
              className={s.add}
              onClick={() => {
                const row = newRow(next.current++);
                setRows((list) => [...list, row]);
                focusRow(row.key);
                setError("");
              }}
            >
              <Plus />
              Добавить задачу
            </button>
          </div>
          {rows.map((r, index) => {
            const expanded = active === r.key;
            const fields = ([field, label, hint]: [
              keyof Pick<
                Row,
                | "assignees"
                | "helpers"
                | "deadline"
                | "frequency"
                | "timeSlots"
                | "condition"
                | "startsAt"
              >,
              string,
              string?,
            ]) => (
              <label key={field}>
                {label}
                <input
                  value={r[field]}
                  placeholder={hint}
                  onChange={(e) => patch(r.key, { [field]: e.target.value })}
                />
              </label>
            );
            return (
              <div key={r.key} className={s.row}>
                <button
                  type="button"
                  className={s.expand}
                  aria-expanded={expanded}
                  onClick={(event) => {
                    setActive(expanded ? null : r.key);
                    if (!expanded) {
                      const row = event.currentTarget;
                      requestAnimationFrame(() =>
                        row.scrollIntoView({ block: "start" }),
                      );
                    }
                  }}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  {r.title.trim() || "Новая задача"}
                  <ChevronDown />
                </button>
                {expanded && (
                  <div className={s.fields}>
                    <label>
                      Задача
                      <textarea
                        rows={2}
                        id={"row-" + r.key}
                        value={r.title}
                        onChange={(e) =>
                          patch(r.key, { title: e.target.value })
                        }
                      />
                    </label>
                    <div className={s.grid}>
                      {fields([
                        "assignees",
                        "Ответственные",
                        "Имена через запятую",
                      ])}
                      {fields(["helpers", "Помощники", "Имена через запятую"])}
                      {fields(["deadline", "Срок", "Например, к пятнице"])}
                      <label className={s.check}>
                        <input
                          type="checkbox"
                          disabled={!r.deadline.trim()}
                          checked={!!r.deadline.trim() && r.tentative}
                          onChange={(e) =>
                            patch(r.key, { tentative: e.target.checked })
                          }
                        />
                        Примерный срок
                      </label>
                    </div>
                    <details
                      open={
                        !!(
                          r.original.startsAt ||
                          r.original.frequency ||
                          r.original.timeSlots?.length ||
                          r.original.condition
                        )
                      }
                    >
                      <summary>Расписание и условия</summary>
                      <div className={s.grid}>
                        {fields(["startsAt", "Начало", "С понедельника"])}
                        {fields(["frequency", "Периодичность", "По будням"])}
                      </div>
                      {fields(["timeSlots", "Время", "В 10:00, в 18:00"])}
                      {fields(["condition", "Условие", "После согласования"])}
                    </details>
                    <button
                      type="button"
                      className={s.remove}
                      onClick={() => {
                        setRows((list) => list.filter((t) => r.key !== t.key));
                        setActive(null);
                        setError("");
                      }}
                    >
                      <Trash2 />
                      Удалить задачу
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <footer>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={close}>
            Отмена
          </button>
          <button className={s.save} type="submit">
            <Check />
            Сохранить
          </button>
        </footer>
      </form>
    </dialog>
  );
}
