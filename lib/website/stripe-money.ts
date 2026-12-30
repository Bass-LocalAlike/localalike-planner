// Reads the money side of the Stripe account for the back office: balance, what came in, what went out to the
// bank and which payments each bank transfer carried. Also asks Stripe to send the available balance to the
// company's bank account. Uses fetch only; the caller passes the secret key of the mode it wants to read.
import { StripeError } from "./stripe";

type Json = Record<string, unknown>;
const text = (value: unknown) => typeof value === "string" ? value : "";
const whole = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : 0;
const day = (seconds: unknown) => whole(seconds) ? new Date(whole(seconds) * 1000).toISOString() : "";
const id = (value: unknown) => typeof value === "string" ? value : text((value as Json | null)?.id);

async function stripe(key: string, path: string, init?: { body?: URLSearchParams; idempotency?: string }): Promise<Json> {
  if (!/^(sk|rk)_(test|live)_/.test(key)) throw new StripeError("Add the Stripe secret key for this mode first.", 409);
  let response: Response;
  try {
    response = await fetch("https://api.stripe.com/v1/" + path, {
      method: init?.body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${key}`, ...(init?.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}), ...(init?.idempotency ? { "Idempotency-Key": init.idempotency } : {}) },
      body: init?.body, signal: AbortSignal.timeout(15000),
    });
  } catch { throw new StripeError("Stripe could not be reached. Try again."); }
  const body = await response.json().catch(() => null) as Json | null;
  if (!response.ok || !body) {
    const problem = (body?.error || {}) as Json;
    // Stripe's own sentence says what to do (for example "insufficient funds"); it never contains a key.
    throw new StripeError(response.status === 401 ? "Stripe did not accept the secret key for this mode." : response.status === 403 ? "This Stripe key is not allowed to do that. Use the standard secret key, or give the restricted key this permission." : text(problem.message).slice(0, 300) || "Stripe could not answer. Try again.", response.status === 401 || response.status === 403 ? 409 : 502);
  }
  return body;
}

export type Amount = { amount: number; currency: string };
export type Balance = { available: Amount[]; pending: Amount[] };
const amounts = (list: unknown): Amount[] => (Array.isArray(list) ? list as Json[] : []).map((item) => ({ amount: whole(item.amount), currency: text(item.currency) })).filter((item) => item.currency);
export const toBalance = (body: Json): Balance => ({ available: amounts(body.available), pending: amounts(body.pending) });

export type Payout = { id: string; amount: number; currency: string; status: string; created: string; arrival: string; automatic: boolean; bank: string; failure: string };
export function toPayout(item: Json): Payout {
  const bank = item.destination && typeof item.destination === "object" ? item.destination as Json : null;
  return { id: text(item.id), amount: whole(item.amount), currency: text(item.currency), status: text(item.status), created: day(item.created), arrival: day(item.arrival_date), automatic: item.automatic === true, bank: bank ? [text(bank.bank_name), text(bank.last4) && "ending " + text(bank.last4)].filter(Boolean).join(", ") : "", failure: text(item.failure_message) };
}

/** One line of the account's ledger. `kind` is Stripe's own word: charge, payment, refund, payout, stripe_fee and so on. */
export type Move = { id: string; kind: string; amount: number; fee: number; net: number; currency: string; created: string; available: string; description: string; paymentIntent: string; status: string };
export function toMove(item: Json): Move {
  const source = item.source && typeof item.source === "object" ? item.source as Json : null;
  return { id: text(item.id), kind: text(item.type), amount: whole(item.amount), fee: whole(item.fee), net: whole(item.net), currency: text(item.currency), created: day(item.created), available: day(item.available_on), description: text(item.description).slice(0, 200), paymentIntent: source ? id(source.payment_intent) : "", status: text(item.status) };
}
const list = (body: Json) => Array.isArray(body.data) ? body.data as Json[] : [];

export async function readMoney(key: string): Promise<{ balance: Balance; payouts: Payout[]; moves: Move[]; more: boolean }> {
  const [balance, payouts, moves] = await Promise.all([
    stripe(key, "balance"),
    stripe(key, "payouts?limit=20&expand[]=data.destination"),
    stripe(key, "balance_transactions?limit=40&expand[]=data.source"),
  ]);
  return { balance: toBalance(balance), payouts: list(payouts).map(toPayout), moves: list(moves).map(toMove), more: moves.has_more === true };
}
/** Older ledger lines, after the one given. */
export async function readMoves(key: string, after: string): Promise<{ moves: Move[]; more: boolean }> {
  if (!/^txn_[A-Za-z0-9]{6,80}$/.test(after)) throw new StripeError("Unknown ledger line.", 400);
  const body = await stripe(key, `balance_transactions?limit=40&expand[]=data.source&starting_after=${after}`);
  return { moves: list(body).map(toMove), more: body.has_more === true };
}
/** A ledger line with who paid and how, for the saved sales report (lib/finance/stripe-sales.ts). `at`: seconds, as Stripe counts. */
export type LedgerLine = Move & { at: number; customer: string; email: string; phone: string; method: string };
export function toLedgerLine(item: Json): LedgerLine {
  const source = item.source && typeof item.source === "object" ? item.source as Json : {}, billing = (source.billing_details || {}) as Json, how = (source.payment_method_details || {}) as Json, kind = text(how.type);
  return { ...toMove(item), at: whole(item.created), customer: text(billing.name).slice(0, 160), email: (text(billing.email) || text(source.receipt_email)).slice(0, 200), phone: text(billing.phone).slice(0, 40), method: kind === "promptpay" ? "PromptPay" : kind.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase()) };
}
/** One page of the ledger from `since` on, newest first; `after` goes on from the last line of the page before. */
export async function readLedger(key: string, { since, after }: { since: number; after: string }): Promise<{ lines: LedgerLine[]; more: boolean }> {
  const query = new URLSearchParams({ limit: "100", "expand[]": "data.source" });
  if (since > 0) query.set("created[gte]", String(since));
  if (after) query.set("starting_after", after);
  const body = await stripe(key, "balance_transactions?" + query);
  return { lines: list(body).map(toLedgerLine), more: body.has_more === true };
}
/** What one bank transfer carried. Stripe lists this for its automatic transfers; one ordered by hand lists only itself. */
export async function readPayout(key: string, payout: string): Promise<{ payout: Payout; moves: Move[]; more: boolean }> {
  if (!/^po_[A-Za-z0-9]{6,80}$/.test(payout)) throw new StripeError("Unknown bank transfer.", 400);
  const [one, moves] = await Promise.all([stripe(key, `payouts/${payout}?expand[]=destination`), stripe(key, `balance_transactions?payout=${payout}&limit=100&expand[]=data.source`)]);
  return { payout: toPayout(one), moves: list(moves).map(toMove).filter((move) => move.kind !== "payout"), more: moves.has_more === true };
}

export type PaymentDetail = { method: string; amount: number; fee: number; net: number; currency: string; refunded: number; status: string; paid: string; available: string; receipt: string };
export function toPaymentDetail(intent: Json): PaymentDetail {
  const charge = intent.latest_charge && typeof intent.latest_charge === "object" ? intent.latest_charge as Json : {};
  const how = (charge.payment_method_details || {}) as Json, kind = text(how.type), card = (how.card || {}) as Json;
  const ledger = charge.balance_transaction && typeof charge.balance_transaction === "object" ? charge.balance_transaction as Json : {};
  const receipt = text(charge.receipt_url);
  return {
    method: kind === "card" ? [text(card.brand).replace(/^./, (letter) => letter.toUpperCase()) || "Card", text(card.last4) && "ending " + text(card.last4), text(card.country)].filter(Boolean).join(" ") : kind === "promptpay" ? "PromptPay" : kind.replace(/_/g, " "),
    amount: whole(intent.amount_received) || whole(intent.amount), fee: whole(ledger.fee), net: whole(ledger.net), currency: text(intent.currency), refunded: whole(charge.amount_refunded), status: text(intent.status),
    paid: day(charge.created), available: day(ledger.available_on), receipt: /^https:\/\/[a-z.]*stripe\.com\//.test(receipt) ? receipt : "",
  };
}
export async function readPayment(key: string, intent: string): Promise<PaymentDetail> {
  if (!/^pi_[A-Za-z0-9_]{6,120}$/.test(intent)) throw new StripeError("This booking has no Stripe payment yet.", 404);
  return toPaymentDetail(await stripe(key, `payment_intents/${intent}?expand[]=latest_charge.balance_transaction`));
}

/** Read-only: every refund Stripe holds for one payment, in its current state. Used to record refunds, never to make one. */
export async function readRefunds(key: string, intent: string): Promise<Json[]> {
  if (!/^pi_[A-Za-z0-9_]{6,120}$/.test(intent)) throw new StripeError("This booking has no Stripe payment yet.", 404);
  const out: Json[] = [];
  let after = "";
  for (let page = 0; page < 5; page++) {
    const body = await stripe(key, `refunds?payment_intent=${intent}&limit=100${after ? "&starting_after=" + after : ""}`);
    const items = list(body);
    out.push(...items);
    if (body.has_more !== true || !items.length) break;
    after = text(items.at(-1)!.id);
  }
  return out;
}

/**
 * Asks Stripe to send money from the available balance to the account's default bank account. The same
 * `request` id sent twice makes one transfer, so a repeated click or a retry cannot send the money twice.
 */
export async function sendToBank(key: string, input: { amount: number; currency: string; request: string }): Promise<Payout> {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new StripeError("Enter an amount above zero.", 400);
  if (!/^[a-z]{3}$/.test(input.currency)) throw new StripeError("Unknown currency.", 400);
  if (!/^[A-Za-z0-9-]{16,64}$/.test(input.request)) throw new StripeError("Reload the page and try again.", 400);
  const available = toBalance(await stripe(key, "balance")).available.find((item) => item.currency === input.currency)?.amount || 0;
  if (input.amount > available) throw new StripeError("That is more than the balance available to send.", 409);
  return toPayout(await stripe(key, "payouts", { body: new URLSearchParams({ amount: String(input.amount), currency: input.currency, "expand[]": "destination" }), idempotency: "la-payout-" + input.request }));
}
