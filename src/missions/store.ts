// Reactive mission store bridging engine.ts, accountSlot("mampir.missions"), and useMemory (NFT).
// Do NOT read localStorage at module load time: call hydrateForAccount() once the player signs in.
import { create } from "zustand";
import { useAccount } from "../account/account.ts";
import { finishMission, useMemory } from "../memory/memory.ts";
import { useShop } from "../shop/store.ts";
import {
  cancelDelivery,
  cancelTestDrive,
  chooseWorkshopStyle,
  collectPart,
  completeDelivery,
  completePartSubstep,
  createInitialState,
  deliverThermos,
  loadProgress,
  markFilmWatched,
  meetWorkshop,
  mergeMemoryBits,
  type MissionState,
  newMemoryBits,
  passTestDriveCheckpoint,
  pickupThermos,
  recordDeliveryHit,
  recordDriveHit,
  recordLandmarkPhoto,
  recordThermosBump,
  resetProgress,
  saveProgress,
  startDelivery,
  startNeighborErrand,
  startTestDrive,
  syncCoffeeOrder,
} from "./engine.ts";
import type { PartId, WorkshopStyle } from "./quests.ts";
import type { FrameQuality } from "./photo.ts";

export interface PromptInfo {
  id: string;
  label: string;
  sublabel?: string;
}

export interface PhotoFrameInfo {
  landmarkId: string;
  alreadyCaptured: boolean;
  quality: FrameQuality;
}

export interface DialogChoice {
  id: string;
  label: string;
  onPick(): void;
}

export interface DialogState {
  speaker: string;
  lines: string[];
  index: number;
  choices?: DialogChoice[];
  onDone?: () => void;
  /** World coordinates of the NPC currently speaking so they animate & face the player. */
  npcPos?: { x: number; z: number };
}

export interface HandoverCue {
  x: number;
  z: number;
  until: number;
}

interface MissionStore {
  /** True once loaded for the signed-in account. */
  hydrated: boolean;
  state: MissionState;
  journalOpen: boolean;
  prompt: PromptInfo | null;
  dialog: DialogState | null;
  toast: string | null;
  /** Active landmark currently framed in the camera viewfinder (M6 Malang Lens). */
  photoFrame: PhotoFrameInfo | null;
  /** Short-lived handover animation trigger at an NPC's world coordinates. */
  handover: HandoverCue | null;

  hydrate(): void;
  apply(fn: (s: MissionState) => MissionState): void;
  reset(): void;
  setJournalOpen(open: boolean): void;
  setPrompt(prompt: PromptInfo | null): void;
  openDialog(dialog: DialogState | null): void;
  advanceDialog(): void;
  closeDialog(): void;
  showToast(text: string | null): void;
  setPhotoFrame(frame: PhotoFrameInfo | null): void;
  triggerHandover(x: number, z: number, durationMs?: number): void;

  // High-level mission actions (automatically persist + emit finishMission bits)
  meet(): void;
  partSubstep(id: PartId): void;
  takePart(id: PartId, choice?: string): void;
  startNeighbor(): void;
  takeThermos(): void;
  bumpThermos(): void;
  returnThermos(): void;
  beginTestDrive(nowSec: number): void;
  driveHit(severity: number): void;
  checkpoint(index: number, nowSec: number): void;
  abortTestDrive(): void;
  pickStyle(style: WorkshopStyle): void;
  beginDelivery(nowSec: number): void;
  deliveryHit(): void;
  finishDelivery(): { cleanRide: boolean; thanks: string } | null;
  abortDelivery(): void;
  savePhoto(landmarkId: string, meta: { takenAt: number; gameHour: number; gameDay: number; dataUrl?: string }): void;
  watchFilm(filmId: string): void;
}

function commit(prev: MissionState, next: MissionState, set: (partial: Partial<MissionStore>) => void) {
  if (next === prev) return;
  saveProgress(next);
  set({ state: next });
  const currentBits = useMemory.getState().missions >>> 0;
  for (const bit of newMemoryBits(prev, next)) {
    if ((currentBits & ((1 << bit) >>> 0)) === 0) finishMission(bit);
  }
}

