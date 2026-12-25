import { useEffect, useRef, useState } from "react";
import { Search, Trash2, X } from "lucide-react";
import { listMeetings, removeMeeting } from "@/lib/history";
import { plainText, type Meeting } from "@/lib/meeting";
import s from "./Workspace.module.css";

const counts = new Intl.PluralRules("ru");
function taskCount(count: number) {
  const form = counts.select(count);
  return (
    count +
    " " +
    (form === "one" ? "задача" : form === "few" ? "задачи" : "задач")
  );
}
function dateLabel(created: number) {
  const date = new Date(created),
    today = new Date();
  if (date.toDateString() === today.toDateString()) return "Сегодня";
  today.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Вчера";
  return date.toLocaleDateString("ru-RU", { dateStyle: "long" });
}
type Props = {
  close: () => void;
  open: (m: Meeting) => void;
  toggle: () => boolean;
  remember: boolean;
};
export default function Archive({ close, open, toggle, remember }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Meeting[]>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const needle = query.trim().toLowerCase();
  const groups = new Map<string, Meeting[]>();
  for (const item of items ?? []) {
    if (needle && !plainText(item.result).toLowerCase().includes(needle))
      continue;
    const label = dateLabel(item.created);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(item);
  }
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    listMeetings()
      .then(setItems)
      .catch(() => setFailed(true));
    return () => node.close();
  }, []);
  async function remove(id?: string) {
    if (
      !window.confirm(
        id
          ? "Удалить встречу из истории?"
          : "Удалить всю историю на этом устройстве?",
      )
    )
      return;
    try {
      await removeMeeting(id);
      setError("");
      setItems((items) => (id ? items?.filter((item) => item.id !== id) : []));
    } catch {
      setError("Не удалось удалить запись. Попробуйте ещё раз.");
    }
  }
  return (
    <dialog
      ref={dialog}
      className={s.drawer}
      onCancel={close}
      aria-label="История встреч"
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className={s.drawerInner}>
        <div className={s.between}>
          <h2>История встреч</h2>
          <button aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        <label>
          <input
            type="checkbox"
            checked={remember}
            onChange={() =>
              setError(
                toggle() ? "" : "Браузер заблокировал сохранение настроек.",
              )
            }
          />
          Сохранять встречи в этом браузере
        </label>
        <p className={s.small}>
          {remember
            ? "Здесь сохраняются расшифровки и итоги новых встреч."
            : "История выключена. Уже сохранённые встречи останутся здесь."}
        </p>
        {error && <p role="alert">{error}</p>}
        {!!items?.length && (
          <div className={s.search}>
            <Search />
            <input
              type="search"
              placeholder="Поиск по итогам и задачам"
              aria-label="Поиск по итогам и задачам"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
        {failed ? (
          <p>Хранилище браузера недоступно.</p>
        ) : items?.length === 0 ? (
          <p>Сохранённых встреч пока нет.</p>
        ) : !items ? (
          <p>Загружаем историю…</p>
        ) : !groups.size ? (
          <p>По этому запросу встреч нет.</p>
        ) : (
          Array.from(groups, ([day, entries]) => (
            <section key={day}>
              <h3>{day}</h3>
              {entries.map((item) => (
                <div key={item.id} className={s.record}>
                  <button onClick={() => open(item)}>
                    <strong>{item.result.title}</strong>
                    <span className={s.small}>
                      {new Date(item.created).toLocaleString("ru-RU", {
                        timeStyle: "short",
                      })}
                      {" · " + taskCount(item.result.tasks.length)}
                      {item.demo ? " · Пример" : ""}
                    </span>
                  </button>
                  <button
                    aria-label="Удалить встречу"
                    onClick={() => remove(item.id)}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </section>
          ))
        )}
        {!!items?.length && (
          <button className={s.link} onClick={() => remove()}>
            Очистить историю
          </button>
        )}
      </div>
    </dialog>
  );
}
