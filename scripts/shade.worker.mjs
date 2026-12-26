import { parentPort, workerData } from "node:worker_threads";
import { createShade } from "./shade.mjs";
const { solid, spots } = workerData;
const closed = createShade(solid);
const out = new Float32Array(spots.length / 6);
for (let i = 0; i < out.length; i++) out[i] = closed(spots[i * 6], spots[i * 6 + 1], spots[i * 6 + 2], spots[i * 6 + 3], spots[i * 6 + 4], spots[i * 6 + 5]);
parentPort.postMessage(out);
