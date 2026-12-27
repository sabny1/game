// The phone as a phone: the player's own number, contacts, messages, and calls.
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { signOut, useAccount } from "../account/account.ts";
import { hangUp, mute, pickUp, ringUp, useCall } from "../online/call.ts";
import { showNumber } from "../online/number.ts";
import { useOpen } from "../online/open.ts";
import { block, callerName, contactOf, inTown, lookUp, readChat, removeContact, saveContact, usePhonebook, write } from "../online/phonebook.ts";
import { MOST_TEXT } from "../online/protocol.ts";
import { switchPhoneOn, tell, useOnline } from "../online/town.ts";

/** Keys that are typed here do not drive the car. */
const quietKeys = { onKeyDown: (event: { key: string; stopPropagation(): void }) => event.key !== "Escape" && event.stopPropagation(), onKeyUp: (event: { stopPropagation(): void }) => event.stopPropagation() };

export function openChat(who: string) {
  readChat(who);
  useOpen.setState({ phone: "chat", chat: who });
}

/** What is missing before the phone works, or null. */
function useTrouble(): ReactNode {
  const guest = useAccount((s) => s.kind === "guest");
  const line = useOnline((s) => s.line);
  const phone = useOnline((s) => s.phone);
  if (guest)
    return (
      <div className="empty">
        <p>A phone number belongs to a wallet. Sign in with Google or a Stellar wallet to get yours.</p>
        <button type="button" className="go" onClick={() => void signOut()}>Sign in</button>
      </div>
    );
  if (line !== "on") return <p className="empty">No signal: the town cannot be reached right now.</p>;
  if (phone === "asking") return <p className="empty">Your wallet is switching the number on…</p>;
  if (phone === "off")
    return (
      <div className="empty">
        <p>Your number is off. Your wallet signs once to show that it is yours. Nothing is sent to the network and nothing is paid.</p>
        <button type="button" className="go" onClick={() => void switchPhoneOn(true)}>Switch on</button>
      </div>
    );
  return null;
}

