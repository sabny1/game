// The player's own character, seen from behind while on foot.
// Rider.tsx works out where every bone goes, before it moves the camera; here they only get there.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { useAccount } from "../account/account.ts";
import { KIND, type Kind } from "../chain/toko.ts";
import { type Body, buildOf } from "../shop/fit.ts";
import { type Garment, PIECES, useWardrobe } from "../shop/wardrobe.ts";
import { MIRRORED } from "./distro.ts";
import { createSkeleton } from "./film.ts";
import { inShop } from "./distroLight.ts";
import { createFigureMaterial, type Figure, useClothes, usePlayer, withHands } from "./people.ts";
import { live, useWorld } from "./world.ts";

/** Closer than this the camera would look inside the head. */
const TOO_CLOSE = 0.65;

/** The garments as modelled: centimetres around and long, the height they hang from, and where their sleeves end. */
const CUT: Record<Kind, { around: number; length: number; from: number; sleeve: number }> = {
  [KIND.Tee]: { around: 114, length: 70, from: 1.42, sleeve: 1.1 },
  [KIND.Shirt]: { around: 113, length: 74, from: 1.42, sleeve: 0.9 },
  [KIND.Sweater]: { around: 116, length: 69, from: 1.42, sleeve: 0.9 },
  [KIND.Trousers]: { around: 82, length: 103, from: 0.98, sleeve: 0 },
};

/** Moves with the skeleton, and shows up in the mirror. */
function Piece({ figure, skeleton, dye, fit, tight, trousers = false }: { figure: Figure; skeleton: THREE.Skeleton; dye: THREE.Color; fit?: THREE.Vector4; tight?: { value: number }; trousers?: boolean }) {
  const uniforms = useMemo(() => ({ dye: { value: dye }, ...(fit && { fit: { value: fit } }), ...(tight && { tight }) }), [Boolean(fit), tight]);
  uniforms.dye.value = dye;
  if (fit && uniforms.fit) uniforms.fit.value = fit;
  const mesh = useMemo(() => {
    const shape = withHands(figure.near, trousers);
    const { skin } = shape.userData as { skin?: THREE.Vector2 };
    const made = new THREE.SkinnedMesh(shape, inShop(createFigureMaterial(figure, { ...uniforms, ...(skin && { skin: { value: skin } }) })));
    made.frustumCulled = false;
    made.castShadow = made.receiveShadow = true;
    made.layers.enable(MIRRORED);
    made.bind(skeleton, new THREE.Matrix4());
    return made;
  }, [figure, skeleton, uniforms, trousers]);
  return <primitive object={mesh} />;
}

/** Something from the shop, in its colour and size, on this body. */
function Worn({ garment: { kind, rgb, size }, body, skeleton }: { garment: Garment; body: Body; skeleton: THREE.Skeleton }) {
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
  return <Piece figure={figure} skeleton={skeleton} dye={dye} fit={fit} trousers={kind === KIND.Trousers} />;
}
const PLAIN = new THREE.Color("#4a4c52");

export function Player() {
  const figures = usePlayer(useAccount((s) => s.character) ?? "man");
  const { body: build, top, bottom } = useWardrobe();
  const group = useRef<THREE.Group>(null);
  const skeleton = useMemo(() => createSkeleton(true), []);
  const tight = useMemo(() => ({ value: 0 }), []);
  const own = (name: string) => <Piece figure={figures[name]!} skeleton={skeleton} dye={PLAIN} trousers={name === "own-bottom"} {...(name === "self" && { tight })} />;

  useFrame(({ camera }) => {
    const mesh = group.current;
    if (!mesh) return;
    const { mode, throughEyes, page } = useWorld.getState();
    const { places, turns, handPlaces, handTurns } = live.body;
    const { figure, carried, cab, film } = live;
    const away = Math.hypot(camera.position.x - figure.elements[12]!, camera.position.z - figure.elements[14]!);
    // Through their own eyes one sees what holds the wheel and what sits in the seat, but no head.
    const inside = throughEyes && !film && Boolean(carried);
    const about = mode === "walking" || mode === "riding" || mode === "driving";
    mesh.visible = film ? film.player !== false : mode === "fitting" ? page === "racks" : about && (inside || (!throughEyes && away > TOO_CLOSE));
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
      {/* The old clothes stay on until the new ones are here. */}
      <Suspense fallback={own("own-top")}>{top ? <Worn garment={top} body={build} skeleton={skeleton} /> : own("own-top")}</Suspense>
      <Suspense fallback={own("own-bottom")}>{bottom ? <Worn garment={bottom} body={build} skeleton={skeleton} /> : own("own-bottom")}</Suspense>
    </group>
  );
}
