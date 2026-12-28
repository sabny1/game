// Headlights on the road at night. Each is a flat patch that makes the ground below it
// brighter, so asphalt, markings and kerbs keep their own look.
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { MODELS } from "./drive.ts";
import { day } from "./light.ts";
import { groundAt } from "./walk.ts";
import { live, useWorld } from "./world.ts";

const MOST = 60;
const FAR = 120;
const matrix = new THREE.Matrix4();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const at = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function Beams() {
  const mesh = useMemo(() => {
    const shape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      // Alpha says how much brighter the ground itself becomes; above one is allowed here.
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { lampsOn: day.nightOn },
      vertexShader: "varying vec2 vAt; varying float vFar; void main() { vAt = vec2(position.x * 2.0, -position.z); vec4 p = viewMatrix * instanceMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }",
      fragmentShader: /* glsl */ `
        uniform float lampsOn;
        varying vec2 vAt;
        varying float vFar;
        void main() {
          // Two cones that melt together and end softly.
          float along = vAt.y;
          float wide = 0.16 + along * 0.62;
          float l = (vAt.x + 0.13) / wide, r = (vAt.x - 0.13) / wide;
          float light = (exp(-l * l * 2.6) + exp(-r * r * 2.6)) * smoothstep(0.0, 0.07, along) * pow(max(1.0 - along, 0.0), 1.5) * (1.0 - smoothstep(0.72, 1.0, abs(vAt.x)));
          light *= lampsOn * (1.0 - smoothstep(70.0, ${FAR.toFixed(1)}, vFar));
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.74) * light * 0.085, 1.0 + light * 4.5);
        }`,
    });
    const mesh = new THREE.InstancedMesh(shape, material, MOST);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  }, []);

  useFrame(({ camera }) => {
    mesh.visible = day.nightOn.value > 0.25;
    if (!mesh.visible) return;
    let count = 0;
    const put = (x: number, z: number, heading: number, front: number, wide: number, long: number, y = 0.02) => {
      if (count >= MOST || Math.hypot(x - camera.position.x, z - camera.position.z) > FAR) return;
      at.set(x - Math.sin(heading) * front, y, z - Math.cos(heading) * front);
      mesh.setMatrixAt(count++, matrix.compose(at, turn.setFromAxisAngle(UP, heading), size.set(wide, 1, long)));
    };
    const { mode } = useWorld.getState();
    const { car, ride } = live.seen;
    if (mode === "driving") put(car.x, car.z, car.heading, 1.9, 9, 26, groundAt(car) + 0.02);
    if (mode === "riding") put(ride.x, ride.z, ride.heading, 0.9, 6, 20, groundAt(ride) + 0.02);
    for (const { body, model } of live.traffic) {
      const bike = Boolean(MODELS[model]!.riders);
      put(body.x, body.z, body.heading, body.halfLength * 0.85, bike ? 4.4 : 7, bike ? 11 : 15);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
