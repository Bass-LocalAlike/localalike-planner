// Marks, in a finished page, where a line of Thai text may end: only between words.
//
// A browser breaks Thai lines with its own word list and cuts place names and compound words in the middle.
// Here every Thai word of the visible text is put in <la-w> (site.css: white-space: nowrap) and a <wbr> is put
// between two words that touch, so a line can only end between words or at a space. A text that got marks is
// wrapped in <la-t>: no span rule of the stylesheet applies to these names, and the wrapper keeps a button
// label one flex item. Removing the three tags gives the text back exactly; nothing is added to the words.
//
// Only text between tags is touched. Attributes, <head>, scripts (JSON-LD and data included), styles, comments
// and elements whose text is not laid out as words (see SKIP) stay byte for byte.
import { HAS_THAI, thaiWords } from "./words";

const PARTS = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+|</gi;
/** Elements whose text is left alone. <la-t> is one of them, so a page marked twice does not change. */
const SKIP = /^<(\/?)(head|title|textarea|option|select|datalist|pre|code|kbd|samp|svg|math|noscript|template|la-t)(?=[\s/>])/i;
/** Longer than this is a phrase or an unknown run, not a word: it is left to the browser so it can still wrap on a phone. */
const LONGEST = 16;
/** ๆ and ฯ belong to the word before them, also when written after a space ("ต่าง ๆ"). */
const FOLLOWS = /^[ๆฯ]+$/, THAI_START = /^[\u0e01-\u0e3a\u0e40-\u0e4e]/;

function markText(text: string) {
  const words = thaiWords(text);
  let out = "", marked = false;
  for (let i = 0; i < words.length; ) {
    let unit = words[i++];
    if (!THAI_START.test(unit)) { out += unit; continue; }
    for (;;) {
      // One letter alone is a piece of a word the dictionary does not know ("ททท", "แอป"): it stays with its neighbour.
      if (i < words.length && THAI_START.test(words[i]) && (unit.length === 1 || words[i].length === 1 || FOLLOWS.test(words[i]))) unit += words[i++];
      else if (i + 1 < words.length && words[i] === " " && FOLLOWS.test(words[i + 1])) unit += words[i++] + words[i++];
      else break;
    }
    const whole = unit.length > 1 && unit.length <= LONGEST, more = i < words.length && THAI_START.test(words[i]);
    out += (whole ? `<la-w>${unit}</la-w>` : unit) + (more ? "<wbr>" : "");
    marked ||= whole || more;
  }
  return marked ? `<la-t>${out}</la-t>` : text;
}

// The same sentences come back on every page and every request.
const MEMORY = new Map<string, string>(), MEMORY_ROOM = 8000;

/** Keeps Thai words whole at line ends. Safe to run on a page with no Thai (returns it as it is) and to run twice. */
export function keepThaiWords(html: string) {
  if (!HAS_THAI.test(html)) return html;
  let skip = "";
  return html.replace(PARTS, (part) => {
    if (part.charCodeAt(0) === 60) {
      const tag = part.length > 1 && part.charCodeAt(1) !== 33 ? SKIP.exec(part) : null;
      if (tag) {
        const name = tag[2].toLowerCase();
        if (!skip) { if (!tag[1] && !part.endsWith("/>")) skip = name; }
        else if (tag[1] && name === skip) skip = "";
      }
      return part;
    }
    if (skip || !HAS_THAI.test(part)) return part;
    let marked = MEMORY.get(part);
    if (marked === undefined) {
      marked = markText(part);
      if (part.length <= 2000) {
        if (MEMORY.size >= MEMORY_ROOM) MEMORY.clear();
        MEMORY.set(part, marked);
      }
    }
    return marked;
  });
}
