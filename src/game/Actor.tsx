// One of the townsfolk with a skeleton, for a scene. The crowd in the streets has none.
import { useMemo } from "react";
import * as THREE from "three";
import { createFigureMaterial, useTownsfolk, withBones } from "./people.ts";

/** `who` is a name from LOOKS in crowd.ts. Suspends until the models are there. Put it in a group to place it; it faces -z. */
export function Actor({ who, skeleton, colour = "#ffffff" }: { who: string; skeleton: THREE.Skeleton; colour?: string }) {
  const figure = useTownsfolk()[who];
  if (!figure) throw new Error(`Nobody is called ${who}`);
  const mesh = useMemo(() => {
    const made = new THREE.SkinnedMesh(withBones(figure.near.clone(), false), createFigureMaterial(figure, { dye: { value: new THREE.Color(colour) } }));
    made.frustumCulled = false;
    made.castShadow = made.receiveShadow = true;
    made.bind(skeleton, new THREE.Matrix4());
    return made;
  }, [figure, skeleton, colour]);
  return (
    <group>
      {skeleton.bones.map((bone) => (
        <primitive key={bone.name} object={bone} />
      ))}
      <primitive object={mesh} />
    </group>
  );
}
