import { useState, type FormEvent } from "react";
import { STATUS, type MenuItem, type Order } from "../chain/kedai.ts";
import { afterFee, formatUsdc, parseUsdc } from "../chain/money.ts";
import { txUrl } from "../chain/network.ts";
import { missedDeadline, openOrders, pastOrders, useMerchant } from "../shop/merchant.ts";
import { usePolling } from "../shop/polling.ts";
import { duration, orderName, STEP_NAMES } from "../ui/Ticket.tsx";
import { useNow } from "../ui/useNow.ts";
import "../ui/merchant.css";

const parseStock = (text: string) => (/^\d{1,5}$/.test(text.trim()) ? Number(text) : null);

function OpenShop() {
  const { busy, open } = useMerchant();
  const [name, setName] = useState("");
  const [samples, setSamples] = useState(true);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) void open(name, samples);
  };
  return (
    <form className="open-shop" onSubmit={submit}>
      <h1>Open a shop in the city</h1>
      <p>
        You get a menu, an order rail and a link. Anyone who opens the link finds your name on the coffee shop and orders
        from you.
      </p>
      <label>
        Shop name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required placeholder="Warung Pojok" autoComplete="off" />
      </label>
      <label className="check">
        <input type="checkbox" checked={samples} onChange={(e) => setSamples(e.target.checked)} />
        Start with three sample drinks
      </label>
      <button type="submit" className="main" disabled={!!busy}>
        {busy ? `${busy}…` : "Open my shop"}
      </button>
      <p className="fine">
        This makes a testnet account and keeps its key in this browser only. Clearing the browser's site data loses the
        shop. Do not use it for real sales.
      </p>
    </form>
  );
}

function RailTicket({ order }: { order: Order }) {
  const { menu, busy, accept, ready, reject, complete, claimNoShow } = useMerchant();
  const [code, setCode] = useState("");
  const now = useNow();
  const { status } = order;
  const missed = missedDeadline(order, now);
  const left = Number(order.deadline) - now;
  const idle = !!busy;

  return (
    <li className="slip" data-new={status === STATUS.Placed || undefined}>
      <header>
        <h3>{orderName(order.number)}</h3>
        <span>{formatUsdc(order.total)} USDC</span>
      </header>
      <p className="fine">You get {formatUsdc(afterFee(order.total))} USDC, after our 1% fee.</p>
      <ul>
        {order.lines.map(({ item, qty }) => (
          <li key={item}>
            <b>{qty}</b> {menu[item]?.name ?? "Item"}
          </li>
        ))}
      </ul>
      <p className="fine">
        {missed
          ? "The deadline has passed. The buyer can take the money back."
          : status === STATUS.Ready && left <= 0
            ? "Not collected in time."
            : `${{ [STATUS.Placed]: "Answer within", [STATUS.Accepted]: "Finish within", [STATUS.Ready]: "Pickup within" }[status as 0 | 1 | 2]} ${duration(left)}`}
      </p>
      {!missed && status === STATUS.Placed && (
        <button type="button" className="main" disabled={idle} onClick={() => void accept(order)}>
          Accept
        </button>
      )}
      {!missed && status === STATUS.Accepted && (
        <button type="button" className="main" disabled={idle} onClick={() => void ready(order)}>
          Mark as ready
        </button>
      )}
      {status === STATUS.Ready && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void complete(order, code);
          }}
        >
          <label>
            Buyer's pickup code
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" maxLength={24} autoComplete="off" spellCheck={false} />
          </label>
          <button type="submit" className="main" disabled={idle || !code.trim()}>
            Hand over and get paid
          </button>
        </form>
      )}
      {status === STATUS.Ready && left <= 0 && (
        <button type="button" disabled={idle} onClick={() => void claimNoShow(order)}>
          Close as not collected
        </button>
      )}
      {(status === STATUS.Placed || status === STATUS.Accepted) && (
        <button type="button" className="quiet" disabled={idle} onClick={() => void reject(order)}>
          Decline and return the money
        </button>
      )}
    </li>
  );
}

