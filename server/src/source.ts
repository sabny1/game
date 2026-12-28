/** Whom a connection counts for: an IPv4 address, or the network of an IPv6 one, which is what one home gets. Null on this computer. */
export function sourceOf(ip: string | null): string | null {
  if (!ip || ip === "::1" || ip.startsWith("127.")) return null;
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const all = tail === undefined ? front : [...front, ...Array<string>(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back];
  return all.slice(0, 4).map((part) => parseInt(part, 16).toString(16)).join(":");
}
/** The larger network that an IPv6 source from above belongs to. An IPv4 address stands for itself. */
export const netOf = (source: string) => (source.includes(":") ? source.split(":").slice(0, 3).join(":") : source);
