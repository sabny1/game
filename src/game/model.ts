// Models from files. What only the reading needed is let go afterwards: all files together are
// more than 50 MB, and an iPhone shuts a page that keeps too much.
import { useGLTF } from "@react-three/drei";
import type { Group, Material, Mesh, Texture } from "three";
import { shrunk } from "./textures.ts";
import { isLowPower } from "./world.ts";

interface Loaded { scene: Group; parser?: unknown }
/** Pictures of clothes and faces are this wide on a phone, in dots. */
const WIDE = 512;
async function shrinkPictures(scene: Group) {
  const pictures = new Set<Texture["source"]>();
  scene.traverse((object) => {
    const material = (object as Mesh).material as Material | undefined;
    for (const value of Object.values(material ?? {})) if ((value as Texture | null)?.isTexture) pictures.add((value as Texture).source);
  });
  await Promise.all([...pictures].map(async (picture) => (picture.data = await shrunk(picture.data as ImageBitmap, WIDE))));
}
const phone = () => ({ name: "phone", afterRoot: ({ scene }: Loaded) => shrinkPictures(scene) });
const extend = (loader: unknown) => {
  if (isLowPower) (loader as { register(plugin: typeof phone): void }).register(phone);
};

function tidy(file: Loaded) {
  if (file.parser) file.parser = undefined;
  return file;
}
export const useModel = (path: string) => tidy(useGLTF(path, false, true, extend) as unknown as Loaded);
export const useModels = (paths: string[]) => (useGLTF(paths, false, true, extend) as unknown as Loaded[]).map(tidy);
const early = new Set<string>();
export const preloadModel = (path: string) => {
  early.add(path);
  useGLTF.preload(path, false, true, extend);
};
let first: string[] | undefined;
/**
 * Waits for everything asked for so far. React throws away what a part has built whenever one
 * beside it still waits for its file, and then starts over: the town was built seven times.
 */
export const useFirstModels = () => useModels((first ??= [...early]));
/** Phones get these without their fullest shape: scripts/phone-models.mjs. */
export const modelFile = (name: "places" | "kampung" | "vehicles") => `/models/${name}${isLowPower ? "-phone" : ""}.glb`;
