// Pure TypeScript mission state machine, storage & NFT memory bitmask helpers (no React, no Three.js).
import { STATUS } from "../chain/kedai.ts";
import { accountSlot } from "../shop/store.ts";
import {
  DELIVERY_ORIGIN,
  DELIVERY_STOPS,
  LANDMARK_PHOTOS,
  NEIGHBOR_PICKUP_SPOT,
  NEIGHBOR_WARUNG_SPOT,
  type PartId,
  SPARE_PARTS,
  TEST_DRIVE_CHECKPOINTS,
  WORKSHOP_MEET_SPOT,
  WORKSHOP_NAME,
  WORKSHOP_STYLES,
  type WorkshopStyle,
} from "./quests.ts";

export const STORAGE_KEY = "mampir.missions";
export const SAVE_VERSION = 1;

/**
 * Permanent bit assignments (0..18) agreed with @landing & @game for the on-chain Memory NFT.
 * NEVER change the meaning of any assigned bit once shipped.
 */
export const MISSION_BITS = {
  meet: 0,
  manifold: 1,
  coilovers: 2,
  harness: 3,
  coffee: 4,
  testDrive: 5,
  styleRace: 6,
  styleRestore: 7,
  styleDaily: 8,
  firstDelivery: 9,
  landmarks: [
    "tugu",        // 10
    "cityHall",    // 11
    "station",     // 12
    "newStation",  // 13
    "church",      // 14
    "immanuel",    // 15
    "grandMosque", // 16
    "council",     // 17
    "sma1",        // 18
  ] as const,
} as const;

export const LANDMARK_BIT_BASE = 10;

export type MainStage = "meet" | "parts" | "coffee" | "test-drive" | "choose" | "done";
export type CoffeeMethod = "kedai" | "neighbor";
export type NeighborStep = "idle" | "fetch" | "return" | "done";
export type DriveGrade = "S" | "A" | "B" | "C";

export interface TestDriveRun {
  active: boolean;
  startedAt: number;
  nextCheckpoint: number;
  hits: number;
  damage: number;
}

export interface DeliveryRun {
  active: boolean;
  stopIndex: number;
  startedAt: number;
  hits: number;
}

export interface PhotoRecord {
  id: string;
  takenAt: number;
  gameHour: number;
  gameDay: number;
  /** Optional small JPEG data URL (<=480px wide). Omitted if storage quota is tight. */
  dataUrl?: string;
}

export interface MissionState {
  version: number;
  main: {
    stage: MainStage;
    parts: Record<PartId, boolean>;
    partSubsteps: Record<PartId, boolean>;
    partChoices: Partial<Record<PartId, string>>;
    coffeeMethod: CoffeeMethod | null;
    neighborStep: NeighborStep;
    thermosBumps: number;
    testDrive: TestDriveRun;
    bestDriveGrade: DriveGrade | null;
    bestDriveSeconds: number | null;
    style: WorkshopStyle | null;
  };
  delivery: {
    completed: number;
    clean: number;
    streak: number;
    bestStreak: number;
    nextStopIndex: number;
    run: DeliveryRun | null;
  };
  photos: Record<string, PhotoRecord>;
  watchedFilms: string[];
  /** Extensible per-questline flags so future quests need no engine rewrite. */
  extra: Record<string, unknown>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_STAGES: readonly MainStage[] = ["meet", "parts", "coffee", "test-drive", "choose", "done"];
const STAGE_RANK: Record<MainStage, number> = { meet: 0, parts: 1, coffee: 2, "test-drive": 3, choose: 4, done: 5 };
const VALID_STYLES: readonly WorkshopStyle[] = WORKSHOP_STYLES.map((s) => s.id);
const VALID_GRADES: readonly DriveGrade[] = ["S", "A", "B", "C"];
const VALID_NEIGHBOR: readonly NeighborStep[] = ["idle", "fetch", "return", "done"];
const VALID_PARTS: readonly PartId[] = SPARE_PARTS.map((p) => p.id);
const VALID_LANDMARKS = new Set(LANDMARK_PHOTOS.map((l) => l.id));

const GRADE_RANK: Record<DriveGrade, number> = { S: 4, A: 3, B: 2, C: 1 };

export function createInitialState(): MissionState {
  return {
    version: SAVE_VERSION,
    main: {
      stage: "meet",
      parts: { manifold: false, coilovers: false, harness: false },
      partSubsteps: { manifold: false, coilovers: false, harness: false },
      partChoices: {},
      coffeeMethod: null,
      neighborStep: "idle",
      thermosBumps: 0,
      testDrive: { active: false, startedAt: 0, nextCheckpoint: 0, hits: 0, damage: 0 },
      bestDriveGrade: null,
      bestDriveSeconds: null,
      style: null,
    },
    delivery: {
      completed: 0,
      clean: 0,
      streak: 0,
      bestStreak: 0,
      nextStopIndex: 0,
      run: null,
    },
    photos: {},
    watchedFilms: [],
    extra: {},
  };
}

function asBool(v: unknown, fallback = false): boolean {
  return typeof v === "boolean" ? v : fallback;
}
function asInt(v: unknown, min = 0, max = 1_000_000): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.floor(v))) : min;
}
function asNum(v: unknown, min = 0, max = 1_000_000): number | null {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : null;
}

