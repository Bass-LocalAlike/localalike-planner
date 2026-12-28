"use client";
import {DateInput} from '@/components/ui/date-input';
import { useState } from "react";

export default function OffDates({ initial }: { initial: string[] }) {
  const [dates, setDates] = useState(initial);
  const [date, setDate] = useState("");
  return <div className="grid gap-2">
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-sm">Specific off dates
        <DateInput type="date" value={date} onChange={e=>setDate(e.target.value)} />
      </label>
      <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-50"
        disabled={!date || dates.includes(date)}
        onClick={()=>{setDates([...dates,date].sort());setDate("")}}>+ Add off date</button>
    </div>
    <div className="flex flex-wrap gap-2" aria-live="polite">
      {dates.map(day=><button type="button" key={day} className="rounded-lg border px-3 py-2"
        aria-label={'Remove off date '+day} onClick={()=>setDates(dates.filter(d=>d!==day))}>
        {new Date(day).toLocaleDateString("en-GB",{dateStyle:"medium",timeZone:"UTC"})} ×
      </button>)}
    </div>
    {dates.map(day=><input key={day} type="hidden" name="offDate" value={day}/>)}
    {date && !dates.includes(date) && <input type="hidden" name="offDate" value={date}/>}
    <small>Only the selected dates close. Holidays stay open unless added.</small>
  </div>;
}
