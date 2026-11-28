/** Relationship-only extension. No headers, reporting tokens, metrics or approvals are changed. */
function ugcIntegrationProject_(id) {
    if (!id) return null;
    const s = SpreadsheetApp.openById('1iKA8pPrWGJGWvCdAGvtRuj8myyYHkhJI05n4sbSZbpE').getSheetByName('Project');
    if (!s) throw Error('Marketing Project sheet is missing.');
    const h = s.getRange(1, 1, 1, s.getLastColumn()).getDisplayValues()[0];
    if (h.indexOf('Project ID') < 0) throw Error('Marketing Project ID header is missing.');
    const rows = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, h.length).getDisplayValues() : [];
    const matches = rows.filter(r => r[h.indexOf('Project ID')] === id);
    if (matches.length !== 1) throw Error('Project ID is missing or duplicated.');
    return {id:id,name:matches[0][h.indexOf('Project Name')],type:matches[0][h.indexOf('Project Type')]};
}
function ugcIntegrationContent_(id) {
    const ss = SpreadsheetApp.openById('1iKA8pPrWGJGWvCdAGvtRuj8myyYHkhJI05n4sbSZbpE'), s = ss.getSheetByName('Planner');
    if (!s) throw Error('Marketing Planner sheet is missing.');
    const h = s.getRange(1, 1, 1, s.getLastColumn()).getDisplayValues()[0];
    ['ID','Creator IDs','UGC Deliverable ID'].forEach(k => {if(h.indexOf(k)<0)throw Error('Missing exact Planner header: '+k);});
    const rows = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, h.length).getDisplayValues() : [];
    const matches = rows.filter(r => r[h.indexOf('ID')] === id);
    if(matches.length!==1)throw Error('Content ID is missing or duplicated.');
    return Object.fromEntries(h.map((k,i)=>[k,matches[0][i]]));
}
function setCollaborationProject(id,projectId,user,expected) {
    marketing_(user);
    const f=collaboration_(id,user),next=text_(projectId,100),before=String(f.data['Project ID']||'');
    if(!headers_(f.sheet).includes('Project ID'))throw Error('Add the approved Project ID header before enabling this action.');
    expect_(f.data,expected);
    if(next)ugcIntegrationProject_(next);
    // A relationship change must never overwrite an existing content assignment.
    rows_('Deliverables').filter(o=>o.data['Collaboration ID']===id&&o.data['Content ID']).forEach(o=>{
        const content=ugcIntegrationContent_(String(o.data['Content ID']));
        if(next&&String(content['Preference ID']||'')!==next)throw Error('Linked content '+o.data['Content ID']+' has another or unresolved project. Resolve it in Studio first.');
    });
    updateRecord_(f.sheet,f.row,{'Project ID':next});
    log_('Collaboration',id,'Project relationship','Project ID',before,next,user);
    return {'Collaboration ID':id,'Project ID':next,'Updated At':record_(f.sheet,f.row)['Updated At']};
}
function setDeliverableContent(id,contentId,user,expectedContentId) {
    marketing_(user);
    const f=requireRecord_('Deliverables','Deliverable ID',id);collaboration_(f.data['Collaboration ID'],user);
    const next=text_(contentId,100),before=String(f.data['Content ID']||'');
    if(!headers_(f.sheet).includes('Content ID'))throw Error('Add the approved Content ID header before enabling this action.');
    if(before!==String(expectedContentId||''))throw Error('Deliverable content changed. Refresh before linking.');
    if(Number(f.data.Quantity||1)!==1)throw Error('Quantity must be one. Do not split historical submissions automatically.');
    if(before&&next&&before!==next)throw Error('Unlink the existing content relationship before linking another record.');
    if(next){
        const content=ugcIntegrationContent_(next);
        if(String(content['UGC Deliverable ID']||'')!==id)throw Error('Save the reciprocal Planner link first.');
        const ids=String(content['Creator IDs']||'').split(/[,;\s]+/).filter(Boolean);
        if(ids.indexOf(String(f.data['Creator ID']))<0)throw Error('Planner must include the deliverable creator.');
        const other=rows_('Deliverables').filter(o=>o.data['Deliverable ID']!==id&&String(o.data['Content ID']||'')===next);
        if(other.length)throw Error('Content is already linked to another deliverable.');
    } else if(before&&String(ugcIntegrationContent_(before)['UGC Deliverable ID']||'')===id)throw Error('Clear the reciprocal Planner link before unlinking.');
    updateRecord_(f.sheet,f.row,{'Content ID':next});
    log_('Deliverable',id,'Content relationship','Content ID',before,next,user);
    return {'Deliverable ID':id,'Content ID':next};
}
function previewUGCIntegration() {
    UGC_CACHE_={sheets:{},headers:{},rows:{}};
    const result={readOnly:true,source:'ugc-integration-1',headers:{},duplicateIds:{}};
    [['Collaborations','Project ID',45],['Deliverables','Content ID',30]].forEach(spec=>{
        const h=headers_(sheet_(spec[0]));result.headers[spec[0]]=h[spec[2]-1]===spec[1];
        const field=UGC.idFields[spec[0]],seen=new Set();result.duplicateIds[spec[0]]=[];
        rows_(spec[0]).forEach(o=>{const id=String(o.data[field]||'');if(seen.has(id))result.duplicateIds[spec[0]].push(id);seen.add(id);});
    });
    Logger.log(JSON.stringify(result));return result;
}
