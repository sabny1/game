# User flow

## Buyer
1. Front page `/`, press **Play in your browser**.
2. While the town loads: sign in with Google, connect a Stellar wallet, or play as a guest. Google sign-in makes a wallet and asks for a PIN of six digits. Then choose a character. Whoever played before gets their character, clothes and place back from the saved game in their wallet, also on another device ([details, in Indonesian](login-and-characters.md)).
3. Title screen: **Start**, on foot outside Kedai Mampir, or **Go straight to the shop**.
4. The green sign at the top points to the shop from anywhere. At the till press `E`. Menu, prices and stock are read from the contract.
5. Choose and pay. A guest pays at once with the test USDC of the wallet in the browser, a Google account types its PIN, and a wallet of your own asks for itself. The contract holds the money and a pickup code appears.
6. The status changes by itself: Paid, Making, Ready.
7. **I have my coffee** pays the shop. Or the seller types in the pickup code.

Ways out: cancel before the shop accepts, take the money back when the shop is late, and money back by itself when the shop declines.

## Shop owner
1. `/merchant`, type a name, **Open my shop**. The browser makes a testnet wallet.
2. Set prices and stock, share the link `/play?shop=N`. The name of the shop appears on the sign. Buyers see "Shop N from a link, not checked by Ngalamverse", also for clothes shops from `?toko=N`.
3. Orders come in: accept, mark as ready, type in the buyer's code, get paid. Or decline.

## Clothes shop
Buyer: map, choose Baselo, take something off the rail, try it on in front of the mirror, take it to the till. **Game only:** pay, and the character wears it at once, no address. **The real one:** into the bag, address, pay, follow the parcel. In the demo shop nothing is shipped, so a made-up address will do. Seller: `/seller`. All steps are in [clothes-shop.md](clothes-shop.md).

## What a guest can and cannot do
A guest can walk, ride along, look at everything, and order from both shops. Houses, vehicles, races for a stake, rides, food in other places, fuel, and the phone's chat ask for an account first.

## Controls
`W A S D` walk, `Space` once to jump and repeatedly to run, mouse to look, `F` on and off a motorbike or car, `E` to use what is in front of you, `M` map, `P` phone, `V` view, `N` sound, `O` settings. On a phone, held sideways: a stick to walk, drag to look, pedals and a wheel while driving.

## Phone in the game
Map, missions, players online, property and OJIR. For chat and calls press **Switch on** and sign once with your wallet, good for 30 days. The number of eight digits is worked out from the wallet's public address.

## Races and houses
- **Race:** walk up to a player or choose a name on the phone, challenge, and the other accepts. The result comes from the server; the winner collects from the contract with a button.
- **House:** the property office left of the coffee shop. Choose one, pay OJIR, and the deed becomes an NFT in your wallet. Three houses at most.

## Showroom, workshop, fuel
- **Garasi Satu Motors**, Jl. Brawijaya: walk up to a vehicle, `E`, compare, **Buy for N OJIR**. It waits outside, and its papers become an NFT in your wallet ([details, in Indonesian](showroom.md)).
- **Workshop**, Jl. Kawi: park, `E`, choose parts ([details, in Indonesian](workshop.md)).
- **Petrol stations** (three) and **charging points** (two): stop at the pump, get off, take the hose, wait, hang it back. Paid with play money, not USDC.
