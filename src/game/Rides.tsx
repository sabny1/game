// The player's own motorbike with its helmet, and the car, wherever they stand or move.
import { sheltered, shelters } from "./shelter.ts";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ACTOR_MODELS, createActorMaterial, painted, useActorShapes, withLight } from "./actors.ts";
import { BONES } from "./body.ts";
import { OwnCar } from "./OwnCar.tsx";
import { lightness, screen, VEHICLE_ERRORS } from "./lod.ts";
import { RESTING } from "./stage.ts";
import { live, useWorld } from "./world.ts";

const BLACK = "#050506";
const HEAD = BONES.indexOf("head");
/** Middle of the helmet, seen from the bone of the head. */
const ON_HEAD = new THREE.Vector3(0, 0.157, -0.006);

export function Rides() {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const own = useActorShapes("/models/own-car.glb");
  const parts = useMemo(() => {
    const roll = { value: new THREE.Vector2() };
    return { bike: withLight(shapes, ["roadster"], (shape) => painted(shape, BLACK)), roll, paint: sheltered(createActorMaterial({ roll }), shelters.ride), up: new THREE.Vector3(0, 1, 0) };
  }, [shapes]);
  const bike = useRef<THREE.Mesh>(null);
  const helmet = useRef<THREE.Mesh>(null);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { ride, cab, body, figure, carried, film } = live;
    if (!bike.current || !helmet.current) return;
    bike.current.position.copy(cab.rideAt);
    bike.current.quaternion.copy(cab.rideTurn);
    bike.current.geometry = parts.bike[lightness(VEHICLE_ERRORS, camera.position.distanceTo(cab.rideAt) - 1.2, screen.dots)]!;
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
      position.set(...RESTING).applyQuaternion(cab.rideTurn).add(cab.rideAt);
      quaternion.copy(cab.rideTurn);
    }
  });

  return (
    <>
      <mesh ref={bike} geometry={parts.bike[0]} material={parts.paint} castShadow receiveShadow />
      <mesh ref={helmet} geometry={own["helmet"]!} material={parts.paint} castShadow receiveShadow />
      <OwnCar />
    </>
  );
}
