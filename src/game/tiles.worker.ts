// Fetches and unpacks pieces of the town away from the page, so the ride never stops for it.
import { decodeParts, type Part } from "./tileFormat.ts";
import { fetchZip } from "./unzip.ts";

const answer = (message: { id: number; parts: Part[] | null; why?: string }, moved: Transferable[]) =>
  (self as unknown as { postMessage(message: unknown, moved: Transferable[]): void }).postMessage(message, moved);

self.onmessage = async ({ data: { id, url } }: MessageEvent<{ id: number; url: string }>) => {
  try {
    const parts = decodeParts(await fetchZip(url));
    answer({ id, parts }, parts.flatMap(({ columns, index }) => [...Object.values(columns).map(({ array }) => array.buffer), ...(index ? [index.buffer] : [])]) as Transferable[]);
  } catch (error) {
    // The page asks again later.
    answer({ id, parts: null, why: String(error) }, []);
  }
};
