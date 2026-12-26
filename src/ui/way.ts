// The way to one of the two shops or to a place picked on the map, as the road sign, the round map and the city map show it.
import { fromCafe, inHall, inYard, orderSpot } from "../game/cafe.ts";
import { doorSpot, inDistro } from "../game/distro.ts";
import { contains, createRoute, follow, nearestRoad, type Point, routeToShop, townGround } from "../game/layout.ts";
import { live, type Pin, useWorld, whereabouts } from "../game/world.ts";

/** On foot, the last stretch does not follow the road. */
const STRAIGHT = 45;
/** Further than this the way is shown for the scooter, which is waiting nearby. */
const WALKABLE = 300;

type Route = ReturnType<typeof createRoute>;
let toToko: Route | undefined;
let toPin: { x: number; z: number; route: Route } | undefined;

/** Where the pin is by now. */
export const pinSpot = (pin: Pin): Point => (pin.follow ? live[pin.follow] : pin);

/** From the player to the picked place, to the door of a shop, or to the till once inside. */
export function wayToGoal() {
  const here = whereabouts();
  const onFoot = here === live.walker;
  const { pin, goal: shop } = useWorld.getState();
  const cafe = !pin && shop === "kedai";
  const goal = pin ? pinSpot(pin) : shop === "toko" ? doorSpot() : inHall(here) ? orderSpot() : fromCafe(-4, 0.5);
  const straight = Math.hypot(goal.x - here.x, goal.z - here.z);
  const stops: Point[] = [];
  if (!pin && shop === "toko" && inDistro(here)) return { points: [], distance: 0, heading: here.heading };
  if (onFoot || !cafe ? straight >= (onFoot ? STRAIGHT : 12) : !inYard(here)) {
    if (pin && (!toPin || Math.hypot(toPin.x - goal.x, toPin.z - goal.z) > 4)) toPin = { x: goal.x, z: goal.z, route: createRoute(goal, 2) };
    const route = pin ? toPin!.route : cafe ? routeToShop : (toToko ??= createRoute(goal));
    const { road, along } = nearestRoad(here);
    stops.push(road.path.at(along), ...route(here, onFoot && straight < WALKABLE));
  }
  if (onFoot || stops.length === 0) stops.push(goal);
  return { points: [{ x: here.x, z: here.z }, ...stops], ...follow(here, stops) };
}

/** Nobody can stand in a house or a pond, so a pin on one moves to the side of its street. */
export function reachable(at: Point): Point {
  const { road, along } = nearestRoad(at);
  const street = road.path.at(along);
  const { houses } = townGround();
  const blocked = (p: Point) => houses.some((outline) => contains(outline, p.x, p.z));
  const steps = Math.ceil(Math.hypot(street.x - at.x, street.z - at.z));
  for (let i = 0; i < steps; i++) {
    const p = { x: at.x + ((street.x - at.x) * i) / steps, z: at.z + ((street.z - at.z) * i) / steps };
    if (!blocked(p)) return p;
  }
  return { x: street.x, z: street.z };
}
/** What a spot without a name of its own is called. */
export const streetAt = (at: Point) => nearestRoad(at).road.name || "Gang";

/** Close enough to the picked place, in metres. */
export const ARRIVED = 9;

export const roundMetres = (distance: number) => `${Math.round(distance / 5) * 5} m`;

/** Draws the way in map coordinates: green like the road sign, with a white edge. */
export function drawWay(ctx: CanvasRenderingContext2D, points: readonly Point[], width: number) {
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  for (const { x, z } of points) ctx.lineTo(x, z);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = width * 1.6;
  ctx.stroke();
  ctx.strokeStyle = "#0c7a63";
  ctx.lineWidth = width;
  ctx.stroke();
}

/** The player's arrow, pointing up, in the middle of the current drawing. */
export function drawPlayer(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(12, 13);
  ctx.lineTo(0, 6);
  ctx.lineTo(-12, 13);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#171a1c";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
}
