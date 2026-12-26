// The clothes shop's panel: try things on in front of the mirror, then buy them for the
// character only, or order the real ones and follow the parcel. The camera moves along, see Rider.tsx.
import { type FormEvent, useEffect, useRef, useState } from "react";
import { formatUsdc } from "../chain/money.ts";
import { type Address, checkAddress, FIELDS } from "../chain/slip.ts";
import { isDone, KIND, MAX_LINES, MAX_QTY, PARCEL, type Product, stockOf } from "../chain/toko.ts";
import { leaveFitting, live, openPage, type Page, useWorld } from "../game/world.ts";
import { bestSize, type Body, guessBody, isBody, RANGES, room, sits } from "../shop/fit.ts";
import { useShop } from "../shop/store.ts";
import { bagTotal, inBag, isDemoToko, isYours, useToko } from "../shop/toko.ts";
import { sameGarment, useWardrobe } from "../shop/wardrobe.ts";
import { Wallet } from "./Hud.tsx";
import { Parcels } from "./Parcels.tsx";

const css = (rgb: number) => `#${rgb.toString(16).padStart(6, "0")}`;

// ---- Racks ----

const NUMBERS: [keyof Body, string, string][] = [
  ["height", "Height", "cm"],
  ["weight", "Weight", "kg"],
  ["chest", "Chest", "cm"],
  ["waist", "Waist", "cm"],
];

/** Height, weight, chest and waist. The character takes them on at once. */
function Measure() {
  const { body, measured, setBody } = useWardrobe();
  const [draft, setDraft] = useState(() => Object.fromEntries(NUMBERS.map(([key]) => [key, String(body[key])])) as Record<keyof Body, string>);
  const read = (from: typeof draft): Body => ({ height: Number(from.height), weight: Number(from.weight), chest: Number(from.chest), waist: Number(from.waist) });
  const change = (next: typeof draft) => {
    setDraft(next);
    if (isBody(read(next))) setBody(read(next));
  };
  const outside = ([key]: (typeof NUMBERS)[number]) => {
    const value = Number(draft[key]);
    return !(value >= RANGES[key][0] && value <= RANGES[key][1]);
  };
  const { height, weight } = read(draft);
  const canGuess = !outside(NUMBERS[0]!) && !outside(NUMBERS[1]!);
  return (
    <details className="measure" open={!measured}>
      <summary>{measured ? `You: ${body.height} cm, chest ${body.chest}, waist ${body.waist}` : "Tell the mirror your size"}</summary>
      <div>
        {NUMBERS.map((number) => {
          const [key, label, unit] = number;
          return (
            <label key={key}>
              {label}
              <span>
                <input inputMode="numeric" maxLength={3} value={draft[key]} aria-invalid={outside(number)} onChange={(e) => change({ ...draft, [key]: e.target.value.replace(/\D/g, "") })} />
                {unit}
              </span>
            </label>
          );
        })}
      </div>
      <button
        type="button"
        className="small"
        disabled={!canGuess}
        onClick={() => {
          const { chest, waist } = guessBody(height, weight);
          change({ ...draft, chest: String(chest), waist: String(waist) });
        }}
      >
        No tape? Guess chest and waist
      </button>
      <p className="fine">A guess is only a guess, so measure if you can. These numbers stay in this tab and are gone when you close it.</p>
    </details>
  );
}

/** The colour and size being worn right now, if it is this product. */
interface Choice {
  colour: number;
  size: number;
}
const firstChoice = (product: Product, body: Body): Choice => {
  const size = Math.max(0, bestSize(product, body));
  const colour = product.colours.findIndex((_, c) => stockOf(product, { colour: c, size }) > 0);
  return { colour: Math.max(0, colour), size };
};