/** Per-account localStorage slot (call after player sign-in, never at module load time). */
export function missionSlot(): string {
  try {
    return accountSlot(STORAGE_KEY);
  } catch {
    return STORAGE_KEY;
  }
}

/** Validates and sanitizes arbitrary persisted data; never throws. */
export function parseSave(raw: unknown): MissionState {
  const fresh = createInitialState();
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fresh;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== SAVE_VERSION) return fresh;

  const mainRaw = typeof obj.main === "object" && obj.main !== null ? (obj.main as Record<string, unknown>) : {};
  const stage = VALID_STAGES.includes(mainRaw.stage as MainStage) ? (mainRaw.stage as MainStage) : "meet";
  const partsRaw = typeof mainRaw.parts === "object" && mainRaw.parts !== null ? (mainRaw.parts as Record<string, unknown>) : {};
  const subRaw = typeof mainRaw.partSubsteps === "object" && mainRaw.partSubsteps !== null ? (mainRaw.partSubsteps as Record<string, unknown>) : {};
  const choiceRaw = typeof mainRaw.partChoices === "object" && mainRaw.partChoices !== null ? (mainRaw.partChoices as Record<string, unknown>) : {};

  const parts: Record<PartId, boolean> = {
    manifold: asBool(partsRaw.manifold),
    coilovers: asBool(partsRaw.coilovers),
    harness: asBool(partsRaw.harness),
  };
  const partSubsteps: Record<PartId, boolean> = {
    manifold: asBool(subRaw.manifold),
    coilovers: asBool(subRaw.coilovers),
    harness: asBool(subRaw.harness),
  };
  const partChoices: Partial<Record<PartId, string>> = {};
  for (const id of VALID_PARTS) {
    if (typeof choiceRaw[id] === "string" && choiceRaw[id].length <= 40) partChoices[id] = choiceRaw[id] as string;
  }

  const coffeeMethod: CoffeeMethod | null = mainRaw.coffeeMethod === "kedai" || mainRaw.coffeeMethod === "neighbor" ? mainRaw.coffeeMethod : null;
  const neighborStep: NeighborStep = VALID_NEIGHBOR.includes(mainRaw.neighborStep as NeighborStep) ? (mainRaw.neighborStep as NeighborStep) : "idle";
  const bestDriveGrade = VALID_GRADES.includes(mainRaw.bestDriveGrade as DriveGrade) ? (mainRaw.bestDriveGrade as DriveGrade) : null;
  const bestDriveSeconds = asNum(mainRaw.bestDriveSeconds, 1, 36000);
  const style = VALID_STYLES.includes(mainRaw.style as WorkshopStyle) ? (mainRaw.style as WorkshopStyle) : null;

  // Consistency guard: "done" must always have a valid style, otherwise step back to "choose" so it never soft-locks.
  const safeStage: MainStage = stage === "done" && !style ? "choose" : stage;

  const delRaw = typeof obj.delivery === "object" && obj.delivery !== null ? (obj.delivery as Record<string, unknown>) : {};
  const completed = asInt(delRaw.completed);
  const clean = Math.min(completed, asInt(delRaw.clean));
  const streak = Math.min(completed, asInt(delRaw.streak));
  const bestStreak = Math.max(streak, Math.min(completed, asInt(delRaw.bestStreak)));
  const nextStopIndex = asInt(delRaw.nextStopIndex) % DELIVERY_STOPS.length;

  const photos: Record<string, PhotoRecord> = {};
  if (typeof obj.photos === "object" && obj.photos !== null && !Array.isArray(obj.photos)) {
    for (const [id, entry] of Object.entries(obj.photos as Record<string, unknown>)) {
      if (!VALID_LANDMARKS.has(id) || typeof entry !== "object" || entry === null) continue;
      const e = entry as Record<string, unknown>;
      const rec: PhotoRecord = {
        id,
        takenAt: asInt(e.takenAt, 0, 9_999_999_999_999),
        gameHour: asNum(e.gameHour, 0, 24) ?? 12,
        gameDay: asInt(e.gameDay, 0, 6),
      };
      if (typeof e.dataUrl === "string" && e.dataUrl.startsWith("data:image/") && e.dataUrl.length <= 160_000) {
        rec.dataUrl = e.dataUrl;
      }
      photos[id] = rec;
    }
  }

  const watchedFilms = Array.isArray(obj.watchedFilms)
    ? [...new Set(obj.watchedFilms.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))]
    : [];

  return {
    version: SAVE_VERSION,
    main: {
      stage: safeStage,
      parts,
      partSubsteps,
      partChoices,
      coffeeMethod,
      neighborStep,
      thermosBumps: asInt(mainRaw.thermosBumps, 0, 999),
      // Active timed runs always reset cleanly on reload so players never resume mid-timer stuck.
      testDrive: { active: false, startedAt: 0, nextCheckpoint: 0, hits: 0, damage: 0 },
      bestDriveGrade,
      bestDriveSeconds,
      style,
    },
    delivery: {
      completed,
      clean,
      streak,
      bestStreak,
      nextStopIndex,
      run: null,
    },
    photos,
    watchedFilms,
    extra: typeof obj.extra === "object" && obj.extra !== null && !Array.isArray(obj.extra) ? { ...(obj.extra as Record<string, unknown>) } : {},
  };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function loadProgress(storage: StorageLike | null = defaultStorage(), key: string = missionSlot()): MissionState {
  if (!storage) return createInitialState();
  try {
    const text = storage.getItem(key);
    if (!text) return createInitialState();
    return parseSave(JSON.parse(text));
  } catch {
    return createInitialState();
  }
}

