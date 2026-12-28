// Thai word segmentation for the public website: where a line of Thai text may end.
//
// A TypeScript port of PyThaiNLP's "newmm" tokenizer (pythainlp/tokenize/newmm.py and tcc_p.py, Apache-2.0;
// see NOTICE.md): dictionary-based maximal matching whose cuts may only fall on Thai Character Cluster (TCC)
// boundaries, so a consonant is never parted from its vowels and tone marks. Text the dictionary does not know
// is kept in one piece up to the next place where a known word starts.
//
// The dictionary is PyThaiNLP's word list (words-data.ts) plus our own names (extra-words.ts).
// Nothing is built when this file loads: a Worker has little time to start, so the dictionary is unpacked on
// the first Thai text that needs it.
import { EXTRA_WORDS } from "./extra-words";
import { PACKED_WORDS } from "./words-data";

/** Thai letters, vowels and marks: what a Thai word is made of. Not ฿, Thai digits or ๏ ๚ ๛. */
const THAI = "\\u0e01-\\u0e3a\\u0e40-\\u0e4e";
export const HAS_THAI = new RegExp(`[${THAI}]`);
const RUNS = new RegExp(`[${THAI}]+|[^${THAI}]+`, "g");

// ---- Thai Character Clusters (rules of pythainlp/tokenize/tcc_p.py) ----
const TCC_RULES = `
เc็ck
เcctาะk
เccีtยะk
เccีtย(?=[เ-ไก-ฮ]|$)k
เcc็ck
เcิc์ck
เcิtck
เcีtยะ?k
เcืtอะ?k
เc[ิีุู]tย(?=[เ-ไก-ฮ]|$)k
เctา?ะ?k
cัtวะk
c[ัื]tc[ุิะ]?k
c[ิุู]์
c[ะ-ู]tk
cรรc์
c็
ct[ะาำ]?k
ck
แc็c
แcc์
แctะ
แcc็c
แccc์
โctะ
[เ-ไ]ct
ก็
อึ
หึ
`.trim().split(/\s+/).join("|");
let tccPattern: RegExp | undefined;
const tcc = () =>
  (tccPattern ||= new RegExp(
    TCC_RULES.replace(/k/g, "(?:cc?[dิ]?[์])?").replace(/c/g, "[ก-ฮ]").replace(/t/g, "[่-๋]?").replace(/d/g, "ูุ"),
    "y",
  ));

/** valid[i] is 1 where a word may end: after a whole cluster. */
function clusterEnds(text: string) {
  const valid = new Uint8Array(text.length + 1), pattern = tcc();
  for (let at = 0; at < text.length; ) {
    pattern.lastIndex = at;
    at = pattern.test(text) && pattern.lastIndex > at ? pattern.lastIndex : at + 1;
    valid[at] = 1;
  }
  return valid;
}

// ---- Dictionary: a trie in flat arrays ----
// Words arrive sorted, each with the count of leading characters it shares with the word before, so the trie is
// laid out in one pass: a node's first child is always the next node, and `next` points to its next sibling.
type Trie = { char: Uint16Array; next: Int32Array; flag: Uint8Array; roots: Int32Array };
const WORD = 1, PARENT = 2, FIRST = 0x0e00;

function buildTrie(size: number, each: (add: (shared: number, rest: string) => void) => void): Trie {
  const char = new Uint16Array(size + 1), next = new Int32Array(size + 1), flag = new Uint8Array(size + 1), roots = new Int32Array(128);
  const path: number[] = []; // node of each character of the word before
  let used = 1; // node 0 means "none"
  each((shared, rest) => {
    for (let i = 0; i < rest.length; i++) {
      const depth = shared + i, node = used++, code = rest.charCodeAt(i);
      char[node] = code;
      if (i === 0 && depth < path.length) next[path[depth]] = node; // sibling of the word before at this depth
      else if (depth > 0) flag[path[depth - 1]] |= PARENT;
      if (depth === 0) roots[code - FIRST] = node;
      path[depth] = node;
    }
    path.length = shared + rest.length;
    if (path.length) flag[path[path.length - 1]] |= WORD;
  });
  return { char, next, flag, roots };
}

let tries: Trie[] | undefined;
function dictionary() {
  if (tries) return tries;
  const main = buildTrie(PACKED_WORDS.length, (add) => {
    // An entry starts with an ASCII character; Thai letters never are, so no separator is needed.
    for (let at = 0, end = 1; at < PACKED_WORDS.length; at = end, end = at + 1) {
      while (end < PACKED_WORDS.length && PACKED_WORDS.charCodeAt(end) >= FIRST) end++;
      add(PACKED_WORDS.charCodeAt(at) - 48, PACKED_WORDS.slice(at + 1, end));
    }
  });
  const whole = new RegExp(`^[${THAI}]{2,}$`), extra = [...new Set(EXTRA_WORDS.split(/\s+/).filter((word) => whole.test(word)))].sort();
  const ours = buildTrie(extra.reduce((sum, word) => sum + word.length, 0), (add) => {
    let before = "";
    for (const word of extra) {
      let shared = 0;
      while (shared < before.length && shared < word.length && before[shared] === word[shared]) shared++;
      add(shared, word.slice(shared));
      before = word;
    }
  });
  return (tries = [main, ours]);
}

