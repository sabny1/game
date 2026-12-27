// What makes one vehicle drive unlike another. All of it is here, so that a car can be
// tuned, or a new one added, without touching the physics in car.ts and ride.ts.
import type { Surface } from "./feel.ts";

export interface Tank {
  kind: "petrol" | "battery";
  /** Litres or kilowatt hours when full, and what goes in each second at a station. */
  size: number;
  fill: number;
  /** Used for every kilometre, and for every minute with the engine running. Thirstier than in life: the town is small. */
  perKm: number;
  perMinute: number;
}
interface Common {
  id: "coupe" | "volt" | "twin";
  name: string;
  /** Kilograms with a driver. */
  mass: number;
  tank: Tank;
  /** How much of the grip that water takes away hits these tyres: 1 plain, less with deep treads. */
  slick: number;
}
export interface CarSpec extends Common {
  id: "coupe" | "volt";
  /** Newtons at the wheels from standing, and how the pull fades towards the top speed in metres per second. */
  pull: number;
  fade: number;
  top: number;
  /** Newtons of the brakes, and of the engine once the driver lifts off. */
  brakes: number;
  coast: number;
  /** Grip of the front and rear tyres on dry asphalt. */
  grip: readonly [front: number, rear: number];
  /** How hard the tyres can push or brake, 1 for the plain ones. */
  hold?: number;
  /** Part of the weight on the front wheels, and how much of it moves for each g of braking or pulling away. */
  front: number;
  shift: number;
  /** Over m²: how willingly it turns on the spot. */
  yaw: number;
  /** Tops of the gears, in metres per second. */
  gears: readonly number[];
  /** Suspension: how far it leans, how quickly it answers, and how soon it comes to rest (1: without swinging). */
  lean: number;
  stiff: number;
  damping: number;
}
/** The red coupe: light, nervous at the back, made to slide. */
export const COUPE: CarSpec = {
  id: "coupe", name: "Coupe", mass: 1320, pull: 13728, fade: 1.6, top: 58, brakes: 13860, coast: 1716,
  grip: [1.15, 1.12], front: 0.5, shift: 0.05, yaw: 1.9, gears: [13, 22, 31, 41, 51, 62], lean: 1, stiff: 11, damping: 0.72,
  slick: 1.12, tank: { kind: "petrol", size: 45, fill: 2.2, perKm: 1.1, perMinute: 0.12 },
};
/** The same body with batteries under the floor: heavy, silent, all its strength at once, calm in a corner. */
export const VOLT: CarSpec = {
  id: "volt", name: "Coupe Volt", mass: 1690, pull: 21970, fade: 0.9, top: 47, brakes: 16562, coast: 4225,
  grip: [1.1, 1.17], front: 0.48, shift: 0.035, yaw: 2.25, gears: [50], lean: 0.6, stiff: 9, damping: 0.95,
  slick: 0.85, tank: { kind: "battery", size: 60, fill: 2, perKm: 1.7, perMinute: 0.05 },
};
export const CARS = { coupe: COUPE, volt: VOLT } as const;

export interface BikeSpec extends Common {
  id: "twin";
  /** Metres per second, and per second squared from standing. */
  top: number;
  pull: number;
  brakes: number;
  /** Radians per second at most in a bend. */
  turn: number;
}
export const TWIN: BikeSpec = {
  id: "twin", name: "Motorbike", mass: 260, top: 25, pull: 7.5, brakes: 16, turn: 1.9,
  slick: 1.25, tank: { kind: "petrol", size: 12, fill: 0.9, perKm: 0.4, perMinute: 0.04 },
};

const DRY: Record<Surface, number> = { asphalt: 1, paving: 0.94, grass: 0.62, mud: 0.45 };
/** What water takes away once the ground is soaked. */
const WET: Record<Surface, number> = { asphalt: 0.3, paving: 0.34, grass: 0.24, mud: 0.14 };
/** Share of the grip that is left: 1 on dry asphalt. */
export const gripOn = (surface: Surface, wet: number, slick = 1) => Math.max(0.25, DRY[surface] - WET[surface] * Math.min(1, wet) * slick);
