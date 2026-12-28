// What the player has in their hands, by hands.ts: a nozzle with its hose, or something from the
// shop with whatever is in it. Mounted after Rider.tsx, which moves the body first.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useState } from "react";
import * as THREE from "three";
import { createActorMaterial, useActorShapes } from "./actors.ts";
import { GOODS } from "./goods.ts";
import { PINCH, type Thing } from "./hand.ts";
import { biteOf, byEnd, fillerOf, HANDLE, hands, HOSE, inHand, type Nozzle, packOf, type Taken } from "./hands.ts";
import { goodsMaterial, type Part, useGoods } from "./Mart.tsx";
import { sheltered, shelters, stepShelter } from "./shelter.ts";
import { FUEL_COLOURS, rubber, STATION_MODEL } from "./Stations.tsx";
import { fromStation, HOLDERS, STATIONS } from "./stations.ts";
import { tankOf } from "./fuel.ts";
import { isBike } from "./vehicles.ts";
import { groundAt } from "./walk.ts";
import { live } from "./world.ts";

const UP = THREE.Object3D.DEFAULT_UP;
interface Pose { at: THREE.Vector3; turn: THREE.Quaternion }
const pose = (): Pose => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion() });
const [figureTurn, scale, spot, matrix] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];

/** Where a hand has this in the world, `aside` further from the palm, and how the hand is turned: the thumb is -z, away from the fingers is y. */
function placeOf(side: 0 | 1, into: Pose, { out, down }: Pick<Thing, "out" | "down">, aside = 0) {
  const { handPlaces, handTurns } = live.body;
  const palm = side * 3;
  live.figure.decompose(spot, figureTurn, scale);
  into.at.set((side ? 1 : -1) * (out + aside), -down, 0).applyQuaternion(handTurns[palm]!).add(handPlaces[palm]!).applyMatrix4(live.figure);
  into.turn.copy(figureTurn).multiply(handTurns[palm]!);
}
/** Up is the way the fingers point, the front the way the palm looks. */
const ON_TIPS = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0)));
/** A jump from one place to another melts away in a fraction of a second. */
function createMelt() {
  const [off, last] = [pose(), pose()];
  let fresh = true;
  return (now: Pose, jumped: boolean, dt: number) => {
    if (fresh) (fresh = false), off.at.set(0, 0, 0), off.turn.identity();
    else if (jumped) {
      off.at.copy(last.at).sub(now.at);
      if (off.at.length() > 1.5) off.at.set(0, 0, 0);
      off.turn.copy(last.turn).multiply(now.turn.clone().invert());
    }
    const left = Math.exp(-dt * 13);
    off.at.multiplyScalar(left);
    off.turn.slerp(new THREE.Quaternion(), 1 - left);
    now.at.add(off.at);
    now.turn.premultiply(off.turn);
    last.at.copy(now.at);
    last.turn.copy(now.turn);
  };
}

// ---- A hose ----

