// Fetches and unpacks pieces of the town away from the page, so the ride never stops for it.
import { decodeParts, type Part } from "./tileFormat.ts";

const answer = (message: { id: number; parts: Part[] | null }, moved: Transferable[]) =>
  (self as unknown as { postMessage(message: unknown, moved: Transferable[]): void }).postMessage(message, moved);

self.onmessage = async ({ data: { id, url } }: MessageEvent<{ id: number; url: string }>) => {
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`${response.status}`);
    const bytes = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const parts = decodeParts(new Uint8Array(bytes));
    answer({ id, parts }, parts.flatMap(({ columns, index }) => [...Object.values(columns).map(({ array }) => array.buffer), ...(index ? [index.buffer] : [])]) as Transferable[]);
  } catch {
    // The page asks again later.
    answer({ id, parts: null }, []);
  }
};
