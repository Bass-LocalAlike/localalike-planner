/**
 * The part of a visitor's address that rate limits count. An IPv6 customer gets a whole /64 network and can use a new
 * address of it for every request, so only the network counts; an IPv4 address counts as it is.
 */
export function visitorNetwork(address: string): string {
  const text = address.trim().toLowerCase().split("%")[0];
  if (!text.includes(":")) return text;
  const mapped = /^::(?:ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (mapped) return mapped[1];
  const [head, tail] = text.split("::"), left = head ? head.split(":") : [], right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "") || "0").join(":") + "::/64";
}
