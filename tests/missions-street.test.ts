import { describe, expect, it } from "vitest";
import { keepClear } from "../src/missions/street.ts";

const someone = (x: number, z: number, heading = 0, kind = "walk") => ({ active: true, x, z, heading, job: { kind, way: 1 as 1 | -1 } });
/** A camera in the middle that looks along -z. */
const clear = (people: ReturnType<typeof someone>[], unseen = false) => keepClear(people, (p) => void (p.active = false), [{ x: 0, z: 0 }], { x: 0, z: 0 }, { x: 0, z: -1 }, unseen);

describe("passers-by during a scene", () => {
  it("go in the dark and behind the camera, and stay where they do not matter", () => {
    const [near, behind, far, busker] = [someone(0, -5), someone(1, 5), someone(0, -20), someone(0, -4, 0, "act")];
    clear([near, behind, far, busker]);
    expect([near, behind, far, busker].map((p) => p.active)).toEqual([true, false, true, true]);
    clear([near, behind, far, busker], true);
    expect([near, behind, far, busker].map((p) => p.active)).toEqual([false, false, true, true]);
  });

  it("turn round when they come closer in full view, once", () => {
    // Heading 0 walks along -z, away from the camera.
    const [away, closer] = [someone(0, -6, 0), someone(0, -6, Math.PI)];
    clear([away, closer]);
    // They still face the camera while they turn.
    clear([away, closer]);
    expect([away.job.way, closer.job.way]).toEqual([1, -1]);
  });
});
