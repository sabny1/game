// What moves in the clothes shop: the garment between its rail, the player's hand, the counter and
// the bag, and the shopkeeper who folds it. shopping.ts says where everything is. Mounted inside
// the room, so all places are in the room's own metres.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useToko } from "../shop/toko.ts";
import { PIECES } from "../shop/wardrobe.ts";
import { KIND } from "../chain/toko.ts";
import { printOf } from "../shop/prints.ts";
import { createBody, type Grip, stepBody } from "./body.ts";
import { DISTRO, FLOOR, MIRRORED } from "./distro.ts";
import { inShop } from "./distroLight.ts";
import { createFeel } from "./feel.ts";
import { createSkeleton } from "./film.ts";
import { PALM } from "./hand.ts";
import { hands } from "./hands.ts";
import { CURB_HEIGHT } from "./layout.ts";
import { createMotion, stepMotion } from "./motion.ts";
import { createFigureMaterial, useClothes, useTownsfolk, withBones } from "./people.ts";
import { printed } from "./print.ts";
import { keeperGrip, props, TILL, useShopping } from "./shopping.ts";
import { liveTexture, SIGN_FONT } from "./textures.ts";
import { live, useWorld } from "./world.ts";

const UP = new THREE.Vector3(0, 1, 0);
const toRoom = new THREE.Matrix4().makeRotationY(DISTRO.facing).setPosition(DISTRO.x, CURB_HEIGHT, DISTRO.z).invert();
/** Where the player's right hand has what it holds, in the room. */
function inHand(into: THREE.Vector3) {
  const { handPlaces, handTurns } = live.body;
  const thing = hands.things[0];
  into.set(-(thing?.out ?? PALM), -(thing?.down ?? 0.079), 0).applyQuaternion(handTurns[0]!).add(handPlaces[0]!);
  return into.applyMatrix4(live.figure).applyMatrix4(toRoom);
}

// ---- The garment ----

