import {money} from '@/lib/kpi/budget';
export default function KpiBudgetMeter({planned,spent,label='Budget used'}:{planned:number|null;spent:number|null;label?:string}){
 if(planned===null&&spent===null)return null;
 const over=planned!==null&&spent!==null&&spent>planned,percent=planned!==null&&planned>0?(spent??0)/planned*100:null;
 return <div className={'kpi-budget-meter'+(over?' is-over':'')}><div><span>{label}</span><strong>{money(spent)}{planned!==null&&<> / {money(planned)}</>}</strong></div>{planned!==null&&<div className="kpi-meter" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent===null?undefined:Math.min(100,percent)} aria-valuetext={`${money(spent)} spent of ${money(planned)}`}><i style={{width:Math.min(100,Math.max(0,percent??((spent??0)>0?100:0)))+'%'}}/></div>}<small>{over?`${money((spent??0)-planned!)} over budget`:planned!==null?`${money(planned-(spent??0))} remaining${percent!==null?' · '+Math.round(percent)+'% used':''}`:'No planned budget set'}</small></div>;
}
