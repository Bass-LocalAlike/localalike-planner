/** Read-only. Logs no secret, token or record contents. */
function previewRelationshipInstallation(){
 var errors=[],ss=laSpreadsheet_(),ugc=SpreadsheetApp.openById('194BLVzJrrr9m0SHIHxxtxcGjzcl6xIdLlXLRveLC7EM');
 [['Planner',ss,['ID','Creator IDs','UGC Deliverable ID']],['Deliverables',ugc,['Deliverable ID','Creator ID','Collaboration ID','Quantity','Content ID']]].forEach(function(spec){
  var sheet=spec[1].getSheetByName(spec[0]);if(!sheet){errors.push('Missing '+spec[0]);return;}
  var h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  spec[2].forEach(function(k){if(h.filter(function(x){return x===k;}).length!==1)errors.push('Missing or duplicate '+spec[0]+' header: '+k);});
 });
 var secret=PropertiesService.getScriptProperties().getProperty('UGC_RELATIONSHIP_SECRET')||'';
 var result={readOnly:true,headersValid:errors.length===0,signingConfigured:secret.length>=32,coordinatorPresent:typeof laRelationshipWrite_==='function',guardPresent:typeof laRelationshipGuardUnlocked_==='function',errors:errors,websiteSyncEnabled:false};
 Logger.log(JSON.stringify(result));return result;
}
