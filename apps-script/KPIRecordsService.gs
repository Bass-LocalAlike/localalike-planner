/** KPI Records extension. Uses existing sheets/columns only. No setup/migration/triggers. */
var LA_KPI_RECORDS = { version: 'records-4.1.0', sheet: 'KPI Records', headers: ['Record ID', 'Project ID', 'Record Type', 'Record Name', 'Category', 'Channel', 'Source Type', 'Source Reference', 'Planned Date', 'Record Date', 'Status', 'Evidence URL', 'Related KPI IDs', 'Metric Name', 'Metric Value', 'Verification Status', 'Owner', 'Created At', 'Updated At', 'Source Details', 'Record Target', 'Baseline'], fields: ['Record Type', 'Record Name', 'Category', 'Channel', 'Source Type', 'Source Reference', 'Planned Date', 'Record Date', 'Status', 'Evidence URL', 'Related KPI IDs', 'Metric Name', 'Metric Value', 'Owner', 'Source Details', 'Record Target', 'Baseline'], types: ['Completion', 'Numeric', 'Hybrid'], aggregations: ['Completion Count', 'Numeric Sum', 'Numeric Average', 'Numeric Latest', 'Per Record Target'] };
function laKpiRecordsTable_(ctx){if(ctx.records)return ctx.records;var table=laKpiTable_(LA_KPI_RECORDS.sheet,'Record ID');LA_KPI_RECORDS.headers.filter(function(h){return h!=='Verification Status';}).forEach(function(h){if(table.headers.indexOf(h)<0)throw new Error('KPI Records header missing: '+h);});var approvals=PropertiesService.getScriptProperties().getProperties();table.rows.forEach(function(r){if(table.headers.indexOf('Verification Status')<0){var approval=approvals['LA_KPI_APPROVAL_'+r['Record ID']];var state=approval?JSON.parse(approval):null;r['Verification Status']=state&&state.binding===laKpiRecordBinding_(r)?state.status:'Pending';if(!state){var audits=ctx.updates.filter(function(u){var a=laKpiRecordAudit_(u);return a&&a.recordId===r['Record ID']&&a.record;}).sort(function(a,b){return String(b['Created At']).localeCompare(String(a['Created At']));});if(audits.length){var prior=laKpiRecordAudit_(audits[0]).record;if(prior['Verification Status']==='Verified'&&laKpiRecordBinding_(prior)===laKpiRecordBinding_(r)&&String(prior['Metric Value']??'')===String(r['Metric Value']??'')&&laKpiRecordDate_(prior['Record Date'])===laKpiRecordDate_(r['Record Date']))r['Verification Status']='Verified';}}}});ctx.records=table;return table;}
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
 return {targets:targets,id:r['Record ID'],projectId:r['Project ID'],values:raw,measurementType:type,completionProgress:type==='Numeric'?null:r.Status?laKpiRecordDone_(r.Status)?1:0:null,numericProgress:numeric,verified:r['Verification Status']==='Verified',relatedKpiIds:ids,version:laKpiRecordVersion_(r),editableFields:LA_KPI_RECORDS.fields.filter(function(h){return ctx.records.headers.indexOf(h)>=0&&!r._formulas[ctx.records.headers.indexOf(h)];})};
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
function laKpiRecordExcluded_(r) { return ['cancelled', 'canceled', 'not kpis [factors]'].indexOf(String(r.Status || '').trim().toLowerCase()) >= 0; }
function laKpiRecordCategory_(record, kpi) {
    var metric = String(record['Metric Name'] || kpi && kpi['Metric Unit'] || '').toLowerCase();
    if (/^(followers|page likes)$/.test(metric) && ['', 'social media', 'audience / reach'].indexOf(String(record.Category || '').toLowerCase()) >= 0)
        return 'Audience / Reach';
    return record.Category || 'Other';
}
function laKpiRecordVersion_(record){return laKpiHash_(LA_KPI_RECORDS.headers.map(function(h){return record[h]===undefined||record[h]===null?'':record[h];}));}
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
    return null; var write = ['kpi.records.create', 'kpi.records.update', 'kpi.records.verify', 'kpi.records.setRule'].indexOf(b.action) >= 0, actor = laKpiActor_(b, write), id = laKpiText_(b.projectId, 100); if (!id)
    throw new Error('projectId is required.'); laKpiProjectAccess_(actor, id); var lock = laLock_(); lock.waitLock(30000); try {
    var ctx = laKpiContext_(), table = laKpiRecordsTable_(ctx);
    laKpiFind_(ctx.projects, id, 'Project ID');
    if (b.action === 'kpi.records.list')
        return { ok: true, records: table.rows.filter(function (r) { return r['Project ID'] === id; }).map(function (r) { return laKpiRecordView_(ctx, r); }) };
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
    return laKpiRecordWrite_(ctx, b, actor);
}
finally {
    lock.releaseLock();
} }
function laKpiRecordWrite_(ctx, b, actor) {
    var id = b.projectId, requestId = laKpiText_(b.requestId, 80);
    if (!/^[A-Za-z0-9._:-]{8,80}$/.test(requestId))
        throw new Error('A stable requestId is required.');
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
    var hash = laKpiHash_({ actor: actor.email, project: id, action: b.action, recordId: b.recordId || '', kpiId: b.kpiId || '', changes: b.changes || {}, type: b.measurementType || '', version: b.expectedVersion || '', verified: b.verified === true, rule: b.rule || {}, confirm: b.confirmSwitch === true }), props = PropertiesService.getScriptProperties(), key = 'LA_KPI_RECORD_REQUEST_' + laKpiHash_(requestId), encoded = props.getProperty(key), j = encoded ? JSON.parse(encoded) : null;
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
        return { ok: true, replayed: true, id: audit.recordId || audit.kpiId, savedVersion: audit.record ? laKpiHash_(LA_KPI_RECORDS.headers.map(function (h) { return audit.record[h] === undefined ? '' : audit.record[h]; })) : undefined };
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
            if (rule.method !== 'Record-derived' || LA_KPI_RECORDS.aggregations.indexOf(rule.aggregation) < 0)
                throw new Error('Invalid reporting rule.');
            if (previous.method !== rule.method && ctx.updates.some(function (u) { return u['KPI ID'] === k['KPI ID'] && u['Value Type'] !== 'Definition'; }) && !b.confirmSwitch)
                throw new Error('Confirm the reporting-method switch; existing manual history will be preserved.');
            j = { hash: hash, kind: 'rule', projectId: id, kpiId: k['KPI ID'], rule: { method: rule.method, aggregation: rule.aggregation, completedOnly: rule.completedOnly === true }, before: previous, links: [k['KPI ID']], now: now, actor: actor.email };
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
            var changes = b.changes || {}, record = current ? laKpiPublicRow_(current) : { 'Project ID': id, 'Verification Status': 'Unverified', 'Created At': now }, before = {};
            Object.keys(changes).forEach(function (h) { if (LA_KPI_RECORDS.fields.indexOf(h) < 0)
                throw new Error('Protected record field: ' + h); if (!editor && b.action !== 'kpi.records.create' && ['Metric Value', 'Record Date', 'Planned Date', 'Status', 'Evidence URL'].indexOf(h) < 0)
                throw new Error('Editor permission is required to change ' + h); if (current && current._formulas[table.headers.indexOf(h)])
                throw new Error('Formula-controlled record field: ' + h); before[h] = record[h] === undefined ? '' : record[h]; record[h] = changes[h]; });
            if (!editor && !current) {
                var reportValue = changes['Metric Value'], reportDate = changes['Record Date'];
                if (laKpiRecordNumber_(reportValue) === null || !reportDate)
                    throw new Error('Result and reporting date are required.');
                record = Object.assign(record, { 'Record Type': 'Measurement', 'Record Name': reportKpi['KPI Name'] + ' · ' + reportDate, Category: laKpiRecordCategory_(record, reportKpi), Channel: reportKpi.Platform || '', 'Source Type': 'Planner Website', 'Source Reference': '', 'Metric Name': reportKpi['Metric Unit'], 'Related KPI IDs': reportKpi['KPI ID'], Owner: actor.email, Status: 'Completed', 'Record Target': changes['Record Target']===undefined?'':changes['Record Target'], 'Source Details': String(changes['Source Details'] || '') });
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
            var links = laKpiRecordIds_(record);
            if (!links.length || links.length > 12)
                throw new Error('Select 1–12 related KPI IDs.');
            links.forEach(function (kid) { var kpi = laKpiFind_(ctx.kpis, kid, 'KPI ID'); if (kpi['Project ID'] !== id)
                throw new Error('Related KPI belongs to another project.'); });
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
                record['Verification Status'] = editor && current && current['Verification Status'] === 'Verified' && !sourceChanged ? 'Verified' : allowed ? 'Verified' : current ? 'Pending' : 'Unverified';
            }
            var checkRow = current ? current._row : 2;
            Object.keys(record).forEach(function (h) { var c = table.headers.indexOf(h); if (c >= 0 && LA_KPI_RECORDS.fields.indexOf(h) >= 0)
                laKpiValidateCell_(table.sheet, checkRow, c + 1, h, record[h]); });
            record['Updated At'] = now;
            record['Record ID'] = current ? current['Record ID'] : laNextId_(table.sheet, { prefix: 'KPC', idCol: 1, digits: 4 });
            var allLinks = links.concat(current ? laKpiRecordIds_(current) : []).filter(function (k, i, a) { return a.indexOf(k) === i; }).sort();
            j = { hash: hash, kind: 'record', projectId: id, recordId: record['Record ID'], record: record, before: before, links: allLinks, now: now, actor: actor.email, type: type, event: b.action.split('.').pop() };
        }
        j.requestId = requestId;
        j.updateIds = j.links.map(function () { return laKpiNext_(ctx.history); });
        if (JSON.stringify(j).length > 8000)
            throw new Error('Record request is too large; shorten source details.');
        props.setProperty(key, JSON.stringify(j));
        if (j.recordId)
            props.setProperty('LA_KPI_RECORD_PENDING_' + j.recordId, requestId);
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
    if(j.recordId)props.setProperty('LA_KPI_APPROVAL_'+j.recordId,JSON.stringify({status:j.record['Verification Status'],binding:laKpiRecordBinding_(j.record),actor:j.actor,updatedAt:j.now}));
    j.links.forEach(function (kid, i) { var rid = i ? requestId + ':' + kid : requestId; if (ctx.updates.some(function (u) { return u['Request ID'] === rid; }))
        return; laKpiAppend_(ctx.history, { 'Update ID': j.updateIds[i], 'KPI ID': kid, 'Project ID': id, 'Reporting Date': laKpiToday_(), 'Value Type': 'Definition', Notes: j.kind === 'rule' ? 'Reporting method updated' : 'Record ' + j.event + ': ' + j.recordId, 'Updated By': j.actor, 'Created At': j.now, 'Record Status': 'Valid', 'Request ID': rid, 'Request Hash': hash, 'Definition JSON': JSON.stringify(audit) }); });
    j.links.forEach(function (kid) { var k = laKpiFind_(ctx.kpis, kid, 'KPI ID'); if (laKpiRecordsRule_(ctx, k).method === 'Record-derived')
        laKpiPersistCalc_(ctx, k); });
    props.deleteProperty(key);
    if (j.recordId)
        props.deleteProperty('LA_KPI_RECORD_PENDING_' + j.recordId);
    return { ok: true, id: j.recordId || j.kpiId, savedVersion: j.record ? laKpiRecordVersion_(j.record) : undefined, record: j.record ? laKpiRecordView_(ctx, laKpiFind_(ctx.records.rows, j.recordId, 'Record ID')) : null, kpis: j.links.map(function (kid) { return laKpiView_(ctx, laKpiFind_(ctx.kpis, kid, 'KPI ID')); }) };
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
