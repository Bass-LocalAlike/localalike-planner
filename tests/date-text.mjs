// The back office reads and types dates as DD/MM/YYYY on every device, and stores yyyy-mm-dd as before.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {maskDate,parseShown,showDate} from '../lib/date-text.ts';
assert.equal(showDate('2027-01-05'),'05/01/2027');assert.equal(showDate(''),'');assert.equal(showDate('someday'),'');
assert.equal(showDate('2027-01-05T09:30',true),'05/01/2027 09:30');
// Slashes appear while typing and can be deleted again.
assert.equal(maskDate('05'),'05/');assert.equal(maskDate('05/',false,true),'05/'.slice(0,2));assert.equal(maskDate('05012027'),'05/01/2027');
assert.equal(maskDate('5/1/2027'),'05/01/2027');assert.equal(maskDate('5.1.2027'),'05/01/2027');assert.equal(maskDate('2027-01-05'),'05/01/2027');
assert.equal(maskDate('050120270930',true),'05/01/2027 09:30');
assert.equal(parseShown('05/01/2027'),'2027-01-05');assert.equal(parseShown('05/01/2570'),'2027-01-05','a Buddhist year is understood');
for(const wrong of ['31/02/2027','05/13/2027','05/01/202','00/01/2027','05/01/0027'])assert.equal(parseShown(wrong),null,wrong);
assert.equal(parseShown('29/02/2028'),'2028-02-29');assert.equal(parseShown('05/01/2027 25:00',true),null);assert.equal(parseShown('05/01/2027 09:30',true),'2027-01-05T09:30');
// No screen goes back to the browser's own box, whose text follows the device language.
const files=[];(function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(p.endsWith('.tsx'))files.push(p);}})('app');
for(const f of files)assert.doesNotMatch(fs.readFileSync(f,'utf8'),/<input\b(?:(?!\/>)[\s\S]){0,600}?type=(?:["'](?:date|datetime-local)["']|\{[^}]*["'](?:date|datetime-local)["'][^}]*\})/,f+' uses the browser date box: use DateInput');
console.log('PASS dates are shown and typed as DD/MM/YYYY in every back-office form, stored values unchanged');
