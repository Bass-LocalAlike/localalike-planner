/** Local Alike KPI service. Add beside the supplied Code.gs. No new doPost/triggers.
 * Only the trusted website server may supply actorEmail after checking its session.
 * Existing KPI formulas are retained as compatibility outputs. The website calculates current performance.
 */
var LA_KPI = {
    version: 'kpi-4.1.0', track: 'KPI Track', updates: 'KPI Updates', accessKey: 'KPI_ACCESS_JSON',
    trackBase: ['KPI ID', 'Project ID', 'Project Name', 'KPI Name', 'KPI Description', 'KPI Category', 'Metric Unit', 'Direction', 'Start Date', 'Deadline', 'Owner', 'Update Frequency', 'Last Updated', 'Data Source', 'Remarks', 'Active'],
    updateBase: ['Update ID', 'KPI ID', 'Reporting Date', 'Reported Value', 'Value Type', 'Notes', 'Evidence URL', 'Updated By', 'Created At', 'Record Status'],
    trackExtra: ['Aggregation Mode', 'Platform', 'Required Clips', 'Created At', 'Created By', 'Updated At', 'Version', 'Request ID', 'Request Hash', 'Calculated Current Value', 'Calculated Progress (%)', 'Calculated KPI Status', 'Calculated Last Updated', 'Calculation Notes'],
    updateExtra: ['Project ID', 'Clip ID', 'Request ID', 'Request Hash', 'Supersedes Update ID', 'Definition Version', 'Definition JSON'],
    editable: ['Planned Budget', 'Budget Source KPI ID', 'Project ID', 'KPI Name', 'KPI Description', 'KPI Category', 'Metric Unit', 'Direction', 'Start Date', 'Deadline', 'Owner', 'Update Frequency', 'Data Source', 'Remarks', 'Active', 'Aggregation Mode', 'Platform', 'Required Clips'],
    calculated: ['Calculated Current Value', 'Calculated Progress (%)', 'Calculated KPI Status', 'Calculated Last Updated', 'Calculation Notes'],
    modes: ['Snapshot', 'Increment', 'Sum', 'Count', 'Per Clip']
};
function laKpiGuardGeneric_(b) {
    if ([b.sheet, b.table, b.targetSheet].some(function (s) { return s === LA_KPI.track || s === LA_KPI.updates || s === 'KPI Records'; }))
        throw new Error('Use the dedicated kpi.* actions for KPI sheets.');
}
function laKpiDispatch_(b) {
    var action = String(b.action || ''); if(action==='kpi.recordProgress')throw new Error('Use KPI Records for actual results.');
    if (action.indexOf('kpi.') !== 0)
        return null;
    if (typeof laKpiRecordsDispatch_ === 'function' && action.indexOf('kpi.records.') === 0)
        return laKpiRecordsDispatch_(b);
    if (['kpi.permissions', 'kpi.getAccess', 'kpi.setAccess', 'kpi.addCategory'].indexOf(action) >= 0)
        return laKpiAccessAction_(b);
    var reads = ['kpi.getDashboard', 'kpi.getProject', 'kpi.getHistory', 'kpi.getSchema'];
    var writes = ['kpi.create', 'kpi.updateDefinition', 'kpi.recordProgress'];
    if (reads.concat(writes).indexOf(action) < 0)
        throw new Error('Unsupported KPI action.');
    var actor = laKpiActor_(b, writes.indexOf(action) >= 0), lock = laLock_();
    lock.waitLock(30000);
    try {
        var ctx = laKpiContext_();
        if (action === 'kpi.getSchema')
            return { ok: true, apiVersion: LA_KPI.version, schema: laKpiSchema_(ctx) };
        if (writes.indexOf(action) >= 0)
            return laKpiWrite_(ctx, b, actor);
        var project = b.projectId ? laKpiFind_(ctx.projects, b.projectId, 'Project ID') : null;
        if (action === 'kpi.getProject' && !project)
            throw new Error('projectId is required.');
        if (project)
            laKpiProjectAccess_(actor, project['Project ID']);
        if (action === 'kpi.getHistory') {
            if (actor.role === 'viewer')
                throw new Error('History requires reporting permission.');
            var k = laKpiFind_(ctx.kpis, b.kpiId, 'KPI ID');
            laKpiProjectAccess_(actor, k['Project ID']);
            if (b.projectId && k['Project ID'] !== b.projectId)
                throw new Error('KPI does not belong to that project.');
            var all = ctx.updates.filter(function (u) { return u['KPI ID'] === k['KPI ID']; }).sort(laKpiCompare_);
            var start = laKpiOptionalDate_(b.start), end = laKpiOptionalDate_(b.end);
            if (start && end && start > end)
                throw new Error('Invalid reporting period.');
            var offset = Math.max(0, Math.floor(Number(b.offset) || 0)), limit = Math.min(500, Math.max(1, Math.floor(Number(b.limit) || 100)));
            var rows = all.filter(function (u) { var d = String(u['Reporting Date'] || ''); return (!start || d >= start) && (!end || d <= end); });
            return { ok: true, kpi: laKpiView_(ctx, k, b.end), history: rows.slice(offset, offset + limit).map(laKpiPublicRow_), total: rows.length, offset: offset, limit: limit, trend: laKpiTrend_(ctx, k, start, end) };
        }
        var end = laKpiOptionalDate_(b.end), start = laKpiOptionalDate_(b.start);
        if (start && end && start > end)
            throw new Error('Invalid reporting period.');
        var items = ctx.kpis.filter(function (k) { return laKpiHasProject_(actor, k['Project ID']) && (!project || k['Project ID'] === project['Project ID']) && (b.includeInactive === true && actor.role === 'admin' || k.Active !== false && String(k.Active).toLowerCase() !== 'false') && (!b.owner || k.Owner === b.owner) && (!b.platform || k.Platform === b.platform) && (!b.category || k['KPI Category'] === b.category); }).map(function (k) { return laKpiView_(ctx, k, end); });
        var summary = { total: items.length, achieved: 0, statuses: {}, projects: {} };
        items.forEach(function (k) { summary.statuses[k.status] = (summary.statuses[k.status] || 0) + 1; if (k.status === 'Achieved')
            summary.achieved++; var p = summary.projects[k.projectId] || (summary.projects[k.projectId] = { total: 0, achieved: 0 }); p.total++; if (k.status === 'Achieved')
            p.achieved++; });
        return { ok: true, apiVersion: LA_KPI.version, categories: laKpiCategories_(Object.assign({}, ctx, { kpis: ctx.kpis.filter(function (k) { return laKpiHasProject_(actor, k['Project ID']); }) }), b.projectId), project: project ? laKpiPublicRow_(project) : null, kpis: items, summary: summary, period: { start: start || null, end: end || laKpiToday_(), basis: 'Cumulative/as-of end date; start limits trend display, not the cumulative actual.' } };
    }
    finally {
        lock.releaseLock();
    }
}
function laKpiActor_(b, write) {
    var email = String(b.actorEmail || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new Error('Authenticated actorEmail is required from the trusted server.');
    var config = JSON.parse(PropertiesService.getScriptProperties().getProperty(LA_KPI.accessKey) || '{}'), grant = config[email];
    if (typeof grant === 'string')
        grant = { role: grant };
    if (b.projectId) {
        var scoped = JSON.parse(PropertiesService.getScriptProperties().getProperty('LA_KPI_ACCESS_' + b.projectId) || '{}')[email];
        if (scoped && (!grant || grant.role !== 'admin'))
            grant = { role: scoped, projects: [b.projectId] };
    }
    else if (!grant) {
        // With no project chosen, show the projects this person already has a grant for. Read-only: roles differ by project.
        var stored = PropertiesService.getScriptProperties().getProperties(), prefix = 'LA_KPI_ACCESS_';
        var granted = Object.keys(stored).filter(function (key) { return key.indexOf(prefix) === 0 && ['read', 'edit', 'viewer', 'reporter', 'editor', 'admin'].indexOf(JSON.parse(stored[key] || '{}')[email]) >= 0; }).map(function (key) { return key.slice(prefix.length); });
        if (granted.length)
            grant = { role: 'viewer', projects: granted };
    }
    if (grant && grant.projects && !Array.isArray(grant.projects))
        throw new Error('Invalid project permission configuration.');
    if (!grant || ['read', 'edit', 'viewer', 'reporter', 'editor', 'admin'].indexOf(grant.role) < 0 || write && ['read', 'viewer'].indexOf(grant.role) >= 0)
        throw new Error('KPI access denied.');
    return { email: email, role: grant.role === 'read' ? 'viewer' : grant.role === 'edit' ? 'reporter' : grant.role, projects: grant.projects || null };
}
function laKpiHasProject_(actor, id) { return !actor.projects || actor.projects.indexOf(id) >= 0; }
function laKpiProjectAccess_(actor, id) { if (!laKpiHasProject_(actor, id))
    throw new Error('Project access denied.'); }
function laKpiText_(v, max) { v = String(v === undefined || v === null ? '' : v).trim(); if (v.length > (max || 4000))
    throw new Error('Text is too long.'); return v; }
function laKpiSafe_(v) { return typeof v === 'string' && /^[=+@\t\r-]/.test(v) ? "'" + v : v; }
function laKpiNumber_(v, required, field) { var label = field || 'Reported value', text = v == null ? '' : String(v).trim(); if (!text) {
    if (required)
        throw new Error(label + ' is required.');
    return null;
} if (typeof v === 'boolean' || !/^\d+(\.\d+)?$|^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text))
    throw new Error(label + ': use a non-negative number.'); var n = Number(text.replace(/,/g, '')); if (!isFinite(n) || n > 1e15)
    throw new Error(label + ': numeric value is out of range.'); return n; }
