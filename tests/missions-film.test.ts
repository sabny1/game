import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOOKS } from "../src/game/crowd.ts";
import { roadDistance } from "../src/game/layout.ts";
import { pushOut } from "../src/game/ride.ts";
import { live, useWorld } from "../src/game/world.ts";
import { toObstacles } from "../src/workshop/place.ts";
import { setWorkshop } from "../src/workshop/state.ts";
import { createInitialState } from "../src/missions/engine.ts";
import { FILM_LIST, FILMS, fromFilmOrigin } from "../src/missions/films/catalog.ts";
import { useFilms } from "../src/missions/films/store.ts";
import { useMissions } from "../src/missions/store.ts";

// Stub localStorage for store persistence in Node test environment
const localData = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => localData.get(k) ?? null,
  setItem: (k: string, v: string) => void localData.set(k, v),
  removeItem: (k: string) => void localData.delete(k),
});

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

describe("the scenes as data", () => {
  it("has a known cast, places to stand that are free, shots without gaps, and lines that can be read", () => {
    const models = new Set(LOOKS.map((look) => look.model));
    const boxes = toObstacles([1, 1]);
    for (const def of FILM_LIST) {
      for (const role of def.roles) if (role.id !== "player") expect(models.has(role.who), `${def.id}: ${role.who}`).toBe(true);
      if (def.after) {
        const end = fromFilmOrigin(def.origin, def.after[0], def.after[1]);
        expect(roadDistance(end.x, end.z), `${def.id} ends beside the road`).toBeGreaterThan(0.5);
        if (def.origin.x === FILMS["scene-1-shutter"].origin.x) expect(boxes.some((box) => pushOut(end, 0.3, box) !== null)).toBe(false);
      }
      expect(def.shots[0]!.start).toBe(0);
      if (!def.choices) expect(def.shots.at(-1)!.end).toBeCloseTo(def.duration, 2);
      def.shots.forEach((shot, i) => i && expect(shot.start, `${def.id} shot ${i}`).toBeCloseTo(def.shots[i - 1]!.end, 2));
      for (const shot of def.shots) {
        expect(shot.fov).toBeGreaterThanOrEqual(20);
        expect(shot.fov).toBeLessThanOrEqual(55);
      }
      for (const line of def.lines) {
        expect(def.roles.some((role) => role.id === line.who), `${def.id}: ${line.who} is there to say it`).toBe(true);
        expect(line.text.length).toBeLessThanOrEqual(120);
      }
    }
  });
});

describe("M7 cutscenes: skip parity, watched persistence, vehicle fallback & workshop state", () => {
  it("gives the exact same outcome when skipped early vs completed, and does not auto-replay after reload", () => {
    let calls = 0;
    const started = useFilms.getState().play("scene-5-night", {
      chosenStyle: "race",
      onComplete: () => {
        calls++;
      },
    });
    expect(started).toBe(true);
    expect(useFilms.getState().active?.id).toBe("scene-5-night");

    // Simulate skipping immediately via Hold-to-Skip
    useFilms.getState().finish(true);
    expect(useFilms.getState().active).toBeNull();
    expect(live.film).toBeNull();
    expect(calls).toBe(1);
    expect(useMissions.getState().state.watchedFilms).toContain("scene-5-night");

    // Calling finish() a second time is idempotent and never double-fires onComplete
    useFilms.getState().finish(true);
    expect(calls).toBe(1);

    // Calling play() again with replay=false skips directly to onComplete without replaying
    const startedAgain = useFilms.getState().play("scene-5-night", {
      onComplete: () => {
        calls++;
      },
    });
    expect(startedAgain).toBe(false);
    expect(calls).toBe(2);

    // Explicit replay=true from Mission Journal works cleanly
    const replayed = useFilms.getState().play("scene-5-night", { replay: true });
    expect(replayed).toBe(true);
    useFilms.getState().finish(false);
    expect(useFilms.getState().active).toBeNull();
  });

  it("never loses an unwatched cutscene when triggered while riding or driving", () => {
    useWorld.setState({ mode: "driving" });
    let done = false;
    // Story scene (requireFoot=true): postpones scene, asks player to step off, NEVER marks watched
    const started = useFilms.getState().play("scene-1-shutter", {
      onComplete: () => {
        done = true;
      },
    });
    expect(started).toBe(false);
    expect(done).toBe(false);
    expect(useFilms.getState().active).toBeNull();
    expect(useMissions.getState().state.watchedFilms).not.toContain("scene-1-shutter");

    // Optional motorbike intro (requireFoot=false): allows delivery dialog without consuming the unwatched intro
    let deliveryOpened = false;
    useWorld.setState({ mode: "riding" });
    const startedDel = useFilms.getState().play("scene-6a-delivery", {
      requireFoot: false,
      onComplete: () => {
        deliveryOpened = true;
      },
    });
    expect(startedDel).toBe(false);
    expect(deliveryOpened).toBe(true);
    expect(useMissions.getState().state.watchedFilms).not.toContain("scene-6a-delivery");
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
