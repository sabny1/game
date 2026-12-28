import { Arena } from "../online/Arena.tsx";
import { Gates } from "../online/Gates.tsx";
import { Interior, InteriorAhead } from "./Interior.tsx";
import { homeOf } from "../online/homes.ts";
import { Apart } from "../ui/Apart.tsx";
import { feel } from "./feel.ts";
import { hands } from "./hands.ts";
import { useAccount } from "../account/account.ts";
import { callStats, useCall } from "../online/call.ts";
import { useHail } from "../online/hail.ts";
import { micStats } from "../online/openmic.ts";
import { useMemory } from "../memory/memory.ts";
import { usePurse } from "../online/purse.ts";
import { StreetMirror } from "./StreetMirror.tsx";
import { Canvas, useFrame } from "@react-three/fiber";
import { lazy, type ReactNode, Suspense, use, useRef, useState } from "react";
import * as THREE from "three";
import "./light.ts";
import { followTown, hourNow, setClock, townHours } from "./clock.ts";
import { lend, takeOut, useFleet } from "./fleet.ts";
import { useSale } from "../showroom/sale.ts";
import { useOpen } from "../online/open.ts";
import { City } from "./City.tsx";
import { Finish, PlainFinish } from "./Finish.tsx";
import { Home } from "./Home.tsx";
import { Showroom } from "../showroom/Showroom.tsx";
import { Workshop } from "../workshop/Workshop.tsx";
import { Distro } from "./Distro.tsx";
import { Held } from "./Held.tsx";
import { Kedai } from "./Kedai.tsx";
import { Museum } from "./Museum.tsx";
import { Player } from "./Player.tsx";
import { Rider } from "./Rider.tsx";
import { Sky } from "./Sky.tsx";
import { RoadThings } from "./RoadThings.tsx";
import { StreetSigns } from "./StreetSigns.tsx";
import { Beams } from "./Beams.tsx";
import { Rides } from "./Rides.tsx";
import { Others } from "../online/Others.tsx";
import { Sound } from "./Sound.tsx";
import { Trails } from "./Trails.tsx";
import { People } from "./Crowd.tsx";
import { Life } from "./Life.tsx";
import { Needs } from "./Needs.tsx";
import { Stations } from "./Stations.tsx";
import { Traffic } from "./Traffic.tsx";
import { useSettings } from "./settings.ts";
import { endFilm, startFilm } from "./film.ts";
import { isLowPower, live, useWorld } from "./world.ts";
import { applyLevel, guessLevel, pace, quality } from "./pace.ts";
import { useFirstModels } from "./model.ts";
import { cityFiles } from "./tiles.ts";
import { others, useOnline } from "../online/town.ts";
import { bePatient, patience } from "./patient.ts";
import { isWarm } from "./warm.ts";

// Asked for at once, side by side with the models.
void cityFiles();

/** Waits until it is known where the streets and walls are, and the first models are in. */
function Grounded({ children }: { children: ReactNode }) {
  useFirstModels();
  use(cityFiles());
  return children;
}

/** Lifts the curtain after a few frames, when shaders and textures are in. */
function Ready() {
  const frames = useRef(0);
  useFrame(({ gl }) => {
    if (isWarm(gl) && ++frames.current === 6) useWorld.getState().setReady();
  });
  return null;
}

/** Watches how smoothly it runs, and trades picture for speed. */
function Pace({ onChange }: { onChange(): void }) {
  useFrame(({ gl }, delta) => {
    if (!isWarm(gl) || !useWorld.getState().ready || !pace.step(delta)) return;
    applyLevel();
    onChange();
  });
  return null;
}

/** Has a folder of its own: src/missions. */
const Missions = lazy(() => import("../missions/World.tsx"));
const MOST_PIXELS = Math.min(globalThis.devicePixelRatio ?? 1, isLowPower ? 1.5 : 1.75);