function laKpiBudgetNumber_(v,field){var n=laKpiNumber_(v,false,field);if(n!==null&&(n>1e12||Math.abs(n*100-Math.round(n*100))>0.00001))throw new Error(field+': use an amount with at most two decimal places (maximum 1 trillion THB).');return n;}
function laKpiOptionalDate_(v) { if (v === '' || v === null || v === undefined)
    return ''; v = String(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(v))
    throw new Error('Use ISO date yyyy-mm-dd.'); var d = new Date(v + 'T12:00:00Z'); if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v)
    throw new Error('Invalid date.'); return v; }
function laKpiToday_() { return Utilities.formatDate(new Date(), laSpreadsheet_().getSpreadsheetTimeZone(), 'yyyy-MM-dd'); }
function laKpiCell_(v) { return v instanceof Date ? Utilities.formatDate(v, laSpreadsheet_().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : v; }
function laKpiTable_(name, idHeader) {
    var sheet = laSpreadsheet_().getSheetByName(name);
    if (!sheet)
        throw new Error('Missing sheet: ' + name);
    var width = sheet.getLastColumn(), headers = sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
    var dup = {};
    headers.forEach(function (h) { if (h && dup[h])
        throw new Error('Duplicate header ' + h + ' in ' + name); dup[h] = true; });
    var count = Math.max(0, sheet.getLastRow() - 1), values = count ? sheet.getRange(2, 1, count, width).getValues() : [], formulas = count ? sheet.getRange(2, 1, count, width).getFormulas() : [];
    var ids = {}, rows = [];
    values.forEach(function (v, i) { var o = { _row: i + 2, _formulas: formulas[i] || [] }; headers.forEach(function (h, c) { if (h)
        o[h] = laKpiCell_(v[c]); }); if (!o[idHeader])
        return; if (ids[o[idHeader]])
        throw new Error('Duplicate ' + idHeader + ': ' + o[idHeader]); ids[o[idHeader]] = true; rows.push(o); });
    return { sheet: sheet, headers: headers, rows: rows };
}
function laKpiContext_(){var kt=laKpiTable_(LA_KPI.track,'KPI ID'),ut=laKpiTable_(LA_KPI.updates,'Update ID'),pt=laKpiTable_('Project','Project ID');['KPI ID','Project ID','KPI Name','Active','Version'].forEach(function(h){if(kt.headers.indexOf(h)<0)throw new Error('Missing KPI Track header: '+h);});return {track:kt,history:ut,projects:pt.rows.concat(laKpiExhibitions_()),kpis:kt.rows,updates:ut.rows};}
function laKpiFind_(rows, id, key) { var match = rows.filter(function (r) { return String(r[key]) === String(id || ''); }); if (match.length !== 1)
    throw new Error('Unknown or duplicate ' + key + ': ' + id); return match[0]; }
function laKpiPublicRow_(o) { var r = {}; Object.keys(o).forEach(function (k) { if (k.charAt(0) !== '_' && ['Request Hash', 'Request ID'].indexOf(k) < 0)
    r[k] = o[k]; }); return r; }
function laKpiCompare_(a, b) { return String(a['Reporting Date']).localeCompare(String(b['Reporting Date'])) || String(a['Created At']).localeCompare(String(b['Created At'])) || String(a['Update ID']).localeCompare(String(b['Update ID'])); }
function laKpiEffective_(updates, k, end) {
    var rows = updates.filter(function (u) { return u['KPI ID'] === k['KPI ID'] && u['Record Status'] === 'Valid' && u['Value Type'] !== 'Definition' && (!end || u['Reporting Date'] <= end); }).sort(laKpiCompare_);
    var superseded = {};
    rows.forEach(function (u) { if (u['Supersedes Update ID'])
        superseded[u['Supersedes Update ID']] = true; });
    return rows.filter(function (u) { return !superseded[u['Update ID']]; });
}
function laKpiCalculate_(k, updates, end) {
    var rows = laKpiEffective_(updates, k, end), mode = k['Aggregation Mode'] || 'Snapshot', target = laKpiNumber_(k['Target Value'], true), baseline = laKpiNumber_(k['Baseline Value'], false), down = k.Direction === 'Decrease', current = null, ratio = null, clips = [], required = Number(k['Required Clips']) || 0, last = rows.length ? rows[rows.length - 1]['Reporting Date'] : null;
    if (target === 0 && !down)
        throw new Error('Increase target must be greater than zero.');
    if (mode === 'Per Clip') {
        var byClip = {};
        rows.forEach(function (u) { if (u['Value Type'] !== 'Snapshot' || !u['Clip ID'])
            throw new Error('Per Clip needs Snapshot reports with Clip ID.'); byClip[u['Clip ID']] = u; });
        clips = Object.keys(byClip).map(function (id) { var u = byClip[id], v = Number(u['Reported Value']); return { clipId: id, value: v, qualifies: down ? v <= target : v >= target, reportingDate: u['Reporting Date'], evidence: u['Evidence URL'] || '', updateId: u['Update ID'] }; });
        var qualified = clips.filter(function (c) { return c.qualifies; }).length;
        current = clips.length ? qualified : null;
        ratio = clips.length ? (required ? qualified / Math.max(required, clips.length) : qualified / clips.length) : null;
    }
    else if (mode === 'Increment') {
        if (rows.some(function (u) { return u['Value Type'] !== 'Increment'; }))
            throw new Error('Increment KPI contains a Snapshot report. Review its aggregation mode.');
        current = rows.length ? (baseline || 0) + rows.reduce(function (n, u) { return n + Number(u['Reported Value']); }, 0) : null;
    }
    else {
        if (rows.some(function (u) { return u['Value Type'] !== 'Snapshot'; }))
            throw new Error('Snapshot KPI contains an Increment report. Review its aggregation mode.');
        current = rows.length ? Number(rows[rows.length - 1]['Reported Value']) : null;
    }
    if (mode !== 'Per Clip' && current !== null) {
        if (down) {
            ratio = baseline !== null && baseline > target ? (baseline - current) / (baseline - target) : current <= target ? 1 : 0;
        }
        else
            ratio = baseline !== null && target > baseline ? (current - baseline) / (target - baseline) : current / target;
    }
    var progress = ratio === null ? null : Math.max(0, ratio), asOf = end || laKpiToday_(), start = k['Start Date'], deadline = k.Deadline, status = 'No update', assessed = !!(start && deadline && deadline > start), achieved = ratio !== null && ratio >= 1 && (mode !== 'Per Clip' || required > 0 && clips.every(function (c) { return c.qualifies; }));
    if (current !== null) {
        if (achieved)
            status = 'Achieved';
        else if (deadline && asOf > deadline)
            status = 'Behind';
        else if (!assessed)
            status = 'Not assessed';
        else {
            var expected = Math.max(0, Math.min(1, (Date.parse(asOf) - Date.parse(start)) / (Date.parse(deadline) - Date.parse(start))));
            status = progress >= expected ? 'On Track' : progress >= expected - 0.2 ? 'At Risk' : 'Behind';
        }
    }
    var qualified = clips.filter(function (c) { return c.qualifies; }).length;
    return { currentValue: current, currentValueUnit: mode === 'Per Clip' ? 'Qualifying clips' : k['Metric Unit'], progress: progress, progressPercent: progress === null ? null : progress * 100, status: status, lastUpdated: last, mode: mode, clips: clips, reportedClips: clips.length, qualifyingClips: qualified, requiredClips: required || null, compliancePercent: clips.length ? qualified / clips.length * 100 : null, notes: mode === 'Per Clip' ? 'Current value is qualifying clip count; target is views PER CLIP. ' + (required ? 'Progress = qualifying / max(required, reported clips).' : 'Compliance only; required clip count is unset, so Achieved is not inferred.') : 'Cumulative result as of ' + asOf };
}
function laKpiDefinitionAt_(ctx, k, end) { if (!end)
    return k; var records = ctx.updates.filter(function (u) { return u['KPI ID'] === k['KPI ID'] && u['Definition JSON'] && !(typeof laKpiRecordAudit_ === 'function' && laKpiRecordAudit_(u)) && u['Created At'] && String(u['Created At']).slice(0, 10) <= end; }).sort(function (a, b) { return String(a['Created At']).localeCompare(String(b['Created At'])) || String(a['Update ID']).localeCompare(String(b['Update ID'])); }); return records.length ? JSON.parse(records[records.length - 1]['Definition JSON']) : k; }
function laKpiView_(ctx,k,end){var definition=laKpiDefinitionAt_(ctx,k,end);return {id:k['KPI ID'],projectId:k['Project ID'],definition:laKpiPublicRow_(definition),editableFields:LA_KPI.editable.filter(function(h){var c=ctx.track.headers.indexOf(h);return ['Planned Budget','Budget Source KPI ID'].indexOf(h)>=0&&c<0||c>=0&&!k._formulas[c];}),currentValue:null,progress:null,progressPercent:null,status:'No Data',lastUpdated:null,mode:k['Aggregation Mode']||'Snapshot',reportingMethod:'Record-derived',recordRule:laKpiRecordsRule_(ctx,k),requiredClips:typeof k['Required Clips']==='boolean'?null:k['Required Clips'],reportedClips:0,qualifyingClips:0,compliancePercent:null,calculationAuthority:'Website shared KPI engine'};}
function laKpiTrend_(){return []; /* Website builds dated trends from record history. */}
function laKpiSchema_(ctx) { return { trackHeaders: ctx.track.headers, updateHeaders: ctx.history.headers, editableDefinitionFields: LA_KPI.editable, calculatedColumns: LA_KPI.calculated, aggregationModes: LA_KPI.modes, valueTypes: ['Definition'], legacyValueTypes: ['Snapshot', 'Increment'], statuses: ['No update', 'Not assessed', 'On Track', 'At Risk', 'Behind', 'Achieved'], progressStorage: 'Ratio, 1 = 100%; API progressPercent is 0–100+', historyPolicy: 'Append only; corrections link Supersedes Update ID. Definition changes are audit entries.', legacyFormulaPolicy: 'Existing formulas are never overwritten. Website shared calculation service is authoritative; legacy outputs require separate reconciliation.' }; }
function laKpiCanonical_(o) { if (o === null || typeof o !== 'object')
    return JSON.stringify(o); if (Array.isArray(o))
    return '[' + o.map(laKpiCanonical_).join(',') + ']'; return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + laKpiCanonical_(o[k]); }).join(',') + '}'; }
