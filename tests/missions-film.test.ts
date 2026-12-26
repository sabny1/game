import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BONES, REST } from "../src/game/body.ts";
import { LOOKS } from "../src/game/crowd.ts";
import { roadDistance } from "../src/game/layout.ts";
import { pushOut } from "../src/game/ride.ts";
import { live, useWorld } from "../src/game/world.ts";
import { toObstacles } from "../src/workshop/place.ts";
import { setWorkshop, useWorkshop } from "../src/workshop/state.ts";
import { createInitialState } from "../src/missions/engine.ts";
import { bindSceneRig, sampleSceneRig } from "../src/missions/films/armature.ts";
import { cutAt, FILM_LIST, FILMS, fromFilmOrigin, subtitleAt } from "../src/missions/films/catalog.ts";
import { useFilms } from "../src/missions/films/store.ts";
import { useMissions } from "../src/missions/store.ts";

// Stub localStorage for store persistence in Node test environment
const localData = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => localData.get(k) ?? null,
  setItem: (k: string, v: string) => void localData.set(k, v),
  removeItem: (k: string) => void localData.delete(k),
});

async function parseGlbFile(relPath: string) {
  const full = path.resolve("public", relPath.replace(/^\//, ""));
  const buf = fs.readFileSync(full);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
    loader.parse(ab, "", (res) => resolve({ scene: res.scene, animations: res.animations }), reject);
  });
  return { bytes: buf.byteLength, gltf };
}

beforeEach(() => {
  localData.clear();
  live.film = null;
  live.board = null;
  useWorld.setState({
    mode: "walking",
    mapOpen: false,
    settingsOpen: false,
    away: false,
    travelling: false,
    filming: false,
  });
  useMissions.setState({ hydrated: true, state: createInitialState(), dialog: null, prompt: null, journalOpen: false });
  useFilms.setState({ active: null, subtitle: null, skipProgress: 0 });
  setWorkshop({ open: [0.42, 0], look: "before", style: null });
});

describe("M7 cutscenes: exported GLBs, armatures, foot floor-clearance & determinism", () => {
  it("loads every scene GLB (1..6) <= 300 KB with valid 16-bone armatures, camera empties, and 30/60/120 FPS determinism", async () => {
    for (const def of FILM_LIST) {
      const { bytes, gltf } = await parseGlbFile(def.glb);
      expect(bytes, `${def.id} must be <= 300 KB`).toBeLessThanOrEqual(300 * 1024);

      const roles = [...def.actors.map((a) => a.role), ...(def.player ? ["player"] : [])];
      expect(roles.length, `${def.id} max 4 rigged actors`).toBeLessThanOrEqual(4);

      const rig = bindSceneRig(gltf.scene, gltf.animations, roles, def.interactive === "choose-style");
      expect(rig.shot, `${def.id} must have camera empty 'shot'`).not.toBeNull();
      expect(rig.aim, `${def.id} must have camera empty 'aim'`).not.toBeNull();

      const places = REST.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const turns = REST.map(() => new THREE.Quaternion());
      const toesRIdx = BONES.indexOf("toesR");
      const toesLIdx = BONES.indexOf("toesL");

      for (const role of roles) {
        const bound = rig.actors.get(role);
        expect(bound, `${def.id} missing armature '${role}'`).toBeDefined();

        // Sample across the whole duration: finite bone transforms, unit quaternions, zero floor penetration
        for (let t = 0; t <= def.duration + 1e-6; t += 0.5) {
          const clamped = Math.min(t, def.duration);
          sampleSceneRig(rig, clamped, clamped);
          bound!.read(places, turns);
          for (let i = 0; i < BONES.length; i++) {
            expect(Number.isFinite(places[i]!.x)).toBe(true);
            expect(Number.isFinite(places[i]!.y)).toBe(true);
            expect(Number.isFinite(places[i]!.z)).toBe(true);
            expect(Math.abs(turns[i]!.length() - 1)).toBeLessThan(1e-3);
          }
          expect(places[toesRIdx]!.y, `${def.id} ${role} toesR floor`).toBeGreaterThanOrEqual(-0.02);
          expect(places[toesLIdx]!.y, `${def.id} ${role} toesL floor`).toBeGreaterThanOrEqual(-0.02);
        }

        // Time-based determinism: direct t=2.0 equals stepping at 30fps, 60fps, and 120fps
        const testT = Math.min(2.0, def.duration * 0.5);
        sampleSceneRig(rig, testT, testT);
        bound!.read(places, turns);
        const snapHips = places[0]!.clone();
        const snapHead = turns[3]!.clone();

        for (const fps of [30, 60, 120]) {
          let acc = 0;
          const step = 1 / fps;
          const steps = Math.round(testT * fps);
          for (let k = 0; k < steps; k++) acc += step;
          sampleSceneRig(rig, acc, acc);
          bound!.read(places, turns);
          expect(places[0]!.distanceTo(snapHips)).toBeLessThan(1e-4);
          expect(Math.abs(turns[3]!.dot(snapHead))).toBeGreaterThan(0.9999);
        }
      }

      rig.dispose();
    }
  });

  it("uses valid townsfolk models, safe off-road player end spots, valid FOVs, and min 1.8s subtitles", () => {
    const validModels = new Set(LOOKS.map((l) => l.model));
    const afterBoxes = toObstacles([1, 1]);

    for (const def of FILM_LIST) {
      for (const a of def.actors) {
        expect(validModels.has(a.who), `${def.id} invalid actor ${a.who}`).toBe(true);
      }
      if (def.player) {
        const endWorld = fromFilmOrigin(def.origin, def.player.endX, def.player.endZ);
        expect(roadDistance(endWorld.x, endWorld.z), `${def.id} player end spot off road`).toBeGreaterThan(1.0);
        if (def.origin.x === FILMS["scene-1-arrival"].origin.x) {
          expect(afterBoxes.some((b) => pushOut(endWorld, 0.3, b) !== null)).toBe(false);
        }
      }
      for (const cut of def.cuts) {
        expect(cut.fov).toBeGreaterThanOrEqual(20);
        expect(cut.fov).toBeLessThanOrEqual(55);
      }
      expect(cutAt(def, 0).start).toBe(0);
      expect(cutAt(def, def.duration).end).toBe(def.duration);
      for (const sub of def.subtitles) {
        expect(sub.end - sub.start, `${def.id} subtitle >= 1.8s`).toBeGreaterThanOrEqual(1.8);
        expect(sub.text.length).toBeLessThanOrEqual(120);
        expect(subtitleAt(def, (sub.start + sub.end) / 2)?.speaker).toBe(sub.speaker);
      }
    }
  });
});

