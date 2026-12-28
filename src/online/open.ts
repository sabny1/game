// What of the online part is open on screen, and where the property office stands.
import { create } from "zustand";
import { live, stopKeys, useWorld } from "../game/world.ts";

export type App = "home" | "people" | "coins" | "houses" | "contacts" | "messages" | "chat" | "ojek" | "vehicles";
export const useOpen = create<{ phone: App | null; office: boolean; /** At the workshop, with the car. */ garage: boolean; /** Whose messages are open. */ chat: string | null }>(() => ({ phone: null, office: false, garage: false, chat: null }));

/** The old two-storey house beside the coffee shop: before its door, and the board on its porch. */
export const OFFICE = { name: "Property Office", x: 61.9, z: 509.6, board: { x: 60.55, y: 3.02, z: 509.05, heading: 0.069 } } as const;

const freeMouse = () => {
  if (globalThis.document?.pointerLockElement) document.exitPointerLock();
};
export function openPhone(app: App = "home") {
  const { mode, mapOpen, filming, away } = useWorld.getState();
  if ((mode !== "walking" && mode !== "riding" && mode !== "driving") || mapOpen || filming || away) return;
  freeMouse();
  useWorld.setState({ settingsOpen: false });
  useOpen.setState({ phone: app });
}
export const closePhone = () => useOpen.setState({ phone: null });
export const switchPhone = () => (useOpen.getState().phone ? closePhone() : openPhone());

export function openOffice() {
  freeMouse();
  stopKeys();
  closePhone();
  useOpen.setState({ office: true });
}
export function openGaragePanel() {
  freeMouse();
  stopKeys();
  closePhone();
  useOpen.setState({ garage: true });
}
export const closeGarage = () => useOpen.setState({ garage: false });
export const closeOffice = () => useOpen.setState({ office: false });
export const atOffice = () => useWorld.getState().mode === "walking" && Math.hypot(live.walker.x - OFFICE.x, live.walker.z - OFFICE.z) < 2.6;
