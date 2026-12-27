// Who may change or read what, through the real routes: account status, project editing, Meta results, and how a
// visitor's network is counted. In-memory data and stand-ins only; nothing reaches Meta, Google or Stripe.
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict"), ts = require("typescript");
const OWNER = "bass@localalike.com", origin = "https://office.localalike.com";
let who = OWNER, pages = {}, roles = {}, saved = [], people = [], fetched = [], statements = [];
const db = { prepare: (sql) => ({ bind() { return this; }, first: async () => (/meta_connections/.test(sql) ? { encryptedToken: "x", assetsJson: "[]" } : null), all: async () => ({ results: [] }), run: async () => { statements.push(sql); return { meta: { changes: 1 } }; } }) };
const level = (key) => pages[who]?.[key] || (["owner", "admin"].includes(roles[who]) ? "edit" : "none");
const mocks = {
  "server-only": {}, "cloudflare:workers": { env: { DB: db } },
  "next/server": { NextResponse: { json: (body, init) => Response.json(body, init) } },
  "@/app/chatgpt-auth": { getChatGPTUser: async () => (who ? { email: who } : null) },
  "@/lib/access": { OWNER_EMAIL: OWNER, getRole: async (email) => roles[email] || null, canManageRoles: (role) => role === "owner" || role === "admin", forgetMember: () => {}, listMembers: async () => Object.entries(roles).map(([email, role]) => ({ email, role, permissions: {} })), pageAccess: async (_email, key) => ({ view: level(key) !== "none", edit: level(key) === "edit", permissions: pages[who] || {} }) },
  "@/lib/studio/server": { callStudio: async () => ({ tables: { Project: { rows: [{ id: "PRJ001", values: ["Test"] }], schema: { headers: ["Project Name"] } } }, people: [] }) },
  "@/lib/people/directory": { directory: async () => ({ people }), accessView: () => undefined, peopleCaps: async (email) => ({ email, role: roles[email], permissions: {}, see: true, access: level("settings.roles") === "edit", org: level("people.directory") === "edit", admin: ["owner", "admin"].includes(roles[email]) }) },
  "@/lib/people/store": { PeopleError: class extends Error { constructor(message, status = 400) { super(message); this.status = status; } }, saveProfile: async (email, patch) => { saved.push([email, patch]); }, saveUnit: async () => {}, seedUnits: async () => {}, orderUnits: async () => {}, audit: async () => {} },
  "@/lib/team-directory": { matchTeamAccess: () => [] },
  "@/lib/secure-value": { decryptValue: async () => "token" },
  "@/lib/meta/connections": { connectedPages: async () => { fetched.push("pages"); throw new Error("reached Meta"); }, requireAnalytics: async () => {}, analyticsPage: async () => ({}), analyticsReader: () => async () => ({}), graph: async () => ({}) },
  "@/lib/meta/ad-spend": { readAdSpend: async () => ({}) },
};
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const out = {}; cache.set(file, out);
  new Function("exports", "require", ts.transpile(fs.readFileSync(file, "utf8"), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }))(out, (name) => mocks[name] || (name.startsWith("@/") ? load(name.slice(2) + ".ts") : name.startsWith(".") ? load(path.resolve(path.dirname(file), name + ".ts")) : require(name)));
  return out;
}
const post = (url, body) => new Request(origin + url, { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });

