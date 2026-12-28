import { createAmbient } from "./ambient.ts";
import { pace, quality } from "./pace.ts";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { inHall } from "./cafe.ts";
import { inDistro } from "./distro.ts";
import { hourNow } from "./clock.ts";
import { indoors, onDrive } from "./home.ts";
import { beam, day, setLight, setWet, sky as air, weather } from "./light.ts";
import { NORTH } from "./layout.ts";
import { insideOf } from "./interiors.ts";
import { inGallery, inMuseum } from "./museum.ts";
import { air as now } from "./weather.ts";
import { isLowPower, live } from "./world.ts";

const vertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Sky at sunset, clouds lit from below, the volcanoes, and wet ground below the horizon. */
const fragment = /* glsl */ `
  uniform vec3 haze, middle, near, top, dark, darkNear, lit, litNear, ground;
  uniform vec3 sunGlow;
  uniform vec3 sunward;
  uniform vec3 moon;
  uniform float stars;
  uniform float overcast;
  uniform float north;
  uniform float grounded;
  varying vec3 vDir;
  uniform sampler2D specks;
  float soft(vec2 p) {
    vec2 f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    // Four neighbours in one look.
    vec4 v = texelFetch(specks, ivec2(floor(p)) & 255, 0);
    return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y);
  }
  float billows(vec2 p) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 7; i++) {
      sum += soft(p) * size;
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      size *= 0.5;
    }
    return sum;
  }
  float summit(float azimuth, float at, float wide, float high) {
    float off = abs(atan(sin(azimuth - at), cos(azimuth - at))) / wide;
    return high * max(0.0, 1.0 - pow(off, 0.82));
  }
  /** The volcanoes around Malang, roughly where they stand. North is 0, east positive. */
  float ridge(float a) {
    float rough = sin(a * 31.0) * 0.004 + sin(a * 67.0 + 1.3) * 0.0025 + sin(a * 143.0) * 0.0013;
    float high = 0.026 + sin(a * 5.0) * 0.006;
    high = max(high, summit(a, -0.42, 0.62, 0.165)); // Arjuno and Welirang
    high = max(high, summit(a, -0.66, 0.4, 0.135));
    high = max(high, summit(a, -1.5, 0.75, 0.135)); // Kawi, Butak, Panderman
    high = max(high, summit(a, -1.83, 0.5, 0.115));
    high = max(high, summit(a, 1.35, 0.9, 0.07)); // Tengger
    high = max(high, summit(a, 1.95, 0.42, 0.13)); // Semeru
    return high + rough;
  }
  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    float facing = max(dot(dir, sunward), 0.0);
    float side = dot(normalize(dir.xz + 1e-5), normalize(sunward.xz + 1e-4)) * 0.5 + 0.5;
    side = clamp(side, 0.0, 1.0);
    // High in the sky the sun warms every side alike.
    float low = 1.0 - smoothstep(0.45, 0.95, sunward.y) * 0.8;
    vec3 rim = mix(haze * 1.1, sunGlow * mix(1.0, 1.35, low), pow(side, 2.6) * low);
    vec3 colour = mix(rim, mix(middle, near, pow(side, 3.0) * low), smoothstep(0.0, 0.2, up));
    colour = mix(colour, top, smoothstep(0.1, 0.75, up));
    float shining = smoothstep(-0.06, 0.03, sunward.y);
    colour += sunGlow * (pow(facing, 9.0) * 0.45 + pow(facing, 120.0) * 2.4) * shining + vec3(9.0, 7.0, 4.5) * smoothstep(0.9993, 0.9997, facing) * shining;
    // Night: a few bright stars among many faint ones, thickest along the Milky Way.
    if (stars > 0.0) {
      float band = exp(-pow(dot(dir, normalize(vec3(0.62, 0.35, 0.7))) * 4.2, 2.0));
      float dust = soft(dir.xz * 9.0 + dir.y * 7.0);
      vec3 night = vec3(0.075, 0.085, 0.13) * band * (0.35 + dust * 0.9);
      for (int k = 0; k < 2; k++) {
        vec3 cell = dir * (k == 0 ? 70.0 : 170.0);
        vec3 seat = floor(cell);
        float star = fract(sin(dot(seat, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        vec3 spot = 0.3 + 0.4 * fract(star * vec3(731.0, 1277.0, 2239.0));
        float shape = smoothstep(k == 0 ? 0.13 : 0.24, 0.0, length(fract(cell) - spot));
        vec3 tint = mix(vec3(1.0, 0.8, 0.6), vec3(0.72, 0.84, 1.0), fract(star * 523.0));
        night += tint * shape * step((k == 0 ? 0.985 : 0.982) - band * 0.012, star) * (k == 0 ? 3.4 : 1.1) * (0.35 + fract(star * 911.0));
      }
      colour += night * stars * smoothstep(0.02, 0.22, up);
      // The moon, a little larger than life, with its grey seas and a pale ring.
      float by = max(dot(dir, moon), 0.0);
      vec3 across = normalize(cross(moon, vec3(0.0, 1.0, 0.0)));
      vec2 disc = vec2(dot(dir, across), dot(dir, cross(across, moon))) / 0.03;
      float seas = smoothstep(0.42, 0.68, billows(disc * 1.3 + 4.0));
      vec3 face = vec3(3.4, 3.3, 3.0) * (1.0 - seas * 0.5) * (1.0 - 0.25 * dot(disc, disc));
      colour += stars * vec3(0.16, 0.2, 0.3) * (pow(by, 220.0) + pow(by, 24.0) * 0.3);
      colour = mix(colour, face, stars * step(0.0, dot(dir, moon)) * smoothstep(1.03, 0.94, length(disc)));
    }
    // A broken layer of clouds. A low sun reaches their undersides.
    vec2 at = dir.xz / (up + 0.13) + 3.7;
    vec2 torn = at * vec2(0.75, 1.35);
    float puff = billows(torn);
    float cover = mix(smoothstep(0.43, 0.66, puff), 1.0, overcast * 0.94) * smoothstep(0.02, 0.14, up) * (1.0 - stars * 0.55);
    float shone = clamp(0.45 + (puff - billows(torn + sunward.xz * 0.2)) * 3.4, 0.0, 1.0);
    vec3 cloud = mix(mix(dark, darkNear, pow(side, 2.0)), mix(lit, litNear, pow(side, 1.6)), shone * mix(1.0, 0.45, smoothstep(0.25, 0.9, up) * low));
    colour = mix(colour, mix(rim, cloud, smoothstep(0.0, 0.16, up)), cover * 0.93);
    float height = ridge(atan(dir.x, -dir.z) + north);
    vec3 slope = mix(rim * 0.62, top * 0.9 + 0.02 * low, clamp(dir.y * 6.0, 0.0, 0.65));
    colour = mix(colour, slope, smoothstep(height + 0.0022, height - 0.0022, dir.y));
    // Only the ambient light sees this part: asphalt and walls in the sun.
    colour = mix(colour, ground, smoothstep(0.0, -0.08, dir.y) * grounded);
    gl_FragColor = vec4(colour, 1.0);
  }
`;

