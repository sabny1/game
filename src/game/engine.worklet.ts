// Runs engine.ts on the browser's audio thread, so that a busy picture never makes it stutter.
import { createEngine, type EngineKind, ENGINES } from "./engine.ts";

// This thread has its own small set of globals, which TypeScript does not know.
declare const sampleRate: number;
declare const registerProcessor: (name: string, processor: unknown) => void;
declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "rpm", defaultValue: 900, minValue: 0, maxValue: 12000, automationRate: "k-rate" },
      { name: "load", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "awake", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
    ];
  }
  private run: ReturnType<typeof createEngine>;
  constructor(options: { processorOptions: { kind: EngineKind } }) {
    super();
    const start = (kind: EngineKind) => createEngine(ENGINES[kind], sampleRate, Math.random() * 1000);
    this.run = start(options.processorOptions.kind);
    this.port.onmessage = ({ data }: MessageEvent<EngineKind>) => void (this.run = start(data));
  }
  process(_: unknown, [output]: Float32Array[][], { rpm, load, awake }: Record<"rpm" | "load" | "awake", Float32Array>) {
    // An engine nobody hears costs nothing.
    if (awake[0]! > 0.5) this.run(output![0]!, rpm[0]!, load[0]!);
    return true;
  }
}
registerProcessor("engine", EngineProcessor);
