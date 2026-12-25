import { it, expect } from "vitest";
import { editRow, newRow, editedSummary, editedTask } from "../lib/edits";
import { preview, plainText } from "../lib/meeting";

it("без правок не меняет ни данные, ни ссылки на реплики", () => {
  const original = preview.tasks[0];
  expect(editedTask(editRow(original, 0))).toBe(original);
  const old = {
    title: "Обновить макет",
    assignees: ["Отдел А, филиал 2"],
    deadline: null,
    sourceIds: [3],
  };
  expect(editedTask(editRow(old, 1))).toEqual(old);
  expect(
    editedTask({ ...editRow(old, 1), deadline: "сегодня" }).assignees,
  ).toEqual(old.assignees);
});
it("оставляет изначальные ссылки и не присваивает их новым пунктам", () => {
  const a = editRow(preview.tasks[0], 0);
  a.title = "Подготовить черновик";
  a.assignees = "Ирина, Макс, Ирина";
  a.helpers = "макс, Игорь";
  a.deadline = " ";
  a.tentative = true;
  const b = newRow(1);
  b.title = "Проверить правки";
  const next = editedSummary(preview, "  Новая тема ", "  Договорились. ", [
    a,
    b,
  ]);
  expect(next.tasks[0]).toMatchObject({
    sourceIds: [3, 4],
    assignees: ["Ирина", "Макс"],
    helpers: ["Игорь"],
    tentative: false,
    deadline: null,
  });
  expect(next.tasks[1]).toMatchObject({ sourceIds: [], edited: true });
  expect(plainText(next)).not.toContain("к четвергу");
  expect(preview.tasks[0].title).toBe("Подготовить макет");
});
it("отличает удаление последней задачи от отсутствия поручений при анализе", () => {
  const next = editedSummary(preview, "Тема", "Резюме", []);
  expect(plainText(next)).toContain("Список задач пуст.");
  expect(plainText({ ...preview, tasks: [] })).toContain(
    "На встрече задачи не обсуждали.",
  );
});
