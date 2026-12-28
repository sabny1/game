// Everything the missions show on top of the picture. Starts after the player clicks Start.
// All classes use ms- prefix, max z-index 2, and stay clear of HUD signs, map, wallet & pedals.
import { useCallback, useEffect, useState } from "react";
import { clockText, dayText } from "../game/clock.ts";
import { KEDAI } from "../game/layout.ts";
import { isLowPower, live, setPin, useWorld, whereabouts } from "../game/world.ts";
import { WORKSHOP_SPOTS } from "./bengkel.ts";
import { getActiveObjective, perksOf } from "./engine.ts";
import { FILM_LIST } from "./films/catalog.ts";
import { FilmOverlay } from "./films/FilmOverlay.tsx";
import { useFilms } from "./films/store.ts";
import { OjekHud } from "../ojek/Hud.tsx";
import { useOjek } from "../ojek/play.ts";
import { photoBridge } from "./photo.ts";
import {
  DELIVERY_ORIGIN,
  DELIVERY_STOPS,
  LANDMARK_PHOTOS,
  NEIGHBOR_PICKUP_SPOT,
  PHOTO_GUIDE_SPOT,
  nextPart,
  SPARE_PARTS,
  WORKSHOP_NAME,
  WORKSHOP_STYLES,
} from "./quests.ts";
import { BASES } from "../game/bases.ts";
import { carOut } from "../game/fleet.ts";
import { borrow, fitToRace, hasBike, hasCar } from "./loan.ts";
import { beginChase, beginDrift, beginExpress, beginEscape, beginNight, beginRace, beginShutter, backOnTrack, giveUp, chooseCar, nightfall, play, pull, tellPlan, usePlay } from "./play.ts";
import { pulls, races, RunHud } from "./RunHud.tsx";
import { startMissionSync, useMissions } from "./store.ts";
import "./missions.css";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable;
}

/** The missions, and the motorbike taxi that shares their place on screen. */
export default function Panel() {
  return (
    <>
      <MissionPanel />
      <OjekHud />
    </>
  );
}

/** Pak Darmo knows how one earns the first motorbike: by carrying people on a borrowed one. */
function askForWork() {
  const store = useMissions.getState();
  const me = whereabouts();
  const base = [...BASES].sort((a, b) => Math.hypot(a.bike.x - me.x, a.bike.z - me.z) - Math.hypot(b.bike.x - me.x, b.bike.z - me.z))[0]!;
  const ready = hasBike();
  store.openDialog({
    speaker: "Pak Darmo",
    npcPos: WORKSHOP_SPOTS.ownerBefore,
    lines: [
      "When I was your age I carried half of Malang on the back of my motorbike. You can do that too!",
      ready ? "You have a motorbike. Open Kera Ride in your phone, sign up under Drive, and start taking orders." : `Open Kera Ride in your phone and sign up under Drive. Drivers may borrow a motorbike at the pangkalan, ${base.name}.`,
      "Stop gently and don't hit anything. Every passenger pays, and when you have saved enough you buy your own.",
    ],
    index: 0,
    onDone: () => {
      if (!ready) setPin({ x: base.bike.x, z: base.bike.z, name: `Pangkalan ${base.name}` });
      store.showToast(ready ? "Kera Ride is in your phone." : `Pinned the pangkalan at ${base.name}. Kera Ride is in your phone.`);
    },
  });
}
/** With whose car: the workshop has one for whoever has none, or none that is fast enough. */
function raceChoices(go: () => void, label: string) {
  const pick = (own: boolean) => () => {
    chooseCar(own);
    go();
  };
  if (!carOut()) return [{ id: "race", label: `${label}, in Raka's coupe`, onPick: pick(false) }];
  if (fitToRace()) return [{ id: "race", label, onPick: pick(true) }];
  return [
    { id: "race", label: `${label}, in Raka's coupe`, onPick: pick(false) },
    { id: "race-own", label: `${label}, in my own ${live.car.spec.name}`, onPick: pick(true) },
  ];
}

