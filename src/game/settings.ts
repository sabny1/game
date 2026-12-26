// What players may set for themselves. Kept in the browser, nowhere else.
import { create } from "zustand";

export const GROUPS = ["engine", "road", "traffic", "people", "nature", "prayer", "impact"] as const;
export type Group = (typeof GROUPS)[number];
export const GROUP_NAMES: Record<Group, string> = {
  engine: "Your engine",
  road: "Wind and tyres",
  traffic: "Traffic",
  people: "People",
  nature: "Birds and rain",
  prayer: "Call to prayer",
  impact: "Crashes and steps",
};

const calm = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const PLAIN = { volumes: Object.fromEntries(GROUPS.map((group) => [group, 1])) as Record<Group, number>, shake: !calm };
type Choices = typeof PLAIN;

const MEMORY = "mampir.settings";
/** Reads what was stored, and ignores whatever makes no sense. */
export function readChoices(text: string | null): Choices {
  const choices: Choices = { volumes: { ...PLAIN.volumes }, shake: PLAIN.shake };
  try {
    const stored = JSON.parse(text ?? "null") as { volumes?: Record<string, unknown>; shake?: unknown } | null;
    for (const group of GROUPS) {
      const value = stored?.volumes?.[group];
      if (typeof value === "number" && value >= 0 && value <= 1) choices.volumes[group] = value;
    }
    if (typeof stored?.shake === "boolean") choices.shake = stored.shake;
  } catch {
    // Damaged: start from the plain choices.
  }
  return choices;
}
const remembered = () => {
  try {
    return readChoices(localStorage.getItem(MEMORY));
  } catch {
    return readChoices(null);
  }
};

export const useSettings = create<Choices>(() => remembered());
useSettings.subscribe(({ volumes, shake }) => {
  try {
    localStorage.setItem(MEMORY, JSON.stringify({ volumes, shake }));
  } catch {
    // Private windows may refuse; it still holds for this visit.
  }
});
export const setVolume = (group: Group, value: number) => useSettings.setState(({ volumes }) => ({ volumes: { ...volumes, [group]: Math.max(0, Math.min(1, value)) } }));
export const setShake = (shake: boolean) => useSettings.setState({ shake });