/** Bought for the character: paid at once, worn at once, and no address. */
function ForGame({ product, index, colour, size }: { product: Product; index: number } & Choice) {
  const { gamePrices, pieces, shop, busy, buyForGame } = useToko();
  const { owned, wear } = useWardrobe();
  const balance = useShop((s) => s.balance);
  const walletBusy = useShop((s) => s.busy);
  const topUp = useShop((s) => s.topUp);
  const price = gamePrices[index] ?? 0n;
  const variant = { product: index, colour, size };
  const garment = { kind: product.kind, rgb: product.colours[colour]!.rgb, size: product.sizes[size]! };
  const yours = isYours(product, variant, pieces, owned);
  if (!price && !yours) return null;
  const button = () => {
    if (yours) {
      const wearing = owned.some((other) => sameGarment(other, garment));
      return (
        <button type="button" className="main" disabled={wearing} onClick={() => wear(garment)}>
          {wearing ? "Yours, and you have it on" : `Yours. Wear it in ${garment.size.name}`}
        </button>
      );
    }
    if (balance !== null && price > balance)
      return (
        <button type="button" className="main" disabled={!!walletBusy} onClick={() => void topUp()}>
          {walletBusy === "wallet" ? "Getting test USDC…" : "Not enough. Get 20 more test USDC"}
        </button>
      );
    return (
      <button type="button" className="main" disabled={!!busy || balance === null || !shop?.open} onClick={() => void buyForGame(variant)}>
        {busy === "dressing" ? "Paying…" : !shop?.open ? "The shop is closed" : balance === null ? "Filling your test wallet…" : "Buy it for the game"}
      </button>
    );
  };
  return (
    <section>
      <h3>
        Game only {!yours && <span className="price">{formatUsdc(price)} USDC</span>}
      </h3>
      <p>{yours ? "Your character can wear this colour in any size." : "Your character wears it right away, in any size. Nothing is sent, so there is no address to fill in and no refund."}</p>
      {button()}
    </section>
  );
}

function TryOn({ product, index }: { product: Product; index: number }) {
  const body = useWardrobe((s) => s.body);
  const measured = useWardrobe((s) => s.measured);
  const putOn = useWardrobe((s) => s.putOn);
  const bag = useToko((s) => s.bag);
  const open = useToko((s) => s.shop?.open ?? false);
  const setBag = useToko((s) => s.setBag);
  const [choice, setChoice] = useState(() => firstChoice(product, body));
  const { colour, size } = choice;
  const best = bestSize(product, body);
  // Following the advice until someone picks a size of their own.
  const [own, setOwn] = useState(false);
  useEffect(() => {
    if (!own && best >= 0) setChoice((now) => ({ ...now, size: best }));
  }, [best, own]);
  useEffect(() => {
    putOn({ kind: product.kind, rgb: product.colours[colour]!.rgb, size: product.sizes[size]! });
  }, [putOn, product, colour, size]);

  const variant = { product: index, colour, size };
  const left = stockOf(product, variant);
  const held = inBag(bag, variant);
  const full = held === 0 && bag.length >= MAX_LINES;
  const chart = product.sizes[size]!;
  const about = product.kind === KIND.Trousers ? "waist" : "chest";
  return (
    <div className="tryon">
      <header>
        <h2>{product.name}</h2>
      </header>
      <fieldset className="colours">
        <legend>Colour: {product.colours[colour]!.name}</legend>
        {product.colours.map(({ name, rgb }, i) => (
          <label key={name} title={name}>
            <input type="radio" name="colour" checked={i === colour} onChange={() => setChoice({ colour: i, size })} aria-label={name} />
            <span style={{ background: css(rgb) }} />
          </label>
        ))}
      </fieldset>
      <fieldset className="sizes">
        <legend>Size</legend>
        {product.sizes.map(({ name }, i) => {
          const stock = stockOf(product, { colour, size: i });
          return (
            <label key={name} data-out={stock === 0 || undefined} data-best={(measured && i === best) || undefined}>
              <input
                type="radio"
                name="size"
                checked={i === size}
                onChange={() => {
                  setOwn(true);
                  setChoice({ colour, size: i });
                }}
                aria-label={`${name}${stock === 0 ? ", sold out" : ""}${measured && i === best ? ", advised for you" : ""}`}
              />
              <span>{name}</span>
            </label>
          );
        })}
      </fieldset>
      <p className="verdict" role="status">
        <b>
          {chart.name} on you: {sits(product.kind, chart, body)}.
        </b>{" "}
        {chart.around} cm around the {about}, {room(product.kind, chart, body)} cm more than you. {chart.length} cm long.
        {measured ? best < 0 && " No size here fits your numbers." : " This is for the numbers below, so put in your own first."}
      </p>
      <div className="ways">
        <ForGame product={product} index={index} colour={colour} size={size} />
        <section>
          <h3>
            The real one <span className="price">{formatUsdc(product.price)} USDC</span>
          </h3>
          <p>Goes to an address you give, and your character gets it too.{isDemoToko && " This is a demo shop, so nothing is really sent."}</p>
          <button type="button" className="main" disabled={left === 0 || held >= Math.min(left, MAX_QTY) || full || !open} onClick={() => setBag(variant, held + 1)}>
        {!open ? "The shop is closed" : left === 0 ? "Sold out in this colour and size" : full ? `The bag holds ${MAX_LINES} different things` : held ? `${held} in the bag. Add another` : "Put it in the bag"}
          </button>
          {left > 0 && left <= 5 && <p className="fine">Only {left} left.</p>}
        </section>
      </div>
    </div>
  );
}

