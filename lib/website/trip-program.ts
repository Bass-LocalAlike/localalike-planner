// Turns a trip's stored description into an overview, a timeline and the practical sections.
// The text itself is never changed or dropped: anything unrecognised stays where it was written.
export type Stop = { time: string; title: string; text: string[] };
export type Day = { title: string; text: string[]; stops: Stop[] };
export type Extra = { kind: "included" | "excluded" | "advice" | "note" | "other"; title: string; text: string[] };
export type Program = { overview: string[]; highlights: string[]; facts: [label: string, value: string][]; days: Day[]; extras: Extra[] };

const SECTIONS: [key: "overview" | "highlights" | "facts" | "itinerary" | Extra["kind"], name: RegExp][] = [
  ["excluded", /not included|exclusions?|excludes?$|ไม่รวม/i],
  ["included", /included|inclusions?|includes?$|^(?:ราคา)?รวม|สิ่งที่รวม/i],
  ["highlights", /highlights?|ไฮไล/i],
  ["facts", /^tour information|^ข้อมูลทัวร์|^ข้อมูลทริป/i],
  ["itinerary", /itinerary|^กำหนดการ|^แผนการเดินทาง|^โปรแกรม/i],
  ["overview", /^(?:program(?:me)? )?overview|^ภาพรวม/i],
  ["advice", /recommendations?|what to bring|^คำแนะนำ|^สิ่งที่ควรเตรียม/i],
  ["note", /^notes?$|^important|^หมายเหตุ/i],
];
const FACT = /^(Duration|Province|Provide|Destination|Tour Type|Meeting Point|ระยะเวลา|จังหวัด|จุดหมาย|จุดนัดพบ|ประเภททัวร์)\s*:\s*(.+)$/i;
const TIME = /^(\d{1,2}[.:]\d[\dQ](?:\s*[-–]\s*\d{1,2}[.:]\d[\dQ])?)(?:\s*(?:น\.|hrs?\.?))?\s*(?:[—–|:-]\s*)?(.*)$/i;
const clock = (time: string) => time.replace(/Q/gi, "0").replace(/\./g, ":").replace(/\s*[-–]\s*/, "–").replace(/(^|–)(\d):/g, "$10$2:");

export function parseProgram(description: string): Program | null {
  const program: Program = { overview: [], highlights: [], facts: [], days: [], extras: [] };
  let into: string[] = program.overview, itinerary = false;
  const day = () => program.days.at(-1) || (program.days.push({ title: "", text: [], stops: [] }), program.days[0]);
  const extra = (kind: Extra["kind"], title: string) => { program.extras.push({ kind, title, text: [] }); into = program.extras.at(-1)!.text; itinerary = false; };

  for (const raw of description.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const whole = /^\*\*([^*]+)\*\*\s*:?$/.exec(line)?.[1].trim(), heading = /^#{1,4}\s+(.+)$/.exec(line)?.[1].replaceAll("**", "").trim();
    const bold = whole || heading, name = bold?.replace(/\s*:$/, "").trim() || "";
    const stopAt = TIME.exec(line.replace(/^\*\*\s*/, "").replaceAll("**", "")), fact = FACT.exec(line.replaceAll("**", "").trim());

    if (name && !TIME.test(name) && (heading || name.length < 40)) {
      const known = SECTIONS.find(([, test]) => test.test(name) && !FACT.test(name));
      if (known) {
        const [key] = known;
        itinerary = key === "itinerary";
        if (key === "itinerary") into = [];
        else if (key === "overview") into = program.overview;
        else if (key === "highlights") into = program.highlights;
        else if (key === "facts") into = [];
        else extra(key, name);
        if (key === "facts") into = program.overview;
        continue;
      }
      if (heading) { extra("other", name); continue; }
    }
    const aside = /^\*\*\s*(Note|Important|หมายเหตุ)\s*:?\s*\*\*\s*:?\s*(.+)$/i.exec(line);
    if (aside) { extra("note", aside[1]); into.push(aside[2]); continue; }
    if (fact && /^\*\*/.test(line)) { program.facts.push([/^provide$/i.test(fact[1]) ? "Province" : fact[1], fact[2].trim()]); continue; }
    if (!itinerary) { into.push(line); continue; }

    if (whole && /^(?:Day|วันที่)\s*\d+/i.test(whole)) { program.days.push({ title: whole, text: [], stops: [] }); continue; }
    if (stopAt) {
      const titled = !!whole, text = stopAt[2].trim(), first = /^(.{4,90}?[.!])\s+(?=\S)(.+)$/.exec(text);
      day().stops.push({ time: clock(stopAt[1]), title: titled || !first ? text : first[1], text: !titled && first ? [first[2]] : [] });
      continue;
    }
    if (whole && !/^\d+\./.test(whole)) { day().stops.push({ time: "", title: whole, text: [] }); continue; }
    (day().stops.at(-1) || day()).text.push(line);
  }
  return program.days.some((d) => d.stops.length) || program.extras.length >= 2 ? program : null;
}