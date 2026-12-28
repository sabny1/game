import { useEffect, useRef } from "react";
import { formatUsdc } from "../chain/money.ts";
import { leaveCounter } from "../game/world.ts";
import { cartTotal, isDemoShop, SHOP_ID, useShop } from "../shop/store.ts";
import { FromLink } from "./FromLink.tsx";
import { Wallet } from "./Hud.tsx";
import { Ticket } from "./Ticket.tsx";

function Menu() {
  const { shop, menu, cart, balance, busy, setQuantity, pay, topUp } = useShop();
  if (!shop) return <p className="fine">Reading the menu from Stellar…</p>;
  const total = cartTotal(cart, menu);
  const short = balance !== null && total > balance;

  return (
    <>
      {!shop.open && <p className="closed">Closed right now. The menu is here to look at.</p>}
      <ul className="menu">
        {menu.map((item, index) => {
          const quantity = cart[index] ?? 0;
          const out = item.stock === 0;
          return (
            <li key={index} data-out={out || undefined}>
              <div>
                <strong>{item.name}</strong>
                <span className="price">{formatUsdc(item.price)}</span>
                <small>{out ? "Sold out" : `${item.stock} left`}</small>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  aria-label={`One less ${item.name}`}
                  disabled={quantity === 0 || !!busy}
                  onClick={() => setQuantity(index, quantity - 1)}
                >
                  −
                </button>
                <output aria-label={`${item.name} in your order`}>{quantity}</output>
                <button
                  type="button"
                  aria-label={`One more ${item.name}`}
                  disabled={quantity >= Math.min(20, item.stock) || !shop.open || !!busy}
                  onClick={() => setQuantity(index, quantity + 1)}
                >
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {short ? (
        <button type="button" className="main" disabled={!!busy} onClick={() => void topUp()}>
          {busy === "wallet" ? "Getting test USDC…" : "Not enough. Get 20 more test USDC"}
        </button>
      ) : (
        <button
          type="button"
          className="main"
          disabled={total === 0n || balance === null || !!busy || !shop.open}
          onClick={() => void pay()}
        >
          {busy === "paying"
            ? "Paying…"
            : total === 0n
              ? "Pick something first"
              : balance === null
                ? "Filling your test wallet…"
                : `Pay ${formatUsdc(total)} USDC`}
        </button>
      )}
      <p className="fine">
        The contract holds your payment until you have your order. This is Stellar testnet: no real money, and no real coffee yet.
        {isDemoShop && " A script plays the barista in this demo shop."}
      </p>
    </>
  );
}

/** What you see while standing at the counter: the menu, or your receipt. */
export function Counter() {
  const name = useShop((s) => s.shop?.name ?? "Kedai");
  const error = useShop((s) => s.error);
  const dismiss = useShop((s) => s.dismissError);
  const hasTicket = useShop((s) => s.ticket !== null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    const leave = (event: KeyboardEvent) => event.key === "Escape" && leaveCounter();
    addEventListener("keydown", leave);
    return () => removeEventListener("keydown", leave);
  }, []);

  return (
    <section className="counter" aria-labelledby="shop-name">
      <header className="board">
        <div>
          <h1 id="shop-name" ref={heading} tabIndex={-1}>
            {name}
          </h1>
          {!isDemoShop && <FromLink shop={SHOP_ID} />}
        </div>
        <button type="button" onClick={leaveCounter}>
          Step away
        </button>
      </header>
      <div className="sheet">
        <Wallet />
        {error && (
          <p className="error" role="alert">
            {error}
            <button type="button" onClick={dismiss} aria-label="Dismiss">
              ×
            </button>
          </p>
        )}
        {hasTicket ? <Ticket /> : <Menu />}
      </div>
    </section>
  );
}
