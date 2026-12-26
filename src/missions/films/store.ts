// Zustand coordinator for active mission cutscenes (M7), bridging FilmPlayer (3D) & FilmOverlay (UI).
// Guarantees endFilm() is called on EVERY exit path and skipping gives the exact same outcome as watching.
import { create } from "zustand";
import { endFilm } from "../../game/film.ts";
import { live, useWorld } from "../../game/world.ts";
import { setWorkshop } from "../../workshop/state.ts";
import type { WorkshopStyle } from "../quests.ts";
import { useMissions } from "../store.ts";
import { FILMS, type FilmId, fromFilmOrigin } from "./catalog.ts";

export interface ActiveFilmSession {
  id: FilmId;
  replay: boolean;
  chosenStyle: WorkshopStyle | null;
  interactiveChoice: WorkshopStyle;
  onComplete?: () => void;
  onPickStyle?: (style: WorkshopStyle) => void;
}

interface FilmStore {
  active: ActiveFilmSession | null;
  subtitle: { speaker: string; text: string } | null;
  skipProgress: number;

  /**
   * Launches a cutscene if the player is on foot and not in menus/map.
   * NEVER marks an unwatched scene as watched when the player arrives in a vehicle:
   * - If `requireFoot` is true (default for story scenes 1–5): asks the player to step off
   *   their vehicle first and postpones the scene without losing it.
   * - If `requireFoot` is false (e.g. motorbike delivery intro 6a): lets the interaction continue
   *   without marking the scene watched, so it still plays the first time they walk up.
   */
  play(
    id: FilmId,
    opts?: {
      replay?: boolean;
      requireFoot?: boolean;
      chosenStyle?: WorkshopStyle | null;
      onComplete?: () => void;
      onPickStyle?: (style: WorkshopStyle) => void;
    },
  ): boolean;
  setSubtitle(sub: { speaker: string; text: string } | null): void;
  setSkipProgress(p: number): void;
  setInteractiveChoice(style: WorkshopStyle): void;
  confirmInteractiveStyle(style: WorkshopStyle): void;
  finish(skipped?: boolean): void;
}

let completedSession: ActiveFilmSession | null = null;

export const useFilms = create<FilmStore>((set, get) => ({
  active: null,
  subtitle: null,
  skipProgress: 0,

  play: (id, opts = {}) => {
    const { replay = false, requireFoot = true, chosenStyle = null, onComplete, onPickStyle } = opts;
    const ms = useMissions.getState();
    const alreadyWatched = ms.state.watchedFilms.includes(id);

    // Do not replay automatically after reload once watched
    if (!replay && alreadyWatched) {
      onComplete?.();
      return false;
    }

    const w = useWorld.getState();
    const onFoot = w.mode === "walking";
    const canFilm =
      onFoot && !w.mapOpen && !w.settingsOpen && !w.away && !w.travelling && !live.board && !live.film;
    if (!canFilm || get().active) {
      // NEVER mark an unwatched cutscene as watched if the player arrived in a vehicle or menu!
      if (replay) {
        ms.showToast("Get off your ride first (F) and close menus to replay cutscenes.");
      } else if (!onFoot && requireFoot) {
        ms.showToast("Get off your ride first (F), then come and talk.");
      } else if (!requireFoot) {
        // Optional intro (e.g. motorbike delivery): proceed without consuming the unwatched intro
        onComplete?.();
      } else {
        ms.showToast("Finish what you're doing first to start the scene.");
      }
      return false;
    }

    // Close dialog & journal cleanly before rolling camera
    ms.closeDialog();
    ms.setJournalOpen(false);
    ms.setPrompt(null);

    const session: ActiveFilmSession = {
      id,
      replay,
      chosenStyle: chosenStyle ?? ms.state.main.style,
      interactiveChoice: chosenStyle ?? ms.state.main.style ?? "race",
      onComplete,
      onPickStyle,
    };
    completedSession = null;
    set({ active: session, subtitle: null, skipProgress: 0 });
    return true;
  },

  setSubtitle: (subtitle) => {
    const cur = get().subtitle;
    if (cur?.speaker === subtitle?.speaker && cur?.text === subtitle?.text) return;
    set({ subtitle });
  },

  setSkipProgress: (skipProgress) => {
    const clamped = Math.max(0, Math.min(1, skipProgress));
    if (Math.abs(get().skipProgress - clamped) < 0.01 && clamped !== 0 && clamped !== 1) return;
    set({ skipProgress: clamped });
  },

  setInteractiveChoice: (interactiveChoice) => {
    const cur = get().active;
    if (!cur || cur.interactiveChoice === interactiveChoice) return;
    set({ active: { ...cur, interactiveChoice } });
  },

  confirmInteractiveStyle: (style) => {
    const cur = get().active;
    if (!cur || completedSession === cur) return;
    completedSession = cur;

    const def = FILMS[cur.id];
    if (def.player) {
      const worldEnd = fromFilmOrigin(def.origin, def.player.endX, def.player.endZ);
      live.walker.x = worldEnd.x;
      live.walker.z = worldEnd.z;
      live.walker.heading = def.origin.facing + def.player.endYaw;
    }
    endFilm();
    useMissions.getState().watchFilm(cur.id);
    set({ active: null, subtitle: null, skipProgress: 0 });
    cur.onPickStyle?.(style);
  },

  finish: () => {
    const cur = get().active;
    if (!cur || completedSession === cur) {
      endFilm();
      return;
    }
    completedSession = cur;

    const def = FILMS[cur.id];
    // Ensure final player position matches live.walker with zero jump
    if (def.player) {
      const worldEnd = fromFilmOrigin(def.origin, def.player.endX, def.player.endZ);
      live.walker.x = worldEnd.x;
      live.walker.z = worldEnd.z;
      live.walker.heading = def.origin.facing + def.player.endYaw;
    }

    // Ensure Scene 5 leaves the workshop in its final reopened state even if skipped at 0.1s
    const ms = useMissions.getState();
    if (cur.id === "scene-5-reopen") {
      const finalStyle = cur.chosenStyle ?? ms.state.main.style ?? "restore";
      setWorkshop({ open: [1, 1], look: "after", style: finalStyle });
    }

    endFilm();
    ms.watchFilm(cur.id);
    set({ active: null, subtitle: null, skipProgress: 0 });
    cur.onComplete?.();
  },
}));
