import type { Task, Summary } from "./meeting";

// Поля ввода остаются строками до сохранения, чтобы не мешать набору имён.
export function editRow(task: Task, key: number) {
  return {
    key,
    original: task,
    title: task.title,
    assignees: task.assignees.join(", "),
    helpers: task.helpers?.join(", ") ?? "",
    deadline: task.deadline ?? "",
    tentative: !!task.tentative,
    startsAt: task.startsAt ?? "",
    frequency: task.frequency ?? "",
    timeSlots: task.timeSlots?.join(", ") ?? "",
    condition: task.condition ?? "",
  };
}
export type Row = ReturnType<typeof editRow>;
export function newRow(key: number) {
  return editRow(
    { title: "", assignees: [], deadline: null, sourceIds: [] },
    key,
  );
}

function list(text: string) {
  const values = text
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(
    new Map(values.map((value) => [value.toLowerCase(), value])).values(),
  );
}
export function editedTask(row: Row): Task {
  const { original } = row;
  const before = editRow(original, row.key);
  if ((Object.keys(before) as (keyof Row)[]).every((k) => before[k] === row[k]))
    return original;
  const assignees =
    row.assignees === before.assignees
      ? original.assignees
      : list(row.assignees);
  const helpers =
    row.helpers === before.helpers
      ? (original.helpers ?? [])
      : list(row.helpers);
  const names = new Set(assignees.map((name) => name.toLowerCase()));
  const deadline = row.deadline.trim() || null;
  return {
    title: row.title.trim(),
    assignees,
    helpers: helpers.filter((value) => !names.has(value.toLowerCase())),
    deadline,
    tentative: !!deadline && row.tentative,
    startsAt: row.startsAt.trim() || null,
    frequency: row.frequency.trim() || null,
    timeSlots:
      row.timeSlots === before.timeSlots
        ? (original.timeSlots ?? [])
        : list(row.timeSlots),
    condition: row.condition.trim() || null,
    sourceIds: original.sourceIds,
    edited: true,
  };
}
export function editedSummary(
  original: Summary,
  title: string,
  summary: string,
  rows: Row[],
): Summary {
  return {
    title: title.trim(),
    summary: summary.trim(),
    tasks: rows.map(editedTask),
    cleared:
      rows.length === 0 && (original.tasks.length > 0 || !!original.cleared),
  };
}
