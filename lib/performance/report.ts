// Only aggregate public program keys, never quote titles, contact or order identifiers.
export const reportSQL = `
WITH sources AS (
 SELECT order_id, CASE WHEN count(*)=1 THEN min(replace(kind,'cancelled-','')) ELSE 'unknown' END source
 FROM website_requests WHERE order_id<>'' GROUP BY order_id
), facts AS (
 SELECT o.trip_slug slug, o.travel_date day,
 CASE WHEN s.source='individual' THEN 'standard' WHEN s.source='interest' THEN 'join' WHEN s.source='unknown' THEN 'unknown'
 WHEN s.source IS NOT NULL OR o.trip_slug IN ('private','corporate') THEN 'private'
 ELSE coalesce(t.type,'unknown') END flow,
 CASE WHEN o.payment='paid' AND o.handling<>'cancelled' THEN 1 ELSE 0 END paid,
 o.quantity qty, o.amount amount, upper(o.currency) currency,
 CASE WHEN o.payment='review' AND o.handling<>'cancelled' THEN 1 ELSE 0 END review,
 0 interest,0 enquiries,0 converted, o.attribution attribution
 FROM website_orders o LEFT JOIN sources s ON s.order_id=o.id LEFT JOIN trip_types t ON t.trip_slug=o.trip_slug
 WHERE o.payment IN ('paid','review') AND o.handling<>'cancelled'
 UNION ALL
 SELECT coalesce(nullif(r.slug,''),r.kind),r.day,CASE WHEN r.kind='individual' THEN 'standard' WHEN r.kind='interest' THEN 'join' ELSE 'private' END,
 0,0,0,'',0,CASE WHEN r.kind='interest' THEN r.guests ELSE 0 END,1,
 CASE WHEN o.payment='paid' AND o.handling<>'cancelled' THEN 1 ELSE 0 END,r.attribution
 FROM website_requests r LEFT JOIN website_orders o ON o.id=r.order_id
 WHERE r.kind IN ('private','corporate','interest','individual')
)
SELECT slug,day,flow,currency,attribution,sum(paid) bookings,sum(paid*qty) pax,sum(paid*amount) value,
 sum(review) review,sum(interest) interest,sum(enquiries) enquiries,sum(converted) converted
FROM facts GROUP BY slug,day,flow,currency,attribution ORDER BY day DESC,slug`;
export type Fact = { campaign:string;slug:string;day:string;flow:string;currency:string;bookings:number;pax:number;value:number|null;review:number;interest:number;enquiries:number;converted:number };
export function totals(rows: Fact[]) {
 const result={bookings:0,pax:0,review:0,interest:0,enquiries:0,converted:0,values:new Map<string,number>()};
 for(const r of rows){
  for(const k of ['bookings','pax','review','interest','enquiries','converted'] as const) result[k]+=r[k];
  if(r.bookings && r.value!=null) result.values.set(r.currency,(result.values.get(r.currency)??0)+r.value);
 }
 return result;
}
