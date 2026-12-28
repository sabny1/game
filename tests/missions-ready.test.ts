// Who is in a scene is made ready on the way to it, and only then.
import { expect, it } from "vitest";
import * as THREE from "three";
import { withHands } from "../src/game/people.ts";
import { SITE } from "../src/workshop/place.ts";
import { FILMS } from "../src/missions/films/catalog.ts";
import { scenesNear } from "../src/missions/films/Ready.tsx";

it("prepares scenes that are near and not seen yet", () => {
  expect(scenesNear(SITE, [])).toContain("scene-1-shutter");
  expect(scenesNear(SITE, ["scene-1-shutter"])).not.toContain("scene-1-shutter");
  expect(scenesNear({ x: SITE.x + 3000, z: SITE.z }, [])).toEqual([]);
  expect(scenesNear(SITE, Object.keys(FILMS))).toEqual([]);
});
it("leaves the shared shape of a figure as it was", () => {
  const shape = new THREE.CylinderGeometry(0.2, 0.2, 0.9, 12, 8).translate(0, 0.45, 0);
  shape.setAttribute("rig", new THREE.Float32BufferAttribute(new Float32Array(shape.getAttribute("position").count * 2), 2));
  const before = [...shape.getAttribute("position").array];
  const worn = withHands(shape, true);
  expect([...shape.getAttribute("position").array]).toEqual(before);
  expect(shape.hasAttribute("skinIndex")).toBe(false);
  expect(worn.hasAttribute("skinIndex")).toBe(true);
  expect([...worn.getAttribute("position").array]).not.toEqual(before);
  expect(withHands(shape, true)).toBe(worn);
});
