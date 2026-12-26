// The seller's key for address slips. The private half is kept by the browser itself
// and cannot be read out, not even by this page: it can only be used to open slips.
import { createSealKeys, publicPoint } from "../chain/slip.ts";

const [DATABASE, STORE, NAME] = ["mampir", "keys", "seal"];

/** One step on the browser's key store. */
async function inStore<T>(mode: IDBTransactionMode, step: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = step(transaction.objectStore(STORE));
      // Only a finished transaction is really saved.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const loadSealKeys = () => inStore<CryptoKeyPair | undefined>("readonly", (store) => store.get(NAME));

/** This browser's keys, made on first use, with the public point as the contract stores it. */
export async function sealKeys() {
  let keys = await loadSealKeys();
  if (!keys) {
    keys = (await createSealKeys()) as CryptoKeyPair;
    await inStore("readwrite", (store) => store.put(keys, NAME));
  }
  return { privateKey: keys.privateKey, point: await publicPoint(keys.publicKey) };
}
