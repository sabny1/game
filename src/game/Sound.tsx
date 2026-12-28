// Decides every frame what is heard, and from which side.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { inHall } from "./cafe.ts";
import { inDistro } from "./distro.ts";
import { MODELS } from "./drive.ts";
import { type EngineKind, ENGINES } from "./engine.ts";
import { hourNow } from "./clock.ts";
import { indoors } from "./home.ts";
import { LANDMARKS } from "./layout.ts";
import { calledBetween } from "./prayer.ts";
import { hands } from "./hands.ts";
import { talkAt } from "./recorded.ts";
import { isMuted, openStudio, prepareStudio, type Studio } from "./sound.ts";
import { live, useWorld, whereabouts } from "./world.ts";
import { air } from "./weather.ts";

/** Engines of passers-by that can be heard at the same time. */
const PASSERS = 5;
const HEARD = 48;
const MOSQUE = LANDMARKS.grandMosque;

const engineOf = (model: number): EngineKind => {
  const { name, riders } = MODELS[model]!;
  if (riders) return name === "chopper" || name === "bobber" ? "twin" : "single";
  return /truck|lorry|bus|pickup|commuter/.test(name) ? "diesel" : "car";
};
/** Its gears: revs climb with the speed and drop at each change. */
const revsAt = (speed: number, tops: readonly number[]) => {
  const gear = Math.max(0, tops.findIndex((top) => speed < top));
  return 0.35 + 0.65 * Math.min(1, speed / tops[gear]!);
};
const BIKE_GEARS = [8, 13.5, 20, 28, 40];
const CITY_GEARS = [5, 10, 40];

/** G, D, E minor and C, as every busker plays them. */
const CHORDS = [[98, 123.5, 147, 196, 247, 392], [147, 220, 293.7, 370], [82.4, 123.5, 164.8, 196, 247, 329.6], [130.8, 164.8, 196, 261.6, 329.6]] as const;

function createMix(studio: Studio) {
  const { engine, white, brown, talk, hum, voice } = studio;
  // A few people at a table, and a street full of them.
  const few = voice("people", talk, { type: "lowpass", pitch: 2600 });
  const many = voice("people", talk, { type: "lowpass", pitch: 2600 });
  void studio.load("talk-few.mp3").then((real) => real && few.play(real));
  void studio.load("talk-many.mp3").then((real) => real && many.play(real));
  return {
    own: { car: engine("engine", "coupe"), bike: engine("engine", "twin") },
    motor: voice("engine", hum, { type: "lowpass", pitch: 1200, q: 0.4 }),
    wind: voice("road", white, { type: "bandpass", pitch: 500, q: 0.4 }),
    tyres: voice("road", white, { type: "bandpass", pitch: 1150, q: 7 }),
    rubber: voice("road", white, { type: "bandpass", pitch: 760, q: 14 }),
    road: voice("road", brown, { type: "lowpass", pitch: 420 }),
    town: voice("traffic", brown, { type: "lowpass", pitch: 260 }),
    rain: voice("nature", white, { type: "lowpass", pitch: 5200, q: 0.3 }),
    gale: voice("nature", brown, { type: "bandpass", pitch: 320, q: 0.5 }),
    scrape: voice("impact", white, { type: "bandpass", pitch: 2200, q: 3 }),
    kerb: voice("impact", brown, { type: "bandpass", pitch: 420, q: 1.2 }),
    prayer: null as ReturnType<Studio["call"]> | null,
    hour: -1,
    few,
    many,
    passers: Array.from({ length: PASSERS }, () => ({ voice: engine("traffic", "car"), who: -1, kind: "car" as EngineKind, last: 0, was: 0, pull: 0, quiet: 0, rest: 0 })),
    steps: 0,
    hit: 9,
    mode: "title" as string,
    paid: false,
    chirp: 2,
    horn: 6,
    gear: 0,
    shift: 0,
  };
}

/** Something heavy, then sheet metal giving way, then, if it was hard, glass and plastic on the road. */
function crash({ hit }: Studio, hard: number, kerb: boolean) {
  hit("impact", 0.4 + 1.5 * hard, 95, 0.22 + hard * 0.16, { soft: true, type: "lowpass" });
  if (kerb) return hit("impact", 0.3 + hard * 0.5, 420, 0.12, { q: 1 });
  hit("impact", 0.3 + 0.9 * hard, 640, 0.13 + hard * 0.12, { q: 1.1 });
  for (let k = 0; k < 3 + hard * 9; k++) hit("impact", (0.18 + 0.6 * hard) * (0.4 + Math.random()), 900 + Math.random() * 2300, 0.03 + Math.random() * 0.06, { q: 2.5, side: Math.random() - 0.5, after: 0.012 + Math.random() * 0.13 * (1 + hard) });
  if (hard > 0.45) for (let k = 0; k < 14 * hard; k++) hit("impact", 0.1 * Math.random() + 0.02, 4500 + Math.random() * 4000, 0.025 + Math.random() * 0.05, { q: 7, side: Math.random() * 1.4 - 0.7, after: 0.1 + Math.random() ** 2 * 0.8 });
}

