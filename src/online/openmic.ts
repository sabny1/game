// The open microphone: whoever switches it on talks with everybody within 20 metres who did the
// same. The voices go from browser to browser (WebRTC), six people at most; the server only brings
// two together. Off until the player says otherwise, and off again after every visit.
import { create } from "zustand";
import { useAccount } from "../account/account.ts";
import { live, whereabouts } from "../game/world.ts";
import { useCall } from "./call.ts";
import { HELPERS } from "./helpers.ts";
import { isBlocked } from "./phonebook.ts";
import { ears, myId, nearest, others, sendMic, tell, useOnline } from "./town.ts";

/** Metres. A little more before a line is cut, so that nobody flickers at the edge. */
export const HEARS = 20;
const LOSES = 26;
export const MOST_VOICES = 6;

interface Mic {
  state: "off" | "asking" | "on";
  /** Who is being heard. */
  heard: number[];
  /** Whom this player does not want to hear, for this visit. */
  hushed: number[];
}
export const useMic = create<Mic>(() => ({ state: "off", heard: [], hushed: [] }));
const set = useMic.setState;

interface Peer {
  line: RTCPeerConnection;
  sound: HTMLAudioElement | null;
  since: number;
}
const peers = new Map<number, Peer>();
let voice: MediaStream | null = null;
let timer = 0;
/** Who did not work out may try again later. */
const rests = new Map<number, number>();

function cut(id: number, say = true) {
  const peer = peers.get(id);
  if (!peer) return;
  peers.delete(id);
  peer.line.onconnectionstatechange = peer.line.ontrack = null;
  peer.line.close();
  peer.sound?.pause();
  if (say) sendMic(id, "bye");
  show();
}
const show = () => set({ heard: [...peers].filter(([, { line }]) => line.connectionState === "connected").map(([id]) => id) });

function open(id: number): RTCPeerConnection {
  cut(id, false);
  const line = new RTCPeerConnection(HELPERS);
  const peer: Peer = { line, sound: null, since: performance.now() };
  peers.set(id, peer);
  for (const track of voice!.getAudioTracks()) line.addTrack(track, voice!);
  line.ontrack = ({ track, streams }) => {
    const sound = new Audio();
    sound.srcObject = streams[0] ?? new MediaStream([track]);
    sound.volume = 0;
    void sound.play().catch(() => {});
    peer.sound = sound;
  };
  line.onconnectionstatechange = () => {
    if (peers.get(id) !== peer) return;
    if (line.connectionState === "failed") {
      rests.set(id, performance.now() + 30_000);
      return cut(id);
    }
    show();
  };
  return line;
}
async function described(line: RTCPeerConnection, words: RTCSessionDescriptionInit): Promise<string> {
  await line.setLocalDescription(words);
  if (line.iceGatheringState !== "complete")
    await new Promise<void>((done) => {
      setTimeout(done, 2000);
      line.onicegatheringstatechange = () => line.iceGatheringState === "complete" && done();
    });
  return line.localDescription!.sdp;
}
const wanted = (id: number) => {
  const one = useOnline.getState().people[id];
  return Boolean(one?.mic) && !useMic.getState().hushed.includes(id) && !(one?.phone && isBlocked(one.phone));
};
async function call(id: number) {
  const line = open(id);
  try {
    const sdp = await described(line, await line.createOffer());
    if (peers.get(id)?.line === line) sendMic(id, "offer", sdp);
  } catch {
    if (peers.get(id)?.line === line) cut(id, false);
  }
}