const [KNOTS, SIDES] = [30, 7];
/** A rope of equal pieces that hangs from both ends and lies on the ground. */
function createRope(thick: number) {
  const now = Array.from({ length: KNOTS }, () => new THREE.Vector3());
  const before = now.map(() => new THREE.Vector3());
  const shape = new THREE.BufferGeometry();
  const [place, normal] = [new Float32Array(KNOTS * SIDES * 3), new Float32Array(KNOTS * SIDES * 3)];
  shape.setAttribute("position", new THREE.BufferAttribute(place, 3));
  shape.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  const index: number[] = [];
  for (let i = 0; i < KNOTS - 1; i++)
    for (let k = 0; k < SIDES; k++) {
      const [a, b] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
      index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  shape.setIndex(index);
  const [along, side, up, line] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return {
    shape,
    /** Lays it out from one end to the other. */
    lay(from: THREE.Vector3, to: THREE.Vector3, long: number) {
      const slack = Math.max(0, long - from.distanceTo(to)) * 0.45;
      now.forEach((p, i) => {
        const t = i / (KNOTS - 1);
        p.lerpVectors(from, to, t).y -= Math.sin(t * Math.PI) * slack;
        before[i]!.copy(p);
      });
    },
    /** `out` is the way the hose leaves the nozzle. */
    step(from: THREE.Vector3, to: THREE.Vector3, out: THREE.Vector3, long: number, floor: number, dt: number) {
      const piece = long / (KNOTS - 1);
      now.forEach((p, i) => {
        const was = before[i]!;
        line.copy(p).sub(was).multiplyScalar(0.955);
        was.copy(p);
        p.add(line);
        p.y -= 9.8 * dt * dt;
      });
      for (let round = 0; round < 26; round++) {
        now[0]!.copy(from);
        now[1]!.copy(from).y -= piece;
        now[KNOTS - 1]!.copy(to);
        now[KNOTS - 2]!.copy(to).addScaledVector(out, piece);
        for (let i = 1; i < KNOTS - 2; i++) {
          const [a, b] = [now[i]!, now[i + 1]!];
          line.copy(b).sub(a);
          const far = line.length() || 1e-6;
          const by = (far - piece) / far;
          const [fixedA, fixedB] = [i === 1, i + 1 === KNOTS - 2];
          if (!fixedA) a.addScaledVector(line, fixedB ? by : by / 2);
          if (!fixedB) b.addScaledVector(line, fixedA ? -by : -by / 2);
        }
        // It bends in wide curves, never in a kink.
        for (let i = 2; i < KNOTS - 2; i++) now[i]!.lerp(line.copy(now[i - 1]!).add(now[i + 1]!).multiplyScalar(0.5), 0.06);
      }
      for (const [i, p] of now.entries())
        if (p.y < floor + thick) {
          p.y = floor + thick;
          // Rubber on concrete hardly slides.
          before[i]!.lerp(p, 0.7);
        }
      up.set(0.31, 0.95, 0.12);
      for (let i = 0; i < KNOTS; i++) {
        along.copy(now[Math.min(KNOTS - 1, i + 1)]!).sub(now[Math.max(0, i - 1)]!).normalize();
        side.crossVectors(along, up);
        if (side.lengthSq() < 1e-5) side.set(1, 0, 0);
        side.normalize();
        up.crossVectors(side, along).normalize();
        for (let k = 0; k < SIDES; k++) {
          const a = (k / SIDES) * Math.PI * 2;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const at = (i * SIDES + k) * 3;
          const p = now[i]!;
          for (const [q, axis] of (["x", "y", "z"] as const).entries()) {
            normal[at + q] = side[axis] * c + up[axis] * s;
            place[at + q] = p[axis] + normal[at + q]! * thick;
          }
        }
      }
      shape.getAttribute("position").needsUpdate = shape.getAttribute("normal").needsUpdate = true;
    },
  };
}

function OnHose({ held }: { held: Nozzle }) {
  const kind = tankOf(held.vehicle).kind;
  const shapes = useActorShapes(STATION_MODEL);
  const parts = useMemo(() => {
    const { colour } = HOLDERS[kind][held.holder]!;
    const nozzle = new THREE.InstancedMesh(shapes[kind === "petrol" ? "nozzle" : "plug"]!, sheltered(createActorMaterial()), 1);
    nozzle.setMatrixAt(0, matrix.identity());
    nozzle.setColorAt(0, new THREE.Color(FUEL_COLOURS[colour] ?? colour));
    const rope = createRope(kind === "petrol" ? 0.0135 : 0.0165);
    const hose = new THREE.Mesh(rope.shape, sheltered(rubber()));
    // The opening on the car: a dark hollow, and its lid swung aside.
    const flap = new THREE.Group();
    const hollow = new THREE.Mesh(new THREE.CircleGeometry(0.058, 24), new THREE.MeshStandardMaterial({ color: "#0b0b0c", roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 }));
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.006), sheltered(new THREE.MeshStandardMaterial({ color: "#1b1c1f", roughness: 0.4 })));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 8, 28), new THREE.MeshStandardMaterial({ color: "#2a2b2d", roughness: 0.5 }));
    lid.position.set(-0.075, 0, 0.068);
    lid.rotation.y = Math.PI / 2 - 0.25;
    hollow.position.z = 0.002;
    flap.add(hollow, rim, lid);
    for (const mesh of [nozzle, hose]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
    return { nozzle, hose, rope, flap, melt: createMelt(), now: pose(), from: new THREE.Vector3(), to: new THREE.Vector3(), out: new THREE.Vector3(), laid: false, plugged: held.plugged };
  }, [shapes, kind, held.station, held.holder]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const { now } = parts;
    const { held: own } = hands;
    if (own?.what !== "nozzle") return;
    const vehicle = isBike(own.vehicle) ? live.ride : live.car;
    const floor = groundAt(vehicle);
    const { fist, along, spot: hole } = fillerOf(own.vehicle, vehicle, floor);
    if (own.plugged) {
      now.at.set(...fist);
      parts.out.set(-along[0], -along[1], -along[2]);
      const right = new THREE.Vector3().crossVectors(UP, parts.out).normalize();
      now.turn.setFromRotationMatrix(matrix.makeBasis(right, new THREE.Vector3().crossVectors(parts.out, right), parts.out));
    } else placeOf(0, now, HANDLE);
    parts.melt(now, own.plugged !== parts.plugged, dt);
    parts.plugged = own.plugged;
    parts.nozzle.position.copy(now.at);
    parts.nozzle.quaternion.copy(now.turn);
    const { from } = HOLDERS[kind][own.holder]!;
    const mast = fromStation(STATIONS[own.station]!, from[0]!, from[2]!);
    parts.from.set(mast.x, from[1]!, mast.z);
    parts.to.set(0, -0.014, 0.165).applyQuaternion(now.turn).add(now.at);
    parts.out.set(0, -0.15, 1).normalize().applyQuaternion(now.turn);
    if (!parts.laid) parts.rope.lay(parts.from, parts.to, HOSE[kind]);
    parts.laid = true;
    parts.rope.step(parts.from, parts.to, parts.out, HOSE[kind], 0.17, dt);
    // The opening shows once somebody comes with a nozzle.
    parts.flap.visible = !isBike(own.vehicle);
    parts.flap.position.set(...hole);
    parts.flap.rotation.y = vehicle.heading + Math.PI / 2 - 0.1;
  });
  return (
    <>
      <primitive object={parts.nozzle} />
      <primitive object={parts.hose} />
      <primitive object={parts.flap} />
    </>
  );
}