/** Saves progress; if photo thumbnails exceed browser storage quota, strips image blobs and retries so progress is never lost. */
export function saveProgress(state: MissionState, storage: StorageLike | null = defaultStorage(), key: string = missionSlot()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    try {
      const slimPhotos: Record<string, PhotoRecord> = {};
      for (const [id, rec] of Object.entries(state.photos)) {
        slimPhotos[id] = { id: rec.id, takenAt: rec.takenAt, gameHour: rec.gameHour, gameDay: rec.gameDay };
      }
      storage.setItem(key, JSON.stringify({ ...state, photos: slimPhotos }));
      return true;
    } catch {
      return false;
    }
  }
}

export function resetProgress(storage: StorageLike | null = defaultStorage(), key: string = missionSlot()): MissionState {
  const fresh = createInitialState();
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore storage denial
  }
  return fresh;
}

// ---- Memory NFT Bitmask Sync (0..18, strictly additive) ----

const hasBit = (mask: number, bit: number) => ((mask >>> 0) & ((1 << bit) >>> 0)) !== 0;

/** Computes the 32-bit mission completion bitmask for a given MissionState. */
export function stateToMemoryBits(state: MissionState): number {
  let bits = 0;
  const rank = STAGE_RANK[state.main.stage];
  if (rank >= STAGE_RANK.parts) bits |= 1 << MISSION_BITS.meet;
  if (state.main.parts.manifold || rank >= STAGE_RANK.coffee) bits |= 1 << MISSION_BITS.manifold;
  if (state.main.parts.coilovers || rank >= STAGE_RANK.coffee) bits |= 1 << MISSION_BITS.coilovers;
  if (state.main.parts.harness || rank >= STAGE_RANK.coffee) bits |= 1 << MISSION_BITS.harness;
  if (rank >= STAGE_RANK["test-drive"]) bits |= 1 << MISSION_BITS.coffee;
  if (rank >= STAGE_RANK.choose) bits |= 1 << MISSION_BITS.testDrive;
  if (state.main.stage === "done" && state.main.style) {
    const styleBit = state.main.style === "race" ? MISSION_BITS.styleRace : state.main.style === "restore" ? MISSION_BITS.styleRestore : MISSION_BITS.styleDaily;
    bits |= 1 << styleBit;
  }
  if (state.delivery.completed >= 1) bits |= 1 << MISSION_BITS.firstDelivery;
  MISSION_BITS.landmarks.forEach((id, i) => {
    if (state.photos[id]) bits |= 1 << (LANDMARK_BIT_BASE + i);
  });
  return bits >>> 0;
}

