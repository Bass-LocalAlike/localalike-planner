// Key categories in the department menu, sub-categories only in the project popup. Synthetic data only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {changeCategoryCatalog,initialCategoryCatalog} from '../lib/projects/category-catalog';
import {keyCategoryMenu,keyCategoryId,subcategoriesOf} from '../lib/projects/key-categories';
import {validateProjectSettings,defaultProjectSettings} from '../lib/projects/settings';

const owner={email:'owner@example.test',role:'Owner'},editor={email:'editor@example.test',role:'Editor'};
let catalog=initialCategoryCatalog();
const add=(change,who=editor)=>{catalog=changeCategoryCatalog(catalog,{requestId:'request-'+change.id,expectedRevision:catalog.revision,action:'add',...change},who);};

add({id:'workshops',name:'Workshops',department:'Marketing'});
add({id:'cooking',name:'Cooking class',parent:'workshops'});
add({id:'craft',name:'Craft',parent:'workshops'});
const cooking=catalog.categories.find(c=>c.id==='cooking');
assert.equal(cooking.parent,'workshops','a sub-category names its key category');
assert.equal(cooking.department,'Marketing','a sub-category takes its key category\u2019s department');
assert.throws(()=>add({id:'nested',name:'Nested',parent:'cooking'}),/key category/,'sub-categories go one level deep');
assert.throws(()=>add({id:'ghost',name:'Ghost',parent:'missing'}),/key category/);
assert.throws(()=>add({id:'workshops-two',name:'workshops',department:'Sales'}),/unique/,'key category names stay unique');
add({id:'tour-cooking',name:'Tour class',department:'Sales'});
add({id:'tour-cooking-sub',name:'Cooking class',parent:'tour-cooking'});
assert.ok(catalog.categories.some(c=>c.id==='tour-cooking-sub'),'the same sub-category name may sit under two key categories');
assert.throws(()=>add({id:'craft-two',name:'craft',parent:'workshops'}),/unique/,'sub-category names stay unique under one key category');
assert.throws(()=>changeCategoryCatalog(catalog,{requestId:'request-rename-1',expectedRevision:catalog.revision,action:'rename',id:'craft',name:'Crafts'},editor),/Owner or Admin/,'only the Owner or an Admin renames');

assert.deepEqual(subcategoriesOf(catalog.categories,'workshops').map(c=>c.id),['cooking','craft']);
assert.equal(keyCategoryId(catalog.categories,'cooking'),'workshops');
assert.equal(keyCategoryId(catalog.categories,'marketing'),'marketing');

// Settings: the project category is a key category; the sub-category must sit under it.
const before=defaultProjectSettings('');
const base={...before,department:'Marketing',categoryId:'workshops'};
assert.equal(validateProjectSettings({...base,subcategoryId:'cooking'},catalog,before).subcategoryId,'cooking');
assert.throws(()=>validateProjectSettings({...base,subcategoryId:'tour-cooking-sub'},catalog,before),/sub-category of the project category/);
assert.throws(()=>validateProjectSettings({...base,categoryId:'cooking'},catalog,before),/key category/,'a sub-category is not chosen as the project category');
const saved={...base,subcategoryId:'cooking'};
assert.equal(validateProjectSettings({...saved,subcategoryId:undefined},catalog,saved).subcategoryId,'cooking','an untouched sub-category is kept');
assert.equal(validateProjectSettings({...saved,categoryId:'marketing',subcategoryId:undefined},catalog,saved).subcategoryId,undefined,'changing the key category drops the old sub-category');

// Menu: a department's own key categories appear by themselves; shared ones appear once the department leads a project in them.
const menu=keyCategoryMenu(catalog.categories,[
 {department:'Marketing',categoryId:'workshops'},
 {department:'Marketing',categoryId:'workshops',subcategoryId:'cooking'},
 {department:'Marketing',categoryId:'corporate-csr'},
 {department:'Sales',categoryId:''},
]);
assert.deepEqual(menu.Marketing.map(l=>[l.id,l.count]),[['corporate-csr',1],['workshops',2]],'catalog order, with counts of visible projects');
assert.deepEqual(menu.Sales.map(l=>[l.id,l.count]),[['tour-cooking',0]],'a new department category appears before it has projects');
assert.ok(!Object.values(menu).flat().some(l=>['cooking','craft','tour-cooking-sub'].includes(l.id)),'sub-categories never appear in the menu');
assert.equal(menu.Operations,undefined,'departments with nothing to show are left out');

const nav=fs.readFileSync('app/navigation/company-navigation.tsx','utf8'),picker=fs.readFileSync('app/studio/project-picker.tsx','utf8'),route=fs.readFileSync('app/api/studio/route.ts','utf8');
assert.match(nav,/project categories/,'the menu lists key categories under each department');
assert.match(picker,/project-picker-subcategories/,'sub-categories are offered inside the project popup');
assert.match(route,/params\.get\('mode'\)==='menu'/,'the menu has its own light request');
assert.match(route,/filterProjects\(await call\(\{action:'v4\.studio',sheets:\['Project'\]\}\)/,'menu counts use the same project visibility as Studio');

// Category icons: chosen when adding, changed later by the Owner or an Admin only, and carried into the menu.
add({id:'trips',name:'Community trips',department:'Marketing',icon:'mountain'});
assert.equal(catalog.categories.find(c=>c.id==='trips').icon,'mountain');
assert.throws(()=>add({id:'bad-icon',name:'Bad icon',department:'Marketing',icon:'skull'}),/category icons/,'only listed icons are stored');
assert.throws(()=>changeCategoryCatalog(catalog,{requestId:'request-icon-1',expectedRevision:catalog.revision,action:'icon',id:'trips',icon:'leaf'},editor),/Owner or Admin/,'an editor cannot change an icon');
catalog=changeCategoryCatalog(catalog,{requestId:'request-icon-2',expectedRevision:catalog.revision,action:'icon',id:'trips',icon:'leaf'},owner);
assert.equal(catalog.categories.find(c=>c.id==='trips').icon,'leaf');
assert.throws(()=>changeCategoryCatalog(catalog,{requestId:'request-icon-3',expectedRevision:catalog.revision,action:'icon',id:'trips',icon:'<svg>'},owner),/category icons/);
assert.equal(keyCategoryMenu(catalog.categories,[]).Marketing.find(l=>l.id==='trips').icon,'leaf','the menu shows each category\u2019s icon');

// Menu structure: Marketing's Tasks page lives in My Work only; exhibitions and join tours sit under Projects as categories.
const menuSource=fs.readFileSync('app/navigation/company-menu.ts','utf8');
assert.ok(!/\['Task Management','Tasks'/.test(menuSource),'Marketing has no separate Tasks page in the menu');
assert.match(menuSource,/\{label:'Projects',pages:\['Projects & Campaigns','Exhibitions & Booths','Join Tour'\]\}/);
assert.match(nav,/KIND_OF_PAGE/,'exhibitions and join tours show as Marketing categories with counts');
assert.match(fs.readFileSync('app/studio/studio-page.tsx','utf8'),/'Add to '\+selectedProject\.title/,'a new record inside a project is added to that project');
console.log('key categories: ok');
