// How the player is doing and what is under their feet. The game writes it, once in every
// frame (condition.ts, weather.ts); the way they move only reads it. Plain numbers, no logic.

export type Surface = "asphalt" | "paving" | "grass" | "mud";
export type Load = "none" | "bag" | "box";
/** What somebody does with their hands and body while standing about. */
export type Social = "greet" | "talk" | "dance";

export interface Feel {
  surface: Surface;
  /** Water on that surface, 0 dry to 1 soaked. */
  wet: number;
  /** Rise over run in the direction of travel: positive uphill. The town is flat, so 0 except on stairs. */
  slope: number;
  /** Breath left for running, 1 fresh to 0 spent. Comes back within a minute or so. */
  stamina: number;
  /** Tired from a long day, 0 to 1. Only food, rest and sleep help. */
  tired: number;
  /** 0 unhurt to 1 badly. */
  hurt: number;
  /** Unsteady on the feet. Nothing in the game causes it yet. */
  dizzy: number;
  carrying: Load;
  wind: number;
  rain: number;
  /** Degrees Celsius. */
  heat: number;
  /** Sweat on the skin, 0 to 1. */
  sweat: number;
  social: Social | null;
}

export const createFeel = (): Feel => ({
  surface: "asphalt", wet: 0, slope: 0, stamina: 1, tired: 0, hurt: 0, dizzy: 0, carrying: "none", wind: 0.15, rain: 0, heat: 26, sweat: 0, social: null,
});

/** The player's own. */
export const feel = createFeel();
