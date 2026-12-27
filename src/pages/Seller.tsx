// Behind the counter of a clothes shop: orders to pack, address slips and the racks.
import { useState, type FormEvent } from "react";
import { afterFee, formatUsdc, parseUsdc } from "../chain/money.ts";
import { txUrl } from "../chain/network.ts";
import { KIND, type Kind, PARCEL, type Parcel, type Product } from "../chain/toko.ts";
import { usePolling } from "../shop/polling.ts";
import { CHARTS } from "../shop/samples.ts";
import { isLate, openParcels, pastParcels, useSeller } from "../shop/seller.ts";
import { PARCEL_NAMES, timeLeft } from "../ui/Parcels.tsx";
import { orderName } from "../ui/Ticket.tsx";
import { useNow } from "../ui/useNow.ts";
import "../ui/merchant.css";

const parseStock = (text: string) => (/^\d{1,5}$/.test(text.trim()) ? Number(text) : null);
const KINDS: [Kind, string][] = [[KIND.Tee, "T-shirt"], [KIND.Shirt, "Overshirt"], [KIND.Sweater, "Hoodie"], [KIND.Trousers, "Trousers"]];
const css = (rgb: number) => `#${rgb.toString(16).padStart(6, "0")}`;

function OpenShop() {
  const { busy, open } = useSeller();
  const [name, setName] = useState("");
  const [samples, setSamples] = useState(true);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) void open(name, samples);
  };
  return (
    <form className="open-shop" onSubmit={submit}>
      <h1>Sell clothes in the city</h1>
      <p>Your racks fill up with what you have in stock. Anyone with your link walks in, tries things on in front of the mirror and orders from you.</p>
      <label>
        Shop name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required placeholder="Lemari Pojok" autoComplete="off" />
      </label>
      <label className="check">
        <input type="checkbox" checked={samples} onChange={(e) => setSamples(e.target.checked)} />
        Start with four sample products
      </label>
      <button type="submit" className="main" disabled={!!busy}>
        {busy ? `${busy}…` : "Open my shop"}
      </button>
      <p className="fine">
        This makes a testnet account and a key for reading addresses, and keeps both in this browser only. Clearing the browser's site data loses the shop.
        Do not use it for real sales.
      </p>
    </form>
  );
}

function RailParcel({ order }: { order: Parcel }) {
  const { products, busy, addresses, pack, ship, giveBack, settle } = useSeller();
  const [tracking, setTracking] = useState("");
  const now = useNow();
  const { status } = order;
  const late = isLate(order, now);
  const left = Number(order.deadline) - now;
  const idle = !!busy;
  const address = addresses[order.number];
  return (
    <li className="slip" data-new={status === PARCEL.Placed || undefined}>
      <header>
        <h3>{orderName(order.number)}</h3>
        <span>{formatUsdc(order.total)} USDC</span>
      </header>
      <p className="fine">You get {formatUsdc(afterFee(order.total))} USDC, after our 1% fee.</p>
      <ul>
        {order.lines.map((line) => {
          const product = products[line.product];
          return (
            <li key={`${line.product} ${line.colour} ${line.size}`}>
              <b>{line.qty}</b> {product?.name ?? "Item"}, {product?.colours[line.colour]?.name}, {product?.sizes[line.size]?.name}
            </li>
          );
        })}
      </ul>
      {address ? (
        <address>
          <b>{address.name}</b>
          <br />
          {address.street}
          <br />
          {address.city} {address.postcode}
          <br />
          {address.phone}
          {address.note && (
            <>
              <br />
              {address.note}
            </>
          )}
        </address>
      ) : (
        status <= PARCEL.Packed && <p className="fine">No address yet. Paste the buyer's slip above.</p>
      )}
      {order.tracking && <p>Tracking: {order.tracking}</p>}
      <p className="fine">
        {late
          ? "The deadline has passed. The buyer can take the money back."
          : status === PARCEL.Placed
            ? `Pack within ${timeLeft(left)}`
            : status === PARCEL.Packed
              ? `Send within ${timeLeft(left)}`
              : status === PARCEL.Disputed
                ? "The buyer says something is wrong. The money waits until they accept, or you give it back."
                : left > 0
                  ? `Sent. The buyer has ${timeLeft(left)} to confirm or object.`
                  : "The buyer said nothing for two weeks."}
      </p>
      {!late && status === PARCEL.Placed && (
        <button type="button" className="main" disabled={idle} onClick={() => void pack(order)}>
          Mark as packed
        </button>
      )}
      {!late && status === PARCEL.Packed && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ship(order, tracking);
          }}
        >
          <label>
            Courier and tracking number
            <input value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={40} autoComplete="off" spellCheck={false} />
          </label>
          <button type="submit" className="main" disabled={idle || !tracking.trim()}>
            Mark as sent
          </button>
        </form>
      )}
      {status === PARCEL.Shipped && left <= 0 && (
        <button type="button" className="main" disabled={idle} onClick={() => void settle(order)}>
          Collect the money
        </button>
      )}
      <button type="button" className="quiet" disabled={idle} onClick={() => void giveBack(order)}>
        Give the money back
      </button>
    </li>
  );
}

