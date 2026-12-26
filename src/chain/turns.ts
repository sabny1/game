// Every transaction of an account carries the next number in line. Two at once would take
// the same number and one would fail, so each account sends one at a time.
const last = new Map<string, Promise<unknown>>();

export function inTurn<T>(address: string, action: () => Promise<T>): Promise<T> {
  const turn = (last.get(address) ?? Promise.resolve()).then(action);
  // The next one goes ahead whether this one worked or not.
  last.set(
    address,
    turn.catch(() => {}),
  );
  return turn;
}
