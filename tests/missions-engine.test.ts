import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS } from "../src/chain/kedai.ts";
import type { Memory } from "../src/chain/memori.ts";
import { keySigner } from "../src/chain/signer.ts";
import { contains, planTown, roadDistance } from "../src/game/layout.ts";
import { inPark } from "../src/game/parks.ts";
import {
  cancelDelivery,
  cancelTestDrive,
  chooseWorkshopStyle,
  collectPart,
  completeDelivery,
  completePartSubstep,
  createInitialState,
  deliverThermos,
  getActiveObjective,
  gradeTestDrive,
  LANDMARK_BIT_BASE,
  loadProgress,
  markFilmWatched,
  meetWorkshop,
  mergeMemoryBits,
  MISSION_BITS,
  missionSummary,
  newMemoryBits,
  parseSave,
  passTestDriveCheckpoint,
  pickupThermos,
  recordDeliveryHit,
  recordDriveHit,
  recordLandmarkPhoto,
  recordThermosBump,
  resetProgress,
  SAVE_VERSION,
  saveProgress,
  startDelivery,
  startNeighborErrand,
  startTestDrive,
  stateToMemoryBits,
  STORAGE_KEY,
  syncCoffeeOrder,
  type StorageLike,
} from "../src/missions/engine.ts";
import { pushOut } from "../src/game/ride.ts";
import { toObstacles } from "../src/workshop/place.ts";
import { fromWorkshop, WORKSHOP_SPOTS, workshopObstacles } from "../src/missions/bengkel.ts";
import { evaluatePhotoFrame } from "../src/missions/photo.ts";
import {
  DELIVERY_ORIGIN,
  DELIVERY_STOPS,
  LANDMARK_PHOTOS,
  NEIGHBOR_PICKUP_SPOT,
  PHOTO_GUIDE_SPOT,
  SPARE_PARTS,
  TEST_DRIVE_CHECKPOINTS,
  WORKSHOP_SITE,
} from "../src/missions/quests.ts";

// Mock on-chain memory contract so tests never touch the network (matches tests/memory.test.ts).
const chain = { memory: null as Memory | null, saves: [] as Memory[] };
vi.mock("../src/config/memori.ts", () => ({
  memoriDeployment: { contractId: "C" },
  memori: {
    memoryOf: async () => chain.memory,
    tokenOf: async () => (chain.memory ? 7 : null),
    save: async (_: unknown, memory: Memory) => {
      chain.memory = structuredClone(memory);
      chain.saves.push(chain.memory);
      return { hash: "h", value: 7 };
    },
  },
}));

const localData = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => localData.get(k) ?? null,
  setItem: (k: string, v: string) => void localData.set(k, v),
  removeItem: (k: string) => void localData.delete(k),
});

function memoryStorage(quotaBytes = Infinity): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > quotaBytes) throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

beforeEach(() => {
  localData.clear();
  chain.memory = null;
  chain.saves = [];
});

