"use client";
import { useState } from "react";
import {
  contractPrice,

  validatePolicy,
  type Policy,
} from "@/lib/website/group-price";
import type { Variant } from "@/lib/website/programs";
import GroupPricing from "./group-pricing";
const money = (n: number) =>
  "฿" + n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
export default function RateSheet({
  defaultMarkup=20, variants,
  net,
  owner,
  initial,
  start,
  end,
}: {
  defaultMarkup?:number; variants: Variant[];
  net?: Variant[];
  owner: boolean;
  initial?: Policy;
  start: string;
  end: string;
}) {
  const [choice, select] = useState(0),
    [count, setCount] = useState("1"),
    [date, setDate] = useState(
      () =>
        [start, new Date(Date.now() + 25200000).toISOString().slice(0, 10)]
          .sort()
          .pop()!,
    ),
    [policy, setPolicy] = useState(initial),
    [bulk,setBulk]=useState(String(defaultMarkup)),
    [rows,setRows]=useState(()=>net?.map((v,i)=>v.prices.map((n,j)=>{
      const price=variants[i].prices[j];
      return {net:String(n),retail:String(price),markup:String(n?+((price/n-1)*100).toFixed(6):defaultMarkup)};
    })));
  type Row={net:string;retail:string;markup:string};
  function change(r:Row,key:keyof Row,value:string){
    const next={...r,[key]:value};
    if(key==="retail")next.markup=+r.net&&value?String(+((+value/+r.net-1)*100).toFixed(6)):"";
    else next.retail=next.markup!==""&&next.net?String(Math.round(+next.net*(100+ +next.markup))/100):"";
    return next;
  }
  function edit(j:number,key:keyof Row,value:string){
    setRows(rows?.map((row,i)=>i===choice?row.map((r,k)=>k===j?change(r,key,value):r):row));
  }
  const valid=(r:Row)=>Number.isInteger(+r.net)&&+r.net>=1&&+r.net<=500000&&r.markup!==""&&+r.markup>=0&&+r.markup<=10000&&+r.retail>=+r.net&&Math.round(+r.retail*100)/100===+r.retail;
  const invalid=rows?.findIndex(row=>row.some(r=>!valid(r)))??-1;
  const rates=rows?.map(row=>row.map(r=>r.net));
  const v = variants[choice];
  if (!v) return <p className="rate-sheet">No service rates available.</p>;
  const prices=rows?.[choice].map(r=>+r.retail)??v.prices;
  const bulkOK=bulk!==""&&+bulk>=0&&+bulk<=10000;
  function apply(round:boolean){
    if(!confirm(round?"Round all services up to the next ฿10?":"Replace markup for every group size and service?"))return;
    setRows(rows?.map(row=>row.map(r=>round?change(r,"retail",String(Math.ceil(+r.retail/10)*10)):change(r,"markup",bulk))));
  }
  const guests = Number(count);
  let quote: ReturnType<typeof contractPrice>,
    reason = "No confirmed rate for this group size.";
  if (!date || date < start || date > end)
    reason = "Choose a date within the contract period.";
  else
    try {
      quote = contractPrice(
        { ...v, prices },
        guests,
        date,
        validatePolicy(policy, 10000),
      );
    } catch {
      reason = "Review pricing rules or request a custom quote.";
    }
  return (
    <section className="rate-sheet space-y-4">
      <div className="rate-preview" onChange={(e) => e.stopPropagation()}>
        <label>
          Service option
          <select
            disabled={invalid >= 0}
            value={choice}
            onChange={(e) => select(Number(e.target.value))}
          >
            {variants.map((x, i) => (
              <option key={i} value={i}>
                {i + 1}. {x.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Travellers
          <input
            form="preview-only"
            type="number"
            min="1"
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </label>
        <label>
          Travel date
          <input
            form="preview-only"
            type="date"
            min={start}
            max={end}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      <div className="rounded-xl bg-muted p-4" aria-live="polite">

        {quote ? (
          <>
            <strong className="text-xl">
              {money(quote.amount / 100)} total
            </strong>{" "}
            · {money(quote.amount / 100 / guests)} per person{rates && <div>Net {money(Number(rates[choice][quote.index]))} · Gross profit {money(quote.amount/100/guests-Number(rates[choice][quote.index]))} per person</div>}
          </>
        ) : (
          <strong>{reason}</strong>
        )}
      </div>
      <p className="text-sm">
        Per person · {start} – {end}

      </p>
      {owner&&<details className="rate-bulk"><summary>Bulk pricing · {bulk}% default</summary><div className="rate-tools">
        <label>Default markup % <input type="number" name="defaultMarkup" required min="0" max="10000" step="any" value={bulk} onChange={e=>setBulk(e.target.value)}/></label>
        <button type="button" disabled={!bulkOK} onClick={()=>apply(false)}>Apply to all services</button>
        <button type="button" disabled={invalid>=0} onClick={()=>apply(true)}>Round up to multiples of ฿10</button>
      </div></details>}
      <table className="program-rates">
        <thead>
          <tr>
            <th>Travellers</th>
            {net && <th>Partner net ฿</th>}
            {net&&<th>Markup %</th>}
            <th>Retail ฿</th>
            {net&&<th>Base profit</th>}
            <th>Group total</th>
          </tr>
        </thead>
        <tbody>
          {v.bands.map((band, j) => (
            <tr key={band} aria-selected={quote?.index === j}>
              <td data-label="Travellers">
                <button
                  type="button"
                  title="Preview this group size"
                  onClick={() => setCount(band.split("-")[0])}
                >
                  {band}
                </button>
              </td>
              {rows ? <>
                {(["net","markup","retail"] as const).map(key=>{
                  const r=rows[choice][j],label={net:"Partner net ฿",markup:"Markup %",retail:"Retail ฿"}[key];
                  return <td key={key} data-label={label}>{owner?
                    <input aria-label={label+" for "+band+" travellers"} type="number" inputMode="decimal" required
                      min={key==="retail"?r.net:key==="net"?1:0} max={key==="net"?500000:key==="markup"?10000:undefined}
                      step={key==="net"?1:key==="retail"?0.01:"any"} value={r[key]} onChange={e=>edit(j,key,e.target.value)}/>
                    :key==="markup"?Number(r.markup).toFixed(2):money(+r[key])}</td>
                })}
                <td data-label="Base profit">{money(prices[j]-Number(rows[choice][j].net))}</td>
              </>:<td data-label="Retail">{money(prices[j])}</td>}
              <td data-label="Group total">{quote?.index === j ? money(quote.amount / 100) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {owner && (
        <>
          {rows?.map((row,i)=>row.map((r,j)=><input type="hidden" key={i+"-"+j} name={"retail-"+i+"-"+j} value={Math.round(+r.retail*100)}/>))}
          {rates?.map((row, i) =>
            row.map((n, j) => (
              <input
                key={i + "-" + j}
                name={"net-" + i + "-" + j}
                type="hidden"
                value={n}
              />
            )),
          )}
          {invalid >= 0 && (
            <p role="alert">
              Check rates. Retail must cover partner net. Enter whole net amounts from ฿1 to ฿500,000 and retail with up to two decimals.
            </p>
          )}
          <details className="pm-rules"><summary>Pricing rules{policy?.tiers?.length?" · "+policy.tiers.length:""}</summary>
          <small>Applies to all services after markup.</small>
          <GroupPricing contract initial={policy} onChange={setPolicy} /></details>
        </>
      )}
    </section>
  );
}