/** Chance, thrown once: each dot with those to its right, above it, and across. */
function createSpecks() {
  const N = 256;
  let seed = 7;
  const chance = Uint8Array.from({ length: N * N }, () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24);
  const data = new Uint8Array(N * N * 4);
  const at = (x: number, y: number) => chance[(y % N) * N + (x % N)]!;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data.set([at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)], (y * N + x) * 4);
  const texture = new THREE.DataTexture(data, N, N);
  texture.needsUpdate = true;
  return texture;
}
const specks = { value: null as THREE.DataTexture | null };

/**
 * Clouds take many steps to compute, so the sky is drawn onto a cube, once in a while: one
 * piece in each frame on a spare cube, which then takes the place of the one in use.
 */
function createPainter(size: number, ground: boolean, across: number) {
  specks.value ??= createSpecks();
  const cubes = [0, 1].map(() => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })) as [THREE.WebGLCubeRenderTarget, THREE.WebGLCubeRenderTarget];
  const box = new THREE.BoxGeometry(10, 10, 10);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air, specks, grounded: { value: ground ? 1 : 0 }, north: { value: NORTH }, sunGlow: day.sunGlow, sunward: day.sunward },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: THREE.BackSide,
    depthTest: false,
  });
  const scene = new THREE.Scene().add(new THREE.Mesh(box, material));
  const camera = new THREE.CubeCamera(0.1, 20, cubes[0]);
  let shown = 0;
  return {
    texture: () => cubes[shown]!.texture,
    /** All at once, for the first picture. */
    paint(gl: THREE.WebGLRenderer) {
      camera.renderTarget = cubes[shown]!;
      camera.update(gl, scene);
    },
    /** How many pieces make the whole sky. */
    pieces: 6 * across * across,
    piece(gl: THREE.WebGLRenderer, k: number) {
      const spare = cubes[1 - shown]!;
      const before = gl.getRenderTarget();
      const [side, part, edge] = [Math.floor(k / across / across), k % (across * across), size / across];
      // Smaller copies are made once, after the last piece.
      spare.texture.generateMipmaps = k === 6 * across * across - 1;
      spare.scissorTest = true;
      spare.scissor.set((part % across) * edge, Math.floor(part / across) * edge, edge, edge);
      const { autoClear } = gl;
      gl.autoClear = false;
      gl.setRenderTarget(spare, side);
      gl.render(scene, camera.children[side] as THREE.PerspectiveCamera);
      spare.scissorTest = false;
      gl.setRenderTarget(before);
      gl.autoClear = autoClear;
    },
    swap: () => void (shown = 1 - shown),
    dispose: () => [...cubes, box, material].forEach((thing) => thing.dispose()),
  };
}

