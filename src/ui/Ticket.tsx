import { isFinal, STATUS, type Status } from "../chain/kedai.ts";
import { formatUsdc } from "../chain/money.ts";
import { txUrl } from "../chain/network.ts";
import { formatPickupCode } from "../chain/pickup-code.ts";
import { useShop } from "../shop/store.ts";
import { useNow } from "./useNow.ts";

export const STEP_NAMES: Record<Status, string> = {
  [STATUS.Placed]: "Paid, waiting for the barista",
  [STATUS.Accepted]: "Being made",
  [STATUS.Ready]: "Ready at the counter",
  [STATUS.Completed]: "Picked up",
  [STATUS.Rejected]: "Declined, money returned",
  [STATUS.Refunded]: "Money returned",
  [STATUS.NoShow]: "Not collected in time",
};
const PATH = [STATUS.Placed, STATUS.Accepted, STATUS.Ready, STATUS.Completed] as const;
const ENDING: Partial<Record<Status, string>> = {
  [STATUS.Completed]: "Enjoy. The shop has been paid.",
  [STATUS.Rejected]: "The shop could not make this. The full amount is back in your wallet.",
  [STATUS.Refunded]: "The full amount is back in your wallet.",
  [STATUS.NoShow]: "The pickup time ran out, so the shop was paid.",
};

export function duration(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  if (minutes > 90) return `${Math.round(minutes / 60)} hours`;
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

/** The contract counts from zero. People count from one. */
export const orderName = (number: number) => `Order ${number + 1}`;

/** The receipt for the order in progress. */
export function Ticket() {
  const { order, ticket, menu, busy, confirm, cancel, refund, finish } = useShop();
  const now = useNow();
  if (!order || !ticket) {
    return (
      <div className="ticket">
        <h2>Checking your payment</h2>
        <p>It was sent, but the reply has not arrived. This settles within two minutes, and you cannot be charged twice.</p>
      </div>
    );
  }

  const { status } = order;
  const left = Number(order.deadline) - now;
  const late = left <= 0 && (status === STATUS.Placed || status === STATUS.Accepted);
  const unanswered = status === STATUS.Placed && now - Number(order.placed_at) > 45;

  return (
    <div className="ticket">
      <header>
        <h2>{orderName(order.number)}</h2>
        <p role="status">{STEP_NAMES[status]}</p>
      </header>

      {!isFinal(status) && (
        <ol className="steps" aria-label="Progress">
          {PATH.map((step) => (
            <li key={step} data-done={step <= status || undefined} aria-current={step === status ? "step" : undefined}>
              {["Paid", "Making", "Ready", "Picked up"][step]}
            </li>
          ))}
        </ol>
      )}

      <ul className="lines">
        {order.lines.map(({ item, qty }) => (
          <li key={item}>
            <span>
              {qty} × {menu[item]?.name ?? "Item"}
            </span>
          </li>
        ))}
        <li className="sum">
          <span>Total</span>
          <span>{formatUsdc(order.total)} USDC</span>
        </li>
      </ul>

      {!isFinal(status) && (
        <div className="code">
          <span>Pickup code</span>
          <strong>{formatPickupCode(ticket.code)}</strong>
          <small>
            Show it only when you get your order. It releases the payment to the shop.
          </small>
        </div>
      )}

      {ENDING[status] && <p className="ending">{ENDING[status]}</p>}
      {late && <p>The shop missed its deadline. You can take your money back.</p>}
      {!late && unanswered && <p>Nobody has answered yet. Wait a little longer, or cancel and get everything back.</p>}
      {!isFinal(status) && !late && (
        <p className="fine">
          {status === STATUS.Ready ? "Collect within " : "If nothing happens, you can take a refund in "}
          {duration(left)}.
        </p>
      )}

      <div className="actions">
        {status === STATUS.Ready && (
          <button type="button" className="main" disabled={!!busy} onClick={() => void confirm()}>
            {busy === "confirming" ? "Confirming…" : "I have my coffee"}
          </button>
        )}
        {late && (
          <button type="button" className="main" disabled={!!busy} onClick={() => void refund()}>
            {busy === "refunding" ? "Refunding…" : "Take my money back"}
          </button>
        )}
        {status === STATUS.Placed && !late && (
          <button type="button" disabled={!!busy} onClick={() => void cancel()}>
            {busy === "cancelling" ? "Cancelling…" : "Cancel order"}
          </button>
        )}
        {isFinal(status) && (
          <button type="button" className="main" onClick={finish}>
            Order something else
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
    </div>
  );
}
