// Phone calls. The voices go straight from browser to browser (WebRTC); the town's server only
// brings the two together. The microphone is asked for when somebody calls or answers, not before,
// and is let go of when the call ends.
import { create } from "zustand";
import { live, whereabouts } from "../game/world.ts";
import { callerName, inTown, isBlocked } from "./phonebook.ts";
import { toHex } from "./number.ts";
import type { CallStep } from "./protocol.ts";
import { ears, sendCall, tell, useOnline } from "./town.ts";

interface Call {
  id: string;
  who: string;
  state: "calling" | "ringing" | "joining" | "talking";
  /** By Date.now(). */
  since: number;
  muted: boolean;
}
export const useCall = create<{ call: Call | null }>(() => ({ call: null }));
const set = (call: Call | null) => useCall.setState({ call });
const now = () => useCall.getState().call;

/** They only tell a browser its own address on the internet. */
const HELPERS: RTCConfiguration = { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }] };
const [RINGS_FOR, JOINS_FOR, FINDS_FOR] = [30_000, 15_000, 2500];

let line: RTCPeerConnection | null = null;
let voice: MediaStream | null = null;
let speaker: HTMLAudioElement | null = null;
let theirs: string | null = null;
let limit = 0;
let bell = 0;

function stop() {
  clearTimeout(limit);
  clearInterval(bell);
  if (line) line.onconnectionstatechange = line.ontrack = null;
  line?.close();
  voice?.getTracks().forEach((track) => track.stop());
  speaker?.remove();
  line = voice = speaker = theirs = null;
  set(null);
}
function end(step: CallStep, news?: string) {
  const call = now();
  if (!call) return;
  sendCall(call.who, call.id, step);
  stop();
  if (news) tell(news);
}
const wait = (ms: number, late: () => void) => {
  clearTimeout(limit);
  limit = window.setTimeout(late, ms);
};
function ring() {
  const sound = () => {
    const { x, z } = whereabouts();
    live.noises.push({ kind: "bell", x, z });
  };
  sound();
  bell = window.setInterval(sound, 1600);
}

/** The microphone, and a line that is ready to say how it can be reached. */
async function open(id: string): Promise<RTCPeerConnection | null> {
  const sound = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  // Hung up while the browser was still asking.
  if (now()?.id !== id) {
    sound.getTracks().forEach((track) => track.stop());
    return null;
  }
  voice = sound;
  const made = (line = new RTCPeerConnection(HELPERS));
  for (const track of sound.getAudioTracks()) made.addTrack(track, sound);
  made.ontrack = ({ track, streams }) => {
    if (track.kind !== "audio") return;
    speaker = new Audio();
    speaker.srcObject = streams[0] ?? new MediaStream([track]);
    void speaker.play().catch(() => {});
  };
  made.onconnectionstatechange = () => {
    const call = now();
    if (line !== made || !call) return;
    if (made.connectionState === "connected") {
      clearTimeout(limit);
      if (call.state !== "talking") set({ ...call, state: "talking", since: Date.now() });
    }
    if (made.connectionState === "failed") end("end", call.state === "talking" ? "The call was cut off" : "The two phones could not reach each other");
  };
  return made;
}
/** Waits a moment for all the ways to be reached, so that one message carries them. */
async function described(made: RTCPeerConnection, description: RTCSessionDescriptionInit): Promise<string> {
  await made.setLocalDescription(description);
  if (made.iceGatheringState !== "complete")
    await new Promise<void>((done) => {
      setTimeout(done, FINDS_FOR);
      made.onicegatheringstatechange = () => made.iceGatheringState === "complete" && done();
    });
  return made.localDescription!.sdp;
}
const troubleOf = (error: unknown) => {
  const { name } = error as { name?: string };
  return name === "NotAllowedError" ? "Without the microphone there is no call. Allow it for this page and try again." : name === "NotFoundError" ? "No microphone was found" : "The call did not work";
};

export async function ringUp(who: string) {
  if (now()) return;
  if (!inTown(who)) return tell(`${callerName(who)} is not in town right now`);
  if (!navigator.mediaDevices || !globalThis.RTCPeerConnection) return tell("This browser cannot make calls");
  const id = toHex(crypto.getRandomValues(new Uint8Array(8)));
  set({ id, who, state: "calling", since: Date.now(), muted: false });
  try {
    const made = await open(id);
    if (!made) return;
    const sdp = await described(made, await made.createOffer());
    if (now()?.id !== id) return;
    if (!sendCall(who, id, "ring", sdp)) return stop();
    wait(RINGS_FOR, () => end("end", `${callerName(who)} did not answer`));
  } catch (error) {
    if (now()?.id !== id) return;
    stop();
    tell(troubleOf(error), 8);
  }
}
export async function pickUp() {
  const call = now();
  if (call?.state !== "ringing" || !theirs) return;
  clearInterval(bell);
  set({ ...call, state: "joining" });
  try {
    const made = await open(call.id);
    if (!made) return;
    await made.setRemoteDescription({ type: "offer", sdp: theirs });
    const sdp = await described(made, await made.createAnswer());
    if (now()?.id !== call.id) return;
    sendCall(call.who, call.id, "take", sdp);
    wait(JOINS_FOR, () => end("end", "The two phones could not reach each other"));
  } catch (error) {
    if (now()?.id === call.id) end("no", troubleOf(error));
  }
}
export function hangUp() {
  end(now()?.state === "ringing" ? "no" : "end");
}
/** For tests: how much sound came in, and whether it was loud enough to hear. */
export async function callStats(): Promise<string> {
  let text = "";
  (await line?.getStats())?.forEach((s: { type: string; bytesReceived?: number; totalAudioEnergy?: number }) => s.type === "inbound-rtp" && (text += `${s.bytesReceived} bytes, energy ${s.totalAudioEnergy}`));
  return text;
}
export function mute(muted: boolean) {
  const call = now();
  if (!call) return;
  voice?.getAudioTracks().forEach((track) => (track.enabled = !muted));
  set({ ...call, muted });
}

ears.call = ({ from, call: id, step, sdp }) => {
  const call = now();
  if (step === "ring") {
    if (isBlocked(from)) return;
    if (call) return void sendCall(from, id, "busy");
    theirs = sdp ?? null;
    set({ id, who: from, state: "ringing", since: Date.now(), muted: false });
    ring();
    // The caller gives up first; this is for one whose line dropped.
    return wait(RINGS_FOR + 5000, stop);
  }
  if (!call || call.id !== id || call.who !== from) return;
  if (step === "take") {
    if (call.state !== "calling" || !line || !sdp) return;
    set({ ...call, state: "joining" });
    wait(JOINS_FOR, () => end("end", "The two phones could not reach each other"));
    return void line.setRemoteDescription({ type: "answer", sdp }).catch(() => end("end", "The call did not work"));
  }
  const name = callerName(from);
  const was = call.state;
  stop();
  tell(step === "busy" ? `${name} is on another call` : step === "no" ? `${name} does not pick up` : step === "gone" ? `${name} is not in town right now` : was === "ringing" ? `${name} called you` : "The call ended");
};
// Whoever leaves the town takes the phone along. A call that is going on does not need the server.
useOnline.subscribe(({ people }, before) => {
  const call = now();
  if (people === before.people || !call || call.state === "talking" || inTown(call.who)) return;
  stop();
  tell(`${callerName(call.who)} left the town`);
});
