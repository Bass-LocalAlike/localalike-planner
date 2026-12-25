// One shared Projects page for every department: its title, its own categories, and the folder popup flow. Synthetic data only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {departmentCategories,newProjectCategories,projectsPageTitle} from '../lib/projects/department-categories';
import {createdProjectSettings} from '../lib/projects/created-settings';
import {initialCategoryCatalog} from '../lib/projects/category-catalog';

assert.equal(projectsPageTitle('Marketing'),'Projects of Marketing Department');
assert.equal(projectsPageTitle('Sales'),'Projects of Sales Department');
assert.equal(projectsPageTitle(''),'Projects of Marketing Department','an unnamed department is Marketing, as on the page');

const catalog=[
 {id:'shared',name:'Shared',order:0,archived:false},
 {id:'mk-trips',name:'Community trips',order:3,department:'Marketing',archived:false},
 {id:'mk-brand',name:'Brand',order:1,department:'Marketing',archived:false},
 {id:'mk-old',name:'Old',order:2,department:'Marketing',archived:true},
 {id:'mk-sub',name:'Sub',order:4,department:'Marketing',parent:'mk-brand',archived:false},
 {id:'sa-corp',name:'Corporate',order:5,department:'Sales',archived:false},
];
assert.deepEqual(departmentCategories(catalog,'Marketing').map(c=>c.id),['mk-brand','mk-trips'],'own, top-level, active, in order');
assert.deepEqual(departmentCategories(catalog,'Sales').map(c=>c.id),['sa-corp']);
assert.deepEqual(departmentCategories(catalog,'Finance'),[]);
assert.deepEqual(newProjectCategories(catalog,'Marketing').map(c=>c.id),['mk-brand','mk-trips'],'a new project lists only the department categories');
assert.deepEqual(newProjectCategories(catalog,'Finance').map(c=>c.id),['shared'],'a department without categories falls back to shared ones');
assert.deepEqual(newProjectCategories(catalog.filter(c=>c.department),'Finance').map(c=>c.id),['mk-brand','mk-trips','sa-corp'],'then to every active key category');
assert.deepEqual(newProjectCategories(catalog,'Sales','shared').map(c=>c.id),['shared','sa-corp'],'the folder the person is in stays offered');
assert.deepEqual(newProjectCategories(catalog,'Sales','mk-old').map(c=>c.id),['sa-corp'],'never an archived category');

// A project added in a department category belongs to that department's page.
const state=initialCategoryCatalog();state.categories.push({id:'sa-corp',name:'Corporate',order:9,department:'Sales',archived:false},{id:'odd-dept',name:'Odd',order:10,department:'Nowhere',archived:false});
const created=(projectCategoryId,id)=>{const operation={result:{created:true,id},properties:{LA_UNIFIED_PROJECT_SETTINGS_V1:JSON.stringify({catalog:state,projects:{},catalogHistory:[]})}};createdProjectSettings(operation,{sheet:'Project',changes:{'Project Type':'Project'},projectCategoryId,actorEmail:'a@example.invalid',requestId:'r-'+id});return JSON.parse(operation.properties.LA_UNIFIED_PROJECT_SETTINGS_V1).projects[id].settings;};
assert.equal(created('sa-corp','P-1').department,'Sales');
assert.equal(created('marketing','P-2').department,'','a shared category leaves the lead department to project setup');
assert.equal(created('odd-dept','P-3').department,'','only known departments become the lead department');

// The page is one shared component; folders open a popup; the menu item resets; the search icon keeps its padding.
const home=fs.readFileSync('app/studio/projects-home.tsx','utf8'),page=fs.readFileSync('app/page.tsx','utf8'),css=fs.readFileSync('app/design-system.css','utf8'),editor=fs.readFileSync('app/studio/record-editor.tsx','utf8');
assert.match(home,/projectsPageTitle\(department\)/);
assert.match(home,/onClick=\{\(\)=>setPicked\(f\)\}/,'a folder opens its popup instead of switching page');
assert.match(home,/<ProjectPicker [\s\S]*?allLabel="View all"/);
assert.match(home,/saveProjectCategory\(/,'the list changes a project category in place');
assert.match(home,/addEventListener\('projects:home'/);
assert.match(page,/new Event\("projects:home"\)/);
assert.match(css,/:not\([^)]*\.projects-home-search input[^)]*\) \{padding-inline:12px\}/);
assert.match(editor,/newProjectCategories\(data\.categoryCatalog/);
console.log('PASS shared department Projects page: title, own categories, new-project choices, lead department on creation, folder popup and menu reset.');
