// Makes phone-sized copies of the website's photographs and records every photograph's size.
//
//   node scripts/site-image-variants.cjs
//
// For each .webp in public/site-assets/community it writes, when the original is wide enough to gain from it,
// community/w480/<name> and community/w960/<name>, and lists them in lib/website/image-sizes.json. The public
// pages read that list to offer the browser the smallest copy that fits (srcset). Run it again after adding
// photographs; copies that already exist and are newer than their original are left alone.
const fs = require("node:fs"), path = require("node:path"), sharp = require("sharp");
const dir = path.resolve(__dirname, "../public/site-assets/community"), out = path.resolve(__dirname, "../lib/website/image-sizes.json");
const WIDTHS = [480, 960];
(async () => {
  const list = {};
  let made = 0, saved = 0;
  for (const name of fs.readdirSync(dir).filter((file) => file.endsWith(".webp")).sort()) {
    const file = path.join(dir, name), size = fs.statSync(file), meta = await sharp(file).metadata();
    if (!meta.width || !meta.height) continue;
    const has = [];
    for (const width of WIDTHS) {
      if (meta.width < width * 1.25) continue; // too close to the original to be worth a second file
      const target = path.join(dir, "w" + width, name);
      if (!fs.existsSync(target) || fs.statSync(target).mtimeMs < size.mtimeMs) {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        await sharp(file, { animated: false }).resize({ width, withoutEnlargement: true }).webp({ quality: width === 480 ? 70 : 74, effort: 5 }).toFile(target);
        made++;
      }
      if (fs.statSync(target).size < size.size * 0.8) { has.push(width); saved += size.size - fs.statSync(target).size; } else fs.rmSync(target);
    }
    list[name] = [meta.width, meta.height, ...has];
  }
  fs.writeFileSync(out, JSON.stringify(list, null, 0).replace(/\],/g, "],\n") + "\n");
  console.log(`${Object.keys(list).length} photographs, ${made} copies written, about ${Math.round(saved / 1048576)} MB smaller when the small copies are served`);
})().catch((error) => { console.error(error); process.exit(1); });
