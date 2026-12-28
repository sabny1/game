// The player's own character, seen from behind while on foot.
// Rider.tsx works out where every bone goes, before it moves the camera; here they only get there.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { useAccount } from "../account/account.ts";
import { KIND, type Kind } from "../chain/toko.ts";
import type { Body as Moving } from "./body.ts";
import { type Body, buildOf } from "../shop/fit.ts";
import { type Print, printOf } from "../shop/prints.ts";
import { type Garment, PIECES, useWardrobe } from "../shop/wardrobe.ts";
import { MIRRORED } from "./distro.ts";
import { createSkeleton } from "./film.ts";
import { inShop } from "./distroLight.ts";
import { draped, LOOSE, type Loose } from "./drape.ts";
import { closed, HAND_BONES, handShape, poseHand, wrap } from "./hand.ts";
import { hands } from "./hands.ts";
import { feel } from "./feel.ts";
import { quality } from "./pace.ts";
import { BEADS, createFigureMaterial, type Figure, useClothes, usePlayer, withHands } from "./people.ts";
import { printed } from "./print.ts";
import { sheltered } from "./shelter.ts";
import { isWhole } from "./PlainCar.tsx";
import { live, useWorld } from "./world.ts";

/** Closer than this the camera would look inside the head. */
const TOO_CLOSE = 0.65;

/** The garments as modelled: centimetres around and long, the height they hang from, and where their sleeves end. */
export const CUT: Record<Kind, { around: number; length: number; from: number; sleeve: number }> = {
  [KIND.Tee]: { around: 114, length: 70, from: 1.42, sleeve: 1.1 },
  [KIND.Shirt]: { around: 113, length: 74, from: 1.42, sleeve: 0.9 },
  [KIND.Sweater]: { around: 116, length: 69, from: 1.42, sleeve: 0.9 },
  [KIND.Trousers]: { around: 82, length: 103, from: 0.98, sleeve: 0 },
};

/** Moves with the skeleton, and shows up in the mirror. */
export function Piece({ figure, skeleton, dye, fit, tight, trousers = false, loose, print = null }: { figure: Figure; skeleton: THREE.Skeleton; dye: THREE.Color; fit?: THREE.Vector4; tight?: { value: number }; trousers?: boolean; loose?: Loose; print?: Print | null }) {
  const uniforms = useMemo(() => ({ dye: { value: dye }, ...(fit && { fit: { value: fit } }), ...(tight && { tight }), sweat }), [Boolean(fit), tight]);
  uniforms.dye.value = dye;
  if (fit && uniforms.fit) uniforms.fit.value = fit;
  const mesh = useMemo(() => {
    const shape = withHands(figure.near, trousers);
    const { skin } = shape.userData as { skin?: THREE.Vector2 };
    const plain = sheltered(createFigureMaterial(figure, { ...uniforms, ...(skin && { skin: { value: skin }, bareTo: Math.max(0.945, (loose?.[2] ?? 0) - 0.045) }) }));
    const inked = print ? printed(plain, print) : plain;
    const made = new THREE.SkinnedMesh(shape, inShop(loose ? draped(inked, loose) : inked));
    made.frustumCulled = false;
    made.castShadow = made.receiveShadow = true;
    made.layers.enable(MIRRORED);
    made.bind(skeleton, new THREE.Matrix4());
    return made;
  }, [figure, skeleton, uniforms, trousers, loose, print]);
  return <primitive object={mesh} />;
}

/** Something from the shop, in its colour and size, on this body. */
export function Worn({ garment: { kind, rgb, size }, body, skeleton }: { garment: Garment; body: Body; skeleton: THREE.Skeleton }) {
  const figure = useClothes()[PIECES[kind]]!;
  const dye = useMemo(() => new THREE.Color(rgb), [rgb]);
  const fit = useMemo(() => {
    const { tall, broad } = buildOf(body);
    const cut = CUT[kind];
    // Cloth cannot be smaller than who is in it; the advice says when it is too tight.
    const around = Math.max(size.around, kind === KIND.Trousers ? body.waist : body.chest + 8);
    const wider = (around / broad - cut.around) / 100 / (2 * Math.PI);
    return new THREE.Vector4(THREE.MathUtils.clamp(wider, -0.02, 0.09), THREE.MathUtils.clamp(size.length / cut.length / tall, 0.8, 1.25), cut.from, cut.sleeve);
  }, [kind, size, body]);
  return <Piece figure={figure} skeleton={skeleton} dye={dye} fit={fit} trousers={kind === KIND.Trousers} loose={HANGS[kind]} print={printOf(kind, rgb)} />;
}
const HANGS: Record<Kind, Loose> = { [KIND.Tee]: LOOSE.tee, [KIND.Shirt]: LOOSE.shirt, [KIND.Sweater]: LOOSE.sweater, [KIND.Trousers]: LOOSE.trousers };
/** How wet the player is, for the skin and the cloth. Simple pictures do without. */
const sweat = { value: 0 };

