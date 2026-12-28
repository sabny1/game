/** How far the wheel on the screen turns, in degrees, before the car steers as hard as it can. */
export const LOCK = 105;
/** Close to the hub a thumb has no direction to speak of, as a share of the wheel's radius. */
const HUB = 0.22;

/** Where a finger is on the wheel, in degrees, or null when it is over the hub. */
export const angleOn = (x: number, y: number, radius: number): number | null => (Math.hypot(x, y) < radius * HUB ? null : (Math.atan2(y, x) * 180) / Math.PI);

/** The wheel after a finger went from one angle to another. It takes the short way round and stops at the lock. */
export function turnWheel(turn: number, from: number, to: number) {
  const step = ((((to - from + 180) % 360) + 360) % 360) - 180;
  return Math.max(-LOCK, Math.min(LOCK, turn + step));
}

/** What the car is told: nothing for a resting thumb, gentle around the middle, all of it at the lock. */
export function steerOf(turn: number) {
  const share = Math.max(0, Math.abs(turn) - 3) / (LOCK - 3);
  return share === 0 ? 0 : Math.sign(turn) * share ** 1.15;
}
