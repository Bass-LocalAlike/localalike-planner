"use client";

import {useState} from "react";
import {format, parseISO} from "date-fns";
import {CalendarDays} from "lucide-react";
import {Calendar} from "@/components/ui/calendar";
import {Popover, PopoverTrigger, PopoverContent} from "@/components/ui/popover";
import {Button} from "@/components/ui/button";

export function TravelCalendar({days,today,value,onChange}:{
  days:string[]; today:string; value:string; onChange:(day:string)=>void;
}) {
  const [open,setOpen]=useState(false);
  const allowed=new Set(days);
  const initial=value || days.find(day=>day>=today) || days.at(-1);
  const choose=(day:string)=>{
    if(day && !allowed.has(day)) return;
    onChange(day);
    setOpen(false);
  };
  const label=value?format(parseISO(value),"d MMM yyyy"):"All travel dates";
  return <div className="pm-travel">
    <span>Travel date</span>
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label={"Travel date, "+label} disabled={!initial}>
          {label}<CalendarDays aria-hidden="true"/>
        </Button>
      </PopoverTrigger>
      {initial && <PopoverContent align="end" collisionPadding={10} aria-label="Travel date"
        className="pm-travel-popup z-[10000] w-fit overflow-y-auto rounded-xl p-0">
        <Calendar mode="single" autoFocus showOutsideDays={false} today={parseISO(today)}
          defaultMonth={parseISO(initial)} startMonth={parseISO(days[0])} endMonth={parseISO(days[days.length-1])}
          selected={value?parseISO(value):undefined}
          disabled={day=>!allowed.has(format(day,"yyyy-MM-dd"))}
          onSelect={day=>choose(day?format(day,"yyyy-MM-dd"):"")}/>
        <div className="border-t p-2">
          <Button className="w-full" type="button" variant="ghost" onClick={()=>choose("")}>All travel dates</Button>
        </div>
      </PopoverContent>}
    </Popover>
  </div>;
}
