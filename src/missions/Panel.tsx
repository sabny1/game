// Everything the missions show on top of the picture. Starts after the player clicks Start.
// All classes use ms- prefix, max z-index 2, and stay clear of HUD signs, map, wallet & pedals.
import { useCallback, useEffect, useState } from "react";
import { clockText, dayText } from "../game/clock.ts";
import { KEDAI } from "../game/layout.ts";
import { isLowPower, live, setPin, useWorld } from "../game/world.ts";
import { WORKSHOP_SPOTS } from "./bengkel.ts";
import { getActiveObjective } from "./engine.ts";
import { FILM_LIST } from "./films/catalog.ts";
import { FilmOverlay } from "./films/FilmOverlay.tsx";
import { useFilms } from "./films/store.ts";
import { photoBridge } from "./photo.ts";
import {
  DELIVERY_ORIGIN,
  DELIVERY_STOPS,
  LANDMARK_PHOTOS,
  NEIGHBOR_PICKUP_SPOT,
  type PartId,
  PHOTO_GUIDE_SPOT,
  SPARE_PARTS,
  TEST_DRIVE_CHECKPOINTS,
  WORKSHOP_NAME,
  WORKSHOP_STYLES,
} from "./quests.ts";
import { startMissionSync, useMissions } from "./store.ts";
import "./missions.css";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable;
}

