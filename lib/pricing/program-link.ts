import { bandRange } from "../programs/services";
import { tierFor, type Tier } from "./engine";
import { currentPrice, variantMatrix, type Price, type Product, type Rec, type Variant, type World } from "./model";

// How a tour program's service reads its costing. The program keeps the variant's id; prices are never copied by themselves.

type ById = Record<string, number | null | undefined>;
export type BookPrices = { id: string; name: string; /** The approved or imported price list in use, by group size id. */ list: ById | null; /** What the costs give now. */ calc: ById; /** Group sizes where the costs give another price than the list. */ moved: number };

/** One price for a program group size such as 4-6: the highest price of the sizes inside it. Null when any of them has no price. */
export function bandPrice(prices: ById | null | undefined, tiers: Tier[], band: string): number | null {
  const range = bandRange(band); if (!prices || !range) return null;
  let top: number | null = null;
  for (let n = range[0]; n <= range[1]; n++) { const tier = tierFor(tiers, n), price = tier && prices[tier.id]; if (typeof price !== "number") return null; if (top === null || price > top) top = price; }
  return top;
}
export function linkedPrices(product: Rec<Product>, variant: Rec<Variant>, prices: Rec<Price>[], world: World, date?: string): BookPrices[] {
  const rows = variantMatrix(product, variant, world, date);
  return world.settings.books.filter((b) => !b.off).map((b) => {
    const list = currentPrice(prices, variant.id, b.id, date)?.data.prices || null, calc: ById = Object.fromEntries(rows.map((r) => [r.tier.id, r.books[b.id]?.price ?? null]));
    return { id: b.id, name: b.name, list, calc, moved: rows.filter((r) => calc[r.tier.id] !== null && calc[r.tier.id] !== (list?.[r.tier.id] ?? null)).length };
  });
}
export type Suggestion = { variant: Rec<Variant>; product: Rec<Product>; matched: number; total: number };
/** Costings whose DMC prices agree with the service's partner net. A person confirms the match; a similar name alone is never enough. */
export function suggestCostings(service: { bands: string[]; prices: number[] }, title: string, products: Map<string, Rec<Product>>, variants: Rec<Variant>[], prices: Rec<Price>[], book = "dmc", date?: string): Suggestion[] {
  const rated = service.bands.map((band, i) => ({ band, net: service.prices[i] })).filter((b) => b.net > 0), words = (t: string) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3)), own = words(title);
  if (!rated.length) return [];
  return variants.flatMap((variant) => {
    const product = products.get(variant.parent), list = currentPrice(prices, variant.id, book, date)?.data.prices; if (!product || !list) return [];
    const matched = rated.filter((b) => bandPrice(list, variant.data.tiers, b.band) === b.net).length, near = [...words(product.name)].filter((w) => own.has(w)).length;
    return matched * 2 >= rated.length ? [{ near, found: { variant, product, matched, total: rated.length } }] : [];
  }).sort((a, b) => b.found.matched - a.found.matched || b.near - a.near).slice(0, 4).map((s) => s.found);
}
