const assert = require("node:assert/strict");
const {buildSync} = require("esbuild");
const source = buildSync({entryPoints:["lib/programs/report-dates.ts"],bundle:true,platform:"node",write:false});
const api = {};
new Function("module",source.outputFiles[0].text)(api);
const {reportDates} = api.exports;
const range={start:"2027-01-01",end:"2027-01-10",travelDays:[5,6],offDates:["2027-01-02"]};
const options=[{label:"9-11 January 2027"}];
assert.deepEqual(reportDates(["tour"],"standard",range,[],[]),
  {"2027-01-01":"","2027-01-08":"","2027-01-09":""});
assert.deepEqual(reportDates(["tour"],"private",range,options,[]),{});
const row={slug:"linked",date:"2024-02-29",decision:"no_go",stage:"historical"};
assert.deepEqual(reportDates(["tour","linked"],"join",range,options,
  [row,{...row,slug:"other",date:"2024-03-01"},{...row,date:"2027-01-09",decision:"moved"}]),
  {"2024-02-29":"Cancelled","2027-01-09":"Moved"});
console.log("Program travel dates passed");
