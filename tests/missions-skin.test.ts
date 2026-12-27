// The people in the scenes are painted by the town's own material, with one change. When the town changes that, this tells.
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { createFigureMaterial, type Figure } from "../src/game/people.ts";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

it("shows a whole body in a scene, hands and all", async () => {
  const { withOwnHands } = await import("../src/missions/films/Puppet.tsx");
  const figure = { colour: new THREE.Texture(), surface: new THREE.Texture() } as unknown as Figure;
  const material = createFigureMaterial(figure, { dye: { value: new THREE.Color() }, skin: { value: new THREE.Vector2() } });
  withOwnHands(material);
  const { standard } = THREE.ShaderLib;
  const shader = { uniforms: {}, vertexShader: standard.vertexShader, fragmentShader: standard.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
  expect(shader.vertexShader).toContain("hand = bare;");
  expect(shader.vertexShader).not.toContain("hand = rig");
  expect(shader.fragmentShader).toContain("if (hand > 0.0) cloth = mix(");
  expect(shader.fragmentShader).not.toMatch(/hand <|discard;/);
});