/** Returns bit numbers newly completed in `next` compared to `prev`. */
export function newMemoryBits(prev: MissionState, next: MissionState): number[] {
  const added = (stateToMemoryBits(next) & ~stateToMemoryBits(prev)) >>> 0;
  if (added === 0) return [];
  const out: number[] = [];
  for (let bit = 0; bit <= 18; bit++) {
    if (hasBit(added, bit)) out.push(bit);
  }
  return out;
}

/**
 * Merges on-chain Memory NFT mission bits into local state.
 * Strictly additive: never reduces local progress or deletes local photo thumbnails / drive times.
 * If multiple workshop style bits (6, 7, 8) are set from multi-device play, the lowest bit wins.
 */
export function mergeMemoryBits(state: MissionState, rawMask: number): MissionState {
  const mask = rawMask >>> 0;
  if (mask === 0) return state;

  let changed = false;
  const parts = { ...state.main.parts };
  const partSubsteps = { ...state.main.partSubsteps };

  const bitStyle: WorkshopStyle | null = hasBit(mask, MISSION_BITS.styleRace)
    ? "race"
    : hasBit(mask, MISSION_BITS.styleRestore)
      ? "restore"
      : hasBit(mask, MISSION_BITS.styleDaily)
        ? "daily"
        : null;

  let stage: MainStage = state.main.stage;
  let style: WorkshopStyle | null = state.main.style;

  if (bitStyle) {
    if (stage !== "done") {
      stage = "done";
      changed = true;
    }
    if (!style) {
      style = bitStyle;
      changed = true;
    }
  } else if (hasBit(mask, MISSION_BITS.testDrive) && STAGE_RANK[stage] < STAGE_RANK.choose) {
    stage = "choose";
    changed = true;
  } else if (hasBit(mask, MISSION_BITS.coffee) && STAGE_RANK[stage] < STAGE_RANK["test-drive"]) {
    stage = "test-drive";
    changed = true;
  }

  // Individual spare parts (bits 1..3), or implied if stage >= coffee
  const partMap: [PartId, number][] = [
    ["manifold", MISSION_BITS.manifold],
    ["coilovers", MISSION_BITS.coilovers],
    ["harness", MISSION_BITS.harness],
  ];
  for (const [id, bit] of partMap) {
    if ((hasBit(mask, bit) || STAGE_RANK[stage] >= STAGE_RANK.coffee) && !parts[id]) {
      parts[id] = true;
      partSubsteps[id] = true;
      changed = true;
    }
  }

  if (parts.manifold && parts.coilovers && parts.harness && STAGE_RANK[stage] < STAGE_RANK.coffee) {
    stage = "coffee";
    changed = true;
  } else if (hasBit(mask, MISSION_BITS.meet) && STAGE_RANK[stage] < STAGE_RANK.parts) {
    stage = "parts";
    changed = true;
  }

  let completed = state.delivery.completed;
  if (hasBit(mask, MISSION_BITS.firstDelivery) && completed < 1) {
    completed = 1;
    changed = true;
  }

  let photos = state.photos;
  let photosChanged = false;
  MISSION_BITS.landmarks.forEach((id, i) => {
    if (hasBit(mask, LANDMARK_BIT_BASE + i) && !photos[id]) {
      if (!photosChanged) {
        photos = { ...state.photos };
        photosChanged = true;
      }
      photos[id] = { id, takenAt: 0, gameHour: 16, gameDay: 6 };
      changed = true;
    }
  });

  if (!changed) return state;

  return {
    ...state,
    main: {
      ...state.main,
      stage,
      style,
      parts,
      partSubsteps,
      neighborStep: STAGE_RANK[stage] >= STAGE_RANK["test-drive"] && state.main.neighborStep !== "done" ? "done" : state.main.neighborStep,
    },
    delivery: {
      ...state.delivery,
      completed,
    },
    photos,
  };
}

