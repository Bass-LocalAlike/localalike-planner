const assert=require('node:assert/strict')
const ts=require('typescript'),fs=require('fs')
const load=(path,deps={})=>{
 const exports={}
 new Function('exports','require',ts.transpile(fs.readFileSync('lib/studio/'+path+'.ts','utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}))(exports,k=>deps[k])
 return exports
}
const {contentPlan}=load('content-plan')
const {overlaps}=load('date-window')
const first=Date.parse('2027-01-31T16:59Z'),last=Date.parse('2027-02-01T17:01Z')
const v={channel:'Facebook',id:'a',plannedAt:first,caption:'',assets:[],format:'Photo',account:'Page'}
const other={...v,channel:'Instagram',id:'b',plannedAt:last,caption:'Ready',assets:['image']}
const plan=contentPlan([other,v,v],[])
assert.deepEqual(plan.dates,['2027-01-31','2027-02-02'])
const entry={record:{plan},start:plan.dates[0],end:plan.dates[0]}
for(const date of plan.dates)assert(overlaps(entry,date,date))
assert(!overlaps(entry,'2027-02-01','2027-02-01'))
assert.match(plan.alerts.find(a=>a.at===first).message,/caption, media/)
assert.equal(contentPlan([{...v,liveUrl:'https://example.test/post'}],[]).alerts.length,0)
assert.deepEqual(contentPlan([other],[{id:'b',at:first,status:'ready'}]),{alerts:[],dates:['2027-01-31']})
console.log('PASS Bangkok dates, multi-day visibility, duplicate days, media alerts, approved schedules and posted content')
