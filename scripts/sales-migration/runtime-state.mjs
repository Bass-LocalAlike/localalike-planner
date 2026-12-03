import {cellText} from './normalize-native.mjs';
export const runtimeTables=['SALES PIPELINE','CUSTOMERS','CONTACTS','SETTINGS','TARGETS','STATUS EVENTS','MONTH-END SNAPSHOTS','ITINERARY BOARD','TOUR OPERATIONS','TASKS & FOLLOWUPS','INVOICES','PAYMENTS','AI RECOMMENDATIONS','AI REVISIONS','AI ACTION LOG','AI RULES'];
export function runtimeState(snapshot){
 const state={};
 for(const resource of snapshot.sheets){const sheet=resource.sheets[0],name=sheet.properties.title;if(!runtimeTables.includes(name))continue;
  const raw=sheet.data[0].rowData||[];
  const width=Math.max(0,...raw.map(r=>(r.values||[]).reduce((n,c,i)=>c.userEnteredValue!==undefined||c.effectiveValue!==undefined?i+1:n,0)));
  const headers=Array.from({length:width},(_,i)=>cellText(raw[0]?.values?.[i]).trim());
  let last=1;raw.forEach((r,i)=>{if(i&&cellText(r.values?.[0]))last=i;});
  const rows=raw.slice(1,last+1).map(r=>Array.from({length:width},(_,i)=>cellText(r.values?.[i])));
  const formulas={},columnValidations={},validations={},calculatedFields=[],formulaExpressions={};
  raw.forEach((row,i)=>(row.values||[]).forEach((cell,c)=>{
   const f=cell.userEnteredValue?.formulaValue;
   if(f){if(/^=(ARRAYFORMULA|MAP)\(/i.test(f)){if(!calculatedFields.includes(headers[c]))calculatedFields.push(headers[c]);formulaExpressions[headers[c]]=f;}else {if(!/^=DATE\(\d+,\d+,\d+\)$/i.test(f))throw Error('Unsupported literal formula in '+name);formulas[(i+1)+':'+(c+1)]=f;}}
   const rule=cell.dataValidation?.condition;if(rule?.type==='ONE_OF_LIST'){const list=rule.values.map(v=>v.userEnteredValue);if(i===1)columnValidations[c+1]=list;else if(i>1&&JSON.stringify(list)!==JSON.stringify(columnValidations[c+1]))validations[(i+1)+':'+(c+1)]=list;}
  }));
  state[name]={headers,rows,formulas,columnValidations,validations,calculatedFields,formulaExpressions};
 }
 for(const name of runtimeTables)if(!state[name])throw Error('Missing runtime table '+name);
 return state;
}
