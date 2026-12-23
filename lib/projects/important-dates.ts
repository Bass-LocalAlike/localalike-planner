/** Important dates a team adds to a project (any number), and the one KPI it chooses to show beside task progress. */
export const DATE_ICONS=['calendar','plane','ticket','flag','star','megaphone','users','map-pin','bell','gift','camera','trophy'] as const;
export type DateIcon=typeof DATE_ICONS[number];
/** Colour names, not codes: each maps to a theme colour that works in light and dark (app/studio/important-dates.css). */
export const DATE_COLORS=['blue','green','amber','red','purple','teal','pink','slate'] as const;
export type DateColor=typeof DATE_COLORS[number];
export type ImportantDate={id:string;title:string;date:string;icon:DateIcon;color:DateColor};
export type KpiHighlight={label:string;current:number|null;target:number|null;unit:string};

const isDay=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
export function validateImportantDates(value:unknown):ImportantDate[]{
 if(!Array.isArray(value)||value.length>100)throw Error('Check the important dates.');
 const rows=value.map(raw=>{
  const row=(raw&&typeof raw==='object'?raw:{}) as Record<string,unknown>;
  const id=String(row.id||''),title=String(row.title||'').trim(),date=String(row.date||''),icon=String(row.icon||'calendar'),color=String(row.color||'blue');
  if(!/^[-a-zA-Z0-9]{8,100}$/.test(id))throw Error('Use permanent important-date IDs.');
  if(!title||title.length>120)throw Error('Name each important date.');
  if(!isDay(date))throw Error('Choose a date for '+title+'.');
  if(!(DATE_ICONS as readonly string[]).includes(icon)||!(DATE_COLORS as readonly string[]).includes(color))throw Error('Choose an icon and colour for '+title+'.');
  return {id,title,date,icon:icon as DateIcon,color:color as DateColor};
 });
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Use permanent important-date IDs.');
 return rows.sort((a,b)=>a.date.localeCompare(b.date));
}
export function validateKpiHighlight(value:unknown):KpiHighlight|null{
 if(value===null||value===undefined)return null;
 if(typeof value!=='object'||Array.isArray(value))throw Error('Check the progress highlight.');
 const row=value as Record<string,unknown>,label=String(row.label||'').trim(),unit=String(row.unit||'').trim();
 const num=(v:unknown)=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('Use a number of 0 or more for the progress highlight.');return n;};
 if(!label)return null;
 if(label.length>60||unit.length>20)throw Error('Keep the highlight name short.');
 return {label,current:num(row.current),target:num(row.target),unit};
}
