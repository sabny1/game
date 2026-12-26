# Mampir

A coffee shop you can walk into, inside a 3D Malang that runs in the browser. You start at home, walk, ride or drive through the real street plan, and order at a counter in Kayutangan. A few doors down is a clothes shop: try things on in front of a mirror, in your size, and order them to your address. Soroban contracts on Stellar hold the payment until you have what you bought.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/). Everything runs on the **Stellar testnet**. No real money moves, nothing is shipped, and no real shop has joined yet.

![Jalan Basuki Rahmat at night in the game, with Kedai Mampir across the road](public/shots/kedai.webp)

## How to run

You need Node 22.18 or newer. No keys, accounts or servers are needed.

```
npm install
npm run dev
```

Open http://localhost:5173. Play as a guest and the game makes a wallet in your browser and fills it with test USDC, or connect a Stellar wallet set to testnet. Sign-in with Google needs a free Privy app: copy `.env.example` to `.env` and fill in its App ID. That path has not been tested with a live App ID yet.

The demo shop needs someone behind the counter. Its key is not in this repository, so to see an order through, open your own shop at `/merchant`, follow its link into the city, and accept the order there. For clothes it works the same way at `/seller`.

| Command | What it does |
|---|---|
| `npm test` | Checks the map, traffic, walking, driving, money and saved orders |
| `npm run test:contract` | Runs the contract tests (needs Rust) |
| `npm run e2e:testnet` | Runs real orders on testnet with fresh keys and writes `docs/proof.json` |
| `npm run e2e:testnet -- refund` | The same, and waits 30 minutes for a missed deadline |
| `npm run e2e:toko` | The clothes shop: received, disputed and cancelled orders, written to `docs/proof-toko.json` |
| `npm run e2e:memori` | Saves, changes, reads and erases real saved games, written to `docs/proof-memori.json` |
| `npm run e2e:lemari` | Buys clothes for the game only with a fresh wallet, written to `docs/proof-lemari.json` |
| `npm run bench:ijen` | Drives a fixed minute through Jalan Besar Ijen and writes frame rates to `docs/bench/` |
| `npm run build` | Type check and production build |

## What Stellar does here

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

Your saved game is an NFT in your own wallet: your character, the clothes you bought and the places you have been to. Sign in on another device and the game reads it back. It follows SEP-50, cannot be traded, and draws its own picture in the contract. It is a saved game, not proof of a purchase.

Your address never goes on the chain. The browser encrypts it for the seller, you pass the sealed slip on yourself, and the contract only keeps its fingerprint.

- Clothes contract: [`CBXLXCOKCF2GXXYFR4WKOSS4BNLSGD64X2RL4XMJLL5SBLEMLA4Q3QKV`](https://stellar.expert/explorer/testnet/contract/CBXLXCOKCF2GXXYFR4WKOSS4BNLSGD64X2RL4XMJLL5SBLEMLA4Q3QKV)
- Coffee contract: [`CDUO6XCKGX5K3VOJMFG2PXGVT4UWBBCT5UOUMPCBMVDT2FUO65YQHYIA`](https://stellar.expert/explorer/testnet/contract/CDUO6XCKGX5K3VOJMFG2PXGVT4UWBBCT5UOUMPCBMVDT2FUO65YQHYIA)
- Saved games: [`CBA6NOWN3JP4VZRYMOD5ALOPSAZBEESX6OSNKFJP3U2SP7X5NUFPJDKL`](https://stellar.expert/explorer/testnet/contract/CBA6NOWN3JP4VZRYMOD5ALOPSAZBEESX6OSNKFJP3U2SP7X5NUFPJDKL)
- Clothes for the game only: [`CCQOHQ7EANE65XXARVE5PHMMHXBSLZ5MTXGUXGFJZOESIUQQJTF5FAFV`](https://stellar.expert/explorer/testnet/contract/CCQOHQ7EANE65XXARVE5PHMMHXBSLZ5MTXGUXGFJZOESIUQQJTF5FAFV)
- Transactions for each path: [docs/testing.md](docs/testing.md)

## What is real, and what is not

**Real:** all four contracts, escrow, refunds, stock, both sides of the counter, the street plan, one-way streets, traffic light positions and mapped building outlines.

**Not real, or our estimate:**

- The USDC is test USDC without value.
- A script plays the barista in the demo shop. Nobody pours a coffee.
- Another script plays the clothes seller. Nothing is shipped, and its tracking note says so.
- Clothes on your character show the cut, the colour and roughly how loose they are. They do not promise a fit.
- Kayutangan, Jalan Semeru, Jalan Kahuripan and the Tugu circle follow street photographs, with shop names changed and heights estimated. Elsewhere buildings are invented on the mapped outlines, and five towers do not exist at all. About 3,500 homes fill areas where the map has none. Streets are wider than in the real city, and the ground is flat.
- Every shop name in the streets is invented, on purpose.
- Rupiah rules mean this is not ready for cafés in Indonesia. See [the research notes](docs/research-and-sources.md).

**Known limits:** a shop could mark an order ready without making it and claim it after 24 hours, because that contract has no dispute process. A clothes dispute has no referee, so the money waits until both sides agree. Guest keys sit in the browser's local storage, which is only acceptable on testnet. The contracts have not been audited.

## Made before the hackathon

Nothing in the game. An earlier version used a coffee shop model from 12 December 2026; it has been replaced by our own building. The project was made during the event with AI assistance (Claude Code).

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. `src/game/malang-map.json` is derived from it and stays under ODbL.
- Trees, street lamps and surface textures from [Poly Haven](https://polyhaven.com), CC0. The list is in `assets/polyhaven.json`.
- Buildings, landmarks, interiors, vehicles, people and their clothes are our own models, made by the scripts in `scripts/blender`.

More: [clothes shop](docs/clothes-shop.md), [architecture](docs/architecture.md), [user flow](docs/user-flow.md), [the map of Malang](docs/malang.md), [Kayutangan](docs/kayutangan.md), [the Tugu circle](docs/tugu.md), [home, vehicles, people and sound](docs/drive-and-home.md), [testing](docs/testing.md), [handoff](docs/handoff.md). These are in Indonesian.