describe("mission engine: main questline without shopping", () => {
  it("completes Bengkel Kolektif from empty save to permanent world change via neighbor path", () => {
    const store = memoryStorage();
    let s = loadProgress(store, STORAGE_KEY);
    expect(s.main.stage).toBe("meet");

    // 1. Meet Pak Darmo
    s = meetWorkshop(s);
    expect(s.main.stage).toBe("parts");
    saveProgress(s, store, STORAGE_KEY);
    expect(loadProgress(store, STORAGE_KEY).main.stage).toBe("parts");

    // 2. Collect 3 parts in arbitrary order (harness -> manifold -> coilovers), verify idempotency
    s = completePartSubstep(s, "harness");
    expect(s.main.partSubsteps.harness).toBe(true);
    s = collectPart(s, "harness");
    expect(s.main.stage).toBe("parts");
    expect(collectPart(s, "harness")).toBe(s);

    s = collectPart(s, "manifold", "reopen");
    expect(s.main.partChoices.manifold).toBe("reopen");
    expect(s.main.stage).toBe("parts");

    saveProgress(s, store, STORAGE_KEY);
    s = loadProgress(store, STORAGE_KEY);
    expect(missionSummary(s).partsFound).toBe(2);

    s = collectPart(s, "coilovers", "local");
    expect(s.main.stage).toBe("coffee");
    expect(missionSummary(s).partsFound).toBe(3);

    // 3. Coffee via neighbor Bu Ratna (no shopping required)
    s = startNeighborErrand(s);
    expect(s.main.neighborStep).toBe("fetch");
    saveProgress(s, store, STORAGE_KEY);
    s = loadProgress(store, STORAGE_KEY);
    expect(s.main.neighborStep).toBe("fetch");

    s = pickupThermos(s);
    s = recordThermosBump(s);
    expect(s.main.neighborStep).toBe("return");
    expect(s.main.thermosBumps).toBe(1);

    s = deliverThermos(s);
    expect(s.main.stage).toBe("test-drive");
    expect(s.main.coffeeMethod).toBe("neighbor");

    // 4. Test drive loop (smooth run -> Grade S)
    s = startTestDrive(s, 100);
    expect(s.main.testDrive.active).toBe(true);
    expect(passTestDriveCheckpoint(s, 2, 110)).toBe(s);

    for (let i = 0; i < TEST_DRIVE_CHECKPOINTS.length; i++) {
      s = passTestDriveCheckpoint(s, i, 100 + (i + 1) * 30);
    }
    expect(s.main.stage).toBe("choose");
    expect(s.main.bestDriveGrade).toBe("S");
    expect(s.main.bestDriveSeconds).toBe(TEST_DRIVE_CHECKPOINTS.length * 30);

    saveProgress(s, store, STORAGE_KEY);
    s = loadProgress(store, STORAGE_KEY);
    expect(s.main.stage).toBe("choose");

    // 5. Choose workshop style -> world permanently changed
    s = chooseWorkshopStyle(s, "restore");
    expect(s.main.stage).toBe("done");
    expect(s.main.style).toBe("restore");
    saveProgress(s, store, STORAGE_KEY);

    const reloaded = loadProgress(store, STORAGE_KEY);
    expect(reloaded.main.stage).toBe("done");
    expect(reloaded.main.style).toBe("restore");

    const sum = missionSummary(reloaded);
    expect(sum.mainCompleted).toBe(true);
    expect(sum.workshopStyle).toBe("restore");
    expect(sum.coffeeMethod).toBe("neighbor");
    expect(() => JSON.stringify(sum)).not.toThrow();
  });

  it("completes coffee step immediately when a Kedai Mampir order is Completed", () => {
    let s = meetWorkshop(createInitialState());
    s = collectPart(collectPart(collectPart(s, "manifold"), "coilovers"), "harness");
    expect(s.main.stage).toBe("coffee");

    for (const status of [STATUS.Placed, STATUS.Accepted, STATUS.Ready, STATUS.Rejected, STATUS.Refunded, STATUS.NoShow, null]) {
      expect(syncCoffeeOrder(s, status).main.stage).toBe("coffee");
    }

    const done = syncCoffeeOrder(s, STATUS.Completed);
    expect(done.main.stage).toBe("test-drive");
    expect(done.main.coffeeMethod).toBe("kedai");
  });

  it("grades test drive fairly on time & damage and allows safe cancel / replay", () => {
    expect(gradeTestDrive(150, 0)).toBe("S");
    expect(gradeTestDrive(260, 0.4)).toBe("A");
    expect(gradeTestDrive(360, 1.2)).toBe("B");
    expect(gradeTestDrive(500, 2.5)).toBe("C");

    let s = syncCoffeeOrder(
      collectPart(collectPart(collectPart(meetWorkshop(createInitialState()), "manifold"), "coilovers"), "harness"),
      STATUS.Completed,
    );
    s = startTestDrive(s, 10);
    s = recordDriveHit(s, 0.8);
    s = cancelTestDrive(s);
    expect(s.main.testDrive.active).toBe(false);
    expect(s.main.stage).toBe("test-drive");

    s = startTestDrive(s, 10);
    s = recordDriveHit(s, 0.6);
    s = recordDriveHit(s, 0.5);
    for (let i = 0; i < TEST_DRIVE_CHECKPOINTS.length; i++) s = passTestDriveCheckpoint(s, i, 200);
    expect(s.main.bestDriveGrade).toBe("B");

    s = startTestDrive(s, 300);
    for (let i = 0; i < TEST_DRIVE_CHECKPOINTS.length; i++) s = passTestDriveCheckpoint(s, i, 450);
    expect(s.main.bestDriveGrade).toBe("S");
  });

  it("supports all three distinct workshop styles", () => {
    let base = syncCoffeeOrder(
      collectPart(collectPart(collectPart(meetWorkshop(createInitialState()), "manifold"), "coilovers"), "harness"),
      STATUS.Completed,
    );
    base = startTestDrive(base, 0);
    for (let i = 0; i < TEST_DRIVE_CHECKPOINTS.length; i++) base = passTestDriveCheckpoint(base, i, 120);

    for (const style of ["race", "restore", "daily"] as const) {
      const done = chooseWorkshopStyle(base, style);
      expect(done.main.style).toBe(style);
      expect(done.main.stage).toBe("done");
    }
  });
});

