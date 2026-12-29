// The planner asks with components/ui/ask.tsx. A browser popup in a page is refused here.
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const found = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.tsx$/.test(entry.name) && !file.endsWith(path.join("ui", "ask.tsx")))
      fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        if (/(?:window\.|(?<![\w.]))(?:confirm|prompt|alert)\(/.test(line)) found.push(file + ":" + (i + 1));
      });
  }
};
walk("app"); walk("components");
assert.deepEqual(found, [], "use askConfirm, askText or tell from components/ui/ask.tsx");
assert.match(fs.readFileSync("app/layout.tsx", "utf8"), /<AskHost\/>/);
console.log("PASS no browser popups in the planner");