/** A phone may take the graphics card away from a page that was put aside. The pictures are gone then, so the game opens again, where the player was. */
function openAgain() {
  const last = Number(sessionStorage.getItem("mampir.reopened") ?? 0);
  // While loading, the title says it. Twice in a minute means that opening again does not help.
  if (useWorld.getState().mode === "title" || Date.now() - last < 60_000) return;
  const open = () => {
    if (document.visibilityState !== "visible") return;
    sessionStorage.setItem("mampir.reopened", String(Date.now()));
    location.reload();
  };
  document.addEventListener("visibilitychange", open);
  open();
}

export function Scene() {
  const [dpr, setDpr] = useState(() => MOST_PIXELS * quality.sharp);
  const mapOpen = useWorld((s) => s.mapOpen);
  const away = useWorld((s) => s.away);
  const inside = useWorld((s) => s.inside);
  return (
    <Canvas
      // Everything stands still while the city map covers it.
      frameloop={mapOpen ? "never" : "always"}
      shadows={isLowPower ? false : "percentage"}
      dpr={dpr}
      camera={{ near: 0.08, far: 900, fov: 65 }}
      // Finish.tsx smooths edges itself.
      gl={{ antialias: isLowPower, powerPreference: "high-performance" }}
      onCreated={(state) => {
        const { gl } = state;
        // For measuring draw calls and frame times by hand.
        if (import.meta.env.DEV) Object.assign(window, { scene3d: state, world: { live, useWorld, setClock, useSettings, quality, pace, startFilm, endFilm, useAccount, hands, feel, useOnline, others, useMemory, usePurse, useCall, callStats, micStats, useHail, patience, useFleet, takeOut, lend, clock: { followTown, townHours, hourNow }, useSale, usePhone: useOpen, homeOf, films: () => import("../missions/films/store.ts") }, cat: () => import("../missions/films/catalog.ts"), missions: () => import("../missions/store.ts"), play: () => import("../missions/play.ts") });
        bePatient(gl, state.scene);
        if (isLowPower) gl.domElement.addEventListener("webglcontextlost", openAgain);
        guessLevel(gl.getContext());
        setDpr(MOST_PIXELS * quality.sharp);
        gl.toneMapping = THREE.CustomToneMapping;
        // Asking after errors makes the page wait for every shader. Only the dev server needs to know.
        gl.debug.checkShaderErrors = Boolean(import.meta.hot);
      }}
    >
      {/* Without its own boundary the canvas hides the whole page, title included, while models load. */}
      <Suspense fallback={null}>
        <Grounded>
        <Pace onChange={() => setDpr(MOST_PIXELS * quality.sharp)} />
        <Sky />
        {/* The town stays loaded, but nobody can see it from the museum. */}
        <group visible={!away}>
          <City />
          <Traffic />
          <Suspense fallback={null}>
            <People />
            <Life />
          </Suspense>
          <StreetSigns />
          <RoadThings />
          <Stations />
          <Kedai />
          <Distro />
          <Home />
          <Workshop />
          <Showroom />
          <Apart>
            <Suspense fallback={null}>
              <Missions />
            </Suspense>
          </Apart>
        </group>
        <StreetMirror />
        <Needs />
        <Rider />
        <Rides />
        <Gates />
        <Arena />
        <Trails />
        <Beams />
        <Sound />
        {/* On its own, so that the town stays while somebody else is picked. */}
        <Suspense fallback={null}>
          <Player />
        </Suspense>
        <Apart>
          <Others />
        </Apart>
        <Suspense fallback={null}>
          <Held />
        </Suspense>
        <Apart>
          <InteriorAhead />
        </Apart>
        {inside !== null && (
          <Apart>
            <Suspense fallback={null}>
              <Interior house={inside} />
            </Suspense>
          </Apart>
        )}
        {away && inside === null && (
          <Suspense fallback={null}>
            <Museum />
          </Suspense>
        )}
        {isLowPower ? <PlainFinish /> : <Finish />}
        <Ready />
        </Grounded>
      </Suspense>
    </Canvas>
  );
}
