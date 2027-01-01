// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Save } from "./match.ts";

const store = "saves";
const key = "current";

function transaction<T>(
  mode: "readonly" | "readwrite",
  apply: (current: unknown, records: IDBObjectStore) => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("1000km:rally", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(store);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      try {
        const tx = database.transaction(store, mode, { durability: "strict" });
        const records = tx.objectStore(store);
        const request = records.get(key);
        let result: T;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error ?? new Error("Save transaction aborted"));
        request.onsuccess = () => {
          try {
            result = apply(request.result ?? null, records);
          } catch (error) {
            tx.abort();
            reject(error);
          }
        };
      } catch (error) {
        reject(error);
      } finally {
        // IndexedDB closes after pending transactions finish, so upgrades never wait on idle tabs.
        database.close();
      }
    };
  });
}

export async function readSave(): Promise<unknown> {
  return transaction("readonly", (current) => current);
}

export async function writeSave(expected: unknown, next: Save | null): Promise<boolean> {
  const previous = JSON.stringify(expected);
  const snapshot = structuredClone(next);
  return transaction("readwrite", (current, records) => {
    // Votes can change without advancing the replay. Compare the entire save in the write lock.
    if (JSON.stringify(current) !== previous) return false;
    if (snapshot === null) records.delete(key);
    else records.put(snapshot, key);
    return true;
  });
}
