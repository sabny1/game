// Contacts and messages of the phone. They are kept in this browser, for each account by itself.
// The server passes a message on and forgets it, so it only arrives while the other one is in town.
import { create } from "zustand";
import { useAccount } from "../account/account.ts";
import { live } from "../game/world.ts";
import { nameOf } from "./names.ts";
import { bytesOf, numberOf, showNumber } from "./number.ts";
import { useOpen } from "./open.ts";
import { cleanText } from "./protocol.ts";
import { ears, sendText, tell, useOnline } from "./town.ts";

export interface Contact { who: string; name: string }
export interface Said { mine: boolean; text: string; at: number; state?: "sending" | "lost" }
export interface Chat { who: string; name: string; said: Said[]; unread: number }
interface Book { contacts: Contact[]; chats: Chat[]; blocked: string[] }
const EMPTY: Book = { contacts: [], chats: [], blocked: [] };
const [MOST_CONTACTS, MOST_CHATS, MOST_SAID, MOST_NAME] = [200, 40, 60, 24];

export const usePhonebook = create<Book>(() => EMPTY);
const isAddress = (v: unknown): v is string => typeof v === "string" && /^G[A-Z2-7]{55}$/.test(v);
export const tidyName = (name: string) => cleanText(name)?.slice(0, MOST_NAME) ?? "";

/** Reads what was stored, and leaves out whatever makes no sense. */
export function parseBook(text: string | null): Book {
  try {
    const data = (JSON.parse(text ?? "null") ?? {}) as { contacts?: unknown; chats?: unknown; blocked?: unknown };
    const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
    const named = (v: Record<string, unknown> | null): v is Record<string, unknown> & Contact => isAddress(v?.["who"]) && typeof v?.["name"] === "string";
    return {
      contacts: list(data.contacts).filter(named).map(({ who, name }) => ({ who, name: tidyName(name) })).slice(0, MOST_CONTACTS),
      chats: list(data.chats).filter(named).slice(0, MOST_CHATS).map((chat) => ({
        who: chat.who, name: tidyName(chat.name), unread: Number.isInteger(chat["unread"]) ? Math.max(0, chat["unread"] as number) : 0,
        said: list(chat["said"]).flatMap(({ mine, text, at, state }): Said[] => {
          const words = cleanText(text);
          // What was still on its way when the page closed did not get there.
          return words && typeof at === "number" ? [{ mine: mine === true, text: words, at, ...(state !== undefined && { state: "lost" as const }) }] : [];
        }).slice(-MOST_SAID),
      })),
      blocked: (Array.isArray(data.blocked) ? data.blocked : []).filter(isAddress),
    };
  } catch {
    return EMPTY;
  }
}
let owner: string | null = null;
const slot = () => `ngalamverse.phonebook.${owner}`;
/** Opens the book of whoever plays now. Guests have none. */
export function openBook() {
  const { address, kind } = useAccount.getState();
  const next = kind && kind !== "guest" ? address : null;
  if (next === owner) return;
  owner = next;
  let text: string | null = null;
  try {
    text = owner && localStorage.getItem(slot());
  } catch {
    // Private windows may refuse.
  }
  usePhonebook.setState(parseBook(text), true);
}
function change(next: Partial<Book>) {
  usePhonebook.setState(next);
  if (!owner) return;
  try {
    localStorage.setItem(slot(), JSON.stringify(usePhonebook.getState()));
  } catch {
    // Full or refused; it still holds for this visit.
  }
}

// ---- People ----

