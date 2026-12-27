/** Stellar assets have seven decimals. Amounts stay bigint everywhere. */
const UNIT = 10_000_000n;

/** Our share of a paid order in hundredths of a percent, as in contracts/kas. */
export const FEE_BPS = 100n;
/** What the seller gets of it. The contract rounds the fee down. */
export const afterFee = (total: bigint) => total - (total * FEE_BPS) / 10_000n;

/** 42500000n -> "4.25". Always two decimals, more only when they matter. */
export function formatUsdc(amount: bigint): string {
  const sign = amount < 0n ? "-" : "";
  const abs = amount < 0n ? -amount : amount;
  const fraction = (abs % UNIT).toString().padStart(7, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${sign}${abs / UNIT}.${fraction}`;
}

/** "4.25" -> 42500000n. Returns null for anything that is not a plain amount. */
export function parseUsdc(text: string): bigint | null {
  const match = /^(\d{1,9})(?:[.,](\d{1,7}))?$/.exec(text.trim());
  if (!match) return null;
  return BigInt(match[1]!) * UNIT + BigInt((match[2] ?? "").padEnd(7, "0"));
}
