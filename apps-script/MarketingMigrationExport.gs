/** Run manually by the already-authorized project owner in the Apps Script editor. Reads originals; writes only a NEW private archive.
 * No credentials, email sends, business edits, trigger changes or web deployment.
 * Optional sourceBundles are supplied from reviewed editor copies by the migration operator.
 */
function laExportMarketingMigration20261205() {
 var original=laSpreadsheet_(),at=new Date().toISOString(),props=PropertiesService.getScriptProperties().getProperties();
 var archive=SpreadsheetApp.create('Local Alike marketing migration archive '+at);
 function write(name,header,rows){var sheet=archive.getSheetByName(name)||archive.insertSheet(name);sheet.getRange(1,1,1,header.length).setValues([header]);if(rows.length)sheet.getRange(2,1,rows.length,header.length).setValues(rows);sheet.setFrozenRows(1);}
 function chunks(text){var parts=[];for(var i=0;i<text.length;i+=30000)parts.push('data:'+text.slice(i,i+30000));return parts.length?parts:['data:'];}
 var properties=[],omitted=[];Object.keys(props).sort().forEach(function(key){if(/SECRET|TOKEN|PASSWORD|CREDENTIAL|PRIVATE|(?:^|_)KEY(?:$|_)|(?:^|_)URL(?:$|_)/i.test(key)){omitted.push([key,'Credential/connection value retained in original settings; never exported']);return;}chunks(props[key]).forEach(function(part,i){properties.push([key,i,part]);});});
 write('Properties',['Property','Part','Data'],properties);write('Omitted settings',['Property','Reason'],omitted);
 var schemas=[];original.getSheets().forEach(function(sheet){if(/^Backup|^Migration/i.test(sheet.getName()))return;var value;try{value=laV3SchemaUnlocked_(sheet);}catch(error){value={sheet:sheet.getName(),error:String(error.message||error)};}chunks(JSON.stringify(value)).forEach(function(part,i){schemas.push([sheet.getName(),i,part]);});});write('Schemas',['Sheet','Part','Data'],schemas);
 var triggers=ScriptApp.getProjectTriggers().map(function(t){return [t.getUniqueId(),t.getHandlerFunction(),String(t.getEventType()),String(t.getTriggerSource())];});write('Triggers',['ID','Handler','Event type','Source'],triggers);
 var bundles=typeof LA_MIGRATION_SOURCE_BUNDLES_20261205==='undefined'?{}:LA_MIGRATION_SOURCE_BUNDLES_20261205,sources=[];Object.keys(bundles).sort().forEach(function(name){chunks(bundles[name]).forEach(function(part,i){sources.push([name,i,part]);});});write('Sources',['File','Part','Base64 data'],sources);
 write('Manifest',['Name','Value'],[['Source spreadsheet',original.getId()],['Captured at',at],['Property parts',properties.length],['Schema parts',schemas.length],['Source files',Object.keys(bundles).length],['Original records edited',0],['Emails sent',0],['Migration ready','No: this is a read-only dependency export, not cutover approval']]);
 SpreadsheetApp.flush();console.log('Migration archive created: '+archive.getUrl());
}
