// Run once when importing the approved Squarespace catalog. No CMS writes.
const fs = require("node:fs"),
  sharp = require("sharp"),
  { execFile } = require("node:child_process");
const curl = require("node:util").promisify(execFile);
const base =
  "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/";
const dir = "public/site-assets/community";
fs.mkdirSync(dir, { recursive: true });
const src = ["seed.json", "render.ts", "model.ts"]
  .map((f) => fs.readFileSync("lib/website/" + f, "utf8"))
  .join("\n")
  .replaceAll('CDN + "', '"' + base);
const urls = [
  ...new Set(
    src
      .split(base)
      .slice(1)
      .map((s) => s.split(/["?\s]/)[0])
      .filter((s) => /^[a-zA-Z0-9-]{15,65}\//.test(s)),
  ),
];
urls.push(
  ...new Set(
    src.match(
      /https:\/\/static1\.squarespace\.com\/static\/6902e336dcea0518e68ee1f5\/[^"\s?]+/g,
    ) || [],
  ),
);
const manifest = {};
async function processPhoto() {
  while (urls.length) {
    const suffix = urls.pop(),
      url = suffix.startsWith("https:") ? suffix : base + suffix,
      id = suffix.startsWith("https:")
        ? require("node:crypto")
            .createHash("sha256")
            .update(url)
            .digest("hex")
            .slice(0, 32)
        : suffix.split("/")[0],
      out = dir + "/" + id + ".webp";
    try {
      if (!fs.existsSync(out)) {
        const { stdout } = await curl(
          "curl",
          ["-fsSL", "--retry", "1", "--max-time", "20", url + "?format=1500w"],
          { encoding: "buffer", maxBuffer: 16000000 },
        );
        await sharp(stdout)
          .rotate()
          .resize({ width: 1500, withoutEnlargement: true })
          .webp({ quality: 81 })
          .toFile(out);
      }
      manifest[url] = out.slice(6);
    } catch {
      console.log("Unavailable", id);
    }
  }
}
Promise.all(Array.from({ length: 5 }, processPhoto)).then(() => {
  fs.writeFileSync(
    "lib/website/photos.json",
    JSON.stringify(
      Object.fromEntries(Object.entries(manifest).sort()),
      null,
      2,
    ) + "\n",
  );
  console.log("Prepared", Object.keys(manifest).length);
});