describe("mission engine: Memory NFT bitmask (0..18) & accountSlot isolation", () => {
  it("maps every milestone to the agreed bitmask 0..18 and merges additively", () => {
    let s = createInitialState();
    expect(stateToMemoryBits(s)).toBe(0);

    const s1 = meetWorkshop(s);
    expect(newMemoryBits(s, s1)).toEqual([0]);

    const s2 = collectPart(s1, "coilovers");
    expect(newMemoryBits(s1, s2)).toEqual([2]);

    // Multi-device conflict: if both bits 7 (restore) and 8 (daily) are set, lowest bit (7 = restore) wins
    const restored = mergeMemoryBits(createInitialState(), (1 << 7) | (1 << 8) | (1 << 9) | (1 << (LANDMARK_BIT_BASE + 4)));
    expect(restored.main.stage).toBe("done");
    expect(restored.main.style).toBe("restore");
    expect(restored.main.parts).toEqual({ manifold: true, coilovers: true, harness: true });
    expect(restored.delivery.completed).toBe(1);
    expect(Object.keys(restored.photos)).toEqual(["church"]);

    // Strictly additive: merging 0 or lower bits never reduces existing local progress or strips dataUrl
    const withPhoto = recordLandmarkPhoto(restored, "church", {
      takenAt: 5000,
      gameHour: 19,
      gameDay: 6,
      dataUrl: "data:image/jpeg;base64,KEEPME",
    });
    const afterMerge = mergeMemoryBits(withPhoto, (1 << 0) | (1 << (LANDMARK_BIT_BASE + 4)));
    expect(afterMerge.main.stage).toBe("done");
    expect(afterMerge.photos.church?.dataUrl).toBe("data:image/jpeg;base64,KEEPME");
  });

  it("round-trips mergeMemoryBits(initial, stateToMemoryBits(state)) to the exact same stage at every step", () => {
    const step0 = createInitialState();
    const step1 = meetWorkshop(step0);
    const step2a = collectPart(step1, "manifold");
    const step2b = collectPart(step2a, "harness");
    const step3 = collectPart(step2b, "coilovers");
    const step4 = syncCoffeeOrder(step3, STATUS.Completed);
    let step5 = startTestDrive(step4, 0);
    for (let i = 0; i < TEST_DRIVE_CHECKPOINTS.length; i++) step5 = passTestDriveCheckpoint(step5, i, 120);
    const step6Race = chooseWorkshopStyle(step5, "race");
    const step6Restore = chooseWorkshopStyle(step5, "restore");
    const step6Daily = chooseWorkshopStyle(step5, "daily");

    for (const s of [step0, step1, step2a, step2b, step3, step4, step5, step6Race, step6Restore, step6Daily]) {
      const rebuilt = mergeMemoryBits(createInitialState(), stateToMemoryBits(s));
      expect(rebuilt.main.stage).toBe(s.main.stage);
      expect(rebuilt.main.parts).toEqual(s.main.parts);
      expect(rebuilt.main.style).toBe(s.main.style);
    }
  });

  it("isolates localStorage per account via accountSlot and syncs with useMemory reactively", async () => {
    const { enter } = await import("../src/account/account.ts");
    const { useMemory } = await import("../src/memory/memory.ts");
    const { startMissionSync, useMissions } = await import("../src/missions/store.ts");

    useMemory.setState({ loaded: true, missions: 0, places: 0 });
    const k1 = Keypair.random();
    const k2 = Keypair.random();

    // Sign in as Google account 1
    enter("google", keySigner(k1));
    const stop = startMissionSync();

    useMissions.getState().meet();
    useMissions.getState().takePart("manifold");
    expect(useMemory.getState().missions & (1 << MISSION_BITS.meet)).not.toBe(0);
    expect(useMemory.getState().missions & (1 << MISSION_BITS.manifold)).not.toBe(0);
    expect(localData.has(`${STORAGE_KEY}.${k1.publicKey()}`)).toBe(true);
    expect(localData.has(STORAGE_KEY)).toBe(false);

    // On-chain memory arrives later with bit 8 (daily) -> workshop immediately becomes done
    useMemory.setState({ missions: useMemory.getState().missions | (1 << MISSION_BITS.styleDaily) });
    expect(useMissions.getState().state.main.stage).toBe("done");
    expect(useMissions.getState().state.main.style).toBe("daily");

    // Switching to another account does NOT leak account 1's local progress or write it to account 2's slot
    useMemory.setState({ missions: 0 });
    enter("google", keySigner(k2));
    expect(useMissions.getState().state.main.stage).toBe("meet");
    expect(localData.has(`${STORAGE_KEY}.${k2.publicKey()}`)).toBe(false);
    // Account 1's saved slot remains intact
    expect(loadProgress(localStorage, `${STORAGE_KEY}.${k1.publicKey()}`).main.stage).toBe("done");
    stop();
  });

  it("applies an already-Completed Kedai Mampir order right after hydrate()", async () => {
    const { enter } = await import("../src/account/account.ts");
    const { useMemory } = await import("../src/memory/memory.ts");
    const { useShop } = await import("../src/shop/store.ts");
    const { startMissionSync, useMissions } = await import("../src/missions/store.ts");

    const k = Keypair.random();
    // Pre-populate local progress at "coffee" stage for this account
    let atCoffee = meetWorkshop(createInitialState());
    atCoffee = collectPart(collectPart(collectPart(atCoffee, "manifold"), "coilovers"), "harness");
    saveProgress(atCoffee, localStorage, `${STORAGE_KEY}.${k.publicKey()}`);

    // Shop order is already Completed BEFORE player signs in and hydrates
    useMemory.setState({ loaded: true, missions: 0, places: 0 });
    useShop.setState({
      order: { shop: 1, number: 1, buyer: k.publicKey(), lines: [], total: 1n, status: STATUS.Completed, placed_at: 0n, deadline: 0n },
    });

    const stop = startMissionSync();
    enter("google", keySigner(k));

    expect(useMissions.getState().state.main.stage).toBe("test-drive");
    expect(useMissions.getState().state.main.coffeeMethod).toBe("kedai");
    expect(useMemory.getState().missions & (1 << MISSION_BITS.coffee)).not.toBe(0);
    useShop.setState({ order: null });
    stop();
  });
});

