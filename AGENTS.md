# For agents and people who check this repository

Ngalamverse is a 3D town in the browser with shops whose counter is a Soroban contract. Stellar testnet only.

## Run it

Node 22.18 or newer. No keys, accounts or environment variables.

```
npm ci
npm run dev        # http://localhost:5173/play
```

## Check it

| Command | What it proves | Time |
|---|---|---|
| `npm run judge` | The seven contracts on testnet run the code named in `src/config`, and real orders go through with throwaway keys | 1 to 2 minutes |
| `npm test` | Money, orders, map, movement, missions, online rules. No network | about 1 minute |
| `npm run build` | Types and production build | about 1 minute |
| `npm run test:contract` | Contract tests. Needs Rust | some minutes the first time |

By hand, without a wallet: open `/play`, choose **Play as a guest**, a character, then **Go straight to the shop**. Pay for a coffee with test USDC. The demo shop is staffed by a script on our server, which answers within about half a minute.

## Where things are

- `contracts/kedai`, `contracts/toko`: coffee and clothes orders, with escrow and deadlines
- `contracts/griya`, `akte`, `bpkb`: game coin, houses, stakes, deeds, vehicle papers
- `contracts/lemari`, `memori`: game-only clothes, saved games. `contracts/kas` holds the one percent rule they share
- `src/chain`: contract calls, money, wallets. `src/shop`: orders on both sides of the counter
- `src/game`, `src/missions`, `src/ojek`: the town. `src/ui`, `src/pages`: screens
- `server`: online players, and the always-on demo shopkeepers (`server/src/shops.ts`)
- [docs/architecture.md](docs/architecture.md) has the decisions behind it

## Rules

- Testnet only. There is no mainnet switch, on purpose.
- Money is `bigint` in units of 10^-7 USDC. Never use floats for it.
- Never commit `.env`, `.secrets/` or `server/.dev.vars`.
- Text players see is English. Many working notes in `docs` are Indonesian.
- Say what is mocked. The list is in the README under "What is real, and what is not".