function laKpiHash_(o) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, laKpiCanonical_(o))).replace(/=+$/, ''); }
function laKpiReceipt_(ctx, requestId, hash) { var rows = ctx.updates.filter(function (u) { return u['Request ID'] === requestId; }); if (rows.length > 1)
    throw new Error('Duplicate request receipts: inspect KPI Updates.'); if (!rows.length)
    return null; if (rows[0]['Request Hash'] !== hash)
    throw new Error('requestId was already used with different input.'); return rows[0]; }
function laKpiWriteCells_(table, row, changes) {
    var formulas = table.sheet.getRange(row, 1, 1, table.headers.length).getFormulas()[0], requests = [];
    Object.keys(changes).forEach(function (h) {
        var c = table.headers.indexOf(h);
        if (c < 0)
            throw new Error('Unknown column ' + h);
        if (formulas[c])
            throw new Error('Cannot overwrite formula: ' + h);
        var value = changes[h];
        laKpiValidateCell_(table.sheet, row, c + 1, h, value);
        var cell = {};
        if (value !== '' && value !== null && value !== undefined) {
            if (typeof value === 'number') {
                if (!isFinite(value))
                    throw new Error('Invalid number: ' + h);
                cell.userEnteredValue = { numberValue: value };
            }
            else if (typeof value === 'boolean')
                cell.userEnteredValue = { boolValue: value };
            else
                cell.userEnteredValue = { stringValue: String(value) };
        }
        requests.push({ updateCells: { range: { sheetId: table.sheet.getSheetId(), startRowIndex: row - 1, endRowIndex: row, startColumnIndex: c, endColumnIndex: c + 1 }, rows: [{ values: [cell] }], fields: 'userEnteredValue' } });
    });
    if (!requests.length)
        return;
    if (typeof Sheets === 'undefined' || !Sheets.Spreadsheets || !Sheets.Spreadsheets.batchUpdate)
        throw new Error('Enable the Google Sheets API advanced service before saving KPI data.');
    Sheets.Spreadsheets.batchUpdate({ requests: requests }, table.sheet.getParent().getId());
    SpreadsheetApp.flush();
}
function laKpiValidateCell_(sheet, row, col, header, value) {
    if (value === '' || value === null || value === undefined)
        return;
    var rule = sheet.getRange(row, col).getDataValidation();
    if (!rule || rule.getAllowInvalid && rule.getAllowInvalid())
        return;
    var options = plannerOptionsFromRule_(rule);
    if (options && options.length && options.map(String).indexOf(String(value)) < 0)
        throw new Error(header + ': choose one of ' + options.join(', ') + '. No record fields were saved.');
}
function laKpiAppend_(table, record) {
    var row = table.sheet.getLastRow() + 1;
    if (row > table.sheet.getMaxRows())
        table.sheet.insertRowsAfter(table.sheet.getMaxRows(), row - table.sheet.getMaxRows());
    if (table.sheet.getRange(row, 1, 1, table.headers.length).getFormulas()[0].some(Boolean))
        throw new Error('Append destination contains formulas.');
    var changes = {};
    table.headers.forEach(function (h) { if (h)
        changes[h] = record[h] === undefined ? '' : record[h]; });
    laKpiWriteCells_(table, row, changes);
    record._row = row;
    record._formulas = table.headers.map(function () { return ''; });
    table.rows.push(record);
    return record;
}
function laKpiNext_(table) { var config=Object.assign({},LA_ID_CONFIG[table.sheet.getName()]); var header=table.sheet.getName()===LA_KPI.track?'KPI ID':'Update ID';config.idCol=table.headers.indexOf(header)+1;if(config.idCol<1)throw new Error('Missing ID column: '+header);return laNextId_(table.sheet,config); }
function laKpiDefinition_(ctx, input, current, actor) {
    ['Metric Unit'].forEach(function(h){if(ctx.track.headers.indexOf(h)<0)throw new Error('Run prepareUnifiedKpiSchema before editing KPI settings. Missing '+h);});
    var result = current ? laKpiPublicRow_(current) : { 'Active': true, 'Aggregation Mode': 'Snapshot', Direction: 'Increase', Version: 0 };
    Object.keys(input).forEach(function (h) { if (LA_KPI.editable.indexOf(h) < 0)
        throw new Error('Protected or unknown definition field: ' + h); if (current && current._formulas[ctx.track.headers.indexOf(h)])
        throw new Error('Formula-controlled field: ' + h); result[h] = input[h]; });
    ['Project ID', 'KPI Name', 'KPI Description', 'KPI Category', 'Metric Unit', 'Direction', 'Owner', 'Update Frequency', 'Data Source', 'Remarks', 'Platform', 'Aggregation Mode'].forEach(function (h) { result[h] = laKpiText_(result[h], h === 'Remarks' ? 4000 : 500); });
    if (!result['Project ID'] || !result['KPI Name'])
        throw new Error('Project ID and KPI Name are required.');
    var project = laKpiFind_(ctx.projects, result['Project ID'], 'Project ID');
    if(!current&&ctx.kpis.some(function(k){return k['Project ID']===result['Project ID']&&String(k['KPI Name']).trim().toLowerCase()===result['KPI Name'].trim().toLowerCase()&&String(k.Platform||'')===String(result.Platform||'');}))throw new Error('A KPI with this name and platform already exists for this parent.');
    if (!current)
        result['Project Name'] = project['Project Name'];
    laKpiProjectAccess_(actor, result['Project ID']);
    if (current && result['Project ID'] !== current['Project ID'])
        throw new Error('A KPI cannot be reassigned to another project.');
    if(Object.prototype.hasOwnProperty.call(input,'Planned Budget')||Object.prototype.hasOwnProperty.call(input,'Budget Source KPI ID')||Object.prototype.hasOwnProperty.call(result,'Planned Budget')){
    result['Planned Budget'] = laKpiBudgetNumber_(result['Planned Budget'], 'Planned Budget');
    result['Budget Source KPI ID'] = laKpiText_(result['Budget Source KPI ID'],100);
    if(result['Budget Source KPI ID']){
      var budgetSource=laKpiFind_(ctx.kpis,result['Budget Source KPI ID'],'KPI ID');
      if(budgetSource['Project ID']!==result['Project ID']||budgetSource['KPI ID']===(current&&current['KPI ID'])||budgetSource['Budget Source KPI ID'])throw new Error('Choose a dedicated budget in the same project. Shared budgets cannot form a chain.');
      if(result['Planned Budget']!==null)throw new Error('A shared budget uses its source amount. Clear the dedicated planned budget.');
      if(current&&ctx.kpis.some(function(k){return k['Budget Source KPI ID']===current['KPI ID'];}))throw new Error('Other KPIs share this allocation. Keep its dedicated budget.');
    }
    }
    result['Required Clips'] = laKpiNumber_(result['Required Clips'] === false ? '' : result['Required Clips'], false, 'Required Clips');
    if (['Increase', 'Decrease'].indexOf(result.Direction) < 0 || LA_KPI.modes.indexOf(result['Aggregation Mode']) < 0)
        throw new Error('Invalid direction or aggregation mode.');
    if (result['Aggregation Mode'] === 'Increment' && result.Direction === 'Decrease')
        throw new Error('Use Snapshot for decreasing metrics.');
    if (result['Required Clips'] !== null && (!Number.isInteger(result['Required Clips']) || result['Required Clips'] < 1))
        throw new Error('Required Clips must be a positive whole number.');
    result['Start Date'] = laKpiOptionalDate_(result['Start Date']);
    result.Deadline = laKpiOptionalDate_(result.Deadline);
    if (result['Start Date'] && result.Deadline && result.Deadline < result['Start Date'])
        throw new Error('Deadline is before Start Date.');
    if (result.Active === undefined || result.Active === '')
        result.Active = true;
    if (result.Active !== true && result.Active !== false)
        throw new Error('Active must be true or false.');
    if (current && result['Aggregation Mode'] !== current['Aggregation Mode'] && ctx.updates.some(function (u) { return u['KPI ID'] === current['KPI ID'] && u['Value Type'] !== 'Definition'; }))
        throw new Error('Aggregation mode cannot change after measurements exist.');
    // Respect the live sheet dropdown lists and ranges, including formula-backed Owner fields.
    Object.keys(input).forEach(function (h) { var col = ctx.track.headers.indexOf(h) + 1, rule = ctx.track.sheet.getRange(current ? current._row : 2, col).getDataValidation(); if (!rule || h === 'Project ID' && /^EXH/.test(result[h]))
        return; var options = plannerOptionsFromRule_(rule); if (options && result[h] !== '' && result[h] !== null && options.map(String).indexOf(String(result[h])) < 0)
        throw new Error('Invalid dropdown value for ' + h); });
    return result;
}
function laKpiPersistCalc_(ctx,k){return laKpiView_(ctx,k); /* Website calculates; preserve all sheet formulas and compatibility outputs. */}
function laKpiWrite_(ctx, b, actor) {
    if (b.action === 'kpi.create' && ['editor', 'admin'].indexOf(actor.role) < 0)
        throw new Error('Editor permission is required to create KPIs.');
    if (b.action === 'kpi.updateDefinition' && ['editor', 'admin'].indexOf(actor.role) < 0)
        throw new Error('Editor permission is required to edit KPIs.');
    if (b.action === 'kpi.updateDefinition' && actor.role !== 'admin' && Object.keys(b.changes || {}).some(function (h) { return ['Metric Unit', 'Direction', 'Aggregation Mode', 'Required Clips', 'Active'].indexOf(h) >= 0; }))
        throw new Error('Only KPI admins can change targets, measurement rules or archive KPIs.');
    if (b.action === 'kpi.create' && b.kpiId)
        throw new Error('Do not pass kpiId when creating a KPI.');
    var requestId = laKpiText_(b.requestId, 100);
    if (!/^[A-Za-z0-9._:-]{8,100}$/.test(requestId))
        throw new Error('A stable requestId of 8–100 characters is required.');
    var hash = laKpiHash_({ action: b.action, actor: actor.email, projectId: b.projectId || '', kpiId: b.kpiId || '', changes: b.changes || null, value: b.value === undefined ? null : b.value, reportingDate: b.reportingDate || '', valueType: b.valueType || '', clipId: b.clipId || '', notes: b.notes || '', evidenceUrl: b.evidenceUrl || '', supersedesUpdateId: b.supersedesUpdateId || '', expectedVersion: b.expectedVersion === undefined ? null : b.expectedVersion });
    var journalKey = 'LA_KPI_JOURNAL_' + laKpiHash_(requestId);
    var receipt = laKpiReceipt_(ctx, requestId, hash);
    if (receipt) {
        var done = laKpiFind_(ctx.kpis, receipt['KPI ID'], 'KPI ID');
        laKpiProjectAccess_(actor, done['Project ID']);
        laKpiPersistCalc_(ctx, done);
        var recoveryProps = PropertiesService.getScriptProperties();
        if (recoveryProps.getProperty('LA_KPI_PENDING_' + done['KPI ID']) === requestId)
            recoveryProps.deleteProperty('LA_KPI_PENDING_' + done['KPI ID']);
        recoveryProps.deleteProperty(journalKey);
        return { ok: true, replayed: true, id: done['KPI ID'], updateId: receipt['Update ID'], kpi: laKpiView_(ctx, done) };
    }
    var props = PropertiesService.getScriptProperties(), journal = props.getProperty(journalKey), j = journal ? JSON.parse(journal) : null;
    if (j && j.hash !== hash)
        throw new Error('requestId was already used with different input.');
    var current = b.kpiId ? laKpiFind_(ctx.kpis, b.kpiId, 'KPI ID') : null;
    if (current) {
        laKpiProjectAccess_(actor, current['Project ID']);
        if (b.projectId && current['Project ID'] !== b.projectId)
            throw new Error('KPI does not belong to that project.');
        var pending = props.getProperty('LA_KPI_PENDING_' + current['KPI ID']);
        if (pending && pending !== requestId)
            throw new Error('Previous request is incomplete. Retry its original requestId before editing this KPI.');
    }
    if (!j) {
        if (b.action === 'kpi.recordProgress')
            throw new Error('Report results through KPI Records. Legacy KPI Updates are retained as history only.');
        {
            if (!current && b.action === 'kpi.updateDefinition')
                throw new Error('kpiId is required.');
            if (current && Number(b.expectedVersion) !== Number(current.Version || 1))
                throw new Error('KPI definition changed. Refresh before saving.');
            laKpiPrepareChoices_(ctx, b.changes || {});
            var def = laKpiDefinition_(ctx, b.changes || {}, current, actor), id = current ? current['KPI ID'] : laKpiNext_(ctx.track), now = new Date().toISOString();
            if (b.projectId && b.projectId !== def['Project ID'])
                throw new Error('Project context does not match the definition.');
            def['KPI ID'] = id;
            def.Version = (Number(current && current.Version) || 0) + 1;
            def['Updated At'] = now;
            def['Request ID'] = requestId;
            def['Request Hash'] = hash;
            if (!current) {
                def['Created At'] = now;
                def['Created By'] = actor.email;
            }
            j = { hash: hash, id: id, definition: def, update: { 'Update ID': laKpiNext_(ctx.history), 'KPI ID': id, 'Project ID': def['Project ID'], 'Reporting Date': laKpiToday_(), 'Value Type': 'Definition', 'Updated By': actor.email, 'Created At': now, 'Record Status': 'Valid', 'Request ID': requestId, 'Request Hash': hash, 'Definition Version': def.Version, 'Definition JSON': JSON.stringify(def) } };
        }
        var encoded = JSON.stringify(j);
        if (encoded.length > 8000)
            throw new Error('Request is too large. Shorten notes and definition text.');
        props.setProperty(journalKey, encoded);
        props.setProperty('LA_KPI_PENDING_' + j.id, requestId);
    }
    // All writes above were validated. A retained journal makes an interrupted write resumable.
    if (j.definition) {
        var found = ctx.kpis.filter(function (k) { return k['KPI ID'] === j.id; })[0];
        if (found) {
            var changes = {};
            Object.keys(j.definition).forEach(function (h) { if (h !== 'KPI ID' && found[h] !== j.definition[h])
                changes[h] = j.definition[h]; });
            laKpiWriteCells_(ctx.track, found._row, changes);
            Object.assign(found, j.definition);
            current = found;
        }
        else {
            var row = ctx.track.sheet.getLastRow() + 1, record = {};
            Object.assign(record, j.definition);
            current = laKpiAppend_(ctx.track, record);
        }
    }
    if (!current)
        current = laKpiFind_(ctx.kpis, j.id, 'KPI ID');
    laKpiAppend_(ctx.history, j.update);
    SpreadsheetApp.flush();
    laKpiPersistCalc_(ctx, current);
    props.deleteProperty('LA_KPI_PENDING_' + j.id);
    props.deleteProperty(journalKey);
    return { ok: true, replayed: false, id: j.id, updateId: j.update['Update ID'], kpi: laKpiView_(ctx, current) };
}
/** Read-only checks; safe to run before setup. Does not create IDs or change sheets. */
function previewKpiService() {
    var ss = laSpreadsheet_(), report = { apiVersion: LA_KPI.version, spreadsheet: ss.getId(), sheets: [], triggers: ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }) };
    [[LA_KPI.track, LA_KPI.trackBase, LA_KPI.trackExtra], [LA_KPI.updates, LA_KPI.updateBase, LA_KPI.updateExtra]].forEach(function (spec) { var sheet = ss.getSheetByName(spec[0]); if (!sheet)
        throw new Error('Missing ' + spec[0]); var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0]; var missing = spec[1].filter(function (h) { return headers.indexOf(h) < 0; }); if (missing.length)
        throw new Error('Unexpected base schema in ' + spec[0] + ': ' + missing.join(', ')); report.sheets.push({ sheet: spec[0], appendColumns: spec[2].filter(function (h) { return headers.indexOf(h) < 0; }) }); });
    var track = laKpiTable_(LA_KPI.track, 'KPI ID');
    report.cpotKpiIds = track.rows.filter(function (r) { return r['Project ID'] === 'PRJ009'; }).map(function (r) { return r['KPI ID']; });
    console.log(JSON.stringify(report));
    return report;
}
/** One-time, idempotent schema setup. Run manually as owner AFTER backing up Code.gs.
 * Copies the two KPI tabs once before edits; adds columns, never replaces formulas.
 * Does not change triggers, API secrets, prior IDs, targets, actuals, or old formulas.
 */
