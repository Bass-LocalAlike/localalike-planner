// Builds lib/website/thailand.json from the @svg-maps/thailand package (CC BY 4.0, Victor Cazanave).
// Usage: npm pack @svg-maps/thailand, unpack it outside the repository, then
//   node scripts/website/build-thailand-map.mjs <path to package/index.js>
import { readFileSync, writeFileSync } from "node:fs";

const TH = {
  bkk: "กรุงเทพฯ", spk: "สมุทรปราการ", nbi: "นนทบุรี", pte: "ปทุมธานี", aya: "พระนครศรีอยุธยา", atg: "อ่างทอง", lri: "ลพบุรี", sbr: "สิงห์บุรี", cnt: "ชัยนาท", sri: "สระบุรี",
  cbi: "ชลบุรี", ryg: "ระยอง", cti: "จันทบุรี", trt: "ตราด", cco: "ฉะเชิงเทรา", pri: "ปราจีนบุรี", nyk: "นครนายก", skw: "สระแก้ว", nma: "นครราชสีมา", brm: "บุรีรัมย์",
  srn: "สุรินทร์", ssk: "ศรีสะเกษ", ubn: "อุบลราชธานี", yst: "ยโสธร", cpm: "ชัยภูมิ", acr: "อำนาจเจริญ", bkn: "บึงกาฬ", nbp: "หนองบัวลำภู", kkn: "ขอนแก่น", udn: "อุดรธานี",
  lei: "เลย", nki: "หนองคาย", mkm: "มหาสารคาม", ret: "ร้อยเอ็ด", ksn: "กาฬสินธุ์", snk: "สกลนคร", npm: "นครพนม", mdh: "มุกดาหาร", cmi: "เชียงใหม่", lpn: "ลำพูน",
  lpg: "ลำปาง", utd: "อุตรดิตถ์", pre: "แพร่", nan: "น่าน", pyo: "พะเยา", cri: "เชียงราย", msn: "แม่ฮ่องสอน", nsn: "นครสวรรค์", uti: "อุทัยธานี", kpt: "กำแพงเพชร",
  tak: "ตาก", sti: "สุโขทัย", plk: "พิษณุโลก", pct: "พิจิตร", pnb: "เพชรบูรณ์", rbr: "ราชบุรี", kri: "กาญจนบุรี", spb: "สุพรรณบุรี", npt: "นครปฐม", skn: "สมุทรสาคร",
  skm: "สมุทรสงคราม", pbi: "เพชรบุรี", pkn: "ประจวบคีรีขันธ์", nrt: "นครศรีธรรมราช", kbi: "กระบี่", pna: "พังงา", pkt: "ภูเก็ต", sni: "สุราษฎร์ธานี", rng: "ระนอง", cpn: "ชุมพร",
  ska: "สงขลา", stn: "สตูล", trg: "ตรัง", plg: "พัทลุง", ptn: "ปัตตานี", yla: "ยะลา", nwt: "นราธิวาส",
};
const EN = { pna: "Phang Nga" };

function rings(path) {
  const tokens = path.match(/[a-z]|-?\d*\.?\d+(?:e-?\d+)?/gi), out = [];
  let i = 0, cmd = "", x = 0, y = 0, ring = [];
  const n = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase(), c = cmd.toLowerCase();
    if (c === "z") { if (ring.length) { out.push(ring); [x, y] = ring[0]; } ring = []; continue; }
    if (c === "m" || c === "l") { const a = n(), b = n(); x = rel ? x + a : a; y = rel ? y + b : b; if (c === "m") { if (ring.length) out.push(ring); ring = []; cmd = rel ? "l" : "L"; } }
    else if (c === "h") { const a = n(); x = rel ? x + a : a; }
    else if (c === "v") { const a = n(); y = rel ? y + a : a; }
    else throw new Error("Unsupported path command " + cmd);
    ring.push([x, y]);
  }
  if (ring.length) out.push(ring);
  return out;
}
const area = (r) => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2;
function centre(r) {
  let a = 0, cx = 0, cy = 0;
  r.forEach(([x, y], i) => { const [u, v] = r[(i + 1) % r.length], k = x * v - u * y; a += k; cx += (x + u) * k; cy += (y + v) * k; });
  return [cx / (3 * a), cy / (3 * a)];
}
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0], [bx, by] = points.at(-1), length = Math.hypot(bx - ax, by - ay);
  let far = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i], d = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
    if (d > far) { far = d; at = i; }
  }
  return far <= tolerance ? [points[0], points.at(-1)] : [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

const source = JSON.parse(readFileSync(process.argv[2], "utf8").replace(/^export default /, "").replace(/;?\s*$/, ""));
const round = (v) => Math.round(v * 10) / 10;
const provinces = source.locations.filter((l) => TH[l.id]).map((l) => {
  const all = rings(l.path).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const d = all.filter((r, i) => !i || Math.abs(area(r)) > 5).map((r) => "M" + simplify([...r, r[0]], 0.9).slice(0, -1).map((p) => p.map(round).join(",")).join(" ") + "z").join("");
  return { id: l.id, en: EN[l.id] || l.name, th: TH[l.id], x: round(centre(all[0])[0]), y: round(centre(all[0])[1]), d };
});
if (provinces.length !== 77) throw new Error("Expected 77 provinces, got " + provinces.length);
writeFileSync(new URL("../../lib/website/thailand.json", import.meta.url), JSON.stringify(provinces, null, 0).replaceAll('},{"id"', '},\n{"id"') + "\n");
console.log(provinces.length, "provinces");
