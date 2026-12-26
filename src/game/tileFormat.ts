// How a piece of the town is stored on disk. Written by scripts/bake-city.mjs, read by
// tiles.worker.ts. Numbers are kept as small steps from one corner to the next, low and
// high bytes apart, which shrinks to a fraction when zipped.

export type Values = Float32Array | Int8Array | Uint8Array | Uint16Array | Uint32Array;
export interface Column {
  size: number;
  /** Whole numbers that stand for 0 to 1, as graphics cards know them. */
  unit: boolean;
  array: Values;
}
/** One mesh: columns with a value for every corner, and the corners of each triangle. */
export interface Part {
  layer: string;
  columns: Record<string, Column>;
  index: Uint16Array | Uint32Array | null;
  /** Middle and radius. */
  ball: [number, number, number, number];
}

const KINDS = { f: Float32Array, b: Int8Array, u: Uint8Array, w: Uint16Array, i: Uint32Array } as const;
type Kind = keyof typeof KINDS;
const kindOf = (array: Values) => (Object.keys(KINDS) as Kind[]).find((kind) => array instanceof KINDS[kind])!;

interface Head {
  layer: string;
  ball: Part["ball"];
  /** Name, kind, numbers per corner, unit, bytes per number, then lowest value and step for fractions. */
  columns: [string, Kind, number, 0 | 1, number, number[], number[]][];
  corners: number;
  index: [Kind, number] | null;
}

/** Fractions finer than this many metres are not worth keeping. */
const FINE = 0.004;

function pack(values: ArrayLike<number>, size: number, bytes: number): Uint8Array {
  const count = values.length / size;
  const out = new Uint8Array(values.length * bytes);
  let base = 0;
  for (let c = 0; c < size; c++) {
    let last = 0;
    for (let i = 0; i < count; i++) {
      const value = values[i * size + c]!;
      const step = (value - last) | 0;
      last = value;
      // Small steps either way become small whole numbers.
      let code = ((step << 1) ^ (step >> 31)) >>> 0;
      for (let b = 0; b < bytes; b++) {
        out[base + b * count + i] = code & 255;
        code >>>= 8;
      }
    }
    base += count * bytes;
  }
  return out;
}

function unpack(from: Uint8Array, start: number, size: number, count: number, bytes: number, put: (at: number, c: number, value: number) => void) {
  let base = start;
  for (let c = 0; c < size; c++) {
    let last = 0;
    for (let i = 0; i < count; i++) {
      let code = 0;
      for (let b = 0; b < bytes; b++) code |= from[base + b * count + i]! << (8 * b);
      last = (last + ((code >>> 1) ^ -(code & 1))) | 0;
      put(i * size + c, c, last);
    }
    base += count * bytes;
  }
  return base;
}

export function encodeParts(parts: readonly Part[]): Uint8Array {
  const bodies: Uint8Array[] = [];
  const heads = parts.map(({ layer, columns, index, ball }): Head => {
    const list = Object.entries(columns);
    const head: Head = { layer, ball: ball.map((n) => +n.toFixed(2)) as Part["ball"], columns: [], corners: list[0]![1].array.length / list[0]![1].size, index: null };
    for (const [name, { size, unit, array }] of list) {
      const kind = kindOf(array);
      if (kind !== "f") {
        // Two bytes hold a step across the whole range of one.
        const bytes = kind === "i" ? 4 : kind === "w" ? 3 : 2;
        head.columns.push([name, kind, size, unit ? 1 : 0, bytes, [], []]);
        bodies.push(pack(array, size, bytes));
        continue;
      }
      const low = Array<number>(size).fill(Infinity);
      const high = Array<number>(size).fill(-Infinity);
      array.forEach((value, i) => {
        low[i % size] = Math.min(low[i % size]!, value);
        high[i % size] = Math.max(high[i % size]!, value);
      });
      const coarse = high.some((top, c) => (top - low[c]!) / 65535 > FINE);
      const step = high.map((top, c) => (coarse ? 0.001 : (top - low[c]!) / 65535 || 1));
      const whole = Array.from(array, (value, i) => Math.round((value - low[i % size]!) / step[i % size]!));
      const bytes = coarse ? 4 : 3;
      head.columns.push([name, "f", size, unit ? 1 : 0, bytes, low, step]);
      bodies.push(pack(whole, size, bytes));
    }
    if (index) {
      head.index = [kindOf(index), index.length];
      bodies.push(pack(index, 1, index instanceof Uint32Array ? 4 : 3));
    }
    return head;
  });
  const text = new TextEncoder().encode(JSON.stringify(heads));
  const all = new Uint8Array(4 + text.length + bodies.reduce((sum, { length }) => sum + length, 0));
  new DataView(all.buffer).setUint32(0, text.length, true);
  all.set(text, 4);
  let at = 4 + text.length;
  for (const body of bodies) {
    all.set(body, at);
    at += body.length;
  }
  return all;
}

export function decodeParts(all: Uint8Array): Part[] {
  const length = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
  const heads = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + length))) as Head[];
  let at = 4 + length;
  return heads.map(({ layer, ball, columns, corners, index }) => {
    const found: Part["columns"] = {};
    for (const [name, kind, size, unit, bytes, low, step] of columns) {
      const array = new KINDS[kind](corners * size);
      at = unpack(all, at, size, corners, bytes, kind === "f" ? (i, c, value) => (array[i] = low[c]! + value * step[c]!) : (i, _c, value) => (array[i] = value));
      found[name] = { size, unit: unit === 1, array };
    }
    let order: Part["index"] = null;
    if (index) {
      const list = (order = index[0] === "i" ? new Uint32Array(index[1]) : new Uint16Array(index[1]));
      at = unpack(all, at, 1, index[1], index[0] === "i" ? 4 : 3, (i, _c, value) => (list[i] = value));
    }
    return { layer, ball, columns: found, index: order };
  });
}
