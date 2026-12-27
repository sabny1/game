// Moves the dials of the sound. A browser keeps a list of every order a dial was given and
// goes through all of it for each new one: sixty a second made the game slower by the minute,
// and in the end the sound itself broke up. So a dial is only told what one can hear.

type Param = Pick<AudioParam, "setTargetAtTime">;
type Clock = { readonly currentTime: number; readonly state: string };

/** Seconds between two orders. The glide in between hides the steps. */
const PAUSE = 0.05;

/** `fine` is the share of its value by which a dial has to move before it is worth an order. */
export function createDial(param: Param, clock: Clock, fine = 0.02) {
  let goal = NaN;
  let told = -Infinity;
  return (value: number, soon: number) => {
    // While nothing plays the clock stands still, and orders would only pile up.
    if (value === goal || clock.state !== "running") return;
    const now = clock.currentTime;
    if (now - told < PAUSE) return;
    // Silence is always worth it; so is the first order.
    if (value !== 0 && Math.abs(value - goal) < Math.max(Math.abs(goal) * fine, 0.0005)) return;
    param.setTargetAtTime(value, now, soon);
    goal = value;
    told = now;
  };
}
