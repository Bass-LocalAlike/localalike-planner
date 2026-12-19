// Project and careers pages. The text is whatever is stored for the page; this only decides the layout:
// title beside its text, numbered points and programmes as cards, label/value lines as facts, links as buttons.
import type { Block, Page } from "./model";
import { impactHtml } from "./sections";
import { esc, icon, image, link, lite, safeImage, type RenderContext } from "./render";

export const CAMPAIGN_PAGES = new Set(["work", "cherish-andaman", "thaivibes", "bcaw", "impacts", "contact"]);
// The goals Local Alike reports against. The icons are the UN's own, unchanged, from un.org/sustainabledevelopment.
// The UN asks for the link and the statement below wherever they appear, and does not allow them in advertising.
const GOALS: [number, string, string][] = [
  [1, "ขจัดความยากจน", "No poverty"],
  [5, "ความเท่าเทียมทางเพศ", "Gender equality"],
  [8, "งานที่มีคุณค่าและเศรษฐกิจที่เติบโต", "Decent work and economic growth"],
  [10, "ลดความเหลื่อมล้ำ", "Reduced inequalities"],
  [11, "เมืองและชุมชนที่ยั่งยืน", "Sustainable cities and communities"],
  [12, "การผลิตและบริโภคที่รับผิดชอบ", "Responsible consumption and production"],
  [17, "ความร่วมมือเพื่อการพัฒนา", "Partnerships for the goals"],
];
function goalsHtml(thai: boolean) {
  const t = (th: string, en: string) => (thai ? th : en);
  const how = [
    [t("พ.ศ. 2556", "2013"), t("ปีที่ก่อตั้ง Local Alike", "The year Local Alike was founded")],
    ["70/30", t("รายได้ 70% กลับคืนสู่ชุมชน อีก 30% เป็นค่าบริหารจัดการของ Local Alike", "70% of income goes back to the community; 30% covers Local Alike's management costs")],
    [t("3–5 ปี", "3–5 years"), t("ระยะเวลาที่เราทำงานร่วมกับแต่ละชุมชน จนชุมชนบริหารธุรกิจของตนเองได้", "How long we work alongside each community, until it can run its own business")],
  ];
  const services = [
    ["Local Aroi", t("กิจกรรมด้านอาหารท้องถิ่น", "Local food activities")],
    ["Local Alot", t("แพลตฟอร์มจำหน่ายผลิตภัณฑ์จากชุมชน", "A platform for community products")],
    ["Voluntourism", t("เดินทางพร้อมร่วมกิจกรรมพัฒนาชุมชน", "Travel that takes part in community development")],
  ];
  return `<section class="story-sec camp"><div class="camp-top camp-even"><div><p class="camp-eyebrow">${t("วิธีทำงานของเรา", "How we work")}</p><h2>${t("ใช้การท่องเที่ยวโดยชุมชนเป็นเครื่องมือ", "Community-based tourism as a tool")}</h2><div class="camp-text"><p>${t("Local Alike เป็นธุรกิจเพื่อสังคมที่ใช้การท่องเที่ยวโดยชุมชน พัฒนาเศรษฐกิจและคุณภาพชีวิตของชุมชนชนบทและกลุ่มเปราะบาง ด้วยการช่วยชุมชนวางแผน สร้างทักษะ และพัฒนาธุรกิจท่องเที่ยวของชุมชนโดยตรง", "Local Alike is a social business. We use community-based tourism to improve the economy and quality of life of rural communities and vulnerable groups, helping them plan, build skills and develop tourism businesses of their own.")}</p></div></div><dl class="camp-facts">${services.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div><dl class="figures">${how.map(([n, what]) => `<div><dt>${n}</dt><dd>${esc(what)}</dd></div>`).join("")}</dl></section><section class="story-sec camp"><p class="camp-eyebrow">UN SDGs</p><h2>${t("เป้าหมายการพัฒนาที่ยั่งยืนที่เราร่วมขับเคลื่อน", "The Sustainable Development Goals we work towards")}</h2><ul class="camp-goals">${GOALS.map(([n, th, en]) => `<li><img loading="lazy" src="/site-assets/sdg/${n}.webp" width="160" height="160" alt="SDG ${n}"><span>${t(th, en)}</span></li>`).join("")}</ul><p class="camp-note"><a href="https://www.un.org/sustainabledevelopment" target="_blank" rel="noopener">un.org/sustainabledevelopment</a><br>The content of this publication has not been approved by the United Nations and does not reflect the views of the United Nations or its officials or Member States.</p></section>`;
}
// The province posters say "click"; these are the addresses they opened on the previous site.
const POSTER_LINKS: [RegExp, string, string][] = [
  [/a10e5b3b-a7ee-4482-907e-32a50a8c8a1a/, "https://xxxatitiyaportfolio.my.canva.site/cherish", "กระบี่"],
  [/27ad4f7c-29cc-4e75-833e-c1383d031f47/, "https://xxxatitiyaportfolio.my.canva.site/ch-trang", "ตรัง"],
  [/40f29b0d-9514-489c-bb9d-57ff56d596d1/, "https://xxxatitiyaportfolio.my.canva.site/ch-phang-nga", "พังงา"],
];
type Item =
  | { type: "h"; level: number; text: string; href: string }
  | { type: "p"; text: string }
  | { type: "a"; label: string; href: string }
  | { type: "img"; src: string; alt: string };