export function Contacts() {
  const address = useAccount((s) => s.address);
  const trouble = useTrouble();
  const { contacts } = usePhonebook();
  useOnline((s) => s.people);
  const [typed, setTyped] = useState("");
  const [name, setName] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  if (trouble) return trouble;
  const copy = () => void navigator.clipboard?.writeText(address!).then(() => tell("Your address is copied. Friends can add you with it."), () => {});
  const add = (event: FormEvent) => {
    event.preventDefault();
    const who = lookUp(typed);
    if (!who) return setWrong(/^\D*(\d\D*){8}$/.test(typed) ? "Nobody with that number is in town now. Their wallet address works any time." : "Type a number with 8 digits, or a wallet address that starts with G.");
    if (who === address) return setWrong("That is your own number.");
    saveContact(who, name);
    setTyped("");
    setName("");
    setWrong(null);
  };
  return (
    <>
      <div className="number">
        <span>Your number</span>
        <b>{showNumber(address!)}</b>
        <button type="button" className="quiet" onClick={copy}>Copy address</button>
      </div>
      {contacts.length === 0 ? (
        <p className="empty">No contacts yet. Add a friend below, or tap Chat beside somebody under People.</p>
      ) : (
        <ul>
          {contacts.map(({ who, name: called }) => (
            <li key={who}>
              <div>
                <b>{called}</b>
                <span>{inTown(who) ? <em>In town</em> : showNumber(who)}</span>
              </div>
              <button type="button" className="quiet" onClick={() => openChat(who)}>Chat</button>
              <button type="button" className="go" disabled={!inTown(who)} onClick={() => void ringUp(who)}>Call</button>
            </li>
          ))}
        </ul>
      )}
      <form className="add" onSubmit={add} {...quietKeys}>
        <label>Number or wallet address<input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} maxLength={60} /></label>
        <label>Name, if you like<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={24} /></label>
        {wrong && <p className="state" data-bad role="alert">{wrong}</p>}
        <button type="submit" className="go wide" disabled={!typed.trim()}>Add contact</button>
      </form>
      <p className="small">Your number is made from the public address of your wallet. Calls run straight between the two devices, so each can see the other's internet address.</p>
    </>
  );
}

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export function Messages() {
  const { chats } = usePhonebook();
  const trouble = useTrouble();
  if (trouble && !chats.length) return trouble;
  return chats.length === 0 ? (
    <p className="empty">No messages yet. Open Phone or People and tap Chat.</p>
  ) : (
    <ul className="chats">
      {chats.map(({ who, said, unread }) => {
        const last = said.at(-1);
        return (
          <li key={who}>
            <button type="button" onClick={() => openChat(who)}>
              <b>{callerName(who)}</b>
              <span>{last ? `${last.mine ? "You: " : ""}${last.text}` : ""}</span>
              {unread > 0 && <i>{unread}</i>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function Chat() {
  const who = useOpen((s) => s.chat);
  const { chats, contacts, blocked } = usePhonebook();
  const trouble = useTrouble();
  useOnline((s) => s.people);
  const [typed, setTyped] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const said = chats.find((c) => c.who === who)?.said ?? [];
  useEffect(() => {
    // Newer browsers return a promise here, which an effect must not.
    end.current?.scrollIntoView({ block: "end" });
  }, [said.length, who]);
  if (!who) return null;
  const here = Boolean(inTown(who));
  const known = contacts.some((c) => c.who === who);
  const stopped = blocked.includes(who);
  const post = (event: FormEvent) => {
    event.preventDefault();
    if (write(who, typed)) setTyped("");
  };
  return (
    <div className="chat">
      <div className="who">
        <div>
          <b>{callerName(who)}</b>
          <span>{stopped ? "Blocked" : here ? "In town" : "Not in town"}, {showNumber(who)}</span>
        </div>
        <button type="button" className="go" disabled={!here || stopped} onClick={() => void ringUp(who)}>Call</button>
      </div>
      <div className="ways">
        <button type="button" onClick={() => (known ? removeContact(who) : saveContact(who, contactOf(who)?.name ?? ""))}>{known ? "Remove contact" : "Save contact"}</button>
        <button type="button" onClick={() => block(who, !stopped)}>{stopped ? "Unblock" : "Block"}</button>
      </div>
      <div className="said">
        {said.length === 0 && <p className="small">Messages arrive while both of you are in town. They pass through the town's server, which does not keep them, and stay in this browser.</p>}
        {said.map(({ mine, text, at, state }, i) => (
          <p key={`${at}-${i}`} data-mine={mine || undefined}>
            {text}
            <small>{state === "lost" ? "Not delivered" : state === "sending" ? "Sending" : clock(at)}</small>
          </p>
        ))}
        <div ref={end} />
      </div>
      {trouble ?? (stopped ? null : (
        <form onSubmit={post} {...quietKeys}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={MOST_TEXT} aria-label="Message" placeholder={here ? "Message" : "They are not in town"} disabled={!here} autoComplete="off" enterKeyHint="send" />
          <button type="submit" className="go" disabled={!here || !typed.trim()}>Send</button>
        </form>
      ))}
    </div>
  );
}

const STATES = { calling: "Calling…", ringing: "is calling you", joining: "Connecting…", talking: "" } as const;
/** Over everything while the phone rings or somebody talks. */
export function CallCard() {
  const call = useCall((s) => s.call);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!call) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [call]);
  if (!call) return null;
  const seconds = Math.max(0, Math.floor((Date.now() - call.since) / 1000));
  return (
    <section className="call" role={call.state === "ringing" ? "alertdialog" : "status"} aria-label="Phone call">
      <p>
        <b>{callerName(call.who)}</b> {call.state === "talking" ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : STATES[call.state]}
      </p>
      <div>
        {call.state === "ringing" && <button type="button" className="go" onClick={() => void pickUp()}>Answer</button>}
        {call.state === "talking" && <button type="button" onClick={() => mute(!call.muted)}>{call.muted ? "Unmute" : "Mute"}</button>}
        <button type="button" className="end" onClick={hangUp}>{call.state === "ringing" ? "Decline" : "Hang up"}</button>
      </div>
    </section>
  );
}
