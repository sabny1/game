import { useEffect, useState } from "react";
import type { MenuItem, Shop } from "../chain/kedai.ts";
import { formatUsdc } from "../chain/money.ts";
import { contractUrl } from "../chain/network.ts";
import { distance, KAYUTANGAN, PLACES, SHOP } from "../landing/scenes.ts";
import "../landing/landing.css";

const KEYS = [
  [["W", "A", "S", "D"], "Walk, ride or drive"],
  [["F"], "Get on your motorbike or into your car"],
  [["Space"], "Jump. Tap it again and again to run, or hold it to drift your car"],
  [["V"], "Change the view"],
  [["M"], "Open the city map"],
  [["E"], "Order at the counter"],
] as const;

/** What happens to the money, straight from the contract's rules. */
const OUTCOMES = [
  ["You collect your order", "The shop is paid"],
  ["You cancel before the shop accepts, or the shop declines", "You get everything back"],
  ["Nobody answers for 30 minutes, or an accepted order takes over 2 hours", "You can take everything back"],
  ["Your order is ready and you never come, for 24 hours", "The shop can claim the payment"],
] as const;

/** One large picture, changed by the road signs below it. */
function Places() {
  const [shown, setShown] = useState(1);
  return (
    <section className="places" id="places" aria-labelledby="places-title">
      <div className="stage">
        {PLACES.map(({ image, alt, focus }, index) => (
          <img key={image} src={image} alt={index === shown ? alt : ""} data-on={index === shown || undefined} style={{ objectPosition: focus }} width={1920} height={1080} loading="lazy" />
        ))}
      </div>
      <div className="over">
        <h2 id="places-title">Pick a direction</h2>
        <p aria-live="polite">{PLACES[shown]!.note}</p>
        <ul>
          {PLACES.map(({ name, metres }, index) => (
            <li key={name}>
              <button type="button" className="signpost" aria-pressed={index === shown} onClick={() => setShown(index)}>
                <strong>{name}</strong>
                <span>{distance(metres)}</span>
              </button>
            </li>
          ))}
        </ul>
        <small>Distances from Kedai Mampir, in a straight line.</small>
      </div>
    </section>
  );
}

/** Today's menu, read from the contract. */
function LiveShop() {
  const [data, setData] = useState<{ shop: Shop; menu: MenuItem[]; contractId: string } | "failed" | null>(null);
  useEffect(() => {
    let current = true;
    void (async () => {
      // The Stellar library is large, so it loads after the page is up.
      const { deployment, kedai } = await import("../config/kedai.ts");
      const [shop, menu] = await Promise.all([kedai.getShop(deployment.shopId), kedai.getMenu(deployment.shopId)]);
      if (current) setData({ shop, menu, contractId: deployment.contractId });
    })().catch(() => current && setData("failed"));
    return () => {
      current = false;
    };
  }, []);

  if (data === "failed") return <p>The testnet did not answer just now. The game will try again on its own.</p>;
  if (!data) return <p>Reading the menu from Stellar…</p>;
  const { shop, menu, contractId } = data;
  return (
    <>
      <h3>{shop.name}</h3>
      <p>
        {shop.open ? "Open" : "Closed"} on testnet, {shop.order_count} {shop.order_count === 1 ? "order" : "orders"} so far
      </p>
      <ul>
        {menu.map((item) => (
          <li key={item.name}>
            <span>{item.name}</span>
            <i aria-hidden="true" />
            <span>{item.stock > 0 ? formatUsdc(item.price) : "Sold out"}</span>
          </li>
        ))}
      </ul>
      <p className="unit">Prices in test USDC.</p>
      <a href={contractUrl(contractId)} target="_blank" rel="noreferrer">
        Check the contract yourself
      </a>
    </>
  );
}