type Card = { tag: string; title: string; href: string; text: string[]; photo: string; alt: string };

const NUMBER = /^(?:Program\s+)?\d\d$/i, FIGURE = /^\d[\d,]*\+$/;
// Pointers such as "All Packages →" lost their link when the page was imported.
const POINTER = /^(?:[↗↑↓→\s]+|.{1,30}\s[↑↓→])$/;
const bare = (text: string) => text.replace(/\s*[↗→]\s*$/, "").trim();

function items(section: Block[]): Item[] {
  return section.flatMap((b): Item[] => {
    if (b.type === "image") return [{ type: "img", src: b.src, alt: b.alt }];
    if (b.type === "button") return [{ type: "a", label: bare(b.label), href: b.href }];
    if (b.type === "heading") {
      const named = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(b.text.trim());
      return [{ type: "h", level: b.level, text: named ? named[1] : b.text, href: named ? named[2] : "" }];
    }
    // Line breaks inside a paragraph came from the old page's column width.
    return b.text.split(/\n{2,}/).map((part) => part.split("\n").map((line) => line.trim()).join(/^\s*[-•]\s/m.test(part) ? "\n" : " ").replace(/ +([,.])/g, "$1").replace(/^\|\s*/, "").trim()).filter((part) => part && !POINTER.test(part)).map((text) => ({ type: "p", text }));
  });
}

