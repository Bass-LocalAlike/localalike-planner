'use client';
import {ChevronDown} from 'lucide-react';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
export default function MultiFilter({label,shortLabel,options,selected,onChange}:{label:string;shortLabel?:string;options:string[];selected:string[]|null;onChange:(values:string[]|null)=>void}){
 const summary=selected===null?'All':selected.length===0?'None':selected.length===1?selected[0]||'Unassigned':`${selected.length} selected`;
 return <Popover><PopoverTrigger asChild><button type="button" className="studio-inline-filter" aria-label={`${label}: ${summary}`} title={`${label}: ${summary}`}><span>{shortLabel||label}:</span><strong>{summary}</strong><ChevronDown/></button></PopoverTrigger><PopoverContent className="studio-inline-filter-options" align="start" sideOffset={8}><h4>{label}</h4><label><input type="checkbox" checked={selected===null} onChange={()=>onChange(selected===null?[]:null)}/>All</label>{options.map(option=><label key={option}><input type="checkbox" checked={selected===null||selected.includes(option)} onChange={()=>{const current=selected===null?options:selected;onChange(current.includes(option)?current.filter(v=>v!==option):[...current,option]);}}/>{option||'Unassigned'}</label>)}{!options.length&&<p>No values available.</p>}</PopoverContent></Popover>;
}
