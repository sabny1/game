// Draws what happens in moments.ts, the Sunday market of market.ts, and the rain.
import { useFrame } from "@react-three/fiber";
import { use, useMemo, useRef } from "react";
import * as THREE from "three";
import { ACTOR_MODELS, createActorMaterial, useActorShapes, withLight } from "./actors.ts";
import { inHall } from "./cafe.ts";
import { dayNow, hourNow, weekNow } from "./clock.ts";
import { inDistro } from "./distro.ts";
import { LIFE } from "./Crowd.tsx";
import { indoors } from "./home.ts";
import { sky as air } from "./light.ts";
import { arena, arenaBlocks } from "../online/arena.ts";
import { stepGates } from "../online/gates.ts";
import { barricadesAt, closing, createMarket } from "./market.ts";
import { createMoments, type Kind, type Stage } from "./moments.ts";
import { GOODS, inMarket } from "./spots.ts";
import { air as now, drift, planClouds, planShowers, type Shower, soak, weatherAt } from "./weather.ts";
import { feel } from "./feel.ts";
import { cityFiles } from "./tiles.ts";
import { createHerd } from "./Traffic.tsx";
import { isLowPower, live, prefersStill, useWorld } from "./world.ts";

const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const size = new THREE.Vector3();
const WHITE = new THREE.Color("#ffffff");
const NEAR = isLowPower ? 12 : 24;
/** How many of each shape events may need at once. */
const ROOM: Record<string, number> = { cone: 16, barricade: 14, "bird-0": 12, "bird-1": 12, "bird-2": 12 };
const SHAPES = ["cat-0", "cat-1", "cat-2", "cat-3", "bird-0", "bird-1", "bird-2", "football", "cone", "barricade", "heap", "dug", "toolbox", "amp"];
const VEHICLES = ["matic", "bebek", "maxi", "retro", "sport", "naked", "cafe", "trail", "bobber", "chopper", "mpv", "hatch", "sedan", "suv"];

const DROPS = isLowPower ? 900 : 5200;
const SPLASHES = isLowPower ? 60 : 260;
/** Streaks in a box round the camera, falling for ever. */
function createRain() {
  const shape = new THREE.BufferGeometry();
  const spots = new Float32Array(DROPS * 6);
  const ends = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    const [x, y, z] = [Math.random(), Math.random(), Math.random()];
    spots.set([x, y, z, x, y, z], i * 6);
    ends[i * 2 + 1] = 1;
  }
  shape.setAttribute("position", new THREE.BufferAttribute(spots, 3)).setAttribute("end", new THREE.BufferAttribute(ends, 1));
  const uniforms = { eye: { value: new THREE.Vector3() }, time: { value: 0 }, heavy: { value: 0 }, slant: { value: 0 }, gone: { value: 0 }, tint: { value: new THREE.Color() } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float end;
      uniform vec3 eye;
      uniform float time, heavy, slant, gone;
      varying float vFade;
      const vec3 BOX = vec3(22.0, 13.0, 22.0);
      void main() {
        vec3 at = position * BOX;
        at.y -= time * (8.5 + 2.5 * fract(position.x * 17.0));
        at.x += gone;
        // The box goes along with the camera, but each drop stays where it falls.
        at = mod(at - eye, BOX) - BOX * 0.5;
        at.y += 2.0;
        vFade = (1.0 - end) * smoothstep(11.0, 6.0, length(at.xz)) * smoothstep(0.6, 1.6, length(at));
        // A drizzle is short and thin, a storm long and slanting.
        at += vec3(-slant * 0.1, 1.0, 0.0) * mix(0.16, 0.42, heavy) * end;
        gl_Position = projectionMatrix * viewMatrix * vec4(at + eye, 1.0);
      }`,
    fragmentShader: "uniform vec3 tint; uniform float heavy; varying float vFade; void main() { gl_FragColor = vec4(tint, vFade * 0.4 * heavy); }",
  });
  const lines = new THREE.LineSegments(shape, material);
  lines.frustumCulled = false;
  lines.visible = false;
  // Drops that burst on the ground: a little crown, somewhere else each time.
  const ground = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: SPLASHES * 3 }, () => Math.random()), 3));
  const crowns = new THREE.Points(
    ground,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform vec3 eye;
        uniform float time;
        varying float vAge;
        void main() {
          float beat = time * (2.6 + position.y) + position.y * 9.0;
          float turn = floor(beat);
          vAge = fract(beat);
          vec2 spot = fract(position.xz + turn * vec2(0.618, 0.414)) * 18.0;
          spot = mod(spot - eye.xz, 18.0) - 9.0 + eye.xz;
          // Half of them on the road, half on the pavement.
          vec4 at = viewMatrix * vec4(spot.x, step(0.5, fract(position.y * 7.0)) * 0.15 + 0.05, spot.y, 1.0);
          gl_Position = projectionMatrix * at;
          gl_PointSize = clamp(90.0 * (0.4 + vAge) / -at.z, 1.0, 26.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint;
        uniform float heavy;
        varying float vAge;
        void main() {
          vec2 p = (gl_PointCoord * 2.0 - 1.0) * vec2(1.0, 2.6);
          float ring = smoothstep(0.35, 0.05, abs(length(p) - 0.35 - vAge * 0.5));
          gl_FragColor = vec4(tint * 1.3, ring * (1.0 - vAge) * 0.3 * heavy);
        }`,
    }),
  );
  crowns.frustumCulled = false;
  lines.add(crowns);
  return { lines, uniforms };
}

