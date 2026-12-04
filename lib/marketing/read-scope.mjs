// Dependency sets for proven read-only actions. Unknown actions and every write
// retain the complete snapshot; these are performance boundaries, never access grants.
const core=['Planner','Tracker','Project','Exhibition','Team Directory','Operation Log','Asset'];
const ugc=['Creators','Collaborations','Deliverables','Eligibility Assessments','Guidelines','Activity Log','Settings'].map(n=>'UGC:'+n);
const safeTables=new Set([...core,'Ideas','Team Performance','Data Sources','Database Guide','Leads','Competitors','Competitor Activity']);
export function marketingReadScope(body){
 if(String(body.action).startsWith('ugc.'))return [...ugc];
 if(body.action==='v4.teamDirectory')return ['Team Directory'];
 if(['v4.studio','read','readAsset','readCalendar'].includes(body.action))return [...core];
 if(['ideas.read','ideas.capabilities'].includes(body.action))return [...core,'Ideas'];
 if(['v3.readRecords','readTable','v3.schema','getSheetSchema'].includes(body.action)&&safeTables.has(body.sheet))return [...new Set([...core,body.sheet])];
 return null;
}
export async function loadMarketingState(tx,body,readOnly=false){
 const scope=readOnly?marketingReadScope(body):null;
 const definitions=scope?await tx`select table_name,definition from marketing_runtime.table_definitions where dataset_id='live' and table_name in (select jsonb_array_elements_text(${JSON.stringify(scope)}::jsonb))`:await tx`select table_name,definition from marketing_runtime.table_definitions where dataset_id='live'`;
 const records=scope?await tx`select table_name,source_position,cell_values,revision from marketing_runtime.records where dataset_id='live' and table_name in (select jsonb_array_elements_text(${JSON.stringify(scope)}::jsonb)) order by table_name,source_position`:await tx`select table_name,source_position,cell_values,revision from marketing_runtime.records where dataset_id='live' order by table_name,source_position`;
 const state=Object.fromEntries(definitions.map(d=>[d.table_name,{...d.definition,rows:[]}]));for(const r of records){if(!state[r.table_name])throw Error('Marketing import is incomplete');state[r.table_name].rows[r.source_position]=r.cell_values;}return state;
}
