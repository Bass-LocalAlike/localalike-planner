// The tour program popup with an invented program, for /preview/program. Its costs come from the pricing fixture. Saving only
// writes what would be sent to window.__saved.
import {ProgramRecord} from '@/app/programs/workspace';
import {ProgramPricing} from '@/app/programs/program-pricing';
import {AskHost} from '@/components/ui/ask';
import type {Variant} from '@/lib/website/programs';

const net:Variant[]=[
 {label:'Program with English speaking guide and lunch',bands:['1','2-3','4-6','7-9'],prices:[3200,1900,1300,1100]},
 {label:'Program with transportation',bands:['1','2-3'],prices:[7000,4000],retailSatang:[840000,480000]},
];
export default function ProgramPreview(){
 const variants=net.map(v=>({label:v.label,bands:v.bands,prices:v.prices.map(n=>n*1.2)})),view=new URLSearchParams(location.search).get('as')==='staff';
 return <><ProgramRecord slug="group-preview" title="Preview Village Walk" place="Preview Valley" state="Draft" sales={new URLSearchParams(location.search).get('as')==='sales'} studio={false} projectIds={[]} trips={[]} dates={[]} panel="Pricing" rename
  footer={<button type="submit" form="program-edit" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">Save program</button>}>
  <form id="program-edit" action={(f:FormData)=>{Object.assign(window,{__saved:Object.fromEntries(f)});}}>
   <ProgramPricing costs={!view} about={{slug:'group-preview',title:'Preview Village Walk',region:'North',place:'Preview Valley'}} variants={variants} net={view?undefined:net} owner={!view} start="2026-01-01" end="2027-12-31"/>
  </form>
 </ProgramRecord><AskHost/></>;
}
