// Bodies in scenes: feet that stand still, joints that stay whole, and nothing that jerks.
import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { BONES, REST } from "../src/game/body.ts";
import { type Act, createActor, type Cue, eyesOf, type Role, stepActor } from "../src/missions/films/acting.ts";
import { clearOf, graspAt, rollAt } from "../src/missions/cover.ts";
import { FILMS, OLD_CAR } from "../src/missions/films/catalog.ts";
import { createStage, stepStage } from "../src/missions/films/stage.ts";
import { boneOf, fingersOf, wristOf } from "../src/missions/films/acting.ts";
import { chooseVoice, speakerOf, wordsOf } from "../src/missions/films/voice.ts";

const B = Object.fromEntries(BONES.map((name, i) => [name, i])) as Record<(typeof BONES)[number], number>;
const ACTS: Act[] = ["explain", "offer", "point", "shrug", "hips", "crossed", "chin", "wave", "beckon", "cheer", "clap", "brow", "heart", "phone", "camera", "carry", "heave", "touch", "raise", "flag", "laugh", "guide", "nod", "no", "bow", "lean", "palms", "rub", "hold", "one"];

function play(role: Partial<Role>, seconds: number, each: (actor: ReturnType<typeof createActor>, t: number, dt: number) => void, fps = 60) {
  const actor = createActor({ id: "a", who: "raka", colour: "#fff", start: [0, 0, 0], ...role }, 0);
  const there = new Vector3(0.1, 1.1, -0.45);
  const { words, seconds: long } = wordsOf("Forty years this door behaved, and tonight it wants an audience!");
  const dt = 1 / fps;
  for (let i = 0; i < seconds * fps; i++) {
    const t = i * dt;
    const part = (t % long) / long;
    const stress = words.reduce((most, { at, weight }) => (at <= part && at > part - dt / long ? Math.max(most, weight) : most), 0);
    const next = words.find(({ at, weight }) => at > part && weight > 0.3);
    const cue: Cue = { time: t, talker: "a", stress, ahead: next ? { in: (next.at - part) * long, weight: next.weight } : null, strain: 0.5 + 0.5 * Math.sin(t * 5), find: () => there };
    stepActor(actor, cue, dt);
    each(actor, t, dt);
  }
}