describe("mission engine: side activities & cutscenes", () => {
  it("rotates delivery destinations and tracks clean-ride streaks", () => {
    let s = createInitialState();
    s = startDelivery(s, 10);
    expect(s.delivery.run?.stopIndex).toBe(0);
    const first = completeDelivery(s)!;
    expect(first.cleanRide).toBe(true);
    s = first.state;
    expect(s.delivery.completed).toBe(1);
    expect(s.delivery.clean).toBe(1);
    expect(s.delivery.streak).toBe(1);
    expect(s.delivery.nextStopIndex).toBe(1);

    s = startDelivery(s, 50);
    expect(s.delivery.run?.stopIndex).toBe(1);
    s = recordDeliveryHit(s);
    const second = completeDelivery(s)!;
    expect(second.cleanRide).toBe(false);
    s = second.state;
    expect(s.delivery.completed).toBe(2);
    expect(s.delivery.clean).toBe(1);
    expect(s.delivery.streak).toBe(0);
    expect(s.delivery.bestStreak).toBe(1);

    s = cancelDelivery(startDelivery(s, 90));
    expect(s.delivery.run).toBeNull();
  });

  it("cycles through all 6 rotating delivery stops and emits memory bit 9 on first delivery", async () => {
    const { enter } = await import("../src/account/account.ts");
    const { useMemory } = await import("../src/memory/memory.ts");
    const { startMissionSync, useMissions } = await import("../src/missions/store.ts");
    const { LOOKS } = await import("../src/game/crowd.ts");

    const validModels = new Set(LOOKS.map((l) => l.model));
    for (const stop of DELIVERY_STOPS) {
      expect(validModels.has(stop.npcModel)).toBe(true);
    }

    useMemory.setState({ loaded: true, missions: 0, places: 0 });
    const k = Keypair.random();
    enter("google", keySigner(k));
    const stopSync = startMissionSync();

    const visited: number[] = [];
    for (let i = 0; i < DELIVERY_STOPS.length + 1; i++) {
      useMissions.getState().beginDelivery(i * 60);
      visited.push(useMissions.getState().state.delivery.run!.stopIndex);
      const res = useMissions.getState().finishDelivery();
      expect(res?.cleanRide).toBe(true);
    }
    expect(visited).toEqual([0, 1, 2, 3, 4, 5, 0]);
    expect(useMemory.getState().missions & (1 << MISSION_BITS.firstDelivery)).not.toBe(0);
    expect(useMissions.getState().state.delivery.completed).toBe(DELIVERY_STOPS.length + 1);
    stopSync();
  });

  it("records 9 unique landmark photos (no museum) and watched films", () => {
    expect(LANDMARK_PHOTOS.length).toBe(9);
    expect(LANDMARK_PHOTOS.some((l) => /museum/i.test(l.id) || /museum/i.test(l.title))).toBe(false);

    let s = createInitialState();
    s = recordLandmarkPhoto(s, "tugu", { takenAt: 1000, gameHour: 17.5, gameDay: 6, dataUrl: "data:image/jpeg;base64,AAA" });
    s = recordLandmarkPhoto(s, "not-a-real-landmark", { takenAt: 1001, gameHour: 17.5, gameDay: 6 });
    s = markFilmWatched(s, "scene-1-arrival");
    s = markFilmWatched(s, "scene-1-arrival");

    const sum = missionSummary(s);
    expect(sum.photosTaken).toBe(1);
    expect(sum.landmarkIds).toEqual(["tugu"]);
    expect(sum.watchedFilms).toEqual(["scene-1-arrival"]);
  });

  it("frames landmarks accurately (ready, almost, too-close, retake, priority) and emits NFT bits 10..18", async () => {
    const tugu = LANDMARK_PHOTOS.find((l) => l.id === "tugu")!;
    // Ready shot from 50m south looking north toward Tugu
    const ready = evaluatePhotoFrame(tugu.x, tugu.z + 50, 0, -1, {});
    expect(ready?.landmark.id).toBe("tugu");
    expect(ready?.quality).toBe("ready");
    expect(ready?.alreadyCaptured).toBe(false);

    // Facing away -> null
    expect(evaluatePhotoFrame(tugu.x, tugu.z + 50, 0, 1, {})).toBeNull();
    // Looking straight down -> null
    expect(evaluatePhotoFrame(tugu.x, tugu.z + 50, 0.05, 0.05, {})).toBeNull();

    // Slightly off-center (dot ~ 0.6) -> "almost" hint for unphotographed landmark
    const almost = evaluatePhotoFrame(tugu.x, tugu.z + 50, 0.8, -0.6, {});
    expect(almost?.landmark.id).toBe("tugu");
    expect(almost?.quality).toBe("almost");

    // Too close (< minDist) looking at Tugu -> "too-close" hint
    const tooClose = evaluatePhotoFrame(tugu.x, tugu.z + 10, 0, -1, {});
    expect(tooClose?.landmark.id).toBe("tugu");
    expect(tooClose?.quality).toBe("too-close");

    // Once photographed, framing cleanly allows retake (alreadyCaptured: true), while off-center hints stop spamming
    const capturedMap = { tugu: { id: "tugu", takenAt: 1, gameHour: 17, gameDay: 6 } };
    const retake = evaluatePhotoFrame(tugu.x, tugu.z + 50, 0, -1, capturedMap);
    expect(retake?.landmark.id).toBe("tugu");
    expect(retake?.quality).toBe("ready");
    expect(retake?.alreadyCaptured).toBe(true);
    expect(evaluatePhotoFrame(tugu.x, tugu.z + 50, 0.8, -0.6, capturedMap)).toBeNull();

    // Capturing all 9 landmarks emits bits 10..18 cleanly
    const { enter } = await import("../src/account/account.ts");
    const { useMemory } = await import("../src/memory/memory.ts");
    const { startMissionSync, useMissions } = await import("../src/missions/store.ts");
    useMemory.setState({ loaded: true, missions: 0, places: 0 });
    enter("google", keySigner(Keypair.random()));
    const stopSync = startMissionSync();
    for (const lm of LANDMARK_PHOTOS) {
      useMissions.getState().savePhoto(lm.id, { takenAt: 2000, gameHour: 17.5, gameDay: 6 });
    }
    const bits = useMemory.getState().missions;
    for (let i = 0; i < LANDMARK_PHOTOS.length; i++) {
      expect(bits & (1 << (LANDMARK_BIT_BASE + i))).not.toBe(0);
    }
    expect(missionSummary(useMissions.getState().state).photosTaken).toBe(9);
    stopSync();
  });
});