function Racks() {
  const products = useToko((s) => s.products);
  const chosen = useWorld((s) => s.product);
  const top = useWardrobe((s) => s.top);
  const bottom = useWardrobe((s) => s.bottom);
  const takeOff = useWardrobe((s) => s.takeOff);
  const index = Math.min(chosen, products.length - 1);
  const product = products[index];
  if (!product) return <p className="fine">Reading the racks from Stellar…</p>;
  return (
    <>
      <nav className="rail-names" aria-label="Racks">
        {products.map(({ name }, i) => (
          <button key={i} type="button" aria-pressed={i === index} onClick={() => useWorld.setState({ product: i })}>
            {name}
          </button>
        ))}
      </nav>
      {/* A new product starts with a fresh choice. */}
      <TryOn key={index} product={product} index={index} />
      <Measure />
      {(top || bottom) && (
        <p className="fine worn">
          What you try on stays on while you walk around.
          {top && (
            <button type="button" className="small" onClick={() => takeOff(KIND.Tee)}>
              Own top back on
            </button>
          )}
          {bottom && (
            <button type="button" className="small" onClick={() => takeOff(KIND.Trousers)}>
              Own trousers back on
            </button>
          )}
        </p>
      )}
    </>
  );
}

// ---- Bag and address ----

const EMPTY: Address = { name: "", phone: "", street: "", city: "", postcode: "", note: "" };
/** Obviously nobody's: for trying the shop out. */
const MADE_UP: Address = { name: "Budi Contoh", phone: "0800 0000 0000", street: "Jl. Contoh No. 0, RT 00 RW 00", city: "Malang", postcode: "65100", note: "Made up for the demo" };
const LABELS: Record<keyof Address, [label: string, autoComplete: string]> = {
  name: ["Name on the parcel", "name"],
  phone: ["Phone for the courier", "tel"],
  street: ["Street, number, RT and RW", "street-address"],
  city: ["District and city", "address-level2"],
  postcode: ["Postal code", "postal-code"],
  note: ["Note, if you like", "off"],
};