// ---- Things from the shop ----

/** Fills what holds it up to a level surface: what lies above is cut off, and the far side of the cut shows as the surface. */
function drinkMaterial(level: { value: number }) {
  const material = goodsMaterial({ side: THREE.DoubleSide });
  const { onBeforeCompile: compile } = material;
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    shader.uniforms.level = level;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vHigh;").replace("#include <project_vertex>", "#include <project_vertex>\nvHigh = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vHigh;\nuniform float level;")
      .replace("#include <map_fragment>", "if (vHigh > level) discard;\n#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = diffuseColor.rgb * 1.25 + 0.03;")
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nif (!gl_FrontFacing) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);");
  };
  material.customProgramCacheKey = () => "goods drink";
  return sheltered(material);
}

type Name = "whole" | "open" | "cap" | "fill" | "bite" | "part";
function InHand({ held }: { held: Taken }) {
  const goods = useGoods();
  const { id } = held;
  const parts = useMemo(() => {
    const paper = sheltered(goodsMaterial());
    // Bags are open at the top, and one sees into them.
    const film = sheltered(goodsMaterial({ side: THREE.DoubleSide }));
    const clear = sheltered(goodsMaterial({ transparent: true, opacity: 0.32, depthWrite: false }));
    const level = { value: 9 };
    const bottle = GOODS[id].shape === "bottle";
    const wet = bottle ? drinkMaterial(level) : null;
    const root = new THREE.Group();
    const make = (list: Part[] | undefined, name: Name) => {
      const group = new THREE.Group();
      for (const { shell, shape } of list ?? []) {
        const mesh = new THREE.Mesh(shape, name === "fill" && wet ? wet : bottle && shell && name === "open" ? clear : name === "open" ? film : paper);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (mesh.material === clear) mesh.renderOrder = 3;
        group.add(mesh);
      }
      root.add(group);
      return group;
    };
    const all: Record<Exclude<Name, "part">, THREE.Group> & { part: THREE.Group[] } = {
      whole: make(bottle ? undefined : goods[id], "whole"), open: make(goods[`${id}-open`], "open"), cap: make(goods[`${id}-cap`], "cap"), fill: make(goods[`${id}-fill`], "fill"), bite: make(goods[`${id}-bite`], "bite"),
      part: [0, 1, 2].map((k) => make(goods[`${id}-${k}`], "part")),
    };
    return { root, all, level, bottle, shown: held.left, lid: 0, at: pose(), other: pose(), melt: createMelt(), wasOpen: held.opened };
  }, [goods, id]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const { all, at, other } = parts;
    const [, tall] = GOODS[id].size as [number, number, number];
    const yaw = live.body.root.yaw;
    const food = Boolean(GOODS[id].food) && GOODS[id].shape !== "cup";
    const inLeft = food && held.opened;

    // ---- The pack: in the right fist, or upright in the left while eating ----
    const { thing, aside } = inLeft ? packOf(id) : inHand(id);
    placeOf(inLeft ? 1 : 0, at, thing, aside);
    if (inLeft) {
      at.turn.setFromAxisAngle(UP, yaw);
      at.at.y -= tall * 0.42;
    } else if (byEnd(id)) {
      // It hangs from the fist, its picture to the outside.
      at.turn.setFromAxisAngle(UP, yaw + Math.PI / 2);
      at.at.y -= tall * 0.965;
    } else {
      at.turn.multiply(other.turn.setFromAxisAngle(spot.set(1, 0, 0), -Math.PI / 2));
      at.at.add(spot.set(0, -tall * 0.45, 0).applyQuaternion(at.turn));
    }
    parts.melt(at, held.opened !== parts.wasOpen, dt);
    if (held.opened !== parts.wasOpen) parts.lid = 1.1;
    parts.wasOpen = held.opened;
    parts.lid = Math.max(0, parts.lid - dt);

    const put = (group: THREE.Group, where: Pose | null) => {
      group.visible = Boolean(where);
      if (!where) return;
      group.position.copy(where.at);
      group.quaternion.copy(where.turn);
    };
    const { opened } = held;
    put(all.whole, opened || parts.bottle ? null : at);
    put(all.open, opened || parts.bottle ? at : null);
    put(all.fill, opened || parts.bottle ? at : null);

    // ---- What is left in it ----
    parts.shown += Math.max(-dt * 0.55, Math.min(dt * 0.55, held.left - parts.shown));
    if (parts.bottle) {
      const [axis, long, wide] = [spot.set(0, 1, 0).applyQuaternion(at.turn).y, tall * 0.9, GOODS[id].size[0]! / 2];
      const half = (Math.abs(axis) * long) / 2 + wide * Math.sqrt(Math.max(0, 1 - axis * axis));
      parts.level.value = at.at.y + (axis * long) / 2 - half + 2 * half * Math.min(0.93, parts.shown * 0.93);
    } else if (food) all.fill.position.y -= tall * 0.45 * (1 - parts.shown);

    // ---- The lid, and the bite on its way ----
    placeOf(1, other, { ...PINCH, out: PINCH.out });
    // Its axis is the way the thumb points.
    other.turn.multiply(new THREE.Quaternion().setFromAxisAngle(spot.set(1, 0, 0), -Math.PI / 2));
    put(all.cap, opened ? (parts.lid > 0 ? { at: other.at.clone().add(spot.set(0, -tall * 0.965, 0).applyQuaternion(other.turn)), turn: other.turn } : null) : at);
    const k = held.left > 0.99 ? 0 : held.left > 0.45 ? 1 : 2;
    const whole = id === "bread" || id === "chocolate";
    placeOf(0, other, biteOf(id));
    put(all.bite, held.bite && !whole ? other : null);
    // It stands out beyond the tips of the fingers, its flat side to the thumb.
    if (whole) {
      other.turn.multiply(ON_TIPS);
      other.at.add(spot.set(0, -0.022, 0).applyQuaternion(other.turn));
    }
    all.part.forEach((group, n) => put(group, whole && opened && n === k ? (held.bite ? other : at) : null));
  });
  return <primitive object={parts.root} />;
}

export function Held() {
  // Which thing it is only changes now and then; where it is, in every picture.
  const [shown, show] = useState(hands.held);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    stepShelter(shelters.me, live.walker, dt);
    stepShelter(shelters.car, live.car, dt);
    stepShelter(shelters.ride, live.ride, dt);
    if (shown !== hands.held) show(hands.held);
  });
  if (!shown) return null;
  return <Suspense fallback={null}>{shown.what === "nozzle" ? <OnHose held={shown} /> : <InHand key={`${shown.station} ${shown.slot}`} held={shown} />}</Suspense>;
}