function setupKpiService(){throw new Error('Use previewUnifiedKpiPreparation, then prepareUnifiedKpiSchema. Legacy setup must not recreate removed fields.');}
function refreshKpiCalculatedColumns(){return {ok:false,reason:'Website is the calculation authority. Legacy formula outputs are preserved for reconciliation.'};}
// Project-specific access is checked again in Apps Script, never supplied by the browser.
function laKpiAccessAction_(b) {
    var actor = laKpiActor_(b, false), id = laKpiText_(b.projectId, 100);
    if (id)
        laKpiProjectAccess_(actor, id);
    var admin = actor.role === 'admin', editor = admin || actor.role === 'editor', reporter = editor || actor.role === 'reporter';
    if (b.action === 'kpi.permissions')
        return { ok: true, apiVersion: LA_KPI.version, permissions: { role: actor.role, view: true, report: reporter, create: editor, edit: editor, admin: admin, history: reporter } };
    if (!id)
        throw new Error('Choose a project first.');
    var context = laKpiContext_();
    laKpiFind_(context.projects, id, 'Project ID');
    if (b.action === 'kpi.addCategory') {
        if (!editor)
            throw new Error('Editor permission is required to add categories.');
        var lock = laLock_();
        lock.waitLock(30000);
        try {
            var name = laKpiText_(b.name, 80);
            if (!name)
                throw new Error('Category name is required.');
            var props = PropertiesService.getScriptProperties(), key = 'LA_KPI_CATEGORIES_' + id, categories = JSON.parse(props.getProperty(key) || '[]');
            if (!categories.some(function (x) { return x.toLowerCase() === name.toLowerCase(); })) {
                if (categories.length >= 50)
                    throw new Error('Category limit reached.');
                categories.push(name);
                props.setProperty(key, JSON.stringify(categories));
            }
            return { ok: true, categories: laKpiCategories_(context, id) };
        }
        finally {
            lock.releaseLock();
        }
    }
    if (!admin)
        throw new Error('Only KPI admins can manage project access.');
    var props = PropertiesService.getScriptProperties(), key = 'LA_KPI_ACCESS_' + id, grants = JSON.parse(props.getProperty(key) || '{}');
    // Set by the trusted server for this call only, from the signed-in person's role in People & Access.
    var siteAdmin = String(props.getProperty('KPI_SITE_ADMIN') || '').trim().toLowerCase() === actor.email;
    if (b.action === 'kpi.setAccess') {
        var lock = laLock_();
        lock.waitLock(30000);
        try {
            grants = JSON.parse(props.getProperty(key) || '{}');
            var email = String(b.email || '').trim().toLowerCase(), role = String(b.role || '');
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || ['viewer', 'reporter', 'editor', 'admin', 'read', 'edit', 'remove'].indexOf(role) < 0)
                throw new Error('Enter a valid email and permission.');
            // A project's KPI admin hands out up to editor. Only a site Admin makes, changes or removes a KPI admin.
            if (!siteAdmin && (role === 'admin' || grants[email] === 'admin'))
                throw new Error('Only a site Admin has permission to grant, change or remove a KPI admin.');
            if (role === 'remove')
                delete grants[email];
            else
                grants[email] = role === 'read' ? 'viewer' : role === 'edit' ? 'reporter' : role;
            props.setProperty(key, JSON.stringify(grants));
        }
        finally {
            lock.releaseLock();
        }
    }
    var inherited = JSON.parse(props.getProperty(LA_KPI.accessKey) || '{}');
    return { ok: true, canManageAdmins: siteAdmin, grants: grants, inherited: Object.keys(inherited).filter(function (email) { var g = inherited[email]; return typeof g === 'string' || !g.projects || g.projects.indexOf(id) >= 0; }).map(function (email) { var g = inherited[email]; return { email: email, role: typeof g === 'string' ? g : g.role }; }) };
}
function laKpiCategories_(ctx, id) { var result = ['Social Media', 'Content', 'Leads', 'Sales', 'Events', 'Engagement', 'Impact', 'Operations', 'Other']; ctx.kpis.forEach(function (k) { if ((!id || k['Project ID'] === id) && k['KPI Category'] && result.indexOf(k['KPI Category']) < 0)
    result.push(k['KPI Category']); }); if (id)
    JSON.parse(PropertiesService.getScriptProperties().getProperty('LA_KPI_CATEGORIES_' + id) || '[]').forEach(function (c) { if (result.indexOf(c) < 0)
        result.push(c); }); return result; }
