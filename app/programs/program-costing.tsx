"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Price, Product, RequestData, Variant } from "@/lib/pricing/model";
import { bandPrice, linkedPrices, suggestCostings, type BookPrices } from "@/lib/pricing/program-link";
import { bandRange } from "@/lib/programs/services";
import { CostEditor } from "../products-pricing/cost-editor";
import { Pick, PricingInline, say, usePricing, usePricingMaybe, usePricingState, useSave } from "../products-pricing/kit";
import { DecideForm, ProductForm, PublishForm } from "../products-pricing/records";
import "../products-pricing/pricing.css";

export type About = { slug: string; title: string; region: string; place: string };
export type SheetService = { label: string; pricingId?: string; bands: string[]; prices: number[] };

/** The price lists behind a service: DMC is the partner net, FIT is the retail price. */
export function useLinked(id?: string) {
  const c = usePricingMaybe();
  return useMemo(() => {
    const variant = c && id ? c.get<Variant>(id) : undefined, product = variant && c!.get<Product>(variant.parent); if (!c || !variant || !product) return null;
    const prices = c.of<Price>("price", true), books = linkedPrices(product, variant, prices, c.world), partner = books.find((b) => b.id === "dmc") || books[0], retail = books.find((b) => b.id === "fit") || books[1], mine = new Set(prices.filter((p) => p.data.variantId === variant.id).map((p) => p.id));
    return { variant, product, partner, retail, at: (book: BookPrices | undefined, band: string) => bandPrice(book?.list, variant.data.tiers, band), waiting: c.of<RequestData>("request").filter((q) => q.status === "waiting" && mine.has(q.data.target)), moved: books.reduce((n, b) => n + b.moved, 0), listed: books.some((b) => b.list) };
  }, [c, id]);
}
export type Linked = NonNullable<ReturnType<typeof useLinked>>;

/** What still has to happen before new costs become a price that can be used here. */
export function PriceState({ linked }: { linked: Linked }) {
  const { open, can } = usePricing(), { waiting, moved, listed, variant, product } = linked;
  if (waiting.length) return <p className="pp-note is-warn">{waiting.length} new price {waiting.length === 1 ? "list is" : "lists are"} waiting for approval. The prices in use stay until then.{waiting.map((q) => <button key={q.id} type="button" className="pp-btn is-small" onClick={() => open({ title: q.name, size: "l", render: () => <DecideForm id={q.id} /> })}>{can.approve === "edit" ? "Review" : "View"} {q.name}</button>)}</p>;
  if (!moved && listed) return null;
  return <p className="pp-note">{listed ? "The costs now give other prices than the price list in use." : "There is no price list in use yet."}{can.prices === "edit" && <button type="button" className="pp-btn is-small" onClick={() => open({ title: `New prices for ${product.name}`, note: variant.name, size: "xl", render: () => <PublishForm variants={[variant.id]} /> })}>{listed ? "Publish the new prices" : "Publish prices"}</button>}</p>;
}

export function ProgramCosting({ about, services, choice, select, owner, link, onDirty }: { about: About; services: SheetService[]; choice: number; select: (i: number) => void; owner: boolean; link: (id: string | undefined) => void; onDirty: (on: boolean) => void }) {
  const c = usePricingMaybe(), { error, retry } = usePricingState(), s = services[choice];
  if (!c) return error ? <p className="pp-note is-bad" role="alert">{error}<button type="button" className="pp-btn is-small" onClick={retry}>Try again</button></p> : <p className="pp-empty" aria-busy="true">Loading costs…</p>;
  return <>
    {services.length > 1 && <label className="pp-field"><span>Service</span><Pick value={String(choice)} onChange={(v) => select(Number(v))} options={services.map((x, i): [string, string] => [String(i), `${i + 1}. ${x.label || "New service"}`])} /></label>}
    {s ? <Costing key={choice} about={about} service={s} others={services} owner={owner} link={link} onDirty={onDirty} /> : <p className="pp-empty">Add a service first, under Selling prices.</p>}
  </>;
}