describe("M7 cutscenes: skip parity, watched persistence, vehicle fallback & workshop state", () => {
  it("gives the exact same outcome when skipped early vs completed, and does not auto-replay after reload", () => {
    let calls = 0;
    const started = useFilms.getState().play("scene-5-reopen", {
      chosenStyle: "race",
      onComplete: () => {
        calls++;
      },
    });
    expect(started).toBe(true);
    expect(useFilms.getState().active?.id).toBe("scene-5-reopen");

    // Simulate skipping immediately via Hold-to-Skip
    useFilms.getState().finish(true);
    expect(useFilms.getState().active).toBeNull();
    expect(live.film).toBeNull();
    expect(calls).toBe(1);
    expect(useMissions.getState().state.watchedFilms).toContain("scene-5-reopen");
    // Workshop MUST be left fully open with chosen style even when skipped!
    expect(useWorkshop.getState()).toEqual({ open: [1, 1], look: "after", style: "race" });

    // Calling finish() a second time is idempotent and never double-fires onComplete
    useFilms.getState().finish(true);
    expect(calls).toBe(1);

    // Calling play() again with replay=false skips directly to onComplete without replaying
    const startedAgain = useFilms.getState().play("scene-5-reopen", {
      onComplete: () => {
        calls++;
      },
    });
    expect(startedAgain).toBe(false);
    expect(calls).toBe(2);

    // Explicit replay=true from Mission Journal works cleanly
    const replayed = useFilms.getState().play("scene-5-reopen", { replay: true });
    expect(replayed).toBe(true);
    useFilms.getState().finish(false);
    expect(useFilms.getState().active).toBeNull();
  });

  it("never locks the player when triggered while riding or driving", () => {
    useWorld.setState({ mode: "driving" });
    let done = false;
    const started = useFilms.getState().play("scene-1-arrival", {
      onComplete: () => {
        done = true;
      },
    });
    expect(started).toBe(false);
    expect(done).toBe(true);
    expect(useFilms.getState().active).toBeNull();
    expect(useMissions.getState().state.watchedFilms).toContain("scene-1-arrival");
  });

  it("supports Scene 4 interactive camera switching and confirmInteractiveStyle", () => {
    let picked: string | null = null;
    const started = useFilms.getState().play("scene-4-choose", {
      onPickStyle: (st) => {
        picked = st;
      },
    });
    expect(started).toBe(true);
    useFilms.getState().setInteractiveChoice("daily");
    expect(useFilms.getState().active?.interactiveChoice).toBe("daily");
    useFilms.getState().confirmInteractiveStyle("daily");
    expect(picked).toBe("daily");
    expect(useFilms.getState().active).toBeNull();
    expect(useMissions.getState().state.watchedFilms).toContain("scene-4-choose");
  });
});
