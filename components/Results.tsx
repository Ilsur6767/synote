import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Copy,
  ChevronDown,
  ArrowRight,
  Pencil,
  SquarePen,
  ArrowLeft,
} from "lucide-react";
import { motion } from "motion/react";
import Revise from "./Revise";
import {
  transcript,
  plainText,
  formatTask,
  taskDetails,
  taskSchedule,
  noTasksMessage,
  type Meeting,
  type Summary,
} from "@/lib/meeting";
import s from "./Workspace.module.css";

type Props = {
  meeting: Meeting;
  hasDraft: boolean;
  onRevise: (result: Summary) => void;
  onNew: () => void;
  onEdit: () => void;
  notify: (msg: string, error?: boolean) => void;
};
export default function Results({
  meeting,
  onNew,
  onEdit,
  notify,
  hasDraft,
  onRevise,
}: Props) {
  const { result, text, demo } = meeting;
  const [active, setActive] = useState<number | null>(null);
  const [source, setSource] = useState(false);
  const refs = useRef(new Map<number, HTMLDivElement>());
  const [revising, setRevising] = useState(false);
  const rows = useMemo(() => transcript(text), [text]);
  const selected =
    active === null ? [] : (result.tasks[active]?.sourceIds ?? []);
  const first = selected[0];
  useEffect(() => {
    if (!first || (!source && window.matchMedia("(max-width: 760px)").matches))
      return;
    refs.current.get(first)?.scrollIntoView({
      block: "center",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [first, source]);
  async function copy(value: string, confirmation: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify(confirmation);
    } catch {
      notify("Браузер запретил копирование. Выделите текст вручную.", true);
    }
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className={s.resultBar}>
        <button className={s.primary} onClick={onNew}>
          {hasDraft ? (
            <>
              <ArrowLeft />К черновику
            </>
          ) : (
            <>
              <Plus />
              Новая встреча
            </>
          )}
        </button>
        <div className={s.actions}>
          <button
            aria-label="Редактировать итоги"
            title="Редактировать итоги"
            onClick={() => setRevising(true)}
          >
            <SquarePen />
            <span className={s.wide}>Изменить</span>
          </button>
          <button
            aria-label="Копировать итоги"
            title="Копировать итоги"
            onClick={() => copy(plainText(result), "Итоги скопированы")}
          >
            <Copy />
            <span className={s.wide}>Копировать</span>
          </button>
        </div>
      </div>
      <div className={s.tabs}>
        <button aria-pressed={!source} onClick={() => setSource(false)}>
          Итоги
        </button>
        <button aria-pressed={source} onClick={() => setSource(true)}>
          Расшифровка
        </button>
      </div>
      <div className={s.split} data-source={source}>
        <section className={s.transcript} aria-label="Расшифровка">
          <div className={s.between}>
            <h2>Расшифровка</h2>
            <button
              className={s.small}
              title="Редактировать текст"
              aria-label="Редактировать текст"
              onClick={onEdit}
            >
              <Pencil />
            </button>
          </div>
          {rows.map((r) => (
            <div
              className={s.line}
              key={r.id}
              ref={(node) => {
                if (node) refs.current.set(r.id, node);
                else refs.current.delete(r.id);
              }}
            >
              {(r.speaker || r.time) && (
                <div>
                  <strong>{r.speaker}</strong>{" "}
                  <span className={s.small}>{r.time}</span>
                </div>
              )}
              {selected.includes(r.id) ? <mark>{r.body}</mark> : r.body}
            </div>
          ))}
        </section>
        <section className={s.notes} aria-label="Итоги встречи">
          {demo && <div className={s.demo}>Демонстрационный пример</div>}
          <h1>{result.title}</h1>
          <h2>Резюме</h2>
          <p className={s.summary}>{result.summary}</p>
          <h2 className={s.taskHead}>
            Задачи <span>{result.tasks.length || ""}</span>
          </h2>
          {!result.tasks.length && <p>{noTasksMessage(result)}</p>}
          {result.tasks.map((t, index) => {
            const expanded = index === active;
            const details = taskDetails(t);
            const schedule = taskSchedule(t);
            return (
              <article className={s.task} key={index}>
                <span className={s.number}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <div className={s.between}>
                    <h3>{t.title}</h3>
                    <button
                      className={s.copy}
                      aria-label={"Копировать задачу " + (index + 1)}
                      title="Копировать задачу"
                      onClick={() => copy(formatTask(t), "Задача скопирована")}
                    >
                      <Copy />
                    </button>
                  </div>
                  {details.length > 0 && (
                    <p className={s.meta}>{details.join("   ·   ")}</p>
                  )}
                  {schedule && <p className={s.schedule}>{schedule}</p>}
                  {t.edited && (
                    <span className={s.edited}>
                      {t.sourceIds.length
                        ? "Изменено вручную"
                        : "Добавлено вручную"}
                    </span>
                  )}
                  {t.sourceIds.length > 0 && (
                    <button
                      aria-expanded={expanded}
                      className={s.reveal}
                      onClick={() => setActive(expanded ? null : index)}
                    >
                      <ChevronDown />
                      Фрагмент встречи
                    </button>
                  )}
                  {expanded && (
                    <motion.blockquote
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                    >
                      {t.sourceIds
                        .map((id) => rows[id - 1])
                        .filter(Boolean)
                        .map((r) => (
                          <p key={r.id}>
                            {r.speaker && <strong>{r.speaker}</strong>}
                            <span>{r.body}</span>
                          </p>
                        ))}
                      <button
                        className={s.jump}
                        onClick={() => setSource(true)}
                      >
                        К расшифровке <ArrowRight />
                      </button>
                    </motion.blockquote>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </div>
      {revising && (
        <Revise
          result={result}
          close={() => setRevising(false)}
          save={(next) => {
            setActive(null);
            setSource(false);
            setRevising(false);
            onRevise(next);
          }}
        />
      )}
    </motion.div>
  );
}
