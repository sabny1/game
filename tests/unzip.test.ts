import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchZip, insist, unpackZip } from "../src/game/unzip.ts";

const packed = () => { const b = gzipSync(Buffer.from("the ground")); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
const read = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
afterEach(() => vi.unstubAllGlobals());

describe("fetching the town", () => {
  it("unpacks with the browser's own unpacker", async () => expect(read(await unpackZip(packed()))).toBe("the ground"));
  it("unpacks without it", async () => {
    vi.stubGlobal("DecompressionStream", undefined);
    expect(read(await unpackZip(packed()))).toBe("the ground");
  });
  it("asks again past the cache after a bad answer", async () => {
    const asked: (RequestInit | undefined)[] = [];
    vi.stubGlobal("fetch", async (_: string, options?: RequestInit) => (asked.push(options), asked.length === 1 ? new Response("", { status: 404 }) : new Response(packed())));
    expect(read(await insist((options) => fetchZip("/x", options), [0, 0]))).toBe("the ground");
    expect(asked).toEqual([undefined, { cache: "reload" }]);
  });
  it("gives the real reason in the end", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    await expect(insist((options) => fetchZip("/x", options), [0, 0])).rejects.toThrow("/x gave 503");
  });
});
