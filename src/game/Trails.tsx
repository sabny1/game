// What the player's car leaves behind: rubber on the road, smoke from the rear tyres, and
// sparks where metal meets something hard.
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { CAR } from "./car.ts";
import { forward } from "./layout.ts";
import { day, beam } from "./light.ts";
import { groundAt } from "./walk.ts";
import { live, prefersStill } from "./world.ts";

const MARKS = 900;
const PUFFS = 90;
const TREAD = 0.13;
/** Metres between two pieces of a mark. */
const PIECE = 0.35;
const SIDES = [-0.83, 0.83];

function createMarks() {
  const shape = new THREE.BufferGeometry();
  const spots = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const dark = new THREE.BufferAttribute(new Float32Array(MARKS * 4), 1).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute("position", spots).setAttribute("dark", dark);
  shape.setIndex(Array.from({ length: MARKS }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)).flat());
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: "attribute float dark; varying float vDark; void main() { vDark = dark; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
    // Dims what lies below, so marks look right at any hour.
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    fragmentShader: "varying float vDark; void main() { gl_FragColor = vec4(vec3(1.0 - vDark), 1.0); }",
  });
  const mesh = new THREE.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, spots, dark, next: 0, last: SIDES.map(() => null as null | { x: number; z: number; ex: number; ez: number; dark: number }) };
}

function createSmoke() {
  const shape = new THREE.BufferGeometry();
  const spots = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const looks = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute("position", spots).setAttribute("look", looks);
  const tint = { value: new THREE.Color() };
  const tall = { value: 800 };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { tint, tall },
    vertexShader: /* glsl */ `
      attribute vec3 look;
      uniform float tall;
      varying vec2 vLook;
      void main() {
        vLook = look.yz;
        vec4 at = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * at;
        gl_PointSize = look.x * tall * projectionMatrix[1][1] / max(0.5, gl_Position.w) * 0.5;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      varying vec2 vLook;
      float lump(vec2 p) { return sin(p.x * 5.1 + vLook.y) * sin(p.y * 4.3 - vLook.y * 1.7) + 0.5 * sin(p.x * 9.7 - p.y * 7.9 + vLook.y * 3.1); }
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float soft = smoothstep(1.0, 0.1, length(p) + 0.16 * lump(p));
        gl_FragColor = vec4(tint * (0.86 + 0.14 * lump(p * 0.7)), soft * vLook.x);
      }`,
  });
  const points = new THREE.Points(shape, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return { points, spots, looks, tint, tall, next: 0, wait: 0, puffs: Array.from({ length: PUFFS }, (_, i) => ({ age: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, thick: 0, seed: i * 1.7 })) };
}

const SPARKS = 150;
function createSparks() {
  const shape = new THREE.BufferGeometry();
  const spots = new THREE.BufferAttribute(new Float32Array(SPARKS * 6), 3).setUsage(THREE.DynamicDrawUsage);
  const heat = new THREE.BufferAttribute(new Float32Array(SPARKS * 2), 1).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute("position", spots).setAttribute("heat", heat);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: "attribute float heat; varying float vHeat; void main() { vHeat = heat; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
    // White hot at first, then orange, then red.
    fragmentShader: "varying float vHeat; void main() { gl_FragColor = vec4(vec3(1.0, 0.18 + vHeat * 0.6, vHeat * vHeat * 0.55) * 9.0 * vHeat, 1.0); }",
  });
  const lines = new THREE.LineSegments(shape, material);
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  return { lines, spots, heat, next: 0, last: 9, lastBike: 9, owed: 0, all: Array.from({ length: SPARKS }, () => ({ age: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })) };
}

