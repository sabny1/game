import { useSale } from "../showroom/sale.ts";
import { useEffect } from "react";
import { pinStation, runErrand } from "./errands.ts";
import { crouch } from "./walk.ts";
import { createTaps, DOUBT, LINGER, paceOfTaps, pressTap, releaseTap, settleTap } from "./taps.ts";
import { useOpen } from "../online/open.ts";
import { goFitting } from "./shopping.ts";
import { getOff, getOn, goToCounter, isLowPower, live, openMap, switchSettings, switchView, tryExhibit, useWorld } from "./world.ts";

type Action = "left" | "right" | "turnLeft" | "turnRight" | "gas" | "brake" | "jump";
const KEYS: Record<string, Action> = {
  KeyA: "left",
  ArrowLeft: "turnLeft",
  KeyD: "right",
  ArrowRight: "turnRight",
  KeyW: "gas",
  ArrowUp: "gas",
  KeyS: "brake",
  ArrowDown: "brake",
  Space: "jump",
};

/**
 * W A S D to move and, on foot, Space once to jump and Space over and over to run. Left and right arrows turn
 * the view. In the car Space is the handbrake. E orders, F gets off or on, V changes the view, M opens the map.
 * Lets go of everything on tab switch.
 */
export function useKeyboard() {
  useEffect(() => {
    const held = new Set<Action>();
    let taps = createTaps();
    let ends = 0;
    let doubts = 0;
    const apply = () => {
      const { controls } = live;
      const side = Number(held.has("right")) - Number(held.has("left"));
      const turn = Number(held.has("turnRight")) - Number(held.has("turnLeft"));
      const { mode } = useWorld.getState();
      const riding = mode === "riding" || mode === "driving";
      controls.steer = riding ? side || turn : turn;
      controls.side = riding ? 0 : side;
      controls.gas = held.has("gas");
      controls.brake = held.has("brake") || (mode === "riding" && held.has("jump"));
      controls.jump = held.has("jump") && (mode === "driving" || (mode === "walking" && taps.jump));
      controls.ready = mode === "walking" && taps.doubt;
      const pace = mode === "walking" ? paceOfTaps(taps, performance.now()) : "walk";
      controls.run = pace !== "walk";
      controls.sprint = pace === "sprint";
      // Without another press the run ends by itself.
      clearTimeout(ends);
      if (controls.run && !taps.held) ends = window.setTimeout(apply, LINGER + 20 - (performance.now() - taps.at));
    };
    const down = (event: KeyboardEvent) => {
      const { mode, canPark, offer, errand, mapOpen, away, inside, card, travelling, filming } = useWorld.getState();
      const moving = mode === "riding" || mode === "driving" || mode === "walking";
      // Halfway into a car there is nothing to press but the way one wants to go.
      if (live.board && !KEYS[event.code]) return;
      if (!moving || mapOpen || travelling || filming || useOpen.getState().office || useOpen.getState().garage || useSale.getState().id !== null || event.ctrlKey || event.metaKey || event.altKey) return;
      if (away && inside === null && event.code === "KeyE") return event.repeat ? undefined : tryExhibit();
      if (card && event.code === "Escape") return tryExhibit();
      if (event.code === "KeyE" && offer && !event.repeat) return goFitting(offer);
      if (event.code === "KeyE" && canPark && !event.repeat) return goToCounter();
      if (event.code === "KeyE" && errand && !event.repeat) return runErrand();
      if (event.code === "KeyG" && !event.repeat && mode !== "walking") return void pinStation();
      if (event.code === "KeyM" && !event.repeat) {
        release();
        // The map listens to the same key, so let this press end first.
        event.stopImmediatePropagation();
        return openMap();
      }
      if (event.code === "KeyF" && !event.repeat) {
        release();
        return mode === "walking" ? getOn() : getOff();
      }
      if (event.code === "KeyV" && !event.repeat) return switchView();
      if ((event.code === "KeyO" || (event.code === "Escape" && useWorld.getState().settingsOpen)) && !event.repeat) return switchSettings();
      // A slider that is being set has the arrows to itself.
      if (event.target instanceof HTMLInputElement && event.code.startsWith("Arrow")) return;
      const action = KEYS[event.code];
      if (!action) return;
      event.preventDefault();
      if (action === "jump" && !event.repeat && mode === "walking") {
        pressTap(taps, performance.now(), held.has("gas") || held.has("brake") || held.has("left") || held.has("right"));
        clearTimeout(doubts);
        if (taps.doubt)
          doubts = window.setTimeout(() => {
            if (settleTap(taps, performance.now()) && useWorld.getState().mode === "walking") crouch(live.walker);
            apply();
          }, DOUBT + 4);
      }
      held.add(action);
      apply();
    };
    const up = (event: KeyboardEvent) => {
      const action = KEYS[event.code];
      if (!action || !held.delete(action)) return;
      if (action === "jump") releaseTap(taps, performance.now());
      apply();
    };
    const release = () => {
      held.clear();
      clearTimeout(doubts);
      taps = createTaps();
      apply();
    };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", release);
    return () => {
      release();
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", release);
    };
  }, []);
}

