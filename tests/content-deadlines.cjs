// Content deadlines come from destination schedules; production task deadlines are fixed or relative.
const assert=require('node:assert/strict')
const ts=require('typescript'),fs=require('fs')
const cache={}
const load=name=>cache[name]??=(()=>{const exports={};new Function('exports','require',ts.transpile(fs.readFileSync('lib/studio/'+name+'.ts','utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}))(exports,k=>load(k.slice(2)));return exports})()
const {contentPlan,bangkokDay}=load('content-plan')
const S=load('publishing-schedule')
const at=text=>Date.parse(text+'+07:00')
const now=at('2027-01-10T09:00')
const version=(id,channel,plannedAt,extra={})=>({id,channel,account:channel==='Instagram'?'@localalike':'Local Alike',pageId:'',language:'',format:'Photo',caption:'Ready',copy:'',assets:['image'],mediaUrl:'',liveUrl:'',plannedAt,...extra})
const plan=(versions,jobs=[],revision)=>contentPlan(versions,jobs,revision).posts
const ids=list=>list.map(item=>item.id)

// Single destination: its time is the content deadline.
let posts=plan([version('ig','Instagram',at('2027-01-12T18:00'))])
assert.equal(S.nextDeadline(posts).id,'ig')
assert.equal(S.bangkokLabel(S.nextDeadline(posts).at),'12 Jan · 18:00')
assert.equal(S.milestones(posts,now)[0].label,'Ready to post')

// Two destinations on different dates: one milestone each, earliest first, one parent record.
posts=plan([version('fb','Facebook',at('2027-01-13T09:00'),{assets:[]}),version('ig','Instagram',at('2027-01-12T18:00'))])
let list=S.milestones(posts,now)
assert.deepEqual(ids(list),['ig','fb'])
assert.equal(list[1].label,'Missing media')
assert.deepEqual(S.publishedCount(list),{published:0,total:2,complete:false})
assert.equal(S.nextDeadline(posts).id,'ig')
assert.equal(S.destinationFor(posts,'2027-01-12'),'ig','the 12 January card opens Instagram')
assert.equal(S.destinationFor(posts,'2027-01-13'),'fb','the 13 January card opens Facebook')

// Instagram published with its link: Facebook becomes the deadline and the content is not yet fully published.
posts=plan([version('fb','Facebook',at('2027-01-13T09:00')),version('ig','Instagram',at('2027-01-12T18:00'),{liveUrl:'https://instagram.com/p/x',manualPosted:true})])
list=S.milestones(posts,now)
assert.equal(S.nextDeadline(posts).id,'fb')
assert.deepEqual(S.publishedCount(list),{published:1,total:2,complete:false})
assert.equal(list.find(item=>item.id==='ig').label,'Published')
assert.equal(S.destinationFor(posts,'2027-01-12'),'ig','a day with only published destinations still opens that destination')

// A time alone never publishes a destination: evidence is a post link or a publishing receipt.
posts=plan([version('ig','Instagram',at('2027-01-09T18:00'))])
list=S.milestones(posts,now)
assert.equal(list[0].kind,'overdue')
assert.equal(list[0].outstanding,true)
assert.equal(S.nextDeadline(posts).id,'ig','an overdue destination stays the deadline until resolved')
assert.equal(S.publishedCount(list).complete,false)
posts=plan([version('ig','Instagram',at('2027-01-09T18:00'),{pageId:'1'})],[{id:'ig',at:at('2027-01-09T18:00'),status:'published',approved:5}],1)
assert.equal(S.publishedCount(S.milestones(posts,now)).complete,true,'a published job is evidence')

// Same day, different times, and two accounts on one platform: told apart by destination id.
posts=plan([version('fb-th','Facebook',at('2027-01-12T18:00'),{account:'Local Alike TH'}),version('fb-en','Facebook',at('2027-01-12T09:00'),{account:'Local Alike EN'}),version('ig','Instagram',at('2027-01-12T18:00'))])
list=S.milestones(posts,now)
assert.deepEqual(ids(list),['fb-en','fb-th','ig'])
assert.deepEqual(S.groupByTime(list).map(group=>ids(group.items)),[['fb-en'],['fb-th','ig']],'identical times share a row, each destination keeps its own status')
assert.equal(S.destinationFor(posts,'2027-01-12'),'fb-en')
assert.equal(list.find(item=>item.id==='fb-th').account,'Local Alike TH')

// Missing caption, missing media, missing approval.
posts=plan([version('a','Facebook',at('2027-01-12T18:00'),{caption:''}),version('b','Instagram',at('2027-01-12T19:00'),{assets:[]}),version('c','Facebook',at('2027-01-12T20:00'),{pageId:'9',account:'Page 9'})],[],3)
list=S.milestones(posts,now)
assert.deepEqual(list.map(item=>item.label),['Missing caption','Missing media','Waiting for approval'])
assert.deepEqual(list.map(item=>item.tone),['draft','draft','review'])
assert.equal(S.milestones(posts,at('2027-01-12T08:00'))[0].tone,'urgent','within a day of publishing a gap turns orange')
assert.equal(S.milestones(posts,at('2027-01-12T18:30'))[0].tone,'danger','past its time it is red')

// Approved and scheduled auto destination; failed job.
posts=plan([version('c','Facebook',at('2027-01-12T20:00'),{pageId:'9',approvedRevision:3})],[{id:'c',at:at('2027-01-12T20:00'),status:'ready',approved:5}],3)
assert.equal(S.milestones(posts,now)[0].label,'Scheduled')
assert.equal(S.milestones(posts,now,{tasksReady:false})[0].label,'In production')
posts=plan([version('c','Facebook',at('2027-01-12T20:00'),{pageId:'9',approvedRevision:3})],[{id:'c',at:at('2027-01-12T20:00'),status:'failed',approved:5}],3)
assert.equal(S.milestones(posts,now)[0].kind,'failed')

// Cancelled content owes nothing; unscheduled content says so.
posts=plan([version('ig','Instagram',at('2027-01-12T18:00'))])
assert.equal(S.nextDeadline(posts,true),undefined)
assert.equal(S.milestones(posts,now,{cancelled:true})[0].label,'Cancelled')
posts=plan([version('ig','Instagram',undefined)])
assert.equal(S.milestones(posts,now)[0].label,'Unscheduled')
assert.equal(S.nextDeadline(posts),undefined)
assert.equal(S.bangkokLabel(0),'Unscheduled')

// Rescheduling: the job time wins over the planned time, and Bangkok decides the day.
posts=plan([version('ig','Instagram',at('2027-01-12T18:00'),{pageId:'1'})],[{id:'ig',at:at('2027-01-15T00:30'),status:'ready',approved:1}])
assert.equal(bangkokDay(S.nextDeadline(posts).at),'2027-01-15')

// ---- Production task deadlines ----
const schedule=S.milestones(plan([version('fb','Facebook',at('2027-01-13T09:00')),version('ig','Instagram',at('2027-01-12T18:00'))]),now)
const tasks=[
 {id:'T1',title:'Design artwork',deadline:'2027-01-05',closed:false},
 {id:'T2',title:'Write caption',deadline:'2027-01-10',closed:false},
 {id:'T3',title:'Review creative',deadline:'2027-01-01',closed:true},
 {id:'T4',title:'Facebook cut-down',deadline:'2027-01-20',closed:false},
 {id:'T5',title:'Fixed brief',deadline:'2027-01-08',closed:false},
]
const rules=[{task:'T1',days:3,destination:''},{task:'T2',days:2,destination:''},{task:'T3',days:1,destination:''},{task:'T4',days:1,destination:'fb'}]
assert.equal(S.taskDeadline(rules[0],schedule).date,'2027-01-09','a shared task follows the earliest destination')
assert.equal(S.taskDeadline(rules[3],schedule).date,'2027-01-12','a destination task follows its own destination')
assert.equal(S.taskDeadline(undefined,schedule).mode,'fixed','a task with no rule is fixed, as every existing task is')
let result=S.recalculate(tasks,rules,schedule,'2027-01-10')
assert.deepEqual(result.changes.map(c=>[c.id,c.to,c.overdue]),[['T1','2027-01-09',false],['T4','2027-01-12',false]])
assert.ok(!result.changes.some(c=>c.id==='T3'),'a closed task is never recalculated or reopened')
assert.ok(!result.changes.some(c=>c.id==='T5'),'a fixed deadline is preserved')

// Publishing moves a week later: relative dates follow, the fixed date stays.
const later=S.milestones(plan([version('fb','Facebook',at('2027-01-20T09:00')),version('ig','Instagram',at('2027-01-19T18:00'))]),now)
result=S.recalculate(tasks,rules,later,'2027-01-10')
assert.deepEqual(result.changes.map(c=>[c.id,c.to]),[['T1','2027-01-16'],['T2','2027-01-17'],['T4','2027-01-19']])
// Publishing moves earlier: a task that becomes overdue because of it is called out.
const earlier=S.milestones(plan([version('ig','Instagram',at('2027-01-11T18:00'))]),now)
result=S.recalculate([{id:'T2',title:'Write caption',deadline:'2027-01-10',closed:false}],rules,earlier,'2027-01-10')
assert.deepEqual(result.changes.map(c=>[c.id,c.to,c.overdue]),[['T2','2027-01-09',true]])
// The destination a task follows is removed or loses its time: flagged, date kept, nothing invented.
result=S.recalculate(tasks,rules,earlier,'2027-01-10')
assert.deepEqual(result.review.map(t=>t.id),['T4'])
assert.ok(!result.changes.some(c=>c.id==='T4'))
assert.equal(S.taskDeadline(rules[0],[]).review,true)
// A deadline after publishing is warned about, fixed or relative.
result=S.recalculate([{id:'T6',title:'Late edit',deadline:'2027-01-14',closed:false}],[],schedule,'2027-01-10')
assert.deepEqual(result.late.map(t=>t.id),['T6'])
// Running it again on the recalculated dates changes nothing: no repeat writes, no repeat notices.
const settled=tasks.map(t=>({...t,deadline:{T1:'2027-01-09',T4:'2027-01-12'}[t.id]||t.deadline}))
assert.equal(S.recalculate(settled,rules,schedule,'2027-01-10').changes.length,0)
assert.equal(S.shiftDay('2027-03-01',-1),'2027-02-28')
assert.equal(S.ruleText(S.taskDeadline(rules[0],schedule)),'3 days before publishing')
console.log('PASS content deadlines: destination milestones, earliest outstanding deadline, publication evidence, same-time grouping, multiple accounts, readiness states, cancelled and unscheduled content, fixed and relative task deadlines, rescheduling, lost references')
