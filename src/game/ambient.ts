// The light that comes from all sides, made from the painted sky. The usual tool does all of it
// at once, which on weak graphics is a hitch every few seconds. This one does one size at a time.
import * as THREE from "three";

interface Maker { render(target: THREE.WebGLCubeRenderTarget, size: number, material: THREE.Material): void }
interface Inside {
  _cubeMapGenerator: Maker;
  _applyPMREM(target: THREE.WebGLCubeRenderTarget): void;
}

export function createAmbient(gl: THREE.WebGLRenderer) {
  const tool = new THREE.PMREMGenerator(gl);
  // The inside of the version in package.json. Without these parts it is made the usual way.
  const inside = tool as unknown as Partial<Inside>;
  const { _cubeMapGenerator: maker, _applyPMREM: apply } = inside;
  const split = Boolean(maker?.render && apply);
  let only = -1;
  let target: THREE.WebGLCubeRenderTarget | null = null;
  let at = 0;
  if (split) {
    const render = maker!.render.bind(maker);
    maker!.render = (to, size, material) => void ((only < 0 || only === size) && render(to, size, material));
    inside._applyPMREM = (to) => void ([target, at] = [to, 0]);
  }
  const sizes = () => target!.texture.mipmaps!.length;
  return {
    /** Begins with a painted sky. `spare` is used again when given. */
    begin(sky: THREE.CubeTexture, spare: THREE.WebGLCubeRenderTarget | null) {
      const made = tool.fromCubemap(sky, spare as never) as unknown as THREE.WebGLCubeRenderTarget;
      if (!split) [target, at] = [made, Infinity];
    },
    /** Makes the next size. Gives the light once the last one is there. */
    step(): THREE.WebGLCubeRenderTarget | null {
      if (at < sizes()) {
        only = at++;
        apply!.call(tool, target!);
        only = -1;
      }
      return at < sizes() ? null : target;
    },
    dispose: () => tool.dispose(),
  };
}