(async () => {
  /* ---------- Account status ---------- */
  const api = load("app/api/people/route.ts"), person = (email, status = "Active") => ({ email, name: email, manager: "", status });
  roles = { [OWNER]: "owner", "admin@example.test": "admin", "hr@example.test": "custom", "access@example.test": "custom", "staff@example.test": "custom", "gone@example.test": "custom" };
  pages = { "hr@example.test": { "people.directory": "edit" }, "access@example.test": { "people.directory": "edit", "settings.roles": "edit" } };
  people = [person(OWNER), person("admin@example.test"), person("hr@example.test"), person("staff@example.test"), person("gone@example.test", "Resigned"), person("new@example.test", "Inactive")];
  const status = async (as, email, fields) => { who = as; saved = []; const answer = await api.POST(post("/api/people", { action: "organization", email, fields })); return [answer.status, saved.length]; };
  assert.deepEqual(await status("hr@example.test", "admin@example.test", { status: "Inactive" }), [403, 0], "HR cannot switch an Admin off");
  assert.deepEqual(await status("hr@example.test", OWNER, { status: "Resigned" }), [403, 0], "nor the Owner");
  assert.deepEqual(await status("hr@example.test", "hr@example.test", { status: "Inactive" }), [403, 0], "nor themselves");
  assert.deepEqual(await status("hr@example.test", "gone@example.test", { status: "Active" }), [403, 0], "HR cannot give a suspended account its sign-in back");
  assert.deepEqual(await status("access@example.test", "gone@example.test", { status: "Active" }), [200, 1], "someone who also manages access can");
  assert.deepEqual(await status("admin@example.test", "gone@example.test", { status: "On leave" }), [200, 1]);
  assert.deepEqual(await status("hr@example.test", "staff@example.test", { status: "Resigned" }), [200, 1], "HR still closes the account of someone who left");
  assert.deepEqual(await status("hr@example.test", "new@example.test", { status: "Active" }), [200, 1], "a person without a sign-in has no access to give back");
  assert.deepEqual(await status("hr@example.test", "admin@example.test", { status: "Active", position: "Director" }), [200, 1], "other details of an Admin stay HR's to change");
  assert.deepEqual(await status("hr@example.test", "admin@example.test", { status: "On leave" }), [200, 1], "leave does not stop a sign-in");

  /* ---------- Editing one project ---------- */
  const grants = load("app/api/roles/route.ts"), grant = async (as, more = {}) => { who = as; statements = []; const answer = await grants.POST(post("/api/roles", { role: "custom", email: "staff@example.test", directProject: "PRJ001", ...more })); return [answer.status, statements.length]; };
  assert.deepEqual(await grant("access@example.test"), [403, 0], "an access manager cannot hand out project editing");
  assert.deepEqual(await grant("access@example.test", { email: "accomplice@example.test" }), [403, 0]);
  assert.deepEqual(await grant("admin@example.test"), [200, 1]);
  assert.equal((await grant("access@example.test", { removeDirect: true }))[0], 404, "taking it away passes the access check");

  /* ---------- Meta results ---------- */
  const overview = load("app/api/meta/overview/route.ts"), posts = load("app/api/meta/posts/route.ts");
  const read = async (as, page) => { who = as; if (page !== undefined) pages[as] = page; fetched = []; const answers = [await overview.GET(new Request(origin + "/api/meta/overview")), await posts.POST(post("/api/meta/posts", { posts: [] }))]; return [...answers.map((a) => a.status), fetched.length]; };
  assert.deepEqual(await read("", undefined), [401, 401, 0]);
  assert.deepEqual(await read("staff@example.test", { "sales.pipeline": "edit" }), [403, 403, 0], "an account without Marketing pages reads nothing");
  assert.deepEqual(await read("staff@example.test", { "marketing.content_studio": "read" }), [403, 502, 1], "Content Studio reaches the posts only");
  assert.deepEqual(await read("staff@example.test", { "marketing.performance": "read" }), [502, 502, 2]);
  assert.deepEqual(await read("staff@example.test", { "marketing.overview": "read" }), [502, 502, 2]);
  assert.match(fs.readFileSync("app/api/meta/posts/route.ts", "utf8"), /seesSpend\?adSpendForPost\(token,fb\.id\):null/, "Content Studio alone never gets the spend");

  /* ---------- One network, one visitor ---------- */
  const { visitorNetwork } = load("lib/network-address.ts");
  for (const [address, network] of [
    ["203.0.113.7", "203.0.113.7"], [" 203.0.113.7 ", "203.0.113.7"], ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:db8:1:2::/64"], ["2001:DB8:0001:0002::1", "2001:db8:1:2::/64"], ["2001:db8::1", "2001:db8:0:0::/64"],
    ["2001:db8:1:3::1", "2001:db8:1:3::/64"], ["::1", "0:0:0:0::/64"], ["fe80::1%eth0", "fe80:0:0:0::/64"],
  ]) assert.equal(visitorNetwork(address), network, address);
  assert.match(fs.readFileSync("lib/website/rate.ts", "utf8"), /visitorNetwork\(address\)/); assert.match(fs.readFileSync("lib/sharing/server.ts", "utf8"), /visitorNetwork\(ip\)/);

  console.log("PASS access escalation: HR cannot suspend Admins, the Owner or themselves or restore a suspended sign-in, project editing only from Owner or Admin, Meta results and spend follow Marketing page access, IPv6 limits count the network.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