const dome = {
  vertexShader: vertex,
  fragmentShader: /* glsl */ `
    uniform samplerCube sky;
    varying vec3 vDir;
    void main() {
      gl_FragColor = vec4(textureCube(sky, vec3(-vDir.x, vDir.yz)).rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

const SHADOW_REACH = isLowPower ? 30 : 55;

/** How thick the air is on a dry day. */
const HAZE = 0.0024;
/** One minute in the game, in hours. The sun moves a quarter of a degree in that time. */
const MINUTE = 1 / 60;

/** Sky, haze and a sun or moon whose shadows follow the camera. */
export function Sky() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const ball = useRef<THREE.Mesh>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const tools = useMemo(
    () => ({ // Weak graphics paint a smaller sky, in smaller pieces.
      view: isLowPower || pace.level > 2 ? createPainter(512, false, 2) : createPainter(1024, false, 1), light: createPainter(128, true, 1), generator: createAmbient(gl), ambient: null as THREE.WebGLCubeRenderTarget | null, spare: null as THREE.WebGLCubeRenderTarget | null, hour: -1, step: -1 }),
    [gl],
  );
  const uniforms = useMemo(() => ({ sky: { value: tools.view.texture() } }), [tools]);
  useEffect(
    () => () => {
      scene.environment = null;
      tools.ambient?.dispose();
      tools.spare?.dispose();
      tools.ambient = tools.spare = null;
      for (const tool of [tools.view, tools.light, tools.generator]) tool.dispose();
      // React may mount this again with the same tools: then everything must be painted anew.
      tools.hour = tools.step = -1;
    },
    [scene, tools],
  );

  // Shadows move slowly, so skipping some frames goes unnoticed.
  const tick = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
  }, [gl]);

  const eyes = useRef(1);
  useFrame((_, delta) => {
    // Eyes get used to the shade of a room, and to the street again.
    // Next to floodlights the night around them looks darker.
    const inside = inMuseum(camera.position) && !inGallery(camera.position) ? 1 - 0.42 * day.lampsOn.value : inHall(camera.position) || inDistro(camera.position) || inGallery(camera.position) ? 1.35 : insideOf(camera.position) ? 1.75 : !indoors(camera.position) ? 1 : onDrive(camera.position) ? 1.3 : 1.75;
    eyes.current += (inside - eyes.current) * Math.min(1, delta * 1.8);
    gl.toneMappingExposure = beam.exposure * eyes.current * (1 + now.flash * 1.1);
    const light = sun.current;
    setWet(live.wet);
    const hour = Math.floor(hourNow() / MINUTE) * MINUTE;
    // Weather changes in steps, because painting the sky takes a moment.
    const [rain, cloud, storm] = [live.rain, now.cloud, now.storm].map((v) => Math.round(v * 12) / 12) as [number, number, number];
    const last = tools.view.pieces + tools.light.pieces;
    const first = tools.hour < 0 || Math.abs(hour - tools.hour) > 0.2;
    if (light && tools.step < 0 && (hour !== tools.hour || rain !== weather.rain || cloud !== weather.cloud || storm !== weather.storm)) {
      tools.hour = hour;
      Object.assign(weather, { rain, cloud, storm });
      setLight(hour);
      tools.step = 0;
      const strength = Math.max(beam.colour.r, beam.colour.g, beam.colour.b);
      light.color.copy(beam.colour).multiplyScalar(1 / strength);
      light.intensity = strength;
      const fog = scene.fog as THREE.FogExp2;
      fog.color.copy(air.haze.value);
      fog.density = HAZE * beam.mist * (1 + weather.cloud * 0.25 + weather.rain * 1.25 + weather.storm * 0.9);
      if (first) {
        tools.view.paint(gl);
        tools.light.paint(gl);
        tools.step = last;
      }
    }
    if (tools.step >= 0) {
      // Piece by piece, then the light of it size by size: never two of them in a frame.
      const { view, light: glow, generator } = tools;
      if (tools.step < view.pieces) view.piece(gl, tools.step++);
      else if (tools.step < last) glow.piece(gl, tools.step++ - view.pieces);
      else {
        if (tools.step === last) {
          if (!first) for (const cube of [view, glow]) cube.swap();
          generator.begin(glow.texture(), tools.spare);
        }
        tools.step++;
        let next = generator.step();
        while (first && !next) next = generator.step();
        if (next) {
          uniforms.sky.value = view.texture();
          [tools.spare, tools.ambient] = [tools.ambient, next];
          scene.environment = next.texture;
          tools.step = -1;
        }
      }
    }
    if (tick.current++ % quality.shadowEvery === 0) gl.shadowMap.needsUpdate = true;
    ball.current?.position.copy(camera.position);
    if (!light) return;
    // Weak graphics only draw the shadows of what is near.
    const half = SHADOW_REACH * (quality.reach > 0.6 ? 1 : quality.reach > 0.4 ? 0.6 : 0.42);
    const box = light.shadow.camera;
    if (box.right !== half) {
      Object.assign(box, { left: -half, right: half, top: half, bottom: -half });
      box.updateProjectionMatrix();
    }
    // Move in whole steps so shadow edges do not shimmer.
    const x = Math.round(camera.position.x / 5) * 5;
    const z = Math.round(camera.position.z / 5) * 5;
    light.target.position.set(x, 0, z);
    light.position.copy(beam.from).multiplyScalar(110).add(light.target.position);
    light.target.updateMatrixWorld();
  });

  return (
    <>
      <fogExp2 attach="fog" args={["#8a7a80", HAZE]} />
      <mesh ref={ball} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[400, 48, 24]} />
        <shaderMaterial args={[{ uniforms, ...dome }]} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={isLowPower ? [1024, 1024] : [3072, 3072]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.05}
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-SHADOW_REACH, SHADOW_REACH, SHADOW_REACH, -SHADOW_REACH, 1, 260]}
        />
      </directionalLight>
    </>
  );
}
