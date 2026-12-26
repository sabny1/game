// Everything the missions put into the 3D town. Drawn inside the canvas, next to the shops.
// Uses city assets (townsfolk via figures.tsx, vehicles.glb via actors.ts) and keeps frame cost tiny.
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ACTOR_MODELS, createActorMaterial, painted, useActorShapes } from "../game/actors.ts";
import { dayNow, hourNow } from "../game/clock.ts";
import { CURB_HEIGHT } from "../game/layout.ts";
import type { Obstacle } from "../game/ride.ts";
import { live, setPin, useWorld, whereabouts } from "../game/world.ts";
import { setWorkshop } from "../workshop/state.ts";
import {
  getWorkshopVisualState,
  WORKSHOP_SPOTS,
  type WorkshopVisualState,
} from "./bengkel.ts";
import { MissionNpc } from "./figures.tsx";
import { FilmPlayer } from "./films/FilmPlayer.tsx";
import { useFilms } from "./films/store.ts";
import { captureCanvasJpeg, evaluatePhotoFrame, photoBridge } from "./photo.ts";
import {
  DELIVERY_ORIGIN,
  DELIVERY_STOPS,
  NEIGHBOR_PICKUP_SPOT,
  PHOTO_GUIDE_SPOT,
  SPARE_PARTS,
  TEST_DRIVE_CHECKPOINTS,
  WORKSHOP_NAME,
  WORKSHOP_SITE,
  WORKSHOP_STYLES,
  type WorkshopStyle,
} from "./quests.ts";
import { type PromptInfo, useMissions } from "./store.ts";

const WORKSHOP_SHOW_RANGE = 135;
const LIGHT_RANGE = 85;

/** Project vehicle displayed at the reopened workshop, using the city's own vehicles.glb. */
function ProjectCar({ style }: { style: WorkshopStyle }) {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const def = WORKSHOP_STYLES.find((s) => s.id === style) ?? WORKSHOP_STYLES[0]!;
  const { geometry, material } = useMemo(() => {
    const base = shapes[def.carModel] ?? shapes["coupe"] ?? Object.values(shapes)[0]!;
    return {
      geometry: painted(base, def.carColour),
      material: createActorMaterial(),
    };
  }, [shapes, def.carModel, def.carColour]);

  useEffect(() => {
    const box: Obstacle = {
      x: WORKSHOP_SPOTS.projectCar.x,
      z: WORKSHOP_SPOTS.projectCar.z,
      heading: WORKSHOP_SPOTS.projectCar.heading,
      halfWidth: 1.05,
      halfLength: 2.35,
    };
    live.placed.push(box);
    return () => {
      const idx = live.placed.indexOf(box);
      if (idx >= 0) live.placed.splice(idx, 1);
    };
  }, []);

  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[WORKSHOP_SPOTS.projectCar.x, CURB_HEIGHT + 0.02, WORKSHOP_SPOTS.projectCar.z]}
      rotation={[0, WORKSHOP_SPOTS.projectCar.heading, 0]}
      castShadow
      receiveShadow
    />
  );
}

/**
 * Drives the workshop building's live state (doors, lights, style in `src/workshop/Workshop.tsx`),
 * adds at most 1 shadowless neon accent light when reopened, and parks the project car in the yard.
 */
function WorkshopSiteVisual({ visual }: { visual: WorkshopVisualState }) {
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const neon = useMemo(() => new THREE.Color(visual.neonColour), [visual.neonColour]);

  useEffect(() => {
    setWorkshop({
      open: visual.done ? [1, 1] : [0.42, 0],
      look: visual.done ? "after" : "before",
      style: visual.done ? visual.style : null,
    });
  }, [visual.done, visual.style]);

  useFrame(() => {
    const me = whereabouts();
    const d = Math.hypot(me.x - WORKSHOP_SITE.x, me.z - WORKSHOP_SITE.z);
    if (group.current) group.current.visible = d < WORKSHOP_SHOW_RANGE;
    if (light.current) light.current.visible = visual.done && d < LIGHT_RANGE;
  });

  return (
    <group ref={group}>
      <group position={[WORKSHOP_SITE.x, CURB_HEIGHT, WORKSHOP_SITE.z]} rotation={[0, WORKSHOP_SITE.facing, 0]}>
        {/* At most 1 shadowless point light (per technical rules) for coloured neon yard spill */}
        <pointLight
          ref={light}
          visible={visual.done}
          position={[-0.6, 3.6, 1.6]}
          color={neon}
          intensity={10}
          distance={16}
          decay={2}
          castShadow={false}
        />
      </group>
      {visual.done && visual.style && (
        <Suspense fallback={null}>
          <ProjectCar style={visual.style} />
        </Suspense>
      )}
    </group>
  );
}