describe("mission engine: persistence, corruption & quota safety", () => {
  it("recovers safely from corrupt JSON, wrong version, invalid types, and reset", () => {
    const store = memoryStorage();
    for (const bad of ["{not json", "null", "[]", JSON.stringify({ version: 999, main: { stage: "done" } }), JSON.stringify({ version: SAVE_VERSION, main: { stage: "done", style: "invalid" } })]) {
      store.setItem(STORAGE_KEY, bad);
      const loaded = loadProgress(store, STORAGE_KEY);
      expect(loaded.version).toBe(SAVE_VERSION);
      expect(["meet", "choose"]).toContain(loaded.main.stage);
    }

    const degraded = parseSave({ version: SAVE_VERSION, main: { stage: "done", style: null } });
    expect(degraded.main.stage).toBe("choose");

    saveProgress(meetWorkshop(createInitialState()), store, STORAGE_KEY);
    const fresh = resetProgress(store, STORAGE_KEY);
    expect(fresh.main.stage).toBe("meet");
    expect(store.getItem(STORAGE_KEY)).toBeNull();
  });

  it("falls back to stripping photo dataUrls when storage quota is tight", () => {
    const smallStore = memoryStorage(1200);
    let s = meetWorkshop(createInitialState());
    s = recordLandmarkPhoto(s, "tugu", {
      takenAt: 1000,
      gameHour: 18,
      gameDay: 6,
      dataUrl: `data:image/jpeg;base64,${"A".repeat(2000)}`,
    });
    expect(saveProgress(s, smallStore, STORAGE_KEY)).toBe(true);
    const loaded = loadProgress(smallStore, STORAGE_KEY);
    expect(loaded.main.stage).toBe("parts");
    expect(loaded.photos.tugu?.id).toBe("tugu");
    expect(loaded.photos.tugu?.dataUrl).toBeUndefined();
  });

  it("always returns a valid active objective", () => {
    const s0 = createInitialState();
    expect(getActiveObjective(s0).pin).not.toBeNull();
    const s1 = startDelivery(s0, 0);
    expect(getActiveObjective(s1).title).toContain("Express Delivery");
  });
});

