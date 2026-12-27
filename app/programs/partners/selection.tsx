"use client";
import { useState } from "react";
import {Button} from "@/components/ui/button";
type Person={id:string;label:string;email:string;organization:string;contact:string;phone:string;logo:string};
type Save=(account:string,fields:string[])=>Promise<void>;
function Partner({person:p,all,checked,save}:{person:Person;all:boolean;checked:boolean;save?:Save}){
  const [profile,set]=useState([p.organization,p.contact,p.phone,p.logo]);
  const [draft,change]=useState(profile);
  const [editing,edit]=useState(false),[busy,wait]=useState(false),[message,say]=useState("");
  const [org,name,phone,logo]=profile;
  return <div className="pm-partner">
    <label>
      <input type="checkbox" name="person" value={p.id} disabled={all} defaultChecked={checked}/>
      {logo?<img src={logo} alt="" width={44} height={44}/>:<b aria-hidden>{(org||name||p.label).slice(0,2).toUpperCase()}</b>}
      <span><strong>{org||name||p.label}</strong><small>{org?p.label:"Organization missing"}</small></span>
    </label>
    <span>{name||"Contact missing"}<small>{p.email}</small></span>
    <span>{phone||"Phone missing"}</span>
    {save&&<Button type="button" variant="outline" disabled={busy} onClick={()=>{change(profile);edit(!editing);say("")}}>{editing?"Cancel":"Edit details"}</Button>}
    {editing&&save&&<div className="pm-contact" onKeyDown={e=>{if(e.key==="Enter"&&e.target instanceof HTMLInputElement)e.preventDefault()}}>
      {["Organization","Contact name","Phone","Logo URL (HTTPS on localalike.com)"].map((field,i)=><label key={field}>{field}
      <input form="partner-directory" disabled={busy} maxLength={[160,120,48,1024][i]} value={draft[i]} onChange={e=>change(draft.map((v,j)=>j===i?e.target.value:v))}/></label>)}
      <Button type="button" disabled={busy} onClick={async()=>{
        wait(true);
        try{await save(p.id,draft);set(draft.map(v=>v.trim()));edit(false);say("Partner details saved across programs.")}
        catch{say("Could not save. Check the logo address and account access.")}
        finally{wait(false)}
      }}>Save across programs</Button>
    </div>}
    {message&&<small role="status">{message}</small>}
  </div>
}
export function Selection({
  people,
  saved,saveProfile,
}: {
  people: Person[];saveProfile?:Save;
  saved?: string[];
}) {
  const [all, setAll] = useState(saved === undefined);
  const [query,search]=useState("");
  const matches=(p:Person)=>[p.organization,p.contact,p.email,p.label,p.phone].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  return (
    <fieldset className="space-y-2 py-3">
      <legend className="font-semibold">Allowed partners</legend>
      <label className="flex gap-2">
        <input
          name="all"
          type="checkbox"
          checked={all}
          onChange={(e) => setAll(e.target.checked)}
        />
        Select all · including future approved accounts
      </label>
      <input type="search" className="w-full rounded-lg border bg-background p-2" placeholder="Search organization, contact or email" aria-label="Search approved partners" value={query} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault()}}/>
      <small role="status">{people.filter(matches).length} of {people.length} approved accounts · {all?"All approved accounts have access":"Filtering keeps selections outside the results"}</small>
      {people.map(p=><div key={p.id} hidden={!matches(p)}><Partner person={p} all={all} checked={saved?.includes(p.id)??true} save={saveProfile}/></div>)}
      {!all && (
        <small>
          Leave everyone unchecked to restrict this program to direct sales.
        </small>
      )}
    </fieldset>
  );
}