function laKpiPrepareChoices_(ctx, changes) { ['KPI Category', 'Metric Unit'].forEach(function (h) { if (!changes[h])
    return; var text = laKpiText_(changes[h], h === 'KPI Category' ? 80 : 50), col = ctx.track.headers.indexOf(h) + 1, rule = ctx.track.sheet.getRange(2, col).getDataValidation(), choices = rule ? plannerOptionsFromRule_(rule) || [] : []; ctx.kpis.forEach(function (k) { if (k[h] && choices.indexOf(k[h]) < 0)
    choices.push(k[h]); }); if (choices.indexOf(text) < 0)
    choices.push(text); ctx.track.sheet.getRange(2, col, ctx.track.sheet.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(choices, true).setAllowInvalid(false).build()); }); }
function laKpiExhibitions_() { var sheet = laSpreadsheet_().getSheetByName('Exhibition'); if (!sheet)
    return []; var rows = sheet.getDataRange().getDisplayValues(), headers = rows.shift(); var id = headers.indexOf('Exhibition ID'); if (id < 0)
    return []; return rows.filter(function (r) { return r[id]; }).map(function (r) { return { 'Project ID': r[id], 'Project Name': r[headers.indexOf('Event / Exhibition Name')] || r[headers.indexOf('Exhibition Name')] || r[id] }; }); }