export function campaignHtml(ctx: RenderContext, page: Page) {
  const more = ctx.thai ? "ดูรายละเอียด" : "View details", usable = (src: string) => !!safeImage(src);
  // The team photos of the careers page are no longer available; Our Story's photos of the same team stand in.
  const story = ctx.site.pages.find((p) => p.slug === "our-story")?.sections.flat().flatMap((b) => (b.type === "image" && /sitting outdoors/i.test(b.alt) && usable(b.src) ? [b] : [])) || [];
  const button = (a: { label: string; href: string }, main = false) => {
    const mail = /^mailto:/i.test(a.href), instagram = /instagram\.com/i.test(a.href), away = /^https:/i.test(a.href) && !link(ctx, a.href).startsWith(ctx.base + "/");
    return `<a class="btn ${main ? "btn-brand" : "btn-soft"}" href="${link(ctx, a.href)}"${away ? ' target="_blank" rel="noopener"' : ""}>${mail ? icon("mail") : ""}${esc(instagram ? "Instagram" : a.label || more)}${mail ? "" : icon("arrow")}</a>`;
  };
  const photo = (src: string, alt: string, width = 1000) => `<img loading="lazy" src="${esc(image(src, width))}" alt="${esc(alt)}">`;
  let storyAt = 0, opened = false, spare: { src: string; alt: string } | null = null;

  let stored = page.slug === "contact" && page.sections[1]?.filter((b) => b.type === "button").length >= 3 ? [page.sections[0], ...page.sections.slice(2)] : page.sections;
  // The office comes from the site settings, so it is the same here, beside every page and in the policies.
  const office = ctx.site.settings.contact.address;
  if (page.slug === "contact" && office) stored = stored.map((blocks) => {
    const at = blocks.findIndex((b) => b.type === "heading" && b.text === "Our Offices");
    if (at < 0) return blocks;
    // The imported page listed a tax invoice and a mailing address (label, name, address). Both are the office now.
    const former = new Set(blocks.flatMap((b, i) => (b.type === "text" && /^(22\/204 Perfect|79\/1 Soi)/.test(b.text) ? [i - 2, i - 1, i] : [])));
    return [...blocks.slice(0, at + 1), { type: "text", text: "Local Alike Co.,Ltd. (Head Office)" }, { type: "text", text: office }, { type: "button", label: ctx.thai ? "เปิดแผนที่" : "Open map", href: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(office) }, ...blocks.filter((_, i) => i > at && !former.has(i))];
  });
  const ways = stored === page.sections ? [] : page.sections[1].flatMap((b) => (b.type === "button" ? [b] : []));
  const sections = stored.map((raw, index) => {
    const list = items(raw);
    if (!list.length) return "";
    // A row that only introduced photos which no longer exist says nothing by itself.
    if (list.some((i) => i.type === "img") && !list.some((i) => i.type === "a" || (i.type === "img" && usable(i.src)))) return "";
    // A button that leads to the page it is on goes nowhere.
    for (let i = list.length; i--; ) { const item = list[i]; if (item.type === "a" && link(ctx, item.href) === link(ctx, "/" + page.slug)) list.splice(i, 1); }
    // A button on its own that is offered again further down is not shown twice.
    if (list.every((i) => i.type === "a") && stored.slice(index + 1).some((later) => later.some((b) => b.type === "button" && b.href.split("?")[0] === (list[0] as { href: string }).href.split("?")[0]))) return "";
    if (list.every((i) => i.type === "img") && list.length === 1) return `<section class="camp-banner">${photo((list[0] as { src: string }).src, (list[0] as { alt: string }).alt || page.title, 1500).replace('loading="lazy" ', "")}</section>`;
    if (list.length === 1 && list[0].type === "p") return `<p class="camp-lead">${esc(list[0].text)}</p>`;

    // Everything before the first title is the small line above it.
    const at = list.findIndex((i) => i.type === "h" && i.level <= 2), title = at >= 0 ? (list[at] as { text: string }).text : "";
    const above = at > 0 && list.slice(0, at).every((i) => i.type === "p") ? list.slice(0, at).map((i) => (i as { text: string }).text) : [];
    const body = at < 0 ? list : [...(above.length ? [] : list.slice(0, at)), ...list.slice(at + 1)];
    const cards: Card[] = [], paragraphs: string[] = [], figures: [string, string][] = [], facts: [string, string][] = [], buttons: { label: string; href: string }[] = [], images: { src: string; alt: string }[] = [], quotes: string[] = [];
    const blank = (): Card => ({ tag: "", title: "", href: "", text: [], photo: "", alt: "" });

    const titles = body.filter((i) => i.type === "h" && i.level === 3).length;
    let rest = body;
    if (titles >= 2) {
      // Cards run from each title to the next; a number, photo or short label just above a title belongs to it.
      const starts: number[] = [];
      body.forEach((item, i) => {
        if (item.type !== "h" || item.level !== 3) return;
        let from = i;
        while (from > 0) {
          const b = body[from - 1];
          if (b.type === "img" || (b.type === "a" && b.label === "Private") || (b.type === "p" && (NUMBER.test(b.text) || (b.text.length < 40 && (b.text.includes(" · ") || page.slug === "contact"))))) from--; else break;
        }
        starts.push(from);
      });
      rest = body.slice(0, starts[0]);
      starts.forEach((from, n) => {
        const card = blank(), part = body.slice(from, starts[n + 1] ?? body.length), tags: string[] = [];
        part.forEach((item) => {
          if (item.type === "h" && item.level === 3) { card.title = item.text; card.href ||= item.href; }
          else if (item.type === "h") card.text.push(item.text);
          else if (item.type === "img") { if (usable(item.src)) card.photo = item.src; card.alt = item.alt; }
          else if (item.type === "a") { if (item.label === "Private") tags.push(item.label); else card.href = item.href; }
          else if (NUMBER.test(item.text)) tags.unshift(item.text);
          else if (!card.title) tags.push(item.text);
          else card.text.push(item.text);
        });
        card.tag = tags.join(" · ");
        if (page.slug === "contact") card.href ||= "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(card.title + " " + card.text.join(" "));
        cards.push(card);
      });
    }
    const numbered = rest.filter((i) => i.type === "p" && NUMBER.test(i.text)).length >= 3;
    for (let i = 0; i < rest.length; i++) {
      const item = rest[i], next = rest[i + 1], then = rest[i + 2];
      if (item.type === "img") { if (usable(item.src)) images.push(item); continue; }
      if (item.type === "a") { buttons.push(item); continue; }
      if (item.type === "h") { if (item.level >= 4) quotes.push(item.text.replace(/^["“]|["”]$/g, "")); else paragraphs.push("## " + item.text); continue; }
      const named = /^(Meaningful for [^:]+?)\s*:\s*([\s\S]+)$/.exec(item.text);
      if (named) cards.push({ ...blank(), title: named[1], text: [named[2]] });
      else if (numbered && NUMBER.test(item.text) && next?.type === "p" && then?.type === "p") { cards.push({ ...blank(), tag: item.text, title: next.text, text: [then.text] }); i += 2; }
      else if (!NUMBER.test(item.text) && (FIGURE.test(item.text) || (figures.length && item.text.length < 16)) && next?.type === "p") { figures.push([item.text, next.text]); i++; }
      else if (/^(Experience|Location|Price)$/.test(item.text) && next?.type === "p") { facts.push([item.text, next.text]); i++; }
      else if (/^Join for$/.test(item.text) && next?.type === "p") i++; // the price again
      else if (item.text === "Limited places" && facts.length) continue; // said in full below
      else if (!NUMBER.test(item.text)) paragraphs.push(item.text.replaceAll("**", ""));
    }

    const heading = `${above.length ? `<p class="camp-eyebrow">${above.map(esc).join(" · ")}</p>` : ""}${title ? `<h2>${esc(title)}</h2>` : ""}`;
    // A second title inside a section starts its own row. Three or more short lines together are a list.
    const prose = (list: string[]) => {
      let out = "";
      for (let i = 0; i < list.length; ) {
        let end = i;
        while (end < list.length && list[end].length < 70 && !/[.!?:”"]$/.test(list[end])) end++;
        if (end - i >= 3) { out += `<ul>${list.slice(i, end).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`; i = end; } else out += lite(ctx, list[i++]);
      }
      return out;
    };
    const next2 = paragraphs.findIndex((p) => p.startsWith("## ")), later = next2 > 0 ? paragraphs.splice(next2) : [];
    // Long text runs in two columns under its title; a short one sits beside it.
    const row = (head: string, list: string[], after = "") => list.length >= 2 ? `<div class="camp-wide">${head}<div class="camp-columns">${prose(list)}</div>${after}</div>` : `<div class="camp-top"><div>${head}</div><div class="camp-text">${prose(list)}${after}</div></div>`;
    const text = prose(paragraphs), second = later.length ? `<div class="camp-second">${row(`<h2>${esc(later[0].slice(3))}</h2>`, later.slice(1))}</div>` : "";
    const actions = buttons.length ? `<div class="btn-row">${buttons.map((b, i) => button(b, !i && !/instagram/i.test(b.href))).join("")}</div>` : "";
    const id = /photo walk/i.test(title) ? ' id="freetour"' : "";
    const grid = cards.length ? `<ul class="camp-cards camp-cards-${cards.length % 3 === 0 ? 3 : 2}">${cards.map((c) => {
      const inner = `${c.photo ? photo(c.photo, c.alt, 750) : ""}${c.tag ? `<small>${esc(c.tag)}</small>` : ""}<h3>${esc(c.title)}</h3>${c.text.map((t) => /^Starting from\b/.test(t) ? `<p class="camp-price">Starting from <b>${esc(t.replace(/^Starting from\s*/, ""))}</b></p>` : `<p>${esc(t)}</p>`).join("")}`;
      const away = c.href && !link(ctx, c.href).startsWith(ctx.base + "/");
      return `<li>${c.href ? `<a class="camp-card" href="${link(ctx, c.href)}"${away ? ' target="_blank" rel="noopener"' : ""}>${inner}<span class="camp-go">${esc(page.slug === "contact" ? (ctx.thai ? "เปิดแผนที่" : "Open map") : more)} ${icon("arrow")}</span></a>` : `<div class="camp-card">${inner}</div>`}</li>`;
    }).join("")}</ul>` : "";
    const numbers = figures.length ? `<dl class="figures">${figures.map(([n, what]) => `<div><dt>${esc(n)}</dt><dd>${esc(what)}</dd></div>`).join("")}</dl>` : "";
    const details = facts.length ? `<dl class="camp-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : "";
    const quote = quotes.map((q) => `<blockquote class="camp-quote">${esc(q)}</blockquote>`).join("");

    // A row of links with drawings around it.
    if (!title && buttons.length >= 2) return `<section class="camp-links">${images[0] ? photo(images[0].src, "", 500) : ""}<div class="btn-row">${buttons.map((b) => button(b)).join("")}</div>${images[1] ? photo(images[1].src, "", 500) : ""}</section>`;
    // Posters: shown whole, and linked where the poster asks to be clicked.
    if (!title && images.length >= 3) {
      const posters = images.map((i) => ({ ...i, to: POSTER_LINKS.find(([match]) => match.test(i.src)) })), linked = posters.filter((p) => p.to), others = posters.filter((p) => !p.to);
      const wide = others.filter((p) => /\/3\.png/.test(p.src)), side = others.filter((p) => !/\/3\.png/.test(p.src));
      return `<section class="story-sec camp"><h2>${esc(paragraphs.join(" ").replaceAll("**", ""))}</h2><ul class="camp-posters">${linked.map((p) => `<li><a href="${p.to![1]}" target="_blank" rel="noopener">${photo(p.src, "ผู้ประกอบการจังหวัด" + p.to![2], 750)}</a></li>`).join("")}</ul>${side.length ? `<div class="camp-pair">${side.map((p) => photo(p.src, p.alt, 750)).join("")}</div>` : ""}${wide.map((p) => `<div class="camp-banner">${photo(p.src, p.alt || "สแกน QR ลงทะเบียนรับสิทธิ์ และแสดงหน้าจอกับพนักงาน", 1500)}</div>`).join("")}</section>`;
    }
    // A closing invitation: one line and a button.
    if (opened && index === stored.length - 1 && !cards.length && !figures.length && !facts.length && !images.length && buttons.length && paragraphs.length <= 1)
      return `<section class="camp-cta"${id}>${heading}${text}${actions}</section>`;
    const first = !opened;
    opened = true;
    const borrowed = spare && !facts.length && !cards.length ? spare : null;
    if (borrowed) spare = null; else if (images.length > 1 && !cards.length) spare = images[1];
    const shown = images.length ? images.slice(0, 1) : borrowed ? [borrowed] : page.slug === "work" && !cards.length && story[storyAt] ? [story[storyAt++]] : [];
    if (shown.length)
      return `<section class="story-sec camp split${first || (storyAt % 2 && !borrowed) ? "" : " split-flip"}"${id}><div class="split-photo">${shown.map((i) => photo(i.src, i.alt)).join("")}</div><div class="split-text">${heading}${text}${actions}</div>${second}${grid}${numbers}${details}${quote}</section>`;
    const reach = first && ways.length ? `<dl class="camp-facts camp-ways">${ways.map((b) => {
      const [, label, value] = /^(Email|LINE OA|Facebook|Instagram|Office Mobile)\s+(.+)$/.exec(b.label) || ["", "", b.label];
      return `<div><dt>${esc(label)}</dt><dd><a href="${link(ctx, b.href)}"${/^https:/i.test(b.href) ? ' target="_blank" rel="noopener"' : ""}>${esc(value)}</a></dd></div>`;
    }).join("")}</dl>` : "";
    const head = details || reach ? `<div class="camp-top camp-even"><div>${heading}<div class="camp-text">${text}${actions}</div></div>${details || reach}</div>` : paragraphs.length ? row(heading, paragraphs, actions) : heading + actions;
    return `<section class="story-sec camp"${id}>${head}${second}${grid}${numbers}${quote}</section>`;
  });
  return sections.join("") + (page.slug === "impacts" ? impactHtml(ctx) + goalsHtml(!!ctx.thai) : "");
}
