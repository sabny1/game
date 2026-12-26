// 3D Cutscene Player for M7 (mounted inside MissionWorld ONLY while a film is active).
// Lazy-loads the scene GLB with a 4s timeout, plays armatures on real townsfolk Actor meshes
// and the player's own character (Rangga/Nadia + store clothes), respects prefersStill & camera shake,
// and ALWAYS calls endFilm() on completion, skip, error, timeout, or unmount.
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Actor } from "../../game/Actor.tsx";
import type { Body } from "../../game/body.ts";
import { createSkeleton, endFilm, type Film, startFilm } from "../../game/film.ts";
import { CURB_HEIGHT } from "../../game/layout.ts";
import { useSettings } from "../../game/settings.ts";
import { live, prefersStill } from "../../game/world.ts";
import { setWorkshop } from "../../workshop/state.ts";
import { bindSceneRig, type BoundSceneRig, sampleSceneRig } from "./armature.ts";
import { cutAt, FILMS, type FilmDef, fromFilmOrigin, subtitleAt } from "./catalog.ts";
import { type ActiveFilmSession, useFilms } from "./store.ts";

const LOAD_TIMEOUT_MS = 4000;

interface ActorSlot {
  role: string;
  who: string;
  colour: string;
  x: number;
  z: number;
  yaw: number;
  skeleton: THREE.Skeleton;
  places: THREE.Vector3[];
  turns: THREE.Quaternion[];
}

