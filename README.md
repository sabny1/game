<p align="center">
  <img src="public/shots/banner.webp" alt="Ngalamverse: the Tugu monument of Malang at sunrise, in the game" width="100%">
</p>

<p align="center">
  <a href="https://ngalamverse.web.id/"><b>Play it in your browser</b></a> ·
  <a href="#try-it-in-two-minutes">Try it in two minutes</a> ·
  <a href="#what-you-can-do">What you can do</a> ·
  <a href="#why-stellar">Why Stellar</a> ·
  <a href="#how-to-run">Run it yourself</a>
</p>

**Ngalamverse is a 3D town in your browser where the counter of a shop is a smart contract.** Walk through Malang, Indonesia, on its real street plan, step up to a counter and order. The contract keeps the menu and the stock, and holds your payment until you have your order. Anyone can open a shop of their own in the town, without writing code.

Around the shops there is a town to live in: jobs, motorbikes, night races, houses and other players.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Everything runs on the **Stellar testnet**: no real money moves, nothing is shipped, and no real shop has joined yet.

## Try it in two minutes

No wallet, no account, nothing to install.

1. **Buy a coffee.** Open [the game](https://www.ngalamverse.web.id/play), choose **Play as a guest** and a character, then **Go straight to the shop**. Your browser makes a wallet and fills it with test USDC. Press **+** beside a coffee and **Pay**. The demo barista, a script, usually answers within half a minute. Press **I have my coffee**, and the shop is paid. Your ticket links to both transactions.
2. **Open your own shop.** Go to [/merchant](https://www.ngalamverse.web.id/merchant), type a name, press **Open my shop**. You get a menu, stock and a link into the town. Open that link in another tab, order from yourself, then accept the order and mark it ready.
3. **Check us.** After `npm install`, `npm run judge` compares the seven contracts on testnet with the code named in this repository, and plays both sides of real orders with throwaway keys.

On 29 December 2026 a script pressing the buttons in a browser did step 1 in 69 seconds and step 2, from an empty page to a paid order, in 77 seconds.

![The page of a shop owner: one order on the rail, 2.50 USDC, 2.475 after the fee, and a field for the buyer's pickup code](public/shots/own-shop.webp)

## The problem

**When two strangers trade, somebody has to hold the money.** A small shop that sells to people it has never met needs a company in the middle, which keeps the money, sets the rules and can close the account. The same goes for a stake on a race or a fare for a ride between two players.

**And what you earn in a game is not yours.** Crazy Arcade closed on 13 August 2026 after almost 25 years, and the characters and items its players had collected went with it ([Korea JoongAng Daily](https://www.koreajoongangdaily.com/business/crazy-arcade-shut-down-and-25-years-of-ingame-purchases-went-with-it/12829589), 19 August 2026). "Stop Destroying Videogames" collected 1,294,188 verified signatures in the European Union ([heise online](https://heise.de/-11154579), 26 January 2026).

## Our answer

When two people need somebody to hold the money, a contract on Stellar does it, and its rules are public. Coins, stakes, house deeds and vehicle papers live there too, under your own address, not as rows in our database.

## Why the shops are inside a game

Shopping online has become ordinary. You click, you pay, and it is over. We want buying something to be part of the fun, so we put the marketplace inside a game.

In Ngalamverse you walk to the shop, see who else is around, take a shirt off the rail, try it on in front of a mirror and pay at the till, without leaving the game. A motorbike you buy is one you ride away on, and a house you buy is one you walk into.

This is our own idea of how shopping could feel, not the result of a survey. Finding out whether buyers and sellers agree, with real shops, is our next step.

## Who it is for

- **First, small shops and people who sell on their own.** They get a counter in a place where people already spend time: menu, stock, orders and refunds, for one percent of a sale. We have not tested this with real shops yet. That is the next step, before any real money.
- **The players who walk in.** They come for the town and stay because it is theirs: the first motorbike is one you worked for, and a gate opens only for whoever holds the deed. Up to 70 people share one town.

## What you can do

| | |
|---|---|
| ![Kayutangan street](public/shots/kayutangan.webp) | **Live in the town.** Walk, ride or drive through Malang. One town clock for everybody: an hour takes 15 minutes, and race night begins at 20.00 |
| ![A motorbike in the street](public/shots/motor.webp) | **Kera Ride.** Order a motorbike taxi on your phone, or drive one. Between players the fare waits in the contract until the ride is over |
| ![Riding through the town](public/shots/ride.webp) | **Work up to a vehicle.** 19 jobs and missions pay OJIR, the coin of the game. The showroom sells 21 cars and motorbikes, and the workshop has parts and paint |
| ![Jalan Besar Ijen](public/shots/ijen.webp) | **Own a house.** 76 houses in Malang are for sale at the property office, each with one deed and one owner |
| ![The Tugu circle](public/shots/tugu.webp) | **Race at night.** Down Kayutangan, round the Tugu and back, on closed streets, with 5, 10 or 25 OJIR each if both agree |
| ![Kedai Mampir at night](public/shots/kedai.webp) | **Shop.** Order coffee at Kedai Mampir for pickup, or try clothes on in front of a mirror in your size and have them sent. The contract holds your payment until you have it |

Every player also has a phone with a number, chat, calls and a list of who is near, and an open microphone that carries 20 metres. The saved game is an NFT too, so you can go on from another device.

## How it works, in pictures

**From the first click to your own house**

![User flow: open the website, look around, sign in, start with 200 OJIR, earn more, buy a vehicle, make it faster, race for a stake, buy a house](docs/flows/user-flow.png)

**The seven contracts**

![The seven contracts and what each of them does](docs/flows/contracts.png)

**A race for a stake**

![Escrow of a race: challenge, accept, the contract holds the stakes, race, signed result, the winner is paid](docs/flows/race-escrow.png)

**The NFT of a house**

![How the NFT of a house works: choose, pay, checks, deed is made, in your wallet, gate opens](docs/flows/house-nft.png)

**An order of real clothes**

![Order of real clothes: try on, write your address, pay into escrow, packed, sent, confirmed](docs/flows/shop-order.png)

## Why Stellar

Stellar was made for everyday payments: its foundation describes the mission as equal access to the world's financial system ([mandate](https://stellar.org/foundation/mandate)). A coffee for 2.50 USDC is that kind of payment. On 28 December 2026 one order cost 0.095 XLM in network fees to place, about one US cent at that day's price, and 0.001 XLM to pick up ([placed](https://stellar.expert/explorer/testnet/tx/7fed7128a7afa72944e6f480b6fdaec2cf32a99bb10eddd9a6ddd406c4d553d0), [picked up](https://stellar.expert/explorer/testnet/tx/326762e85a6745734df0eec3ebef5259f59cf0f794897a0b64b5a4ab21068d0b)). It is final in seconds, so it fits a counter where somebody is waiting.

Could a normal server do all this? Yes. You would need a database, a payment provider, somebody to hold the money, and a team that keeps it all awake, and every player would have to trust it. Here seven Soroban contracts do that part, and anyone can check them.

| Part of the game | On an ordinary server | Here |
|---|---|---|
| Paying a shop | A payment provider and our own ledger | The buyer's test USDC waits in the shop's contract |
| Race stakes and fares | We hold the money, and you trust us | The contract holds it until the result is signed |
| Houses and vehicles | Rows in our database | NFTs in the player's wallet, one owner each |
| Showing that it happened | Our word | A public transaction |

It is not magic. The town itself still needs its website and a small server, the server signs who won, and we can still update the contracts. What it changes is where your things are written down, and who can read it.

## The contracts in detail

The contracts are the shops' back end, not a payment button beside one. Menu, prices, stock, orders and deadlines live in them, and they work out the total themselves.

**Coffee**

| If this happens | Then |
|---|---|
| You cancel before the shop accepts, or the shop declines | You get everything back |
| Nobody answers for 30 minutes, or an accepted order takes over 2 hours | You can take everything back |
| You confirm, or the shop enters your pickup code | The shop is paid |
| The order is ready and you never come, for 24 hours | The shop can claim the payment |

**Clothes**

| If this happens | Then |
|---|---|
| You cancel before it is packed | You get everything back |
| The seller does not pack within 2 days, or send within 3 more | You can take everything back |
| You confirm that it arrived | The seller is paid |
| You report a problem within 14 days of sending | The money stays put until you accept, or the seller gives it back |
| You say nothing for 14 days | The seller can collect the payment |

Every piece in the clothes shop sells two ways. **Game only** costs 1 test USDC, goes straight to the seller, and your character wears it at once: no address, no parcel. **The real one** goes through escrow and an address slip, and your character gets it too.

**OJIR and houses**

OJIR is the coin of the game. Every account starts with 200, and missions and street races pay more. It lives in the Griya contract, has no value outside the game and cannot be sent or swapped. It buys one of 76 houses in Malang at the property office beside the coffee shop, and engines, tyres, brakes, springs and paint for your car at the workshop. By day both cars of a street race run on the same standard parts. From 20.00 to 03.00 town time it is race night: down Kayutangan, round the Tugu and back, each in their own car, one race at a time on closed streets. Both may put 5, 10 or 25 OJIR aside; the contract holds the stakes until the town's server has signed who won, or that both get theirs back ([details](docs/race-night.md)). The deed is an NFT (SEP-50) in the Akte contract, which writes and draws it by itself, and one house has one owner. Its gate opens only for the wallet that holds the deed. New players own no vehicle: cars and motorbikes come from the showroom, and their papers are NFTs too (Bpkb contract). Prizes of races are signed by the town's server, and the contract checks the signature. Missions are reported by the player's own browser, so somebody could cheat there; each pays once per account. The project's developer account, set in the contract, gets houses and parts for free; it is meant for testing.

**One percent**

The project keeps one percent of every sale: coffee, clothes, game-only clothes and houses. The contracts take it from the seller's share at the moment of payment, so the buyer pays the price on the label. Refunds are complete.

Your saved game is an NFT in your own wallet: your character, the clothes you bought and the places you have been to. Sign in on another device and the game reads it back. It follows SEP-50, cannot be traded, and draws its own picture in the contract. It is a saved game, not proof of a purchase.

Your address never goes on the chain. The browser encrypts it for the seller, you pass the sealed slip on yourself, and the contract only keeps its fingerprint.

- Clothes contract: [`CCQ7HGOLXTFGJB3LRXB3POV43ZCHIRLFJB3PLQQW4U3UKVK6SYMU4QMG`](https://stellar.expert/explorer/testnet/contract/CCQ7HGOLXTFGJB3LRXB3POV43ZCHIRLFJB3PLQQW4U3UKVK6SYMU4QMG)
- Coffee contract: [`CBFKC3HSCJ2MQIDJYHY5ZR5GETLIJFK3IZMC2KHBKNRB4SDBRKYHUY5O`](https://stellar.expert/explorer/testnet/contract/CBFKC3HSCJ2MQIDJYHY5ZR5GETLIJFK3IZMC2KHBKNRB4SDBRKYHUY5O)
- Saved games: [`CBA6NOWN3JP4VZRYMOD5ALOPSAZBEESX6OSNKFJP3U2SP7X5NUFPJDKL`](https://stellar.expert/explorer/testnet/contract/CBA6NOWN3JP4VZRYMOD5ALOPSAZBEESX6OSNKFJP3U2SP7X5NUFPJDKL)
- Clothes for the game only: [`CAMXCXKOM6APY6NBOXDG22L3XLHWYVMTILWLI7OQA6AJZRKFGT5Z75DP`](https://stellar.expert/explorer/testnet/contract/CAMXCXKOM6APY6NBOXDG22L3XLHWYVMTILWLI7OQA6AJZRKFGT5Z75DP)
- OJIR, houses and car parts: [`CDEGYPR6JYBTKRRXFFMAFQXFSMBJ3LOR7S2BPYA2F6AIGNUX4XYGWBPT`](https://stellar.expert/explorer/testnet/contract/CDEGYPR6JYBTKRRXFFMAFQXFSMBJ3LOR7S2BPYA2F6AIGNUX4XYGWBPT)
- House deeds: [`CD4BAYQIEGJCWZG7VFLCI6SFQ4P3CXLO22CCH7BFDYIBVV5V77ITE2CA`](https://stellar.expert/explorer/testnet/contract/CD4BAYQIEGJCWZG7VFLCI6SFQ4P3CXLO22CCH7BFDYIBVV5V77ITE2CA)
- Papers of cars and motorbikes: [`CAYUR5BGK6L72XO5PBRNCMZGRJKLQMNZW7ZAVHVGPQ4WLMSH4OZV6WKG`](https://stellar.expert/explorer/testnet/contract/CAYUR5BGK6L72XO5PBRNCMZGRJKLQMNZW7ZAVHVGPQ4WLMSH4OZV6WKG)
- Transactions for each path: [docs/testing.md](docs/testing.md)

## How to run

You need Node 22.18 or newer. No keys, accounts or servers are needed.

```
npm install
npm run dev
```

Open http://localhost:5173. Play as a guest and the game makes a wallet in your browser and fills it with test USDC, enough for both demo shops. Houses, races, vehicles and rides ask for an account: connect a Stellar wallet set to testnet, or sign in with Google. Google sign-in needs a free Privy app: copy `.env.example` to `.env` and fill in its App ID. On the public site the button opens Google's page; the whole way through has not been checked by us yet.

The two demo shops are staffed around the clock by a small server on Cloudflare (`server/src/shops.ts`), also when you run the game on your own computer. Their keys are not in this repository. To run a counter yourself, open your own shop at `/merchant`, follow its link into the city, and accept the order there. For clothes it works the same way at `/seller`. Both pages keep the shop's key unencrypted in that browser, like the wallet of a guest. That is fine for test money and nothing else.

| Command | What it does |
|---|---|
| `npm run judge` | Compares the seven contracts on testnet with `src/config`, then plays real orders with fresh keys. One to two minutes |
| `npm test` | Checks the map, traffic, walking, driving, money and saved orders |
| `npm run test:contract` | Runs the contract tests (needs Rust) |
| `npm run e2e:testnet` | Runs real orders on testnet with fresh keys and writes `docs/proof.json` |
| `npm run e2e:testnet -- refund` | The same, and waits 30 minutes for a missed deadline |
| `npm run e2e:toko` | The clothes shop: received, disputed and cancelled orders, written to `docs/proof-toko.json` |
| `npm run e2e:memori` | Saves, changes, reads and erases real saved games, written to `docs/proof-memori.json` |
| `npm run e2e:lemari` | Buys clothes for the game only with a fresh wallet, written to `docs/proof-lemari.json` |
| `node scripts/e2e-griya.mjs` | Earns OJIR, buys a house, gives its deed away, written to `docs/proof-griya.json`. Needs the referee's key |
| `npm run bench:ijen` | Drives a fixed minute through Jalan Besar Ijen and writes frame rates to `docs/bench/` |
| `npm run build` | Type check and production build |

## Playing together

Other players come from one small server on Cloudflare (`server/`, Workers with a Durable Object). It passes on where people are, starts races and signs prizes; it stores nothing. Without it the game plays alone. To run it on this computer:

```
cd server
npm install
npm run dev
```

and start the game with `VITE_ONLINE_URL=ws://localhost:8787`. Without that variable the game joins the public town (`src/config/online.ts`). At most 70 players are in town at once. `docs/online-plan.md` has the details.

Every player has a phone. Its number is worked out from the wallet's public address, and the wallet signs once so nobody can take somebody else's. With a number you can chat and call; calls go straight from browser to browser, so the two of you can see each other's network address. Messages are passed on, not stored on the server. Nobody moderates them.

## What is real, and what is not

**Real:** all seven contracts, escrow, refunds, stock, both sides of the counter, the street plan, one-way streets, traffic light positions and mapped building outlines.

**Not real, or our estimate:**

- The USDC is test USDC without value.
- A script plays the barista in the demo shop. Nobody pours a coffee.
- Another script plays the clothes seller. Ordering "The real one" is only a demo: nothing is shipped, its tracking note says so, and any made-up address will do.
- Both scripts run on a small server that is always on (`server/src/shops.ts`), so orders are answered at any hour.
- Clothes on your character show the cut, the colour and roughly how loose they are. They do not promise a fit.
- Kayutangan, Jalan Semeru, Jalan Kahuripan and the Tugu circle follow street photographs, with shop names changed and heights estimated. Elsewhere buildings are invented on the mapped outlines, and five towers do not exist at all. About 3,500 homes fill areas where the map has none. Streets are wider than in the real city, and the ground is flat.
- Every shop name in the streets is invented, on purpose.
- Rupiah rules mean this is not ready for cafés in Indonesia. See [the research notes](docs/research-and-sources.md).

**Known limits:** a shop could mark an order ready without making it and claim it after 24 hours, because that contract has no dispute process. A clothes dispute has no referee, so the money waits until both sides agree. Guest keys sit in the browser's local storage, which is only acceptable on testnet. The contracts have not been audited.

## Roadmap

None of this is built yet.

1. **A property and vehicle market between players.** Put your house or your tuned car up for sale. The contract swaps the papers and the coins in one step.
2. **A boxing ring, for a stake.** Two players step into the ring and both stakes go into escrow. They fight, the crowd watches from around the ropes, and the winner collects. It uses the same contract idea as our races.
3. **Real shops.** Clothes, shoes and other sellers open a branch on a street in the town, with delivery status and somebody neutral to settle disputes.
4. **A bigger Malang, then other cities.** Our streets come from OpenStreetMap, so the same way of building can start from any city.
5. **More animation.** Livelier walking and running, car doors that open, and more gestures between players.
6. **Stellar mainnet.** Only after a contract audit and a legal review of payments and stakes in each country.

## Made before the hackathon

Nothing in the game. An earlier version used a coffee shop model from 12 December 2026; it has been replaced by our own building. The project was made during the event with AI assistance (Claude Code).

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. `src/game/malang-map.json` is derived from it and stays under ODbL.
- Trees, street lamps and surface textures from [Poly Haven](https://polyhaven.com), CC0. The list is in `assets/polyhaven.json`.
- Buildings, landmarks, interiors, vehicles, people and their clothes are our own models, made by the scripts in `scripts/blender`.
- Sounds in `public/sounds` are CC0 recordings from Freesound, listed in [docs/sounds.md](docs/sounds.md). The voices in the missions were made with Kokoro-82M (Apache-2.0).

## License

The code and our own models are under the [MIT license](LICENSE). These keep their own terms:

- the map data (ODbL) and the Poly Haven, Freesound and Kokoro material listed above,
- the shirt designs in `public/prints`, which belong to the clothes shop. All rights reserved.

More: [clothes shop](docs/clothes-shop.md), [architecture](docs/architecture.md), [user flow](docs/user-flow.md), [the map of Malang](docs/malang.md), [Kayutangan](docs/kayutangan.md), [the Tugu circle](docs/tugu.md), [home, vehicles, people and sound](docs/drive-and-home.md), [testing](docs/testing.md), [handoff](docs/handoff.md). These are in Indonesian.
