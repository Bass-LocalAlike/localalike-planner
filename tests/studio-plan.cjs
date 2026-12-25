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
const scheduled=contentPlan([other],[{id:'b',at:first,status:'ready'}]);assert.deepEqual(scheduled.alerts,[]);assert.deepEqual(scheduled.dates,['2027-01-31'])
console.log('PASS Bangkok dates, multi-day visibility, duplicate days, media alerts, approved schedules and posted content')
const {calendarSignal,urgentWindow}=load('content-plan')
const tone=(jobs,now,version=other)=>calendarSignal(contentPlan([version],jobs).posts,now).tone
const approved={id:'b',at:first,status:'ready',approved:1}
assert.equal(tone([approved],first-1),'ready')
assert.equal(tone([{...approved,status:'blocked'}],first-1),'error')
assert.equal(tone([],first-urgentWindow-1,{...v,pageId:'page'}),'pending')
assert.equal(tone([],first-urgentWindow,{...v,pageId:'page'}),'urgent')
assert.equal(tone([],first,{...v,pageId:'page'}),'error')
assert.equal(tone([],first,v),null)
// A published post shows the green check instead of no indicator.
assert.equal(tone([{...approved,status:'published'}],first),'published')
const {bangkokTime}=load('content-plan')
assert.equal(bangkokTime(first),'23:59')
assert.equal(bangkokTime(last),'00:01')
assert.equal(tone([],first,{...v,pageId:'page',plannedAt:undefined}),'pending')