function ActiveFilmScene({ session, def }: { session: ActiveFilmSession; def: FilmDef }) {
  const [rig, setRig] = useState<BoundSceneRig | null>(null);

  // Pre-allocate actor skeletons & bone-buffer arrays once per scene (zero allocations in act/shoot!)
  const actorSlots = useMemo<ActorSlot[]>(
    () =>
      def.actors.map((spec) => {
        const skeleton = createSkeleton();
        return {
          ...spec,
          skeleton,
          places: skeleton.bones.map((b) => b.position),
          turns: skeleton.bones.map((b) => b.quaternion),
        };
      }),
    [def],
  );

  // Pre-allocated scratch vectors for shoot() / act()
  const scratch = useRef({
    elapsed: 0,
    camTimeSmooth: def.styleTimes?.[session.interactiveChoice] ?? 0,
    lastFov: -1,
    firedNoise: new Set<number>(),
    firedWorkshop: new Set<number>(),
    shotPos: new THREE.Vector3(),
    aimPos: new THREE.Vector3(),
    worldShot: new THREE.Vector3(),
    worldAim: new THREE.Vector3(),
    originQuat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), def.origin.facing),
    originPos: new THREE.Vector3(def.origin.x, CURB_HEIGHT, def.origin.z),
  });

  // 1. Lazy-load the scene GLB with a strict 4-second timeout fallback so player is never locked
  useEffect(() => {
    let cancelled = false;
    const loader = new GLTFLoader();
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        useFilms.getState().finish(true);
      }
    }, LOAD_TIMEOUT_MS);

    const roles = [...def.actors.map((a) => a.role), ...(def.player ? ["player"] : [])];
    loader.load(
      def.glb,
      (gltf) => {
        window.clearTimeout(timer);
        if (cancelled) return;
        try {
          const bound = bindSceneRig(gltf.scene, gltf.animations, roles, def.interactive === "choose-style");
          setRig(bound);
        } catch {
          useFilms.getState().finish(true);
        }
      },
      undefined,
      () => {
        window.clearTimeout(timer);
        if (!cancelled) useFilms.getState().finish(true);
      },
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [def]);

  // 2. Start `startFilm()` once the rig is bound, and ALWAYS clean up with `endFilm()` on unmount
  useEffect(() => {
    if (!rig) return;
    const s = scratch.current;
    s.elapsed = 0;
    s.lastFov = -1;
    s.firedNoise.clear();
    s.firedWorkshop.clear();
    s.originQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), def.origin.facing);
    s.originPos.set(def.origin.x, CURB_HEIGHT, def.origin.z);

    const playerOrigin = def.player ? fromFilmOrigin(def.origin, def.player.x, def.player.z) : null;
    const playerYaw = def.player ? def.origin.facing + def.player.yaw : 0;

    const stepRig = (dt: number) => {
      const filmStore = useFilms.getState();
      const curSession = filmStore.active;
      if (!curSession || curSession !== session) return null;

      s.elapsed += dt;
      const stillMode = prefersStill || !useSettings.getState().shake;

      // Determine actor animation timestamp & camera timestamp
      let actorT = Math.min(s.elapsed, def.duration);
      let camT = actorT;

      if (def.interactive === "choose-style" && def.styleTimes) {
        actorT = s.elapsed % def.duration;
        const targetCamT = def.styleTimes[curSession.interactiveChoice] ?? 2.0;
        if (stillMode) {
          s.camTimeSmooth = targetCamT;
        } else {
          s.camTimeSmooth += (targetCamT - s.camTimeSmooth) * Math.min(1, dt * 6.0);
        }
        camT = s.camTimeSmooth;
      } else if (stillMode) {
        // Reduced motion: keep camera completely still at the midpoint of each cut with clean cuts between shots
        const c = cutAt(def, actorT);
        camT = (c.start + c.end) * 0.5;
      }

      sampleSceneRig(rig, actorT, camT);

      // Update NPC Actor skeletons from their bound armatures
      for (const slot of actorSlots) {
        const bound = rig.actors.get(slot.role);
        if (bound) bound.read(slot.places, slot.turns);
      }

      // Fire one-shot sound cues at exact timestamps
      if (def.noises) {
        for (let i = 0; i < def.noises.length; i++) {
          if (s.firedNoise.has(i)) continue;
          const cue = def.noises[i]!;
          if (s.elapsed >= cue.at) {
            s.firedNoise.add(i);
            const pos = fromFilmOrigin(def.origin, cue.lx, cue.lz);
            live.noises.push({ kind: cue.kind, x: pos.x, z: pos.z });
          }
        }
      }

      // Fire live workshop events (e.g. Scene 5 lights on at 1.6s, rolling doors climbing at 3.2s)
      if (def.workshopEvents) {
        for (let i = 0; i < def.workshopEvents.length; i++) {
          if (s.firedWorkshop.has(i)) continue;
          const ev = def.workshopEvents[i]!;
          if (s.elapsed >= ev.at) {
            s.firedWorkshop.add(i);
            setWorkshop({
              ...(ev.open ? { open: ev.open } : {}),
              ...(ev.look ? { look: ev.look } : {}),
              ...(ev.useChosenStyle ? { style: curSession.chosenStyle ?? "restore" } : {}),
            });
          }
        }
      }

      // Update subtitle (store deduplicates identical cues -> zero per-frame React re-renders)
      const subT = def.interactive === "choose-style" ? camT : actorT;
      filmStore.setSubtitle(subtitleAt(def, subT));

      return { actorT, camT };
    };

    const film: Film = {
      player: Boolean(def.player),
      act: (body: Body, dt: number) => {
        const res = stepRig(dt);
        if (!res || !def.player || !playerOrigin) return;
        body.root.x = playerOrigin.x;
        body.root.y = CURB_HEIGHT;
        body.root.z = playerOrigin.z;
        body.root.yaw = playerYaw;
        const playerBound = rig.actors.get("player");
        if (playerBound) playerBound.read(body.places, body.turns);
      },
      shoot: (camera: THREE.PerspectiveCamera, dt: number) => {
        // If there is no player in this film, drive the rig from shoot()
        if (!def.player) {
          const res = stepRig(dt);
          if (!res) return;
        }
        const curSession = useFilms.getState().active;
        if (!curSession || curSession !== session) return;

        // Place camera from Blender's `shot` & `aim` empties transformed to Malang world coords
        if (rig.shot && rig.aim) {
          s.shotPos.copy(rig.shot.position);
          s.aimPos.copy(rig.aim.position);
          s.worldShot.copy(s.shotPos).applyQuaternion(s.originQuat).add(s.originPos);
          s.worldAim.copy(s.aimPos).applyQuaternion(s.originQuat).add(s.originPos);
          camera.position.copy(s.worldShot);
          camera.lookAt(s.worldAim);
        }

        // Apply cut lens FOV cleanly
        const c = cutAt(def, def.interactive === "choose-style" ? s.camTimeSmooth : s.elapsed);
        if (Math.abs(camera.fov - c.fov) > 0.05) {
          camera.fov = c.fov;
          camera.updateProjectionMatrix();
        }

        // Finish non-interactive scenes once duration completes
        if (!def.interactive && s.elapsed >= def.duration) {
          useFilms.getState().finish(false);
        }
      },
    };

    const started = startFilm(film);
    if (!started) {
      useFilms.getState().finish(true);
      return () => {
        rig.dispose();
        endFilm();
      };
    }

    return () => {
      rig.dispose();
      endFilm();
    };
  }, [rig, def, session, actorSlots]);

  return (
    <group
      name={`film-${def.id}`}
      position={[def.origin.x, CURB_HEIGHT, def.origin.z]}
      rotation={[0, def.origin.facing, 0]}
    >
      {actorSlots.map((slot) => (
        <group key={slot.role} position={[slot.x, 0, slot.z]} rotation={[0, slot.yaw, 0]}>
          <Suspense fallback={null}>
            <Actor who={slot.who} skeleton={slot.skeleton} colour={slot.colour} />
          </Suspense>
        </group>
      ))}
    </group>
  );
}

/** Mounted inside MissionWorld; renders nothing & loads zero animation files when idle. */
export function FilmPlayer() {
  const active = useFilms((s) => s.active);
  if (!active) return null;
  const def = FILMS[active.id];
  if (!def) return null;
  return <ActiveFilmScene key={`${active.id}-${active.replay}`} session={active} def={def} />;
}