// ---- Main Questline Transitions (Bengkel Kolektif) ----

export function meetWorkshop(state: MissionState): MissionState {
  if (state.main.stage !== "meet") return state;
  return { ...state, main: { ...state.main, stage: "parts" } };
}

export function completePartSubstep(state: MissionState, partId: PartId): MissionState {
  if (state.main.stage !== "parts" || state.main.parts[partId] || state.main.partSubsteps[partId]) return state;
  return {
    ...state,
    main: {
      ...state.main,
      partSubsteps: { ...state.main.partSubsteps, [partId]: true },
    },
  };
}

export function collectPart(state: MissionState, partId: PartId, choice?: string): MissionState {
  if (state.main.stage !== "parts" || state.main.parts[partId]) return state;
  const parts = { ...state.main.parts, [partId]: true };
  const partSubsteps = { ...state.main.partSubsteps, [partId]: true };
  const partChoices = choice ? { ...state.main.partChoices, [partId]: choice } : state.main.partChoices;
  const allFound = VALID_PARTS.every((id) => parts[id]);
  return {
    ...state,
    main: {
      ...state.main,
      parts,
      partSubsteps,
      partChoices,
      stage: allFound ? "coffee" : "parts",
    },
  };
}

/**
 * Reads Kedai Mampir order status (read-only).
 * If the player has a Completed order (STATUS.Completed === 3), the coffee step finishes immediately.
 */
export function syncCoffeeOrder(state: MissionState, orderStatus: number | null | undefined): MissionState {
  if (state.main.stage !== "coffee") return state;
  if (orderStatus !== STATUS.Completed) return state;
  return {
    ...state,
    main: {
      ...state.main,
      coffeeMethod: "kedai",
      stage: "test-drive",
    },
  };
}

export function startNeighborErrand(state: MissionState): MissionState {
  if (state.main.stage !== "coffee" || state.main.neighborStep !== "idle") return state;
  return { ...state, main: { ...state.main, neighborStep: "fetch", thermosBumps: 0 } };
}

export function pickupThermos(state: MissionState): MissionState {
  if (state.main.stage !== "coffee" || state.main.neighborStep !== "fetch") return state;
  return { ...state, main: { ...state.main, neighborStep: "return", thermosBumps: 0 } };
}

export function recordThermosBump(state: MissionState): MissionState {
  if (state.main.stage !== "coffee" || state.main.neighborStep !== "return") return state;
  return { ...state, main: { ...state.main, thermosBumps: state.main.thermosBumps + 1 } };
}

export function deliverThermos(state: MissionState): MissionState {
  if (state.main.stage !== "coffee" || state.main.neighborStep !== "return") return state;
  return {
    ...state,
    main: {
      ...state.main,
      neighborStep: "done",
      coffeeMethod: "neighbor",
      stage: "test-drive",
    },
  };
}

// ---- Test Drive Scoring & Flow ----

export function gradeTestDrive(seconds: number, damage: number): DriveGrade {
  const safeSec = Math.max(1, seconds);
  const safeDmg = Math.max(0, damage);
  if (safeDmg <= 0.15 && safeSec <= 240) return "S";
  if (safeDmg <= 0.65 && safeSec <= 300) return "A";
  if (safeDmg <= 1.6 && safeSec <= 420) return "B";
  return "C";
}

