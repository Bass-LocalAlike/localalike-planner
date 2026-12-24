// Important dates (any number, each with date, title, icon, colour) and the one KPI progress highlight. Synthetic data only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateImportantDates,validateKpiHighlight} from '../lib/projects/important-dates';
import {participantProgress} from '../lib/studio/participants';

const rows=validateImportantDates([
 {id:'date-0000002',title:'Departure',date:'2027-03-10',icon:'plane',color:'blue'},
 {id:'date-0000001',title:'Booking closes',date:'2027-02-20',icon:'ticket',color:'amber'},
]);
assert.deepEqual(rows.map(r=>r.title),['Booking closes','Departure'],'dates are kept in date order');
assert.deepEqual(validateImportantDates([]),[],'no minimum number of dates');
assert.throws(()=>validateImportantDates([{id:'date-0000003',title:'',date:'2027-01-01',icon:'plane',color:'blue'}]),/Name each/);
assert.throws(()=>validateImportantDates([{id:'date-0000004',title:'Launch',date:'2027-02-30',icon:'plane',color:'blue'}]),/Choose a date/);
assert.throws(()=>validateImportantDates([{id:'date-0000005',title:'Launch',date:'2027-02-01',icon:'rocket',color:'blue'}]),/icon and colour/);
assert.throws(()=>validateImportantDates([{id:'date-0000006',title:'Launch',date:'2027-02-01',icon:'plane',color:'#ff0000'}]),/icon and colour/);

assert.equal(validateKpiHighlight(null),null);
assert.equal(validateKpiHighlight({label:'',current:3}),null,'an empty name means tasks only');
assert.deepEqual(validateKpiHighlight({label:'Registrations',current:'40',target:100,unit:''}),{label:'Registrations',current:40,target:100,unit:''});
assert.throws(()=>validateKpiHighlight({label:'Views',current:-1}),/0 or more/);

const entry={source:'Project',record:{id:'PRJ-T1',row:2,values:[],kpiHighlight:{label:'Registrations',current:40,target:100,unit:''}}};
const p=participantProgress({tables:{}},entry);
assert.equal(p.label,'Registrations');assert.equal(Math.round(p.percent),40);assert.equal(p.state,'60 to target');
const paxTable={schema:{headers:['Minimum Pax','Maximum Pax','Confirmed Pax']},rows:[]};
const paxOnly={source:'Project',record:{id:'PRJ-T2',row:3,values:['10','20','0']}};
assert.equal(participantProgress({tables:{Project:paxTable}},paxOnly),null,'a project with no chosen highlight shows tasks only, not the pax columns');

const read=f=>fs.readFileSync(f,'utf8');
assert.match(read('app/studio/record-editor.tsx'),/tour\.fields=\['Booking \/ CTA Link'\]/,'Join Tour details no longer default to fixed date and pax fields');
assert.match(read('lib/studio/model.ts'),/record\.importantDates/,'Studio shows important dates');
assert.match(read('app/api/studio/route.ts'),/row\.importantDates=s\.importantDates/,'every department Studio receives the dates');
assert.match(read('app/projects/project-extra-fields.tsx'),/<ImportantDatesEditor/,'Timeline edits important dates');
console.log('PASS important dates and progress highlight: any number of dated, titled, iconed, coloured dates; one KPI beside task progress; Join Tour no longer defaults to fixed dates or pax');