describe("acting", () => {
  it("keeps every bone whole and in reach through every move", () => {
    for (const what of ACTS) {
      play({ does: [{ t: 0.5, end: 2.5, what, at: "b" }] }, 3.5, (actor) => {
        for (let i = 0; i < BONES.length; i++) {
          expect(Number.isFinite(actor.places[i]!.lengthSq()), what).toBe(true);
          expect(Math.abs(actor.turns[i]!.length() - 1), what).toBeLessThan(1e-3);
        }
        for (const [a, b] of [["upperArmR", "foreArmR"], ["upperArmL", "foreArmL"], ["thighR", "shinR"], ["thighL", "shinL"], ["shinR", "footR"], ["shinL", "footL"]] as const) {
          const rest = new Vector3(...REST[B[a]]!).distanceTo(new Vector3(...REST[B[b]]!));
          expect(Math.abs(actor.places[B[a]]!.distanceTo(actor.places[B[b]]!) - rest), `${what} ${a}`).toBeLessThan(0.025);
        }
        expect(eyesOf(actor).y, what).toBeGreaterThan(1.1);
      });
    }
  });

  it("never jerks: no joint leaps from one picture to the next", () => {
    const worst: Record<string, number> = {};
    for (const what of ACTS) {
      const last = REST.map(() => new Quaternion());
      play({ does: [{ t: 0.5, end: 2.5, what, at: "b" }] }, 4, (actor, t, dt) => {
        for (let i = 0; i < BONES.length; i++) {
          if (t > 0.2) worst[what] = Math.max(worst[what] ?? 0, last[i]!.angleTo(actor.turns[i]!) / dt);
          last[i]!.copy(actor.turns[i]!);
        }
      });
    }
    // Radians per second. A quick human arm gets to about 15.
    for (const [what, fast] of Object.entries(worst)) expect(fast, `${what} ${JSON.stringify(worst)}`).toBeLessThan(16);
  });

  it("rolls up the cover hand over hand: on the cloth when it holds, and never with a jerk", () => {
    const def = FILMS["scene-1-shutter"];
    const { from, until } = def.tarp!;
    const stage = createStage(def);
    // About the height of the car under it.
    const drape = { top: (_x: number, z: number) => 0.98 + 0.24 * Math.exp(-((z + 0.2) ** 2) / 0.9) };
    stage.drape = drape;
    const [deep, off, arms, inside]: [number[], number[], number[], number[]] = [[], [], [], []];
    const raka = stage.actors.get("raka")!;
    const last = [0, 1].map(() => ({ at: new Vector3(), v: new Vector3() }));
    const [jolts, gaps, speeds]: [number[], number[], number[]] = [[], [], []];
    const dt = 1 / 60;
    while (stage.time < until - 0.05) {
      const u = (stage.time - from) / (until - from);
      const roll = rollAt(u);
      stepStage(stage, dt);
      if (stage.time < from) continue;
      const now = rollAt((stage.time - from) / (until - from));
      // From the first picture on, and on their way through the air as well.
      for (const i of [0, 1] as const) inside.push(-Math.min(...fingersOf(raka, i).filter((_, k) => k % 3).map((p) => clearOf(drape, now, { x: p.x - OLD_CAR.x, y: p.y, z: p.z - OLD_CAR.z }) - 0.0085)));
      // No arm goes through the other one: they are about 8 cm thick.
      const [right, left] = (["R", "L"] as const).map((s, i) => [boneOf(raka, `upperArm${s}`, new Vector3()), boneOf(raka, `foreArm${s}`, new Vector3()), wristOf(raka, i as 0 | 1, new Vector3())] as const);
      for (const [a, b] of [[0, 1], [1, 2]] as const) for (const [c, d] of [[0, 1], [1, 2]] as const) if (a + c) for (let k = 0; k <= 10; k++) for (let n = 0; n <= 10; n++) arms.push(right![a].clone().lerp(right![b], k / 10).distanceTo(left![c].clone().lerp(left![d], n / 10)));
      for (const i of [0, 1] as const) {
        const at = wristOf(raka, i, new Vector3());
        const v = at.clone().sub(last[i]!.at).divideScalar(dt);
        if (stage.time > from + 0.05) {
          jolts.push(v.distanceTo(last[i]!.v) / dt);
          speeds.push(v.length());
          const { holds } = graspAt(roll.reach, i);
          if (holds > 0.95) {
            const tips = fingersOf(raka, i).map((p) => clearOf(drape, now, { x: p.x - OLD_CAR.x, y: p.y, z: p.z - OLD_CAR.z }) - 0.0085);
            // Not the first joints: those are in the palm.
            deep.push(-Math.min(...tips.filter((_, k) => k % 3)));
            off.push(Math.max(...[1, 2, 3, 4].map((d) => Math.min(tips[d * 3 + 1]!, tips[d * 3 + 2]!))));
          }
          if (holds > 0.95) gaps.push(Math.hypot(at.y - stage.hem.y, at.z + 0.075 - stage.hem.z) - roll.thick);
        }
        last[i]!.at.copy(at);
        last[i]!.v.copy(v);
      }
    }
    const high = (list: number[], share: number) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)]!;
    const all = JSON.stringify({ jolt: [high(jolts, 0.5), high(jolts, 0.95), high(jolts, 1)], gap: [high(gaps, 0), high(gaps, 0.5), high(gaps, 1)], speed: [high(speeds, 0.5), high(speeds, 1)] });
    // Metres per second squared: an easy reach peaks at about 15 to 20.
    expect(high(jolts, 0.95), all).toBeLessThan(18);
    expect(high(jolts, 1), all).toBeLessThan(35);
    expect(high(gaps, 0.9), all).toBeLessThan(0.1);
    const mm = JSON.stringify({ inside: [0.95, 1].map((n) => Math.round(high(inside, n) * 1000)), deep: [0.5, 0.95, 1].map((n) => Math.round(high(deep, n) * 1000)), off: [0.5, 0.95, 1].map((n) => Math.round(high(off, n) * 1000)) });
    if (process.env.SHOW) console.log(all, mm);
    expect(arms.reduce((a, b) => Math.min(a, b), 1), "arms").toBeGreaterThan(0.08);
    // Fingers lie on the cloth: neither in it nor over it.
    expect(high(inside, 1), mm).toBeLessThan(0.02);
    expect(high(deep, 0.95), mm).toBeLessThan(0.008);
    // As it lands or lets go a finger may press in for a frame or three.
    expect(high(deep, 1), mm).toBeLessThan(0.018);
    expect(high(off, 0.5), mm).toBeLessThan(0.015);
  });

  it("lifts the shutter by its bar or its edge, takes a new hold only while it stands still, and never jerks", () => {
    const def = FILMS["scene-1-shutter"];
    const stage = createStage(def);
    const last = new Map<string, { at: Vector3; v: Vector3 }>();
    let [far, jolt, loose, held] = [0, 0, 0, 0];
    let was = stage.doors[1];
    while (stage.time < 3.2) {
      for (const { t, open } of def.events!) if (open && stage.time >= t) stage.doorGoal = [...open];
      stepStage(stage, 1 / 60);
      const moves = (stage.doors[1] - was) * 60 * 2.94;
      was = stage.doors[1];
      if (stage.time < 0.55) expect(stage.doors[1]).toBeCloseTo(0.2, 3);
      for (const id of ["darmo", "player"])
        for (const i of [0, 1] as const) {
          const at = wristOf(stage.actors.get(id)!, i, new Vector3());
          const before = last.get(id + i);
          const v = before ? at.clone().sub(before.at).multiplyScalar(60) : new Vector3();
          if (before && stage.time > 0.5) {
            const now = v.distanceTo(before.v) * 60;
            if (process.env.SHOW && now > 30) console.log(id, i, stage.time.toFixed(2), now.toFixed(0), at.toArray().map((n) => n.toFixed(2)).join());
            jolt = Math.max(jolt, now);
          }
          last.set(id + i, { at, v });
          if (stage.time < 0.45) continue;
          const edge = stage.doors[1] * 2.94;
          const off = Math.min(Math.hypot(at.y - edge, at.z + 0.112), Math.hypot(at.y - edge - 0.29, at.z + 0.062));
          if (edge < 1.72 && moves > 0.25) {
            held++;
            far = Math.max(far, off);
          } else loose = Math.max(loose, off);
        }
    }
    const all = JSON.stringify({ far, jolt, loose, held });
    expect(held, all).toBeGreaterThan(100);
    // A wrist is about nine centimetres behind what its palm holds.
    expect(far, all).toBeLessThan(0.15);
    expect(jolt, all).toBeLessThan(45);
    expect(stage.doors[1] * 2.94).toBeGreaterThan(1.6);
  });

  it("has no finger inside the shutter", () => {
    const def = FILMS["scene-1-shutter"];
    const stage = createStage(def);
    const deep = new Map<string, string>();
    let worst = 0;
    while (stage.time < 3.6) {
      for (const { t, open } of def.events!) if (open && stage.time >= t) stage.doorGoal = [...open];
      stepStage(stage, 1 / 60);
      const edge = stage.doors[1] * 2.94;
      for (const id of ["darmo", "player"])
        for (const i of [0, 1] as const)
          fingersOf(stage.actors.get(id)!, i).forEach((p, k) => {
            // A finger is about sixteen millimetres thick, the shutter five centimetres.
            const [front, back, up] = [-0.095 + 0.006 - p.z, p.z + 0.145 + 0.006, p.y + 0.006 - edge];
            const inside = Math.min(front, back, up);
            if (inside <= 0) return;
            worst = Math.max(worst, inside);
            const key = `${id}${i} ${"TIMRL"[Math.floor(k / 3)]}${k % 3} ${stage.time.toFixed(1)}`;
            deep.set(key, `${(inside * 1000).toFixed(0)}mm z${p.z.toFixed(3)} y${(p.y - edge).toFixed(3)}`);
          });
    }
    if (process.env.SHOW) {
      const at = new Map<string, [number, string]>();
      for (const [key, how] of deep) {
        const [who, part, when] = key.split(" ") as [string, string, string];
        const slot = `${who} ${part} ${Math.floor(Number(when) * 2) / 2}`;
        if (parseFloat(how) > (at.get(slot)?.[0] ?? 4)) at.set(slot, [parseFloat(how), how]);
      }
      console.log([...at].map(([key, [, how]]) => `${key} ${how}`).join("\n"));
    }
    expect(worst * 1000, "millimetres").toBeLessThan(8);
  });

  it("has no arm in a face or in the shutter, and no head in the shutter", () => {
    const def = FILMS["scene-1-shutter"];
    const stage = createStage(def);
    stage.drape = { top: (_x: number, z: number) => 0.98 + 0.24 * Math.exp(-((z + 0.2) ** 2) / 0.9) };
    const [head, shoulder, elbow, wrist, p] = [0, 0, 0, 0, 0].map(() => new Vector3()) as [Vector3, Vector3, Vector3, Vector3, Vector3];
    const worst: Record<string, [number, string]> = {};
    const note = (what: string, room: number, how: string) => {
      if (room < (worst[what]?.[0] ?? 9)) worst[what] = [Number(room.toFixed(3)), how];
    };
    while (stage.time < def.tarp!.until) {
      for (const { t, open } of def.events!) if (open && stage.time >= t) stage.doorGoal = [...open];
      stepStage(stage, 1 / 60);
      const edge = stage.doors[1] * 2.94;
      for (const id of stage.time < 6 ? ["darmo", "player"] : ["raka"]) {
        const actor = stage.actors.get(id)!;
        boneOf(actor, "head", head, new Vector3(0, 0.1, -0.01));
        const when = `${id} ${stage.time.toFixed(2)}`;
        // A head is a ball of eleven centimetres here, with the nose a little further out.
        if (id !== "raka" && head.y + 0.1 > edge) note("head in door", head.z - 0.12 + 0.095, when);
        for (const i of [0, 1] as const) {
          boneOf(actor, i ? "upperArmL" : "upperArmR", shoulder);
          boneOf(actor, i ? "foreArmL" : "foreArmR", elbow);
          wristOf(actor, i, wrist);
          for (let k = 2; k <= 10; k++) {
            const u = k / 10;
            // From above the elbow to the wrist: the shoulder itself belongs beside the head.
            if (u < 0.5) p.lerpVectors(shoulder, elbow, 0.6 + u * 0.8);
            else p.lerpVectors(elbow, wrist, u * 2 - 1);
            note("arm in head", p.distanceTo(head) - 0.11 - 0.035, `${when} ${i} ${u}`);
            if (id !== "raka" && p.y > edge + 0.01) note("arm in door", p.z - 0.035 + 0.095, `${when} ${i} ${u} ${p.toArray().map((n) => n.toFixed(2)).join()}`);
          }
        }
      }
    }
    const all = JSON.stringify(worst);
    if (process.env.SHOW) console.log(all);
    for (const [room] of Object.values(worst)) expect(room, all).toBeGreaterThan(-0.005);
  });

  it("is never frozen while standing", () => {
    const seen: number[] = [];
    play({}, 8, (actor) => void seen.push(actor.places[B.head]!.x));
    expect(Math.max(...seen.slice(60)) - Math.min(...seen.slice(60))).toBeGreaterThan(0.015);
  });

  it("walks to its mark with feet that do not slide", () => {
    const was = [new Vector3(), new Vector3()];
    const now = new Vector3();
    let slid = 0;
    let end = { x: 9, z: 9 };
    play({ walks: [{ t: 0.4, to: [0.8, -3] }], faces: [{ t: 3, to: 1.2 }] }, 6, (actor, t, dt) => {
      const { x, z, yaw } = actor.body.root;
      [B.toesR, B.toesL].forEach((k, i) => {
        const p = actor.places[k]!;
        now.set(x + Math.cos(yaw) * p.x + Math.sin(yaw) * p.z, p.y, z - Math.sin(yaw) * p.x + Math.cos(yaw) * p.z);
        if (t > 0.2 && now.y < REST[k]![1] + 0.004 && was[i]!.y < REST[k]![1] + 0.004) slid = Math.max(slid, Math.hypot(now.x - was[i]!.x, now.z - was[i]!.z) / dt);
        was[i]!.copy(now);
      });
      end = actor.at;
    });
    expect(Math.hypot(end.x - 0.8, end.z + 3)).toBeLessThan(0.12);
    expect(slid).toBeLessThan(0.9);
  });
});

describe("voices", () => {
  const voice = (name: string, lang: string, localService: boolean) => ({ name, lang, localService });
  const list = [voice("Microsoft David - English (United States)", "en-US", true), voice("Microsoft Zira - English (United States)", "en-US", true), voice("Microsoft Mark - English (United States)", "en-US", true), voice("Microsoft Aria Online (Natural)", "en-US", false)];
  it("only uses voices of the device itself", () => {
    expect(chooseVoice(list, { woman: true, pick: 0 })!.name).toContain("Zira");
    expect(chooseVoice(list, { woman: false, pick: 1 })!.name).toContain("Mark");
    expect(chooseVoice([list[3]!], { woman: true, pick: 0 })).toBeNull();
  });
  it("knows who speaks", () => {
    expect(speakerOf("Pak Darmo")).toBe("darmo");
    expect(speakerOf("Bu Ratna's sister")).toBeNull();
    expect(speakerOf("Mbak Sari")).toBe("sari");
  });
});