export function startTestDrive(state: MissionState, nowSec: number): MissionState {
  if (state.main.stage !== "test-drive" && state.main.stage !== "choose" && state.main.stage !== "done") return state;
  return {
    ...state,
    main: {
      ...state.main,
      testDrive: { active: true, startedAt: nowSec, nextCheckpoint: 0, hits: 0, damage: 0 },
    },
  };
}

export function recordDriveHit(state: MissionState, severity: number): MissionState {
  if (!state.main.testDrive.active || severity <= 0) return state;
  return {
    ...state,
    main: {
      ...state.main,
      testDrive: {
        ...state.main.testDrive,
        hits: state.main.testDrive.hits + 1,
        damage: +(state.main.testDrive.damage + Math.min(1, severity)).toFixed(3),
      },
    },
  };
}

export function passTestDriveCheckpoint(state: MissionState, index: number, nowSec: number): MissionState {
  const run = state.main.testDrive;
  if (!run.active || index !== run.nextCheckpoint) return state;
  const next = index + 1;
  if (next < TEST_DRIVE_CHECKPOINTS.length) {
    return {
      ...state,
      main: { ...state.main, testDrive: { ...run, nextCheckpoint: next } },
    };
  }
  const elapsed = Math.max(1, Math.round(nowSec - run.startedAt));
  const grade = gradeTestDrive(elapsed, run.damage);
  const prevRank = state.main.bestDriveGrade ? GRADE_RANK[state.main.bestDriveGrade] : 0;
  const betterGrade = GRADE_RANK[grade] > prevRank;
  const sameGradeFaster = grade === state.main.bestDriveGrade && (state.main.bestDriveSeconds === null || elapsed < state.main.bestDriveSeconds);
  const bestDriveGrade = betterGrade ? grade : state.main.bestDriveGrade ?? grade;
  const bestDriveSeconds = betterGrade || sameGradeFaster || state.main.bestDriveSeconds === null ? elapsed : state.main.bestDriveSeconds;

  return {
    ...state,
    main: {
      ...state.main,
      stage: state.main.stage === "test-drive" ? "choose" : state.main.stage,
      bestDriveGrade,
      bestDriveSeconds,
      testDrive: { active: false, startedAt: 0, nextCheckpoint: 0, hits: run.hits, damage: run.damage },
    },
  };
}

export function cancelTestDrive(state: MissionState): MissionState {
  if (!state.main.testDrive.active) return state;
  return {
    ...state,
    main: {
      ...state.main,
      testDrive: { active: false, startedAt: 0, nextCheckpoint: 0, hits: 0, damage: 0 },
    },
  };
}

export function chooseWorkshopStyle(state: MissionState, style: WorkshopStyle): MissionState {
  if (state.main.stage !== "choose" && state.main.stage !== "done") return state;
  return {
    ...state,
    main: {
      ...state.main,
      style,
      stage: "done",
    },
  };
}

// ---- Side Activity 1: Kayutangan Express (Motorbike Delivery) ----

export function startDelivery(state: MissionState, nowSec: number): MissionState {
  if (state.delivery.run?.active) return state;
  const stopIndex = state.delivery.nextStopIndex % DELIVERY_STOPS.length;
  return {
    ...state,
    delivery: {
      ...state.delivery,
      run: { active: true, stopIndex, startedAt: nowSec, hits: 0 },
    },
  };
}

export function recordDeliveryHit(state: MissionState): MissionState {
  if (!state.delivery.run?.active) return state;
  return {
    ...state,
    delivery: {
      ...state.delivery,
      run: { ...state.delivery.run, hits: state.delivery.run.hits + 1 },
    },
  };
}

