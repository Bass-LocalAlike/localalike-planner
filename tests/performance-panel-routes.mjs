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