/** Both hands, on bones of their own. Their colour is that of the bare skin in the picture of the figure. `of` is somebody else, with empty hands. */
export function Hands({ figure, size, of }: { figure: Figure; size: number; of?: Moving }) {
  const parts = useMemo(() => {
    const { skin } = withHands(figure.near, false).userData as { skin: THREE.Vector2 };
    const material = new THREE.MeshStandardMaterial({ envMapIntensity: 1.1 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { colours: { value: figure.colour }, surfaces: { value: figure.surface }, skin: { value: skin }, sweat });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 tint;\nattribute float shine;\nvarying vec4 tone;\nvarying vec3 bare;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntone = vec4(tint, shine);\nbare = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform sampler2D colours, surfaces;\nuniform vec2 skin;\nuniform float sweat;\nvarying vec4 tone;\nvarying vec3 bare;\n${BEADS}`)
        .replace("#include <map_fragment>", "diffuseColor.rgb *= textureLod(colours, skin, 0.0).rgb * tone.rgb;")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(textureLod(surfaces, skin, 0.0).b, 0.3, tone.a);\nif (sweat > 0.02) roughnessFactor = mix(roughnessFactor, 0.32 - 0.14 * beads(bare * 190.0), sweat * 0.6);");
    };
    material.customProgramCacheKey = () => "hands";
    const skinned = inShop(sheltered(material));
    return ([0, 1] as const).map((side) => {
      const bones = Array.from({ length: HAND_BONES }, () => Object.assign(new THREE.Bone(), { matrixAutoUpdate: false }));
      const mesh = new THREE.SkinnedMesh(handShape(side), skinned);
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.layers.enable(MIRRORED);
      mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
      return { side, bones, mesh, angles: closed(0.1), firm: 0 };
    });
  }, [figure]);
  useFrame((_, delta) => {
    const ease = 1 - Math.exp(-Math.min(delta, 0.1) * 13);
    const { handPlaces, handTurns, closes } = of ?? live.body;
    const wet = quality.effects ? feel.sweat : 0;
    if (!of) sweat.value += (wet - sweat.value) * ease;
    for (const part of parts) {
      const { side, bones, angles } = part;
      const thing = of ? null : hands.things[side];
      const goal = thing ? wrap(thing) : closed(closes[side]);
      goal.forEach((digit, i) => digit.forEach((angle, k) => (angles[i]![k]! += (angle - angles[i]![k]!) * ease)));
      part.firm += ((thing || closes[side] > 0.4 ? 1 : 0) - part.firm) * ease;
      poseHand(bones.map(({ matrix }) => matrix), side, handPlaces[side * 3]!, handTurns[side * 3]!, angles, part.firm, size);
      for (const bone of bones) bone.matrixWorldNeedsUpdate = true;
    }
  });
  return (
    <>
      {parts.flatMap(({ bones }) => bones).map((bone) => (
        <primitive key={bone.uuid} object={bone} />
      ))}
      {parts.map(({ side, mesh }) => (
        <primitive key={side} object={mesh} />
      ))}
    </>
  );
}
export const PLAIN = new THREE.Color("#4a4c52");

export function Player() {
  const character = useAccount((s) => s.character) ?? "man";
  const figures = usePlayer(character);
  const { body: build, top, bottom } = useWardrobe();
  const group = useRef<THREE.Group>(null);
  const skeleton = useMemo(() => createSkeleton(true), []);
  const tight = useMemo(() => ({ value: 0 }), []);
  const own = (name: string) => <Piece figure={figures[name]!} skeleton={skeleton} dye={PLAIN} trousers={name === "own-bottom"} loose={name === "own-bottom" ? LOOSE.trousers : name === "own-top" ? (character === "woman" ? LOOSE.sweater : LOOSE.tee) : undefined} {...(name === "self" && { tight })} />;

  useFrame(({ camera }) => {
    const mesh = group.current;
    if (!mesh) return;
    const { mode, throughEyes } = useWorld.getState();
    const { places, turns, handPlaces, handTurns } = live.body;
    const { figure, carried, cab, film } = live;
    const away = Math.hypot(camera.position.x - figure.elements[12]!, camera.position.z - figure.elements[14]!);
    // Through their own eyes one sees what holds the wheel and what sits in the seat, but no head.
    const inside = throughEyes && !film && Boolean(carried);
    // The cars without an inside hide whoever climbs in.
    const hidden = !isWhole(live.car.spec.id) && (mode === "driving" || (live.board?.into === "car" && !live.board.path.length && live.board.along > 0.4));
    const about = mode === "walking" || mode === "riding" || mode === "driving";
    mesh.visible = film ? film.player !== false : mode === "fitting" || (about && (inside || (!throughEyes && !hidden && away > TOO_CLOSE)));
    if (!mesh.visible) return;
    mesh.matrix.copy(figure);
    mesh.matrixWorldNeedsUpdate = true;
    skeleton.bones.forEach((bone, i) => {
      const hand = i - places.length;
      bone.position.copy(hand < 0 ? places[i]! : handPlaces[hand]!);
      bone.quaternion.copy(hand < 0 ? turns[i]! : handTurns[hand]!);
      if (bone.name === "head") bone.scale.setScalar(inside ? 0.001 : 1);
    });
    tight.value = cab.helmet >= 1 ? 1 : 0;
  });

  return (
    <group ref={group} name="player" visible={false} matrixAutoUpdate={false}>
      {skeleton.bones.map((bone) => (
        <primitive key={bone.name} object={bone} />
      ))}
      {own("self")}
      <Hands figure={figures["own-top"]!} size={character === "woman" ? 0.93 : 1} />
      {/* The old clothes stay on until the new ones are here. */}
      <Suspense fallback={own("own-top")}>{top ? <Worn garment={top} body={build} skeleton={skeleton} /> : own("own-top")}</Suspense>
      <Suspense fallback={own("own-bottom")}>{bottom ? <Worn garment={bottom} body={build} skeleton={skeleton} /> : own("own-bottom")}</Suspense>
    </group>
  );
}