export default function MissionPanel() {
  const mode = useWorld((s) => s.mode);
  const mapOpen = useWorld((s) => s.mapOpen);
  const settingsOpen = useWorld((s) => s.settingsOpen);
  const travelling = useWorld((s) => s.travelling);
  const away = useWorld((s) => s.away);
  const filming = useWorld((s) => s.filming);

  const state = useMissions((s) => s.state);
  const journalOpen = useMissions((s) => s.journalOpen);
  const prompt = useMissions((s) => s.prompt);
  const dialog = useMissions((s) => s.dialog);
  const toast = useMissions((s) => s.toast);
  const photoFrame = useMissions((s) => s.photoFrame);
  const activeFilm = useFilms((s) => s.active);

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

  const startDriveNow = useCallback(() => {
    const store = useMissions.getState();
    store.closeDialog();
    store.beginTestDrive(performance.now() / 1000);
    const first = TEST_DRIVE_CHECKPOINTS[0]!;
    setPin({ x: first.x, z: first.z, name: first.name });
    store.showToast("Shakedown Test started! Drive smoothly through all 5 checkpoints.");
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
      useFilms.getState().play("scene-5-reopen", {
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

    if (p.id === "workshop-meet") {
      const afterArrival = () => {
        store.meet();
        const firstPart = SPARE_PARTS[0]!;
        setPin({ x: firstPart.spot.x, z: firstPart.spot.z, name: `${firstPart.npcName} (${firstPart.name})` });
        store.openDialog({
          speaker: "Pak Darmo & Raka",
          npcPos: WORKSHOP_SPOTS.ownerBefore,
          lines: [
            `Pak Darmo: "Three parts waiting with Mbak Sari, Budi, and Tante Lilis across Malang — grab them in any order."`,
          ],
          index: 0,
          choices: [
            {
              id: "watch-parts-brief",
              label: "Check the parts list with Pak Darmo & Raka",
              onPick: () => {
                store.closeDialog();
                useFilms.getState().play("scene-2-parts", {
                  onComplete: () => store.showToast("Quest updated: Collect 3 spare parts in any order (press J for pins)."),
                });
              },
            },
            {
              id: "head-out-now",
              label: "Got it — I'll head straight out for the parts",
              onPick: () => {
                store.closeDialog();
                store.showToast("Quest updated: Collect 3 spare parts in any order.");
              },
            },
          ],
        });
      };

      // Play Scene 1 cutscene when on foot; automatically falls back to afterArrival if in vehicle or already watched
      useFilms.getState().play("scene-1-arrival", { onComplete: afterArrival });
      return;
    }

    if (p.id === "workshop-parts-hint") {
      const left = SPARE_PARTS.filter((sp) => !main.parts[sp.id]);
      const showHint = () =>
        store.openDialog({
          speaker: "Pak Darmo",
          npcPos: WORKSHOP_SPOTS.ownerBefore,
          lines: [`Still missing ${left.map((x) => x.name).join(", ")}. Grab them in any order.`],
          index: 0,
        });
      if (!store.state.watchedFilms.includes("scene-2-parts")) {
        useFilms.getState().play("scene-2-parts", { onComplete: showHint });
      } else {
        showHint();
      }
      return;
    }

    if (p.id.startsWith("inspect-")) {
      const partId = p.id.replace("inspect-", "") as PartId;
      const part = SPARE_PARTS.find((sp) => sp.id === partId);
      if (!part?.inspectOffset) return;
      store.partSubstep(partId);
      store.triggerHandover(part.spot.x, part.spot.z);
      live.noises.push({ kind: "bell", x: part.spot.x, z: part.spot.z });
      store.openDialog({
        speaker: part.npcName,
        npcPos: part.spot,
        lines: [part.inspectOffset.reply],
        index: 0,
        onDone: () => {
          store.takePart(partId);
          const updated = useMissions.getState().state;
          if (updated.main.stage === "coffee") {
            setPin({ x: WORKSHOP_SPOTS.neighbor.x, z: WORKSHOP_SPOTS.neighbor.z, name: "Bu Ratna / Kedai Mampir" });
            store.showToast("All 3 parts collected! Next: Coffee for the crew (shop OR neighbor).");
          } else {
            const next = SPARE_PARTS.find((sp) => !updated.main.parts[sp.id]);
            if (next) setPin({ x: next.spot.x, z: next.spot.z, name: `${next.npcName} (${next.name})` });
            store.showToast(`Picked up: ${part.name}!`);
          }
        },
      });
      return;
    }

    if (p.id.startsWith("part-")) {
      const partId = p.id.replace("part-", "") as PartId;
      const part = SPARE_PARTS.find((sp) => sp.id === partId);
      if (!part) return;

      if (part.inspectOffset && !main.partSubsteps[partId]) {
        store.openDialog({
          speaker: part.npcName,
          npcPos: part.spot,
          lines: part.introLines.map((l) => l.text),
          index: 0,
          onDone: () => {
            store.showToast(`Check the teal marker beside ${part.npcName} [G].`);
          },
        });
        return;
      }

      if (part.choicePrompt) {
        store.openDialog({
          speaker: part.npcName,
          npcPos: part.spot,
          lines: [...part.introLines.map((l) => l.text), part.choicePrompt.question],
          index: 0,
          choices: part.choicePrompt.options.map((opt) => ({
            id: opt.id,
            label: opt.label,
            onPick: () => {
              store.takePart(partId, opt.id);
              store.triggerHandover(part.spot.x, part.spot.z);
              live.noises.push({ kind: "bell", x: part.spot.x, z: part.spot.z });
              const updated = useMissions.getState().state;
              store.openDialog({
                speaker: part.npcName,
                npcPos: part.spot,
                lines: [opt.reply, part.doneLine.text],
                index: 0,
                onDone: () => {
                  if (updated.main.stage === "coffee") {
                    setPin({ x: WORKSHOP_SPOTS.neighbor.x, z: WORKSHOP_SPOTS.neighbor.z, name: "Bu Ratna / Kedai Mampir" });
                    store.showToast("All 3 parts collected! Next: Coffee for the crew (shop OR neighbor).");
                  } else {
                    const next = SPARE_PARTS.find((sp) => !updated.main.parts[sp.id]);
                    if (next) setPin({ x: next.spot.x, z: next.spot.z, name: `${next.npcName} (${next.name})` });
                    store.showToast(`Picked up: ${part.name}!`);
                  }
                },
              });
            },
          })),
        });
        return;
      }

      store.takePart(partId);
      store.triggerHandover(part.spot.x, part.spot.z);
      live.noises.push({ kind: "bell", x: part.spot.x, z: part.spot.z });
      store.openDialog({ speaker: part.npcName, npcPos: part.spot, lines: [part.doneLine.text], index: 0 });
      return;
    }

    if (p.id === "workshop-coffee-info") {
      store.openDialog({
        speaker: "Pak Darmo",
        npcPos: WORKSHOP_SPOTS.ownerBefore,
        lines: [
          "The crew's been up half the night fitting your parts. Either way works — buying coffee is completely optional:",
        ],
        index: 0,
        choices: [
          {
            id: "pin-kedai",
            label: "Path A (Optional Shop): Pin Kedai Mampir — any completed order counts immediately.",
            onPick: () => {
              setPin({ x: KEDAI.x, z: KEDAI.z + 5, name: "Kedai Mampir" });
              store.closeDialog();
              store.showToast("Pinned Kedai Mampir. Complete any coffee order to clear this step.");
            },
          },
          {
            id: "pin-neighbor",
            label: "Path B (No Purchase): Help neighbor Bu Ratna right beside the workshop.",
            onPick: () => {
              setPin({ x: WORKSHOP_SPOTS.neighbor.x, z: WORKSHOP_SPOTS.neighbor.z, name: "Bu Ratna's Warung" });
              store.closeDialog();
              store.showToast("Talk to Bu Ratna beside the workshop for the free coffee path.");
            },
          },
        ],
      });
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
          "Raka says the build is ready for its shakedown test drive.",
        ],
        index: 0,
      });
      store.showToast("Coffee delivered! Talk to Raka for the Shakedown Test Drive.");
      return;
    }

    if (p.id === "workshop-test-drive") {
      const launchDrive = () =>
        useFilms.getState().play("scene-3-testdrive", {
          requireFoot: false,
          onComplete: startDriveNow,
        });
      store.openDialog({
        speaker: "Raka",
        npcPos: WORKSHOP_SPOTS.mechanicBefore,
        lines: [
          "Everything's torqued down. Take your car or motorbike around the 5-checkpoint Malang loop through Jl. Buring, Jl. Suprapto, and Kayutangan.",
          "We're grading on smooth control and low damage — not reckless speeding. Ready to roll?",
        ],
        index: 0,
        choices: [
          { id: "go-drive", label: "Start Shakedown Test now (5 checkpoints)", onPick: launchDrive },
          { id: "later", label: "Hold on, let me get my vehicle first", onPick: () => store.closeDialog() },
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
        lines: [`${WORKSHOP_NAME} is buzzing again! Want to run the shakedown loop again or switch the neon theme?`],
        index: 0,
        choices: [
          { id: "replay-drive", label: "Replay Shakedown Test (aim for Grade S)", onPick: startDriveNow },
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
        if (modeNow === "driving") {
          store.openDialog({
            speaker: "Mas Bagus (Kayutangan Express)",
            npcPos: DELIVERY_ORIGIN,
            lines: [
              "Express coffee runs are motorbike-only so you can slip past traffic without spilling.",
              "Hop on your motorbike and talk to me again to take the bag!",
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
            "Ride your motorbike cleanly with zero bumps to earn a Clean Ride Bonus and grow your streak!",
          ],
          index: 0,
          choices: [
            {
              id: "take-run",
              label: `Take delivery to ${nextStop.label}`,
              onPick: () => {
                store.triggerHandover(DELIVERY_ORIGIN.x, DELIVERY_ORIGIN.z);
                store.beginDelivery(performance.now() / 1000);
                setPin({ x: nextStop.spot.x, z: nextStop.spot.z, name: nextStop.label });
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
      const res = store.finishDelivery();
      if (!res) return;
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
            ? `Clean Ride Bonus! Zero bumps — streak: ${updated.delivery.streak} (best: ${updated.delivery.bestStreak}).`
            : `Delivered! Try zero bumps next run to earn the Clean Ride Bonus.`,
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
  }, [openStylePicker, snapLandmark, startDriveNow]);

  // Keyboard listener for G (interact / advance) and J (journal), ignored while typing or outside active play modes
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const w = useWorld.getState();
      const activeMode = w.mode === "walking" || w.mode === "riding" || w.mode === "driving";
      if (!activeMode || w.mapOpen || w.settingsOpen || w.travelling || w.away || w.filming) return;

      if (event.code === "KeyJ") {
        event.preventDefault();
        const ms = useMissions.getState();
        ms.setJournalOpen(!ms.journalOpen);
        return;
      }
      if (event.code === "KeyG") {
        const ms = useMissions.getState();
        if (ms.dialog || ms.prompt) {
          event.preventDefault();
          handleInteract();
        }
        return;
      }
      if (event.code === "Escape") {
        const ms = useMissions.getState();
        if (ms.dialog) {
          ms.closeDialog();
        } else if (ms.journalOpen) {
          ms.setJournalOpen(false);
        }
      }
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [handleInteract]);

  if (activeFilm) return <FilmOverlay />;
  if (hidden) return null;

  const objective = getActiveObjective(state);
  const { main } = state;
  const partsDone = SPARE_PARTS.filter((p) => main.parts[p.id]).length;
  const photosCount = Object.keys(state.photos).length;

  return (
    <div className="ms-root">
      {/* Compact Mission Tracker (bottom-left desktop / top-left beside map on landscape phone) */}
      {!journalOpen && (
        <section className="ms-tracker" aria-label="Active mission">
          <div className="ms-tracker-head">
            <h2 className="ms-tracker-title">{objective.title}</h2>
          </div>
          <p className="ms-tracker-detail">{objective.detail}</p>

          {main.testDrive.active && (
            <div className="ms-drive-bar">
              <span>
                Gate {main.testDrive.nextCheckpoint + 1}/{TEST_DRIVE_CHECKPOINTS.length} · Hits: {main.testDrive.hits}
              </span>
              <button
                type="button"
                className="ms-btn ms-btn-danger"
                onClick={() => {
                  useMissions.getState().abortTestDrive();
                  setPin(null);
                }}
              >
                Cancel
              </button>
            </div>
          )}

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

      {/* M6: Subtle Camera Viewfinder brackets when framing a Malang landmark */}
      {photoFrame && !dialog && !journalOpen && (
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
                  <h3>1. Meet Pak Darmo & Raka</h3>
                  <p>Shuttered family garage on Jl. Kawi.</p>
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
                  <h3>2. Spare Parts ({partsDone}/{SPARE_PARTS.length} · Any Order)</h3>
                  <ul className="ms-list">
                    {SPARE_PARTS.map((p) => {
                      const done = main.parts[p.id];
                      return (
                        <li key={p.id} data-done={done || undefined}>
                          <div>
                            <strong>{p.name}</strong>
                            <br />
                            <small>
                              {p.npcName} · {p.spot.road}
                            </small>
                          </div>
                          {done ? (
                            <span className="ms-badge ms-badge-ok">Done</span>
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
                  <h3>4. The Malang Shakedown (Test Drive)</h3>
                  <p>5-checkpoint loop graded on smooth driving and low damage.</p>
                  <div className="ms-tracker-bar">
                    <span className={`ms-badge ${main.bestDriveGrade ? "ms-badge-ok" : ""}`}>
                      {main.bestDriveGrade ? `Best: Grade ${main.bestDriveGrade} (${main.bestDriveSeconds}s)` : "Not finished"}
                    </span>
                  </div>
                </div>

                <div className="ms-card">
                  <h3>5. Workshop Direction & World Change</h3>
                  <p>
                    {main.style
                      ? `Active style: ${WORKSHOP_STYLES.find((s) => s.id === main.style)?.title ?? main.style}. Saved permanently.`
                      : "Pick Track, Restoration, or Community Street once the shakedown is complete."}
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
