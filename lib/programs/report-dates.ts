import { validDay } from "../projects/trip-links-model";
import { runsOn, type Availability } from "../website/group-price";
import { optionStartDay } from "../website/option-dates";

type Schedule = Availability & {start:string;end:string};
type Departure = {slug:string;date:string;stage:string;decision:string};

export function reportDates(keys:string[], kind:string, schedule:Schedule|undefined,
  options:{label:string}[], departures:Departure[]) {
  const dates = new Map<string,string>();
  if (kind === "standard" && schedule && validDay(schedule.start) && validDay(schedule.end)) {
    for (let ms=Date.parse(schedule.start); ms<=Date.parse(schedule.end); ms+=86400000) {
      const day=new Date(ms).toISOString().slice(0,10);
      if (runsOn({group:schedule},day)) dates.set(day,"");
    }
  }
  if (kind === "standard" || kind === "join") {
    for (const option of options) {
      const day=optionStartDay(option.label);
      if (validDay(day)) dates.set(day,"");
    }
  }
  for (const row of departures) {
    if (!keys.includes(row.slug) || !validDay(row.date)) continue;
    const status=row.decision==="no_go"?"Cancelled":row.decision==="moved"?"Moved":row.stage==="draft"?"Draft":"";
    if (status || !dates.has(row.date)) dates.set(row.date,status);
  }
  return Object.fromEntries(dates);
}
