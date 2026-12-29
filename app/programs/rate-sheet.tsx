"use client";
import { askConfirm, tell } from "@/components/ui/ask";
import { DateInput } from "@/components/ui/date-input";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2 } from "lucide-react";
import { contractPrice, validatePolicy, type Policy } from "@/lib/website/group-price";
import type { Variant } from "@/lib/website/programs";
import { applyServices, bandRange, type ServiceInput } from "@/lib/programs/services";
import { PriceState, ProgramCosting, useLinked, type About } from "./program-costing";
import { useProgramRecord } from "./record-context";

const money = (n: number) => "฿" + n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
type Band = { key: number; was: number | null; band: string; net: string; retail: string; markup: string };
type Service = { key: number; was: number | null; label: string; pricingId?: string; bands: Band[] };

function change(r: Band, key: "net" | "markup" | "retail", value: string): Band {
  const next = { ...r, [key]: value };
  if (key === "retail") next.markup = +r.net && value ? String(+((+value / +r.net - 1) * 100).toFixed(6)) : "";
  else next.retail = next.markup !== "" && next.net ? String(Math.round(+next.net * (100 + +next.markup)) / 100) : "";
  return next;
}
const input = (services: Service[]): ServiceInput[] =>
  services.map((s) => ({ was: s.was, label: s.label, pricingId: s.pricingId, bands: s.bands.map((b) => ({ was: b.was, band: b.band, net: Number(b.net), retail: Math.round(+b.retail * 1e4) % 100 ? NaN : Math.round(+b.retail * 100) })) }));

