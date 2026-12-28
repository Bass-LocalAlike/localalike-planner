import { PartnerError } from "./model";

// Where a token may be used from: anywhere, listed IP addresses or ranges, or the servers behind listed domains.
// One token has one kind of list. It is stored as text, one entry a line; an empty text means anywhere.

export const MOST_ALLOWED = 20;
export type AllowKind = "any" | "ip" | "domain";
const DOMAIN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** An address as its family and bits, so that a range is a plain prefix. Null when it is not an address. */
export function bitsOf(address: string): string | null {
  let text = address.trim().toLowerCase().split("%")[0];
  const mapped = /^::(?:ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (mapped) text = mapped[1];
  if (!text.includes(":")) {
    const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text)?.slice(1).map(Number);
    return parts && parts.every((part) => part <= 255) ? "4:" + parts.map((part) => part.toString(2).padStart(8, "0")).join("") : null;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [], right = halves[1] ? halves[1].split(":") : [];
  const groups = halves.length === 1 ? left : [...left, ...Array(8 - left.length - right.length > 0 ? 8 - left.length - right.length : 0).fill("0"), ...right];
  if (groups.length !== 8 || !groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
  return "6:" + groups.map((group) => parseInt(group, 16).toString(2).padStart(16, "0")).join("");
}
/** The prefix an entry stands for: one address, or a range such as 203.0.113.0/24. A range wider than /8 (IPv6: /32) is refused. */
function rangeOf(entry: string): string | null {
  const [address, size, more] = entry.split("/"), bits = bitsOf(address || "");
  if (!bits || more !== undefined) return null;
  if (size === undefined) return bits;
  const length = bits.length - 2, wanted = /^\d{1,3}$/.test(size) ? Number(size) : -1;
  return wanted >= (length === 32 ? 8 : 32) && wanted <= length ? bits.slice(0, 2 + wanted) : null;
}
export const allowList = (allow: string) => allow.split("\n").filter(Boolean);
export const allowKind = (allow: string): AllowKind => (!allow ? "any" : DOMAIN.test(allowList(allow)[0]) ? "domain" : "ip");

/** What the partner typed, checked and tidied into the stored text. */
export function allowText(kind: unknown, value: unknown): string {
  if (kind !== "ip" && kind !== "domain") return "";
  const entries = [...new Set((typeof value === "string" ? value : "").toLowerCase().split(/[\s,;]+/).map((entry) => (kind === "domain" ? entry.replace(/^[a-z]+:\/\//, "").replace(/[/:?#].*$/, "").replace(/\.$/, "") : entry)).filter(Boolean))];
  if (!entries.length) throw new PartnerError("BAD_REQUEST", kind === "ip" ? "Enter at least one IP address." : "Enter at least one domain.");
  if (entries.length > MOST_ALLOWED) throw new PartnerError("BAD_REQUEST", `A token can list ${MOST_ALLOWED} addresses at most.`);
  for (const entry of entries) {
    if (entry.length > 253 || (kind === "ip" ? !rangeOf(entry) : !DOMAIN.test(entry))) throw new PartnerError("BAD_REQUEST", kind === "ip" ? `"${entry.slice(0, 60)}" is not an IP address or range.` : `"${entry.slice(0, 60)}" is not a domain.`);
  }
  return entries.join("\n");
}

// A domain stands for the addresses its DNS records name right now. They are asked from Cloudflare's public resolver
// and kept for five minutes; a failed lookup is not kept, and lets nobody in.
const KEEP_MS = 300_000, known = new Map<string, { at: number; list: string[] }>();
async function addressesOf(domain: string): Promise<string[]> {
  const kept = known.get(domain), at = Date.now();
  if (kept && at - kept.at < KEEP_MS) return kept.list;
  try {
    const answers = await Promise.all(["A", "AAAA"].map(async (type) => {
      const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error("lookup failed");
      const data = (await response.json()) as { Answer?: { type: number; data: string }[] };
      return (data.Answer || []).filter((answer) => answer.type === 1 || answer.type === 28).map((answer) => bitsOf(answer.data)).filter((bits): bits is string => !!bits);
    }));
    const list = answers.flat();
    if (known.size > 500) known.clear();
    known.set(domain, { at, list });
    return list;
  } catch {
    return kept?.list || [];
  }
}
/** May a request from this address use a token with this list? Without an address to check, a limited token is refused. */
export async function permitted(allow: string, address: string | null): Promise<boolean> {
  if (!allow) return true;
  const from = address ? bitsOf(address) : null;
  if (!from) return false;
  if (allowKind(allow) === "ip") return allowList(allow).some((entry) => { const range = rangeOf(entry); return !!range && from.startsWith(range); });
  for (const domain of allowList(allow)) if ((await addressesOf(domain)).includes(from)) return true;
  return false;
}