export const contactOf = (who: string) => usePhonebook.getState().contacts.find((c) => c.who === who);
/** Whoever has this address and their phone on, right now. */
export const inTown = (who: string) => Object.values(useOnline.getState().people).find((p) => p.phone === who);
/** Their name in the contacts, else the one in town, else the number. */
export function callerName(who: string): string {
  const [contact, person] = [contactOf(who), inTown(who)];
  return contact?.name || (person ? nameOf(person.name) : (usePhonebook.getState().chats.find((c) => c.who === who)?.name ?? showNumber(who)));
}
/** From what somebody typed: an address, or the number of somebody who is in town. */
export function lookUp(typed: string, people = Object.values(useOnline.getState().people)): string | null {
  const text: string = typed.trim().toUpperCase();
  if (/^G[A-Z2-7]{55}$/.test(text)) return bytesOf(text, "G") && text;
  const digits = text.replace(/\D/g, "");
  return digits.length === 8 ? (people.find((p) => p.phone && numberOf(p.phone) === digits)?.phone ?? contactByNumber(digits)) : null;
}
const contactByNumber = (digits: string) => usePhonebook.getState().contacts.find((c) => numberOf(c.who) === digits)?.who ?? null;
export function saveContact(who: string, name: string) {
  const { contacts } = usePhonebook.getState();
  const contact = { who, name: tidyName(name) || callerName(who) };
  change({ contacts: [...contacts.filter((c) => c.who !== who), contact].sort((a, b) => a.name.localeCompare(b.name)).slice(0, MOST_CONTACTS) });
}
export const removeContact = (who: string) => change({ contacts: usePhonebook.getState().contacts.filter((c) => c.who !== who) });
export const isBlocked = (who: string) => usePhonebook.getState().blocked.includes(who);
export function block(who: string, on: boolean) {
  const rest = usePhonebook.getState().blocked.filter((b) => b !== who);
  change({ blocked: on ? [...rest, who] : rest });
}

// ---- Messages ----

function withChat(who: string, update: (chat: Chat) => Chat) {
  const { chats } = usePhonebook.getState();
  const chat = chats.find((c) => c.who === who) ?? { who, name: callerName(who), said: [], unread: 0 };
  // The latest on top.
  change({ chats: [update(chat), ...chats.filter((c) => c.who !== who)].slice(0, MOST_CHATS) });
}
const edit = (who: string, update: (chat: Chat) => Chat) => change({ chats: usePhonebook.getState().chats.map((c) => (c.who === who ? update(c) : c)) });
const reads = (who: string) => useOpen.getState().phone === "chat" && useOpen.getState().chat === who;
export const readChat = (who: string) => usePhonebook.getState().chats.some((c) => c.who === who && c.unread) && edit(who, (chat) => ({ ...chat, unread: 0 }));

let ref = 0;
const underway = new Map<number, { who: string; at: number }>();
export function write(who: string, typed: string): boolean {
  const text = cleanText(typed);
  if (!text) return false;
  const at = Date.now();
  withChat(who, (chat) => ({ ...chat, name: callerName(who), said: [...chat.said, { mine: true, text, at, state: "sending" as const }].slice(-MOST_SAID) }));
  underway.set(++ref, { who, at });
  if (!sendText(who, ref, text)) arrived(ref, false);
  return true;
}
function arrived(number: number, ok: boolean) {
  const words = underway.get(number);
  if (!words) return;
  underway.delete(number);
  edit(words.who, (chat) => ({ ...chat, said: chat.said.map((s) => (s.mine && s.at === words.at ? { mine: true, text: s.text, at: s.at, ...(!ok && { state: "lost" as const }) } : s)) }));
}
ears.sent = arrived;
ears.text = (from, name, typed) => {
  const text = cleanText(typed);
  if (!text || !isAddress(from) || isBlocked(from) || !owner) return;
  const seen = reads(from);
  withChat(from, (chat) => ({ ...chat, name: contactOf(from)?.name || nameOf(name), unread: seen ? 0 : chat.unread + 1, said: [...chat.said, { mine: false, text, at: Date.now() }].slice(-MOST_SAID) }));
  if (seen) return;
  tell(`${callerName(from)}: ${text.length > 60 ? `${text.slice(0, 58)}…` : text}`);
  const { x, z } = live.walker;
  live.noises.push({ kind: "bell", x, z });
};
/** For the mark on the phone. */
export const useUnread = () => usePhonebook((s) => s.chats.reduce((sum, c) => sum + c.unread, 0));
