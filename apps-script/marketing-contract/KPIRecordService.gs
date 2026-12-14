/** KPI Records extension. Owner-run durable approval migration; no new router or triggers. */
var LA_KPI_RECORDS = { version: 'records-4.2.2', sheet: 'KPI Records', headers: ['Record ID', 'Project ID', 'Record Type', 'Record Name', 'Category', 'Channel', 'Source Type', 'Source Reference', 'Planned Date', 'Record Date', 'Status', 'Evidence URL', 'Related KPI IDs', 'Metric Name', 'Metric Value', 'Verification Status', 'Owner', 'Created At', 'Updated At', 'Source Details', 'Record Target', 'Baseline', 'Reviewed By', 'Reviewed At', 'Verification Binding', 'Planned Budget', 'Actual Spend', 'Budget KPI ID','Budget Allocation ID','Committed Spend','Refund Amount','Spend Approval','Archived At','KPI Inclusion'], fields: ['Budget Allocation ID','Committed Spend','Refund Amount','Spend Approval','Archived At','KPI Inclusion','Planned Budget', 'Actual Spend', 'Budget KPI ID', 'Record Type', 'Record Name', 'Category', 'Channel', 'Source Type', 'Source Reference', 'Planned Date', 'Record Date', 'Status', 'Evidence URL', 'Related KPI IDs', 'Metric Name', 'Metric Value', 'Owner', 'Source Details', 'Record Target', 'Baseline'], types: ['Completion', 'Numeric', 'Hybrid'], aggregations: ['Completion Count', 'Numeric Sum', 'Numeric Average', 'Numeric Latest', 'Per Record Target'] };
function laKpiRecordsTable_(ctx){if(ctx.records)return ctx.records;var table=laKpiTable_(LA_KPI_RECORDS.sheet,'Record ID');LA_KPI_RECORDS.headers.filter(function(h){return ['Verification Status','Reviewed By','Reviewed At','Verification Binding','Planned Budget','Actual Spend','Budget KPI ID','Budget Allocation ID','Committed Spend','Refund Amount','Spend Approval','Archived At','KPI Inclusion'].indexOf(h)<0;}).forEach(function(h){if(table.headers.indexOf(h)<0)throw new Error('KPI Records header missing: '+h);});var approvals=PropertiesService.getScriptProperties().getProperties();table.rows.forEach(function(r){if(table.headers.indexOf('Verification Status')<0){var approval=approvals['LA_KPI_APPROVAL_'+r['Record ID']];var state=approval?JSON.parse(approval):null;r['Verification Status']=state&&state.binding===laKpiRecordBinding_(r)?state.status:'Pending';if(!state){var audits=ctx.updates.filter(function(u){var a=laKpiRecordAudit_(u);return a&&a.recordId===r['Record ID']&&a.record;}).sort(function(a,b){return String(b['Created At']).localeCompare(String(a['Created At']));});if(audits.length){var prior=laKpiRecordAudit_(audits[0]).record;if(prior['Verification Status']==='Verified'&&laKpiRecordBinding_(prior)===laKpiRecordBinding_(r)&&String(prior['Metric Value']??'')===String(r['Metric Value']??'')&&laKpiRecordDate_(prior['Record Date'])===laKpiRecordDate_(r['Record Date']))r['Verification Status']='Verified';}}}});table.rows.forEach(function(r){if(table.headers.indexOf('Verification Binding')>=0 && r['Verification Status']==='Verified' && r['Verification Binding']!==laKpiRecordBinding_(r)){r['Verification Status']='Pending';r['Reviewed By']='';r['Reviewed At']='';}});ctx.records=table;return table;}
function laKpiRecordIds_(r) { return String(r['Related KPI IDs'] || '').split(/[,;\n]/).map(function (id) { return id.trim(); }).filter(Boolean).filter(function (id, i, a) { return a.indexOf(id) === i; }); }
function laKpiRecordMeta_(r) { var m = String(r['Source Details'] || '').match(/\n?\[LA-KPI\](\{[^\n]*\})/); try {
    return m ? JSON.parse(m[1]) : {};
}
catch {
    return {};
} }
function laKpiRecordDetails_(text,type){var metadata=laKpiRecordMeta_({'Source Details':text});metadata.measurementType=type;return String(text||'').replace(/\n?\[LA-KPI\]\{[^\n]*\}/g,'').trim()+'\n[LA-KPI]'+JSON.stringify(metadata);}
function laKpiRecordNumber_(v) { if (v === '' || v === null || v === undefined || typeof v === 'boolean')
    return null; var n = Number(v); return isFinite(n) && n >= 0 ? n : null; }
function laKpiRecordType_(r, ctx) { var explicit = laKpiRecordMeta_(r).measurementType; if (LA_KPI_RECORDS.types.indexOf(explicit) >= 0)
    return explicit; var numeric = !!r['Metric Name'] || laKpiRecordNumber_(r['Record Target']) !== null; var linked = laKpiRecordIds_(r).map(function (id) { return ctx.kpis.filter(function (k) { return k['KPI ID'] === id; })[0]; }).filter(Boolean), completion = linked.some(function (k) { return /^(clips|posts|count|people|leads)$/i.test(k['Metric Unit']); }); return numeric ? (completion || /^(video|content|deliverable)$/i.test(String(r.Category || r['Record Type'])) ? 'Hybrid' : 'Numeric') : 'Completion'; }
