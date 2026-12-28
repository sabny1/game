// The clothes shop's panel. It goes along with shopping.ts: something off the rail, on in front of
// the mirror, to the till, and only there a price to pay, for the character only or for a real one
// that is sent. The parcels are here as well.
import { type FormEvent, useEffect, useRef, useState } from "react";
import { formatUsdc } from "../chain/money.ts";
import { type Address, checkAddress, FIELDS } from "../chain/slip.ts";
import { isDone, KIND, MAX_LINES, MAX_QTY, PARCEL, type Product, stockOf } from "../chain/toko.ts";
import { browse, choose, type Chosen, chosenGarment, leave, putBack, sayThanks, showBag, showParcels, skip, takeFrom, toTill, tryOn, useShopping } from "../game/shopping.ts";
import { live, useWorld } from "../game/world.ts";
import { bestSize, type Body, guessBody, isBody, RANGES, room, sits } from "../shop/fit.ts";
import { useShop } from "../shop/store.ts";
import { FromLink } from "./FromLink.tsx";
import { bagTotal, inBag, isDemoToko, isYours, TOKO_ID, useToko } from "../shop/toko.ts";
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

/** Bought for the character: paid at once, worn at once, and no address. */
function ForGame({ product, chosen }: { product: Product; chosen: Chosen }) {
  const { product: index, colour, size } = chosen;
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
        <button type="button" className="main" disabled={wearing} onClick={() => (wear(garment), leave())}>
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
      <button type="button" className="main" disabled={!!busy || balance === null || !shop?.open} onClick={() => void buyForGame(variant).then((ok) => ok && sayThanks("done"))}>
        {busy === "dressing" ? "Paying…" : !shop?.open ? "The shop is closed" : balance === null ? "Filling your test wallet…" : `Pay ${formatUsdc(price)} USDC`}
      </button>
    );
  };
  return (
    <section>
      <h3>
        Game only {!yours && <span className="price">{formatUsdc(price)} USDC</span>}
      </h3>
      <p>{yours ? "Your character can wear this colour in any size." : "Your character wears it from now on, in any size. Nothing is sent, so there is no address to fill in and no refund."}</p>
      {button()}
    </section>
  );
}

function Colours({ product, colour }: { product: Product; colour: number }) {
  return (
    <fieldset className="colours">
      <legend>Colour: {product.colours[colour]!.name}</legend>
      {product.colours.map(({ name, rgb }, i) => (
        <label key={name} title={name}>
          <input type="radio" name="colour" checked={i === colour} onChange={() => choose({ colour: i })} aria-label={name} />
          <span style={{ background: css(rgb) }} />
        </label>
      ))}
    </fieldset>
  );
}

/** On its hanger, in the player's hand. */
function OnHanger({ product, chosen }: { product: Product; chosen: Chosen }) {
  const game = useToko((s) => s.gamePrices[chosen.product] ?? 0n);
  return (
    <div className="tryon">
      <header>
        <h2>{product.name}</h2>
        <span className="price">{formatUsdc(product.price)} USDC</span>
      </header>
      <Colours product={product} colour={chosen.colour} />
      {game > 0n && <p className="verdict">Or {formatUsdc(game)} USDC for your character only.</p>}
      <div className="steps">
        <button type="button" className="main" onClick={tryOn}>
          Try it on
        </button>
        <button type="button" onClick={putBack}>
          Put it back
        </button>
      </div>
    </div>
  );
}

function AtMirror({ product, chosen }: { product: Product; chosen: Chosen }) {
  const { colour, size } = chosen;
  const body = useWardrobe((s) => s.body);
  const measured = useWardrobe((s) => s.measured);
  const best = bestSize(product, body);
  // Following the advice until someone picks a size of their own.
  const [own, setOwn] = useState(false);
  useEffect(() => {
    if (!own && best >= 0) choose({ size: best });
  }, [best, own]);
  const chart = product.sizes[size]!;
  const about = product.kind === KIND.Trousers ? "waist" : "chest";
  return (
    <div className="tryon">
      <header>
        <h2>{product.name}</h2>
      </header>
      <Colours product={product} colour={colour} />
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
                  choose({ size: i });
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
      <div className="steps">
        <button type="button" className="main" onClick={toTill}>
          Take it to the till
        </button>
        <button type="button" onClick={putBack}>
          Put it back
        </button>
      </div>
      <p className="fine">You can wear it outside once it is paid for.</p>
      <Measure />
    </div>
  );
}