export function Trails() {
  const marks = useMemo(createMarks, []);
  const smoke = useMemo(createSmoke, []);
  const sparks = useMemo(createSparks, []);
  const shown = useMemo(() => ({ ...live.car }), []);

  useFrame(({ gl }, delta) => {
    const dt = Math.min(delta, 0.05);
    // Where the picture shows it, or smoke would rise ahead of the tyres.
    const car = Object.assign(shown, live.car, live.seen.car);
    const [ahead, left] = [forward(car.heading), forward(car.heading + Math.PI / 2)];
    const strong = Math.max(0, car.scrub - 0.2) / 0.8;
    const floor = groundAt(car) + 0.012;
    SIDES.forEach((side, k) => {
      const x = car.x - ahead.x * CAR.rear - left.x * side;
      const z = car.z - ahead.z * CAR.rear - left.z * side;
      const from = marks.last[k]!;
      if (strong < 0.03) return void (marks.last[k] = null);
      const [dx, dz] = from ? [x - from.x, z - from.z] : [0, 0];
      const long = Math.hypot(dx, dz);
      if (from && long < PIECE) return;
      // A jump means the car was set down somewhere else.
      const joined = from && long < 4;
      const [ex, ez] = joined ? [(-dz / long) * TREAD, (dx / long) * TREAD] : [left.x * TREAD, left.z * TREAD];
      const dark = Math.min(0.6, strong * 0.8);
      if (joined) {
        const i = marks.next++ % MARKS;
        [[from.x - from.ex, from.z - from.ez, from.dark], [from.x + from.ex, from.z + from.ez, from.dark], [x - ex, z - ez, dark], [x + ex, z + ez, dark]].forEach(([px, pz, shade], c) => {
          marks.spots.setXYZ(i * 4 + c, px!, floor, pz!);
          marks.dark.setX(i * 4 + c, shade!);
        });
        marks.spots.needsUpdate = marks.dark.needsUpdate = true;
      }
      marks.last[k] = { x, z, ex, ez, dark };
      return undefined;
    });

    // ---- Sparks ----
    const { ride } = live;
    /** `many` of them from a spot, thrown the way `n` points and carried along by `v`. */
    const throwOff = (many: number, x: number, z: number, n: { x: number; z: number }, v: { x: number; z: number }, wild: number) => {
      for (let i = 0; i < many; i++) {
        const spread = () => (Math.random() - 0.5) * wild;
        const spark = sparks.all[sparks.next++ % SPARKS]!;
        Object.assign(spark, {
          age: 0, life: 0.18 + Math.random() * 0.5, x: x + spread() * 0.05, y: floor + 0.3 + Math.random() * 0.4, z: z + spread() * 0.05,
          vx: n.x * (1 + Math.random() * 3) + v.x * (0.3 + Math.random() * 0.5) + spread(), vy: Math.random() * 3.4, vz: n.z * (1 + Math.random() * 3) + v.z * (0.3 + Math.random() * 0.5) + spread(),
        });
      }
    };
    const { along, aside, nx, nz } = car.hitAt;
    const [hx, hz] = [car.x + ahead.x * along + left.x * aside, car.z + ahead.z * along + left.z * aside];
    const going = { x: ahead.x * car.speed + left.x * car.slide, z: ahead.z * car.speed + left.z * car.slide };
    const few = prefersStill ? 0.3 : 1;
    if (car.sinceHit < sparks.last && car.hit > 0.14 && !car.kerb) {
      throwOff(Math.round((8 + car.hit * 60) * few), hx, hz, { x: nx, z: nz }, going, 3 + car.hit * 6);
      // Dust and flakes of paint.
      for (let i = 0; i < 3 + car.hit * 5; i++)
        Object.assign(smoke.puffs[smoke.next++ % PUFFS]!, { age: 0, life: 0.5 + Math.random() * 0.7, x: hx, y: floor + 0.3 + Math.random() * 0.4, z: hz, vx: nx * 1.5 + (Math.random() - 0.5) * 3, vz: nz * 1.5 + (Math.random() - 0.5) * 3, thick: 0.08 + car.hit * 0.14 });
    }
    sparks.last = car.sinceHit;
    if (car.rub > (car.kerb ? 0.7 : 0.25)) sparks.owed += dt * 90 * car.rub * few;
    if (sparks.owed >= 1) {
      throwOff(Math.floor(sparks.owed), hx, hz, { x: nx, z: nz }, going, 2.4);
      sparks.owed %= 1;
    }
    if (ride.sinceHit < sparks.lastBike && ride.hit > 0.25) {
      const nose = forward(ride.heading);
      throwOff(Math.round(20 * ride.hit * few), ride.x + nose.x * 0.9, ride.z + nose.z * 0.9, { x: -nose.x, z: -nose.z }, { x: 0, z: 0 }, 4);
    }
    sparks.lastBike = ride.sinceHit;
    let glowing = false;
    sparks.all.forEach((spark, i) => {
      spark.age += dt;
      const hot = Math.max(0, 1 - spark.age / spark.life);
      if (hot > 0) {
        glowing = true;
        spark.vy -= 9.8 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        spark.z += spark.vz * dt;
        if (spark.y < floor) [spark.y, spark.vy] = [floor, Math.abs(spark.vy) * 0.4];
      }
      sparks.spots.setXYZ(i * 2, spark.x, spark.y, spark.z);
      sparks.spots.setXYZ(i * 2 + 1, spark.x - spark.vx * 0.022, spark.y - spark.vy * 0.022, spark.z - spark.vz * 0.022);
      sparks.heat.setX(i * 2, hot);
      sparks.heat.setX(i * 2 + 1, hot * 0.3);
    });
    sparks.lines.visible = glowing;
    if (glowing) sparks.spots.needsUpdate = sparks.heat.needsUpdate = true;

    // Smoke rises where rubber burns, and drifts off.
    smoke.wait -= dt;
    if (strong > 0.12 && smoke.wait < 0) {
      smoke.wait = prefersStill ? 0.12 : 0.035;
      for (const side of SIDES) {
        const puff = smoke.puffs[smoke.next++ % PUFFS]!;
        Object.assign(puff, {
          age: 0,
          life: 0.9 + Math.random() * 0.9,
          x: car.x - ahead.x * (CAR.rear + 0.2) - left.x * side,
          y: floor + 0.15,
          z: car.z - ahead.z * (CAR.rear + 0.2) - left.z * side,
          vx: (ahead.x * car.speed + left.x * car.slide) * 0.16 + (Math.random() - 0.5) * 1.2,
          vz: (ahead.z * car.speed + left.z * car.slide) * 0.16 + (Math.random() - 0.5) * 1.2,
          thick: 0.1 + strong * 0.24,
        });
      }
    }
    let alive = false;
    smoke.puffs.forEach((puff, i) => {
      puff.age += dt;
      const t = puff.age / puff.life;
      if (t < 1) {
        alive = true;
        puff.x += puff.vx * dt;
        puff.z += puff.vz * dt;
        puff.y += (0.55 + t * 0.4) * dt;
        puff.vx *= 1 - dt * 1.4;
        puff.vz *= 1 - dt * 1.4;
      }
      smoke.spots.setXYZ(i, puff.x, puff.y, puff.z);
      smoke.looks.setXYZ(i, t < 1 ? 0.5 + t * 2.3 : 0, t < 1 ? puff.thick * Math.min(1, t * 8) * (1 - t) ** 1.3 : 0, puff.seed);
    });
    smoke.points.visible = alive;
    if (!alive) return;
    smoke.spots.needsUpdate = smoke.looks.needsUpdate = true;
    const night = day.lampsOn.value;
    smoke.tint.value.copy(beam.colour).multiplyScalar(0.16 * (1 - night * 0.8)).addScalar(0.09 + 0.1 * (1 - night));
    smoke.tall.value = gl.getDrawingBufferSize(new THREE.Vector2()).y;
  });

  return (
    <>
      <primitive object={marks.mesh} />
      <primitive object={smoke.points} />
      <primitive object={sparks.lines} />
    </>
  );
}
