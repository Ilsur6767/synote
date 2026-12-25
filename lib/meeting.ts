export const EXAMPLE = `[00:04] Денис: Первую версию выпускаем в пятницу. Кто возьмёт макет?
[00:12] Аня: Я могу заняться макетом.
[00:18] Денис: Аня, у тебя ещё тексты. Давай макет возьмёт Максим.
[00:24] Максим: Хорошо, я подготовлю макет к четвергу.
[00:31] Борис: Тогда я проверю форму регистрации.
[00:36] Денис: Договорились.`;

export type Task = {
  title: string;
  assignees: string[];
  // В старых записях IndexedDB нет помощников и расширенных условий.
  helpers?: string[];
  deadline: string | null;
  tentative?: boolean;
  startsAt?: string | null;
  frequency?: string | null;
  timeSlots?: string[];
  condition?: string | null;
  sourceIds: number[];
  edited?: boolean;
};
export type Summary = {
  title: string;
  summary: string;
  tasks: Task[];
  cleared?: boolean;
};
export type Meeting = {
  id: string;
  created: number;
  text: string;
  result: Summary;
  demo: boolean;
};
export const preview: Summary = {
  title: "Запуск первой версии",
  summary: "Команда договорилась выпустить первую версию в пятницу.",
  tasks: [
    {
      title: "Подготовить макет",
      assignees: ["Максим"],
      helpers: [],
      deadline: "К четвергу",
      tentative: false,
      startsAt: null,
      frequency: null,
      timeSlots: [],
      condition: null,
      sourceIds: [3, 4],
    },
    {
      title: "Проверить форму регистрации",
      assignees: ["Борис"],
      helpers: [],
      deadline: null,
      tentative: false,
      startsAt: null,
      frequency: null,
      timeSlots: [],
      condition: null,
      sourceIds: [5],
    },
  ],
};

export function invalidText(text: string) {
  if (!text.trim()) return "Вставьте текст встречи или загрузите файл.";
  return "";
}
// Одинаковая нумерация на клиенте и на сервере. Длинные абзацы без реплик разбиваем на предложения.
export function transcript(text: string) {
  const rows = text
    .split(/\r\n?|\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lines = rows.flatMap((row) =>
    row.length > 450 || rows.length === 1
      ? row.split(/(?<=[.!?…])\s+/u).filter(Boolean)
      : [row],
  );
  return lines.map((raw, i) => {
    const time = raw.match(/^\[?(\d{1,2}:\d\d(?::\d\d)?)\]?\s+/);
    const rest = raw.slice(time?.[0].length ?? 0);
    const who = rest.match(/^([\p{L}][\p{L}\d .’'-]{0,40}):\s+/u);
    return {
      id: i + 1,
      raw,
      time: time?.[1],
      speaker: who?.[1],
      body: rest.slice(who?.[0].length ?? 0) || raw,
    };
  });
}
// Одни и те же подписи на экране и в буфере обмена.
export function taskDetails({
  assignees,
  helpers = [],
  deadline,
  tentative,
}: Task) {
  const lead = helpers.length
    ? assignees.length === 1
      ? "Отвечает "
      : "Отвечают "
    : "";
  const support = helpers.length === 1 ? "Помогает " : "Помогают ";
  return [
    assignees.length ? lead + assignees.join(", ") : "",
    helpers.length ? support + helpers.join(", ") : "",
    deadline && tentative ? "Ориентир — " + deadline : deadline,
  ].filter(Boolean);
}
export function taskSchedule({
  startsAt,
  frequency,
  timeSlots = [],
  condition,
}: Task) {
  return [
    startsAt &&
      (/^начиная\s/iu.test(startsAt) ? startsAt : "Начало — " + startsAt),
    frequency,
    timeSlots.join(", "),
    condition,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function formatTask(t: Task) {
  const details = taskDetails(t).join(" · ");
  const action = details ? t.title + " — " + details : t.title;
  return [action, taskSchedule(t)].filter(Boolean).join("\n   ");
}
export function noTasksMessage(result: Summary) {
  return result.cleared
    ? "Список задач пуст."
    : "На встрече задачи не обсуждали.";
}
export function plainText(r: Summary) {
  return [
    r.title,
    r.summary,
    r.tasks.length
      ? "Задачи\n" +
        r.tasks.map((t, i) => i + 1 + ". " + formatTask(t)).join("\n\n")
      : noTasksMessage(r),
  ].join("\n\n");
}
