// The languages added on 22 December 2026. Each keeps everything in one file, lib/website/languages/<code>.json:
// `strings` (English text -> this language, for menus, buttons, page text and category/activity/region names),
// `content` (lines in the order of content/en.json) and `dates` (the five date-picker words, also copied into site.js).
// This file imports nothing from model.ts, so attractions.ts and regions.ts can read it while model.ts loads.
import ar from "./languages/ar.json";
import bg from "./languages/bg.json";
import ca from "./languages/ca.json";
import cs from "./languages/cs.json";
import da from "./languages/da.json";
import de from "./languages/de.json";
import el from "./languages/el.json";
import es from "./languages/es.json";
import et from "./languages/et.json";
import fi from "./languages/fi.json";
import fr from "./languages/fr.json";
import he from "./languages/he.json";
import hr from "./languages/hr.json";
import hu from "./languages/hu.json";
import id from "./languages/id.json";
import it from "./languages/it.json";
import lt from "./languages/lt.json";
import lv from "./languages/lv.json";
import nl from "./languages/nl.json";
import no from "./languages/no.json";
import pl from "./languages/pl.json";
import pt from "./languages/pt.json";
import ro from "./languages/ro.json";
import sk from "./languages/sk.json";
import sl from "./languages/sl.json";
import sr from "./languages/sr.json";
import sv from "./languages/sv.json";
import tr from "./languages/tr.json";
import uk from "./languages/uk.json";

import { EXTRA_CODES, type ExtraCode } from "./language-names";
export { EXTRA_CODES, BASE_CODES, RTL_CODES, namesFrom, withExtraNames, type ExtraCode } from "./language-names";

type Pack = { strings: Record<string, string>; content: string[]; dates: string[] };
export const EXTRA: Record<ExtraCode, Pack> = { ar, bg, ca, cs, da, de, el, es, et, fi, fr, he, hr, hu, id, it, lt, lv, nl, no, pl, pt, ro, sk, sl, sr, sv, tr, uk };
export const EXTRA_STRINGS = Object.fromEntries(EXTRA_CODES.map((code) => [code, EXTRA[code].strings])) as Record<ExtraCode, Record<string, string>>;
export const EXTRA_CONTENT = Object.fromEntries(EXTRA_CODES.map((code) => [code, EXTRA[code].content])) as Record<ExtraCode, string[]>;
