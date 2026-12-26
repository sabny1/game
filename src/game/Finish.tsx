// The last steps of every frame. The scene is drawn once; its colours and depth give
// three things a plain picture lacks: darker corners, wet streets that mirror what
// stands on them, and light spilling around lamps and the sun.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { HALL } from "./cafe.ts";
import { DISTRO, ROOM } from "./distro.ts";
import { HOME, POOL } from "./home.ts";
import { KEDAI } from "./layout.ts";
import { day, WET_GLSL } from "./light.ts";
import { quality } from "./pace.ts";
import { warmUp } from "./warm.ts";
import { live } from "./world.ts";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const DEPTH = /* glsl */ `
  uniform sampler2D depth;
  uniform vec2 lens;
  uniform vec2 range;
  varying vec2 vUv;
  float reach(vec2 uv) {
    float z = textureLod(depth, uv, 0.0).r * 2.0 - 1.0;
    return 2.0 * range.x * range.y / (range.y + range.x - z * (range.y - range.x));
  }
  vec3 spot(vec2 uv) {
    float far = reach(uv);
    return vec3((uv * 2.0 - 1.0) * lens * far, -far);
  }
`;

const SHADE = /* glsl */ `
  ${DEPTH}
  uniform vec2 pixel;
  void main() {
    vec3 here = spot(vUv);
    if (-here.z > 95.0) { gl_FragColor = vec4(1.0); return; }
    // Of both neighbours, the closer one lies on the same surface.
    vec3 l = here - spot(vUv - vec2(pixel.x, 0.0)), r = spot(vUv + vec2(pixel.x, 0.0)) - here;
    vec3 d = here - spot(vUv - vec2(0.0, pixel.y)), u = spot(vUv + vec2(0.0, pixel.y)) - here;
    vec3 face = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
    float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    float closed = 0.0;
    for (int i = 0; i < STEPS; i++) {
      float t = (float(i) + noise) / float(STEPS);
      float turn = t * 6.2831853 * 3.0 + noise * 6.2831853;
      // Wide enough for eaves and awnings, dense enough near the spot for door frames.
      float wide = 1.7 * t * t + 0.03;
      vec2 off = vec2(cos(turn), sin(turn)) * min(wide / (-here.z), 0.35) / lens * 0.5;
      vec3 gap = spot(vUv + off) - here;
      float far = dot(gap, gap);
      closed += max(0.0, dot(gap, face) - 0.012 + here.z * 0.0006) / (far + 0.03) * smoothstep(2.6, 0.6, sqrt(far)) * sqrt(wide);
    }
    float open = clamp(1.0 - closed * 2.6 / float(STEPS), 0.0, 1.0);
    gl_FragColor = vec4(mix(open, 1.0, smoothstep(55.0, 95.0, -here.z)));
  }
`;