/** In front of the mirror with empty hands: what there is, and what is theirs already. */
function Browse() {
  const products = useToko((s) => s.products);
  const { owned, top, bottom, wear, takeOff } = useWardrobe();
  if (!products.length) return <p className="fine">Reading the racks from Stellar…</p>;
  return (
    <>
      <p className="verdict lead">Take something off a rail to try it on.</p>
      <nav className="rail-names" aria-label="Racks">
        {products.map(({ name }, i) => (
          <button key={i} type="button" onClick={() => takeFrom(i)}>
            {name}
          </button>
        ))}
      </nav>
      {owned.length > 0 && (
        <section className="yours">
          <h2>Yours</h2>
          <ul>
            {owned.map((garment) => {
              const item = products.find(({ kind, colours }) => kind === garment.kind && colours.some(({ rgb }) => rgb === garment.rgb));
              const on = [top, bottom].some((worn) => worn && sameGarment(worn, garment));
              return (
                <li key={`${garment.kind} ${garment.rgb} ${garment.size.name}`}>
                  <span className="dot" style={{ background: css(garment.rgb) }} />
                  {item?.name ?? "From another shop"}, {garment.size.name}
                  <button type="button" className="small" onClick={() => (on ? takeOff(garment.kind) : wear(garment))}>
                    {on ? "Take off" : "Wear"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <Measure />
    </>
  );
}

function Racks() {
  const { step, chosen } = useShopping();
  const products = useToko((s) => s.products);
  const product = chosen && products[chosen.product];
  if (!product || step === "browse") return <Browse />;
  return step === "rail" ? <OnHanger product={product} chosen={chosen} /> : <AtMirror key={chosen.product} product={product} chosen={chosen} />;
}

/** Folded on the counter: for the character only, or the real one. */
function OnCounter({ product, chosen }: { product: Product; chosen: Chosen }) {
  const { bag, setBag } = useToko();
  const open = useToko((s) => s.shop?.open ?? false);
  const { colour, size } = chosen;
  const left = stockOf(product, chosen);
  const held = inBag(bag, chosen);
  const full = held === 0 && bag.length >= MAX_LINES;
  return (
    <div className="tryon">
      <header>
        <h2>{product.name}</h2>
        <span>
          {product.colours[colour]!.name}, {product.sizes[size]!.name}
        </span>
      </header>
      <div className="ways">
        <ForGame product={product} chosen={chosen} />
        <section>
          <h3>
            The real one <span className="price">{formatUsdc(product.price)} USDC</span>
          </h3>
          <p>
            {isDemoToko
              ? "Only a demo of a real order: nothing is sent, and any made-up address will do. The contract holds your test money until you say it arrived. Your character gets it too."
              : "Goes to an address you give, and your character gets it too."}
          </p>
          <button type="button" className="main" disabled={left === 0 || held >= Math.min(left, MAX_QTY) || full || !open} onClick={() => setBag(chosen, held + 1)}>
            {!open ? "The shop is closed" : left === 0 ? "Sold out in this colour and size" : full ? `The bag holds ${MAX_LINES} different things` : held ? `${held} in the bag. Add another` : "Put it in the bag"}
          </button>
          {left > 0 && left <= 5 && <p className="fine">Only {left} left.</p>}
        </section>
      </div>
      <button type="button" className="small back" onClick={tryOn}>
        Back to the mirror
      </button>
    </div>
  );
}

/** Paid, packed and in their hand. */
function Done() {
  const chosen = useShopping((s) => s.chosen);
  const products = useToko((s) => s.products);
  const product = chosen && products[chosen.product];
  return (
    <div className="tryon">
      <header>
        <h2>{product ? `${product.name} is yours` : "All paid"}</h2>
      </header>
      <p className="verdict">You have it on. It stays with your account, so it is there the next time you play.</p>
      <div className="steps">
        <button type="button" className="main" onClick={leave}>
          Walk out
        </button>
        <button type="button" onClick={browse}>
          Look at more
        </button>
      </div>
    </div>
  );
}

/** While everybody moves. */
function Acting() {
  const { step, chosen, says } = useShopping();
  const name = useToko((s) => (chosen ? s.products[chosen.product]?.name : undefined));
  const what = step === "rail" ? (name ?? "") : step === "mirror" ? "Putting it on" : step === "till" ? "Folding it at the till" : (says ?? "Paid. Packing it for you");
  return (
    <div className="acting">
      <p role="status">{what}</p>
      <button type="button" className="small" onClick={skip}>
        Skip
      </button>
    </div>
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
        <button type="button" className="main" onClick={browse}>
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
            This is only a demo and nothing is sent. Type any made-up address, not your real one.
            <button type="button" className="small" onClick={() => setAddress(MADE_UP)}>
              Fill in a made-up one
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
                autoComplete={isDemoToko ? "off" : LABELS[field][1]}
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
  const { step, acting, chosen } = useShopping();
  const name = useToko((s) => s.shop?.name ?? "Clothes");
  const products = useToko((s) => s.products);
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
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (useShopping.getState().acting) skip();
      else leave();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    // Newer browsers answer with a promise, which an effect must not return.
    void sheet.current?.scrollTo(0, 0);
  }, [page, error, step]);

  const tab = (to: typeof page, text: string, go: () => void, extra?: string) => (
    <button type="button" role="tab" aria-selected={page === to} disabled={acting} onClick={() => page !== to && go()}>
      {text}
      {extra && <b>{extra}</b>}
    </button>
  );
  const product = chosen && products[chosen.product];
  return (
    <>
      <section className="counter fitting" aria-labelledby="toko-name" data-acting={acting || undefined}>
        <header className="board">
          <div>
            <h1 id="toko-name" ref={heading} tabIndex={-1}>
              {name}
            </h1>
            {!isDemoToko && <FromLink shop={TOKO_ID} />}
          </div>
          <button type="button" onClick={leave}>
            Step away
          </button>
        </header>
        {acting ? (
          <Acting />
        ) : (
          <>
            <div className="tabs" role="tablist">
              {tab("racks", "Try on", browse)}
              {tab("bag", "Till", showBag, inBagNow ? String(inBagNow) : undefined)}
              {tab("parcels", "Parcels", showParcels, arrived ? "!" : waiting ? String(waiting) : undefined)}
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
              {page === "parcels" ? (
                <Parcels />
              ) : step === "done" ? (
                <Done />
              ) : page === "racks" ? (
                <Racks />
              ) : (
                <>
                  {product && <OnCounter product={product} chosen={chosen} />}
                  {(inBagNow > 0 || !product) && (
                    <Bag
                      address={address}
                      setAddress={setAddress}
                      onPaid={() => {
                        setAddress(EMPTY);
                        const garment = chosenGarment();
                        if (garment) useWardrobe.getState().wear(garment);
                        sayThanks("parcels");
                      }}
                    />
                  )}
                </>
              )}
            </div>
          </>
        )}
      </section>
      {page === "racks" && !acting && step !== "rail" && (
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