function Costing({ about, service, others, owner, link, onDirty }: { about: About; service: SheetService; others: SheetService[]; owner: boolean; link: (id: string | undefined) => void; onDirty: (on: boolean) => void }) {
  const { open, can } = usePricing(), linked = useLinked(service.pricingId), [turn, setTurn] = useState(0), [choosing, setChoosing] = useState(false);
  const again = useCallback(() => setTurn((n) => n + 1), []);
  // Leaving an unfinished costing keeps its draft on this device, and it is offered again when it is reopened.
  useEffect(() => () => onDirty(false), [onDirty]);
  if (!linked || choosing) return <LinkForm about={about} service={service} others={others} owner={owner} link={(id) => { link(id); setChoosing(false); onDirty(false); }} back={choosing ? () => setChoosing(false) : undefined} />;
  const { variant, product } = linked;
  return <>
    <div className="pp-tools"><p><strong>{product.name}</strong><small>{variant.name}</small></p><div className="pp-actions">
      {can.products !== "none" && <button type="button" className="pp-btn is-small" onClick={() => open({ title: `Edit ${product.name}`, size: "l", render: () => <ProductForm id={product.id} /> })}>Costing details</button>}
      {owner && <button type="button" className="pp-btn is-small" onClick={() => setChoosing(true)}>Change costing</button>}
    </div></div>
    <PriceState linked={linked} />
    <PricingInline onDirty={onDirty} onClose={again}><CostEditor key={variant.id + ":" + turn} subject={{ type: "variant", id: variant.id }} /></PricingInline>
  </>;
}

function LinkForm({ about, service, others, owner, link, back }: { about: About; service: SheetService; others: SheetService[]; owner: boolean; link: (id: string | undefined) => void; back?: () => void }) {
  const { of, get, act, can, byId } = usePricing(), S = useSave(), [pick, setPick] = useState(service.pricingId || ""), variants = of<Variant>("variant"), products = useMemo(() => new Map(of<Product>("product").map((p) => [p.id, p])), [of]);
  const found = useMemo(() => suggestCostings(service, about.title, products, variants, of<Price>("price", true)), [service, about.title, products, variants, of]);
  const sizes = service.bands.map(bandRange), ready = !!service.label.trim() && sizes.length > 0 && sizes.every(Boolean);
  if (!owner) return <p className="pp-empty">No costing is linked to this service yet.</p>;
  /** Group sizes start as the program's own. Costs stay empty until someone enters them. */
  const create = () => S.run(async () => {
    const sister = others.map((x) => x.pricingId && get<Variant>(x.pricingId)).find(Boolean);
    const product = (sister && get<Product>(sister.parent)) || (await act({ action: "save", kind: "product", name: about.title, data: { nameEn: about.title, region: about.region, destination: about.place, websiteSlug: about.slug, lines: [], patches: {}, templates: [], policy: {} }, reason: "Costing started from the tour program" }))[0];
    const [variant] = await act({ action: "save", kind: "variant", parent: product.id, name: service.label, data: { tiers: sizes.map((r) => ({ id: "p" + r!.join("-"), min: r![0], max: r![1], label: r![0] === r![1] ? String(r![0]) : r!.join("–") })), lines: [], patches: {} }, reason: "Costing started from the tour program" });
    say("Costing created. Add its costs here."); link(variant.id);
  });
  return <div className="pp-body">
    {service.pricingId && !byId.has(service.pricingId) && <p className="pp-note is-warn">The linked costing is not available. Choose it again.</p>}
    <p>Which costing in Products &amp; Pricing belongs to <strong>{service.label || "this service"}</strong>?</p>
    {!!found.length && <><h3>Possible matches</h3><p className="pp-soft">Found by comparing partner net with DMC prices. Check that it is the same tour before linking.</p>
      <ul className="pp-list">{found.map((f) => <li key={f.variant.id}><button type="button" onClick={() => link(f.variant.id)}><span><strong>{f.product.name}</strong><small>{f.variant.name}</small></span><em>{f.matched} of {f.total} prices match</em></button></li>)}</ul></>}
    <label className="pp-field"><span>{found.length ? "Or choose another" : "Choose a costing"}</span><Pick value={pick} onChange={setPick} blank="Choose a product and variant" options={variants.flatMap((v): [string, string][] => { const p = products.get(v.parent); return p ? [[v.id, `${p.name} · ${v.name}`]] : []; }).sort((a, b) => a[1].localeCompare(b[1]))} /></label>
    {S.error && <p className="pp-note is-bad" role="alert">{S.error}</p>}
    <div className="pp-actions"><button type="button" className="pp-btn is-primary" disabled={!pick || pick === service.pricingId} onClick={() => link(pick)}>Link this costing</button>
      {can.products === "edit" && can.costs === "edit" && <button type="button" className="pp-btn" disabled={S.busy || !ready} onClick={() => void create()}>{S.busy ? "Creating…" : "Start a new costing"}</button>}
      {service.pricingId && <button type="button" className="pp-btn" onClick={() => link(undefined)}>Remove the link</button>}
      {back && <button type="button" className="pp-btn" onClick={back}>Back</button>}</div>
    {!ready && <p className="pp-soft">Name the service and check its group sizes to start a new costing.</p>}
  </div>;
}