/** Follows the line of sight from wet ground until it meets something on screen. */
const MIRROR = /* glsl */ `
  ${DEPTH}
  ${WET_GLSL}
  uniform sampler2D picture;
  uniform vec3 eye;
  uniform mat3 turn;
  uniform vec4 home;
  void main() {
    gl_FragColor = vec4(0.0);
    vec3 here = spot(vUv);
    vec3 world = eye + turn * here;
    // The tiled floor at home shines like the street after rain.
    vec2 gap = world.xz - home.xy;
    vec2 own = vec2(home.z * gap.x - home.w * gap.y, home.w * gap.x + home.z * gap.y);
    bool house = abs(own.x) < 12.0 && own.y > -6.0 && own.y < (own.x < 5.0 ? 5.5 : 7.5);
    bool tiles = house && (own.x < 5.0 || own.y < 0.5) && world.y > 0.25 && world.y < 0.285;
    bool pool = own.x > ${POOL.x0.toFixed(1)} && own.x < ${POOL.x1.toFixed(1)} && own.y > ${POOL.z0.toFixed(1)} && own.y < ${POOL.z1.toFixed(1)} && world.y > 0.13 && world.y < 0.19;
    // So does the polished floor of the coffee shop.
    vec2 hall = world.xz - vec2(${KEDAI.x.toFixed(2)}, ${KEDAI.z.toFixed(2)});
    bool plot2 = hall.x > ${HALL.left.toFixed(1)} && hall.x < ${HALL.right.toFixed(1)} && hall.y > ${HALL.back.toFixed(1)} && hall.y < ${HALL.terrace.toFixed(1)};
    if (plot2 && hall.y < ${HALL.front.toFixed(1)} && world.y > 0.25 && world.y < 0.285) tiles = true;
    // And that of the clothes shop.
    vec2 far = world.xz - vec2(${DISTRO.x.toFixed(2)}, ${DISTRO.z.toFixed(2)});
    vec2 shop = mat2(${[Math.cos(DISTRO.facing), Math.sin(DISTRO.facing), -Math.sin(DISTRO.facing), Math.cos(DISTRO.facing)].map((v) => v.toFixed(5)).join(", ")}) * far;
    bool store = abs(shop.x) < ${ROOM.side.toFixed(2)} && shop.y > ${ROOM.back.toFixed(1)} && shop.y < 0.0;
    if (store && world.y > 0.25 && world.y < 0.285) tiles = true;
    // And the floors of the museum, far away from the town.
    if (world.x > 2000.0 && world.y > 0.25 && world.y < 0.285) tiles = true;
    if (!tiles && !pool && (plot2 || store || -here.z > 130.0 || world.y > 0.19 || world.y < -0.05 || house)) return;
    float wet = wetness(world.xz);
    // The kerb and the pavement drain better than the road.
    wet = mix((0.32 + wet * 0.68) * smoothstep(0.0, 0.6, wetWeather), wet * 0.4, step(0.08, world.y));
    if (tiles) wet = 0.75;
    if (pool) wet = 1.0;
    float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    float other = fract(noise * 57.31);
    vec2 ripple = (vec2(noise, other) - 0.5) * mix(0.09, 0.02, wet);
    vec3 up = normalize(vec3(ripple.x, 1.0, ripple.y) * turn);
    vec3 line = normalize(here);
    float fresnel = 0.035 + 0.965 * pow(1.0 - clamp(dot(-line, up), 0.0, 1.0), 4.2);
    vec3 ray = reflect(line, up);
    float last = 0.0, t = 0.25 + noise * 0.3;
    for (int i = 0; i < STEPS; i++) {
      vec3 p = here + ray * t;
      if (p.z > -0.1) return;
      vec2 at = p.xy / (-p.z) / lens * 0.5 + 0.5;
      if (at.x < 0.0 || at.x > 1.0 || at.y > 1.0) return;
      float behind = -p.z - reach(at);
      if (behind > 0.0 && behind < (t - last) * 1.6 + 0.4) {
        float low = last, high = t;
        for (int k = 0; k < 4; k++) {
          float middle = (low + high) * 0.5;
          p = here + ray * middle;
          at = p.xy / (-p.z) / lens * 0.5 + 0.5;
          if (-p.z > reach(at)) high = middle; else low = middle;
        }
        float edge = smoothstep(0.0, 0.08, at.x) * smoothstep(1.0, 0.92, at.x) * smoothstep(1.0, 0.9, at.y);
        vec3 seen = min(textureLod(picture, at, 0.0).rgb, vec3(3.5));
        gl_FragColor = vec4(seen, 1.0) * fresnel * wet * edge * smoothstep(130.0, 80.0, -here.z);
        return;
      }
      last = t;
      t *= 1.34;
    }
  }
`;

