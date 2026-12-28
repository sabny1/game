import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ACTOR_MODELS, createActorMaterial, type Pair, together, useActorShapes, withLight } from "./actors.ts";
import { letGo } from "./letGo.ts";
import { lightness, screen, VEHICLE_ERRORS } from "./lod.ts";
import { quality } from "./pace.ts";
import { sendFirst } from "./shapes.ts";
import { inYard } from "./cafe.ts";
import { bodyOf, CAR } from "./car.ts";
import type { Obstacle } from "./ride.ts";
import { MODELS, planCars, stepTraffic } from "./drive.ts";
import { isLowPower, live, useWorld, whereabouts } from "./world.ts";

/** Beyond this many metres a tenth of the triangles is plenty. */
const NEAR = isLowPower ? 16 : 34;
const FAR = 210;

/** One vehicle for about this many metres of route. */
const SPACING = isLowPower ? 400 : 165;

/** On a coarse picture the lighter copy looks the same from this many metres. Nobody drives closer. */
const CLOSE = 4.2;

/** Two instanced meshes, one detailed and one light, filled again every frame. */
export function createHerd(full: THREE.BufferGeometry | Pair, far: THREE.BufferGeometry, material: THREE.Material, most: number, rolling = false) {
  const [near, light] = Array.isArray(full) ? (full as unknown as Pair) : [full as THREE.BufferGeometry, null];
  // Those that roll have shapes of their own.
  if (rolling) for (const shape of [near, light, far]) if (shape) letGo(shape);
  const make = (geometry: THREE.BufferGeometry, shadow: boolean) => {
    const mesh = new THREE.InstancedMesh(geometry, material, most);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    if (rolling) geometry.setAttribute("roll", new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(THREE.DynamicDrawUsage));
    return mesh;
  };
  // The light version casts everyone's shadow; the difference cannot be seen.
  const meshes = [make(near, true), make(far, true)] as const;
  if (rolling && light) light.setAttribute("roll", near.getAttribute("roll"));
  return {
    meshes,
    begin: () => meshes.forEach((mesh) => (mesh.count = 0)),
    add(matrix: THREE.Matrix4, colour: THREE.Color, detailed: boolean, rolled = 0) {
      const mesh = meshes[detailed ? 0 : 1];
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count, colour);
      if (rolling) (mesh.geometry.getAttribute("roll") as THREE.InstancedBufferAttribute).setX(mesh.count, rolled);
      mesh.count++;
    },
    end: () =>
      meshes.forEach((mesh, i) => {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) return;
        if (light && i === 0) mesh.geometry = lightness(VEHICLE_ERRORS, CLOSE, screen.dots) ? light : near;
        sendFirst(mesh);
        if (rolling) (mesh.geometry.getAttribute("roll") as THREE.InstancedBufferAttribute).needsUpdate = true;
      }),
  };
}

/** Seconds between two looks around. Reacting takes people far longer. */
const LOOK = 0.045;
const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();

export function Traffic() {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const cars = useMemo(() => planCars(SPACING), []);
  const leans = useMemo(() => cars.map(({ body }) => ({ heading: body.heading, lean: 0 })), [cars]);
  const colours = useMemo(() => cars.map(({ colour }) => new THREE.Color(colour)), [cars]);
  const herds = useMemo(() => {
    const material = createActorMaterial();
    return MODELS.map(({ name, riders = [] }, i) => {
      const parts = [name, ...riders.map((rider) => `rider-${rider}`)];
      const far = parts.map((part) => shapes[`${part}-far`]!);
      return createHerd(withLight(shapes, parts, (shape) => (parts.length > 1 ? shape : shape.clone())), far.length > 1 ? together(...far) : far[0]!.clone(), material, Math.max(1, cars.filter((c) => c.model === i).length), true);
    });
  }, [shapes, cars]);
  useMemo(() => {
    live.vehicles = cars.map(({ body }) => body);
    live.traffic = cars;
  }, [cars]);
  const sinceLook = useRef(LOOK);
  /** Drivers stop for the scooter, and for anyone on foot in the road. */
  const player = useMemo((): Obstacle => ({ x: 0, z: 0, heading: 0, halfWidth: 0.4, halfLength: 0.9 }), []);

  useFrame(({ camera, clock }, delta) => {
    const { mode } = useWorld.getState();
    const dt = Math.min(delta, 0.05);
    const { x, z, heading } = whereabouts();
    const [halfWidth, halfLength] = mode === "driving" ? [CAR.halfWidth, CAR.halfLength] : [0.4, mode === "walking" ? 0.4 : 0.9];
    Object.assign(player, { x, z, heading, halfWidth, halfLength });
    const inTown = mode === "walking" || mode === "riding" || mode === "driving";
    // The car stays wherever the player left it, for as long as they like. Drivers go round it.
    const left = mode !== "driving" && !inYard(live.car) ? [bodyOf(live.car)] : [];
    sinceLook.current += dt;
    const look = sinceLook.current >= LOOK;
    stepTraffic(cars, inTown ? [player, ...live.onRoad, ...live.blocks] : [...live.onRoad, ...live.blocks], clock.elapsedTime, dt, { strips: live.strips, detours: [...live.detours, ...left] }, look);
    if (look) sinceLook.current = 0;
    for (const herd of herds) herd.begin();
    cars.forEach(({ body, model, speed, distance, off }, index) => {
      if (off) return;
      // Two wheels lean into a bend.
      let lean = 0;
      if (MODELS[model]!.riders && dt > 0) {
        const s = leans[index]!;
        const turned = Math.atan2(Math.sin(body.heading - s.heading), Math.cos(body.heading - s.heading)) / dt;
        s.heading = body.heading;
        s.lean += (THREE.MathUtils.clamp((turned * speed) / 9.8, -0.4, 0.4) - s.lean) * Math.min(1, dt * 4);
        lean = s.lean;
      }
      const away = Math.hypot(body.x - camera.position.x, body.z - camera.position.z);
      if (away > FAR) return;
      matrix.makeRotationFromEuler(euler.set(0, body.heading, lean, "YXZ")).setPosition(body.x, 0, body.z);
      herds[model]!.add(matrix, colours[index]!, away < NEAR * Math.max(0.6, quality.reach), distance);
    });
    for (const herd of herds) herd.end();
  });

  return herds.flatMap(({ meshes }) => meshes.map((mesh) => <primitive key={mesh.uuid} object={mesh} />));
}