function laKpiRecordDone_(status) { return ['completed', 'success', 'published', 'posted', 'done', 'ลงแล้ว', 'เผยแพร่แล้ว', 'เสร็จแล้ว', 'เสร็จสิ้น', 'สำเร็จ'].indexOf(String(status || '').trim().toLowerCase()) >= 0; }
function laKpiRecordDate_(v) { if (!v)
    return ''; if (v instanceof Date)
    return laKpiCell_(v); var s = String(v).trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) {
    var year = Number(m[3]);
    if (year >= 2400)
        year -= 543;
    s = String(year) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
} try {
    return laKpiOptionalDate_(s);
}
catch {
    return '';
} }
function laKpiRecordView_(ctx, r) {
 var type=laKpiRecordType_(r,ctx),actual=laKpiRecordNumber_(r['Metric Value']),target=laKpiRecordNumber_(r['Record Target']),base=laKpiRecordNumber_(r.Baseline),ids=laKpiRecordIds_(r),linked=ctx.kpis.filter(function(k){return ids.indexOf(k['KPI ID'])>=0;});
 if(base===null)base=0;
 var down=linked.length&&linked[0].Direction==='Decrease',numeric=type==='Completion'||actual===null||target===null||target===base||down&&base<target||!down&&target<base?null:down?(base-actual)/(base-target):(actual-base)/(target-base);
 var targets=target===null?[]:linked.filter(function(k){return laKpiRecordsRule_(ctx,k).aggregation!=='Completion Count';}).map(function(k){return {kpiId:k['KPI ID'],name:k['KPI Name'],target:target,inherited:false};});
 var raw=laKpiPublicRow_(r);raw['Source Details']=String(raw['Source Details']||'').replace(/\n?\[LA-KPI\]\{[^\n]*\}/g,'').trim();['Planned Date','Record Date'].forEach(function(h){raw[h]=laKpiRecordDate_(raw[h]);});
 return {targets:targets,id:r['Record ID'],projectId:r['Project ID'],values:raw,measurementType:type,completionProgress:type==='Numeric'?null:r.Status?laKpiRecordDone_(r.Status)?1:0:null,numericProgress:numeric,verified:r['Verification Status']==='Verified',relatedKpiIds:ids,version:laKpiRecordVersion_(r),editableFields:LA_KPI_RECORDS.fields.filter(function(h){return ['Planned Budget','Actual Spend','Budget KPI ID','Budget Allocation ID','Committed Spend','Refund Amount','Spend Approval','Archived At','KPI Inclusion'].indexOf(h)>=0&&ctx.records.headers.indexOf(h)<0||ctx.records.headers.indexOf(h)>=0&&!r._formulas[ctx.records.headers.indexOf(h)];})};
}
function laKpiRecordsRule_(ctx, k) {
    if (!ctx.recordRuleProperties)
        ctx.recordRuleProperties = PropertiesService.getScriptProperties().getProperties();
    var saved = ctx.recordRuleProperties['LA_KPI_RECORD_RULE_' + k['KPI ID']];
    if (saved)
        return JSON.parse(saved);
    var manual = ctx.updates.some(function (u) { return u['KPI ID'] === k['KPI ID'] && u['Value Type'] !== 'Definition' && u['Record Status'] === 'Valid'; });
    return { method: manual ? 'Manual' : 'Record-derived', aggregation: k['Aggregation Mode'] === 'Per Clip' ? 'Per Record Target' : ['Sum','Increment'].indexOf(k['Aggregation Mode'])>=0 ? 'Numeric Sum' : k['Aggregation Mode']==='Count'?'Completion Count' : /^(clips|posts|count)$/i.test(String(k['Metric Unit'])) ? 'Completion Count' : 'Numeric Latest', completedOnly: k['Aggregation Mode'] === 'Per Clip', inferred: true };
}
function laKpiRecordExcluded_(r) { return !!r['Archived At']||r['KPI Inclusion']==='Exclude'||['cancelled', 'canceled', 'archived', 'refunded', 'not kpis [factors]'].indexOf(String(r.Status || '').trim().toLowerCase()) >= 0; }
function laKpiRecordCategory_(record, kpi) {
    var metric = String(record['Metric Name'] || kpi && kpi['Metric Unit'] || '').toLowerCase();
    if (/^(followers|page likes)$/.test(metric) && ['', 'social media', 'audience / reach'].indexOf(String(record.Category || '').toLowerCase()) >= 0)
        return 'Audience / Reach';
    return record.Category || 'Other';
}
function laKpiRecordVersion_(record){var values=LA_KPI_RECORDS.headers.filter(function(h){return ['Planned Budget','Actual Spend','Budget KPI ID','Budget Allocation ID','Committed Spend','Refund Amount','Spend Approval','Archived At','KPI Inclusion'].indexOf(h)<0;}).map(function(h){return record[h]===undefined||record[h]===null?'':record[h];});if(['Planned Budget','Actual Spend','Budget KPI ID'].some(function(h){return record[h]!==undefined&&record[h]!==null&&record[h]!=='';}))values.push(['Planned Budget','Actual Spend','Budget KPI ID'].map(function(h){return record[h]??'';}));if(['Budget Allocation ID', 'Committed Spend', 'Refund Amount', 'Spend Approval', 'Archived At', 'KPI Inclusion'].some(function(h){return record[h]!==undefined&&record[h]!==null&&record[h]!=='';}))values.push(['Budget Allocation ID', 'Committed Spend', 'Refund Amount', 'Spend Approval', 'Archived At', 'KPI Inclusion'].map(function(h){return record[h]??'';}));return laKpiHash_(values);}
function laKpiCanonicalRecordUrl_(value) {
    var text = String(value || '').trim().replace(/#.*$/, '').replace(/^http:/i, 'https:');
    var parts = text.split('?'), base = parts.shift().replace(/^https:\/\/(?:www\.|m\.|mbasic\.)/i, 'https://').replace(/\/$/, '');
    var query = parts.join('?').split('&').filter(function (part) { return part && !/^(utm_[^=]*|fbclid|igshid|igsh|mibextid|ref|refsrc|__tn__|__cft__)=/i.test(part); }).sort();
    return base + (query.length ? '?' + query.join('&') : '');
}
function laKpiRecordIdentity_(r, publication) {
    if (r['Source Type'] === 'KPI Update Migration')
        return 'legacy:' + r['Source Reference'];
    var source = String(r['Source Reference'] || '').trim(), url = laKpiCanonicalRecordUrl_(r['Evidence URL']);
    if (publication && /^https?:\/\//i.test(url))
        return 'url:' + url;
    if (source)
        return ['source', r['Source Type'], source, r['Record Type'], r.Category, r.Channel].join(':');
    return 'id:' + r['Record ID'];
}
function laKpiRecordsResult_(){return null; /* Only the website engine calculates measured performance. */}
function laKpiRecordAudit_(u) { if (!u['Definition JSON'])
    return null; try {
    var a = JSON.parse(u['Definition JSON']);
    return a._type === 'KPI Record' || a._type === 'KPI Record Rule' ? a : null;
}
catch {
    return null;
} }
function previewKpiRecords() { var ctx = laKpiContext_(), table = laKpiRecordsTable_(ctx); var report = { ok: true, headers: table.headers, count: table.rows.length, formulaPolicy: 'Existing formulas are never replaced; no sheet/column creation.', projects: Array.from(new Set(table.rows.map(function (r) { return r['Project ID']; }))) }; console.log(JSON.stringify(report)); return report; }
function laKpiRecordsDispatch_(b) { if (String(b.action || '').indexOf('kpi.records.') !== 0)
    return null; var write = ['kpi.records.create', 'kpi.records.update', 'kpi.records.verify', 'kpi.records.setRule','kpi.records.setAllocation'].indexOf(b.action) >= 0, actor = laKpiActor_(b, write), id = laKpiText_(b.projectId, 100); if (!id)
    throw new Error('projectId is required.'); laKpiProjectAccess_(actor, id); var lock = laLock_(); lock.waitLock(30000); try {
    var ctx = laKpiContext_(), table = laKpiRecordsTable_(ctx);
    laKpiFind_(ctx.projects, id, 'Project ID');
    if (b.action === 'kpi.records.list')
        return { ok: true, budgetHistory:ctx.updates.filter(function(u){if(u['Project ID']!==id)return false;try{return JSON.parse(u['Definition JSON']||'{}')._type==='Budget Allocation';}catch(e){return false;}}).map(function(u){return {at:u['Created At'],by:u['Updated By'],notes:u.Notes};}),budgetAllocations:laKpiBudgetAllocations_(id), records: table.rows.filter(function (r) { return r['Project ID'] === id; }).map(function (r) { return laKpiRecordView_(ctx, r); }) };
    if (b.action === 'kpi.records.history') {
        if (actor.role === 'viewer')
            throw new Error('Reporting permission is required.');
        var record = laKpiFind_(table.rows, b.recordId, 'Record ID');
        if (record['Project ID'] !== id)
            throw new Error('Record does not belong to this project.');
        var seen = {};
        return { ok: true, history: ctx.updates.filter(function (u) { var a = laKpiRecordAudit_(u); if (!a || a.recordId !== record['Record ID'] || seen[a.requestId])
                return false; seen[a.requestId] = true; return true; }).map(function (u) { return Object.assign(laKpiPublicRow_(u), { recordAudit: laKpiRecordAudit_(u) }); }) };
    }
    if (!write)
        throw new Error('Unsupported KPI Records action.');
    if(b.action==='kpi.records.setAllocation')return laKpiBudgetAllocationWrite_(ctx,b,actor);
    return laKpiRecordWrite_(ctx, b, actor);
}
finally {
    lock.releaseLock();
} }
function laKpiRecordWrite_(ctx, b, actor) {
    if (['Verification Status','Reviewed By','Reviewed At','Verification Binding'].some(function(h){return ctx.records.headers.indexOf(h)<0;})) throw new Error('The script owner must run migrateKpiApprovalStorage before reporting. Existing results are unchanged.');
    var id = b.projectId, requestId = laKpiText_(b.requestId, 80);
    if (!/^[A-Za-z0-9._:-]{8,80}$/.test(requestId))
        throw new Error('A stable requestId is required.');
    if(PropertiesService.getScriptProperties().getProperty('LA_KPI_RETIRED_REQUEST_'+laKpiHash_(requestId))) throw new Error('This old request was archived because it conflicts with reconciled data. Start a new report using the current saved record.');
    var editor = ['editor', 'admin'].indexOf(actor.role) >= 0;
    if (b.action === 'kpi.records.create' && !editor) {
        var reportLinks = laKpiRecordIds_(b.changes || {});
        if (reportLinks.length !== 1)
            throw new Error('Select one KPI for a new numeric report.');
        var reportKpi = laKpiFind_(ctx.kpis, reportLinks[0], 'KPI ID');
        if (reportKpi['Project ID'] !== id || !['Numeric Latest', 'Numeric Sum', 'Numeric Average'].includes(laKpiRecordsRule_(ctx, reportKpi).aggregation) || b.measurementType !== 'Numeric')
            throw new Error('Numeric reporting is unavailable for this KPI.');
    }
    if (b.action === 'kpi.records.verify' && !editor)
        throw new Error('Editor permission is required.');
    if (b.action === 'kpi.records.setRule' && actor.role !== 'admin')
        throw new Error('Only KPI admins can change reporting rules.');
    var hashInput = { actor: actor.email, project: id, action: b.action, recordId: b.recordId || '', kpiId: b.kpiId || '', changes: b.changes || {}, type: b.measurementType || '', version: b.expectedVersion || '', verified: b.verified === true, rule: b.rule || {}, confirm: b.confirmSwitch === true };if(b.reviewState)hashInput.reviewState=b.reviewState;var hash=laKpiHash_(hashInput), props = PropertiesService.getScriptProperties(), key = 'LA_KPI_RECORD_REQUEST_' + laKpiHash_(requestId), encoded = props.getProperty(key), j = encoded ? JSON.parse(encoded) : null;
    var receipt = ctx.updates.filter(function (u) { return u['Request ID'] === requestId; })[0];
    if (receipt && !j) {
        if (receipt['Request Hash'] !== hash)
            throw new Error('requestId was already used with different input.');
        var audit = laKpiRecordAudit_(receipt);
        if (!audit)
            throw new Error('requestId belongs to another operation.');
        if (audit.projectId !== id)
            throw new Error('Project mismatch.');
        if (audit.recordId && props.getProperty('LA_KPI_RECORD_PENDING_' + audit.recordId) === requestId)
            props.deleteProperty('LA_KPI_RECORD_PENDING_' + audit.recordId);
        return { ok: true, replayed: true, id: audit.recordId || audit.kpiId, savedVersion: audit.record ? laKpiRecordVersion_(audit.record) : undefined };
    }
    if (j && j.hash !== hash)
        throw new Error('requestId was already used with different input.');
    if (!j) {
        var now = new Date().toISOString();
        if (b.action === 'kpi.records.setRule') {
            var k = laKpiFind_(ctx.kpis, b.kpiId, 'KPI ID');
            if (k['Project ID'] !== id)
                throw new Error('KPI does not belong to this project.');
            var previous = laKpiRecordsRule_(ctx, k), rule = b.rule || {};
            if(b.expectedVersion!==undefined&&Number(b.expectedVersion)!==Number(previous.version||0))throw new Error('Reporting rule changed. Refresh before saving.');
            if (rule.method !== 'Record-derived' || LA_KPI_RECORDS.aggregations.indexOf(rule.aggregation) < 0)
                throw new Error('Invalid reporting rule.');
            if (previous.method !== rule.method && ctx.updates.some(function (u) { return u['KPI ID'] === k['KPI ID'] && u['Value Type'] !== 'Definition'; }) && !b.confirmSwitch)
                throw new Error('Confirm the reporting-method switch; existing manual history will be preserved.');
            j = { hash: hash, kind: 'rule', projectId: id, kpiId: k['KPI ID'], rule: { method: rule.method, aggregation: rule.aggregation, completedOnly: rule.completedOnly === true, version:Number(previous.version||0)+1, goal:laKpiPeriodGoal_(rule,k) }, before: previous, links: [k['KPI ID']], now: now, actor: actor.email };
        }
        else {
            var table = ctx.records, current = b.recordId ? laKpiFind_(table.rows, b.recordId, 'Record ID') : null;
            if (b.action !== 'kpi.records.create' && !current)
                throw new Error('recordId is required.');
            if (current && current['Project ID'] !== id)
                throw new Error('Record does not belong to this project.');
            if (current && laKpiRecordView_(ctx, current).version !== b.expectedVersion)
                throw new Error('Record changed. Refresh before saving.');
            if (props.getProperty('LA_KPI_RECORD_PENDING_' + (b.recordId || '')))
                throw new Error('Previous record request is incomplete; retry the original request.');
            if(current&&current['Archived At']&&b.action!=='kpi.records.verify'&&!(Object.keys(b.changes||{}).length===1&&b.changes['Archived At']===''))throw new Error('Restore this archived record before editing.');
            if(current&&current['Archived At']&&b.action==='kpi.records.verify')throw new Error('Restore this archived record before approval.');
            var changes = b.changes || {}, record = current ? laKpiPublicRow_(current) : { 'Project ID': id, 'Verification Status': 'Unverified', 'Created At': now }, before = {};
            Object.keys(changes).forEach(function (h) { if (LA_KPI_RECORDS.fields.indexOf(h) < 0)
                throw new Error('Protected record field: ' + h); if (!editor && b.action !== 'kpi.records.create' && ['Metric Value', 'Record Date', 'Planned Date', 'Status', 'Evidence URL'].indexOf(h) < 0)
                throw new Error('Editor permission is required to change ' + h); if (current && current._formulas[table.headers.indexOf(h)])
                throw new Error('Formula-controlled record field: ' + h); if(h==='Archived At'){if(!editor)throw new Error('Editor permission is required to archive records.');changes[h]=changes[h]?now:'';} if(!editor&&['Archived At','KPI Inclusion'].indexOf(h)>=0&&changes[h]!==''&&changes[h]!=='Include')throw new Error('Editor permission is required to change calculation eligibility.'); before[h] = record[h] === undefined ? '' : record[h]; record[h] = changes[h]; });
            if (!editor && !current) {
                var reportValue = changes['Metric Value'], reportDate = changes['Record Date'];
                if (b.reviewState!=='Draft'&&(laKpiRecordNumber_(reportValue) === null || !reportDate))
                    throw new Error('Result and reporting date are required.');
                record = Object.assign(record, { 'Record Type': 'Measurement', 'Record Name': reportKpi['KPI Name'] + ' · ' + (reportDate||'Draft'), Category: laKpiRecordCategory_(record, reportKpi), Channel: reportKpi.Platform || '', 'Source Type': 'Planner Website', 'Source Reference': '', 'Metric Name': reportKpi['Metric Unit'], 'Related KPI IDs': reportKpi['KPI ID'], Owner: actor.email, Status: 'Completed', 'Record Target': changes['Record Target']===undefined?'':changes['Record Target'], 'Source Details': String(changes['Source Details'] || '') });
            }
            if (!current || Object.prototype.hasOwnProperty.call(changes, 'Category'))
                record.Category = laKpiRecordCategory_(record);
            ['Record Type', 'Record Name', 'Category', 'Channel', 'Source Type', 'Source Reference', 'Status', 'Evidence URL', 'Metric Name', 'Owner', 'Source Details'].forEach(function (h) { record[h] = laKpiText_(record[h], h === 'Source Details' ? 1200 : h === 'Evidence URL' ? 1500 : 250); });
            if (!record['Record Name'])
                throw new Error('Record Name is required.');
            if (record['Evidence URL'] && !/^https?:\/\/[^\s]+$/i.test(record['Evidence URL'])) {
                if (Object.prototype.hasOwnProperty.call(changes, 'Evidence URL'))
                    throw new Error('Evidence URL must use http or https.');
            }
            if (!current)
                record.Category = laKpiRecordCategory_(record, null);
            ['Planned Date', 'Record Date'].forEach(function (h) { if (Object.prototype.hasOwnProperty.call(changes, h))
                record[h] = laKpiOptionalDate_(changes[h]); });
            if (record['Record Date'] && laKpiRecordDate_(record['Record Date']) > laKpiToday_())
                throw new Error('Record Date cannot be in the future.');
            record.Baseline = laKpiNumber_(record.Baseline, false, 'Baseline');
            record['Metric Value'] = laKpiNumber_(record['Metric Value'], false);
            record['Record Target'] = laKpiNumber_(record['Record Target'], false);
            ['Planned Budget','Actual Spend','Committed Spend','Refund Amount'].forEach(function(h){if(Object.prototype.hasOwnProperty.call(changes,h))record[h]=laKpiBudgetNumber_(record[h],h);});
            if(!editor&&['Planned Budget','Actual Spend','Budget KPI ID','Budget Allocation ID','Committed Spend','Refund Amount','Spend Approval'].some(function(h){return changes[h]!==undefined&&changes[h]!==''&&changes[h]!==null;}))throw new Error('Editor permission is required to manage spending.');
            if((laKpiRecordNumber_(record['Committed Spend'])||laKpiRecordNumber_(record['Refund Amount']))&&!record['Record Date'])throw new Error('A reporting date is required for financial entries.');
            if(record['Actual Spend']!==null&&record['Actual Spend']!==undefined&&record['Actual Spend']!==''&&!record['Record Date'])throw new Error('A reporting date is required for actual spend.');
            if(record['KPI Inclusion']&&!['Include','Exclude'].includes(record['KPI Inclusion']))throw new Error('Choose Include or Exclude for KPI calculation.');
            if(record['Spend Approval']&&!['Pending','Approved','Excluded'].includes(record['Spend Approval']))throw new Error('Choose a spending approval state.');
            if(laKpiRecordNumber_(record['Refund Amount'])> (laKpiRecordNumber_(record['Actual Spend'])||0))throw new Error('Refund cannot exceed actual spend.');
            record['Budget Allocation ID']=laKpiText_(record['Budget Allocation ID'],100);
            if(record['Budget Allocation ID']){var allocation=laKpiBudgetAllocations_(id).filter(function(a){return a.id===record['Budget Allocation ID'];})[0];if(!allocation)throw new Error('Choose an allocation in this project.');if(!allocation.active&&(!current||current['Budget Allocation ID']!==allocation.id))throw new Error('Restore the allocation before assigning spending.');}
            var links = laKpiRecordIds_(record);
            if ((!links.length&&!record['Budget Allocation ID']) || links.length > 12)
                throw new Error('Select 1–12 related KPI IDs.');
            links.forEach(function (kid) { var kpi = laKpiFind_(ctx.kpis, kid, 'KPI ID'); if (kpi['Project ID'] !== id)
                throw new Error('Related KPI belongs to another project.'); });
            if(Object.prototype.hasOwnProperty.call(record,'Budget KPI ID'))record['Budget KPI ID']=laKpiText_(record['Budget KPI ID'],100);
            if(!record['Budget Allocation ID']&&record['Budget KPI ID']){
              var budgetKpi=laKpiFind_(ctx.kpis,record['Budget KPI ID'],'KPI ID');
              if(budgetKpi['Project ID']!==id||!links.some(function(kid){var linked=laKpiFind_(ctx.kpis,kid,'KPI ID');return (linked['Budget Source KPI ID']||kid)===(budgetKpi['Budget Source KPI ID']||budgetKpi['KPI ID']);}))throw new Error('Choose a budget belonging to a related KPI in this project.');
            }
            if(!record['Budget Allocation ID']&&!record['Budget KPI ID']&&record['Actual Spend']!==null&&record['Actual Spend']!==undefined&&record['Actual Spend']!==''){
              var allocations=links.map(function(kid){var k=laKpiFind_(ctx.kpis,kid,'KPI ID');return k['Budget Source KPI ID']||kid;}).filter(function(kid,i,a){return a.indexOf(kid)===i;});
              if(allocations.length>1)throw new Error('Choose one budget allocation for this spending record.');
              record['Budget KPI ID']=allocations[0];
            }
            record['Related KPI IDs'] = links.join(', ');
            var type = b.measurementType || laKpiRecordType_(record, ctx);
            if (LA_KPI_RECORDS.types.indexOf(type) < 0)
                throw new Error('Invalid measurement type.');
            if (!editor && current && type !== laKpiRecordType_(current, ctx))
                throw new Error('Editor permission is required to change measurement type.');
            if (type !== 'Completion' && record['Record Target'] !== null && record['Record Target'] < 0)
                throw new Error('Record Target must be non-negative.');
            record['Source Details'] = laKpiRecordDetails_(record['Source Details'], type);
            if (b.action === 'kpi.records.verify') {
                record['Verification Status'] = b.verified === true ? 'Verified' : 'Unverified';
                if (b.verified === true && ((!/^https?:\/\/[^\s]+$/i.test(record['Evidence URL']) && !(type === 'Numeric' && record['Record Date'] && record['Metric Value'] !== null)) || (!record.Status && record['Metric Value'] === null)))
                    throw new Error('Verification requires evidence and a reported status or metric.');
            }
            else {
                var sourceChanged = Object.keys(changes).some(function (h) { return ['Evidence URL', 'Related KPI IDs', 'Metric Name', 'Record Type', 'Category', 'Channel', 'Source Type', 'Source Reference'].indexOf(h) >= 0 && String(changes[h] ?? '') !== String((current && current[h]) ?? ''); }) || current && type !== laKpiRecordType_(current, ctx);
                var reported = record['Metric Value'] !== null || laKpiRecordDone_(record.Status), numericDated = type === 'Numeric' && record['Metric Value'] !== null && !!record['Record Date'], evidenced = /^https?:\/\/[^\s]+$/i.test(record['Evidence URL']);
                var plannedGoal = !reported && (record['Record Target'] !== null || type === 'Completion');
                var allowed = editor && (!current || !sourceChanged) && !laKpiRecordExcluded_(record) && (reported && (numericDated || evidenced) || plannedGoal);
                var resultChanged=current&&['Metric Value','Record Date','Status'].some(function(h){return Object.prototype.hasOwnProperty.call(changes,h)&&String(changes[h]??'')!==String(current[h]??'');});
                record['Verification Status'] = current&&current['Verification Status']==='Verified'&&!sourceChanged&&!resultChanged?'Verified':'Pending';
            }
            if(b.action!=='kpi.records.verify'&&b.reviewState){if(['Draft','Pending'].indexOf(b.reviewState)<0)throw new Error('Choose Draft or Pending review.');if(b.reviewState==='Draft')record['Verification Status']='Draft';}
            var sameApproval = current && current['Verification Status'] === 'Verified' && record['Verification Status'] === 'Verified' && !sourceChanged && b.action !== 'kpi.records.verify';
            record['Reviewed By'] = sameApproval ? (current['Reviewed By'] || '') : record['Verification Status'] === 'Verified' || b.action === 'kpi.records.verify' ? actor.email : '';
            record['Reviewed At'] = sameApproval ? (current['Reviewed At'] || '') : record['Verification Status'] === 'Verified' || b.action === 'kpi.records.verify' ? now : '';
            record['Verification Binding'] = laKpiRecordBinding_(record);
            var checkRow = current ? current._row : 2;
            Object.keys(record).forEach(function (h) { var c = table.headers.indexOf(h); if (c >= 0 && LA_KPI_RECORDS.fields.indexOf(h) >= 0)
                laKpiValidateCell_(table.sheet, checkRow, c + 1, h, record[h]); });
            record['Updated At'] = now;
            record['Record ID'] = current ? current['Record ID'] : laNextId_(table.sheet, { prefix: 'KPC', idCol: 1, digits: 4 });
            var allLinks = links.concat(current ? laKpiRecordIds_(current) : []).filter(function (k, i, a) { return a.indexOf(k) === i; }).sort();
            j = { hash: hash, kind: 'record', projectId: id, recordId: record['Record ID'], record: record, before: before, links: allLinks, now: now, actor: actor.email, type: type, event: b.action.split('.').pop() };
        }
        j.requestId = requestId;
        if(!j.links.length)j.links=[''];
        j.updateIds = j.links.map(function () { return laKpiNext_(ctx.history); });
        if (JSON.stringify(j).length > 8000)
            throw new Error('Record request is too large; shorten source details.');
        props.setProperty(key, JSON.stringify(j));
        if (j.recordId)
            props.setProperty('LA_KPI_RECORD_PENDING_' + j.recordId, requestId);
    }
    if (j.record && !Object.prototype.hasOwnProperty.call(j.record, 'Verification Binding')) {
        j.record['Verification Binding'] = laKpiRecordBinding_(j.record);
        j.record['Reviewed By'] = '';
        j.record['Reviewed At'] = '';
    }
    if (j.kind === 'rule') {
        props.setProperty('LA_KPI_RECORD_RULE_' + j.kpiId, JSON.stringify(j.rule));
        ctx.recordRuleProperties = null;
    }
    else {
        var old = ctx.records.rows.filter(function (r) { return r['Record ID'] === j.recordId; })[0], row;
        if (old) {
            row = old._row;
            var diff = {};
            Object.keys(j.record).forEach(function (h) { if (h.charAt(0) !== '_' && ctx.records.headers.indexOf(h) >= 0 && LA_KPI_RECORDS.headers.indexOf(h) >= 0 && old[h] !== j.record[h])
                diff[h] = j.record[h]; });
            laKpiWriteCells_(ctx.records, row, diff);
            Object.assign(old, j.record);
        }
        else {
            var width = ctx.records.headers.length, count = Math.max(0, ctx.records.sheet.getLastRow() - 1), raw = count ? ctx.records.sheet.getRange(2, 1, count, width).getValues() : [];
            row = raw.findIndex(function (r) { return !r[0] && r.slice(0, 21).every(function (v) { return v === '' || v === null; }); });
            row = row >= 0 ? row + 2 : ctx.records.sheet.getLastRow() + 1;
            if (row > ctx.records.sheet.getMaxRows())
                ctx.records.sheet.insertRowsAfter(ctx.records.sheet.getMaxRows(), 1);
            var write = {};
            Object.keys(j.record).forEach(function (h) { if (ctx.records.headers.indexOf(h) >= 0 && LA_KPI_RECORDS.headers.indexOf(h) >= 0)
                write[h] = j.record[h]; });
            laKpiWriteCells_(ctx.records, row, write);
            old = Object.assign({ _row: row, _formulas: ctx.records.sheet.getRange(row, 1, 1, width).getFormulas()[0] }, j.record);
            ctx.records.rows.push(old);
        }
    }
    var audit = { _type: j.kind === 'rule' ? 'KPI Record Rule' : 'KPI Record', projectId: id, recordId: j.recordId || '', kpiId: j.kpiId || '', event: j.event || 'rule', record: j.record || null, before: j.before, rule: j.rule || null, requestId: requestId };
    // Approval is persisted atomically with the record; legacy properties remain recovery-only.
    j.links.forEach(function (kid, i) { var rid = i ? requestId + ':' + kid : requestId; if (ctx.updates.some(function (u) { return u['Request ID'] === rid; }))
        return; laKpiAppend_(ctx.history, { 'Update ID': j.updateIds[i], 'KPI ID': kid, 'Project ID': id, 'Reporting Date': laKpiToday_(), 'Value Type': 'Definition', Notes: j.kind === 'rule' ? 'Reporting method updated' : 'Record ' + j.event + ': ' + j.recordId, 'Updated By': j.actor, 'Created At': j.now, 'Record Status': 'Valid', 'Request ID': rid, 'Request Hash': hash, 'Definition JSON': JSON.stringify(audit) }); });
    j.links.filter(Boolean).forEach(function (kid) { var k = laKpiFind_(ctx.kpis, kid, 'KPI ID'); if (laKpiRecordsRule_(ctx, k).method === 'Record-derived')
        laKpiPersistCalc_(ctx, k); });
    props.deleteProperty(key);
    if (j.recordId)
        props.deleteProperty('LA_KPI_RECORD_PENDING_' + j.recordId);
    return { ok: true, id: j.recordId || j.kpiId, savedVersion: j.record ? laKpiRecordVersion_(j.record) : undefined, record: j.record ? laKpiRecordView_(ctx, laKpiFind_(ctx.records.rows, j.recordId, 'Record ID')) : null, kpis: j.links.filter(Boolean).map(function (kid) { return laKpiView_(ctx, laKpiFind_(ctx.kpis, kid, 'KPI ID')); }) };
}
/** Run by the script owner. Reuses audited writes and checks totals before switching each KPI. */
function migrateKpiReportsToRecords(){throw new Error('Automatic legacy migration is disabled. Review a record-by-record migration plan first.');}
/** Read-only diagnostics. Does not run a migration or repair partially written records. */
function checkUnifiedKpiRecords() {
    var ctx = laKpiContext_();
    laKpiRecordsTable_(ctx);
    var partial = ctx.records.rows.filter(function (r) { return !r['Record Name'] || !r.Category || !laKpiRecordIds_(r).length; }).map(function (r) { return { id: r['Record ID'], row: r._row, name: r['Record Name'] || '', issue: 'Incomplete row; use the original retained request for recovery. Do not create a duplicate.' }; });
    var report = { ok: true, apiVersion: LA_KPI_RECORDS.version, advancedSheetsEnabled: typeof Sheets !== 'undefined' && !!Sheets.Spreadsheets && !!Sheets.Spreadsheets.batchUpdate, partialRecords: partial, legacyManualKpis: ctx.kpis.filter(function (k) { return laKpiRecordsRule_(ctx, k).method === 'Manual'; }).map(function (k) { return k['KPI ID']; }), directActualsNeedingMigration: ctx.kpis.filter(function (k) { var c = ctx.track.headers.indexOf('Current Value'); return !k._formulas[c] && laKpiRecordNumber_(k['Current Value']) !== null; }).map(function (k) { return { id: k['KPI ID'], value: k['Current Value'] }; }), externalFormulaKpis: ctx.kpis.filter(function (k) { return /(?:Project|Leads)!/.test(k._formulas[ctx.track.headers.indexOf('Current Value')] || ''); }).map(function (k) { return k['KPI ID']; }), formulaPolicy: 'Existing sheet formulas remain unchanged; use returned API results until formula migration is reconciled.' };
    console.log(JSON.stringify(report));
    return report;
}

/** Approval is tied to the source and KPI links, never to a removed sheet column. */
function laKpiRecordBinding_(r){return laKpiHash_(['Evidence URL','Related KPI IDs','Metric Name','Record Type','Category','Channel','Source Type','Source Reference','Record Target'].map(function(h){return r[h]===null||r[h]===undefined?'':r[h];}));}


/** Preview only. Never approves a pending record or changes a measurement. */
function previewKpiApprovalStorage() {
    var ctx = laKpiContext_(), table = laKpiRecordsTable_(ctx), props = PropertiesService.getScriptProperties().getProperties();
    var pending = Object.keys(props).filter(function(k){return k.indexOf('LA_KPI_RECORD_PENDING_')===0 || k.indexOf('LA_KPI_RECORD_REQUEST_')===0;});
    var counts = {};
    table.rows.forEach(function(r){var status=r['Verification Status']||'Unverified';counts[status]=(counts[status]||0)+1;});
    var report={ok:true, version:LA_KPI_RECORDS.version, records:table.rows.length, approvalCounts:counts,
        newColumns:['Verification Status','Reviewed By','Reviewed At','Verification Binding'].filter(function(h){return table.headers.indexOf(h)<0;}),
        unfinishedRequests:pending.length, ready:pending.length===0,
        note:'Migration preserves existing effective decisions. Unknown original reviewer/date stay blank. No targets, baselines, results, links or historical dates change.'};
    console.log(JSON.stringify(report)); return report;
}

/** Owner runs once before deploying this replacement. Safe retry uses the frozen backup. */
function migrateKpiApprovalStorage() {
    var lock=laLock_();lock.waitLock(30000);
    try {
        var props=PropertiesService.getScriptProperties(), key='LA_KPI_DURABLE_APPROVAL_MIGRATION_V1';
        var saved=props.getProperty(key), state=saved?JSON.parse(saved):null;
        if(state && state.complete){console.log(JSON.stringify(state));return state;}
        var all=props.getProperties();
        if(Object.keys(all).some(function(k){return k.indexOf('LA_KPI_RECORD_PENDING_')===0 || k.indexOf('LA_KPI_RECORD_REQUEST_')===0;}))
            throw new Error('An unfinished record save exists. Recover its original request before migration; do not clear its request state.');
        var ss=laSpreadsheet_(), ctx=laKpiContext_(), table=laKpiRecordsTable_(ctx);
        var columns=['Verification Status','Reviewed By','Reviewed At','Verification Binding'];
        if(!state){
            // Snapshot effective approval BEFORE creating any live approval columns.
            var snapshot=table.rows.map(function(r){
                var reviewedBy=r['Reviewed By']||'', reviewedAt=r['Reviewed At']||'';
                // Last record writer is not necessarily its reviewer. Only explicit matching review events establish metadata.
                if(!reviewedBy && !reviewedAt && r['Verification Status']==='Verified'){
                    var reviews=ctx.updates.filter(function(u){var a=laKpiRecordAudit_(u);return a && a.event==='verify' && a.recordId===r['Record ID'] && a.record && a.record['Verification Status']==='Verified' && laKpiRecordBinding_(a.record)===laKpiRecordBinding_(r);}).sort(function(a,b){return String(b['Created At']).localeCompare(String(a['Created At']));});
                    if(reviews.length){reviewedBy=reviews[0]['Updated By']||'';reviewedAt=reviews[0]['Created At']||'';}
                }
                return {row:r._row,id:r['Record ID'],values:[r['Verification Status']||'Unverified',reviewedBy,reviewedAt,laKpiRecordBinding_(r)]};
            });
            var stamp=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone(),'yyyyMMdd-HHmmss');
            var backup=table.sheet.copyTo(ss).setName('Backup Approval Records '+stamp);
            var historyBackup=ctx.history.sheet.copyTo(ss).setName('Backup Approval History '+stamp);
            var backupHeaders=table.headers.slice();
            columns.forEach(function(h){if(backupHeaders.indexOf(h)<0)backupHeaders.push(h);});
            if(backup.getMaxColumns()<backupHeaders.length)backup.insertColumnsAfter(backup.getMaxColumns(),backupHeaders.length-backup.getMaxColumns());
            columns.forEach(function(h){backup.getRange(1,backupHeaders.indexOf(h)+1,backup.getMaxRows(),1).clearDataValidations();});
            backup.getRange(1,1,1,backupHeaders.length).setValues([backupHeaders]);
            laKpiApprovalBackfill_(backup,backupHeaders,snapshot,columns);
            backup.hideSheet();historyBackup.hideSheet();SpreadsheetApp.flush();
            state={backup:backup.getName(),historyBackup:historyBackup.getName(),spreadsheetUrl:ss.getUrl(),records:snapshot.length,complete:false};
            // Frozen recovery snapshot survives an interrupted live backfill.
            props.setProperty(key,JSON.stringify(state));
        }
        var frozen=laKpiTable_(state.backup,'Record ID'), live=laKpiTable_(LA_KPI_RECORDS.sheet,'Record ID');
        if(frozen.rows.length!==live.rows.length)throw new Error('Record count changed since backup. Resolve before retrying migration.');
        var originalHeaders=frozen.headers.filter(function(h){return columns.indexOf(h)<0;});
        frozen.rows.forEach(function(r){var current=laKpiFind_(live.rows,r['Record ID'],'Record ID');originalHeaders.forEach(function(h){if(JSON.stringify(current[h])!==JSON.stringify(r[h]))throw new Error('Record changed since migration backup: '+r['Record ID']+' / '+h);});});
        var headers=live.headers.slice();columns.forEach(function(h){if(headers.indexOf(h)<0)headers.push(h);});
        if(live.sheet.getMaxColumns()<headers.length)live.sheet.insertColumnsAfter(live.sheet.getMaxColumns(),headers.length-live.sheet.getMaxColumns());
        columns.forEach(function(h){live.sheet.getRange(1,headers.indexOf(h)+1,live.sheet.getMaxRows(),1).clearDataValidations();});
        live.sheet.getRange(1,1,1,headers.length).setValues([headers]);
        laKpiApprovalBackfill_(live.sheet,headers,frozen.rows.map(function(r){return {row:laKpiFind_(live.rows,r['Record ID'],'Record ID')._row,values:columns.map(function(h){return r[h]||'';})};}),columns);
        // Internal fingerprint is hidden. Review fields remain visible for inspection.
        live.sheet.hideColumns(headers.indexOf('Verification Binding')+1);
        SpreadsheetApp.flush();
        var verified=laKpiRecordsTable_({updates:ctx.updates});
        frozen.rows.forEach(function(r){var actual=laKpiFind_(verified.rows,r['Record ID'],'Record ID');columns.forEach(function(h){if(String(actual[h]||'')!==String(r[h]||''))throw new Error('Approval backfill verification failed: '+r['Record ID']+' / '+h);});});
        state.complete=true;state.completedAt=new Date().toISOString();props.setProperty(key,JSON.stringify(state));
        console.log(JSON.stringify(state));return state;
    } finally {lock.releaseLock();}
}

function laKpiApprovalBackfill_(sheet,headers,snapshot,columns){
    var count=Math.max(0,sheet.getLastRow()-1);if(!count)return;
    // Preflight every approval column before writing any of them.
    columns.forEach(function(h){if(sheet.getRange(2,headers.indexOf(h)+1,count,1).getFormulas().some(function(r){return !!r[0];}))throw new Error('Approval field contains a formula: '+h);});
    columns.forEach(function(h,i){var range=sheet.getRange(2,headers.indexOf(h)+1,count,1),values=range.getValues();snapshot.forEach(function(r){values[r.row-2]=[r.values[i]];});range.clearDataValidations();range.setNumberFormat('@');range.setValues(values);});
}

/** Read-only diagnostics: never resumes, clears or approves requests. */
function inspectKpiApprovalPendingSaves(){
 var p=PropertiesService.getScriptProperties().getProperties(),ctx=laKpiContext_(),journals=[];
 Object.keys(p).filter(function(k){return k.indexOf('LA_KPI_RECORD_REQUEST_')===0;}).forEach(function(k){
  var j;try{j=JSON.parse(p[k]);}catch(e){journals.push({property:k,error:'Invalid journal; retained unchanged'});return;}
  var id=j.requestId||'';
  journals.push({property:k,requestId:id,recordId:j.recordId||'',projectId:j.projectId||'',event:j.event||j.kind||'',savedAt:j.now||'',expectedReceipts:(j.links||[]).length,receipts:ctx.updates.filter(function(u){return id&&(u['Request ID']===id||String(u['Request ID']).indexOf(id+':')===0);}).length});
 });
 var report={readOnly:true,journals:journals,pendingRecords:Object.keys(p).filter(function(k){return k.indexOf('LA_KPI_RECORD_PENDING_')===0;}).map(function(k){return {recordId:k.slice('LA_KPI_RECORD_PENDING_'.length),requestId:p[k]};})};
 console.log(JSON.stringify(report));return report;
}

/** Read-only recovery comparison. Does not execute old writes or remove journals. */
function previewKpiSaveRecovery(){
 var lock=laLock_();lock.waitLock(30000);try{
 var props=PropertiesService.getScriptProperties().getProperties(),ctx=laKpiContext_(),table=laKpiRecordsTable_(ctx),reports=[];
 Object.keys(props).filter(function(k){return k.indexOf('LA_KPI_RECORD_REQUEST_')===0;}).forEach(function(k){
 var j;try{j=JSON.parse(props[k]);}catch(e){reports.push({property:k,error:'Invalid journal'});return;}
 var row=table.rows.filter(function(r){return r['Record ID']===j.recordId;})[0],links=j.links||[],id=j.requestId||'';
 var receipts=links.map(function(kid,i){var rid=i?id+':'+kid:id;var matches=ctx.updates.filter(function(u){return u['Request ID']===rid;});return {kpiId:kid,requestId:rid,matching:matches.length===1&&matches[0]['Request Hash']===j.hash&&matches[0]['KPI ID']===kid&&!!laKpiRecordAudit_(matches[0])&&laKpiRecordAudit_(matches[0]).recordId===j.recordId};});
 var differences=[];
 if(row&&j.record)LA_KPI_RECORDS.headers.forEach(function(h){if(['Created At','Updated At','Reviewed By','Reviewed At','Verification Binding'].indexOf(h)>=0 || !Object.prototype.hasOwnProperty.call(j.record,h))return;var current=row[h]===undefined?'':row[h],intended=j.record[h]===undefined?'':j.record[h];if(JSON.stringify(current)!==JSON.stringify(intended))differences.push({field:h,current:current,retainedRequest:intended});});
 reports.push({requestId:id,recordId:j.recordId,projectId:j.projectId,event:j.event,retainedAt:j.now,currentUpdatedAt:row?row['Updated At']:null,currentRecordExists:!!row,completeMatchingAudit:links.length>0&&receipts.every(function(r){return r.matching;}),receipts:receipts,differences:differences});
 });var result={readOnly:true,requests:reports};console.log(JSON.stringify(result));return result;
 }finally{lock.releaseLock();}
}


/** Owner-run recovery for the five inspected November requests only. Never replays them. */
function archiveSupersededKpiSaves(){
 var lock=laLock_();lock.waitLock(30000);try{
 var props=PropertiesService.getScriptProperties(),receiptKey='LA_KPI_PENDING_RECOVERY_20261125_V1',saved=props.getProperty(receiptKey),state=saved?JSON.parse(saved):null;
 if(state&&state.complete){console.log(JSON.stringify(state));return state;}
 var specs=[
 ['KPC0002','meta:ef403791de48d879a0c5afd87c76c5441afb2c04c6aded28d941b6673fd18bfd','update','2026-11-05T15:42:28.517Z',false],
 ['KPC0035','meta:91a798e550b441d0334981460b5c8696b4c42919e696432d5d33b6272f21050d','update','2026-11-05T16:11:02.157Z',false],
 ['KPC0051','933fe28b-d3cc-4c65-a6a9-c98d2b6c06ec','verify','2026-11-05T16:11:17.893Z',true],
 ['KPC0022','39eb379e-38ab-4ab9-a629-067d3bc5bec5','update','2026-11-05T13:25:28.308Z',true],
 ['KPC0024','6dde59b5-4005-445e-b947-a1f90e68c3b5','update','2026-11-05T15:58:19.659Z',false]
 ];
 var ctx=laKpiContext_(),table=laKpiRecordsTable_(ctx),all=props.getProperties(),plan=[];
 specs.forEach(function(spec){
  var key='LA_KPI_RECORD_REQUEST_'+laKpiHash_(spec[1]),encoded=all[key],pointerKey='LA_KPI_RECORD_PENDING_'+spec[0];
  if(!encoded){if(!state)throw new Error('Inspected journal is missing: '+spec[0]);if(all[pointerKey]===spec[1])throw new Error('Unexpected remaining pointer: '+spec[0]);return;}
  var j=JSON.parse(encoded);
  if(j.recordId!==spec[0]||j.requestId!==spec[1]||j.projectId!=='PRJ009'||j.event!==spec[2]||j.now!==spec[3]||j.kind!=='record'||!j.record)throw new Error('Journal changed; inspect again: '+spec[0]);
  if(all[pointerKey]&&all[pointerKey]!==spec[1])throw new Error('A different pending save exists: '+spec[0]);
  var current=laKpiFind_(table.rows,spec[0],'Record ID'),links=j.links||[];
  var matching=links.length>0&&links.every(function(kid,i){var rid=i?spec[1]+':'+kid:spec[1],rows=ctx.updates.filter(function(u){return u['Request ID']===rid;});if(rows.length!==1)return false;var a=laKpiRecordAudit_(rows[0]);return rows[0]['Request Hash']===j.hash&&rows[0]['KPI ID']===kid&&a&&a.recordId===spec[0];});
  if(matching!==spec[4])throw new Error('Audit state changed; inspect again: '+spec[0]);
  if(!matching){
   if(ctx.updates.some(function(u){return u['Request ID']===spec[1]||String(u['Request ID']).indexOf(spec[1]+':')===0;}))throw new Error('Partial audit found; inspect again: '+spec[0]);
   if(!['Metric Value','Related KPI IDs','Evidence URL','Status'].some(function(h){return JSON.stringify(current[h]??'')!==JSON.stringify(j.record[h]??'');}))throw new Error('Conflict no longer present; inspect again: '+spec[0]);
  }
  plan.push({key:key,pointerKey:pointerKey,rawJournal:encoded,currentRecord:laKpiPublicRow_(current),recordId:spec[0],requestId:spec[1],completed:matching});
 });
 if(!state){
  // Keep the recovery backup inside the spreadsheet; no additional Drive scope.
  var ss=laSpreadsheet_(),archive={purpose:'Retained request recovery. No record replayed or approved.',createdAt:new Date().toISOString(),spreadsheetUrl:ss.getUrl(),requests:plan};
  var serialized=JSON.stringify(archive),chunks=[];
  for(var offset=0;offset<serialized.length;offset+=20000)chunks.push([serialized.slice(offset,offset+20000)]);
  var backup=ss.insertSheet('Backup Pending Saves '+new Date().toISOString().replace(/[:.]/g,'-').slice(0,23));
  if(backup.getMaxRows()<chunks.length+1)backup.insertRowsAfter(backup.getMaxRows(),chunks.length+1-backup.getMaxRows());
  backup.getRange(1,1).setValue('Recovery JSON chunks in order; do not edit');
  backup.getRange(2,1,chunks.length,1).setNumberFormat('@');
  backup.getRange(2,1,chunks.length,1).setValues(chunks);SpreadsheetApp.flush();
  var restored=backup.getRange(2,1,chunks.length,1).getValues().map(function(r){return r[0];}).join('');
  if(restored!==serialized)throw new Error('Backup verification failed; requests retained unchanged.');
  backup.hideSheet();
  state={complete:false,backupUrl:ss.getUrl()+'#gid='+backup.getSheetId(),backupId:String(backup.getSheetId()),backupTab:backup.getName(),closedCompleted:[],retiredConflicting:[]};props.setProperty(receiptKey,JSON.stringify(state));
 }
 plan.forEach(function(item){
  // A tombstone prevents the conflicting original request ID from silently executing later.
  if(!item.completed)props.setProperty('LA_KPI_RETIRED_REQUEST_'+laKpiHash_(item.requestId),JSON.stringify({recordId:item.recordId,reason:'Archived conflicting retained request; current reconciled row preserved',backupId:state.backupId}));
  props.deleteProperty(item.key);
  if(props.getProperty(item.pointerKey)===item.requestId)props.deleteProperty(item.pointerKey);
  var bucket=item.completed?state.closedCompleted:state.retiredConflicting;if(bucket.indexOf(item.recordId)<0)bucket.push(item.recordId);
  props.setProperty(receiptKey,JSON.stringify(state));
 });
 state.complete=true;props.setProperty(receiptKey,JSON.stringify(state));console.log(JSON.stringify(state));return state;
 }finally{lock.releaseLock();}
}


/** Single owner-run setup. Retires inspected old requests without replaying them, then enables durable approvals. */
function finishKpiApprovalSetup(){
    archiveSupersededKpiSaves();
    var result=migrateKpiApprovalStorage();
    console.log('SETUP COMPLETE. Deploy a new version of the EXISTING deployment, then reload the website.');
    return result;
}

/** Additive, audited rules: legacy record goals are retained until an explicit period goal is saved. */
function laKpiPeriodGoal_(rule,k){
 if(!rule.goal)return null;
 if(rule.aggregation!=='Numeric Latest')throw new Error('A reporting-period goal requires Latest total.');
 var goal=rule.goal,baseline=laKpiRecordNumber_(goal.baseline),target=laKpiRecordNumber_(goal.target),start=laKpiOptionalDate_(goal.start),end=laKpiOptionalDate_(goal.end);
 if(baseline===null||target===null||!start||!end||end<start||target===baseline||(k.Direction==='Decrease'?target>baseline:target<baseline))throw new Error('Set a valid period, baseline and target matching the KPI direction.');
 return {baseline:baseline,target:target,start:start,end:end};
}
function laKpiBudgetAllocations_(projectId){var text=PropertiesService.getScriptProperties().getProperty('LA_KPI_BUDGET_ALLOCATIONS_'+projectId);return text?JSON.parse(text):[];}
function laKpiBudgetAllocationWrite_(ctx,b,actor){
 if(['editor','admin'].indexOf(actor.role)<0)throw new Error('Editor permission is required to manage allocations.');
 var requestId=laKpiText_(b.requestId,80);if(!/^[A-Za-z0-9._:-]{8,80}$/.test(requestId))throw new Error('A stable requestId is required.');
 var hash=laKpiHash_({actor:actor.email,project:b.projectId,action:b.action,allocation:b.allocation||{},version:b.expectedVersion??null}),prior=ctx.updates.filter(function(u){return u['Request ID']===requestId;})[0];
 if(prior){if(prior['Request Hash']!==hash)throw new Error('requestId was already used with different input.');return {ok:true,replayed:true,budgetAllocations:laKpiBudgetAllocations_(b.projectId)};}
 var allocations=laKpiBudgetAllocations_(b.projectId),input=b.allocation||{},old=input.id?allocations.filter(function(a){return a.id===input.id;})[0]:null;
 if(input.id&&!old)throw new Error('Allocation does not belong to this project.');
 if(old&&Number(b.expectedVersion)!==old.version)throw new Error('Allocation changed. Refresh before saving.');
 var name=laKpiText_(input.name,120),planned=laKpiBudgetNumber_(input.planned,'Planned allocation');if(!name)throw new Error('Allocation name is required.');
 if(input.active!==undefined&&typeof input.active!=='boolean')throw new Error('Allocation active state must be true or false.');
 if(allocations.some(function(a){return a.id!==input.id&&a.name.toLowerCase()===name.toLowerCase();}))throw new Error('An allocation with this name already exists.');
 var allocation={id:old?old.id:'BUD-'+laKpiHash_(requestId).slice(0,16),projectId:b.projectId,name:name,planned:planned,active:input.active!==false,version:(old?old.version:0)+1,updatedAt:new Date().toISOString()};
 if(old)allocations=allocations.map(function(a){return a.id===old.id?allocation:a;});else allocations.push(allocation);
 if(allocations.length>100)throw new Error('This project has reached its allocation limit.');
 PropertiesService.getScriptProperties().setProperty('LA_KPI_BUDGET_ALLOCATIONS_'+b.projectId,JSON.stringify(allocations));
 laKpiAppend_(ctx.history,{'Update ID':laKpiNext_(ctx.history),'KPI ID':'','Project ID':b.projectId,'Reporting Date':laKpiToday_(),'Value Type':'Definition',Notes:'Budget allocation '+(old?'updated':'created')+': '+name,'Updated By':actor.email,'Created At':allocation.updatedAt,'Record Status':'Valid','Request ID':requestId,'Request Hash':hash,'Definition JSON':JSON.stringify({_type:'Budget Allocation',before:old,allocation:allocation,requestId:requestId})});
 return {ok:true,budgetAllocations:allocations};
}