function Bag({ address, setAddress, onPaid }: { address: Address; setAddress(address: Address): void; onPaid(): void }) {
  const { shop, products, bag, busy, setBag, pay } = useToko();
  const balance = useShop((s) => s.balance);
  const walletBusy = useShop((s) => s.busy);
  const topUp = useShop((s) => s.topUp);
  const [tried, setTried] = useState(false);
  const total = bagTotal(bag, products);
  const wrong = checkAddress(address);
  const short = balance !== null && total > balance;
  if (bag.length === 0) {
    return (
      <div className="empty">
        <p>Your bag is empty. It is for real clothes, which are sent to an address.</p>
        <button type="button" className="main" onClick={() => openPage("racks")}>
          Try something on
        </button>
      </div>
    );
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    const first = Object.keys(wrong)[0];
    if (first) return document.getElementById(`to-${first}`)?.focus();
    void pay(address).then((ok) => ok && onPaid());
  };
  return (
    <>
      <ul className="menu">
        {bag.map((line) => {
          const product = products[line.product]!;
          const [colour, size] = [product.colours[line.colour]!, product.sizes[line.size]!];
          return (
            <li key={`${line.product} ${line.colour} ${line.size}`}>
              <div>
                <strong>{product.name}</strong>
                <span className="price">{formatUsdc(product.price * BigInt(line.qty))}</span>
                <small>
                  {colour.name}, {size.name}
                </small>
              </div>
              <div className="stepper">
                <button type="button" aria-label={`One less ${product.name}`} disabled={!!busy} onClick={() => setBag(line, line.qty - 1)}>
                  −
                </button>
                <output>{line.qty}</output>
                <button type="button" aria-label={`One more ${product.name}`} disabled={!!busy || line.qty >= Math.min(MAX_QTY, stockOf(product, line))} onClick={() => setBag(line, line.qty + 1)}>
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <form className="address" onSubmit={submit} noValidate>
        <h2>Where should it go?</h2>
        {isDemoToko && (
          <p className="demo">
            This is a demo and nothing is really sent, so please do not use your real address.
            <button type="button" className="small" onClick={() => setAddress(MADE_UP)}>
              Use a made-up one
            </button>
          </p>
        )}
        {(Object.keys(LABELS) as (keyof Address)[]).map((field) => {
          const fault = tried ? wrong[field] : undefined;
          return (
            <label key={field}>
              {LABELS[field][0]}
              <input
                id={`to-${field}`}
                value={address[field]}
                maxLength={FIELDS[field].most}
                autoComplete={LABELS[field][1]}
                inputMode={field === "phone" ? "tel" : undefined}
                aria-invalid={!!fault}
                aria-describedby={fault ? `to-${field}-fault` : undefined}
                onChange={(e) => setAddress({ ...address, [field]: e.target.value })}
              />
              {fault && <small id={`to-${field}-fault`}>{fault}</small>}
            </label>
          );
        })}
        <p className="fine">Only the seller can read this. It is sealed in your browser with the seller's key, and only a fingerprint of the sealed slip goes on the chain.</p>
        {short ? (
          <button type="button" className="main" disabled={!!walletBusy} onClick={() => void topUp()}>
            {walletBusy === "wallet" ? "Getting test USDC…" : "Not enough. Get 20 more test USDC"}
          </button>
        ) : (
          <button type="submit" className="main" disabled={!!busy || balance === null || !shop?.open}>
            {busy === "paying" ? "Paying…" : !shop?.open ? "The shop is closed" : balance === null ? "Filling your test wallet…" : `Pay ${formatUsdc(total)} USDC`}
          </button>
        )}
        <p className="fine">The contract holds the money until you say the parcel has arrived. Stellar testnet, no real money.</p>
      </form>
    </>
  );
}

// ---- The panel ----

export function Fitting() {
  const page = useWorld((s) => s.page);
  const name = useToko((s) => s.shop?.name ?? "Clothes");
  const error = useToko((s) => s.error);
  const dismiss = useToko((s) => s.dismissError);
  const inBagNow = useToko((s) => s.bag.reduce((sum, { qty }) => sum + qty, 0));
  const waiting = useToko((s) => s.tickets.filter(({ number }) => number === null || !s.parcels[number] || !isDone(s.parcels[number]!.status)).length);
  const arrived = useToko((s) => s.tickets.some(({ number }) => number !== null && s.parcels[number]?.status === PARCEL.Shipped));
  const [address, setAddress] = useState(EMPTY);
  const heading = useRef<HTMLHeadingElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    heading.current?.focus();
    const leave = (event: KeyboardEvent) => event.key === "Escape" && leaveFitting();
    addEventListener("keydown", leave);
    return () => removeEventListener("keydown", leave);
  }, []);
  useEffect(() => {
    // Newer browsers answer with a promise, which an effect must not return.
    void sheet.current?.scrollTo(0, 0);
  }, [page, error]);

  const tab = (to: Page, text: string, extra?: string) => (
    <button type="button" role="tab" aria-selected={page === to} onClick={() => page !== to && openPage(to)}>
      {text}
      {extra && <b>{extra}</b>}
    </button>
  );
  return (
    <>
      <section className="counter fitting" aria-labelledby="toko-name">
        <header className="board">
          <h1 id="toko-name" ref={heading} tabIndex={-1}>
            {name}
          </h1>
          <button type="button" onClick={leaveFitting}>
            Step away
          </button>
        </header>
        <div className="tabs" role="tablist">
          {tab("racks", "Try on")}
          {tab("bag", "Bag", inBagNow ? String(inBagNow) : undefined)}
          {tab("parcels", "Parcels", arrived ? "!" : waiting ? String(waiting) : undefined)}
        </div>
        <div className="sheet" ref={sheet}>
          <Wallet />
          {error && (
            <p className="error" role="alert">
              {error}
              <button type="button" onClick={dismiss} aria-label="Dismiss">
                ×
              </button>
            </p>
          )}
          {page === "racks" ? <Racks /> : page === "bag" ? <Bag address={address} setAddress={setAddress} onPaid={() => { setAddress(EMPTY); openPage("parcels"); }} /> : <Parcels />}
        </div>
      </section>
      {page === "racks" && (
        <div className="turning" role="group" aria-label="Turn around">
          <button type="button" aria-label="Turn left" onClick={() => (live.fitting.turn -= Math.PI / 4)}>
            ⟲
          </button>
          <span>Drag to turn</span>
          <button type="button" aria-label="Turn right" onClick={() => (live.fitting.turn += Math.PI / 4)}>
            ⟳
          </button>
        </div>
      )}
    </>
  );
}
