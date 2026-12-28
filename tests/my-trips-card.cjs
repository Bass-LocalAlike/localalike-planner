// The booking card on My trips: time left to pay, and no date written twice. Synthetic bookings only.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const root = path.resolve(__dirname, ".."), cache = new Map();
// Loads the site's TypeScript as it is; the database is an empty stand-in, because the page is only drawn here.
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });
  new Function("exports", "require", "module", code)(module.exports, (name) => {
    if (name === "cloudflare:workers") return { env: {} };
    if (!name.startsWith(".") && !name.startsWith("@/")) return require(name);
    const at = name.startsWith("@/") ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name);
    const found = [at, at + ".ts", at + ".tsx", path.join(at, "index.ts")].find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
    if (!found) throw Error("Not found: " + name);
    return /\.tsx?$/.test(found) ? load(found) : require(found);
  }, module);
  return module.exports;
}
const { renderMyTrips } = load(path.join(root, "lib/website/my-trips.ts"));
const { DEFAULT_SETTINGS } = load(path.join(root, "lib/website/model.ts"));
const site = { settings: DEFAULT_SETTINGS, trips: [], attractions: [], posts: [], pages: [] };
const order = (over = {}) => ({ source: "order", past: false, order: { id: "LA-261229-AAAAAAAA", createdAt: new Date().toISOString(), tripSlug: "", tripTitle: "Sample walk", optionLabel: "26 February 2099", travelDate: "2099-02-26", quantity: 1, amount: 165000, payment: "pending", handling: "new", customerName: "Sample", customerEmail: "sample@example.com", customerPhone: "", own: 1, sent: 0, ...over } });
const show = (trip, payUntil, lang = "en") => renderMyTrips(
  { site, base: "", today: "2098-12-29", indexable: false, origin: "https://example.test", lang, thai: lang === "th", queryBase: "view=upcoming" },
  { known: true, empty: false, tab: "upcoming", trips: [trip], total: 1, view: { page: 0, pages: 1, start: 0, end: 1 }, one: null, details: null, payments: true, payUntil, google: true, account: "sample@example.com" },
);
const id = "LA-261229-AAAAAAAA", soon = { [id]: Date.now() + 9 * 60_000 + 30_000 };

const waiting = show(order(), soon);
const left = Number(/data-pay-left="(\d+)"/.exec(waiting)?.[1]);
assert.ok(left > 560 && left <= 570, "seconds left come from the server");
assert.match(waiting, /Time left to pay <b>09:(2|3)\d<\/b>/);
assert.match(show(order(), soon, "th").replace(/<\/?la-[a-z]+>|<wbr>/g, ""), /เหลือเวลาชำระเงิน <b>09:/);
assert.match(show(order(), { [id]: Date.now() - 1000 }), /data-pay-left="0"[^>]*>Time to pay has ended/);
for (const [trip, until, why] of [[order(), { [id]: 0 }, "a booking that is not timed"], [order(), undefined, "no deadline known"], [order({ payment: "paid" }), soon, "a paid booking"], [order({ handling: "cancelled" }), soon, "a cancelled booking"]])
  assert.doesNotMatch(show(trip, until), /data-pay-left/, why);

assert.doesNotMatch(waiting, /class="booking-option"/, "an option that only says the travel date is not repeated");
assert.match(show(order({ optionLabel: "Morning walk" }), soon), /class="booking-option">Morning walk/);
assert.match(show(order({ optionLabel: "27 February 2099" }), soon), /class="booking-option"/, "a different date is still shown");

if (process.argv[2]) fs.writeFileSync(process.argv[2], waiting);
console.log("PASS My trips card: countdown for timed unpaid bookings only, and the travel date written once");