const SPILL = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 pixel;
  uniform float first;
  varying vec2 vUv;
  vec3 at(float x, float y) { return textureLod(source, vUv + vec2(x, y) * pixel, 0.0).rgb; }
  void main() {
    if (first > 0.5) {
      vec3 c = (min(at(-1.0, -1.0), 12.0) + min(at(1.0, -1.0), 12.0) + min(at(-1.0, 1.0), 12.0) + min(at(1.0, 1.0), 12.0)) * 0.25;
      float light = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(1.1, 3.2, light), 1.0);
      return;
    }
    // A small tent, which hides the coarse pixels of the smaller pictures.
    gl_FragColor = vec4((at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0) + 2.0 * (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) + 4.0 * at(0.0, 0.0)) / 16.0, 1.0);
  }
`;

const JOIN = /* glsl */ `
  ${DEPTH}
  uniform sampler2D picture;
  uniform sampler2D shade;
  uniform sampler2D mirror;
  uniform sampler2D spill;
  uniform vec2 pixel;
  uniform float effects;
  uniform vec3 rush;
  void main() {
    vec3 colour = texture2D(picture, vUv).rgb;
    if (rush.z > 0.004) {
      // Things rushing by smear away from where the road leads. What is near the middle stays sharp.
      vec2 out_ = vUv - rush.xy;
      float edge = smoothstep(0.16, 0.62, length(out_ * vec2(1.0, 0.8))) * rush.z;
      if (edge > 0.01) {
        float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
        for (int i = 1; i < 7; i++) colour += texture2D(picture, vUv - out_ * edge * 0.075 * (float(i) - noise) / 6.0).rgb;
        colour /= 7.0;
      }
    }
    vec4 seen = vec4(0.0);
    float here = reach(vUv);
    float open = 1.0;
    if (effects > 0.5 && here < 95.0) {
      // Four by four samples cancel the noise. Depth keeps edges crisp.
      float sum = 0.0, weights = 1e-4;
      for (int i = 0; i < 16; i++) {
        vec2 at = vUv + (vec2(float(i % 4), float(i / 4)) - 1.5) * pixel;
        float weight = exp(-abs(reach(at) - here) * 14.0 / (0.4 + here * 0.12));
        sum += textureLod(shade, at, 0.0).r * weight;
        seen += textureLod(mirror, at + vec2(0.0, float(i % 4) - 1.5) * pixel, 0.0) * weight;
        weights += weight;
      }
      open = sum / weights;
      seen /= weights;
    }
    // Bounced light keeps deep corners a little warm.
    colour *= mix(vec3(0.17, 0.15, 0.14), vec3(1.0), open);
    colour = colour * (1.0 - seen.a) + seen.rgb;
    colour += textureLod(spill, vUv, 0.0).rgb * 0.3;
    // Lenses are a little darker towards the corners.
    vec2 off = vUv - 0.5;
    colour *= 1.0 - dot(off, off) * 0.42;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** For slow devices: the plain picture. */
export function PlainFinish() {
  useFrame(({ gl, scene, camera }) => {
    if (warmUp(gl, scene, camera, null)) gl.render(scene, camera);
  }, 1);
  return null;
}

export function Finish() {
  const gl = useThree((state) => state.gl);
  const tools = useMemo(() => {
    const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    const shade = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthBuffer: false });
    const mirror = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const spills = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    const shared = {
      depth: { value: picture.depthTexture },
      lens: { value: new THREE.Vector2() },
      range: { value: new THREE.Vector2() },
      pixel: { value: new THREE.Vector2() },
    };
    const effects = { value: 1 };
    const plain = { vertexShader, depthTest: false, depthWrite: false };
    const spillUniforms = { source: { value: picture.texture }, pixel: { value: new THREE.Vector2() }, first: { value: 1 } };
    const mirrorUniforms = { ...shared, wetWeather: day.wetWeather, picture: { value: picture.texture }, eye: { value: new THREE.Vector3() }, turn: { value: new THREE.Matrix3() }, home: { value: new THREE.Vector4() } };
    return {
      picture,
      shade,
      mirror,
      spills,
      shared,
      effects,
      spillUniforms,
      mirrorUniforms,
      reflect: new FullScreenQuad(new THREE.ShaderMaterial({ ...plain, uniforms: mirrorUniforms, fragmentShader: MIRROR, defines: { STEPS: 20 }, toneMapped: false })),
      blur: new FullScreenQuad(new THREE.ShaderMaterial({ ...plain, uniforms: spillUniforms, fragmentShader: SPILL, toneMapped: false })),
      widen: new FullScreenQuad(new THREE.ShaderMaterial({ ...plain, uniforms: spillUniforms, fragmentShader: SPILL, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending })),
      look: new FullScreenQuad(new THREE.ShaderMaterial({ ...plain, uniforms: shared, fragmentShader: SHADE, defines: { STEPS: 14 }, toneMapped: false })),
      join: new FullScreenQuad(
        new THREE.ShaderMaterial({ ...plain, uniforms: { ...shared, effects, rush: live.rush, picture: { value: picture.texture }, shade: { value: shade.texture }, mirror: { value: mirror.texture }, spill: { value: spills[0]!.texture } }, fragmentShader: JOIN }),
      ),
    };
  }, []);
  useEffect(
    () => () => {
      for (const target of [tools.picture, tools.shade, tools.mirror, ...tools.spills]) target.dispose();
      for (const step of [tools.look, tools.reflect, tools.blur, tools.widen, tools.join]) step.dispose();
    },
    [tools],
  );

  const size = useMemo(() => new THREE.Vector2(), []);
  // A priority above zero means that this draws the frame.
  useFrame(({ scene, camera }) => {
    const { picture, shade, mirror, spills, shared, spillUniforms, mirrorUniforms, look, reflect, blur, widen, join } = tools;
    const { near, far, projectionMatrix } = camera as THREE.PerspectiveCamera;
    gl.getDrawingBufferSize(size);
    if (picture.samples !== quality.samples) {
      picture.samples = quality.samples;
      picture.dispose();
    }
    if (picture.width !== size.x || picture.height !== size.y) {
      picture.setSize(size.x, size.y);
      shade.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      mirror.setSize(shade.width, shade.height);
      spills.forEach((target, i) => target.setSize(Math.ceil(size.x / 2 ** (i + 2)), Math.ceil(size.y / 2 ** (i + 2))));
      shared.pixel.value.set(1 / shade.width, 1 / shade.height);
    }
    if (!warmUp(gl, scene, camera, picture)) return;
    shared.lens.value.set(1 / projectionMatrix.elements[0]!, 1 / projectionMatrix.elements[5]!);
    shared.range.value.set(near, far);
    gl.setRenderTarget(picture);
    gl.render(scene, camera);
    tools.effects.value = quality.effects ? 1 : 0;
    if (quality.effects) {
      gl.setRenderTarget(shade);
      look.render(gl);
      mirrorUniforms.eye.value.setFromMatrixPosition(camera.matrixWorld);
      mirrorUniforms.turn.value.setFromMatrix4(camera.matrixWorld);
      mirrorUniforms.home.value.set(HOME.x, HOME.z, Math.cos(HOME.facing), Math.sin(HOME.facing));
      gl.setRenderTarget(mirror);
      reflect.render(gl);
    }
    // Bright spots shrink step by step, then add up again on the way back.
    const pass = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, step: FullScreenQuad) => {
      spillUniforms.source.value = from.texture;
      spillUniforms.first.value = from === picture ? 1 : 0;
      spillUniforms.pixel.value.set(1 / from.width, 1 / from.height);
      gl.setRenderTarget(to);
      step.render(gl);
    };
    spills.forEach((target, i) => pass(i === 0 ? picture : spills[i - 1]!, target, blur));
    for (let i = spills.length - 1; i > 0; i--) pass(spills[i]!, spills[i - 1]!, widen);
    gl.setRenderTarget(null);
    join.render(gl);
  }, 1);
  return null;
}