/** Glowing ground ring marking the active test-drive checkpoint on main road asphalt. */
function CheckpointGate({ index }: { index: number }) {
  const cp = TEST_DRIVE_CHECKPOINTS[index];
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const s = 1 + Math.sin(clock.elapsedTime * 4) * 0.06;
    ring.current.scale.set(s, s, 1);
  });
  if (!cp) return null;
  return (
    <group position={[cp.x, 0.08, cp.z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.4, 4.3, 32]} />
        <meshBasicMaterial color="#ffb627" transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[1.6, 2.0, 24]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.75} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Subtle beacon ring for Tante Lilis's relay crate (2-step inspect interaction). */
function InspectBeacon({ x, z }: { x: number; z: number }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const me = whereabouts();
    const visible = Math.hypot(me.x - x, me.z - z) < 90;
    ring.current.visible = visible;
    if (!visible) return;
    const s = 1 + Math.sin(clock.elapsedTime * 3.8) * 0.1;
    ring.current.scale.set(s, s, 1);
  });
  return (
    <mesh ref={ring} position={[x, CURB_HEIGHT + 0.05, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.42, 0.56, 20]} />
      <meshBasicMaterial color="#26d4b8" transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

/**
 * Captures the WebGL canvas on the EXACT same frame right after Finish/PlainFinish (priority 1)
 * finishes drawing to the default framebuffer, preventing black frames when preserveDrawingBuffer is false.
 * Costs a single null-check on normal frames.
 */
function PhotoCaptureHook() {
  useFrame(({ gl }) => {
    const req = photoBridge.pending;
    if (!req) return;
    photoBridge.pending = null;
    const dataUrl = captureCanvasJpeg(gl.domElement, 480, 0.72);
    const me = whereabouts();
    live.noises.push({ kind: "shutter", x: me.x, z: me.z });
    req.onCaptured({
      landmarkId: req.landmarkId,
      dataUrl,
      gameHour: hourNow(),
      gameDay: dayNow(),
    });
  }, 2);
  return null;
}

/** Per-frame proximity, test-drive checkpoint, landmark framing & bump watcher (zero allocations per frame). */
function MissionLoop() {
  const prev = useRef({
    carHit: 9,
    rideHit: 9,
    coughPlayed: false,
    camPos: new THREE.Vector3(),
    camDir: new THREE.Vector3(),
  });

  useFrame(({ clock, camera }, delta) => {
    const world = useWorld.getState();
    const store = useMissions.getState();
    if (world.mode === "title" || world.mapOpen || world.away || world.travelling || world.filming) {
      if (store.photoFrame) store.setPhotoFrame(null);
      return;
    }

    // Smoothly turn the player character to face the NPC during regular dialogs (walking mode)
    if (store.dialog?.npcPos && world.mode === "walking") {
      const dt = Math.min(delta, 0.05);
      const dx = store.dialog.npcPos.x - live.walker.x;
      const dz = store.dialog.npcPos.z - live.walker.z;
      if (Math.hypot(dx, dz) > 0.25) {
        const want = Math.atan2(-dx, -dz);
        const diff = Math.atan2(Math.sin(want - live.walker.heading), Math.cos(want - live.walker.heading));
        live.walker.heading += diff * (1 - Math.exp(-dt * 8));
      }
    }

    const { state } = store;
    const { main } = state;
    const me = whereabouts();
    const moving = world.mode === "walking" || world.mode === "riding" || world.mode === "driving";

    // Detect fresh vehicle collisions for test drive & thermos errand
    const carHitNow = live.car.sinceHit < prev.current.carHit && live.car.hit > 0.14;
    const rideHitNow = live.ride.sinceHit < prev.current.rideHit && live.ride.hit > 0.14;
    prev.current.carHit = live.car.sinceHit;
    prev.current.rideHit = live.ride.sinceHit;

    if (main.testDrive.active && (world.mode === "driving" || world.mode === "riding")) {
      if (carHitNow) store.driveHit(live.car.hit);
      if (rideHitNow) store.driveHit(live.ride.hit);

      const cp = TEST_DRIVE_CHECKPOINTS[main.testDrive.nextCheckpoint];
      if (cp && Math.hypot(me.x - cp.x, me.z - cp.z) < cp.radius) {
        const nextIdx = main.testDrive.nextCheckpoint + 1;
        store.checkpoint(main.testDrive.nextCheckpoint, clock.elapsedTime);
        live.noises.push({ kind: "bell", x: cp.x, z: cp.z });
        if (nextIdx < TEST_DRIVE_CHECKPOINTS.length) {
          const nextCp = TEST_DRIVE_CHECKPOINTS[nextIdx]!;
          setPin({ x: nextCp.x, z: nextCp.z, name: nextCp.name });
        } else {
          const after = useMissions.getState().state;
          setPin(null);
          store.showToast(
            `Shakedown complete! Grade ${after.main.bestDriveGrade ?? "B"} (${after.main.bestDriveSeconds ?? 0}s). Talk to Pak Darmo at ${WORKSHOP_NAME}.`,
          );
        }
      }
    }

    if (main.stage === "coffee" && main.neighborStep === "return" && (carHitNow || rideHitNow)) {
      store.bumpThermos();
    }

    if (state.delivery.run?.active && (rideHitNow || carHitNow)) {
      store.deliveryHit();
    }

    // Play distant stalled-engine atmosphere once as player first nears the shuttered workshop
    if (main.stage === "meet" && !prev.current.coughPlayed) {
      if (Math.hypot(me.x - WORKSHOP_SITE.x, me.z - WORKSHOP_SITE.z) < 18) {
        prev.current.coughPlayed = true;
        live.noises.push({ kind: "engine-fails", x: WORKSHOP_SITE.x, z: WORKSHOP_SITE.z });
      }
    }

    if (!moving || store.dialog || store.journalOpen) {
      if (store.prompt) store.setPrompt(null);
      if (store.photoFrame) store.setPhotoFrame(null);
      return;
    }

    // Compute closest active interaction target
    const reach = world.mode === "walking" ? 4.8 : 7.0;
    let best: { dist: number; prompt: PromptInfo } | null = null;
    const consider = (x: number, z: number, prompt: PromptInfo, maxDist = reach) => {
      const d = Math.hypot(me.x - x, me.z - z);
      if (d <= maxDist && (!best || d < best.dist)) best = { dist: d, prompt };
    };

    const ownerSpot = main.stage === "done" ? WORKSHOP_SPOTS.ownerAfter : WORKSHOP_SPOTS.ownerBefore;
    const mechSpot = main.stage === "done" ? WORKSHOP_SPOTS.mechanicAfter : WORKSHOP_SPOTS.mechanicBefore;

    if (main.stage === "meet") {
      consider(ownerSpot.x, ownerSpot.z, { id: "workshop-meet", label: "Talk to Pak Darmo", sublabel: WORKSHOP_NAME }, reach + 1.5);
    } else if (main.stage === "parts") {
      for (const p of SPARE_PARTS) {
        if (main.parts[p.id]) continue;
        consider(p.spot.x, p.spot.z, { id: `part-${p.id}`, label: `Talk to ${p.npcName}`, sublabel: p.name });
        if (p.inspectOffset && !main.partSubsteps[p.id]) {
          consider(
            p.spot.x + p.inspectOffset.dx,
            p.spot.z + p.inspectOffset.dz,
            { id: `inspect-${p.id}`, label: p.inspectOffset.prompt, sublabel: p.npcName },
            4.2,
          );
        }
      }
      consider(ownerSpot.x, ownerSpot.z, { id: "workshop-parts-hint", label: "Check in with Pak Darmo", sublabel: WORKSHOP_NAME });
    } else if (main.stage === "coffee") {
      if (main.neighborStep === "idle") {
        consider(WORKSHOP_SPOTS.neighbor.x, WORKSHOP_SPOTS.neighbor.z, {
          id: "neighbor-start",
          label: "Talk to Bu Ratna",
          sublabel: "Free coffee path (no purchase)",
        });
      } else if (main.neighborStep === "fetch") {
        consider(NEIGHBOR_PICKUP_SPOT.x, NEIGHBOR_PICKUP_SPOT.z, {
          id: "neighbor-pickup",
          label: "Pick up hot thermos",
          sublabel: "For Bu Ratna's warung",
        });
      } else if (main.neighborStep === "return") {
        consider(WORKSHOP_SPOTS.neighbor.x, WORKSHOP_SPOTS.neighbor.z, {
          id: "neighbor-return",
          label: "Deliver thermos to Bu Ratna",
          sublabel: "Brew coffee for the crew",
        });
      }
      consider(ownerSpot.x, ownerSpot.z, {
        id: "workshop-coffee-info",
        label: "Talk to Pak Darmo",
        sublabel: "Kedai Mampir OR Bu Ratna",
      });
    } else if (main.stage === "test-drive") {
      if (!main.testDrive.active) {
        consider(mechSpot.x, mechSpot.z, { id: "workshop-test-drive", label: "Start Shakedown Test", sublabel: "Talk to Raka" }, reach + 1.5);
        consider(ownerSpot.x, ownerSpot.z, { id: "workshop-test-drive", label: "Start Shakedown Test", sublabel: "Talk to Pak Darmo" }, reach + 1.5);
      }
    } else if (main.stage === "choose") {
      consider(ownerSpot.x, ownerSpot.z, { id: "workshop-choose", label: "Choose Garage Direction", sublabel: "Track · Restore · Street" }, reach + 1.5);
      consider(mechSpot.x, mechSpot.z, { id: "workshop-choose", label: "Choose Garage Direction", sublabel: "Track · Restore · Street" }, reach + 1.5);
    } else if (main.stage === "done") {
      consider(ownerSpot.x, ownerSpot.z, { id: "workshop-done", label: `Talk to Pak Darmo`, sublabel: `${WORKSHOP_NAME} (Open)` });
      consider(mechSpot.x, mechSpot.z, { id: "workshop-done", label: `Talk to Raka`, sublabel: "Replay test drive / style" });
    }

    // Side activity M5: Kayutangan Express motorbike delivery (available anytime except during test drive)
    if (!main.testDrive.active) {
      if (state.delivery.run?.active) {
        const stop = DELIVERY_STOPS[state.delivery.run.stopIndex];
        if (stop) {
          consider(
            stop.spot.x,
            stop.spot.z,
            { id: "delivery-drop", label: `Deliver to ${stop.recipient}`, sublabel: stop.item },
            reach + 1.5,
          );
        }
      } else {
        consider(
          DELIVERY_ORIGIN.x,
          DELIVERY_ORIGIN.z,
          { id: "delivery-start", label: "Kayutangan Express", sublabel: "Start motorbike delivery" },
          reach + 1.2,
        );
        // Side activity M6: Malang Lens street photographer guide (Mbak Sekar)
        consider(
          PHOTO_GUIDE_SPOT.x,
          PHOTO_GUIDE_SPOT.z,
          { id: "photo-guide", label: "Talk to Mbak Sekar", sublabel: "Malang Lens photo hunt" },
          reach + 1.0,
        );
      }
    }

    // Side activity M6: Evaluate camera landmark framing (no map pins, zero allocations)
    camera.getWorldPosition(prev.current.camPos);
    camera.getWorldDirection(prev.current.camDir);
    const frame = evaluatePhotoFrame(
      prev.current.camPos.x,
      prev.current.camPos.z,
      prev.current.camDir.x,
      prev.current.camDir.z,
      state.photos,
    );
    store.setPhotoFrame(
      frame ? { landmarkId: frame.landmark.id, alreadyCaptured: frame.alreadyCaptured, quality: frame.quality } : null,
    );

    // Active NPC prompts always win [G]; otherwise offer Snap Photo when a landmark is framed cleanly
    if (!best && frame?.quality === "ready") {
      best = {
        dist: 0,
        prompt: {
          id: `photo-snap:${frame.landmark.id}`,
          label: frame.alreadyCaptured ? `Retake: ${frame.landmark.title}` : "Snap Landmark Photo",
          sublabel: frame.alreadyCaptured ? "Update album shot" : "Malang Lens",
        },
      };
    }

    store.setPrompt(best ? (best as { prompt: PromptInfo }).prompt : null);
  });

  return null;
}

export default function MissionWorld() {
  const state = useMissions((s) => s.state);
  const activeFilm = useFilms((s) => s.active);
  const visual = useMemo(() => getWorkshopVisualState(state), [state]);

  const ownerSpot = visual.done ? WORKSHOP_SPOTS.ownerAfter : WORKSHOP_SPOTS.ownerBefore;
  const mechSpot = visual.done ? WORKSHOP_SPOTS.mechanicAfter : WORKSHOP_SPOTS.mechanicBefore;
  const { main } = state;

  return (
    <group name="missions-world">
      <MissionLoop />
      <PhotoCaptureHook />
      <FilmPlayer />
      <WorkshopSiteVisual visual={visual} />

      {/* Hide regular mission NPCs while a cutscene renders its animated cast to prevent duplicates */}
      {!activeFilm && (
        <>
          {/* Workshop crew (city townsfolk models via figures.tsx) */}
          <MissionNpc
            who="slamet"
            colour="#50606b"
            x={ownerSpot.x}
            z={ownerSpot.z}
            facing={ownerSpot.facing}
            beacon={main.stage === "meet" || main.stage === "choose"}
            beaconColour={visual.done ? visual.neonColour : "#ffb627"}
          />
          <MissionNpc
            who="raka"
            colour="#2a3340"
            x={mechSpot.x}
            z={mechSpot.z}
            facing={mechSpot.facing}
            beacon={main.stage === "test-drive" && !main.testDrive.active}
          />

          {/* Neighbor Bu Ratna beside the workshop */}
          <MissionNpc
            who="yati"
            colour="#8a6f5c"
            x={WORKSHOP_SPOTS.neighbor.x}
            z={WORKSHOP_SPOTS.neighbor.z}
            facing={WORKSHOP_SPOTS.neighbor.facing}
            beacon={main.stage === "coffee" && (main.neighborStep === "idle" || main.neighborStep === "return")}
            beaconColour="#26d4b8"
          />

          {/* Spare part NPCs (only mounted during "parts" for remaining parts) */}
          {main.stage === "parts" &&
            SPARE_PARTS.filter((p) => !main.parts[p.id]).map((p) => (
              <group key={p.id}>
                <MissionNpc
                  who={p.npcModel}
                  colour={p.npcColour}
                  x={p.spot.x}
                  z={p.spot.z}
                  facing={p.heading}
                  beacon
                />
                {p.inspectOffset && !main.partSubsteps[p.id] && (
                  <InspectBeacon x={p.spot.x + p.inspectOffset.dx} z={p.spot.z + p.inspectOffset.dz} />
                )}
              </group>
            ))}

          {/* Neighbor pickup contact on Jl. Buring */}
          {main.stage === "coffee" && main.neighborStep === "fetch" && (
            <MissionNpc
              who="dewi"
              colour="#8fa3b5"
              x={NEIGHBOR_PICKUP_SPOT.x}
              z={NEIGHBOR_PICKUP_SPOT.z}
              facing={0.98}
              beacon
              beaconColour="#26d4b8"
            />
          )}

          {/* M5: Kayutangan Express courier dispatcher at Kedai Mampir yard edge */}
          <MissionNpc
            who="dito"
            colour="#2a3340"
            x={DELIVERY_ORIGIN.x}
            z={DELIVERY_ORIGIN.z}
            facing={Math.PI}
            beacon={!main.testDrive.active && !state.delivery.run?.active && main.stage === "done"}
            beaconColour="#26d4b8"
          />

          {/* M6: Malang Lens zine photographer (Mbak Sekar) along Kayutangan sidewalk */}
          <MissionNpc
            who="kiki"
            colour="#4a5138"
            x={PHOTO_GUIDE_SPOT.x}
            z={PHOTO_GUIDE_SPOT.z}
            facing={Math.PI}
            beacon={!main.testDrive.active && Object.keys(state.photos).length === 0 && main.stage === "done"}
            beaconColour="#ffb627"
          />

          {/* M5: Active delivery recipient at current destination */}
          {state.delivery.run?.active && (() => {
            const stop = DELIVERY_STOPS[state.delivery.run.stopIndex];
            if (!stop) return null;
            return (
              <MissionNpc
                who={stop.npcModel}
                colour={stop.npcColour}
                x={stop.spot.x}
                z={stop.spot.z}
                facing={0}
                beacon
                beaconColour="#26d4b8"
              />
            );
          })()}
        </>
      )}

      {/* Active Test Drive checkpoint gate */}
      {main.testDrive.active && <CheckpointGate index={main.testDrive.nextCheckpoint} />}
    </group>
  );
}