export function completeDelivery(state: MissionState): { state: MissionState; cleanRide: boolean; stop: (typeof DELIVERY_STOPS)[number] } | null {
  const run = state.delivery.run;
  if (!run?.active) return null;
  const stop = DELIVERY_STOPS[run.stopIndex]!;
  const cleanRide = run.hits === 0;
  const completed = state.delivery.completed + 1;
  const clean = state.delivery.clean + (cleanRide ? 1 : 0);
  const streak = cleanRide ? state.delivery.streak + 1 : 0;
  const bestStreak = Math.max(state.delivery.bestStreak, streak);
  const nextStopIndex = (run.stopIndex + 1) % DELIVERY_STOPS.length;
  return {
    cleanRide,
    stop,
    state: {
      ...state,
      delivery: {
        completed,
        clean,
        streak,
        bestStreak,
        nextStopIndex,
        run: null,
      },
    },
  };
}

export function cancelDelivery(state: MissionState): MissionState {
  if (!state.delivery.run) return state;
  return { ...state, delivery: { ...state.delivery, run: null } };
}

// ---- Side Activity 2: Malang Lens (Landmark Photos) ----

export function recordLandmarkPhoto(
  state: MissionState,
  landmarkId: string,
  meta: { takenAt: number; gameHour: number; gameDay: number; dataUrl?: string },
): MissionState {
  if (!VALID_LANDMARKS.has(landmarkId)) return state;
  const record: PhotoRecord = {
    id: landmarkId,
    takenAt: meta.takenAt,
    gameHour: meta.gameHour,
    gameDay: meta.gameDay,
    ...(meta.dataUrl ? { dataUrl: meta.dataUrl } : {}),
  };
  return {
    ...state,
    photos: { ...state.photos, [landmarkId]: record },
  };
}

// ---- Cutscene Tracking ----

export function markFilmWatched(state: MissionState, filmId: string): MissionState {
  if (!filmId || state.watchedFilms.includes(filmId)) return state;
  return { ...state, watchedFilms: [...state.watchedFilms, filmId] };
}

// ---- Active Objective & Guidance Pin Helper ----

export interface ActiveObjective {
  title: string;
  detail: string;
  pin: { x: number; z: number; name: string } | null;
}

export function getActiveObjective(state: MissionState): ActiveObjective {
  if (state.delivery.run?.active) {
    const stop = DELIVERY_STOPS[state.delivery.run.stopIndex]!;
    return {
      title: `Express Delivery: ${stop.label}`,
      detail: state.delivery.run.hits === 0 ? `Deliver ${stop.item} — Clean Ride intact!` : `Deliver ${stop.item} (${state.delivery.run.hits} bumps)`,
      pin: { x: stop.spot.x, z: stop.spot.z, name: stop.label },
    };
  }
  const { main } = state;
  if (main.testDrive.active) {
    const cp = TEST_DRIVE_CHECKPOINTS[main.testDrive.nextCheckpoint]!;
    return {
      title: `Shakedown Test (${main.testDrive.nextCheckpoint + 1}/${TEST_DRIVE_CHECKPOINTS.length})`,
      detail: `Drive smoothly through ${cp.name} — hits: ${main.testDrive.hits}`,
      pin: { x: cp.x, z: cp.z, name: cp.name },
    };
  }
  switch (main.stage) {
    case "meet":
      return {
        title: WORKSHOP_NAME,
        detail: "Visit the shuttered family workshop on Jl. Kawi and talk to Pak Darmo [G].",
        pin: { x: WORKSHOP_MEET_SPOT.x, z: WORKSHOP_MEET_SPOT.z, name: WORKSHOP_NAME },
      };
    case "parts": {
      const left = SPARE_PARTS.filter((p) => !main.parts[p.id]);
      const next = left[0]!;
      return {
        title: `Spare Parts (${SPARE_PARTS.length - left.length}/${SPARE_PARTS.length})`,
        detail: `Collect in any order — next: ${next.name} from ${next.npcName} (${next.spot.road}).`,
        pin: { x: next.spot.x, z: next.spot.z, name: `${next.npcName} (${next.name})` },
      };
    }
    case "coffee":
      if (main.neighborStep === "fetch") {
        return {
          title: "Coffee for the Mechanics",
          detail: "Pick up Bu Ratna's hot thermos on Jl. Buring (or finish any Kedai Mampir order).",
          pin: { x: NEIGHBOR_PICKUP_SPOT.x, z: NEIGHBOR_PICKUP_SPOT.z, name: "Bu Ratna's Thermos" },
        };
      }
      if (main.neighborStep === "return") {
        return {
          title: "Coffee for the Mechanics",
          detail: `Bring the thermos back to Bu Ratna at ${WORKSHOP_NAME} (${main.thermosBumps === 0 ? "steady!" : `${main.thermosBumps} bumps`}).`,
          pin: { x: NEIGHBOR_WARUNG_SPOT.x, z: NEIGHBOR_WARUNG_SPOT.z, name: "Bu Ratna's Warung" },
        };
      }
      return {
        title: "Coffee for the Mechanics",
        detail: "Optional shop path: complete a Kedai Mampir order — OR help neighbor Bu Ratna beside the workshop (no purchase needed).",
        pin: { x: NEIGHBOR_WARUNG_SPOT.x, z: NEIGHBOR_WARUNG_SPOT.z, name: "Bu Ratna / Kedai Mampir" },
      };
    case "test-drive":
      return {
        title: "The Malang Shakedown",
        detail: `Return to ${WORKSHOP_NAME} and talk to Raka [G] to start the test drive loop.`,
        pin: { x: WORKSHOP_MEET_SPOT.x, z: WORKSHOP_MEET_SPOT.z, name: WORKSHOP_NAME },
      };
    case "choose":
      return {
        title: "Choose the Workshop's Future",
        detail: `Talk to Pak Darmo at ${WORKSHOP_NAME} [G] to pick Track, Restoration, or Street style.`,
        pin: { x: WORKSHOP_MEET_SPOT.x, z: WORKSHOP_MEET_SPOT.z, name: WORKSHOP_NAME },
      };
    case "done": {
      const photos = Object.keys(state.photos).length;
      return {
        title: `${WORKSHOP_NAME} is Open`,
        detail: `Try Express Delivery at Kedai Mampir (${state.delivery.completed} done) or Malang Lens (${photos}/${LANDMARK_PHOTOS.length} photos).`,
        pin: { x: DELIVERY_ORIGIN.x, z: DELIVERY_ORIGIN.z, name: "Kayutangan Express" },
      };
    }
  }
}