export const useMissions = create<MissionStore>((set, get) => ({
  hydrated: false,
  state: createInitialState(),
  journalOpen: false,
  prompt: null,
  dialog: null,
  toast: null,
  photoFrame: null,
  handover: null,

  hydrate: () => {
    const local = loadProgress();
    const bits = useMemory.getState().missions;
    let merged = mergeMemoryBits(local, bits);
    const withCoffee = syncCoffeeOrder(merged, useShop.getState().order?.status);
    if (withCoffee !== merged) {
      const currentBits = bits >>> 0;
      for (const bit of newMemoryBits(merged, withCoffee)) {
        if ((currentBits & ((1 << bit) >>> 0)) === 0) finishMission(bit);
      }
      merged = withCoffee;
    }
    if (merged !== local) saveProgress(merged);
    set({ hydrated: true, state: merged });
  },

  apply: (fn) => {
    const prev = get().state;
    commit(prev, fn(prev), set);
  },

  reset: () => {
    const fresh = resetProgress();
    set({ state: fresh, dialog: null, prompt: null, toast: "Mission progress reset." });
  },

  setJournalOpen: (journalOpen) => set({ journalOpen }),
  setPrompt: (prompt) => {
    const cur = get().prompt;
    if (cur?.id === prompt?.id && cur?.label === prompt?.label && cur?.sublabel === prompt?.sublabel) return;
    set({ prompt });
  },
  openDialog: (dialog) => set({ dialog }),
  advanceDialog: () => {
    const d = get().dialog;
    if (!d) return;
    if (d.index + 1 < d.lines.length) {
      set({ dialog: { ...d, index: d.index + 1 } });
    } else if (!d.choices || d.choices.length === 0) {
      const done = d.onDone;
      set({ dialog: null });
      done?.();
    }
  },
  closeDialog: () => set({ dialog: null }),
  showToast: (toast) => set({ toast }),
  setPhotoFrame: (photoFrame) => {
    const cur = get().photoFrame;
    if (
      cur?.landmarkId === photoFrame?.landmarkId &&
      cur?.alreadyCaptured === photoFrame?.alreadyCaptured &&
      cur?.quality === photoFrame?.quality
    ) {
      return;
    }
    set({ photoFrame });
  },
  triggerHandover: (x, z, durationMs = 1700) => set({ handover: { x, z, until: performance.now() + durationMs } }),

  meet: () => get().apply(meetWorkshop),
  partSubstep: (id) => get().apply((s) => completePartSubstep(s, id)),
  takePart: (id, choice) => get().apply((s) => collectPart(s, id, choice)),
  startNeighbor: () => get().apply(startNeighborErrand),
  takeThermos: () => get().apply(pickupThermos),
  bumpThermos: () => get().apply(recordThermosBump),
  returnThermos: () => get().apply(deliverThermos),
  beginTestDrive: (nowSec) => get().apply((s) => startTestDrive(s, nowSec)),
  driveHit: (severity) => get().apply((s) => recordDriveHit(s, severity)),
  checkpoint: (index, nowSec) => get().apply((s) => passTestDriveCheckpoint(s, index, nowSec)),
  abortTestDrive: () => get().apply(cancelTestDrive),
  pickStyle: (style) => get().apply((s) => chooseWorkshopStyle(s, style)),
  beginDelivery: (nowSec) => get().apply((s) => startDelivery(s, nowSec)),
  deliveryHit: () => get().apply(recordDeliveryHit),
  finishDelivery: () => {
    const prev = get().state;
    const res = completeDelivery(prev);
    if (!res) return null;
    commit(prev, res.state, set);
    return { cleanRide: res.cleanRide, thanks: res.stop.thanks };
  },
  abortDelivery: () => get().apply(cancelDelivery),
  savePhoto: (id, meta) => get().apply((s) => recordLandmarkPhoto(s, id, meta)),
  watchFilm: (filmId) => get().apply((s) => markFilmWatched(s, filmId)),
}));

/**
 * Subscribes to account sign-in, on-chain Memory NFT mission bits (additive only),
 * and read-only Kedai Mampir order status. Call inside a top-level useEffect.
 */
export function startMissionSync(): () => void {
  const hydrateIfSignedIn = () => {
    const { signer } = useAccount.getState();
    if (signer) useMissions.getState().hydrate();
  };

  const applyMemory = (bits: number) => {
    if (!useMissions.getState().hydrated) return;
    const prev = useMissions.getState().state;
    const merged = mergeMemoryBits(prev, bits);
    if (merged !== prev) {
      saveProgress(merged);
      useMissions.setState({ state: merged });
    }
  };

  const applyShopOrder = (status: number | null | undefined) => {
    if (!useMissions.getState().hydrated) return;
    useMissions.getState().apply((s) => syncCoffeeOrder(s, status));
  };

  hydrateIfSignedIn();
  applyMemory(useMemory.getState().missions);
  applyShopOrder(useShop.getState().order?.status);

  const stops = [
    useAccount.subscribe((now, prev) => {
      if (now.address !== prev.address || now.kind !== prev.kind || (now.signer && !prev.signer)) {
        hydrateIfSignedIn();
      }
    }),
    useMemory.subscribe((now, prev) => {
      if (now.missions !== prev.missions) applyMemory(now.missions);
    }),
    useShop.subscribe((now, prev) => {
      if (now.order?.status !== prev.order?.status) applyShopOrder(now.order?.status);
    }),
  ];

  return () => {
    for (const stop of stops) stop();
  };
}
