// The Program performance panel must be on the screen each route really renders, not on a file nothing opens.
// Regression: PR 582 put it on app/sales-performance.tsx, but /sales-performance renders app/sales-master/performance.tsx.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(file, "utf8");
const root = read("app/page.tsx");
const PANEL = /import\s*\{\s*Performance\s*\}\s*from\s*["']@\/app\/performance\/panel["']/;

/** The file app/page.tsx imports a component from. */
function componentFile(name) {
  const m = new RegExp(`import\\s+${name}\\b[^;]*?from\\s*["'](\\.\\/[^"']+)["']`).exec(root);
  assert.ok(m, `app/page.tsx imports ${name}`);
  return path.join("app", m[1].slice(2)) + ".tsx";
}
const hasPanel = (file) => PANEL.test(read(file)) && read(file).includes("<Performance/>");

// /sales-performance: the route name maps to the section that renders SalesPerformancePage.
assert.match(root, /"Sales Performance":"\/sales-performance"/, "the menu still opens /sales-performance");
assert.match(root, /<SalesPerformancePage\b/, "the Sales Performance section renders SalesPerformancePage");
for (const [route, name] of [["/sales-performance", "SalesPerformancePage"], ["/operation", "TripsBoard"], ["/invoices-payments", "PaymentsBoard"]]) {
  const file = componentFile(name);
  assert.ok(hasPanel(file), `${route} renders ${file}, which must show the Program performance panel`);
}
// Screens opened through another component.
for (const file of ["app/sales/journey-board.tsx", "app/marketing/marketing-overview-page.tsx"]) assert.ok(hasPanel(file), `${file} shows the panel`);

// /bookings-departures: the menu maps it to the shared company module "bookings", rendered by CompanyWorkspace. The
// panel shows there for that module only, and the page itself needs operations.bookings, which /api/performance accepts.
{
  const menu = read("app/navigation/company-menu.ts"), modules = read("lib/company/modules.ts");
  assert.match(menu, /\['Bookings & Departures','\/bookings-departures','operations\.bookings'/, "/bookings-departures needs operations.bookings");
  assert.match(modules, /bookings:'\/bookings-departures'/, "/bookings-departures is the bookings company module");
  assert.match(root, /moduleForPage\(activePage\)\?<CompanyWorkspace\b[^>]*module=\{moduleForPage\(activePage\)!\}/, "company modules render CompanyWorkspace");
  const workspace = componentFile("CompanyWorkspace");
  assert.ok(hasPanel(workspace), `${workspace} shows the panel`);
  assert.match(read(workspace), /\{module==='bookings'&&<Performance\/>\}/, "only on Bookings & Departures, not on every company module");
  assert.match(read("app/api/performance/route.ts"), /canView\(p,"operations\.bookings"\)/, "the report admits Operations bookings access");
}

// /programs (app/programs/page.tsx, its own server page): each program opens the panel on its own slug, the key the
// report groups by, and only for people /api/performance answers.
{
  const page = read("app/programs/page.tsx"), api = read("app/api/performance/route.ts");
  assert.match(page, PANEL, "/programs imports the shared panel");
  assert.match(page, /\{a\.report && <Performance program=\{t\.slug\} trips=\{programKeys\(t\.slug, links\)\.slice\(1\)\} \/>\}/, "each program shows the panel scoped to its slug and its explicitly linked website trips");
  // Program ↔ website trip link: shown to report viewers, editable only by program library or Sales pipeline editors.
  assert.match(page, /link: owner \|\| canEdit\(p, "operations\.bookings"\) \|\| canEdit\(p, "sales\.pipeline"\)/, "who may link");
  assert.match(page, /async function linkTrip\(f: FormData\) \{\s*"use server";\s*const a = await access\(\);\s*if \(!a\.link\) notFound\(\);/, "the server action checks access before anything else");
  assert.match(page, /<span>Not linked<\/span>/, "an unmapped program says Not linked");
  assert.match(page, /\{a\.link && free\.length > 0 &&/, "only editors see the link control");
  for (const key of ["finance.invoices", "sales.pipeline", "website.bookings", "operations.bookings", "marketing.overview"]) {
    assert.ok(page.includes(`canView(p, "${key}")`) && api.includes(`canView(p,"${key}")`), `${key} is part of both checks`);
  }
  assert.match(api, /canView\(p,"sales\.pipeline"\) && canView\(p,"website\.bookings"\)/, "Sales needs both views in the report");
  assert.match(page, /canView\(p, "sales\.pipeline"\) && canView\(p, "website\.bookings"\)/, "and on /programs");
  const panel = read("app/performance/panel.tsx");
  assert.match(panel, /export function Performance\(\{program:scope="",trips=\[\]\}/, "the panel takes a program scope and its linked trips");
  assert.match(panel, /inProgramScope\(slug,program,scope,trips\)/, "one shared scope rule (tested in three-flow-journey)");
  assert.match(panel, /useState\(scope\)/, "and opens on it");
  assert.match(panel, /setProgram\(scope\)/, "Reset returns to the scope");
}

// Website › Trips (/website?view=trip): the trip type review sits above the list for people who manage trip links, the
// same check as inside a trip; Apply is still refused on the server without organisation project edit access.
{
  const manager = read("app/website/website-manager.tsx"), departures = read("app/website/trip-departures.tsx"), route = read("app/api/trip-links/route.ts");
  assert.match(manager, /\{tab === "trip" && <TripTypeReview\/>\}/, "the Trips list shows the review");
  assert.match(departures, /export function TripTypeReview\(\)[\s\S]{0,400}read<\{ canManage: boolean \}>\("settings=1"\)[\s\S]{0,200}canManage \? <MigrationReview\/> : null/, "only for trip link managers");
  assert.match(route, /const manage = \(await pageAccess\(who\.user\.email, "workspace\.projects"\)\)\.edit;/, "managers: organisation project edit");
  assert.match(route, /case "migration": \{[^\n]*\n[^\n]*\n\s*if \(!\(await pageAccess\(actor, "workspace\.projects"\)\)\.edit\) return refuse/, "Apply refused without it");
}

// Studio: Join Tour Projects keep the Departure panel; Standard and Private Projects show their Sales link read-only.
{
  const editor = read("app/studio/record-editor.tsx"), departures = read("app/website/trip-departures.tsx");
  assert.match(editor, /isTour&&parentTab==='Details'&&<ProjectDeparture /);
  assert.match(editor, /!isTour&&target\.source==='Project'&&target\.record\?\.id&&parentTab==='Details'&&<ProjectTripLink projectId=\{target\.record\.id\}\/>/);
  const body = departures.slice(departures.indexOf("export function ProjectTripLink"), departures.indexOf("export function ProjectDeparture"));
  assert.ok(body.length > 0 && !/post\(|post</.test(body), "the Sales link in Studio is read-only");
}

// Every file that shows the panel is imported by something, so the panel is never only on a file nobody opens.
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== "node_modules") walk(full); }
    else if (/\.(tsx|ts)$/.test(entry.name)) files.push(full);
  }
})("app");
const sources = files.map((file) => [file, read(file)]);
for (const [file, text] of sources) {
  if (!text.includes("<Performance/>") || file.endsWith(path.join("performance", "panel.tsx"))) continue;
  const base = path.basename(file).replace(/\.tsx?$/, ""), dir = path.basename(path.dirname(file));
  const imported = sources.some(([other, t]) => other !== file && (t.includes(`/${dir}/${base}"`) || t.includes(`/${dir}/${base}'`) || t.includes(`./${base}"`) || t.includes(`./${base}'`)));
  assert.ok(imported || /[\\/]page\.tsx$/.test(file), `${file} shows the panel but nothing imports it`);
}
assert.ok(!fs.existsSync("app/sales-performance.tsx"), "the unused Sales performance screen stays removed");
console.log("performance-panel-routes: ok");