// ---- Public Summary Export (for Login / Memories / Reward Hooks) ----

export interface MissionSummary {
  version: number;
  workshopName: string;
  mainStage: MainStage;
  mainCompleted: boolean;
  partsFound: number;
  partsTotal: number;
  coffeeMethod: CoffeeMethod | null;
  bestDriveGrade: DriveGrade | null;
  bestDriveSeconds: number | null;
  workshopStyle: WorkshopStyle | null;
  deliveriesCompleted: number;
  cleanDeliveries: number;
  deliveryStreak: number;
  bestDeliveryStreak: number;
  photosTaken: number;
  photosTotal: number;
  landmarkIds: string[];
  watchedFilms: string[];
  memoryBits: number;
}

/**
 * Plain data summary of mission progress.
 * Safe to call from other modules with no React dependency.
 */
export function missionSummary(state: MissionState = loadProgress()): MissionSummary {
  const partsFound = VALID_PARTS.filter((id) => state.main.parts[id]).length;
  const landmarkIds = Object.keys(state.photos).sort();
  return {
    version: state.version,
    workshopName: WORKSHOP_NAME,
    mainStage: state.main.stage,
    mainCompleted: state.main.stage === "done",
    partsFound,
    partsTotal: SPARE_PARTS.length,
    coffeeMethod: state.main.coffeeMethod,
    bestDriveGrade: state.main.bestDriveGrade,
    bestDriveSeconds: state.main.bestDriveSeconds,
    workshopStyle: state.main.style,
    deliveriesCompleted: state.delivery.completed,
    cleanDeliveries: state.delivery.clean,
    deliveryStreak: state.delivery.streak,
    bestDeliveryStreak: state.delivery.bestStreak,
    photosTaken: landmarkIds.length,
    photosTotal: LANDMARK_PHOTOS.length,
    landmarkIds,
    watchedFilms: [...state.watchedFilms],
    memoryBits: stateToMemoryBits(state),
  };
}
