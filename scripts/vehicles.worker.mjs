import { MeshoptSimplifier } from "meshoptimizer";
import { parentPort, workerData } from "node:worker_threads";
import { prepare } from "./vehicles.mjs";
await MeshoptSimplifier.ready;
parentPort.postMessage(await prepare(workerData));