/** Ends of every dictionary word that starts at `from` and ends on a cluster boundary, nearest first. */
function wordEnds(text: string, from: number, valid: Uint8Array, out: number[]) {
  out.length = 0;
  for (const { char, next, flag, roots } of dictionary()) {
    let node = roots[text.charCodeAt(from) - FIRST] || 0;
    for (let at = from; node; ) {
      at++;
      if (flag[node] & WORD && valid[at] && !out.includes(at)) out.push(at);
      if (at >= text.length || !(flag[node] & PARENT)) break;
      const code = text.charCodeAt(at);
      for (node++; node && char[node] !== code; ) node = next[node];
    }
  }
  return out.length > 1 ? out.sort((a, b) => a - b) : out;
}

const CONSONANT = (code: number) => code >= 0x0e01 && code <= 0x0e2e;
/** newmm's limit on how many candidate words it weighs before it settles the text so far. */
const MAX_GRAPH = 50;

/** Cuts one run of Thai letters. Returns where each word ends. */
function cutRun(text: string): number[] {
  const size = text.length, valid = clusterEnds(text), cuts: number[] = [], found: number[] = [];
  const graph = new Map<number, number[]>();
  let open = [0], done = 0, weighed = 0; // open: places a word may start, lowest first
  while (open[0] < size) {
    const begin = open.shift()!;
    const ends: number[] = [];
    for (const end of wordEnds(text, begin, valid, found)) {
      ends.push(end);
      if (!open.includes(end)) {
        let i = open.length;
        while (i > 0 && open[i - 1] > end) i--;
        open.splice(i, 0, end);
      }
      if (++weighed > MAX_GRAPH) break;
    }
    graph.set(begin, ends);
    if (open.length === 1) {
      // Every way of reading the text so far meets here: take the one with the fewest words. Where two ways
      // have as few, the longer word goes first ("ทดแทน|ที่", not "ทด|แทนที่"): newmm tries the shorter one
      // first, which more often leaves a line ending inside a word.
      const goal = open[0], from = new Map<number, number>([[done, -1]]), queue = [done];
      let last = -1;
      search: for (let i = 0; i < queue.length; i++) {
        const ends = graph.get(queue[i]) || [];
        for (let k = ends.length - 1; k >= 0; k--) {
          const end = ends[k];
          if (end === goal) { last = queue[i]; break search; }
          if (!from.has(end)) { from.set(end, queue[i]); queue.push(end); }
        }
      }
      const path = [goal];
      for (let at = last; at > done; at = from.get(at)!) path.push(at);
      for (let i = path.length - 1; i >= 0; i--) cuts.push(path[i]);
      done = goal; graph.clear(); weighed = 0;
    } else if (open.length === 0) {
      // No known word starts here: keep everything up to the next place where a real word starts.
      let end = size;
      for (let at = begin + 1; at < size; at++) {
        if (!valid[at]) continue;
        // A "word" of one or two bare consonants is too weak a sign that the unknown word has ended.
        if (wordEnds(text, at, valid, found).some((stop) => stop - at > 2 || !CONSONANT(text.charCodeAt(at)) || !CONSONANT(text.charCodeAt(stop - 1)))) { end = at; break; }
      }
      cuts.push(end);
      done = end; open = [end]; graph.clear(); weighed = 0;
    }
  }
  return cuts;
}

// Sentences repeat across pages (menus, footers, buttons), so each run of Thai letters is cut once.
const MEMORY = new Map<string, number[]>(), MEMORY_ROOM = 20000;
/** Vowels and marks written above, below or after their consonant. */
const MARK = /[\u0e30-\u0e3a\u0e45\u0e47-\u0e4e]/;
function cutsOf(run: string) {
  let cuts = MEMORY.get(run);
  if (!cuts) {
    // Mistyped text (a doubled tone mark) falls outside the cluster rules: a mark still never starts a word.
    cuts = cutRun(run).filter((end) => !MARK.test(run[end] || ""));
    if (MEMORY.size >= MEMORY_ROOM) MEMORY.clear();
    MEMORY.set(run, cuts);
  }
  return cuts;
}

/**
 * Splits text into words. Thai runs are cut with the dictionary; everything else (Latin, digits, spaces,
 * punctuation) is returned as it is, one piece per run. Joining the result gives the text back unchanged.
 */
export function thaiWords(text: string): string[] {
  if (!HAS_THAI.test(text)) return text ? [text] : [];
  const words: string[] = [];
  for (const run of text.match(RUNS) || []) {
    if (!HAS_THAI.test(run)) { words.push(run); continue; }
    let from = 0;
    for (const end of cutsOf(run)) { words.push(run.slice(from, end)); from = end; }
  }
  return words;
}
