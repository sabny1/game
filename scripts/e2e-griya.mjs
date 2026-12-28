// Earns coins, buys a house and gives its deed away on the deployed contracts, and records it.
//
//   node scripts/e2e-griya.mjs     about a minute
//
// The players are fresh wallets. The race prize needs the referee's key, which only its owner has.
import { Keypair } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { makePrize, makeVerdict, refereeKey } from "../server/src/prize.ts";
import { txUrl } from "../src/chain/network.ts";
import { prepareWallet } from "../src/chain/wallet.ts";
import { NO_NAME } from "../src/chain/akte.ts";
import { akte, bpkb, griya, griyaDeployment } from "../src/config/griya.ts";
import { partOf } from "../src/game/car-parts.ts";
import { byPart } from "../src/game/fleet.ts";
import { HOMES } from "../src/online/homes.ts";
import { coins, RACE_PRIZE, REWARDS, START_COINS } from "../src/online/rewards.ts";
import { localKey, writeJson } from "./lib.mjs";

const steps = [];
async function step(name, action) {
  const { hash, value } = await action;
  steps.push({ name, tx: hash });
  console.log(`${name.padEnd(34)} ${txUrl(hash)}`);
  return value;
}
const [player, friend] = [Keypair.random(), Keypair.random()];
const [me, other] = [player.publicKey(), friend.publicKey()];
await Promise.all([prepareWallet(player, 0n), prepareWallet(friend, 0n)]);
const holds = async (who = me) => (await griya.player(who)).coins;
const referee = await refereeKey(localKey("griya-referee").secret());
const signed = async (who, race, prize) => {
  const { signature } = await makePrize(referee, griya.contractId, who, race, prize);
  return { race: BigInt(race), prize: coins(prize), signature: Buffer.from(signature, "hex") };
};

assert.equal(await griya.player(me), null);
await step(`join: ${START_COINS} OJIR`, griya.join(player));
assert.equal(await holds(), coins(START_COINS));
await assert.rejects(griya.join(player), undefined, "nobody starts twice");
assert.equal(await griya.isFull(me), true);
await assert.rejects(griya.topUp(player), undefined, "nothing left to top up");
await step("a mission", griya.claimMission(player, 5));
await assert.rejects(griya.claimMission(player, 5), undefined, "a mission pays once");
const race = Date.now();
await assert.rejects(griya.claimRace(player, await signed(other, race, RACE_PRIZE.won)), undefined, "the prize of somebody else");
await assert.rejects(griya.claimRace(player, { ...(await signed(me, race, RACE_PRIZE.lost)), prize: coins(RACE_PRIZE.won) }), undefined, "another amount than signed");
const won = await signed(me, race, RACE_PRIZE.won);
await step("won a race", griya.claimRace(player, won));
await assert.rejects(griya.claimRace(player, won), undefined, "a race pays once");
const earned = coins(START_COINS + REWARDS[5] + RACE_PRIZE.won);
assert.equal(await holds(), earned);

const deeds = await akte.deeds();
const free = HOMES.filter(({ id }) => !deeds.has(id));
// Not one of the town's: those are for players. Listed for these few steps only.
const admin = localKey("griya-office");
const [home, gift] = [0, 1].map((i) => ({ id: 900_000 + Math.floor(Date.now() / 1000) % 90_000 + i, title: `Test house ${i + 1}`, price: 60 }));
await akte.setPlans(admin, new Map([home, gift].map(({ id, title }) => [id, { title, land: 90, built: 60, floors: 1 }])));
await griya.setPrices(admin, new Map([home, gift].map(({ id, price }) => [id, coins(price)])));
const palace = free.reduce((a, b) => (b.price > a.price ? b : a));
const price = coins(home.price);
await assert.rejects(griya.buy(player, palace.id, coins(palace.price), 7), undefined, "too dear");
await assert.rejects(griya.buy(player, home.id, price - 1n, 7), undefined, "an old price");
const before = (await griya.player(griyaDeployment.kas))?.coins ?? 0n;
await step(`bought ${home.title}`, griya.buy(player, home.id, price, 7));
assert.equal(await holds(), earned - price);
assert.ok((await holds(griyaDeployment.kas)) >= before + price / 100n, "one percent went to the project");
assert.deepEqual((await akte.deeds()).get(home.id), { owner: me, name: 7 });
await assert.rejects(griya.buy(player, home.id, price, 7), undefined, "one house, one owner");