function MissionPanel() {
  const mode = useWorld((s) => s.mode);
  const mapOpen = useWorld((s) => s.mapOpen);
  const settingsOpen = useWorld((s) => s.settingsOpen);
  const travelling = useWorld((s) => s.travelling);
  const away = useWorld((s) => s.away);
  const filming = useWorld((s) => s.filming);

  const state = useMissions((s) => s.state);
  const journalOpen = useMissions((s) => s.journalOpen);
  // An order or a driver who waits comes first: both answer to G.
  const asked = useOjek((s) => s.offer !== null || s.asks || s.act !== null);
  const prompt = useMissions((s) => (asked ? null : s.prompt));
  const dialog = useMissions((s) => s.dialog);
  const toast = useMissions((s) => s.toast);
  const photoFrame = useMissions((s) => s.photoFrame);
  const activeFilm = useFilms((s) => s.active);
  const dark = useFilms((s) => s.dark);
  const playing = usePlay((s) => s.kind);
  const carded = usePlay((s) => s.card !== null);
  const taxi = useOjek((s) => s.sign !== null || s.offer !== null || s.asks || s.receipt !== null || s.bill !== null);

  const [tab, setTab] = useState<"main" | "side" | "album">("main");
  const [flash, setFlash] = useState(false);
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  // Sync with signed-in account slot, on-chain Memory NFT bits, and read-only Kedai Mampir order status
  useEffect(() => startMissionSync(), []);

  // Auto-clear toast after 5 seconds
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useMissions.getState().showToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Brief shutter flash when snapping a landmark photo
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(false), 180);
    return () => clearTimeout(t);
  }, [flash]);

  const snapLandmark = useCallback((landmarkId: string) => {
    const lm = LANDMARK_PHOTOS.find((l) => l.id === landmarkId);
    if (!lm) return;
    const wasNew = !useMissions.getState().state.photos[landmarkId];
    photoBridge.pending = {
      landmarkId,
      onCaptured: ({ dataUrl, gameHour, gameDay }) => {
        const ms = useMissions.getState();
        ms.savePhoto(landmarkId, { takenAt: Date.now(), gameHour, gameDay, dataUrl });
        setFlash(true);
        const total = Object.keys(useMissions.getState().state.photos).length;
        if (wasNew && total === LANDMARK_PHOTOS.length) {
          ms.showToast(`Malang Lens complete (${total}/${LANDMARK_PHOTOS.length})! Check your Album or tell Mbak Sekar.`);
        } else if (wasNew) {
          ms.showToast(`Captured (${total}/${LANDMARK_PHOTOS.length}): ${lm.title} — ${lm.fact}`);
        } else {
          ms.showToast(`Updated album photo: ${lm.title} (${dayText(gameDay)} ${clockText(gameHour)})`);
        }
      },
    };
  }, []);

  const hidden =
    mapOpen ||
    settingsOpen ||
    travelling ||
    away ||
    filming ||
    (mode !== "walking" && mode !== "riding" && mode !== "driving");

  /** To the line: night falls, everybody comes to watch, and then the lights count down. */
  const lineUp = useCallback(() => {
    useMissions.getState().closeDialog();
    if (useFilms.getState().play("scene-3-startline", { onComplete: beginRace })) nightfall();
  }, []);

  const openStylePicker = useCallback(() => {
    const store = useMissions.getState();
    const { mode: how } = useWorld.getState();
    if (how === "riding" || how === "driving") {
      store.showToast("Get off your ride first (F), then come and talk.");
      return;
    }
    const finalizeStyle = (styleId: (typeof WORKSHOP_STYLES)[number]["id"]) => {
      const st = WORKSHOP_STYLES.find((x) => x.id === styleId) ?? WORKSHOP_STYLES[0]!;
      store.pickStyle(st.id);
      live.noises.push({ kind: "bell", x: WORKSHOP_SPOTS.ownerAfter.x, z: WORKSHOP_SPOTS.ownerAfter.z });
      setPin(null);
      useFilms.getState().play("scene-5-night", {
        chosenStyle: st.id,
        onComplete: () => {
          store.openDialog({
            speaker: st.champion,
            lines: [`${WORKSHOP_NAME} is officially back open! ${st.rewardNote}`],
            index: 0,
          });
          store.showToast(`${WORKSHOP_NAME} reopened — ${st.title}!`);
        },
      });
    };

    // Play Scene 4 interactive 3-mechanic showcase when on foot
    const startedInteractive = useFilms.getState().play("scene-4-choose", {
      onPickStyle: finalizeStyle,
      onComplete: () => {
        // If player skipped Scene 4 without picking yet, open the clean dialog picker so they're never stuck
        if (useMissions.getState().state.main.stage === "choose") {
          store.openDialog({
            speaker: `${WORKSHOP_NAME} — Crew Pitch`,
            npcPos: WORKSHOP_SPOTS.ownerBefore,
            lines: [
              "Every mechanic has a vision for the garage. Pick the direction that fits Malang's streets — the lights, decor, and project car will stay this way.",
            ],
            index: 0,
            choices: WORKSHOP_STYLES.map((st) => ({
              id: st.id,
              label: `${st.title} (${st.champion} · ${st.neonLabel}) — ${st.pitch}`,
              onPick: () => finalizeStyle(st.id),
            })),
          });
        }
      },
    });
    if (startedInteractive) return;

    // Fallback when re-switching style after done or when already watched Scene 4
    store.openDialog({
      speaker: `${WORKSHOP_NAME} — Crew Pitch`,
      npcPos: WORKSHOP_SPOTS.ownerAfter,
      lines: [
        "Every mechanic has a vision for the garage. Pick the direction that fits Malang's streets — the lights, decor, and project car will stay this way.",
      ],
      index: 0,
      choices: WORKSHOP_STYLES.map((st) => ({
        id: st.id,
        label: `${st.title} (${st.champion} · ${st.neonLabel}) — ${st.pitch}`,
        onPick: () => finalizeStyle(st.id),
      })),
    });
  }, []);

  const handleInteract = useCallback(() => {
    const store = useMissions.getState();
    if (store.dialog) {
      store.advanceDialog();
      return;
    }
    const p = store.prompt;
    if (!p) return;
    const { main } = store.state;

    const onFoot = useWorld.getState().mode === "walking";
    const wheels = useWorld.getState().mode;

    if (p.id === "workshop-meet") {
      if (!onFoot) return store.showToast("Get off your ride first (F), then give him a hand.");
      store.openDialog({
        speaker: "Pak Darmo",
        npcPos: WORKSHOP_SPOTS.ownerBefore,
        lines: ["Ah, just in time! This door has been stuck for six months. Pull when I say, not before."],
        index: 0,
        choices: [{ id: "pull", label: "Grab the other side", onPick: beginShutter }, { id: "later", label: "In a moment", onPick: () => store.closeDialog() }],
      });
      return;
    }

    if (p.id === "workshop-parts-hint") {
      const part = nextPart(main.parts)!;
      // Who met him before there was a plan hears it now.
      tellPlan(() => store.openDialog({
        speaker: "Pak Darmo",
        npcPos: WORKSHOP_SPOTS.ownerBefore,
        lines: ["The night won't last forever, and I can't sit still until she is home."],
        index: 0,
        choices: [
          {
            id: part.id,
            label: `On my way to ${part.npcName}, ${part.spot.road}: ${part.summary}`,
            onPick: () => {
              beginNight();
              setPin({ x: part.spot.x, z: part.spot.z, name: `${part.npcName} (${part.name})` });
              store.closeDialog();
            },
          },
          { id: "work", label: "I need work first. Any ideas?", onPick: askForWork },
        ],
      }));
      return;
    }

    if (p.id.startsWith("part-")) {
      const part = SPARE_PARTS.find((sp) => `part-${sp.id}` === p.id);
      if (!part) return;
      const go = () => {
        store.closeDialog();
        // Out go the lights, and the next thing one does is drive.
        if (part.id === "harness") return void useFilms.getState().play("night-3-dark", { onComplete: beginEscape });
        if (!own) borrow(part.loan.id, part.npcName, part.spot);
        if (part.id === "manifold") beginChase();
        else beginDrift();
      };
      // Theirs may stand around the corner. Otherwise there is one to borrow.
      const own = part.id === "manifold" ? hasCar() || hasBike() : hasCar();
      const ready = part.id === "harness" || (part.id === "coilovers" ? wheels === "driving" : !onFoot);
      if (part.id === "harness" && !onFoot) return store.showToast("Get off your ride first (F), then come and talk.");
      const talk = () => store.openDialog({
        speaker: part.npcName,
        npcPos: part.spot,
        lines: [...part.lines],
        index: 0,
        choices: [
          { id: "go", label: !own ? part.loan.go : ready ? part.go : `${part.go} (${part.id === "coilovers" ? "get your car" : "get your car or motorbike"})`, onPick: go },
          { id: "later", label: "Not yet", onPick: () => store.closeDialog() },
        ],
      });
      beginNight();
      if (part.id === "harness") talk();
      else useFilms.getState().play(part.id === "manifold" ? "night-1-spy" : "night-2-decoy", { onComplete: talk });
      return;
    }

    if (p.id === "workshop-coffee-info") {
      const askCoffee = () => store.openDialog({
        speaker: "Pak Darmo",
        npcPos: WORKSHOP_SPOTS.ownerBefore,
        lines: [
          "She is back where she belongs. But nobody tightens the last bolt without coffee! Either way is fine, and you never have to buy anything:",
        ],
        index: 0,
        choices: [
          {
            id: "pin-kedai",
            label: "Order coffee at Kedai Mampir. Any order counts",
            onPick: () => {
              setPin({ x: KEDAI.x, z: KEDAI.z + 5, name: "Kedai Mampir" });
              store.closeDialog();
              store.showToast("Pinned Kedai Mampir. Complete any coffee order to clear this step.");
            },
          },
          {
            id: "pin-neighbor",
            label: "Help Bu Ratna next door. She makes it for free",
            onPick: () => {
              setPin({ x: WORKSHOP_SPOTS.neighbor.x, z: WORKSHOP_SPOTS.neighbor.z, name: "Bu Ratna's Warung" });
              store.closeDialog();
              store.showToast("Talk to Bu Ratna beside the workshop for the free coffee path.");
            },
          },
        ],
      });
      // The first time they show what they did with the parts.
      useFilms.getState().play("scene-2-fitted", { onComplete: askCoffee });
      return;
    }

    if (p.id === "neighbor-start") {
      store.openDialog({
        speaker: "Bu Ratna (Next-Door Warung)",
        npcPos: WORKSHOP_SPOTS.neighbor,
        lines: [
          "No need to spend money at a café if you don't want to! My sister on Jl. Buring has my big hot-water thermos and snacks.",
          "Bring it back smoothly — keep the ride steady — and I'll brew a fresh pot of Malang coffee for Pak Darmo's crew for free.",
        ],
        index: 0,
        onDone: () => {
          store.startNeighbor();
          if (!hasCar() && !hasBike()) {
            borrow("matic", "Bu Ratna", WORKSHOP_SPOTS.neighbor);
            store.showToast("Bu Ratna's scooter stands at the kerb. Thermos pickup pinned on Jl. Buring.");
          } else
          setPin({ x: NEIGHBOR_PICKUP_SPOT.x, z: NEIGHBOR_PICKUP_SPOT.z, name: "Bu Ratna's Thermos (Jl. Buring)" });
          store.showToast("Thermos pickup pinned on Jl. Buring (no purchase needed).");
        },
      });
      return;
    }

    if (p.id === "neighbor-pickup") {
      store.takeThermos();
      store.triggerHandover(NEIGHBOR_PICKUP_SPOT.x, NEIGHBOR_PICKUP_SPOT.z);
      live.noises.push({ kind: "bell", x: NEIGHBOR_PICKUP_SPOT.x, z: NEIGHBOR_PICKUP_SPOT.z });
      setPin({ x: WORKSHOP_SPOTS.neighbor.x, z: WORKSHOP_SPOTS.neighbor.z, name: "Bu Ratna's Warung" });
      store.openDialog({
        speaker: "Mbak Dewi (Bu Ratna's Sister)",
        npcPos: NEIGHBOR_PICKUP_SPOT,
        lines: ["Here's the thermos — piping hot! Take it easy over the corners back to Jl. Kawi."],
        index: 0,
      });
      store.showToast("Got the thermos! Return to Bu Ratna beside the workshop.");
      return;
    }

    if (p.id === "neighbor-return") {
      const bumps = main.thermosBumps;
      store.returnThermos();
      store.triggerHandover(WORKSHOP_SPOTS.neighbor.x, WORKSHOP_SPOTS.neighbor.z);
      live.noises.push({ kind: "bell", x: WORKSHOP_SPOTS.neighbor.x, z: WORKSHOP_SPOTS.neighbor.z });
      setPin({ x: WORKSHOP_SPOTS.mechanicBefore.x, z: WORKSHOP_SPOTS.mechanicBefore.z, name: WORKSHOP_NAME });
      store.openDialog({
        speaker: "Bu Ratna",
        npcPos: WORKSHOP_SPOTS.neighbor,
        lines: [
          bumps === 0
            ? "Not a single spill! Fresh coffee's headed straight to Pak Darmo and Raka."
            : `A couple of bumps (${bumps}), still steaming hot! Coffee's on the way to Pak Darmo and Raka.`,
          "Raka says the car is ready. Tonight is Malam Roda Teduh!",
        ],
        index: 0,
      });
      store.showToast("Coffee delivered! Talk to Raka when you are ready to race.");
      return;
    }

    if (p.id === "workshop-race") {
      if (!onFoot) return store.showToast("Get off your ride first (F), then come and talk.");
      const perks = perksOf(store.state);
      const favours = [perks.headStart && "a 2 second head start from Mbak Sari", perks.shortcut && "Budi's shortcut over Jl. Arjuno", perks.lights && "Tante Lilis's lights in the bends"].filter(Boolean);
      store.openDialog({
        speaker: "Raka",
        npcPos: WORKSHOP_SPOTS.mechanicBefore,
        lines: [
          "The streets are closed, everybody has a permit, and Galang is already warming up. One lap: Kayutangan, Semeru, Bromo, home.",
          favours.length ? `You've got ${favours.join(", ")}. Ready?` : "Follow the arrows on the road. Red means brake. Ready?",
        ],
        index: 0,
        choices: [
          ...raceChoices(lineUp, "To the start line"),
          { id: "later", label: "Give me a minute", onPick: () => store.closeDialog() },
        ],
      });
      return;
    }

    if (p.id === "workshop-choose") {
      openStylePicker();
      return;
    }

    if (p.id === "workshop-done") {
      store.openDialog({
        speaker: "Pak Darmo & Raka",
        npcPos: WORKSHOP_SPOTS.ownerAfter,
        lines: [`${WORKSHOP_NAME} is buzzing again! Galang is here every week now. What will it be?`],
        index: 0,
        choices: [
          ...raceChoices(lineUp, main.bestDriveSeconds ? `Race Galang again (your best: ${main.bestDriveSeconds} s, grade ${main.bestDriveGrade})` : "Race Galang again"),
          { id: "work", label: "I could use some money", onPick: askForWork },
          { id: "switch-style", label: "Change workshop direction / neon colour", onPick: openStylePicker },
          { id: "bye", label: "Just dropping by", onPick: () => store.closeDialog() },
        ],
      });
      return;
    }

    if (p.id === "delivery-start") {
      const openDeliveryDialog = () => {
        const nextStop = DELIVERY_STOPS[store.state.delivery.nextStopIndex % DELIVERY_STOPS.length]!;
        const modeNow = useWorld.getState().mode;
        const lacks = !hasBike();
        if (modeNow === "driving") {
          store.openDialog({
            speaker: "Mas Bagus (Kayutangan Express)",
            npcPos: DELIVERY_ORIGIN,
            lines: [
              "Express coffee runs are motorbike-only so you can slip past traffic without spilling.",
              "Get out of the car and talk to me again. No motorbike? Take one of ours.",
            ],
            index: 0,
          });
          return;
        }
        store.openDialog({
          speaker: "Mas Bagus (Kayutangan Express)",
          npcPos: DELIVERY_ORIGIN,
          lines: [
            `Fresh order ready for ${nextStop.recipient} (${nextStop.label}): ${nextStop.item}.`,
            "Beat the clock without a single bump. Slip past traffic closely and you win back seconds!",
          ],
          index: 0,
          choices: [
            {
              id: "take-run",
              label: `${lacks ? "Borrow the Express bike, delivery" : "Take delivery"} to ${nextStop.label}`,
              onPick: () => {
                if (lacks) borrow("bebek", "Mas Bagus", DELIVERY_ORIGIN);
                store.triggerHandover(DELIVERY_ORIGIN.x, DELIVERY_ORIGIN.z);
                store.beginDelivery(performance.now() / 1000);
                beginExpress(DELIVERY_ORIGIN, nextStop);
                store.closeDialog();
                store.showToast(`Delivery started: ${nextStop.item} -> ${nextStop.label} (motorbike).`);
              },
            },
            { id: "skip-run", label: "Maybe later", onPick: () => store.closeDialog() },
          ],
        });
      };
      // Motorbike courier may approach on motorbike: don't consume unwatched intro if on bike
      useFilms.getState().play("scene-6a-delivery", { requireFoot: false, onComplete: openDeliveryDialog });
      return;
    }

    if (p.id === "delivery-drop") {
      const activeRun = store.state.delivery.run;
      const stop = activeRun ? DELIVERY_STOPS[activeRun.stopIndex] : null;
      const run = play.now?.kind === "load" && play.now.stop ? play.now.load : null;
      const res = store.finishDelivery();
      if (!res) return;
      if (run) giveUp();
      const updated = useMissions.getState().state;
      if (stop) {
        store.triggerHandover(stop.spot.x, stop.spot.z);
        live.noises.push({ kind: "bell", x: stop.spot.x, z: stop.spot.z });
      }
      setPin(null);
      store.openDialog({
        speaker: "Delivery Complete!",
        npcPos: stop?.spot,
        lines: [
          `"${res.thanks}"`,
          res.cleanRide
            ? `Clean ride, not a bump! Streak: ${updated.delivery.streak} (best: ${updated.delivery.bestStreak}).`
            : "Delivered, with a bump or two. A clean ride keeps your streak going.",
          run ? `On time with ${Math.ceil(run.left)} s left and ${run.near} close call${run.near === 1 ? "" : "s"}.` : "A little late, but it got there.",
        ],
        index: 0,
        choices: [
          {
            id: "pin-next-del",
            label: "Pin Kedai Mampir for another Express run",
            onPick: () => {
              setPin({ x: DELIVERY_ORIGIN.x, z: DELIVERY_ORIGIN.z, name: "Kayutangan Express" });
              store.closeDialog();
            },
          },
          { id: "done-del", label: "Continue exploring Malang", onPick: () => store.closeDialog() },
        ],
      });
      store.showToast(res.cleanRide ? `Clean Ride Bonus! Streak ${updated.delivery.streak}.` : "Express delivery complete!");
      return;
    }

    if (p.id.startsWith("photo-snap:")) {
      snapLandmark(p.id.slice("photo-snap:".length));
      return;
    }

    if (p.id === "photo-guide") {
      const openPhotoGuideDialog = () => {
        const takenIds = Object.keys(store.state.photos);
        const count = takenIds.length;
        const latestShot = Object.values(store.state.photos).sort((a, b) => b.takenAt - a.takenAt)[0];
        const latestDef = latestShot ? LANDMARK_PHOTOS.find((l) => l.id === latestShot.id) : null;

        if (count === 0) {
          store.openDialog({
            speaker: "Mbak Sekar (Malang Lens Zine)",
            npcPos: PHOTO_GUIDE_SPOT,
            lines: [
              "Hey! I'm putting together a street-photo zine of nine Malang landmarks — from the Tugu lotus pond to the old Kayutangan spires.",
              "No map pins allowed! Read the written clues in your Album, cruise until a building fills your view, and hit Snap when the frame locks on.",
            ],
            index: 0,
            choices: [
              {
                id: "lens-open-album",
                label: "Open my Clues & Album now",
                onPick: () => {
                  store.closeDialog();
                  setTab("album");
                  store.setJournalOpen(true);
                },
              },
              {
                id: "lens-tip",
                label: "Any framing tips before I head out?",
                onPick: () => {
                  store.openDialog({
                    speaker: "Mbak Sekar",
                    npcPos: PHOTO_GUIDE_SPOT,
                    lines: [
                      "Step back across the street so the whole roof and facade fit cleanly — if you stand right against the wall, the viewfinder will tell you to back up.",
                      "Oh, and you can retake any shot at golden hour, night, or in the rain to upgrade your album!",
                    ],
                    index: 0,
                  });
                },
              },
              { id: "lens-later", label: "Sounds fun, I'll keep my eyes open", onPick: () => store.closeDialog() },
            ],
          });
        } else if (count < LANDMARK_PHOTOS.length) {
          store.openDialog({
            speaker: "Mbak Sekar (Malang Lens Zine)",
            npcPos: PHOTO_GUIDE_SPOT,
            lines: [
              latestDef
                ? `Nice eye on ${latestDef.title}! You've got ${count} of ${LANDMARK_PHOTOS.length} landmarks in the album so far.`
                : `You've captured ${count} of ${LANDMARK_PHOTOS.length} landmarks already — the zine is really coming together!`,
              `Still ${LANDMARK_PHOTOS.length - count} written clues left. Remember: no museum shots right now since the hall is closed.`,
            ],
            index: 0,
            choices: [
              {
                id: "lens-check-album",
                label: "Check remaining clues & my photos",
                onPick: () => {
                  store.closeDialog();
                  setTab("album");
                  store.setJournalOpen(true);
                },
              },
              { id: "lens-keep-going", label: "Back to hunting clues", onPick: () => store.closeDialog() },
            ],
          });
        } else {
          store.openDialog({
            speaker: "Mbak Sekar (Malang Lens Zine)",
            npcPos: PHOTO_GUIDE_SPOT,
            lines: [
              "All nine Malang landmarks — every single clue solved without a single map pin! This is going straight onto the cover spread.",
              "You can still retake any spot in rain or night light whenever you want a fresh look in your album.",
            ],
            index: 0,
            choices: [
              {
                id: "lens-view-full",
                label: "Browse my completed Album",
                onPick: () => {
                  store.closeDialog();
                  setTab("album");
                  store.setJournalOpen(true);
                },
              },
              { id: "lens-cheers", label: "Glad to help the zine!", onPick: () => store.closeDialog() },
            ],
          });
        }
      };
      useFilms.getState().play("scene-6b-photo", { requireFoot: false, onComplete: openPhotoGuideDialog });
      return;
    }
  }, [openStylePicker, snapLandmark, lineUp]);

  // Keyboard listener for G (interact / advance) and J (journal), ignored while typing or outside active play modes
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const w = useWorld.getState();
      const activeMode = w.mode === "walking" || w.mode === "riding" || w.mode === "driving";
      if (!activeMode || w.mapOpen || w.settingsOpen || w.travelling || w.away || (w.filming && !pulls())) return;

      if (event.code === "KeyJ") {
        event.preventDefault();
        const ms = useMissions.getState();
        ms.setJournalOpen(!ms.journalOpen);
        return;
      }
      if (event.code === "KeyG") {
        const ms = useMissions.getState();
        const { offer, asks, act } = useOjek.getState();
        if (pulls() || ms.dialog || (ms.prompt && !offer && !asks && !act)) {
          // On wheels G also leads to a filling station: not while somebody wants to talk.
          event.stopImmediatePropagation();
          event.preventDefault();
          if (pulls()) pull();
          else handleInteract();
        }
        return;
      }
      if (event.code === "KeyR" && races()) return backOnTrack();
      if (event.code === "Escape") {
        const ms = useMissions.getState();
        if (ms.dialog) {
          ms.closeDialog();
        } else if (ms.journalOpen) {
          ms.setJournalOpen(false);
        }
      }
    };
    addEventListener("keydown", onKeyDown, true);
    return () => removeEventListener("keydown", onKeyDown, true);
  }, [handleInteract]);

  if (activeFilm) return (
    <>
      <FilmOverlay />
      {playing === "shutter" && !dark && <div className="ms-root"><RunHud /></div>}
    </>
  );
  if (hidden) return null;

  const objective = getActiveObjective(state);
  const { main } = state;
  const partsDone = SPARE_PARTS.filter((p) => main.parts[p.id]).length;
  const photosCount = Object.keys(state.photos).length;

  return (
    <div className="ms-root">
      {/* Compact Mission Tracker (bottom-left desktop / top-left beside map on landscape phone) */}
      {/* While a mission is played its own signs are enough */}
      {!(playing || carded || taxi) && !journalOpen && (
        <section className="ms-tracker" aria-label="Active mission">
          <div className="ms-tracker-head">
            <h2 className="ms-tracker-title">{objective.title}</h2>
          </div>
          <p className="ms-tracker-detail">{objective.detail}</p>

          {state.delivery.run?.active && (
            <div className="ms-drive-bar">
              <span>
                {state.delivery.run.hits === 0 ? "Clean Ride Bonus!" : `Bumps: ${state.delivery.run.hits}`}
              </span>
              <button
                type="button"
                className="ms-btn ms-btn-danger"
                onClick={() => {
                  useMissions.getState().abortDelivery();
                  setPin(null);
                }}
              >
                Cancel
              </button>
            </div>
          )}

          <div className="ms-tracker-bar">
            {objective.pin && (
              <button
                type="button"
                className="ms-btn ms-btn-sign"
                onClick={() => {
                  if (objective.pin) setPin(objective.pin);
                }}
              >
                Pin route
              </button>
            )}
            <button
              type="button"
              className="ms-btn"
              onClick={() => useMissions.getState().setJournalOpen(true)}
            >
              Missions {!isLowPower && <kbd>J</kbd>}
            </button>
          </div>
        </section>
      )}

      {!journalOpen && <RunHud />}

      {/* M6: Subtle Camera Viewfinder brackets when framing a Malang landmark */}
      {photoFrame && !asked && !taxi && !dialog && !journalOpen && (
        <div
          className={`ms-viewfinder ${photoFrame.quality === "ready" ? "ms-viewfinder-ready" : ""}`}
          aria-hidden="true"
        >
          <span className="ms-vf-corner ms-vf-tl" />
          <span className="ms-vf-corner ms-vf-tr" />
          <span className="ms-vf-corner ms-vf-bl" />
          <span className="ms-vf-corner ms-vf-br" />
          <span className="ms-vf-pill">
            {photoFrame.quality === "ready"
              ? photoFrame.alreadyCaptured
                ? "IN FRAME · RETAKE READY"
                : "LANDMARK IN FRAME"
              : photoFrame.quality === "too-close"
                ? "Step back a bit to fit the facade"
                : "Center landmark in frame..."}
          </span>
        </div>
      )}

      {/* M6: Brief camera shutter flash */}
      {flash && <div className="ms-flash" aria-hidden="true" />}

      {/* Contextual Interact Button [G] (>= 44px touch target) */}
      {prompt && !dialog && !journalOpen && (
        <button type="button" className="ms-action" onClick={handleInteract}>
          <span>
            {prompt.label}
            {prompt.sublabel && <span className="ms-action-sub"> · {prompt.sublabel}</span>}
          </span>
          {!isLowPower && <kbd>G</kbd>}
        </button>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="ms-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Short, always-skippable Dialog Card */}
      {dialog && (
        <section className="ms-dialog" role="dialog" aria-label={dialog.speaker}>
          <div className="ms-dialog-head">
            <h3 className="ms-dialog-speaker">{dialog.speaker}</h3>
            <button
              type="button"
              className="ms-btn"
              onClick={() => {
                const cur = useMissions.getState().dialog;
                useMissions.getState().closeDialog();
                if (cur && (!cur.choices || cur.choices.length === 0)) cur.onDone?.();
              }}
            >
              Skip
            </button>
          </div>
          <p className="ms-dialog-text">{dialog.lines[dialog.index]}</p>

          {dialog.index === dialog.lines.length - 1 && dialog.choices && dialog.choices.length > 0 ? (
            <div className="ms-dialog-choices">
              {dialog.choices.map((c) => (
                <button key={c.id} type="button" className="ms-choice" onClick={c.onPick}>
                  <strong>{c.label}</strong>
                </button>
              ))}
            </div>
          ) : (
            <div className="ms-dialog-foot">
              <span>
                {dialog.index + 1} / {dialog.lines.length}
              </span>
              <button type="button" className="ms-btn ms-btn-main" onClick={() => useMissions.getState().advanceDialog()}>
                {dialog.index + 1 < dialog.lines.length ? "Next" : "Continue"} {!isLowPower && <kbd>G</kbd>}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Mission Journal [J] */}
      {journalOpen && (
        <aside className="ms-journal" role="dialog" aria-label="Mission Journal">
          <header className="ms-journal-head">
            <h2>Missions</h2>
            <button type="button" className="ms-btn" onClick={() => useMissions.getState().setJournalOpen(false)}>
              Close {!isLowPower && <kbd>J</kbd>}
            </button>
          </header>

          <div className="ms-journal-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "main"} onClick={() => setTab("main")}>
              {WORKSHOP_NAME}
            </button>
            <button type="button" role="tab" aria-selected={tab === "side"} onClick={() => setTab("side")}>
              Side Jobs
            </button>
            <button type="button" role="tab" aria-selected={tab === "album"} onClick={() => setTab("album")}>
              Album ({photosCount}/{LANDMARK_PHOTOS.length})
            </button>
          </div>

          <div className="ms-journal-body">
            {tab === "main" && (
              <>
                <div className="ms-card">
                  <h3>1. The Stuck Shutter</h3>
                  <p>Help Pak Darmo open his workshop on Jl. Kawi again.</p>
                  <div className="ms-tracker-bar">
                    <span className={`ms-badge ${main.stage !== "meet" ? "ms-badge-ok" : ""}`}>
                      {main.stage !== "meet" ? "Done" : "Current"}
                    </span>
                    {main.stage === "meet" && (
                      <button
                        type="button"
                        className="ms-btn ms-btn-sign"
                        onClick={() => {
                          setPin({ x: WORKSHOP_SPOTS.ownerBefore.x, z: WORKSHOP_SPOTS.ownerBefore.z, name: WORKSHOP_NAME });
                          useMissions.getState().setJournalOpen(false);
                        }}
                      >
                        Pin Workshop
                      </button>
                    )}
                  </div>
                </div>

                <div className="ms-card">
                  <h3>2. The Night Job ({partsDone}/{SPARE_PARTS.length})</h3>
                  <p>Bos Rudi took Pak Darmo's engine. Take it back tonight. Do it well and each friend helps you in the race.</p>
                  <ul className="ms-list">
                    {SPARE_PARTS.map((p) => {
                      const done = main.parts[p.id];
                      return (
                        <li key={p.id} data-done={done || undefined}>
                          <div>
                            <strong>{p.name}</strong>
                            <br />
                            <small>
                              {p.npcName}, {p.spot.road}. {p.summary}
                            </small>
                          </div>
                          {done ? (
                            <span className="ms-badge ms-badge-ok">Done</span>
                          ) : p !== nextPart(main.parts) || main.stage !== "parts" ? (
                            <span className="ms-badge">Later</span>
                          ) : (
                            <button
                              type="button"
                              className="ms-btn ms-btn-sign"
                              onClick={() => {
                                setPin({ x: p.spot.x, z: p.spot.z, name: `${p.npcName} (${p.name})` });
                                useMissions.getState().setJournalOpen(false);
                              }}
                            >
                              Pin
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="ms-card">
                  <h3>3. Coffee for the Mechanics (Both Paths Work)</h3>
                  <p>
                    <strong>Buying is optional:</strong> complete an order at Kedai Mampir <em>OR</em> help neighbor Bu Ratna beside the workshop for free coffee.
                  </p>
                  <div className="ms-tracker-bar">
                    {main.coffeeMethod ? (
                      <span className="ms-badge ms-badge-ok">
                        Done ({main.coffeeMethod === "kedai" ? "Kedai Mampir" : "Bu Ratna"})
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="ms-btn ms-btn-sign"
                          onClick={() => {
                            setPin({ x: KEDAI.x, z: KEDAI.z + 5, name: "Kedai Mampir" });
                            useMissions.getState().setJournalOpen(false);
                          }}
                        >
                          Pin Kedai Mampir
                        </button>
                        <button
                          type="button"
                          className="ms-btn"
                          onClick={() => {
                            const spot = main.neighborStep === "fetch" ? NEIGHBOR_PICKUP_SPOT : WORKSHOP_SPOTS.neighbor;
                            setPin({ x: spot.x, z: spot.z, name: main.neighborStep === "fetch" ? "Bu Ratna's Thermos" : "Bu Ratna's Warung" });
                            useMissions.getState().setJournalOpen(false);
                          }}
                        >
                          Pin Bu Ratna (Free)
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="ms-card">
                  <h3>4. Malam Roda Teduh</h3>
                  <p>One lap against Galang on closed streets. Try as often as you like.</p>
                  <div className="ms-tracker-bar">
                    <span className={`ms-badge ${main.bestDriveGrade ? "ms-badge-ok" : ""}`}>
                      {main.bestDriveGrade ? `Best: grade ${main.bestDriveGrade}, ${main.bestDriveSeconds} s` : "Not won yet"}
                    </span>
                  </div>
                </div>

                <div className="ms-card">
                  <h3>5. Workshop Direction & World Change</h3>
                  <p>
                    {main.style
                      ? `Active style: ${WORKSHOP_STYLES.find((s) => s.id === main.style)?.title ?? main.style}. Saved permanently.`
                      : "Pick Track, Restoration, or Community Street once you have beaten Galang."}
                  </p>
                </div>

                <div className="ms-card">
                  <h3>Story Cutscenes (Replay)</h3>
                  <p>Rewatch unlocked scenes live under your current time of day, weather, and outfit.</p>
                  <ul className="ms-list">
                    {FILM_LIST.map((f) => {
                      const unlocked = state.watchedFilms.includes(f.id);
                      return (
                        <li key={f.id} data-done={unlocked || undefined}>
                          <span>{f.title}</span>
                          {unlocked ? (
                            <button
                              type="button"
                              className="ms-btn ms-btn-sign"
                              onClick={() => {
                                useFilms.getState().play(f.id, {
                                  replay: true,
                                  chosenStyle: main.style ?? "restore",
                                  onPickStyle: (st) => {
                                    useMissions.getState().showToast(`Previewed ${st} direction.`);
                                  },
                                });
                              }}
                            >
                              Replay
                            </button>
                          ) : (
                            <span className="ms-badge">Locked</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </>
            )}

            {tab === "side" && (
              <>
                <div className="ms-card">
                  <h3>Kayutangan Express (Motorbike Delivery)</h3>
                  <p>
                    Deliver fresh orders from Kedai Mampir across 6 rotating Malang stops. Ride with zero bumps for the <strong>Clean Ride Bonus</strong>!
                  </p>
                  <p>
                    Completed: <strong>{state.delivery.completed}</strong> · Clean Rides: <strong>{state.delivery.clean}</strong> · Streak: <strong>{state.delivery.streak}</strong> (Best: <strong>{state.delivery.bestStreak}</strong>)
                  </p>
                  <div className="ms-tracker-bar">
                    {state.delivery.run?.active ? (
                      <>
                        <button
                          type="button"
                          className="ms-btn ms-btn-sign"
                          onClick={() => {
                            const stop = DELIVERY_STOPS[state.delivery.run!.stopIndex];
                            if (stop) setPin({ x: stop.spot.x, z: stop.spot.z, name: stop.label });
                            useMissions.getState().setJournalOpen(false);
                          }}
                        >
                          Pin Destination
                        </button>
                        <button
                          type="button"
                          className="ms-btn ms-btn-danger"
                          onClick={() => {
                            useMissions.getState().abortDelivery();
                            setPin(null);
                          }}
                        >
                          Cancel Run
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="ms-btn ms-btn-sign"
                        onClick={() => {
                          setPin({ x: DELIVERY_ORIGIN.x, z: DELIVERY_ORIGIN.z, name: "Kayutangan Express" });
                          useMissions.getState().setJournalOpen(false);
                        }}
                      >
                        Pin Mas Bagus (Kedai Mampir)
                      </button>
                    )}
                  </div>
                </div>
                <div className="ms-card">
                  <h3>Malang Lens ({photosCount}/{LANDMARK_PHOTOS.length} Landmarks)</h3>
                  <p>
                    Hunt down 9 heritage landmarks across Malang using <strong>written clues only</strong> — no map pins! Frame a building in view and press <strong>G</strong> (or tap <strong>Snap</strong>) when the viewfinder locks on.
                  </p>
                  <div className="ms-tracker-bar">
                    <button
                      type="button"
                      className="ms-btn ms-btn-main"
                      onClick={() => setTab("album")}
                    >
                      Open Clues & Album
                    </button>
                    <button
                      type="button"
                      className="ms-btn ms-btn-sign"
                      onClick={() => {
                        setPin({ x: PHOTO_GUIDE_SPOT.x, z: PHOTO_GUIDE_SPOT.z, name: "Mbak Sekar (Malang Lens)" });
                        useMissions.getState().setJournalOpen(false);
                      }}
                    >
                      Pin Mbak Sekar
                    </button>
                  </div>
                </div>
              </>
            )}

            {tab === "album" && (
              <div className="ms-card">
                <h3>Malang Photo Album ({photosCount}/{LANDMARK_PHOTOS.length})</h3>
                <p>Explore Malang from these written clues — no map pins. Retake any landmark anytime to capture sunset, night, or rain!</p>

                {lightboxId && (() => {
                  const lm = LANDMARK_PHOTOS.find((l) => l.id === lightboxId);
                  const shot = lm ? state.photos[lm.id] : null;
                  if (!lm || !shot) return null;
                  return (
                    <div className="ms-lightbox">
                      {shot.dataUrl && <img src={shot.dataUrl} alt={lm.title} />}
                      <div className="ms-lightbox-meta">
                        <strong>{lm.title}</strong>
                        <span className="ms-badge ms-badge-ok">
                          {dayText(shot.gameDay)} · {clockText(shot.gameHour)}
                        </span>
                      </div>
                      <p>{lm.fact}</p>
                      <button type="button" className="ms-btn" onClick={() => setLightboxId(null)}>
                        Back to Album
                      </button>
                    </div>
                  );
                })()}

                {!lightboxId && (
                  <div className="ms-album-grid">
                    {LANDMARK_PHOTOS.map((lm, idx) => {
                      const shot = state.photos[lm.id];
                      return (
                        <div key={lm.id} className={`ms-photo-tile ${shot ? "ms-photo-done" : ""}`}>
                          <div className="ms-photo-head">
                            <strong>{shot ? lm.title : `Clue #${idx + 1}`}</strong>
                            {shot && (
                              <span className="ms-photo-time">
                                {dayText(shot.gameDay)} {clockText(shot.gameHour)}
                              </span>
                            )}
                          </div>
                          {shot?.dataUrl ? (
                            <button
                              type="button"
                              className="ms-photo-thumb"
                              onClick={() => setLightboxId(lm.id)}
                              aria-label={`Inspect ${lm.title} photo`}
                            >
                              <img src={shot.dataUrl} alt={lm.title} />
                            </button>
                          ) : shot ? (
                            <div className="ms-photo-placeholder">Captured (saved without thumbnail)</div>
                          ) : null}
                          <span>{shot ? lm.fact : lm.clue}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
