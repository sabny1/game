// The cars from the showroom that have no inside of their own, seen from the street. Behind the wheel
// the player sees the cabin of the coupe instead: see OwnCar.tsx.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ACTOR_MODELS, createActorMaterial, painted, useActorShapes, withLight } from "./actors.ts";
import { partOf, useTuning } from "./car-parts.ts";
import { isHere, saleOf } from "./fleet.ts";
import { lightness, screen, VEHICLE_ERRORS } from "./lod.ts";
import { sheltered, shelters } from "./shelter.ts";
import type { CarId } from "./vehicles.ts";
import { live, useWorld } from "./world.ts";

/** These two are built inside and out. */
export const isWhole = (id: CarId) => id === "coupe" || id === "volt";

export function PlainCar() {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const [which, setWhich] = useState(live.car.spec.id);
  const colour = useTuning((s) => s.fit.paint);
  const { material, roll } = useMemo(() => {
    const roll = { value: new THREE.Vector2() };
    return { roll, material: sheltered(createActorMaterial({ roll }), shelters.car) };
  }, []);
  const pair = useMemo(() => {
    const { model, coat } = saleOf(which);
    return withLight(shapes, [model], (shape) => painted(shape, partOf(colour)?.colour?.[1] ?? coat));
  }, [shapes, which, colour]);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    const { car, cab, seen } = live;
    if (car.spec.id !== which) return setWhich(car.spec.id);
    const { mode, throughEyes } = useWorld.getState();
    const own = mesh.current!;
    own.visible = !isWhole(which) && isHere(car) && !(mode === "driving" && throughEyes && !live.film);
    if (!own.visible) return;
    own.position.copy(cab.carAt);
    own.quaternion.copy(cab.carTurn);
    roll.value.set(seen.car.rolled % 1000, car.wheels);
    own.geometry = pair[lightness(VEHICLE_ERRORS, camera.position.distanceTo(cab.carAt) - 2, screen.dots)]!;
  });
  return <mesh ref={mesh} geometry={pair[0]} material={material} castShadow receiveShadow />;
}