export default function Landing() {
  return (
    <div className="night">
      <header className="opening-shot">
        <img src={KAYUTANGAN.image} alt="" style={{ objectPosition: KAYUTANGAN.focus }} width={1920} height={1080} fetchPriority="high" />
        <nav aria-label="Main">
          <a href="#places">Places</a>
          <a href="#controls">Controls</a>
          <a href="#coffee">Coffee</a>
          <a href="/merchant">Open a shop</a>
        </nav>
        <div>
          <h1>Ngalamverse</h1>
          <p>Walk, ride or drive through the centre of Malang in 3D. Stop for a coffee on the way.</p>
          <a className="play-now" href="/play">
            Play in your browser
          </a>
          <small>Free to play, with Google or as a guest. Runs on the Stellar testnet, so no real money moves.</small>
        </div>
      </header>

      <main>
        <Places />

        <section className="controls" id="controls" aria-labelledby="controls-title">
          <img src="/shots/motor.webp" alt="The player riding a black motorbike down Kayutangan at dusk, its headlight on the wet asphalt" width={1920} height={1080} loading="lazy" />
          <div>
            <h2 id="controls-title">Your bike is in the garage</h2>
            <p>You start at home, beside Jalan Ijen. Follow the green sign to the coffee shop, or ignore it and go for a ride.</p>
            <dl>
              {KEYS.map(([keys, does]) => (
                <div key={does}>
                  <dt>
                    {keys.map((key) => (
                      <kbd key={key}>{key}</kbd>
                    ))}
                  </dt>
                  <dd>{does}</dd>
                </div>
              ))}
            </dl>
            <p className="by-touch">Push the ring to walk, all the way to run, and drag the picture to look around. On your bike, hold Go and turn the handlebars; in a car, turn the wheel. It plays best with the phone on its side.</p>
          </div>
        </section>

        <section className="coffee" id="coffee" aria-labelledby="coffee-title">
          <img src="/shots/kedai-dalam.webp" alt="Inside Kedai Mampir: a long terrazzo counter, a barista, and the menu on the wall" width={1920} height={1080} loading="lazy" />
          <div className="till">
            <div>
              <h2 id="coffee-title">The shop waits for its money</h2>
              <p>You pay at the counter, and a Stellar contract holds the payment while your coffee is made. Prices and stock live in the same contract.</p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">If this happens</th>
                    <th scope="col">Then</th>
                  </tr>
                </thead>
                <tbody>
                  {OUTCOMES.map(([event, result]) => (
                    <tr key={event}>
                      <td>{event}</td>
                      <td>{result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <aside className="menu-board" aria-label="Today's menu">
              <LiveShop />
            </aside>
          </div>
        </section>

        <section className="own-shop" aria-labelledby="own-title">
          <img src={SHOP.image} alt={SHOP.alt} style={{ objectPosition: SHOP.focus }} width={1920} height={1080} loading="lazy" />
          <div>
            <h2 id="own-title">Put your name over the door</h2>
            <p>Open a shop, set a menu and share the link. Whoever follows it finds your counter in the city, and you work the orders. Ngalamverse keeps 1% of each sale.</p>
            <a className="play-now" href="/merchant">
              Open a shop
            </a>
          </div>
        </section>

        <section className="honest" aria-labelledby="honest-title">
          <h2 id="honest-title">What is real so far</h2>
          <div>
            <p>
              <strong>Working now.</strong> The contract, the escrow, the refunds, the stock and both sides of the counter, all on the Stellar testnet.
            </p>
            <p>
              <strong>Not yet.</strong> No café has joined and no cup has been poured. The money is test USDC without value, and a script plays the
              barista in the demo shop.
            </p>
            <p>
              <strong>About the city.</strong> The street plan and building outlines come from OpenStreetMap at full scale, and nine landmarks follow
              photos. The other buildings are our own design, not copies of the real ones, and every shop name is invented.
            </p>
            <p>
              <strong>About the pictures.</strong> All of them were taken inside the game.
            </p>
          </div>
        </section>
      </main>

      <footer>
        <p>Ngalam is Malang said backwards, in the city’s own slang.</p>
        <p>
          Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL). Trees, street lamps and surfaces from{" "}
          <a href="https://polyhaven.com">Poly Haven</a> (CC0).
        </p>
      </footer>
    </div>
  );
}