describe("mission map coordinates: valid on Malang layout", () => {
  const town = planTown();

  it("places workshop on its reserved open lot off the road", () => {
    expect(roadDistance(WORKSHOP_SITE.x, WORKSHOP_SITE.z)).toBeGreaterThan(2.0);
    expect(inPark(WORKSHOP_SITE.x, WORKSHOP_SITE.z, 2.0)).toBe(false);
    // City layout reserves WORKSHOP_PLOT in town.houses[0..special-1]; ensure no city building overlaps it
    const otherHouses = town.houses.slice(town.special);
    expect(otherHouses.some((h) => contains(h, WORKSHOP_SITE.x, WORKSHOP_SITE.z))).toBe(false);
  });

  it("places all spare parts, neighbor pickup, and delivery spots on reachable clear sidewalks", () => {
    for (const p of SPARE_PARTS) {
      expect(roadDistance(p.spot.x, p.spot.z)).toBeGreaterThan(1.0);
      expect(town.solid(p.spot.x, p.spot.z, 1.0)).toBe(false);
      expect(inPark(p.spot.x, p.spot.z, 1.0)).toBe(false);
    }
    expect(roadDistance(NEIGHBOR_PICKUP_SPOT.x, NEIGHBOR_PICKUP_SPOT.z)).toBeGreaterThan(1.0);
    expect(town.solid(NEIGHBOR_PICKUP_SPOT.x, NEIGHBOR_PICKUP_SPOT.z, 1.0)).toBe(false);
    expect(town.solid(DELIVERY_ORIGIN.x, DELIVERY_ORIGIN.z, 0.8)).toBe(false);
    expect(roadDistance(PHOTO_GUIDE_SPOT.x, PHOTO_GUIDE_SPOT.z)).toBeGreaterThan(0.5);
    expect(town.solid(PHOTO_GUIDE_SPOT.x, PHOTO_GUIDE_SPOT.z, 0.8)).toBe(false);
    for (const d of DELIVERY_STOPS) {
      expect(roadDistance(d.spot.x, d.spot.z)).toBeGreaterThan(1.0);
      expect(town.solid(d.spot.x, d.spot.z, 1.0)).toBe(false);
    }
  });

  it("places every test-drive checkpoint on main road asphalt", () => {
    for (const cp of TEST_DRIVE_CHECKPOINTS) {
      expect(roadDistance(cp.x, cp.z)).toBeLessThan(-1.5);
    }
  });

  it("keeps workshop walls solid while allowing walking through both 3.3m rolling doors when open", () => {
    const openWalls = workshopObstacles(false);
    const closedWalls = workshopObstacles(true);
    expect(closedWalls.length).toBeGreaterThan(openWalls.length);

    // Center of Bay A (-3.35, -0.1) and Bay B (0.45, -0.1) must not collide when doors are open
    for (const lx of [-3.35, 0.45]) {
      const doorway = fromWorkshop(lx, -0.1);
      expect(openWalls.some((w) => pushOut(doorway, 0.35, w) !== null)).toBe(false);
    }
    // Back wall center (0, -8.85) must block walking through
    const backWall = fromWorkshop(0, -8.85);
    expect(openWalls.some((w) => pushOut(backWall, 0.35, w) !== null)).toBe(true);

    // Project car sits in the yard, well off the road and clear of tree (-1.8, 7.1) & lamp (5.2, 7.1)
    expect(roadDistance(WORKSHOP_SPOTS.projectCar.x, WORKSHOP_SPOTS.projectCar.z)).toBeGreaterThan(1.5);
    const tree = fromWorkshop(-1.8, 7.1);
    const lamp = fromWorkshop(5.2, 7.1);
    expect(Math.hypot(WORKSHOP_SPOTS.projectCar.x - tree.x, WORKSHOP_SPOTS.projectCar.z - tree.z)).toBeGreaterThan(3.5);
    expect(Math.hypot(WORKSHOP_SPOTS.projectCar.x - lamp.x, WORKSHOP_SPOTS.projectCar.z - lamp.z)).toBeGreaterThan(4.0);

    // Every mission NPC spot at the workshop must be clear of the real Workshop.tsx obstacles
    const beforeBoxes = toObstacles([0.42, 0]);
    const afterBoxes = toObstacles([1, 1]);
    for (const spot of [WORKSHOP_SPOTS.ownerBefore, WORKSHOP_SPOTS.mechanicBefore, WORKSHOP_SPOTS.neighbor]) {
      expect(beforeBoxes.some((b) => pushOut(spot, 0.3, b) !== null)).toBe(false);
    }
    for (const spot of [WORKSHOP_SPOTS.ownerAfter, WORKSHOP_SPOTS.mechanicAfter, WORKSHOP_SPOTS.neighbor]) {
      expect(afterBoxes.some((b) => pushOut(spot, 0.3, b) !== null)).toBe(false);
    }
  });
});
