// Pictures of the street for window glass. One of six faces is taken at a time, into
// a picture nobody is looking at yet; when all six are done the two change places.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { street, streetSeen } from "./glass.ts";
import { hourNow } from "./clock.ts";
import { quality } from "./pace.ts";
import { isLowPower, useWorld } from "./world.ts";

const PIXELS = 256;
/** Metres walked, or hours passed, before windows need a new picture. */
const STALE = { metres: 7, hours: 0.25 };

/**
 * On a phone windows only mirror the sky. Drawing the street for them would need a second
 * version of nearly every shader, and hold the game up for seconds at its start.
 */
export function StreetMirror() {
  return isLowPower ? <NoMirror /> : <Mirror />;
}
function NoMirror() {
  const blank = useMemo(() => new THREE.WebGLCubeRenderTarget(1), []);
  street.value ??= blank.texture;
  useEffect(
    () => () => {
      street.value = null;
      blank.dispose();
    },
    [blank],
  );
  return null;
}

function Mirror() {
  const gl = useThree((state) => state.gl);
  const tools = useMemo(() => {
    const make = () => new THREE.WebGLCubeRenderTarget(PIXELS, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const targets = [make(), make()] as const;
    const rig = new THREE.CubeCamera(0.4, 420, targets[0]);
    rig.coordinateSystem = gl.coordinateSystem;
    rig.updateCoordinateSystem();
    return { targets, rig, turn: 0, face: 6, tick: 0, at: new THREE.Vector3(Infinity, 0, 0), hour: -9 };
  }, [gl]);
  useEffect(
    () => () => {
      streetSeen.value = 0;
      street.value = null;
      for (const target of tools.targets) target.dispose();
    },
    [tools],
  );
  // Shaders need some cube to read from before the first picture is ready.
  street.value ??= tools.targets[1].texture;

  useFrame(({ scene, camera }) => {
    if (!useWorld.getState().ready) return;
    if (tools.face === 6) {
      const far = Math.hypot(camera.position.x - tools.at.x, camera.position.z - tools.at.z);
      const slack = quality.effects ? 1 : 4;
      if (far < STALE.metres * slack && Math.abs(hourNow() - tools.hour) < STALE.hours * slack) return;
      tools.at.copy(camera.position);
      tools.hour = hourNow();
      tools.rig.position.set(camera.position.x, Math.max(2.4, camera.position.y), camera.position.z);
      tools.rig.updateMatrixWorld(true);
      tools.face = 0;
    }
    if (++tools.tick % (quality.effects ? 3 : 8)) return;
    const target = tools.targets[tools.turn]!;
    const before = gl.getRenderTarget();
    // Mipmaps are wanted once, after the last face.
    target.texture.generateMipmaps = tools.face === 5;
    gl.setRenderTarget(target, tools.face);
    gl.clear();
    gl.render(scene, tools.rig.children[tools.face] as THREE.PerspectiveCamera);
    gl.setRenderTarget(before);
    if (++tools.face < 6) return;
    street.value = target.texture;
    streetSeen.value = 1;
    tools.turn = 1 - tools.turn;
  });
  return null;
}
