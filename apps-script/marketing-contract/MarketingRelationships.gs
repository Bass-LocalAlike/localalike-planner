/** Manual-install candidate. Must use the SAME lock as every Planner writer. */
function laRelationshipStable_(v) {
  if(Array.isArray(v))return '['+v.map(laRelationshipStable_).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+laRelationshipStable_(v[k])).join(',')+'}';
  return JSON.stringify(v);
}
function laRelationshipHash_(v){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,v));}
function laRelationshipSignature_(payload){
 var secret=PropertiesService.getScriptProperties().getProperty('UGC_RELATIONSHIP_SECRET');
 if(!secret||secret.length<32)throw Error('Relationship signing is not configured.');
 return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(laRelationshipStable_(payload),secret));
}
function laRelationshipRow_(sheet,idHeader,id){
 var h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0],col=h.indexOf(idHeader);
 if(col<0||h.indexOf(idHeader,col+1)>=0)throw Error('Missing or duplicate ID header.');
 var ids=sheet.getLastRow()>1?sheet.getRange(2,col+1,sheet.getLastRow()-1,1).getDisplayValues():[],matches=[];
 ids.forEach((r,i)=>{if(String(r[0])===id)matches.push(i+2);});
 if(matches.length!==1)throw Error('Record ID missing or duplicated: '+id);
 var row=matches[0],values=sheet.getRange(row,1,1,h.length).getDisplayValues()[0];
 return {sheet:sheet,row:row,h:h,values:values,get:function(k){var i=h.indexOf(k);if(i<0||h.indexOf(k,i+1)>=0)throw Error('Missing or duplicate header: '+k);return String(values[i]||'');}};
}
function laRelationshipSet_(record,key,value){
 var col=record.h.indexOf(key)+1,cell=record.sheet.getRange(record.row,col);
 if(cell.getFormula())throw Error('Relationship field is formula controlled.');
 cell.setValue(value);SpreadsheetApp.flush();
 if(String(cell.getDisplayValue())!==value)throw Error('Relationship read-back failed.');
}
function laRelationshipClaims_(sheet,field,target,idField,ownId){
 var h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0],col=h.indexOf(field),id=h.indexOf(idField);
 if(col<0||id<0)throw Error('Relationship headers unavailable.');
 return sheet.getLastRow()>1&&sheet.getRange(2,1,sheet.getLastRow()-1,h.length).getDisplayValues().some(r=>String(r[col])===target&&String(r[id])!==ownId);
}
function laRelationshipGuardUnlocked_(sheet,id,changes){
 if(sheet!=='Planner')return;
 var fields=Object.keys(changes||{}).map(function(k){var n=String(k).toLowerCase().replace(/[^a-z0-9]/g,'');return n==='creatorids'?'Creator IDs':n==='ugcdeliverableid'?'UGC Deliverable ID':k;});
 if(fields.includes('UGC Deliverable ID'))throw Error('Use the coordinated deliverable relationship action.');
 if(!fields.includes('Creator IDs'))return;
 var props=PropertiesService.getScriptProperties().getProperties();
 Object.keys(props).filter(k=>k.indexOf('LA_RELATIONSHIP_')===0).forEach(k=>{
  var receipt=JSON.parse(props[k]);if(receipt.request.contentId===id&&receipt.state!=='complete')throw Error('A relationship request needs recovery before editing creators.');
 });
}
function laRelationshipWrite_(body){
 var ticket=body.ticket,p=ticket&&ticket.payload;
 if(!p||ticket.signature!==laRelationshipSignature_(p)||!Number.isFinite(p.expires)||p.expires<Date.now())throw Error('Relationship authorization expired or invalid.');
 var r=p.request;
 if(!r||!r.actor||!r.contentId||!r.deliverableId||!r.creatorId||!r.collaborationId||!['link','unlink'].includes(r.intent)||!/^[A-Za-z0-9_-]{16,100}$/.test(r.requestId))throw Error('Invalid relationship request.');
 var lock=laLock_();lock.waitLock(30000);
 try{
  var props=PropertiesService.getScriptProperties(),key='LA_RELATIONSHIP_'+laRelationshipHash_(r.requestId),fingerprint=laRelationshipStable_(r),raw=props.getProperty(key),receipt=raw?JSON.parse(raw):null;
  if(receipt&&laRelationshipStable_(receipt.request)!==fingerprint)throw Error('Request ID collision.');
  var all=props.getProperties();Object.keys(all).filter(k=>k.indexOf('LA_RELATIONSHIP_')===0&&k!==key).forEach(k=>{var other=JSON.parse(all[k]);if(other.state!=='complete'&&(other.request.contentId===r.contentId||other.request.deliverableId===r.deliverableId))throw Error('Another relationship request must finish first.');});
  if(receipt&&receipt.state==='complete')return {ok:true,requestId:r.requestId,state:'complete'};
  // One permanent writer owns BOTH relationship fields; UGC may not write Content ID.
  var planner=laSpreadsheet_().getSheetByName('Planner'),deliverables=SpreadsheetApp.openById('194BLVzJrrr9m0SHIHxxtxcGjzcl6xIdLlXLRveLC7EM').getSheetByName('Deliverables');
  if(!planner||!deliverables)throw Error('Relationship sheets unavailable.');
  var c=laRelationshipRow_(planner,'ID',r.contentId),d=laRelationshipRow_(deliverables,'Deliverable ID',r.deliverableId);
  if(d.get('Creator ID')!==r.creatorId||d.get('Collaboration ID')!==r.collaborationId||Number(d.get('Quantity')||1)!==1)throw Error('Deliverable identity or quantity changed.');
  if(laRelationshipClaims_(planner,'UGC Deliverable ID',r.deliverableId,'ID',r.contentId)||laRelationshipClaims_(deliverables,'Content ID',r.contentId,'Deliverable ID',r.deliverableId))throw Error('Another record claims this relationship.');
  var ct=r.intent==='link'?r.deliverableId:'',dt=r.intent==='link'?r.contentId:'';
  if(!receipt){
   if(c.get('UGC Deliverable ID')!==String(r.expectedContentDeliverable||'')||d.get('Content ID')!==String(r.expectedDeliverableContent||'')||c.get('Creator IDs')!==String(r.expectedCreatorIds||''))throw Error('Relationship changed; refresh before starting.');
   if((c.get('UGC Deliverable ID')&&c.get('UGC Deliverable ID')!==r.deliverableId)||(d.get('Content ID')&&d.get('Content ID')!==r.contentId))throw Error('Unlink the existing relationship first.');
   var creators=c.get('Creator IDs').split(/[,;\s]+/).filter(Boolean);
   if(r.intent==='link'&&!creators.includes(r.creatorId))creators.push(r.creatorId);
   receipt={request:r,state:'pending',before:{content:c.get('UGC Deliverable ID'),deliverable:d.get('Content ID'),creators:c.get('Creator IDs')},creators:r.intent==='link'?Array.from(new Set(creators)).join(', '):c.get('Creator IDs')};
   props.setProperty(key,JSON.stringify(receipt));
  }
  // Each value must be original or our intended value. Never overwrite third-party edits.
  if(![receipt.before.content,ct].includes(c.get('UGC Deliverable ID'))||![receipt.before.deliverable,dt].includes(d.get('Content ID'))||![receipt.before.creators,receipt.creators].includes(c.get('Creator IDs')))throw Error('Recovery conflict: inspect both records; do not use a new request ID.');
  if(c.get('Creator IDs')!==receipt.creators)laRelationshipSet_(c,'Creator IDs',receipt.creators);
  if(c.get('UGC Deliverable ID')!==ct)laRelationshipSet_(c,'UGC Deliverable ID',ct);
  if(d.get('Content ID')!==dt)laRelationshipSet_(d,'Content ID',dt);
  c=laRelationshipRow_(planner,'ID',r.contentId);d=laRelationshipRow_(deliverables,'Deliverable ID',r.deliverableId);
  if(c.get('UGC Deliverable ID')!==ct||d.get('Content ID')!==dt||c.get('Creator IDs')!==receipt.creators)throw Error('Final relationship verification failed.');
  receipt.state='complete';props.setProperty(key,JSON.stringify(receipt));
  return {ok:true,requestId:r.requestId,state:'complete'};
 }finally{lock.releaseLock();}
}