const disc = partOf(5);
const left = await holds();
await step("big brakes for the car", griya.buyPart(player, disc.id, coins(disc.price)));
assert.equal(await holds(), left - coins(disc.price));
assert.equal(await griya.partsOf(me), 1 << disc.id);
await assert.rejects(griya.buyPart(player, disc.id, coins(disc.price)), undefined, "a part is bought once");

const uri = await akte.tokenUri(home.id);
const deed = JSON.parse(Buffer.from(uri.slice(uri.indexOf(",") + 1), uri.includes(";base64") ? "base64" : "utf8").toString());
console.log("deed", deed.name, Object.keys(deed));
await assert.rejects(akte.give(friend, home.id, other), undefined, "a stranger cannot take it");
await step("deed given to a friend", akte.give(player, home.id, other));
assert.deepEqual((await akte.deeds()).get(home.id), { owner: other, name: NO_NAME });
await step("friend puts a name on it", akte.setName(friend, home.id, 8));
assert.equal((await akte.deeds()).get(home.id).name, 8);

await step("a developer signs up", griya.setDeveloper(admin, other, true));
await assert.rejects(griya.buy(player, gift.id, 0n, 7), undefined, "nothing is free for a player");
await assert.rejects(griya.setDeveloper(player, me, true), undefined, "nobody appoints themselves");
if (!(await griya.player(other))) await griya.join(friend);
await step("a house for nothing", griya.buy(friend, gift.id, 0n, 8));
assert.equal(await holds(other), coins(START_COINS));
await griya.setDeveloper(admin, other, false);
assert.equal(await griya.isDeveloper(other), false);
await griya.setPrices(admin, new Map([home, gift].map(({ id }) => [id, 0n])));

// A motorbike from the showroom, a passenger, and coins that two players put aside.
const before2 = await holds();
await step("a motorbike of their own", griya.buyPart(friend, 13, coins(byPart(13).price)));
assert.equal(Math.floor((await griya.partsOf(other)) / 2 ** 13) % 2, 1);
// The motorbike is an NFT: whoever gets its paper has the motorbike.
const [paper] = [...(await bpkb.vehicles(other))].find(([, model]) => model === 13);
assert.equal(await bpkb.ownerOf(paper), other);
await step("its paper given to somebody", bpkb.give(friend, paper, me));
assert.equal(Math.floor((await griya.partsOf(other)) / 2 ** 13) % 2, 0);
assert.equal(Math.floor((await griya.partsOf(me)) / 2 ** 13) % 2, 1);
assert.equal(await holds(other), coins(START_COINS - byPart(13).price));
await step("a passenger brought home", griya.claimRide(player));
await assert.rejects(griya.claimRide(player), undefined, "not twice within a few seconds");
assert.equal(await holds(), before2 + coins(4));
const verdict = async (deal, to) => {
  const { signature } = await makeVerdict(referee, griya.contractId, String(deal), to);
  return { deal, to, signature: Buffer.from(signature, "hex") };
};
const deal = BigInt(Date.now());
const [mine, theirs] = [await holds(), await holds(other)];
await step("5 OJIR put aside for a race", griya.openDeal(player, other, deal, coins(5), true));
await assert.rejects(griya.settleDeal(player, await verdict(deal, me)), undefined, "nothing to win before the yes");
await step("the friend puts in the same", griya.acceptDeal(friend, deal, coins(5)));
assert.deepEqual([await holds(), await holds(other)], [mine - coins(5), theirs - coins(5)]);
await assert.rejects(griya.cancelDeal(player, deal), undefined, "nobody backs out of a race that is on");
const forFriend = await verdict(deal, other);
await assert.rejects(griya.settleDeal(player, { ...forFriend, to: me }), undefined, "a verdict for somebody else");
await step("the friend wins both", griya.settleDeal(friend, forFriend));
assert.deepEqual([await holds(), await holds(other)], [mine - coins(5), theirs + coins(5) - coins(1) / 10n]);
await step("a fare put aside", griya.openDeal(player, other, deal + 1n, coins(2), false));
await step("the ride was called off", griya.cancelDeal(player, deal + 1n));
assert.equal(await holds(), mine - coins(5));

writeJson("docs/proof-griya.json", { contractId: griya.contractId, akteId: akte.contractId, ranAt: new Date().toISOString(), player: me, friend: other, house: home.id, steps });
console.log("All checks passed.");