export function Life() {
  const shapes = useActorShapes(LIFE);
  const carts = useActorShapes("/models/kayutangan.glb");
  const rides = useActorShapes(ACTOR_MODELS.vehicles);
  const { street } = use(cityFiles());
  const tools = useMemo(() => {
    const material = createActorMaterial();
    material.side = THREE.DoubleSide;
    const things = new Map(SHAPES.map((name) => [name, createHerd(shapes[name]!, shapes[`${name}-far`]!, material, ROOM[name] ?? 2)]));
    things.set("cart", createHerd(carts.cart!, carts["cart-far"] ?? carts["cart-low"] ?? carts.cart!, material, 2));
    const paint = createActorMaterial();
    const vehicles = new Map(VEHICLES.map((name) => [name, createHerd(withLight(rides, [name], (shape) => shape.clone()), rides[`${name}-far`]!.clone(), paint, 3, true)]));
    const { stalls } = street.market;
    const stands = createHerd(shapes.market!, shapes["market-far"]!, material, stalls.length);
    const goods = Array.from({ length: GOODS }, (_, k) => createHerd(shapes[`goods-${k}`]!, shapes[`goods-${k}-far`]!, material, stalls.length));
    return { things, vehicles, stands, goods, tints: stalls.map(({ tint }) => new THREE.Color(tint)), rain: createRain(), moments: createMoments(Math.floor(Math.random() * 1e6)), market: createMarket(street.market), colours: new Map<string, THREE.Color>(), seed: Math.floor(Math.random() * 1e6), showers: { week: -1, list: [] as Shower[], clouds: [] as Shower[] }, settled: false, bolt: 9 };
  }, [shapes, carts, rides, street]);
  const stage = useRef<Stage | null>(null);
  const last = useRef(-1);

  useFrame(({ camera, clock }, delta) => {
    const { people, around } = live;
    if (!people || !around || useWorld.getState().away) return;
    const dt = Math.min(delta, 0.05);
    const { things, vehicles, stands, goods, tints, rain, moments, market, colours } = tools;
    const colourOf = (name = "#ffffff") => colours.get(name) ?? colours.set(name, new THREE.Color(name)).get(name)!;
    live.moments = moments;

    // ---- The market ----
    const sudden = people.arrivals !== last.current;
    last.current = people.arrivals;
    const here = Math.hypot(around.x + 480, around.z - 1390) < 420;
    const [day, hour] = [dayNow(), hourNow()];
    market.step(day, hour, live.traffic, around, (p, reach) => people.inSight(around, p, reach), sudden);
    // Whoever gets here while the market is on finds it full of people.
    if (sudden && live.market !== market.open) people.refresh();
    live.market = market.open;

    // ---- Weather ----
    const { week, hours } = weekNow();
    if (tools.showers.week !== week) tools.showers = { week, list: planShowers(week, tools.seed), clouds: planClouds(week, tools.seed) };
    const { wish } = live;
    const next = weatherAt(hours, tools.showers.list, tools.showers.clouds, wish.sky);
    // Asked for from the start, it is simply there.
    drift(now, next, wish.sky && !tools.settled ? 99 : dt);
    tools.settled = true;
    if (wish.rain !== null) Object.assign(now, { rain: wish.rain, cloud: Math.max(now.cloud, wish.rain) });
    const sky = now.rain;
    Object.assign(feel, { rain: sky, wind: now.wind, heat: now.heat });
    // One soft flash, never a flicker: that would be bad for some eyes.
    now.flash *= Math.exp(-dt * 3.2);
    if (now.storm > 0.5 && (tools.bolt -= dt) < 0) {
      tools.bolt = 14 + Math.random() * 26;
      live.thunder = 0.6 + Math.random() * 3.2;
      if (!prefersStill) now.flash = 1;
    }
    live.wet = soak(live.wet, sky, dt);

    // ---- Events ----
    stage.current ??= { crowd: people, cars: live.traffic, bays: street.bays, around, closed: false, sky: 0, noise: (kind, { x, z }, tone) => live.noises.length < 24 && live.noises.push({ kind, x, z, ...(tone !== undefined && { tone }) }) };
    Object.assign(stage.current, { crowd: people, cars: live.traffic, around, closed: closing(day, hour + 0.3), sky });
    if (import.meta.env.DEV) Object.assign(window, { stageEvent: (kind: Kind) => moments.start(kind, stage.current!, true) });
    if (live.clear || arena.shut) moments.stop();
    else if (useWorld.getState().mode !== "title") moments.step(stage.current, dt);
    live.rain = sky;
    live.detours = [...moments.detours];
    live.blocks = [...moments.obstacles];
    live.solids = [...live.detours, ...market.solids, ...live.placed, ...stepGates(dt)];
    // Whoever is still inside with their car can leave.
    live.barriers = [...(inMarket(around) ? [] : market.barriers), ...arenaBlocks()];

    for (const herd of things.values()) herd.begin();
    for (const herd of vehicles.values()) herd.begin();
    const add = (herd: ReturnType<typeof createHerd> | undefined, x: number, z: number, colour: THREE.Color, rolled = 0) => {
      const far = Math.hypot(x - camera.position.x, z - camera.position.z);
      if (herd && far < 200) herd.add(matrix, colour, far < NEAR, rolled);
    };
    for (const { shape, x, y, z, heading, tilt = 0, size: scale = 1, colour } of moments.things) {
      matrix.makeRotationFromEuler(euler.set(tilt, heading, 0, "YXZ")).scale(size.setScalar(scale)).setPosition(x, y, z);
      add(things.get(shape), x, z, colourOf(colour));
    }
    for (const { shape, x, z, heading, colour, rolled, lean = 0 } of moments.vehicles) {
      matrix.makeRotationFromEuler(euler.set(0, heading, lean, "YXZ")).setPosition(x, 0, z);
      add(vehicles.get(shape), x, z, colourOf(colour), rolled);
    }
    if (here) {
      street.market.gates.forEach((gate, k) => {
        if (!market.shut[k]) return;
        for (const { x, z, heading } of barricadesAt(gate)) {
          matrix.makeRotationY(heading).setPosition(x, 0, z);
          add(things.get("barricade"), x, z, WHITE);
        }
      });
    }
    for (const herd of things.values()) herd.end();
    for (const herd of vehicles.values()) herd.end();

    stands.begin();
    for (const herd of goods) herd.begin();
    if (here && market.open) {
      street.market.stalls.forEach(({ x, z, facing, goods: kind }, k) => {
        if (!market.up[k]) return;
        const [dx, dz] = [x - camera.position.x, z - camera.position.z];
        const far = Math.hypot(dx, dz);
        // Behind the camera there is nothing to draw.
        if (far > 190 || (far > 9 && (dx * around.look.x + dz * around.look.z) / far < 0.1)) return;
        matrix.makeRotationY(facing).setPosition(x, 0, z);
        stands.add(matrix, tints[k]!, far < NEAR);
        if (far < 90) goods[kind]!.add(matrix, WHITE, far < NEAR * 0.7);
      });
    }
    stands.end();
    for (const herd of goods) herd.end();

    // ---- Rain ----
    const roof = indoors(camera.position) || inHall(camera.position) || inDistro(camera.position);
    rain.lines.visible = live.rain > 0.02 && !roof;
    if (rain.lines.visible) {
      rain.uniforms.time.value = clock.elapsedTime;
      rain.uniforms.eye.value.copy(camera.position);
      rain.uniforms.heavy.value = live.rain;
      const slant = 0.9 + 5 * now.wind * live.rain;
      rain.uniforms.slant.value = slant;
      // Added up, or drops would leap sideways when the wind turns.
      rain.uniforms.gone.value = (rain.uniforms.gone.value + slant * dt) % 2200;
      rain.uniforms.tint.value.copy(air.haze.value).lerp(WHITE, 0.25);
    }
  });
  const { things, vehicles, stands, goods, rain } = tools;
  return (
    <>
      {[...things.values(), ...vehicles.values(), stands, ...goods].flatMap(({ meshes }) => meshes.map((mesh) => <primitive key={mesh.uuid} object={mesh} />))}
      <primitive object={rain.lines} />
    </>
  );
}
