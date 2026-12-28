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
export type CarId = "hatch" | "mpv" | "jeep" | "sedan" | "suv" | "coupe" | "volt" | "kutilang" | "brantas" | "kelud";
export type BikeId = "bebek" | "matic" | "retro" | "maxi" | "trail" | "cafe" | "naked" | "bobber" | "sport" | "chopper" | "twin";
export type VehicleId = CarId | BikeId;
interface Common {
  id: VehicleId;
  name: string;
  /** Kilograms with a driver. */
  mass: number;
  tank: Tank;
  /** How much of the grip that water takes away hits these tyres: 1 plain, less with deep treads. */
  slick: number;
}
export interface CarSpec extends Common {
  id: CarId;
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
/** The sports cars, each good at something else. */
const sporty = (id: CarId, name: string, mass: number, g: number, top: number, more: Partial<CarSpec>): CarSpec => ({ ...COUPE, id, name, mass, pull: mass * g, top, brakes: mass * 10.5, coast: mass * 1.3, gears: COUPE.gears.map((v) => (v / COUPE.top) * top), ...more });
/** Small and light, holds on in every bend, and runs out of breath on the straight. */
export const KUTILANG = sporty("kutilang", "Kutilang", 890, 9.6, 50, {
  grip: [1.25, 1.27], front: 0.51, shift: 0.035, yaw: 1.55, lean: 0.75, stiff: 13, damping: 0.82, slick: 1, brakes: 890 * 11.5,
  tank: { kind: "petrol", size: 38, fill: 2.2, perKm: 0.85, perMinute: 0.1 },
});
/** Weight in front, little grip behind: goes sideways when asked, and comes back. */
export const BRANTAS = sporty("brantas", "Brantas", 1250, 11, 55, {
  grip: [1.19, 1.03], front: 0.54, shift: 0.06, yaw: 1.75, lean: 1.05, stiff: 11, damping: 0.75,
  tank: { kind: "petrol", size: 50, fill: 2.2, perKm: 1.25, perMinute: 0.13 },
});
/** The engine behind the seats: nothing here is faster on a straight, and it wants wide bends. */
export const KELUD = sporty("kelud", "Kelud", 1390, 13.2, 71, {
  grip: [1.17, 1.24], front: 0.42, shift: 0.045, yaw: 2.35, lean: 0.55, stiff: 12.5, damping: 0.85, slick: 1.2, fade: 1.5,
  tank: { kind: "petrol", size: 62, fill: 2.2, perKm: 1.7, perMinute: 0.18 },
});
/** An ordinary car: soft, safe at the back, and in no hurry. */
const family = (id: CarId, name: string, mass: number, g: number, top: number, size: number, more: Partial<CarSpec> = {}): CarSpec => ({
  id, name, mass, pull: mass * g, fade: 1.7, top, brakes: mass * 9, coast: mass * 1.3,
  grip: [1.0, 1.06], front: 0.56, shift: 0.06, yaw: 2.1, gears: [0.2, 0.36, 0.53, 0.72, 1.06].map((part) => part * top), lean: 1.5, stiff: 8.5, damping: 0.7,
  slick: 1, tank: { kind: "petrol", size, fill: 2.2, perKm: 0.6 + mass / 3500, perMinute: 0.1 }, ...more,
});
export const CARS: Record<CarId, CarSpec> = {
  hatch: family("hatch", "Klepon", 980, 6, 40, 35),
  mpv: family("mpv", "Bakso Seven", 1350, 5.6, 41, 45, { lean: 1.8 }),
  jeep: family("jeep", "Cangar 4x4", 1480, 6, 36, 50, { lean: 2, stiff: 7.5, slick: 0.6, front: 0.52 }),
  sedan: family("sedan", "Boulevard", 1420, 7.4, 49, 50, { grip: [1.07, 1.1], lean: 1.2, stiff: 9.5 }),
  suv: family("suv", "Panderman", 1780, 7, 46, 60, { grip: [1.04, 1.09], lean: 1.7, slick: 0.75 }),
  coupe: COUPE, volt: VOLT, kutilang: KUTILANG, brantas: BRANTAS, kelud: KELUD,
};

export interface BikeSpec extends Common {
  id: BikeId;
  /** Metres per second, and per second squared from standing. */
  top: number;
  pull: number;
  brakes: number;
  /** Radians per second at most in a bend. */
  turn: number;
}
export const TWIN: BikeSpec = {
  id: "twin", name: "Ngalam Twin", mass: 260, top: 25, pull: 7.5, brakes: 16, turn: 1.9,
  slick: 1.25, tank: { kind: "petrol", size: 12, fill: 0.9, perKm: 0.4, perMinute: 0.04 },
};

const bike = (id: BikeId, name: string, mass: number, top: number, pull: number, brakes: number, turn: number, size: number, slick = 1.2): BikeSpec =>
  ({ id, name, mass, top, pull, brakes, turn, slick, tank: { kind: "petrol", size, fill: 0.9, perKm: 0.12 + mass / 950, perMinute: 0.03 } });
export const BIKES: Record<BikeId, BikeSpec> = {
  bebek: bike("bebek", "Pecel 100", 170, 17, 5.2, 11, 2.1, 5),
  matic: bike("matic", "Cendol 110", 175, 19, 5.7, 12, 2.15, 5),
  retro: bike("retro", "Onde 125", 185, 18.5, 5.4, 12, 2.1, 6),
  maxi: bike("maxi", "Rawon 155", 200, 22, 6.2, 14, 1.95, 7),
  trail: bike("trail", "Semeru 150", 195, 22, 7, 13, 2.2, 8, 0.8),
  cafe: bike("cafe", "Kawi 250", 235, 24, 7, 14, 1.95, 11),
  naked: bike("naked", "Arjuno 250", 230, 26.5, 7.9, 16, 2.05, 12),
  bobber: bike("bobber", "Tugu 500", 280, 24, 7.2, 14, 1.75, 11),
  sport: bike("sport", "Kilat 250", 235, 31, 9.2, 17.5, 2, 13),
  chopper: bike("chopper", "Buto 800", 330, 25, 7.4, 14, 1.6, 14),
  twin: TWIN,
};
export const isBike = (id: VehicleId): id is BikeId => id in BIKES;

const DRY: Record<Surface, number> = { asphalt: 1, paving: 0.94, grass: 0.62, mud: 0.45 };
/** What water takes away once the ground is soaked. */
const WET: Record<Surface, number> = { asphalt: 0.3, paving: 0.34, grass: 0.24, mud: 0.14 };
/** Share of the grip that is left: 1 on dry asphalt. */
export const gripOn = (surface: Surface, wet: number, slick = 1) => Math.max(0.25, DRY[surface] - WET[surface] * Math.min(1, wet) * slick);
