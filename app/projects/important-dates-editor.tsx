'use client';
import {Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {DATE_COLORS,DATE_ICONS,type DateColor,type DateIcon,type ImportantDate,type KpiHighlight} from '@/lib/projects/important-dates';
import DateIconGlyph from '@/app/studio/date-icon';
import '@/app/studio/important-dates.css';

const ICON_LABEL:Record<DateIcon,string>={calendar:'Calendar',plane:'Departure',ticket:'Booking',flag:'Finish',star:'Highlight',megaphone:'Launch',users:'Meeting',['map-pin']:'Place',bell:'Reminder',gift:'Offer',camera:'Shoot',trophy:'Goal'};

/** Any number of important dates: each has a date, a title, an icon and a colour, and shows in every department's Studio views. */
export function ImportantDatesEditor({rows,onChange,disabled}:{rows:ImportantDate[];onChange:(rows:ImportantDate[])=>void;disabled:boolean}){
 const update=(id:string,patch:Partial<ImportantDate>)=>onChange(rows.map(row=>row.id===id?{...row,...patch}:row));
 const add=()=>onChange([...rows,{id:crypto.randomUUID(),title:'',date:'',icon:'calendar',color:DATE_COLORS[rows.length%DATE_COLORS.length]}]);
 return <section className="important-dates" aria-label="Important dates">
  <header><h3>Important dates</h3><Button type="button" variant="outline" size="sm" disabled={disabled} onClick={add}><Plus size={16}/>Add date</Button></header>
  <p className="project-help">Departure, booking close, launch, event day: add as many as the project needs. They show on this project in every department’s Studio.</p>
  {!rows.length&&<p className="important-dates-empty">No important dates yet.</p>}
  <ul>{rows.map(row=><li key={row.id} className="important-date-row" data-color={row.color}>
   <span className="important-date-chip" data-color={row.color} aria-hidden><DateIconGlyph icon={row.icon}/></span>
   <label><span className="sr-only">Title</span><Input value={row.title} maxLength={120} placeholder="Title, e.g. Departure" disabled={disabled} onChange={e=>update(row.id,{title:e.target.value})}/></label>
   <label><span className="sr-only">Date</span><Input type="date" value={row.date} disabled={disabled} aria-invalid={!!row.title&&!row.date} onChange={e=>update(row.id,{date:e.target.value})}/></label>
   <label><span className="sr-only">Icon</span><select value={row.icon} disabled={disabled} aria-label={'Icon for '+(row.title||'date')} onChange={e=>update(row.id,{icon:e.target.value as DateIcon})}>{DATE_ICONS.map(icon=><option key={icon} value={icon}>{ICON_LABEL[icon]}</option>)}</select></label>
   <span className="important-date-colors" role="radiogroup" aria-label={'Colour for '+(row.title||'date')}>{DATE_COLORS.map(color=><button key={color} type="button" role="radio" aria-checked={row.color===color} aria-label={color} data-color={color} disabled={disabled} onClick={()=>update(row.id,{color:color as DateColor})}/>)}</span>
   <Button type="button" variant="ghost" size="sm" disabled={disabled} aria-label={'Remove '+(row.title||'date')} onClick={()=>onChange(rows.filter(item=>item.id!==row.id))}><Trash2 size={16}/></Button>
  </li>)}</ul>
 </section>;
}

/** The one number a project highlights next to task completion in Studio: participants, registrations, views, anything. */
export function KpiHighlightEditor({value,onChange,disabled}:{value:KpiHighlight|null|undefined;onChange:(value:KpiHighlight|null)=>void;disabled:boolean}){
 const row=value||{label:'',current:null,target:null,unit:''};
 const set=(patch:Partial<KpiHighlight>)=>{const next={...row,...patch};onChange(next.label.trim()||next.current!==null||next.target!==null?next:null);};
 const num=(v:string)=>v===''?null:Math.max(0,Number(v));
 return <fieldset className="kpi-highlight-editor" disabled={disabled}><legend>Progress highlight</legend>
  <p className="project-help">Pick one number to show in Studio’s progress bar beside task completion, such as participants, registrations or views. Leave the name empty to show tasks only.</p>
  <div className="project-setup-grid"><label>What to count<Input value={row.label} maxLength={60} placeholder="e.g. Participants" onChange={e=>set({label:e.target.value})}/></label><label>Current<Input type="number" min={0} inputMode="numeric" value={row.current??''} onChange={e=>set({current:num(e.target.value)})}/></label><label>Target<Input type="number" min={0} inputMode="numeric" value={row.target??''} onChange={e=>set({target:num(e.target.value)})}/></label><label>Unit <small>(optional)</small><Input value={row.unit} maxLength={20} placeholder="e.g. pax" onChange={e=>set({unit:e.target.value})}/></label></div>
 </fieldset>;
}