/** A few times a second: who came close, who walked off, and how loud each of them is. */
function step() {
  if (useMic.getState().state !== "on") return;
  const [now, me] = [performance.now(), whereabouts()];
  const talking = useCall.getState().call !== null;
  // On the phone nobody in the street listens in.
  voice?.getAudioTracks().forEach((track) => (track.enabled = !talking));
  const near = nearest(me.x, me.z).filter(({ id, far }) => wanted(id) && far < (peers.has(id) ? LOSES : HEARS)).slice(0, MOST_VOICES);
  const ids = new Set(near.map(({ id }) => id));
  for (const [id, peer] of [...peers]) {
    if (!ids.has(id)) cut(id);
    else if (peer.line.connectionState !== "connected" && now - peer.since > 15_000) {
      rests.set(id, now + 20_000);
      cut(id);
    }
  }
  for (const { id, far } of near) {
    const peer = peers.get(id);
    if (peer?.sound) peer.sound.volume = talking || live.alone ? 0 : Math.max(0, Math.min(1, 1.15 - far / HEARS));
    // One of the two begins, or both would call at once.
    else if (!peer && myId() < id && (rests.get(id) ?? 0) < now) void call(id);
  }
}

export async function switchMic(on: boolean) {
  const { state } = useMic.getState();
  if (!on) {
    if (state === "off") return;
    clearInterval(timer);
    for (const id of [...peers.keys()]) cut(id);
    voice?.getTracks().forEach((track) => track.stop());
    voice = null;
    set({ state: "off", heard: [] });
    return sendMic(null, "off");
  }
  if (state !== "off") return;
  if (useAccount.getState().kind === "guest") return tell("Sign in to talk to the people around you", 7);
  if (useOnline.getState().line !== "on") return tell("The town cannot be reached right now");
  if (!navigator.mediaDevices || !globalThis.RTCPeerConnection) return tell("This browser has no open microphone");
  set({ state: "asking" });
  try {
    const sound = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (useMic.getState().state !== "asking") return sound.getTracks().forEach((track) => track.stop());
    voice = sound;
    set({ state: "on" });
    sendMic(null, "on");
    timer = window.setInterval(step, 300);
  } catch (error) {
    set({ state: "off" });
    tell((error as Error).name === "NotAllowedError" ? "Allow the microphone for this page and try again" : "No microphone was found", 8);
  }
}
export function hush(id: number, on: boolean) {
  const { hushed } = useMic.getState();
  set({ hushed: on ? [...hushed, id] : hushed.filter((one) => one !== id) });
  if (on) cut(id);
}
/** For tests: how much sound came in. */
export async function micStats(): Promise<string> {
  let text = "";
  for (const [id, { line, sound }] of peers) (await line.getStats()).forEach((s: { type: string; bytesReceived?: number; totalAudioEnergy?: number }) => s.type === "inbound-rtp" && (text += `${id}: ${s.bytesReceived} bytes, energy ${s.totalAudioEnergy?.toFixed(4)}, volume ${sound?.volume.toFixed(2)}; `));
  return text;
}

ears.mic = ({ from, step, sdp }) => {
  if (step === "bye") return cut(from, false);
  const me = whereabouts();
  const at = others.tracks.get(from)?.now;
  if (useMic.getState().state !== "on" || !sdp) return;
  if (step === "answer") return void peers.get(from)?.line.setRemoteDescription({ type: "answer", sdp }).catch(() => cut(from));
  if (!wanted(from) || !at || Math.hypot(at.x - me.x, at.z - me.z) > LOSES + 6 || (!peers.has(from) && peers.size >= MOST_VOICES)) return sendMic(from, "bye");
  const line = open(from);
  void (async () => {
    await line.setRemoteDescription({ type: "offer", sdp });
    const words = await described(line, await line.createAnswer());
    if (peers.get(from)?.line === line) sendMic(from, "answer", words);
  })().catch(() => peers.get(from)?.line === line && cut(from));
};
useOnline.subscribe(({ line, people }, old) => {
  // The line came back under another number: everybody is met anew.
  if (line !== old.line && line !== "on") for (const id of [...peers.keys()]) cut(id, false);
  if (line === "on" && old.line !== "on" && useMic.getState().state === "on") sendMic(null, "on");
  if (people !== old.people) for (const id of [...peers.keys()]) if (!people[id]) cut(id, false);
});