/** READ ONLY: review before the owner runs prepareUnifiedKpiSchema. */
function previewUnifiedKpiPreparation(){var ctx=laKpiContext_(),required=['Metric Unit','KPI Description'],report={missingSettings:required.filter(function(h){return ctx.track.headers.indexOf(h)<0;}),kpis:ctx.kpis.map(function(k){return {id:k['KPI ID'],name:k['KPI Name'],unit:k['Metric Unit']||null};}),policy:'No old targets, baselines, measurements, formulas or approvals will be inferred or replaced.'};console.log(JSON.stringify(report));return report;}
/** Owner-run, additive preparation only. Existing columns/formulas/protections are untouched. */
function prepareUnifiedKpiSchema(){
 var lock=laLock_();lock.waitLock(30000);
 try{
  var book=laSpreadsheet_(),sheet=book.getSheetByName('KPI Track'),headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  var missing=['Metric Unit','KPI Description'].filter(function(h){return headers.indexOf(h)<0;});
  var modeCol=headers.indexOf('Aggregation Mode')+1,rule=modeCol?sheet.getRange(2,modeCol).getDataValidation():null,options=rule?plannerOptionsFromRule_(rule)||[]:[],needsModes=modeCol&&LA_KPI.modes.some(function(m){return options.indexOf(m)<0;});
  if(!missing.length&&!needsModes)return {ok:true,added:[],message:'Already prepared; nothing changed.'};
  var suffix=Utilities.formatDate(new Date(),book.getSpreadsheetTimeZone(),'yyyyMMdd-HHmmss'),backups=['KPI Track','KPI Records','KPI Updates'].map(function(name){var copy=book.getSheetByName(name).copyTo(book).setName('Backup '+name+' '+suffix);copy.hideSheet();return copy.getName();});
  if(missing.length){var start=sheet.getLastColumn()+1;if(start+missing.length-1>sheet.getMaxColumns())sheet.insertColumnsAfter(sheet.getMaxColumns(),start+missing.length-1-sheet.getMaxColumns());sheet.getRange(1,start,1,missing.length).setValues([missing]);missing.forEach(function(h,i){sheet.getRange(1,start+i).setNote('Authoritative editable KPI setting. Review before entering historical values. Blank is unconfigured, never zero.');});}
  if(needsModes){var values=sheet.getRange(2,modeCol,Math.max(1,sheet.getLastRow()-1),1).getDisplayValues().map(function(r){return r[0];});var allowed=options.concat(LA_KPI.modes,values).filter(function(v,i,a){return v!==''&&a.indexOf(v)===i;});sheet.getRange(2,modeCol,sheet.getMaxRows()-1,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(allowed,true).setAllowInvalid(false).build());}
  return {ok:true,added:missing,aggregationModesExtended:!!needsModes,backups:backups,next:'Enter targets and baselines on KPI Records. KPI Track target/baseline columns are not created. Historical values were not guessed.'};
 }finally{lock.releaseLock();}
}