/** Opens what a buyer sent over chat, and says which order it belongs to. */
function SlipReader() {
  const { busy, canOpen, readSlip, renewSeal } = useSeller();
  const [slip, setSlip] = useState("");
  if (!canOpen) {
    return (
      <div className="reader">
        <h2>Address slips</h2>
        <p>Slips for your shop are sealed for a key that is not in this browser. Ask buyers of open orders for their address again, and let new slips be sealed for this browser.</p>
        <button type="button" disabled={!!busy} onClick={() => void renewSeal()}>
          Use this browser's key
        </button>
      </div>
    );
  }
  return (
    <form
      className="reader"
      onSubmit={(event) => {
        event.preventDefault();
        void readSlip(slip).then((ok) => ok && setSlip(""));
      }}
    >
      <h2 id="slips">Address slips</h2>
      <p>A buyer sends you a slip that starts with MAMPIR1. Paste it here to see where the parcel goes. Addresses are shown, never saved: write them on the parcel.</p>
      <textarea aria-labelledby="slips" rows={3} value={slip} onChange={(e) => setSlip(e.target.value)} placeholder="MAMPIR1.…" spellCheck={false} autoComplete="off" />
      <button type="submit" disabled={!!busy || !slip.trim()}>
        Open the slip
      </button>
    </form>
  );
}

