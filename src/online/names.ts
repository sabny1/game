// Everybody's name in town is a number that stands for two words and two digits, so nobody can
// write anything rude over their head. A house deed on Stellar holds the same number, so these
// lists never change their order: new words go to the end.
const FIRST = ["Kopi", "Senja", "Apel", "Bakso", "Melati", "Rawon", "Hujan", "Angin", "Bintang", "Kabut", "Teratai", "Tugu", "Becak", "Lampu", "Kenanga", "Cilok", "Bromo", "Semeru", "Pelangi", "Jati", "Embun", "Rembulan", "Gerimis", "Merpati"];
const SECOND = ["Malam", "Pagi", "Biru", "Santai", "Kilat", "Manis", "Tenang", "Ngebut", "Jingga", "Sakti", "Hangat", "Lincah", "Ceria", "Perak", "Rindu", "Sejuk", "Berani", "Emas", "Damai", "Gesit", "Merah", "Ramah", "Terang", "Utara"];

export const MOST_NAMES = FIRST.length * SECOND.length * 90;
export const isName = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < MOST_NAMES;
/** 0 is "Kopi Malam 10". */
export function nameOf(n: number): string {
  if (!isName(n)) return "Somebody";
  const words = Math.floor(n / 90);
  return `${FIRST[Math.floor(words / SECOND.length)]} ${SECOND[words % SECOND.length]} ${10 + (n % 90)}`;
}
export const anyName = (chance = Math.random()) => Math.min(MOST_NAMES - 1, Math.floor(chance * MOST_NAMES));

const KEY = "ngalamverse.name";
/** The server reads this file too, and has none. */
const store = (globalThis as { localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void } }).localStorage;
let mine: number | null = null;
/** The same every time in this browser. */
export function myName(): number {
  if (mine !== null) return mine;
  try {
    const saved = store?.getItem(KEY) ?? null;
    if (saved !== null && isName(Number(saved))) return (mine = Number(saved));
    mine = anyName();
    store?.setItem(KEY, String(mine));
  } catch {
    // Private windows may refuse; it still holds for this visit.
    mine ??= anyName();
  }
  return mine;
}
export function rename(): number {
  mine = anyName();
  try {
    store?.setItem(KEY, String(mine));
  } catch {
    // As above.
  }
  return mine;
}