function MenuRow({ item, index }: { item: MenuItem; index: number }) {
  const { busy, setItem } = useMerchant();
  const [draft, setDraft] = useState<{ price: string; stock: string } | null>(null);
  const price = draft?.price ?? formatUsdc(item.price);
  const stock = draft?.stock ?? String(item.stock);
  const newPrice = parseUsdc(price);
  const newStock = parseStock(stock);
  const valid = newPrice !== null && newPrice > 0n && newStock !== null;
  const changed = draft !== null && (newPrice !== item.price || newStock !== item.stock);
  return (
    <tr>
      <th scope="row">{item.name}</th>
      <td>
        <input aria-label={`Price of ${item.name} in USDC`} inputMode="decimal" value={price} aria-invalid={newPrice === null || newPrice <= 0n} onChange={(e) => setDraft({ price: e.target.value, stock })} />
      </td>
      <td>
        <input aria-label={`Stock of ${item.name}`} inputMode="numeric" value={stock} aria-invalid={newStock === null} onChange={(e) => setDraft({ price, stock: e.target.value })} />
      </td>
      <td>
        <button
          type="button"
          disabled={!changed || !valid || !!busy}
          onClick={() => void setItem(index, newPrice!, newStock!).then(() => setDraft(null))}
        >
          Save
        </button>
      </td>
    </tr>
  );
}

function AddItem() {
  const { busy, addItem } = useMerchant();
  const [draft, setDraft] = useState({ name: "", price: "", stock: "" });
  const price = parseUsdc(draft.price);
  const stock = parseStock(draft.stock);
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }),
  });
  return (
    <form
      className="add"
      onSubmit={(event) => {
        event.preventDefault();
        if (price && stock !== null && draft.name.trim()) {
          void addItem({ name: draft.name.trim(), price, stock }).then((ok) => ok && setDraft({ name: "", price: "", stock: "" }));
        }
      }}
    >
      <label>
        New item
        <input {...field("name")} maxLength={40} placeholder="Es Kopi Pandan" autoComplete="off" />
      </label>
      <label>
        USDC
        <input {...field("price")} inputMode="decimal" placeholder="2.50" />
      </label>
      <label>
        Stock
        <input {...field("stock")} inputMode="numeric" placeholder="20" />
      </label>
      <button type="submit" disabled={!!busy || !price || stock === null || !draft.name.trim()}>
        Add
      </button>
    </form>
  );
}

function Share({ shopId }: { shopId: number }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/play?shop=${shopId}`;
  return (
    <div className="share">
      <h2>Your link into the city</h2>
      <a href={link} target="_blank" rel="noreferrer">
        {link.replace(/^https?:\/\//, "")}
      </a>
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard.writeText(link).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

const { refresh } = useMerchant.getState();

export default function Merchant() {
  const { shopId, shop, menu, orders, earned, busy, error, notice, dismiss, setOpen } = useMerchant();
  const [online, setOnline] = useState(true);
  usePolling(refresh, 4000, setOnline);
  const waiting = openOrders(orders);
  const past = pastOrders(orders);

  return (
    <main className="merchant">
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

          <section className="rail" aria-labelledby="rail-title">
            <h2 id="rail-title">{waiting.length === 0 ? "No orders waiting" : `${waiting.length} on the rail`}</h2>
            {waiting.length === 0 ? (
              <p>New orders hang here a few seconds after the buyer pays.</p>
            ) : (
              <ol>
                {waiting.map((order) => (
                  <RailTicket key={order.number} order={order} />
                ))}
              </ol>
            )}
          </section>

          <div className="back">
            <section aria-labelledby="menu-title">
              <h2 id="menu-title">Menu</h2>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col">USDC</th>
                    <th scope="col">Stock</th>
                    <td />
                  </tr>
                </thead>
                <tbody>
                  {menu.map((item, index) => (
                    <MenuRow key={index} item={item} index={index} />
                  ))}
                </tbody>
              </table>
              <AddItem />
              <p className="fine">Ngalamverse keeps 1% of every sale, out of your price. An order you give back costs you nothing.</p>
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
                        <span>{STEP_NAMES[order.status]}</span>
                        <span>{formatUsdc(order.status === STATUS.Completed || order.status === STATUS.NoShow ? afterFee(order.total) : 0n)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
          {busy && <p className="working" role="status">{busy}…</p>}
        </>
      )}
    </main>
  );
}
