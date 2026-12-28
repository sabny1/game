# Architecture

The browser talks straight to the Stellar testnet. Orders, money, deeds and saved games live in contracts, not in a database of ours. Two small Cloudflare workers stand beside it: one passes on where players are and signs who won a race, the other plays the staff of the two demo shops. The shops work without the first, and any shop you open yourself works without both.

```mermaid
flowchart LR
  P[Player: /play] --> C[src/chain/kedai.ts]
  M[Shop owner: /merchant] --> C
  B[server/src/shops.ts, demo staff] --> C
  P --> T[src/chain/toko.ts]
  J[Clothes seller: /seller] --> T
  B --> T
  C --> R[Stellar RPC testnet]
  T --> R
  R --> K[Coffee contract]
  R --> D[Clothes contract]
  K --> U[Test USDC, SAC]
  D --> U
  P -. sealed address slip, passed on by chat .-> J
  P -. positions, races .-> O[server: the town]
  O -. signed result .-> P
  P --> F[Friendbot and testnet DEX: fill a guest's wallet]
```

| Part | What is in it |
|---|---|
| `contracts/kedai` | Coffee shops: menu, stock, escrow, deadlines |
| `contracts/toko` | Clothes shops: colours and sizes, escrow, sending, disputes |
| `contracts/lemari` | Clothes for the game only: price per product, paid straight to the seller, record of who owns what |
| `contracts/griya` | OJIR, houses, vehicle parts, stakes of races and fares |
| `contracts/akte`, `bpkb` | NFTs: deeds of houses, papers of vehicles |
| `contracts/memori`, `src/memory` | Saved games as an NFT in the player's wallet ([details, in Indonesian](login-and-characters.md)) |
| `contracts/kas` | The one percent rule, shared by the contracts that sell. A library, not a contract of its own |
| `src/chain` | Contract calls, money as bigint, pickup codes, wallets, signing |
| `src/account` | Sign-in, PIN, characters, Privy, own wallets, and who may pay as a guest (`src/game/paying.ts`) |
| `src/shop` | Both sides of the counter: buyer, seller, and the demo staff (`counter.ts`) |
| `src/game` | The town. Layout, movement, traffic and light are plain TypeScript without three.js where possible, so they can be tested |
| `src/game/tiles.ts`, `scripts/bake-city.mjs` | The town in tiles of 160 m, prepared before the build and loaded around the player |
| `src/missions`, `src/ojek`, `src/workshop`, `src/showroom` | Jobs, motorbike taxis, vehicle parts, buying vehicles |
| `src/online`, `server` | Other players: positions, chat, races |
| `src/pages`, `src/ui` | Front page, game, shop owner's pages |
| `scripts/blender` | The scripts that make our models |

## Decisions

- **The contract works out the total.** The browser only sends a ceiling, the total the buyer saw. If a price goes up in the meantime, the payment is refused.
- **The pickup code** is 80 random bits made in the browser. Only its hash goes into the contract.
- **The code is saved before paying**, so closing the tab halfway does not lose it.
- **An address never goes on the chain.** Only the fingerprint of the encrypted slip does ([details](clothes-shop.md)).
- **Clothes have a contract of their own**, because their deadlines are days and those of coffee are minutes.
- **Guests may pay in the two shops only.** Their key is in local storage, which is fine for test money. Houses, vehicles, races and rides ask for an account, since those are things you would not want to lose with your browser data.
- **Every shop is anybody's.** `/merchant` and `/seller` open one from the browser. The buyer sees that a shop from a link was not checked by us.
- **Picture quality follows the frame rate** (`pace.ts`). Phones get no shadows and fewer pixels.
- **Testnet only.** There is no switch to mainnet in the code.