export function Sound() {
  const heard = useMemo(() => ({ mix: undefined as ReturnType<typeof createMix> | undefined, on: false, right: new THREE.Vector3() }), []);

  useEffect(() => {
    const studio = prepareStudio();
    if (studio) heard.mix ??= createMix(studio);
  }, [heard]);

  // Silence behind another tab.
  useEffect(() => {
    const change = () => {
      const studio = heard.mix && openStudio();
      if (studio) void (document.hidden ? studio.audio.suspend() : studio.audio.resume());
    };
    document.addEventListener("visibilitychange", change);
    return () => {
      document.removeEventListener("visibilitychange", change);
      const studio = heard.mix && openStudio();
      if (studio) studio.main.gain.setTargetAtTime(0, studio.audio.currentTime, 0.05);
    };
  }, [heard]);

  useFrame(({ camera }, delta) => {
    const { mode, away, mapOpen } = useWorld.getState();
    if (mode === "title") return;
    const studio = openStudio();
    if (!studio || isMuted()) return;
    heard.mix ??= createMix(studio);
    if (!heard.on) {
      heard.on = true;
      studio.main.gain.setTargetAtTime(0.8, studio.audio.currentTime, 0.4);
    }
    const { mix, right } = heard;
    const dt = Math.min(delta, 0.05);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    const sideOf = (x: number, z: number, far: number) => (((x - camera.position.x) * right.x + (z - camera.position.z) * right.z) / Math.max(3, far)) * 0.85;
    const { ride, car, walker, controls, traffic } = live;
    const me = whereabouts();
    const inside = mode === "counter" || mode === "fitting" || (mode === "walking" && (inHall(walker) || inDistro(walker) || indoors(walker) || useWorld.getState().inside !== null));
    const muffle = away || mapOpen ? 0 : inside ? 0.22 : 1;

    // ---- The player's own engine ----
    const driving = mode === "driving" && !mapOpen;
    const riding = mode === "riding" && !mapOpen;
    const push = controls.gas ? 1 : 0;
    mix.shift = Math.max(0, mix.shift - dt);
    /** The throttle shuts for a moment while the gears change up. */
    const change = (gear: number, pause: number) => {
      if (gear > mix.gear) mix.shift = pause;
      mix.gear = gear;
    };
    // The electric one has no engine: it only sings higher the faster it goes, and sighs when it slows itself down.
    const silent = car.spec.id === "volt";
    const turning = Math.abs(car.speed);
    if (driving && silent) mix.motor.set(Math.min(1, turning / 5) * (0.05 + push * 0.1 + (push ? 0 : 0.035)), 0.25 + turning / 15, 0, 700 + turning * 75 + push * 900);
    else mix.motor.set(0, 0.25, 0, 700);
    if (driving && !silent) {
      change(car.gear, 0.11);
      const { idle, top } = ENGINES.coupe;
      // Pulling away the clutch slips, so the engine is already singing.
      const slip = push && car.gear === 0 ? 0.3 + Math.abs(car.speed) * 0.024 : 0;
      const load = mix.shift > 0 ? 0 : push;
      mix.own.car.set(0.95 - load * 0.45, Math.max(idle, Math.max(car.revs, slip) * top), load);
    } else mix.own.car.set(0, ENGINES.coupe.idle, 0);
    if (riding) {
      const speed = Math.abs(ride.speed);
      let gear = Math.min(mix.gear, BIKE_GEARS.length - 1);
      while (gear < BIKE_GEARS.length - 1 && speed > BIKE_GEARS[gear]! * 0.96) gear++;
      while (gear > 0 && speed < BIKE_GEARS[gear - 1]! * 0.7) gear--;
      change(gear, 0.14);
      const { idle, top } = ENGINES.twin;
      const load = mix.shift > 0 ? 0 : push;
      const slip = push && gear === 0 ? 0.26 + speed * 0.035 : 0;
      mix.own.bike.set(1.25 - load * 0.45, Math.max(idle, Math.max(speed / BIKE_GEARS[gear]!, slip) * top), load);
    } else mix.own.bike.set(0, ENGINES.twin.idle, 0);
    studio.echoing(inside ? 0.05 : 0.22, 0.3);

    const pace = driving ? Math.hypot(car.speed, car.slide) : riding ? Math.abs(ride.speed) : 0;
    mix.wind.set(Math.min(0.3, (pace / 45) ** 1.6 * 0.42 * (riding ? 1.7 : 1)), 1, 0, 350 + pace * 22);
    // Tyres hiss on a wet street.
    mix.road.set(Math.min(0.2, pace * 0.008) * (1 + live.wet * 0.5), 0.8 + pace * 0.02, 0, 420 + live.wet * 1500);
    const squeal = driving ? Math.max(0, car.scrub - 0.18) : 0;
    mix.tyres.set(squeal * 0.5, 0.85 + squeal * 0.3, 0, 950 + squeal * 420 + Math.min(20, pace) * 12);
    mix.rubber.set(squeal * 0.9, 1, 0, 640 + Math.min(25, pace) * 14);
    const own = driving ? car : riding ? ride : null;
    if (own) {
      if (own.sinceHit < mix.hit && mix.hit > 0.18) crash(studio, own.hit, driving && car.kerb);
      mix.hit = own.sinceHit;
    }
    // Metal or a tyre dragging along something.
    const rub = driving ? car.rub : 0;
    mix.scrape.set(car.kerb ? 0 : rub * 0.5, 0.8 + rub * 0.4, 0, 1500 + rub * 1500);
    mix.kerb.set(car.kerb ? rub * 0.55 : 0, 1, 0, 300 + rub * 260);
    // Doors, and boots on the pavement.
    if (mode !== mix.mode) {
      if (mode === "driving" || mix.mode === "driving") {
        studio.hit("impact", 0.55, 150, 0.14, { soft: true, type: "lowpass" });
        studio.hit("impact", 0.12, 2400, 0.05);
      }
      mix.mode = mode;
      mix.steps = live.body.steps;
    }
    if (mode === "walking" && walker.lift === 0) {
      const speed = Math.hypot(walker.vx, walker.vz);
      // One for each foot that comes down.
      if (live.body.steps !== mix.steps) {
        mix.steps = live.body.steps;
        const loud = (speed > 3.4 ? 0.2 : 0.09) * (0.8 + Math.random() * 0.4);
        studio.hit("impact", loud, inside ? 240 : 420 + Math.random() * 180, 0.07, { q: 0.7 });
        studio.hit("impact", loud * 0.35, 2600 + Math.random() * 900, 0.045, { q: 0.6 });
      }
    }

    // The till reads what was paid for.
    const paid = hands.held?.what === "good" && hands.held.paid;
    if (paid && !mix.paid) studio.tone("impact", 0.07, [1960], 0.12, { type: "square", cut: 5200 });
    mix.paid = paid;

    // ---- Traffic going by ----
    const near = traffic
      .map(({ body }, who) => ({ who, far: Math.hypot(body.x - camera.position.x, body.z - camera.position.z) }))
      .filter(({ far }) => far < HEARD)
      // Whoever is heard already stays, unless somebody else is clearly closer.
      .sort((a, b) => a.far - b.far + (Number(mix.passers.some((p) => p.who === b.who)) - Number(mix.passers.some((p) => p.who === a.who))) * 5)
      .slice(0, PASSERS);
    for (const passer of mix.passers) {
      passer.rest -= dt;
      if (passer.who < 0 || near.some(({ who }) => who === passer.who)) continue;
      passer.who = -1;
      // It fades out first. Another engine in its place at once would click.
      passer.rest = 0.25;
    }
    for (const { who, far } of near) {
      const { model, speed, body } = traffic[who]!;
      let passer = mix.passers.find((p) => p.who === who);
      if (!passer) {
        passer = mix.passers.find((p) => p.who < 0 && p.rest <= 0);
        if (!passer) continue;
        Object.assign(passer, { who, last: far, was: speed, pull: 0, quiet: 0 });
        const kind = engineOf(model);
        if (kind !== passer.kind) {
          passer.kind = kind;
          passer.voice.play(kind);
        }
      }
      // Coming closer it sounds higher, going away lower.
      const closing = dt > 0 ? Math.max(-30, Math.min(30, (passer.last - far) / dt)) : 0;
      passer.last = far;
      passer.quiet = Math.min(1, passer.quiet + dt * 3);
      // Whoever speeds up has a foot down.
      const gains = dt > 0 ? (speed - passer.was) / dt : 0;
      passer.was = speed;
      passer.pull += ((gains > 0.4 ? 0.75 : gains < -0.6 ? 0 : 0.28) - passer.pull) * Math.min(1, dt * 5);
      const { idle, top } = ENGINES[passer.kind];
      const rpm = speed < 0.4 ? idle : idle + (top * 0.72 - idle) * revsAt(speed, CITY_GEARS);
      const loud = passer.kind === "single" ? 0.7 : passer.kind === "car" ? 0.8 : 1.1;
      const fade = (1 / (1 + (far / 6) ** 1.7)) * (1 - far / HEARD);
      passer.voice.set(loud * fade * muffle * passer.quiet, rpm, passer.pull, { side: sideOf(body.x, body.z, far), pitch: inside ? 500 : 7000 / (1 + far / 14), bend: 1 + closing / 340 });
    }
    for (const passer of mix.passers) if (passer.who < 0) passer.voice.set(0, ENGINES[passer.kind].idle, 0);

    // Someone who has to wait for the player loses patience.
    mix.horn -= dt;
    if (mix.horn < 0 && !away && !mapOpen) {
      const angry = near.find(({ who, far }) => far < 16 && traffic[who]!.waited > 2.5 && Math.hypot(traffic[who]!.body.x - me.x, traffic[who]!.body.z - me.z) < 9);
      if (angry) {
        const { body, model } = traffic[angry.who]!;
        const kind = engineOf(model);
        const pitches = kind === "single" ? [520, 655] : kind === "diesel" ? [233, 294] : [392, 494];
        const loud = (0.11 * muffle) / (1 + angry.far / 9);
        for (const after of Math.random() < 0.6 ? [0, 0.24] : [0]) studio.tone("traffic", loud, pitches, after ? 0.32 : 0.15, { side: sideOf(body.x, body.z, angry.far), after });
        mix.horn = 5 + Math.random() * 7;
      } else mix.horn = 0.4;
    }

    // ---- What happens in the street ----
    const { noises } = live;
    if (away || mapOpen) noises.length = 0;
    for (const { kind, x, z, tone = 0 } of noises.splice(0)) {
      const far = Math.hypot(x - camera.position.x, z - camera.position.z);
      const side = sideOf(x, z, far);
      const loud = muffle / (1 + (far / 7) ** 1.4);
      if (loud < 0.02) continue;
      if (kind === "horn") {
        const what = engineOf(tone);
        studio.tone("traffic", 0.16 * loud, what === "single" ? [520, 655] : what === "diesel" ? [233, 294] : [392 + (tone % 3) * 22, 494 + (tone % 3) * 27], 0.18 + Math.random() * 0.3, { side });
      } else if (kind === "strum") {
        // Four chords, six strings each, struck one after another: down, and lighter up.
        const chord = CHORDS[Math.floor(tone / 8) % CHORDS.length]!;
        const [up, soft] = [tone % 2 === 1, tone % 8 === 0 ? 1 : tone % 2 ? 0.45 : 0.7];
        if (tone % 8 !== 3) chord.forEach((pitch, k) => studio.tone("people", 0.03 * loud * soft, [pitch], up ? 0.28 : 0.55, { side, type: "triangle", cut: 2600, after: (up ? chord.length - k : k) * 0.011 }));
      } else if (kind === "bell") {
        // A spoon against a china bowl.
        studio.tone("people", 0.05 * loud, [2350, 3870], 0.16, { side, type: "sine", cut: 9000, after: tone * 0.17 });
        studio.hit("people", 0.05 * loud, 4200, 0.03, { side, q: 3 });
      } else if (kind === "whistle") studio.tone("people", 0.045 * loud, [2750, 2790], 0.22, { side, type: "sine", cut: 7000, to: 0.97 });
      else if (kind === "ball") studio.hit("people", 0.5 * loud, 190, 0.09, { side, soft: true, type: "lowpass" });
      else if (kind === "miaow") {
        studio.tone("nature", 0.05 * loud, [620], 0.16, { side, type: "sawtooth", to: 1.55, cut: 1900 });
        studio.tone("nature", 0.05 * loud, [950], 0.34, { side, type: "sawtooth", to: 0.62, cut: 1700, after: 0.15 });
      } else if (kind === "wings") for (let k = 0; k < 12; k++) setTimeout(() => studio.hit("nature", 0.16 * loud, 900 + Math.random() * 700, 0.06, { side, q: 0.9 }), k * 58);
      else if (kind === "shutter") {
        studio.hit("people", 0.1 * loud, 3200, 0.025, { side });
        setTimeout(() => studio.hit("people", 0.08 * loud, 2100, 0.03, { side }), 70);
      } else if (kind === "engine-fails") for (let k = 0; k < 5; k++) setTimeout(() => studio.hit("traffic", (0.32 - k * 0.035) * loud, 130 + 25 * (tone % 3), 0.1, { side, soft: true, type: "lowpass" }), k * 120);
      else {
        studio.hit("people", 0.16 * loud, 2600, 0.12, { side, q: 1.2 });
        studio.hit("people", 0.22 * loud, 420, 0.16, { side });
      }
    }
    mix.rain.set(away || mapOpen ? 0 : live.rain * (inside ? 0.05 : 0.17), 1, 0, inside ? 700 : 5200, 0.6);

    // Light first, then the sound, as far off as the bolt was: near ones crack, far ones only roll.
    if (live.thunder !== null && (live.thunder -= dt) < 0) {
      live.thunder = null;
      if (!away && !mapOpen) {
        const [side, near] = [Math.random() * 1.6 - 0.8, Math.random()];
        const loud = inside ? 0.4 : 1;
        if (near > 0.6) studio.hit("nature", 0.2 * loud, 900, 0.5, { side, soft: true, type: "lowpass" });
        for (let k = 0; k < 9; k++) studio.hit("nature", (0.5 - k * 0.045) * loud * (0.7 + near * 0.5), 45 + Math.random() * 70, 1.4 + Math.random() * 2, { side, soft: true, type: "lowpass", after: k * 0.36 + Math.random() * 0.4 });
      }
    }
    // Wind in the trees and round the corners, coming and going.
    const blow = Math.max(0, air.wind - 0.3) * (0.75 + 0.25 * Math.sin((performance.now() / 1000) * 0.7) * Math.sin((performance.now() / 1000) * 0.23));
    mix.gale.set(away || mapOpen ? 0 : blow * (inside ? 0.05 : 0.16), 1, 0, 260 + blow * 520, 0.8);

    // ---- The town around ----
    const hour = hourNow();
    // Nobody plays a guitar through it, but the town goes on.
    if (mix.hour >= 0 && !mix.prayer && !away && calledBetween(mix.hour, hour)) mix.prayer = studio.call();
    mix.hour = hour;
    if (mix.prayer) {
      const far = Math.hypot(MOSQUE.x - camera.position.x, MOSQUE.z - camera.position.z);
      mix.prayer.set(away || mapOpen ? 0 : (0.05 + 0.22 / (1 + far / 220)) * (inside ? 0.35 : 1), sideOf(MOSQUE.x, MOSQUE.z, far) * 0.8);
      if (mix.prayer.isDone()) {
        mix.prayer.end();
        mix.prayer = null;
      }
    }
    const night = hour < 5.2 || hour > 18.2;
    // Talk is only for those who come close: it swells with every step and is gone a few houses on.
    const { talk } = live.crowd;
    const hall = inHall(walker) && (mode === "walking" || mode === "counter");
    const close = mapOpen || away ? 0 : hall ? 0.55 : inside ? 0 : talkAt(talk.far);
    const side = hall ? 0 : sideOf(talk.x, talk.z, talk.far) * 0.8;
    const packed = hall ? 0 : Math.min(1, Math.max(0, (talk.voices - 4) / 6));
    const clear = hall ? 3400 : 1500 + close * 3200;
    mix.few.set(0.5 * close * Math.sqrt(1 - packed), 1, side, clear, 0.25);
    mix.many.set(0.5 * close * Math.sqrt(packed), 1, side * 0.5, clear, 0.25);
    mix.town.set((night ? 0.05 : 0.09) * muffle, 0.9, 0, 260, 0.6);
    mix.chirp -= dt;
    if (mix.chirp < 0 && !away && !mapOpen) {
      const side = Math.random() * 1.8 - 0.9;
      if (night) {
        // Crickets: a dry trill, three pulses at a time.
        for (let i = 0; i < 9; i++) studio.tone("nature", 0.012 * muffle, [4300 + side * 300], 0.022, { side, type: "sine", cut: 9000, after: i * 0.034 + Math.floor(i / 3) * 0.05 });
        mix.chirp = 0.5 + Math.random() * 1.3;
      } else {
        // Sparrows, two or three quick notes.
        const pitch = 3000 + Math.random() * 1500;
        for (let i = 0; i < 2 + Math.random() * 3; i++) studio.tone("nature", 0.034 * muffle, [pitch * (1 + Math.random() * 0.15)], 0.06, { side, type: "sine", to: 0.72 + Math.random() * 0.5, cut: 9000, after: i * 0.11 });
        // They are loudest in the first hours of light, and rain silences them.
        mix.chirp = (hour < 8 ? 0.5 : 1.5) + Math.random() * (hour < 8 ? 2 : 5) + live.rain * 12;
      }
    }
  });
  return null;
}