/** Price, and stock for every colour in every size. */
function RackEditor({ product, index }: { product: Product; index: number }) {
  const { busy, setProduct } = useSeller();
  const [draft, setDraft] = useState<{ price: string; stock: string[] } | null>(null);
  const price = draft?.price ?? formatUsdc(product.price);
  const stock = draft?.stock ?? product.stock.map(String);
  const newPrice = parseUsdc(price);
  const newStock = stock.map(parseStock);
  const valid = newPrice !== null && newPrice > 0n && newStock.every((n) => n !== null);
  const wide = product.sizes.length;
  return (
    <details className="rack">
      <summary>
        <b>{product.name}</b>
        <span>{formatUsdc(product.price)} USDC</span>
        <span>{product.stock.reduce((sum, n) => sum + n, 0)} in stock</span>
      </summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Stock</th>
            {product.sizes.map(({ name }) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {product.colours.map((colour, c) => (
            <tr key={colour.name}>
              <th scope="row">
                <i style={{ background: css(colour.rgb) }} /> {colour.name}
              </th>
              {product.sizes.map(({ name }, s) => {
                const at = c * wide + s;
                return (
                  <td key={name}>
                    <input
                      aria-label={`${colour.name} in ${name}`}
                      inputMode="numeric"
                      value={stock[at]}
                      aria-invalid={newStock[at] === null}
                      onChange={(e) => setDraft({ price, stock: stock.map((n, i) => (i === at ? e.target.value : n)) })}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="save">
        <label>
          Price in USDC
          <input inputMode="decimal" value={price} aria-invalid={newPrice === null || newPrice <= 0n} onChange={(e) => setDraft({ price: e.target.value, stock })} />
        </label>
        <button type="button" disabled={!draft || !valid || !!busy} onClick={() => void setProduct(index, newPrice!, newStock as number[]).then((ok) => ok && setDraft(null))}>
          Save
        </button>
      </div>
    </details>
  );
}

const FRESH = { name: "", kind: KIND.Tee as Kind, price: "", stock: "5", colours: [{ name: "Black", rgb: 0x26262a }] };
function AddProduct() {
  const { busy, addProduct } = useSeller();
  const [draft, setDraft] = useState(FRESH);
  const price = parseUsdc(draft.price);
  const stock = parseStock(draft.stock);
  const names = draft.colours.map(({ name }) => name.trim());
  const valid = draft.name.trim() && price !== null && price > 0n && stock !== null && names.every(Boolean) && new Set(names).size === names.length;
  const recolour = (i: number, change: Partial<(typeof FRESH.colours)[number]>) => setDraft({ ...draft, colours: draft.colours.map((c, k) => (k === i ? { ...c, ...change } : c)) });
  return (
    <form
      className="new-product"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        const sizes = CHARTS[draft.kind];
        void addProduct({
          name: draft.name.trim(),
          kind: draft.kind,
          price,
          sizes,
          colours: draft.colours.map(({ name, rgb }) => ({ name: name.trim(), rgb })),
          stock: Array<number>(sizes.length * draft.colours.length).fill(stock),
        }).then((ok) => ok && setDraft(FRESH));
      }}
    >
      <h3>Hang up something new</h3>
      <label>
        Name
        <input value={draft.name} maxLength={40} autoComplete="off" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <div className="row">
        <label>
          Cut
          <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: Number(e.target.value) as Kind })}>
            {KINDS.map(([kind, label]) => (
              <option key={kind} value={kind}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          USDC
          <input inputMode="decimal" value={draft.price} placeholder="9.00" onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
        </label>
        <label>
          Of each
          <input inputMode="numeric" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} />
        </label>
      </div>
      <fieldset>
        <legend>Colours</legend>
        {draft.colours.map(({ name, rgb }, i) => (
          <div key={i}>
            <input type="color" aria-label={`Colour ${i + 1}`} value={css(rgb)} onChange={(e) => recolour(i, { rgb: Number.parseInt(e.target.value.slice(1), 16) })} />
            <input aria-label={`Name of colour ${i + 1}`} value={name} maxLength={40} autoComplete="off" onChange={(e) => recolour(i, { name: e.target.value })} />
            {draft.colours.length > 1 && (
              <button type="button" aria-label={`Remove colour ${i + 1}`} onClick={() => setDraft({ ...draft, colours: draft.colours.filter((_, k) => k !== i) })}>
                ×
              </button>
            )}
          </div>
        ))}
        {draft.colours.length < 6 && (
          <button type="button" onClick={() => setDraft({ ...draft, colours: [...draft.colours, { name: "", rgb: 0x8a8a8a }] })}>
            Another colour
          </button>
        )}
      </fieldset>
      <p className="fine">
        Sizes S to XXL, {CHARTS[draft.kind].map(({ around }) => around).join(", ")} cm around the {draft.kind === KIND.Trousers ? "waist" : "chest"}. The game hangs it up in this cut and these colours.
      </p>
      <button type="submit" disabled={!!busy || !valid}>
        Put it on the racks
      </button>
    </form>
  );
}

function Share({ shopId }: { shopId: number }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/play?toko=${shopId}`;
  return (
    <div className="share">
      <h2>Your link into the city</h2>
      <a href={link} target="_blank" rel="noreferrer">
        {link.replace(/^https?:\/\//, "")}
      </a>
      <button type="button" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

const { refresh } = useSeller.getState();

export default function Seller() {
  const { shopId, shop, products, orders, earned, busy, error, notice, dismiss, setOpen } = useSeller();
  const [online, setOnline] = useState(true);
  usePolling(refresh, 5000, setOnline);
  const waiting = openParcels(orders);
  const past = pastParcels(orders);
  return (
    <main className="merchant seller">
      <nav>
        <a href="/">Ngalamverse</a>
        <span>{online ? "Stellar testnet" : "No connection, retrying"}</span>
      </nav>
      <div className="messages" aria-live="polite">
        {error && (
          <p className="error">
            {error}
            <button type="button" onClick={dismiss} aria-label="Dismiss">×</button>
          </p>
        )}
        {notice && (
          <p className="notice">
            <span>
              {notice.text}{" "}
              {notice.hash && (
                <a href={txUrl(notice.hash)} target="_blank" rel="noreferrer">
                  See the transaction
                </a>
              )}
            </span>
            <button type="button" onClick={dismiss} aria-label="Dismiss">×</button>
          </p>
        )}
      </div>
      {shopId === null ? (
        <OpenShop />
      ) : !shop ? (
        <p className="loading">Reading your shop from Stellar…</p>
      ) : (
        <>
          <header className="front">
            <div>
              <h1>{shop.name}</h1>
              <p>
                {shop.open ? "Open for orders" : "Closed"}. {earned === null ? "" : `${formatUsdc(earned)} test USDC in the till.`}
              </p>
            </div>
            <button type="button" disabled={!!busy} onClick={() => void setOpen(!shop.open)}>
              {shop.open ? "Close the shop" : "Open the shop"}
            </button>
          </header>
          <SlipReader />
          <section className="rail" aria-labelledby="rail-title">
            <h2 id="rail-title">{waiting.length === 0 ? "No parcels waiting" : `${waiting.length} on the rail`}</h2>
            {waiting.length === 0 ? (
              <p>New orders hang here a few seconds after the buyer pays.</p>
            ) : (
              <ol>
                {waiting.map((order) => (
                  <RailParcel key={order.number} order={order} />
                ))}
              </ol>
            )}
          </section>
          <div className="back">
            <section aria-labelledby="racks-title">
              <h2 id="racks-title">Racks</h2>
              {products.map((product, index) => (
                <RackEditor key={index} product={product} index={index} />
              ))}
              <p className="fine">Ngalamverse keeps 1% of every sale, out of your price. An order you give back costs you nothing.</p>
              <AddProduct />
            </section>
            <div>
              <Share shopId={shopId} />
              {past.length > 0 && (
                <section className="past" aria-labelledby="past-title">
                  <h2 id="past-title">Finished</h2>
                  <ul>
                    {past.slice(0, 8).map((order) => (
                      <li key={order.number}>
                        <span>{orderName(order.number)}</span>
                        <span>{PARCEL_NAMES[order.status]}</span>
                        <span>{formatUsdc(order.status === PARCEL.Received || order.status === PARCEL.Settled ? afterFee(order.total) : 0n)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}
      {busy && shopId !== null && <p className="working" role="status">{busy}…</p>}
    </main>
  );
}