/** Folds a garment as it is done in shops: x is how far the sides are over, y how far the hem is up, z how flat it lies. */
const FOLD = /* glsl */ `
uniform vec3 fold;
void turnOver(inout float along, inout float up, float by) {
  vec2 was = vec2(along, up);
  along = was.x * cos(by) - was.y * sin(by);
  up = was.x * sin(by) + was.y * cos(by);
}
void foldCloth(inout vec3 p, inout vec3 n) {
  p *= vec3(0.92, 1.0, fold.z);
  float side = p.x < 0.0 ? -1.0 : 1.0;
  float out_ = abs(p.x) - 0.135;
  if (out_ > 0.0 && fold.x > 0.0) {
    float nx = n.x * side;
    turnOver(out_, p.z, fold.x * 3.14159);
    turnOver(nx, n.z, fold.x * 3.14159);
    p.x = side * (0.135 + out_ * 0.86);
    n.x = nx * side;
    p.z += 0.02 * fold.x;
  }
  float below = 1.07 - p.y;
  if (below > 0.0 && fold.y > 0.0) {
    float ny = -n.y;
    turnOver(below, p.z, fold.y * 3.14159);
    turnOver(ny, n.z, fold.y * 3.14159);
    p.y = 1.07 - below;
    n.y = -ny;
    p.z += 0.045 * fold.y;
  }
}`;
function foldable<M extends THREE.Material>(material: M, fold: { value: THREE.Vector3 }): M {
  const [compile, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    shader.uniforms.fold = fold;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FOLD}`)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvec3 folded = position;\nfoldCloth(folded, objectNormal);")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = folded;");
  };
  material.customProgramCacheKey = () => `${key} fold`;
  return material;
}

/** From lying on its front with the collar to the customer, over the hem, onto its back with the collar away from them. */
const LYING = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
const HANG = 1.6;

function Garment({ product, colour, hanger }: { product: number; colour: number; hanger: THREE.BufferGeometry }) {
  const item = useToko((s) => s.products[product]);
  const clothes = useClothes();
  const kind = item?.kind ?? KIND.Tee;
  const rgb = item?.colours[colour]?.rgb ?? 0xffffff;
  const figure = clothes[PIECES[kind]]!;
  const parts = useMemo(() => {
    const fold = { value: new THREE.Vector3(0, 0, 0.36) };
    const plain = createFigureMaterial(figure, { dye: { value: new THREE.Color(rgb) } });
    const print = printOf(kind, rgb);
    const cloth = new THREE.Mesh(figure.rack, foldable(inShop(print ? printed(plain, print) : plain), fold));
    const hook = new THREE.Mesh(hanger, inShop(new THREE.MeshStandardMaterial({ color: "#a9a79f", metalness: 0.9, roughness: 0.35 })));
    const root = new THREE.Group();
    root.add(cloth, hook);
    for (const mesh of [cloth, hook]) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.layers.enable(MIRRORED);
    }
    return { fold, cloth, hook, root };
  }, [figure, hanger, kind, rgb]);
  const own = useMemo(() => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion(), goal: new THREE.Vector3(), goalTurn: new THREE.Quaternion(), flip: new THREE.Quaternion(), fromAt: new THREE.Vector3(), fromTurn: new THREE.Quaternion(), was: "none" as typeof props.cloth, since: 9, swing: 0, pace: 0, yaw: 0, middle: 1.08 }), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const { cloth, root, fold, hook } = parts;
    root.visible = props.cloth !== "none";
    if (!root.visible) return void (own.was = "none");
    const drop = kind === KIND.Trousers ? 1.155 : HANG;
    if (props.cloth !== own.was) {
      own.since = 0;
      if (own.was === "none") {
        // Off its rail, unless it comes with whoever carries it.
        const near = useShopping.getState().step === "rail" && props.hanger;
        if (near) (own.at.set(...props.from), own.turn.setFromAxisAngle(UP, props.fromTurn));
        else own.since = 9;
      }
      own.fromAt.copy(own.at);
      own.fromTurn.copy(own.turn);
      own.was = props.cloth;
      own.yaw = live.body.root.yaw - DISTRO.facing;
    }
    own.since += dt;
    const { goal, goalTurn } = own;
    if (props.cloth === "hand") {
      inHand(goal);
      const yaw = live.body.root.yaw - DISTRO.facing;
      // It swings after a turn.
      const by = Math.atan2(Math.sin(yaw - own.yaw), Math.cos(yaw - own.yaw)) / Math.max(dt, 0.004);
      own.yaw = yaw;
      own.pace += (-own.swing * 42 - own.pace * 3.4 + THREE.MathUtils.clamp(by, -4, 4) * 2.2) * dt;
      own.swing = THREE.MathUtils.clamp(own.swing + own.pace * dt, -0.35, 0.35);
      goalTurn.setFromAxisAngle(UP, yaw).multiply(own.flip.setFromAxisAngle(root.position.set(0, 0, 1), own.swing));
      goal.y -= 0.014;
      fold.value.set(0, 0, 0.36);
    } else {
      const { sides, hem, over, packed, bag } = props;
      own.middle = 1.08 + 0.18 * hem;
      goalTurn.copy(LYING).premultiply(own.flip.setFromAxisAngle(root.position.set(1, 0, 0), Math.PI * over));
      goal.set(TILL.x, TILL.top + 0.016 + 0.062 * over + 0.17 * Math.sin(Math.PI * over), TILL.z);
      if (packed > 0) {
        // Up on its edge, over the rim, and down inside.
        const [up, into] = [Math.min(1, packed * 1.7), Math.max(0, packed * 2.4 - 1.4)];
        goalTurn.premultiply(own.flip.setFromAxisAngle(root.position.set(1, 0, 0), (Math.PI / 2) * up));
        goal.set(TILL.x + (bag.x - TILL.x) * up, TILL.top + 0.05 + 0.54 * up - 0.4 * into, TILL.z + (bag.z - TILL.z) * up);
      }
      fold.value.set(sides, hem, 0.36 + (0.075 - 0.36) * Math.min(1, own.since / 0.35));
    }
    const k = Math.min(1, own.since / 0.38);
    const ease = k * k * (3 - 2 * k);
    own.at.lerpVectors(own.fromAt, goal, ease);
    own.turn.slerpQuaternions(own.fromTurn, goalTurn, ease);
    const lying = props.cloth === "counter";
    root.position.copy(own.at);
    root.quaternion.copy(own.turn);
    root.scale.setScalar(lying ? 1 - 0.16 * props.packed : 1);
    // On the counter its middle is where it lies, in a hand the hook.
    cloth.position.y = lying ? -drop + (drop - own.middle) * ease : -drop;
    hook.visible = !lying;
  });
  return <primitive object={parts.root} />;
}

// ---- The bag ----

const BAG = { wide: 0.32, tall: 0.34, deep: 0.14 };
function Bag() {
  const name = useToko((s) => s.shop?.name ?? "");
  const parts = useMemo(() => {
    const face = liveTexture(512, 544);
    const paper = inShop(new THREE.MeshStandardMaterial({ map: face.texture, roughness: 0.85, side: THREE.DoubleSide }));
    const plain = inShop(new THREE.MeshStandardMaterial({ color: "#b48a5a", roughness: 0.88, side: THREE.DoubleSide }));
    const cord = inShop(new THREE.MeshStandardMaterial({ color: "#1b1a19", roughness: 0.8 }));
    const root = new THREE.Group();
    const wall = (wide: number, tall: number, material: THREE.Material, x: number, y: number, z: number, turn: number, tip = 0) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), material);
      mesh.position.set(x, y, z);
      mesh.rotation.set(tip, turn, 0);
      root.add(mesh);
    };
    const { wide, tall, deep } = BAG;
    wall(wide, tall, paper, 0, tall / 2, deep / 2, 0);
    wall(wide, tall, paper, 0, tall / 2, -deep / 2, Math.PI);
    wall(deep, tall, plain, wide / 2, tall / 2, 0, Math.PI / 2);
    wall(deep, tall, plain, -wide / 2, tall / 2, 0, -Math.PI / 2);
    wall(wide, deep, plain, 0, 0.004, 0, 0, -Math.PI / 2);
    const loop = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.07, -0.03], [-0.062, 0.05], [0, 0.088], [0.062, 0.05], [0.07, -0.03]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 24, 0.0045, 6);
    for (const side of [1, -1]) {
      const mesh = new THREE.Mesh(loop, cord);
      mesh.position.set(0, tall, side * (deep / 2 - 0.004));
      // Both handles lean together, into one hand.
      mesh.rotation.x = -side * 0.62;
      root.add(mesh);
    }
    root.traverse((object) => {
      object.castShadow = object.receiveShadow = true;
      object.layers.enable(MIRRORED);
    });
    return { root, face, at: new THREE.Vector3(), was: "none", since: 9, from: new THREE.Vector3(), yaw: 0, fromYaw: 0 };
  }, []);
  useEffect(() => {
    const paint = () =>
      parts.face.redraw((ctx) => {
        ctx.fillStyle = "#b98f5e";
        ctx.fillRect(0, 0, 512, 544);
        ctx.fillStyle = "rgb(0 0 0 / 0.06)";
        for (let i = 0; i < 90; i++) ctx.fillRect((i * 137) % 512, (i * 71) % 544, 26, 1.5);
        ctx.fillStyle = "#171513";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `850 104px ${SIGN_FONT}`;
        ctx.fillText(name.toLowerCase(), 256, 262, 440);
        ctx.fillRect(196, 330, 120, 8);
      });
    paint();
    void document.fonts.ready.then(paint);
  }, [name, parts]);
  useFrame((_, delta) => {
    const { root, at } = parts;
    const { bag } = props;
    root.visible = bag.where !== "none";
    if (bag.where !== parts.was) {
      parts.from.copy(root.position);
      parts.fromYaw = parts.yaw;
      parts.since = 0;
      parts.was = bag.where;
    }
    if (!root.visible) return;
    parts.since += Math.min(delta, 0.05);
    if (bag.where === "hand") {
      inHand(at);
      at.y -= BAG.tall + 0.078;
      parts.yaw = live.body.root.yaw - DISTRO.facing + Math.PI / 2;
    } else {
      at.set(bag.x, bag.y, bag.z);
      parts.yaw = 0;
    }
    const k = bag.where === "hand" ? Math.min(1, parts.since / 0.25) : 1;
    root.position.lerpVectors(parts.from, at, k);
    root.rotation.y = parts.fromYaw * (1 - k) + parts.yaw * k;
  });
  return <primitive object={parts.root} />;
}

// ---- The shopkeeper ----

/** Metres from the shop's front; farther away its contents are not drawn, see REACH in Distro.tsx. */
const SEEN = 45;
const IDLE = { x: 2.75, z: -11.35 };
/** Minds the till, folds, packs, waves and says thank you. */
function Keeper() {
  const figure = useTownsfolk().sari!;
  const group = useRef<THREE.Group>(null);
  const bubble = useRef<THREE.Sprite>(null);
  const says = useShopping((s) => s.says);
  const own = useMemo(() => {
    const skeleton = createSkeleton();
    const mesh = new THREE.SkinnedMesh(withBones(figure.near.clone(), false), inShop(createFigureMaterial(figure, { dye: { value: new THREE.Color("#ffffff") } })));
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.layers.enable(MIRRORED);
    mesh.bind(skeleton, new THREE.Matrix4());
    const words = liveTexture(640, 248);
    return { skeleton, mesh, body: createBody(), motion: createMotion(), feel: createFeel(), at: { ...IDLE }, words, material: new THREE.SpriteMaterial({ map: words.texture, transparent: true, depthTest: false, fog: false, toneMapped: false }) };
  }, [figure]);
  useEffect(() => {
    if (!says) return;
    own.words.redraw((ctx) => {
      ctx.clearRect(0, 0, 640, 248);
      ctx.font = `850 66px ${SIGN_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // Two lines, or it would not fit on an upright phone.
      const at = says.lastIndexOf(" at ");
      const lines = at < 0 ? [says] : [says.slice(0, at), says.slice(at + 1)];
      const wide = Math.min(632, Math.max(...lines.map((line) => ctx.measureText(line).width)) + 56);
      ctx.fillStyle = "#fbfaf6";
      ctx.beginPath();
      ctx.roundRect(320 - wide / 2, 8, wide, 188, 26);
      ctx.moveTo(296, 194);
      ctx.lineTo(320, 240);
      ctx.lineTo(348, 194);
      ctx.fill();
      ctx.fillStyle = "#17191b";
      lines.forEach((line, i) => ctx.fillText(line, 320, 102 + (i - (lines.length - 1) / 2) * 76, 580));
    });
  }, [says, own]);
  useFrame(({ clock, camera }, delta) => {
    // Nobody sees her from the street, so she costs nothing there.
    if (Math.hypot(camera.position.x - DISTRO.x, camera.position.z - DISTRO.z) > SEEN) return;
    const dt = Math.min(delta, 0.05);
    const { body, motion, at, skeleton } = own;
    const { step } = useShopping.getState();
    const busy = useWorld.getState().mode === "fitting" && (step === "till" || step === "thanks" || step === "done");
    const goal = busy ? TILL.keeper : IDLE;
    const [dx, dz] = [goal.x - at.x, goal.z - at.z];
    const far = Math.hypot(dx, dz);
    const pace = far > 0.03 ? Math.min(0.9, far / 0.2) : 0;
    const [vx, vz] = pace ? [(dx / far) * pace, (dz / far) * pace] : [0, 0];
    at.x += vx * dt;
    at.z += vz * dt;
    stepMotion(motion, { speed: pace, wants: pace > 0.3, lift: 0, rise: 0, pivot: false, boarding: null, seated: false, social: props.greets ? "greet" : null }, dt);
    const looks = busy ? 0 : Math.sin(clock.elapsedTime * 0.35) * 0.16;
    const holds = props.keeper.map((spot, side) => spot && keeperGrip(spot, side as 0 | 1, { ...at, yaw: body.root.yaw })) as [Grip | null, Grip | null];
    // Bends over the counter for what is far down on it.
    const reach = holds.some(Boolean) ? 0.55 : 0;
    stepBody(body, { x: at.x, z: at.z, vx, vz, lift: 0, rise: 0, facing: Math.PI + looks, state: motion.state, since: motion.since, wants: pace > 0.3, tall: 1, broad: 1, feel: own.feel, holds, reach, reachLow: 1.05 }, () => FLOOR, dt);
    group.current?.position.set(body.root.x, body.root.y, body.root.z);
    group.current?.rotation.set(0, body.root.yaw, 0);
    skeleton.bones.forEach((bone, i) => {
      bone.position.copy(body.places[i]!);
      bone.quaternion.copy(body.turns[i]!);
    });
    if (bubble.current) bubble.current.visible = Boolean(says);
  });
  return (
    <>
      <group ref={group}>
        {own.skeleton.bones.map((bone) => (
          <primitive key={bone.name} object={bone} />
        ))}
        <primitive object={own.mesh} />
      </group>
      <sprite ref={bubble} material={own.material} position={[TILL.keeper.x, 2.2, TILL.keeper.z]} scale={[1.5, 0.58, 1]} visible={false} renderOrder={6} />
    </>
  );
}

export function Shopping({ hanger }: { hanger: THREE.BufferGeometry }) {
  const chosen = useShopping((s) => s.chosen);
  return (
    <>
      <Keeper />
      <Bag />
      {chosen && <Garment product={chosen.product} colour={chosen.colour} hanger={hanger} />}
    </>
  );
}
