// Fetches a zipped file of the town and unpacks it, on the page as well as in the worker.
import { gunzipSync } from "three/examples/jsm/libs/fflate.module.js";

/** How long to wait before each new try, in milliseconds. */
export const PAUSES = [0, 700, 2000];

const native = async (zipped: ArrayBuffer) =>
  new Uint8Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

/** With the browser's own unpacker, or with ours where that one is missing or gives up. */
export async function unpackZip(zipped: ArrayBuffer): Promise<Uint8Array> {
  try {
    return await native(zipped);
  } catch {
    return gunzipSync(new Uint8Array(zipped));
  }
}

/** Whole file first, then unpack: a stream that breaks half way cannot be told from a bad file. */
export async function fetchZip(url: string, options?: RequestInit): Promise<Uint8Array> {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url} gave ${response.status}`);
  return unpackZip(await response.arrayBuffer());
}

/** Tries a few times. After the first, past the browser's cache, which may have kept a bad answer. */
export async function insist<T>(job: (options: RequestInit | undefined, turn: number) => Promise<T>, pauses = PAUSES): Promise<T> {
  let last: unknown;
  for (const [turn, pause] of pauses.entries()) {
    if (pause) await new Promise((go) => setTimeout(go, pause));
    try {
      return await job(turn ? { cache: "reload" } : undefined, turn);
    } catch (error) {
      last = error;
    }
  }
  throw last;
}
