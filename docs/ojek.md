# Kera Ride, the motorbike taxi

Fictional app in the phone of the game. Code: `src/ojek/`. Loans for missions: `src/missions/loan.ts`.

## For the player

1. No motorbike yet? Pak Darmo tells whoever asks him for work: sign up as a driver first, then borrow one free at a green PANGKALAN sign. Only registered drivers see those signs.
2. **Drive** tab: sign up as a driver (needs a sign-in). The driver's name is the name they have in town, the plate is made up.
3. Go on duty while on a motorbike with a back seat. An order shows who, where to and the fare: take it or pass within 16 seconds.
4. Stop in the ring. The passenger walks up, puts on a helmet and gets on. Bring them to the pin, stop, and they get off on the side of the pavement.
5. Fare, tip and stars depend on time, knocks, sliding and speed. Each passenger minds different things.
6. **Ride** tab: order a ride to one of the known places. Players who drive are asked first (three at most, 16 seconds each), then a driver of the town comes. The player gets on behind; a ride with a driver of the town can be skipped.

## With other players

1. The order goes to drivers on duty within 1.5 km who are signed in, have their first OJIR and sit on a motorbike with a back seat. An order from a player goes before orders of the town.
2. The driver takes it. The passenger sees who comes and for how much, and puts the fare aside with the Griya contract (`open_deal`). The driver agrees to it there (`accept_deal`).
3. The driver stops within 10 m, the passenger presses **Get on**. The motorbike holds still until they sit.
4. The passenger sees the ride from behind the motorbike and may get off (X). When the driver stands within 35 m of the goal, the town's server signs that the fare is theirs. Called off before that, the passenger gets it back; a passenger who gets off with less than 30 percent of the way left still pays. Both collect under OJIR in the phone.

Without OJIR for the fare, as a guest, or with nobody on duty the town's own drivers come right away.

## Money

| What | How much | Real? |
| --- | --- | --- |
| Fare | Rp 8.000 + Rp 9.000 per km, at least Rp 10.000 | Play money, stays on the device (`earn` and `spend` in `src/game/fuel.ts`) |
| Fare between players | 2 OJIR + 1 per 400 m as the crow flies, 12 at most, less 1 percent | Coins of the Griya contract on Stellar **testnet**, held by it until the goal |
| OJIR | 4 for a passenger of the town, ten rides a day | Coins of the Griya contract on Stellar **testnet**, `claim_ride` |

The contract cannot know that a ride happened: the game says so. That is why the amount is small, with a limit per day and 40 seconds between two claims. Rides not paid yet are kept in `card.owed`, ten at most.

## Files

- `rules.ts`: fares, moods, stars, the driver's card. No three.js.
- `places.ts`: where one can stand at a kerb, passengers, trips, where a driver comes from.
- `play.ts`: state and every step. `pose.ts`: bodies. `World.tsx`: what is drawn. `Hud.tsx`: signs and buttons.
- `OjekApp.tsx`: the app, `<OjekApp />` and `useOjekBadge()`. `link.ts`: the only door to pocket and purse.

- `shared.ts`: a ride with another player, step by step. `Shared.tsx`: its cards. `Pillions.tsx`: players on the back seat of others, and the camera of whoever sits there. `seat.ts`: pose and helmet of both. `behind.ts`: `isPillion()`, without imports because `online/town.ts` needs it.
- `src/online/hail.ts` and `server/src/rides.ts` hold the line and the rules between players.

## Vehicles on loan in missions

| Mission | Lent when there is none within 60 m |
| --- | --- |
| Courier chase (Mbak Sari), loom (Tante Lilis), thermos (Bu Ratna) | Scooter |
| Drift (Budi) | Coupe |
| Race night | Raka's coupe, also offered to whoever has a car that is not made for racing (`FAST` in `loan.ts`) |
| Kayutangan Express | The Express motorbike |

It goes back about six seconds after the mission is over and the player is on foot.

## State on 28 December 2026

Checked in the browser (own copy, 1100x620):

- Driving: order, pickup, helmet, getting on, ride, getting off on the pavement side, receipt, driver's card.
- Riding: order in the app, driver comes, getting on, ride, skipping it, arrival, fare taken.
- Loans of Mbak Sari, Budi and Tante Lilis: lent, stands at the kerb, goes back. Race night in the lent coupe, and the town's hour comes back afterwards.
- 844x390 with touch: both tabs, an order, the driver at the kerb, the race.
- Intel UHD, 1100x620: median frame 17.6 ms with a driver on the way, 16.8 and 17.2 ms without.

Between players, on a town server of my own with the real rules (`server/src/room.ts`):

- Two real game pages at once, 640x380: order, accept, pick up, getting on, a stretch of the way, arrival, getting off. The same on both screens, no errors.
- One page against a scripted player, 1100x620: driving them, being driven, two others who ride together, nobody on duty (a town driver comes), called off before the start, driver leaves while the passenger walks up, driver drops out at speed.
- The fare on Stellar testnet from the cards, with two throwaway accounts: put aside (`a2e4513145bfd2de10a720589f23bfe5924f07e098b2d2cfd8edf5fd2e1ab82d`), agreed to (`df93b6e81c70c618c1ad000ada308a36d784e5d4c020439a3b04556f2d27a695`).
- 844x390 with touch, on the town baked after the streets were widened: both roles from order to getting off. Keys pressed by script, not taps.
- Payout, by the game session on the server at 8787 with the referee's signature, on testnet: a page as the driver with a scripted passenger, from the offer to Collect under OJIR. 50 went to 52.97 for a fare of 3 (`d09b6a18bf26610baaeef059e550cfc9dc56a608fa525230d6bdafebb84c8168`).
- Refund, by the same session between two scripted players: called off before the start, the whole fare came back (`28aae8679f7949bfdd73ad1f894ab5a5214ecceca0c448e2ab39fb7dfa887b65`).
- No mission point found in the code stands closer to the streets that were widened on 28 December (104 points compared with the old map).

In these runs the vehicles were moved close to their goal by script. Nobody rode a whole trip by hand yet.

Not done or not checked yet:

- Collecting a refund by hand in the app.
- Rides between players over the deployed server, over a slow line, and with a Google account and its PIN.
- `claim_ride` from the app was never sent on testnet.
- In the browser: loans of Bu Ratna, Kayutangan Express being ridden, Pak Darmo's hint about work, other motorbikes than the loan one.
- A real phone.

Tests: `tests/ojek.test.ts`, `tests/ojek-pose.test.ts`, `tests/ojek-ride.test.ts`, `tests/ojek-shared.test.ts`.
