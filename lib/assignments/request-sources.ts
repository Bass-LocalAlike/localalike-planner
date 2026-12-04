import {GET as studio} from '@/app/api/studio/route';
import {GET as master} from '@/app/api/sales-master/route';
import type {Dataset} from '@/lib/studio/model';
import type {MasterTable} from '@/lib/sales-master/model';
import type {IntakeRequest} from './model';
/** Only public source references selected by the user, checked through existing ACLs. */
export async function verifyRequestSource(source:IntakeRequest['origin']['source']){if(!source)return;let response:Response,ids:string[]=[];
 if(source.system==='Marketing'&&['Planner','Tracker','Project'].includes(source.kind)){response=await studio(new Request('https://planner.localalike.com/api/studio'));if(response.ok){const data=await response.json() as Dataset;ids=data.tables[source.kind as keyof Dataset['tables']]?.rows.map(r=>r.id)||[];}}
 else if(source.system==='Sales & Operations'&&['SALES PIPELINE','ITINERARY BOARD','TOUR OPERATIONS'].includes(source.kind)){const module=source.kind==='SALES PIPELINE'?'pipeline':source.kind==='ITINERARY BOARD'?'operationsItinerary':'operation';response=await master(new Request('https://planner.localalike.com/api/sales-master?module='+module));if(response.ok){const data=await response.json() as {tables:Record<string,MasterTable>};ids=data.tables[source.kind]?.rows.map(r=>r.id)||[];}}
 else throw Error('Choose a supported source type. Other references can be included in the brief.');
 if(!response.ok||ids.filter(id=>id===source.id).length!==1)throw Error('The source record is unavailable for your account. Check its type and permanent ID.');
}
