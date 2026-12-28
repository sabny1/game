// The player's own motorbike with its helmet, and the car, wherever they stand or move.
import { sheltered, shelters } from "./shelter.ts";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ACTOR_MODELS, createActorMaterial, type Pair, painted, useActorShapes, withLight } from "./actors.ts";
import { BONES } from "./body.ts";
import { OwnCar } from "./OwnCar.tsx";
import { letGo } from "./letGo.ts";
import { lightness, screen, VEHICLE_ERRORS } from "./lod.ts";
import { BASES, lentFrom } from "./bases.ts";
import { usePerks } from "./perks.ts";
import { isHere, saleOf } from "./fleet.ts";
import { PlainCar } from "./PlainCar.tsx";
import { groundAt } from "./walk.ts";
import { restingOn } from "./stage.ts";
import type { BikeId } from "./vehicles.ts";
import { live, useWorld } from "./world.ts";

const HEAD = BONES.indexOf("head");
/** Middle of the helmet, seen from the bone of the head. */
const ON_HEAD = new THREE.Vector3(0, 0.157, -0.006);

export function Rides() {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const own = useActorShapes("/models/own-car.glb");
  const parts = useMemo(() => {
    const roll = { value: new THREE.Vector2() };
    const made = new Map<string, Pair>();
    /** Each motorbike is painted when it is first seen. */
    const bikeOf = (id: BikeId) => {
      const known = made.get(id);
      if (known) return known;
      const { model, coat } = saleOf(id);
      const pair = withLight(shapes, [model], (shape) => painted(shape, coat));
      pair.forEach((shape) => letGo(shape));
      made.set(id, pair);
      return pair;
    };
    return { bikeOf, still: createActorMaterial({ roll: { value: new THREE.Vector2() } }), roll, paint: sheltered(createActorMaterial({ roll }), shelters.ride), up: new THREE.Vector3(0, 1, 0) };
  }, [shapes]);
  const bike = useRef<THREE.Mesh>(null);
  const helmet = useRef<THREE.Mesh>(null);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { ride, cab, body, figure, carried, film } = live;
    if (!bike.current || !helmet.current) return;
    bike.current.visible = helmet.current.visible = isHere(ride);
    if (!isHere(ride)) return;
    bike.current.position.copy(cab.rideAt);
    bike.current.quaternion.copy(cab.rideTurn);
    bike.current.geometry = parts.bikeOf(ride.spec.id)[lightness(VEHICLE_ERRORS, camera.position.distanceTo(cab.rideAt) - 1.2, screen.dots)]!;
    parts.roll.value.x = (parts.roll.value.x + ride.speed * dt) % 1000;

    const { position, quaternion } = helmet.current;
    const worn = cab.helmet >= 1 && carried?.into === "ride";
    helmet.current.visible = !(worn && useWorld.getState().throughEyes && !film);
    if (worn) {
      position.copy(ON_HEAD).applyQuaternion(body.turns[HEAD]!).add(body.places[HEAD]!).applyMatrix4(figure);
      quaternion.setFromRotationMatrix(figure).multiply(body.turns[HEAD]!);
    } else if (cab.helmet > 0 && carried?.into === "ride") {
      position.copy(cab.hat);
      quaternion.setFromAxisAngle(parts.up, cab.hatYaw);
    } else {
      position.set(...restingOn(ride.spec.id)).applyQuaternion(cab.rideTurn).add(cab.rideAt);
      quaternion.copy(cab.rideTurn);
    }
  });

  return (
    <>
      <mesh ref={bike} geometry={parts.bikeOf("bebek")[0]} material={parts.paint} castShadow receiveShadow />
      <mesh ref={helmet} geometry={own["helmet"]!} material={parts.paint} castShadow receiveShadow />
      <OwnCar />
      <PlainCar />
      <Waiting shape={parts.bikeOf("bebek")} material={parts.still} />
    </>
  );
}

/** The motorbike that stands at each base until somebody borrows it. */
function Waiting({ shape, material }: { shape: Pair; material: THREE.Material }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    group.current?.children.forEach((mesh, i) => {
      const { bike } = BASES[i]!;
      const far = Math.hypot(bike.x - camera.position.x, bike.z - camera.position.z);
      mesh.visible = usePerks.getState().driver && far < 160 && lentFrom() !== i && Math.hypot(live.ride.x - bike.x, live.ride.z - bike.z) > 1.2;
      if (mesh.visible) (mesh as THREE.Mesh).geometry = shape[lightness(VEHICLE_ERRORS, far - 1.2, screen.dots)]!;
    });
  });
  return (
    <group ref={group}>
      {BASES.map(({ bike }, i) => (
        <mesh key={i} geometry={shape[1]} material={material} position={[bike.x, groundAt(bike), bike.z]} rotation={[0, bike.heading, 0.13, "YXZ"]} castShadow receiveShadow />
      ))}
    </group>
  );
}