/** Radians per pixel while the game holds the mouse, and for a finger or a held button. */
const MOUSE = 0.0023;
const DRAG = 0.0046;

/** Turns the view. On wheels only the rider's head moves, and it swings back by itself. */
function look(dx: number, dy: number, scale: number) {
  const { mode, mapOpen, filming } = useWorld.getState();
  if (mapOpen || filming) return;
  const { walker, glance } = live;
  if (mode === "walking") {
    walker.heading -= dx * scale;
    walker.pitch = Math.max(-0.9, Math.min(0.8, walker.pitch - dy * scale));
  } else if (mode === "fitting") {
    live.fitting.turn += dx * scale * 1.4;
    return;
  } else if (mode === "riding" || mode === "driving") {
    glance.yaw = Math.max(-1.7, Math.min(1.7, glance.yaw - dx * scale));
    glance.pitch = Math.max(-0.5, Math.min(0.6, glance.pitch - dy * scale));
  } else return;
  glance.since = 0;
}

/** Hands the mouse to the game, so that moving it looks around. Esc gives it back. */
export function holdMouse() {
  const picture = document.querySelector<HTMLCanvasElement>(".play canvas");
  if (isLowPower || !picture?.requestPointerLock) return;
  // Refused without a real click, and for a moment after Esc. Dragging still works then.
  void Promise.resolve(picture.requestPointerLock()).catch(() => {});
}

/** Click the picture to look around with the mouse. Fingers drag instead. */
export function useLook() {
  useEffect(() => {
    let finger: number | null = null;
    let from = { x: 0, y: 0 };
    const held = () => document.pointerLockElement !== null;
    const moving = () => /riding|driving|walking|fitting/.test(useWorld.getState().mode);
    const down = (event: PointerEvent) => {
      if (held() || !moving() || !(event.target instanceof HTMLCanvasElement)) return;
      if (event.pointerType === "mouse" && useWorld.getState().mode !== "fitting") holdMouse();
      finger = event.pointerId;
      from = { x: event.clientX, y: event.clientY };
    };
    const move = (event: PointerEvent) => {
      if (held()) {
        // Some mice report one wild jump right after the game takes hold.
        if (Math.abs(event.movementX) < 400 && Math.abs(event.movementY) < 400) look(event.movementX, event.movementY, MOUSE);
        return;
      }
      if (event.pointerId !== finger) return;
      // Dragging pulls the picture along, like a map.
      look(from.x - event.clientX, from.y - event.clientY, DRAG * Math.min(1, 700 / innerWidth + 0.3));
      from = { x: event.clientX, y: event.clientY };
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId === finger) finger = null;
    };
    const change = () => useWorld.setState({ mouseHeld: held() });
    // Menus and the map need the mouse back.
    const stop = useWorld.subscribe(({ mapOpen, settingsOpen, card, mode }) => {
      if (held() && (mapOpen || settingsOpen || card || mode === "fitting" || !moving())) document.exitPointerLock();
    });
    addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    document.addEventListener("pointerlockchange", change);
    return () => {
      stop();
      removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      document.removeEventListener("pointerlockchange", change);
    };
  }, []);
}
