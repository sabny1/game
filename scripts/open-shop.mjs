// Opens the clothes shop of the city in the Toko contract that is live now, with everything from
// SHOP_RACKS, and prices it for the game. A shop cannot change its name or the colours of a
// product, so this is how it gets new ones: the old shop stays on the chain, nobody links to it.
//
//   node scripts/open-shop.mjs
import { SHOP_NAME, SHOP_RACKS } from "../src/shop/samples.ts";
import { loadLemari, loadToko, localKey, sealKeys, TOKO_FILE, USDC_UNIT, writeJson } from "./lib.mjs";

const seller = localKey("toko-seller");
const { deployment, toko } = loadToko();
const { deployment: game, lemari } = loadLemari();
if (game.tokoId !== deployment.contractId) throw new Error("Lemari sells for another Toko. Run deploy:lemari first.");
const { publicPoint: seal } = await sealKeys("toko-seal");
const { value: shopId, hash } = await toko.openShop(seller, SHOP_NAME, seal);
console.log("Opened shop", shopId, "in", hash);
for (const [index, product] of SHOP_RACKS.entries()) {
  await toko.addProduct(seller, shopId, product);
  await lemari.setPrice(seller, shopId, index, USDC_UNIT);
  console.log("Hung up", product.name);
}
// Only now does the game look there.
writeJson(TOKO_FILE, { ...deployment, shopId });
console.log(await toko.getShop(shopId).then(({ name, product_count }) => `${name}: ${product_count} products`), await lemari.prices(shopId));
