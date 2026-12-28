// Where the town's server is. It is no secret: every player's browser talks to it. Without one,
// each player has the town to themselves and everything else works as before.
const DEPLOYED = "wss://ngalamverse-online.tapdrop.workers.dev";
export const ONLINE_URL: string = import.meta.env?.VITE_ONLINE_URL ?? DEPLOYED;