export default function RateSheet({ defaultMarkup = 20, variants, net, owner, initial, start: from, end: until, about, costs = false }: {
  defaultMarkup?: number; variants: Variant[]; net?: Variant[]; owner: boolean; initial?: Policy; start: string; end: string; about: About; costs?: boolean;
}) {
  const keys = useRef(1), record = useProgramRecord(), root = useRef<HTMLElement>(null);
  const [choice, select] = useState(0), [count, setCount] = useState("1"), [view, setView] = useState<"prices" | "costs">("prices"), [shaping, setShaping] = useState(false);
  const [start, setStart] = useState(from), [end, setEnd] = useState(until);
  const [date, setDate] = useState(() => [from, new Date(Date.now() + 25200000).toISOString().slice(0, 10)].sort().pop()!);
  const [bulk, setBulk] = useState(String(defaultMarkup));
  const [services, setServices] = useState<Service[] | undefined>(() => net?.map((v, i) => ({ key: -1 - i, was: i, label: v.label, pricingId: v.pricingId, bands: v.bands.map((band, j) => {
    const n = v.prices[j], price = variants[i].prices[j];
    return { key: -1 - j, was: j, band, net: n ? String(n) : "", retail: n ? String(price) : "", markup: String(n ? +((price / n - 1) * 100).toFixed(6) : defaultMarkup) };
  }) })));
  const current = services?.[choice], linked = useLinked(current?.pricingId);

  let problem = "";
  if (owner && services) try { applyServices(net!, input(services)); if (!start || !end || start > end) problem = "Check the contract dates"; } catch (e) { problem = (e as Error).message; }
  // The program's one Save button also saves these, so a problem here stops it and says what to fix.
  const stop = useRef(""); useEffect(() => { stop.current = problem; }, [problem]);
  useEffect(() => {
    const form = root.current?.closest("form");
    const check = (e: Event) => { if (!stop.current) return; e.preventDefault(); e.stopPropagation(); void tell(stop.current + ". Open Pricing to fix it, then save the program again."); };
    form?.addEventListener("submit", check); return () => form?.removeEventListener("submit", check);
  }, []);

  const update = (f: (s: Service[]) => Service[]) => { record.edited(); setServices((s) => s && f(s)); };
  const service = (f: (s: Service) => Service) => update((all) => all.map((s, i) => (i === choice ? f(s) : s)));
  const row = (key: number, f: (b: Band) => Band) => service((s) => ({ ...s, bands: s.bands.map((b) => (b.key === key ? f(b) : b)) }));
  const blank = (band: string): Band => ({ key: keys.current++, was: null, band, net: "", retail: "", markup: bulk || "20" });
  const addService = () => { update((all) => [...all, { key: keys.current++, was: null, label: "", bands: (current?.bands || [{ band: "1" }]).map((b) => blank(b.band)) }]); select(services?.length || 0); setShaping(true); };
  async function removeService() {
    if (!current || !await askConfirm(`Remove “${current.label || "this service"}” from the program? Its prices and any partner prices agreed for it go when you save the program.`, "Remove service", true)) return;
    update((all) => all.filter((_, i) => i !== choice)); select(Math.max(0, choice - 1));
  }
  const addBand = () => service((s) => { const next = (bandRange(s.bands.at(-1)?.band || "0")?.[1] || 0) + 1; return { ...s, bands: [...s.bands, blank(String(next))] }; });

  const bulkOK = bulk !== "" && +bulk >= 0 && +bulk <= 10000;
  async function apply(round: boolean) {
    if (!await askConfirm(round ? "Round all services up to the next ฿10?" : "Replace markup for every group size and service?", round ? "Round up" : "Replace markup")) return;
    update((all) => all.map((s) => ({ ...s, bands: s.bands.map((r) => (round ? change(r, "retail", String(Math.ceil(+r.retail / 10) * 10)) : change(r, "markup", bulk))) })));
  }

  // ---- Prices from the linked costing ----
  const compare = (kind: "net" | "retail") => {
    const book = kind === "net" ? linked?.partner : linked?.retail, rows = (current?.bands || []).map((b) => ({ key: b.key, now: Number(b[kind]) || 0, price: linked ? linked.at(book, b.band) : null })), known = rows.filter((r) => r.price !== null), rated = known.filter((r) => r.now > 0), sum = (f: (r: (typeof rows)[number]) => number) => rated.reduce((n, r) => n + f(r), 0);
    return { name: book?.name || "", rows, known: known.length, moved: known.filter((r) => r.price !== r.now), percent: rated.length ? (sum((r) => r.price!) / sum((r) => r.now) - 1) * 100 : null };
  };
  const partner = compare("net"), retail = compare("retail"), size = (n: number) => `${n} group ${n === 1 ? "size" : "sizes"}`, shift = (p: number | null) => (p === null || Math.abs(p) < 0.05 ? "" : `${Math.abs(p).toFixed(1)}% ${p < 0 ? "lower" : "higher"} than now`);
  async function use(kind: "net" | "retail") {
    const c = kind === "net" ? partner : retail, what = kind === "net" ? "partner net" : "retail";
    if (!await askConfirm(`Use the ${c.name} price as ${what}? ${size(c.moved.length)} will change${shift(c.percent) ? `, on average ${shift(c.percent)}` : ""}.${kind === "net" ? " Retail follows each markup." : ""} The website changes only when you save the program.`, "Use these prices")) return;
    const to = new Map(c.moved.map((r) => [r.key, r.price!]));
    service((s) => ({ ...s, bands: s.bands.map((b) => (to.has(b.key) ? change(b, kind, String(to.get(b.key))) : b)) }));
  }

  const shown = current ? { label: current.label, bands: current.bands.map((b) => b.band), prices: current.bands.map((b) => +b.retail) } : services ? undefined : variants[choice];
  const guests = Number(count);
  let quote: ReturnType<typeof contractPrice>, reason = "No confirmed rate for this group size.";
  if (!date || date < start || date > end) reason = "Choose a date within the contract period.";
  else if (shown) try { quote = contractPrice(shown, guests, date, validatePolicy(initial, 10000)); } catch { reason = "Review pricing rules or request a custom quote."; }
  const each = quote ? quote.amount / 100 / guests : 0, names = services || variants, cols = ["net", "markup", "retail"] as const, head = { net: "Partner net ฿", markup: "Markup %", retail: "Retail ฿" };

  return (
    <section className="rate-sheet space-y-4" ref={root}>
      {costs && <div className="rate-views" role="group" aria-label="Pricing">{([["prices", "Selling prices"], ["costs", "Costs and calculation"]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</div>}
      {owner && services && <><input type="hidden" name="services" value={JSON.stringify(input(services))} /><input type="hidden" name="start" value={start} /><input type="hidden" name="end" value={end} /></>}
      {costs && record.slot && services && createPortal(<div className="program-costs" hidden={view !== "costs"} onChange={(e) => e.stopPropagation()}>
        <ProgramCosting about={about} owner={owner} choice={choice} select={select} onDirty={record.costs} link={(pricingId) => service((s) => ({ ...s, pricingId }))}
          services={services.map((s) => ({ label: s.label, pricingId: s.pricingId, bands: s.bands.map((b) => b.band), prices: s.bands.map((b) => Number(b.net) || 0) }))} />
      </div>, record.slot)}
      <div hidden={view !== "prices"} className="space-y-4">
        {names.length > 0 && <div className="rate-preview" onChange={(e) => e.stopPropagation()}>
          <label>Service option
            <select value={choice} onChange={(e) => select(Number(e.target.value))}>{names.map((x, i) => <option key={i} value={i}>{i + 1}. {x.label || "New service"}</option>)}</select>
          </label>
          <label>Travellers
            <input form="preview-only" type="number" min="1" value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
          <label>Travel date
            <DateInput form="preview-only" type="date" min={start} max={end} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>}
        <div className="pm-quote">
          <div aria-live="polite">
            {quote ? <><strong className="text-xl">{money(quote.amount / 100)} total</strong> · {money(each)} per person{current && <div>Net {money(+current.bands[quote.index].net)} · Gross profit {money(each - +current.bands[quote.index].net)} per person</div>}</> : <strong>{names.length ? reason : "No service rates available."}</strong>}
          </div>
          <div className="pm-terms">
            <p>Per person · {start} – {end}</p>
            {owner && <details className="rate-bulk"><summary>Bulk pricing · {bulk}% default</summary><div className="rate-tools">
              <label>Default markup % <input type="number" name="defaultMarkup" required min="0" max="10000" step="any" value={bulk} onChange={(e) => setBulk(e.target.value)} /></label>
              <button type="button" disabled={!bulkOK} onClick={() => apply(false)}>Apply to all services</button>
              <button type="button" disabled={!!problem} onClick={() => apply(true)}>Round up to multiples of ฿10</button>
            </div></details>}
          </div>
        </div>
        {owner && services && <div className="rate-tools rate-shape">
          <button type="button" aria-expanded={shaping} onClick={() => setShaping(!shaping)}>{shaping ? "Done with services and sizes" : "Edit services, group sizes and dates"}</button>
          {shaping && <><button type="button" onClick={addService}><Plus size={15} aria-hidden />Add service</button>{current && <button type="button" onClick={removeService}><Trash2 size={15} aria-hidden />Remove this service</button>}
            <div className="rate-names">
              {current && <label>Service name<input value={current.label} maxLength={300} onChange={(e) => service((s) => ({ ...s, label: e.target.value }))} /></label>}
              <label>Contract starts<DateInput type="date" value={start} onChange={(e) => { record.edited(); setStart(e.target.value); }} /></label>
              <label>Contract ends<DateInput type="date" value={end} onChange={(e) => { record.edited(); setEnd(e.target.value); }} /></label>
            </div></>}
        </div>}
        {costs && current && <div className="rate-link pp" onChange={(e) => e.stopPropagation()}>
          {linked ? <>
            <p>Costing: <strong>{linked.product.name}</strong> · {linked.variant.name}</p>
            <p className="pp-soft">{partner.known ? (partner.moved.length ? `Partner net differs from the ${partner.name} price for ${partner.moved.length} of ${size(partner.known)}.` : `Partner net matches the ${partner.name} price.`) : `No ${partner.name} price covers these group sizes.`} {retail.known > 0 && (retail.moved.length ? `The ${retail.name} price differs from retail for ${retail.moved.length} of ${size(retail.known)}${shift(retail.percent) ? `, on average ${shift(retail.percent)}` : ""}.` : `Retail matches the ${retail.name} price.`)}</p>
            <PriceState linked={linked} />
            <div className="pp-actions">{owner && <><button type="button" className="pp-btn is-small" disabled={!partner.moved.length} onClick={() => use("net")}>Use {partner.name || "DMC"} as partner net</button><button type="button" className="pp-btn is-small" disabled={!retail.moved.length} onClick={() => use("retail")}>Use {retail.name || "FIT"} as retail</button></>}<button type="button" className="pp-btn is-small" onClick={() => setView("costs")}>{owner ? "Edit costs" : "Open costs"}</button></div>
          </> : <p className="pp-note">{current.pricingId ? "Loading the linked costing…" : "No costing is linked to this service, so these prices are typed by hand."}<button type="button" className="pp-btn is-small" onClick={() => setView("costs")}>{current.pricingId || !owner ? "Open costs" : "Link a costing"}</button></p>}
        </div>}
        {shown && <table className="program-rates">
          <thead><tr><th>Travellers</th>{current && <><th>Partner net ฿</th><th>Markup %</th></>}<th>Retail ฿</th>{current && <th>Base profit</th>}<th>Group total</th></tr></thead>
          <tbody>
            {shown.bands.map((band, j) => {
              const r = current?.bands[j], total = <td data-label="Group total">{quote?.index === j ? money(quote.amount / 100) : "—"}</td>;
              return <tr key={r?.key ?? band} aria-selected={quote?.index === j}>
                <td data-label="Travellers">{shaping && r ? <span className="rate-band"><input aria-label={`Group size ${j + 1}, for example 4 or 4-6`} aria-invalid={!bandRange(band) || undefined} value={band} onChange={(e) => row(r.key, (b) => ({ ...b, band: e.target.value }))} /><button type="button" aria-label={`Remove group size ${band}`} onClick={() => service((s) => ({ ...s, bands: s.bands.filter((b) => b.key !== r.key) }))}><Trash2 size={14} /></button></span>
                  : <button type="button" title="Preview this group size" onClick={() => setCount(band.split("-")[0])}>{band}</button>}</td>
                {r ? <>{cols.map((key) => {
                  const from = key === "markup" ? undefined : (key === "net" ? partner : retail).rows[j], book = key === "net" ? partner.name : retail.name;
                  return <td key={key} data-label={head[key]}>{owner ? <input aria-label={`${head[key]} for ${band} travellers`} type="number" inputMode="decimal" min="0" step="any" value={r[key]} onChange={(e) => row(r.key, (b) => change(b, key, e.target.value))} /> : key === "markup" ? Number(r.markup).toFixed(2) : money(+r[key])}
                    {from && from.price !== null && <small className={from.price === from.now ? "" : "is-other"}>{book} {from.price.toLocaleString("en-GB")}</small>}</td>;
                })}<td data-label="Base profit">{money(+r.retail - +r.net)}</td></> : <td data-label="Retail">{money(shown.prices[j])}</td>}
                {total}
              </tr>;
            })}
          </tbody>
        </table>}
        {shaping && current && <div className="rate-tools"><button type="button" onClick={addBand}><Plus size={15} aria-hidden />Add group size</button></div>}
        {problem && <p role="alert">{problem}.</p>}
      </div>
    </section>
  );
}
