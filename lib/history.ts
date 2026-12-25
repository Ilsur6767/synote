import type { Meeting } from "./meeting";

// Только на этом устройстве. После завершения транзакции закрываем соединение.
async function useStore<T>(
  access: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("synote", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("meetings", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("meetings", access);
      const request = run(tx.objectStore("meetings"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function listMeetings(): Promise<Meeting[]> {
  const rows = await useStore("readonly", (s) => s.getAll());
  return rows.sort((a, b) => b.created - a.created);
}
export const saveMeeting = (item: Meeting) =>
  useStore("readwrite", (s) => s.put(item));
// Правка не должна вернуть удалённую запись или добавить встречу без согласия.
export async function updateSavedMeeting(item: Meeting) {
  const cursor = await useStore("readwrite", (s) => {
    const request = s.openCursor(item.id);
    request.onsuccess = () => request.result?.update(item);
    return request;
  });
  return !!cursor;
}
export const removeMeeting = (id?: string) =>
  useStore("readwrite", (s) => (id ? s.delete(id) : s.clear()));
