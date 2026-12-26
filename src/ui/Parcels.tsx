// What was ordered in the clothes shop, from paid to received.
import { useState } from "react";
import { formatUsdc } from "../chain/money.ts";
import { txUrl } from "../chain/network.ts";
import { isDone, PARCEL, type Parcel, type ParcelStatus } from "../chain/toko.ts";
import { isDemoToko, type ParcelTicket, useToko } from "../shop/toko.ts";
import { duration, orderName } from "./Ticket.tsx";
import { useNow } from "./useNow.ts";

export const PARCEL_NAMES: Record<ParcelStatus, string> = {
  [PARCEL.Placed]: "Paid, waiting to be packed",
  [PARCEL.Packed]: "Packed, waiting to be sent",
  [PARCEL.Shipped]: "On its way to you",
  [PARCEL.Disputed]: "Payout stopped",
  [PARCEL.Received]: "Received",
  [PARCEL.Returned]: "Money given back",
  [PARCEL.Refunded]: "Money returned",
  [PARCEL.Settled]: "Closed after two weeks",
};
const ENDING: Partial<Record<ParcelStatus, string>> = {
  [PARCEL.Received]: "Wear it well. The seller has been paid.",
  [PARCEL.Returned]: "The seller gave the full amount back to your wallet.",
  [PARCEL.Refunded]: "The full amount is back in your wallet.",
  [PARCEL.Settled]: "Nobody objected within two weeks, so the seller was paid.",
};
export const timeLeft = (seconds: number) => (seconds > 2 * 86_400 ? `${Math.round(seconds / 86_400)} days` : duration(seconds));

/** The sealed address, for handing over to the seller. */
function Slip({ slip }: { slip: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <div className="code">
      <span>Address slip</span>
      <code className="sealed">{slip}</code>
      <button type="button" onClick={() => void navigator.clipboard.writeText(slip).then(() => setCopied(true), () => setCopied(false))}>
        {copied ? "Copied" : "Copy the slip"}
      </button>
      <small>
        {copied === false
          ? "This browser does not allow copying here. Select the text above instead."
          : isDemoToko
            ? "In a real shop you would send this to the seller by chat. Only they can open it. The demo seller is a script and does not need it."
            : "Send this to the seller by chat. Only they can open it, and without it they do not know where to send your parcel."}
      </small>
    </div>
  );
}

function Card({ ticket, parcel }: { ticket: ParcelTicket; parcel: Parcel }) {
  const { products, busy, receive, cancel, refund, dispute, forget } = useToko();
  const now = useNow();
  const [sure, setSure] = useState(false);
  const { status, number } = parcel;
  const left = Number(parcel.deadline) - now;
  const late = left <= 0 && (status === PARCEL.Placed || status === PARCEL.Packed);
  const idle = !!busy;
  return (
    <li className="ticket">
      <header>
        <h2>{orderName(number)}</h2>
        <p role="status">{PARCEL_NAMES[status]}</p>
      </header>
      {status <= PARCEL.Shipped && (
        <ol className="steps" aria-label="Progress">
          {["Paid", "Packed", "Sent", "Received"].map((name, step) => (
            <li key={name} data-done={step <= status || undefined} aria-current={step === status ? "step" : undefined}>
              {name}
            </li>
          ))}
        </ol>
      )}
      <ul className="lines">
        {parcel.lines.map((line) => {
          const product = products[line.product];
          return (
            <li key={`${line.product} ${line.colour} ${line.size}`}>
              <span>
                {line.qty} × {product ? `${product.name}, ${product.colours[line.colour]?.name}, ${product.sizes[line.size]?.name}` : "Item"}
              </span>
            </li>
          );
        })}
        <li className="sum">
          <span>Total</span>
          <span>{formatUsdc(parcel.total)} USDC</span>
        </li>
      </ul>
      {parcel.tracking && (
        <p className="tracking">
          Tracking: <b>{parcel.tracking}</b>
        </p>
      )}
      {(status === PARCEL.Placed || status === PARCEL.Packed) && !late && <Slip slip={ticket.slip} />}
      {ENDING[status] && <p className="ending">{ENDING[status]}</p>}
      {late && <p>The seller missed the deadline. You can take your money back.</p>}
      {status === PARCEL.Disputed && <p>The contract keeps the money until you accept the parcel or the seller gives it back. Talk to the seller first.</p>}
      {!isDone(status) && status !== PARCEL.Disputed && !late && (
        <p className="fine">
          {status === PARCEL.Shipped
            ? left > 0
              ? `Confirm or object within ${timeLeft(left)}. After that the seller can collect the money.`
              : "The two weeks are over, so the seller can collect the money now."
            : `If the seller does nothing, you can take a refund in ${timeLeft(left)}.`}
        </p>
      )}
      <div className="actions">
        {(status === PARCEL.Shipped || status === PARCEL.Disputed) && (
          <button type="button" className="main" disabled={idle} onClick={() => void receive(number)}>
            {busy === "receiving" ? "Confirming…" : status === PARCEL.Disputed ? "Solved, pay the seller" : "It arrived, pay the seller"}
          </button>
        )}
        {status === PARCEL.Shipped &&
          left > 0 &&
          (sure ? (
            <button type="button" disabled={idle} onClick={() => void dispute(number)}>
              {busy === "disputing" ? "Stopping…" : "Yes, stop the payout"}
            </button>
          ) : (
            <button type="button" disabled={idle} onClick={() => setSure(true)}>
              Something is wrong with it
            </button>
          ))}
        {late && (
          <button type="button" className="main" disabled={idle} onClick={() => void refund(number)}>
            {busy === "refunding" ? "Refunding…" : "Take my money back"}
          </button>
        )}
        {status === PARCEL.Placed && !late && (
          <button type="button" disabled={idle} onClick={() => void cancel(number)}>
            {busy === "cancelling" ? "Cancelling…" : "Cancel and get everything back"}
          </button>
        )}
        {isDone(status) && (
          <button type="button" onClick={() => forget(ticket)}>
            Put this one away
          </button>
        )}
      </div>
      {ticket.receipts.length > 0 && (
        <ul className="proof">
          {ticket.receipts.map(({ label, hash }) => (
            <li key={hash}>
              <a href={txUrl(hash)} target="_blank" rel="noreferrer">
                {label}
              </a>{" "}
              <code>{hash.slice(0, 8)}</code>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function Parcels() {
  const tickets = useToko((s) => s.tickets);
  const parcels = useToko((s) => s.parcels);
  if (tickets.length === 0) return <p>Nothing on its way. What you buy here shows up on this page, from paid to received.</p>;
  return (
    <ul className="parcels">
      {tickets.map((ticket) => {
        const parcel = ticket.number === null ? undefined : parcels[ticket.number];
        return parcel ? (
          <Card key={ticket.slip} ticket={ticket} parcel={parcel} />
        ) : (
          <li key={ticket.slip} className="ticket">
            <header>
              <h2>Checking your payment</h2>
            </header>
            <p>It was sent, but the reply has not arrived. This settles within two minutes, and you cannot be charged twice.</p>
          </li>
        );
      })}
    </ul>
  );
}
