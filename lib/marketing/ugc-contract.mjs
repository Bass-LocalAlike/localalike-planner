// Generated from the verified existing UGC business contract. No external data access.
export function executeUGCContract(book,body,services){
const {Utilities,PropertiesService,SpreadsheetApp,Date}=services;
const Session={getActiveUser:()=>({getEmail:()=>body.userEmail||''})};
const LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
const ScriptApp={getProjectTriggers:()=>[]};
const ContentService={MimeType:{JSON:'json'},createTextOutput:v=>({setMimeType:()=>JSON.parse(v)})};
/**
 * LOCAL ALIKE — UGC MANAGEMENT API 4.0
 * Complete replacement for the supplied UGC v3 Code.gs.
 * Keep the existing spreadsheet, deployment URL, counters and API secret.
 * Run previewUGCUpgrade(), review its output, then setupUGCv4().
 * No test emails or creator notifications are sent by this script.
 */
const UGC = {
    spreadsheetId: '194BLVzJrrr9m0SHIHxxtxcGjzcl6xIdLlXLRveLC7EM',
    timezone: 'Asia/Bangkok',
    owner: 'bass@localalike.com',
    sheets: ['Creators', 'Collaborations', 'Deliverables', 'Eligibility Assessments', 'Guidelines', 'Activity Log', 'Settings'],
    ids: { 'Creators': 'UGC-C', 'Collaborations': 'UGC', 'Deliverables': 'UGC-D', 'Eligibility Assessments': 'UGC-A', 'Activity Log': 'UGC-LOG' },
    idFields: { 'Creators': 'Creator ID', 'Collaborations': 'Collaboration ID', 'Deliverables': 'Deliverable ID', 'Eligibility Assessments': 'Assessment ID', 'Activity Log': 'Log ID' },
    requiredFields: { 'Creators': 'Creator Name', 'Collaborations': 'Creator ID', 'Deliverables': 'Collaboration ID', 'Eligibility Assessments': 'Creator ID', 'Activity Log': 'Log ID' },
    formulaFields: {
        'Eligibility Assessments': ['Target Points', 'Follower Points', 'Editing Points', 'Content Points', 'Total Score', 'Suggested Discount (%)', 'Eligibility Status', 'Required Deliverables'],
        'Collaborations': ['Discount Amount (THB)', 'Final Selling Price (THB)', 'Gross Profit (THB)', 'Gross Margin (%)'],
        'Deliverables': ['Total Engagements', 'Engagement Rate (%)']
    },
    extraHeaders: {
        'Collaborations': ['Reporting Access Expires', 'Reporting Access Revoked At', 'Rejection Reason', 'Rejected By', 'Rejected At', 'Sponsorship Reviewed By', 'Sponsorship Review Date'],
        'Activity Log': ['Request ID', 'Request State', 'Request Fingerprint', 'Result JSON', 'Request Error']
    },
    financeFields: ['Direct Cost (THB)', 'Gross Profit (THB)', 'Gross Margin (%)'],
    writes: ['createCreator', 'updateCreator', 'saveAssessment', 'createCollaboration', 'updateCollaboration', 'rejectCollaboration', 'resubmitCollaboration', 'reviewSponsorship', 'approveCollaboration', 'confirmCollaboration', 'updateDeliverable', 'verifyDeliverable', 'revokeReportingLink', 'renewReportingLink', 'submitCreatorReport']
};
let UGC_LOCKED_ = false;
let UGC_CACHE_ = { sheets: {}, headers: {}, rows: {} };
function db_() { return SpreadsheetApp.openById(UGC.spreadsheetId); }
function sheet_(name) { if (UGC_CACHE_.sheets[name])
    return UGC_CACHE_.sheets[name]; const s = db_().getSheetByName(name); if (!s)
    throw Error('Missing sheet: ' + name); UGC_CACHE_.sheets[name] = s; return s; }
function headers_(s) { const name = s.getName(); if (!UGC_CACHE_.headers[name])
    UGC_CACHE_.headers[name] = s.getRange(1, 1, 1, s.getLastColumn()).getDisplayValues()[0]; return UGC_CACHE_.headers[name]; }
function column_(s, h) { const i = headers_(s).indexOf(h); if (i < 0)
    throw Error('Missing column ' + h + ' in ' + s.getName() + '. Run setupUGCv4.'); return i + 1; }
function get_(s, r, h) { return s.getRange(r, column_(s, h)).getValue(); }
function prop_(key) { return PropertiesService.getScriptProperties().getProperty(key) || ''; }
function text_(x, max) { const s = String(x == null ? '' : x).trim(); if (s.length > (max || 8000))
    throw Error('Text is too long.'); return s; }
function number_(x, fallback) { if (x === '' || x == null)
    return fallback === undefined ? 0 : fallback; const n = Number(x); if (!Number.isFinite(n))
    throw Error('Invalid number.'); return n; }
function integer_(x, min, max) { const n = number_(x); if (!Number.isInteger(n) || n < min || n > max)
    throw Error('Enter a whole number between ' + min + ' and ' + max + '.'); return n; }
function metric_(x) { return x === '' || x == null ? '' : integer_(x, 0, 1000000000000); }
function choice_(v, allowed, label) { if (!allowed.includes(v))
    throw Error('Invalid ' + label + '.'); return v; }
function emails_(key) { return prop_(key).split(',').map(v => v.trim().toLowerCase()).filter(Boolean); }
function identity_(email) { const e = text_(email, 254).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    throw Error('A valid staff email is required.'); return e; }
function rights_(email) {
    const id = identity_(email), owner = id === UGC.owner, approve = owner || emails_('UGC_APPROVER_EMAILS').includes(id);
    const marketing = owner || approve || emails_('UGC_MARKETING_EMAILS').includes(id);
    return { email: id, admin: owner || id === prop_('UGC_SITE_ADMIN'), approve, marketing, finance: owner || approve || emails_('UGC_FINANCE_EMAILS').includes(id), staff: owner || approve || marketing || emails_('UGC_STAFF_EMAILS').includes(id) };
}
function authorize_(email, approval) { const r = rights_(email); if (!r.staff || approval && !r.approve)
    throw Error(approval ? 'Management approval permission required.' : 'User is not authorized.'); return r.email; }
function marketing_(email) { const r = rights_(email); if (!r.marketing)
    throw Error('Marketing verification permission required.'); return r.email; }
function actor_() { return Session.getActiveUser().getEmail() || 'Sheet User'; }
function record_(s, row) { const h = headers_(s), v = s.getRange(row, 1, 1, h.length).getValues()[0], o = {}; h.forEach((k, i) => { if (k)
    o[k] = v[i] instanceof Date ? v[i].toISOString() : v[i]; }); return o; }
function rows_(name) {
    if (UGC_CACHE_.rows[name])
        return UGC_CACHE_.rows[name];
    const s = sheet_(name), h = headers_(s);
    if (s.getLastRow() < 2)
        return [];
    return UGC_CACHE_.rows[name] = s.getRange(2, 1, s.getLastRow() - 1, h.length).getValues().map((v, i) => { const o = {}; h.forEach((k, j) => { if (k)
        o[k] = v[j] instanceof Date ? v[j].toISOString() : v[j]; }); return { row: i + 2, data: o }; })
        .filter(o => UGC.idFields[name] ? text_(o.data[UGC.idFields[name]]) : name === 'Guidelines' ? o.data['Tier / Discount (%)'] !== '' && o.data['Tier / Discount (%)'] != null : o.data.Category && o.data['Option / Key']);
}
function requireRecord_(name, header, id) { const matches = rows_(name).filter(o => String(o.data[header]) === String(id)); if (matches.length !== 1)
    throw Error(matches.length ? 'Duplicate ID: ' + id + '. Resolve it before editing.' : 'Record not found: ' + id); return { sheet: sheet_(name), row: matches[0].row, data: matches[0].data }; }
function findRow_(s, h, id) { const found = rows_(s.getName()).filter(o => String(o.data[h]) === String(id)); if (found.length > 1)
    throw Error('Duplicate ID: ' + id); return found.length ? found[0].row : -1; }
function withLock_(fn) { if (UGC_LOCKED_)
    return fn(); const lock = LockService.getScriptLock(); lock.waitLock(30000); UGC_LOCKED_ = true; try {
    return fn();
}
finally {
    UGC_LOCKED_ = false;
    lock.releaseLock();
} }
function nextId_(name) {
    return withLock_(() => {
        if (!UGC.ids[name])
            throw Error('Unknown ID category.');
        const p = PropertiesService.getScriptProperties(), key = 'UGC_COUNTER_' + name;
        let high = number_(p.getProperty(key) || 0);
        rows_(name).forEach(o => { const m = String(o.data[UGC.idFields[name]]).match(/-(\d+)$/); if (m)
            high = Math.max(high, Number(m[1])); });
        const n = high + 1;
        p.setProperty(key, String(n));
        return UGC.ids[name] + (name === 'Collaborations' ? '-' + Utilities.formatDate(new Date(), UGC.timezone, 'yyyy') : '') + '-' + String(n).padStart(4, '0');
    });
}
function checkFields_(s, data) { const h = headers_(s); Object.keys(data).forEach(k => { if (!h.includes(k))
    throw Error('Unknown field: ' + k); if ((UGC.formulaFields[s.getName()] || []).includes(k))
    throw Error('Cannot write formula field: ' + k); }); }
function set_(s, row, h, v) { checkFields_(s, { [h]: v }); const cell = s.getRange(row, column_(s, h)); if (cell.getFormula())
    throw Error('Cannot overwrite a formula in ' + h); if (typeof v === 'string' && /^\s*[=+@-]/.test(v))
    v = "'" + v; cell.setValue(v); delete UGC_CACHE_.rows[s.getName()]; }
function updateRecord_(s, row, changes) {
    const data = { ...changes };
    if (headers_(s).includes('Updated At'))
        data['Updated At'] = new Date();
    checkFields_(s, data);
    Object.keys(data).forEach(h => { if (s.getRange(row, column_(s, h)).getFormula())
        throw Error('Formula cell is protected: ' + h); });
    Object.keys(data).forEach(h => set_(s, row, h, data[h]));
}
function addRecord_(name, data) {
    const s = sheet_(name);
    checkFields_(s, data);
    const h = headers_(s), id = UGC.idFields[name], required = UGC.requiredFields[name];
    // ARRAYFORMULA outputs do not decide the next data row.
    let row = 2;
    if (s.getLastRow() >= 2) {
        const values = s.getRange(2, 1, s.getLastRow() - 1, h.length).getValues();
        values.forEach((v, i) => { if (v[h.indexOf(id)] || v[h.indexOf(required)])
            row = i + 3; });
    }
    if (row > s.getMaxRows())
        s.insertRowsAfter(s.getMaxRows(), Math.max(100, row - s.getMaxRows()));
    updateRecord_(s, row, data);
    return row;
}
function log_(type, id, action, field, previous, current, user, extras) { return addRecord_('Activity Log', { 'Log ID': nextId_('Activity Log'), Timestamp: new Date(), 'Record Type': type, 'Record ID': id, Action: action, 'Field Changed': field || '', 'Previous Value': String(previous ?? ''), 'New Value': String(current ?? ''), 'Changed By': user || actor_(), ...(extras || {}) }); }
function day_(value) { return value ? Utilities.formatDate(new Date(value), UGC.timezone, 'yyyy-MM-dd') : ''; }
function date_(value) { if (!value)
    return ''; const s = text_(value, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s))
    throw Error('Use YYYY-MM-DD dates.'); const d = new Date(s + 'T12:00:00+07:00'); if (Utilities.formatDate(d, UGC.timezone, 'yyyy-MM-dd') !== s)
    throw Error('Invalid date.'); return d; }
function url_(value) { const s = text_(value, 2048); if (!s)
    return ''; if (!/^https?:\/\/[^\s/@?#]+(?::\d+)?(?:[/?#][^\s]*)?$/i.test(s))
    throw Error('Enter a valid http or https URL.'); return s; }
function social_(value, platform) { let s = text_(value, 2048); if (!s)
    return ''; if (s.startsWith('@'))
    s = 'https://' + ({ instagram: 'www.instagram.com/', tiktok: 'www.tiktok.com/@', youtube: 'www.youtube.com/@' }[platform]) + s.slice(1); s = url_(s); const m = s.match(/^https?:\/\/([^/?#]+)([^?#]*)/i); return 'https://' + m[1].toLowerCase().replace(/^www\./, '') + m[2].replace(/\/+$/, '').toLowerCase(); }
function creatorChanges_(data) {
    const map = { name: 'Creator Name', contactName: 'Contact Name', email: 'Email', country: 'Country', instagram: 'Instagram URL', instagramFollowers: 'Instagram Followers', tiktok: 'TikTok URL', tiktokFollowers: 'TikTok Followers', youtube: 'YouTube URL', youtubeSubscribers: 'YouTube Subscribers', primaryPlatform: 'Primary Platform', audienceTarget: 'Audience Target', editingQuality: 'Editing Quality', portfolioUrl: 'Portfolio URL', status: 'Creator Status', notes: 'Notes' };
    const out = {};
    Object.keys(data).forEach(k => { if (!map[k])
        throw Error('Creator field is not editable: ' + k); let v = data[k]; if (/Followers$|Subscribers$/.test(k))
        v = metric_(v);
    else if (['instagram', 'tiktok', 'youtube'].includes(k))
        v = social_(v, k);
    else if (k === 'portfolioUrl')
        v = url_(v);
    else
        v = text_(v); out[map[k]] = v; });
    if ('Creator Name' in out && !out['Creator Name'])
        throw Error('Creator name required.');
    if (out.Email)
        out.Email = identity_(out.Email);
    if (out['Primary Platform'])
        choice_(out['Primary Platform'], ['Instagram', 'TikTok', 'YouTube'], 'primary platform');
    return out;
}
function creatorDuplicate_(changes, except) { const fields = ['Instagram URL', 'TikTok URL', 'YouTube URL']; rows_('Creators').forEach(o => { if (o.data['Creator ID'] === except)
    return; for (const f of fields) {
    const p = { 'Instagram URL': 'instagram', 'TikTok URL': 'tiktok', 'YouTube URL': 'youtube' }[f];
    if (changes[f] && o.data[f] && social_(o.data[f], p) === changes[f])
        throw Error('This creator social profile already exists: ' + o.data['Creator ID']);
} }); }
function syncCreator_(s, row) { const fields = { Instagram: 'Instagram Followers', TikTok: 'TikTok Followers', YouTube: 'YouTube Subscribers' }, platform = get_(s, row, 'Primary Platform'); set_(s, row, 'Primary Followers', fields[platform] ? get_(s, row, fields[platform]) : ''); set_(s, row, 'Metrics Updated', new Date()); }
function createCreator(data, user) { const changes = creatorChanges_(data); if (!changes['Creator Name'])
    throw Error('Creator name required.'); creatorDuplicate_(changes); const id = nextId_('Creators'), s = sheet_('Creators'), row = addRecord_('Creators', { 'Creator ID': id, ...changes, 'Creator Status': 'Prospect', 'Created At': new Date() }); syncCreator_(s, row); log_('Creator', id, 'Created', '', '', changes['Creator Name'], user); return record_(s, row); }
function updateCreator(id, data, user, expected) { marketing_(user); const found = requireRecord_('Creators', 'Creator ID', id); expect_(found.data, expected); const changes = creatorChanges_(data); creatorDuplicate_(changes, id); updateRecord_(found.sheet, found.row, changes); if (Object.keys(changes).some(k => /Followers|Subscribers|Primary Platform/.test(k)))
    syncCreator_(found.sheet, found.row); log_('Creator', id, 'Updated', '', '', Object.keys(changes).join(', '), user); return record_(found.sheet, found.row); }
function expect_(record, expected) { if (expected === undefined || expected === null || expected === '')
    throw Error('expectedUpdatedAt is required. Refresh the record.'); if (String(record['Updated At'] || '') !== String(expected))
    throw Error('This record changed. Refresh before saving.'); }
function settings_() { return rows_('Settings').map(o => o.data); }
function guidelines_() { return rows_('Guidelines').map(o => o.data); }
function calculateEligibility(data) {
    const settings = settings_(), lookup = (category, option) => { const r = settings.filter(r => r.Category === category && r['Option / Key'] === option); if (r.length !== 1)
        throw Error('Missing or duplicate scoring rule: ' + category + ' / ' + option); return number_(r[0]['Value / Score']); };
    const followers = integer_(data.followers, 0, 1000000000000), bands = settings.filter(r => r.Category === 'Followers').map(r => { const label = text_(r['Option / Key']), m = label.match(/^(\d[\d,]*)\+$/), under = label.match(/^Under\s+(\d[\d,]*)$/i); if (!m && !under)
        throw Error('Unsupported follower band: ' + label); return { min: m ? Number(m[1].replace(/,/g, '')) : 0, max: under ? Number(under[1].replace(/,/g, '')) - 1 : Infinity, score: number_(r['Value / Score']) }; }).filter(b => followers >= b.min && followers <= b.max).sort((a, b) => b.min - a.min);
    if (!bands.length)
        throw Error('Follower scoring rules are incomplete.');
    const points = { target: lookup('Target', data.target), followers: bands[0].score, editing: lookup('Editing Quality', data.editingQuality), additional: lookup('Additional Content', data.additionalContent) }, score = Object.values(points).reduce((a, b) => a + b, 0);
    if (score < 0 || score > 100)
        throw Error('Scoring policy must total between 0 and 100.');
    const today = Utilities.formatDate(new Date(), UGC.timezone, 'yyyy-MM-dd');
    const tiers = guidelines_().filter(r => /^(yes|true|1)$/i.test(String(r.Active)) && (!r['Effective Date'] || day_(r['Effective Date']) <= today) && score >= number_(r['Minimum Score'])).sort((a, b) => number_(b['Minimum Score']) - number_(a['Minimum Score']));
    const tier = tiers.find(r => { const n = number_(r['Tier / Discount (%)']); return n <= 15 || n <= 20 && data.additionalContent !== 'None' || n <= 25 && data.additionalContent === 'Premium'; });
    return { points, score, suggestedDiscount: tier ? number_(tier['Tier / Discount (%)']) : 0, eligibilityStatus: tier ? 'Eligible - Approval Required' : 'Manual Review', requiredDeliverables: tier ? [tier['Target Deliverables'], number_(tier['Tier / Discount (%)']) > 15 ? tier['Additional Conditions'] : ''].filter(Boolean).join(' + ') : 'Manual review' };
}
function saveAssessment(data, user) {
    requireRecord_('Creators', 'Creator ID', data.creatorId);
    const preview = calculateEligibility(data), id = nextId_('Eligibility Assessments'), s = sheet_('Eligibility Assessments'), row = addRecord_('Eligibility Assessments', { 'Assessment ID': id, 'Creator ID': data.creatorId, 'Assessment Date': new Date(), 'Target Audience': data.target, Followers: integer_(data.followers, 0, 1000000000000), 'Editing Quality': data.editingQuality, 'Additional Content': data.additionalContent, Reviewer: user, 'Created At': new Date() });
    SpreadsheetApp.flush();
    const result = record_(s, row);
    if (result['Total Score'] === '' || number_(result['Total Score']) !== preview.score || result['Suggested Discount (%)'] === '' || number_(result['Suggested Discount (%)']) !== preview.suggestedDiscount) {
        set_(s, row, 'Decision / Notes', 'RULE MISMATCH — check Settings, Guidelines and ARRAYFORMULAs.');
        throw Error('Assessment ' + id + ' was saved, but sheet formulas disagree with current rules. No offer was created. Fix formulas before continuing.');
    }
    log_('Assessment', id, 'Created', 'Total Score', '', preview.score, user);
    return result;
}
function visibleCollaboration_(record, user) { const r = rights_(user); return r.marketing || r.approve || String(record['Request Owner']).toLowerCase() === r.email || String(record['Assigned To']).toLowerCase() === r.email; }
function collaboration_(id, user) { const f = requireRecord_('Collaborations', 'Collaboration ID', id); if (!visibleCollaboration_(f.data, user))
    throw Error('This collaboration is not assigned to your account.'); return f; }
function staffRecord_(record, user) { const out = { ...record }; delete out['Reporting Token Reference']; if (!rights_(user).finance)
    UGC.financeFields.forEach(k => delete out[k]); return out; }
function createCollaboration(data, user) {
    if (!text_(data.experience))
        throw Error('Experience / Tour is required.');
    requireRecord_('Creators', 'Creator ID', data.creatorId);
    let suggested = 0;
    if (data.assessmentId) {
        const a = requireRecord_('Eligibility Assessments', 'Assessment ID', data.assessmentId).data;
        if (a['Creator ID'] !== data.creatorId)
            throw Error('Assessment belongs to another creator.');
        const current = calculateEligibility({ target: a['Target Audience'], followers: a.Followers, editingQuality: a['Editing Quality'], additionalContent: a['Additional Content'] });
        if (a['Suggested Discount (%)'] === '' || number_(a['Suggested Discount (%)']) !== current.suggestedDiscount)
            throw Error('Assessment rules changed. Run a new assessment.');
        suggested = current.suggestedDiscount;
    }
    const type = choice_(data.type || 'Discount Collaboration', ['Discount Collaboration', 'Full Sponsorship', 'Paid Influencer', 'Other Partnership'], 'collaboration type');
    if (type === 'Discount Collaboration' && !data.assessmentId)
        throw Error('Save an eligibility assessment first.');
    const proposed = type === 'Full Sponsorship' ? 100 : number_(data.proposedDiscount, suggested);
    if (proposed < 0 || proposed > 100)
        throw Error('Discount must be 0–100.');
    if (proposed === 100 && type !== 'Full Sponsorship')
        throw Error('Use Full Sponsorship for 100% requests.');
    if (data.cost !== undefined && !rights_(user).finance)
        throw Error('Financial permission required to set direct cost.');
    const id = nextId_('Collaborations'), s = sheet_('Collaborations'), row = addRecord_('Collaborations', { 'Collaboration ID': id, 'Creator ID': data.creatorId, 'Assessment ID': data.assessmentId || '', 'Request Date': new Date(), 'Request Source': text_(data.source), 'Request Owner': user, 'Collaboration Type': type, 'Experience / Tour': text_(data.experience), 'Experience Date': date_(data.date), Guests: integer_(data.guests ?? 1, 1, 10000), 'Standard Price (THB)': money_(data.price), 'Direct Cost (THB)': data.cost === undefined ? '' : money_(data.cost), 'Suggested Discount (%)': suggested, 'Proposed Discount (%)': proposed, 'Approval Status': 'Pending', 'Collaboration Status': 'Pending Approval', 'Reporting Status': 'Not Sent', 'Assigned To': user, 'Created At': new Date() });
    log_('Collaboration', id, 'Created', 'Approval Status', '', 'Pending', user);
    return staffRecord_(record_(s, row), user);
}
function money_(v) { if (v == null || v === '')
    return ''; const n = number_(v); if (n < 0)
    throw Error('Money amounts cannot be negative.'); return n; }
function updateCollaboration(id, data, user, expected) {
    const f = collaboration_(id, user);
    expect_(f.data, expected);
    const map = { experience: 'Experience / Tour', date: 'Experience Date', guests: 'Guests', price: 'Standard Price (THB)', cost: 'Direct Cost (THB)', proposedDiscount: 'Proposed Discount (%)', scope: 'Agreed Marketing Scope', assignedTo: 'Assigned To', nextAction: 'Next Action', followUpDate: 'Follow-up Date', agreementUrl: 'Agreement URL', notes: 'Notes' }, changes = {};
    Object.keys(data).forEach(k => { if (!map[k])
        throw Error('Collaboration field is not editable: ' + k); if (f.data['Confirmed Date'] && ['experience', 'date', 'guests', 'price', 'cost', 'proposedDiscount', 'scope'].includes(k))
        throw Error('Confirmed terms cannot be changed here.'); let v = data[k]; if (k === 'cost' && !rights_(user).finance)
        throw Error('Financial permission required.'); if (k === 'assignedTo') {
        v = authorize_(v, false);
        if (v !== user && !rights_(user).marketing)
            throw Error('Marketing must reassign this request.');
    }
    else if (k === 'date' || k === 'followUpDate')
        v = date_(v);
    else if (k === 'guests')
        v = integer_(v, 1, 10000);
    else if (k === 'price' || k === 'cost')
        v = money_(v);
    else if (k === 'proposedDiscount') {
        v = number_(v);
        if (v < 0 || v > 100 || v === 100 && f.data['Collaboration Type'] !== 'Full Sponsorship')
            throw Error('Invalid proposed discount.');
    }
    else if (k === 'agreementUrl')
        v = url_(v);
    else
        v = text_(v); changes[map[k]] = v; });
    if (Object.keys(data).some(k => ['experience', 'date', 'guests', 'price', 'cost', 'proposedDiscount', 'scope'].includes(k))) {
        Object.assign(changes, { 'Approval Status': 'Pending', 'Approved Discount (%)': '', 'Approved By': '', 'Approval Date': '', 'Collaboration Status': 'Pending Approval', 'Sponsorship Reviewed By': '', 'Sponsorship Review Date': '' });
    }
    updateRecord_(f.sheet, f.row, changes);
    log_('Collaboration', id, 'Updated', '', '', Object.keys(changes).join(', '), user);
    return staffRecord_(record_(f.sheet, f.row), user);
}
function rejectCollaboration(id, reason, user, expected) { authorize_(user, true); const f = collaboration_(id, user); expect_(f.data, expected); if (f.data['Confirmed Date'])
    throw Error('A confirmed collaboration cannot be rejected as a pending request.'); if (!text_(reason))
    throw Error('Rejection reason required.'); updateRecord_(f.sheet, f.row, { 'Approval Status': 'Rejected', 'Collaboration Status': 'Rejected', 'Rejection Reason': text_(reason), 'Rejected By': user, 'Rejected At': new Date(), 'Approved Discount (%)': '', 'Approved By': '', 'Approval Date': '' }); log_('Collaboration', id, 'Rejected', 'Approval Status', f.data['Approval Status'], 'Rejected', user); return staffRecord_(record_(f.sheet, f.row), user); }
function resubmitCollaboration(id, user, expected) { const f = collaboration_(id, user); expect_(f.data, expected); if (f.data['Approval Status'] !== 'Rejected' || f.data['Confirmed Date'])
    throw Error('Only a rejected, unconfirmed request can be resubmitted.'); updateRecord_(f.sheet, f.row, { 'Approval Status': 'Pending', 'Collaboration Status': 'Pending Approval', 'Sponsorship Reviewed By': '', 'Sponsorship Review Date': '' }); log_('Collaboration', id, 'Resubmitted', 'Approval Status', 'Rejected', 'Pending', user); return staffRecord_(record_(f.sheet, f.row), user); }
function reviewSponsorship(id, user, expected) { if (!rights_(user).admin)
    throw Error('An Admin must evaluate full sponsorship first.'); const f = collaboration_(id, user); expect_(f.data, expected); if (f.data['Collaboration Type'] !== 'Full Sponsorship' || f.data['Approval Status'] !== 'Pending')
    throw Error('Choose a pending Full Sponsorship request.'); updateRecord_(f.sheet, f.row, { 'Sponsorship Reviewed By': user, 'Sponsorship Review Date': new Date() }); log_('Collaboration', id, 'Sponsorship evaluated', '', '', 'Ready for management approval', user); return staffRecord_(record_(f.sheet, f.row), user); }
function approveCollaboration(id, discount, user, expected) { authorize_(user, true); const f = collaboration_(id, user); expect_(f.data, expected); if (f.data['Approval Status'] !== 'Pending' || f.data['Confirmed Date'])
    throw Error('Only pending requests can be approved.'); const n = number_(discount); if (n < 0 || n > 100)
    throw Error('Discount must be 0–100.'); if ((n === 100 || f.data['Collaboration Type'] === 'Full Sponsorship') && !f.data['Sponsorship Reviewed By'])
    throw Error('An Admin must evaluate this sponsorship first.'); updateRecord_(f.sheet, f.row, { 'Approved Discount (%)': n, 'Approval Status': 'Approved', 'Approved By': user, 'Approval Date': new Date(), 'Collaboration Status': 'Offer Sent' }); log_('Collaboration', id, 'Approved', 'Approved Discount (%)', '', n, user); return staffRecord_(record_(f.sheet, f.row), user); }
function ttlDays_() { return integer_(prop_('UGC_REPORT_TTL_DAYS') || 90, 1, 365); }
function hashToken_(token) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token)).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function newReportingToken_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }
function reportBaseUrl_() { const base = url_(prop_('UGC_REPORT_BASE_URL')); if (!base || !base.startsWith('https://'))
    throw Error('Set UGC_REPORT_BASE_URL to the HTTPS creator portal URL before confirmation.'); return base.replace(/\/$/, ''); }
function issueReporting_(f, user) { const base = reportBaseUrl_(), token = newReportingToken_(), due = f.data['Report Due Date'] ? new Date(f.data['Report Due Date']).getTime() : 0; if (!Number.isFinite(due))
    throw Error('Invalid report due date.'); const expires = new Date(Math.max(Date.now(), due) + ttlDays_() * 86400000), link = base + '/' + encodeURIComponent(token); updateRecord_(f.sheet, f.row, { 'Reporting Token Reference': hashToken_(token), 'Creator Reporting Link': link, 'Reporting Access Expires': expires, 'Reporting Access Revoked At': '' }); log_('Collaboration', f.data['Collaboration ID'], 'Reporting link issued', '', '', 'New link; previous link invalidated', user); return { collaborationId: f.data['Collaboration ID'], reportingLink: link, expiresAt: expires.toISOString() }; }
function confirmCollaboration(id, deliverables, user, expected) {
    const f = collaboration_(id, user);
    expect_(f.data, expected);
    if (f.data['Approval Status'] !== 'Approved' || f.data['Confirmed Date'])
        throw Error('Approval required; this request must not already be confirmed.');
    reportBaseUrl_();
    ttlDays_();
    if (!Array.isArray(deliverables) || !deliverables.length)
        throw Error('Deliverables are required.');
    const items = [];
    deliverables.forEach(d => { const quantity = integer_(d.quantity ?? 1, 1, 100); if (!text_(d.type, 100) || !text_(d.platform, 100))
        throw Error('Content type and platform are required.'); const due = date_(d.dueDate); if (!due)
        throw Error('A due date is required for every deliverable.'); for (let i = 0; i < quantity; i++)
        items.push({ type: text_(d.type, 100), platform: text_(d.platform, 100), brief: text_(d.brief), due }); });
    if (items.length > 100)
        throw Error('Maximum 100 deliverables per collaboration.');
    const ids = items.map(d => { const child = nextId_('Deliverables'); addRecord_('Deliverables', { 'Deliverable ID': child, 'Collaboration ID': id, 'Creator ID': f.data['Creator ID'], Platform: d.platform, 'Content Type': d.type, 'Content Brief': d.brief, Quantity: 1, 'Due Date': d.due, Status: 'Not Started', 'Verification Status': 'Not Submitted' }); return child; });
    updateRecord_(f.sheet, f.row, { 'Confirmed Date': new Date(), 'Collaboration Status': 'Confirmed', 'Reporting Status': 'Awaiting Content', 'Report Due Date': new Date(Math.max(...items.map(d => d.due.getTime()))) });
    const access = issueReporting_({ sheet: f.sheet, row: f.row, data: record_(f.sheet, f.row) }, user);
    log_('Collaboration', id, 'Confirmed', '', '', ids.length + ' deliverables', user);
    return { ...access, deliverableIds: ids };
}
function revokeReportingLink(id, user, expected) { const f = collaboration_(id, user); expect_(f.data, expected); updateRecord_(f.sheet, f.row, { 'Reporting Token Reference': '', 'Creator Reporting Link': '', 'Reporting Access Revoked At': new Date() }); log_('Collaboration', id, 'Reporting link revoked', '', '', 'Revoked', user); return { collaborationId: id, revoked: true }; }
function renewReportingLink(id, user, expected) { const f = collaboration_(id, user); expect_(f.data, expected); if (!f.data['Confirmed Date'] || ['Cancelled', 'Rejected'].includes(f.data['Collaboration Status']))
    throw Error('Only a confirmed collaboration can receive a reporting link.'); return issueReporting_(f, user); }
function reportingAccess_(token) { if (!/^[a-f0-9]{64}$/i.test(String(token || '')))
    throw Error('Invalid reporting credential.'); const f = requireRecord_('Collaborations', 'Reporting Token Reference', hashToken_(token)), expiry = new Date(f.data['Reporting Access Expires']).getTime(); if (f.data['Reporting Access Revoked At'] || !Number.isFinite(expiry) || expiry <= Date.now() || ['Cancelled', 'Rejected'].includes(f.data['Collaboration Status']) || !f.data['Confirmed Date'])
    throw Error('Reporting link expired, revoked or unavailable.'); return f; }
function creatorFacing_(r) { const keys = ['Deliverable ID', 'Platform', 'Content Type', 'Content Brief', 'Quantity', 'Due Date', 'Published Date', 'Status', 'Verification Status', 'Revision Notes', 'Content URL', 'Views', 'Likes', 'Comments', 'Shares', 'Saves', 'Screenshot / Evidence URL', 'Organic Repost Rights', 'Paid Ad Rights', 'Rights Expiry']; return Object.fromEntries(keys.map(k => [k, r[k] ?? ''])); }
function getCreatorReport(token) { const f = reportingAccess_(token); return { collaborationId: f.data['Collaboration ID'], experience: f.data['Experience / Tour'], reportingStatus: f.data['Reporting Status'], expiresAt: f.data['Reporting Access Expires'], deliverables: rows_('Deliverables').filter(o => o.data['Collaboration ID'] === f.data['Collaboration ID']).map(o => creatorFacing_(o.data)) }; }
function submitCreatorReport(token, data) {
    const parent = reportingAccess_(token), f = requireRecord_('Deliverables', 'Deliverable ID', data.deliverableId);
    if (f.data['Collaboration ID'] !== parent.data['Collaboration ID'])
        throw Error('Deliverable belongs to another collaboration.');
    if (parent.data['Reporting Status'] === 'Verified' || f.data['Verification Status'] === 'Verified')
        throw Error('This deliverable is verified and locked. Ask Marketing to request a revision.');
    if (f.data['Verification Status'] === 'Rejected')
        throw Error('Marketing must request a revision before resubmission.');
    const content = url_(data.contentUrl);
    if (!content)
        throw Error('Published content URL required.');
    updateRecord_(f.sheet, f.row, { 'Content URL': content, Views: metric_(data.views), Likes: metric_(data.likes), Comments: metric_(data.comments), Shares: metric_(data.shares), Saves: metric_(data.saves), 'Screenshot / Evidence URL': url_(data.evidenceUrl), 'Published Date': date_(data.publishedDate), 'Submitted By': 'Creator', 'Submitted At': new Date(), 'Metrics Updated': new Date(), Status: 'Submitted', 'Verification Status': 'Pending Review', 'Verified By': '' });
    refreshReportingStatus_(parent.data['Collaboration ID']);
    log_('Deliverable', data.deliverableId, 'Creator report submitted', 'Verification Status', f.data['Verification Status'], 'Pending Review', 'Creator');
    return creatorFacing_(record_(f.sheet, f.row));
}
function updateDeliverable(id, data, user, expected) { marketing_(user); const f = requireRecord_('Deliverables', 'Deliverable ID', id); collaboration_(f.data['Collaboration ID'], user); const current = f.data['Metrics Updated'] || ''; if (expected === undefined || String(expected) !== String(current))
    throw Error('Pass expectedUpdatedAt using Metrics Updated. Refresh this deliverable.'); const map = { brief: 'Content Brief', dueDate: 'Due Date', organicRights: 'Organic Repost Rights', paidAdRights: 'Paid Ad Rights', rightsExpiry: 'Rights Expiry', notes: 'Notes' }, changes = {}; Object.keys(data).forEach(k => { if (!map[k])
    throw Error('Deliverable field is not editable: ' + k); changes[map[k]] = /Date|Expiry/.test(map[k]) ? date_(data[k]) : text_(data[k]); }); changes['Metrics Updated'] = new Date(); updateRecord_(f.sheet, f.row, changes); log_('Deliverable', id, 'Updated', '', '', Object.keys(changes).join(', '), user); return record_(f.sheet, f.row); }
function verifyDeliverable(id, decision, notes, user, expected) { marketing_(user); choice_(decision, ['Verified', 'Revision Requested', 'Rejected'], 'verification decision'); const f = requireRecord_('Deliverables', 'Deliverable ID', id); collaboration_(f.data['Collaboration ID'], user); if (expected === undefined || String(expected) !== String(f.data['Metrics Updated'] || ''))
    throw Error('Deliverable changed. Refresh before verification.'); if (decision === 'Verified' && (!f.data['Submitted At'] || !f.data['Content URL']))
    throw Error('A submitted content URL is required before verification.'); if (decision !== 'Verified' && !text_(notes))
    throw Error('Explain what the creator needs to change.'); updateRecord_(f.sheet, f.row, { 'Verification Status': decision, 'Revision Notes': text_(notes), 'Verified By': user, Status: decision === 'Verified' ? 'Verified' : 'In Progress', 'Metrics Updated': new Date() }); log_('Deliverable', id, 'Marketing review', 'Verification Status', f.data['Verification Status'], decision, user); refreshReportingStatus_(f.data['Collaboration ID']); return record_(f.sheet, f.row); }
function refreshReportingStatus_(id) { const f = requireRecord_('Collaborations', 'Collaboration ID', id), statuses = rows_('Deliverables').filter(o => o.data['Collaboration ID'] === id).map(o => o.data['Verification Status']); if (!statuses.length)
    return; let reporting = 'Awaiting Content', status = 'Content Pending'; if (statuses.every(s => s === 'Verified')) {
    reporting = 'Verified';
    status = 'Closed';
}
else if (statuses.includes('Revision Requested'))
    reporting = 'Revision Requested';
else if (statuses.every(s => ['Verified', 'Pending Review'].includes(s)))
    reporting = 'Submitted';
else if (statuses.some(s => ['Verified', 'Pending Review'].includes(s)))
    reporting = 'Partially Submitted'; updateRecord_(f.sheet, f.row, { 'Reporting Status': reporting, 'Collaboration Status': status }); }
function page_(records, request) { const limit = integer_(request.limit || 50, 1, 200), offset = integer_(request.offset || 0, 0, 1000000); return { records: records.slice(offset, offset + limit), total: records.length, nextOffset: offset + limit < records.length ? offset + limit : null }; }
function getHistory_(type, id, user) { const allowed = { 'Creator': 'Creators', 'Collaboration': 'Collaborations', 'Deliverable': 'Deliverables', 'Assessment': 'Eligibility Assessments' }; if (!allowed[type])
    throw Error('Unknown history type.'); if (type === 'Collaboration')
    collaboration_(id, user);
else if (type === 'Deliverable')
    collaboration_(requireRecord_('Deliverables', 'Deliverable ID', id).data['Collaboration ID'], user);
else if (!rights_(user).marketing)
    throw Error('Marketing permission required for this history.'); const keys = ['Log ID', 'Timestamp', 'Record Type', 'Record ID', 'Action', 'Field Changed', 'Previous Value', 'New Value', 'Changed By']; return rows_('Activity Log').filter(o => o.data['Record Type'] === type && o.data['Record ID'] === id && (!UGC.financeFields.includes(o.data['Field Changed']) || rights_(user).finance)).map(o => Object.fromEntries(keys.map(k => [k, o.data[k] || '']))); }
function getCollaboration_(id, user) { const f = collaboration_(id, user), assessment = f.data['Assessment ID'] ? requireRecord_('Eligibility Assessments', 'Assessment ID', f.data['Assessment ID']).data : null; return { collaboration: staffRecord_(f.data, user), creator: requireRecord_('Creators', 'Creator ID', f.data['Creator ID']).data, assessment, deliverables: rows_('Deliverables').filter(o => o.data['Collaboration ID'] === id).map(o => o.data), history: getHistory_('Collaboration', id, user) }; }
function getOverview_(user) { const collaborations = rows_('Collaborations').map(o => o.data).filter(r => visibleCollaboration_(r, user)), ids = new Set(collaborations.map(r => r['Collaboration ID'])), deliverables = rows_('Deliverables').map(o => o.data).filter(r => ids.has(r['Collaboration ID'])), today = Utilities.formatDate(new Date(), UGC.timezone, 'yyyy-MM-dd'), verified = deliverables.filter(r => r['Verification Status'] === 'Verified'); const out = { creators: rows_('Creators').length, collaborations: collaborations.length, pendingApprovals: collaborations.filter(r => r['Approval Status'] === 'Pending').length, submitted: deliverables.filter(r => r['Verification Status'] === 'Pending Review').length, verified: verified.length, deliverables: deliverables.length, overdue: deliverables.filter(r => r['Verification Status'] !== 'Verified' && r['Due Date'] && day_(r['Due Date']) < today).length, reportedViews: deliverables.reduce((n, r) => n + number_(r.Views), 0), reportedEngagements: deliverables.reduce((n, r) => n + number_(r['Total Engagements']), 0), completionRate: deliverables.length ? verified.length / deliverables.length : 0 }; if (rights_(user).finance)
    out.financials = { discounts: collaborations.reduce((n, r) => n + number_(r['Discount Amount (THB)']), 0), directCosts: collaborations.reduce((n, r) => n + number_(r['Direct Cost (THB)']), 0) }; return out; }
function stable_(v) { if (Array.isArray(v))
    return '[' + v.map(stable_).join(',') + ']'; if (v && typeof v === 'object')
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable_(v[k])).join(',') + '}'; return JSON.stringify(v); }
function once_(request, actor, fn) {
    return withLock_(() => {
        const id = text_(request.requestId, 128);
        if (!/^[a-zA-Z0-9_-]{16,128}$/.test(id))
            throw Error('A unique requestId of at least 16 characters is required.');
        const safe = { ...request };
        delete safe.apiKey;
        delete safe.userEmail;
        const fingerprint = hashToken_(stable_({ actor, request: safe })), existing = rows_('Activity Log').filter(o => o.data['Request ID'] === id);
        if (existing.length) {
            const r = existing[0].data;
            if (r['Request Fingerprint'] !== fingerprint)
                throw Error('requestId was already used for another operation.');
            if (r['Request State'] === 'Succeeded')
                return JSON.parse(r['Result JSON']);
            throw Error('This request is pending or needs review. Do not retry with a new requestId; inspect Activity Log.');
        }
        const row = log_('API Request', id, request.action, '', '', 'Started', actor, { 'Request ID': id, 'Request State': 'Started', 'Request Fingerprint': fingerprint });
        const s = sheet_('Activity Log');
        try {
            const result = fn();
            SpreadsheetApp.flush();
            const encoded = JSON.stringify(result);
            if (encoded.length > 40000)
                throw Error('Result is too large to record safely; inspect the created records.');
            updateRecord_(s, row, { 'Request State': 'Succeeded', 'Result JSON': encoded });
            return result;
        }
        catch (e) {
            try {
                updateRecord_(s, row, { 'Request State': 'Needs Review', 'Request Error': String(e.message || e).slice(0, 4000) });
            }
            catch (_) { }
            throw e;
        }
    });
}
function authenticateAPI_(request) { const secret = prop_('UGC_API_SECRET'); if (secret.length < 32)
    throw Error('API security configuration missing'); if (request.apiKey !== secret)
    throw Error('Unauthorized API request'); return authorize_(request.userEmail, false); }
function dispatch_(r, user) {
    const d = r.data || {};
    switch (r.action) {
        case 'getCapabilities': return { version: '4.0', readActions: ['getCapabilities', 'getOverview', 'getCreators', 'getCreator', 'getCollaborations', 'getCollaboration', 'getDeliverables', 'getAssessments', 'getHistory', 'getGuidelines', 'getSettings', 'calculateEligibility'], writeActions: UGC.writes.concat(['setCollaborationProject','setDeliverableContent']), integrationVersion: 'ugc-integration-1', formulaFields: UGC.formulaFields, permissions: rights_(user) };
        case 'getOverview': return getOverview_(user);
        case 'getCreators': return page_(rows_('Creators').map(o => o.data), r);
        case 'getCreator': {
            const creator = requireRecord_('Creators', 'Creator ID', r.creatorId).data;
            return { creator, collaborations: rows_('Collaborations').map(o => o.data).filter(c => c['Creator ID'] === r.creatorId && visibleCollaboration_(c, user)).map(c => staffRecord_(c, user)), assessments: rights_(user).marketing ? rows_('Eligibility Assessments').filter(o => o.data['Creator ID'] === r.creatorId).map(o => o.data) : [] };
        }
        case 'getCollaborations': return page_(rows_('Collaborations').map(o => o.data).filter(c => visibleCollaboration_(c, user)).map(c => staffRecord_(c, user)), r);
        case 'getCollaboration': return getCollaboration_(r.collaborationId, user);
        case 'getDeliverables':
            collaboration_(r.collaborationId, user);
            return page_(rows_('Deliverables').filter(o => o.data['Collaboration ID'] === r.collaborationId).map(o => o.data), r);
        case 'getAssessments': {
            const own = rows_('Collaborations').map(o => o.data).filter(c => visibleCollaboration_(c, user)).map(c => c['Assessment ID']);
            return page_(rows_('Eligibility Assessments').map(o => o.data).filter(a => (!r.creatorId || a['Creator ID'] === r.creatorId) && (rights_(user).marketing || a.Reviewer === user || own.includes(a['Assessment ID']))), r);
        }
        case 'getHistory': return page_(getHistory_(r.recordType, r.recordId, user), r);
        case 'getGuidelines': return { records: guidelines_() };
        case 'getSettings': return { settings: settings_(), guidelines: guidelines_(), reportTtlDays: ttlDays_() };
        case 'calculateEligibility': return calculateEligibility(d);
        case 'setCollaborationProject': return once_(r,user,()=>setCollaborationProject(r.collaborationId,r.projectId,user,r.expectedUpdatedAt));
        case 'setDeliverableContent': throw Error('Use the coordinated Marketing relationship writer.');
        case 'createRelationshipTicket': return createRelationshipTicket_(r,user);
        case 'createCreator': return createCreator(d, user);
        case 'updateCreator': return updateCreator(r.creatorId, d, user, r.expectedUpdatedAt);
        case 'saveAssessment': return saveAssessment(d, user);
        case 'createCollaboration': return createCollaboration(d, user);
        case 'updateCollaboration': return updateCollaboration(r.collaborationId, d, user, r.expectedUpdatedAt);
        case 'rejectCollaboration': return rejectCollaboration(r.collaborationId, r.reason, user, r.expectedUpdatedAt);
        case 'resubmitCollaboration': return resubmitCollaboration(r.collaborationId, user, r.expectedUpdatedAt);
        case 'reviewSponsorship': return reviewSponsorship(r.collaborationId, user, r.expectedUpdatedAt);
        case 'approveCollaboration': return approveCollaboration(r.collaborationId, r.discount, user, r.expectedUpdatedAt);
        case 'confirmCollaboration': return confirmCollaboration(r.collaborationId, r.deliverables, user, r.expectedUpdatedAt);
        case 'updateDeliverable': return updateDeliverable(r.deliverableId, d, user, r.expectedUpdatedAt);
        case 'verifyDeliverable': return verifyDeliverable(r.deliverableId, r.decision, r.notes, user, r.expectedUpdatedAt);
        case 'revokeReportingLink': return revokeReportingLink(r.collaborationId, user, r.expectedUpdatedAt);
        case 'renewReportingLink': return renewReportingLink(r.collaborationId, user, r.expectedUpdatedAt);
        default: throw Error('Unknown API action.');
    }
}
function apiResponse_(success, data, error) { return ContentService.createTextOutput(JSON.stringify({ success, data: data === undefined ? null : data, error: error || null, apiVersion: '4.0' })).setMimeType(ContentService.MimeType.JSON); }
function doPost(e) { try {
    UGC_CACHE_ = { sheets: {}, headers: {}, rows: {} };
    if (!e?.postData?.contents || e.postData.contents.length > 100000)
        throw Error('Missing or oversized request body.');
    const r = JSON.parse(e.postData.contents);
    if (r.action === 'getCreatorReport')
        return apiResponse_(true, getCreatorReport(r.reportingToken));
    if (r.action === 'submitCreatorReport') {
        reportingAccess_(r.reportingToken);
        return apiResponse_(true, once_(r, 'Creator:' + hashToken_(r.reportingToken || ''), () => submitCreatorReport(r.reportingToken, r.data || {})));
    }
    const user = authenticateAPI_(r);
    return apiResponse_(true, UGC.writes.includes(r.action) ? once_(r, user, () => dispatch_(r, user)) : dispatch_(r, user));
}
catch (e) {
    return apiResponse_(false, null, String(e.message || e));
} }
function previewUGCUpgrade() { const report = { version: '4.0', spreadsheetId: UGC.spreadsheetId, timezone: db_().getSpreadsheetTimeZone(), secretConfigured: prop_('UGC_API_SECRET').length >= 32, staffCount: emails_('UGC_STAFF_EMAILS').length, marketingCount: emails_('UGC_MARKETING_EMAILS').length, approverCount: emails_('UGC_APPROVER_EMAILS').length, reportBaseConfigured: !!prop_('UGC_REPORT_BASE_URL'), missingHeaders: {}, duplicateIds: {}, existingReportingLinksNeedingRenewal: 0 }; UGC.sheets.forEach(name => { const s = sheet_(name), h = headers_(s); report.missingHeaders[name] = (UGC.extraHeaders[name] || []).filter(k => !h.includes(k)); if (UGC.idFields[name]) {
    const seen = new Set(), duplicates = [];
    rows_(name).forEach(o => { const id = o.data[UGC.idFields[name]]; if (seen.has(id))
        duplicates.push(id); seen.add(id); });
    report.duplicateIds[name] = duplicates;
} }); report.existingReportingLinksNeedingRenewal = rows_('Collaborations').filter(o => o.data['Reporting Token Reference'] && !o.data['Reporting Access Expires']).length; Logger.log(JSON.stringify(report, null, 2)); return report; }
function setupUGCv4() { return withLock_(() => { const before = previewUGCUpgrade(); if (Object.values(before.duplicateIds).some(v => v.length))
    throw Error('Resolve duplicate IDs before setup.'); UGC.sheets.forEach(sheet_); Object.keys(UGC.extraHeaders).forEach(name => { const s = sheet_(name), h = headers_(s), missing = UGC.extraHeaders[name].filter(k => !h.includes(k)); if (!missing.length)
    return; const needed = h.length + missing.length; if (needed > s.getMaxColumns())
    s.insertColumnsAfter(s.getMaxColumns(), needed - s.getMaxColumns()); s.getRange(1, h.length + 1, 1, missing.length).setValues([missing]).setBackground('#c42d33').setFontColor('#ffffff'); delete UGC_CACHE_.headers[name]; delete UGC_CACHE_.rows[name]; }); db_().setSpreadsheetTimeZone(UGC.timezone); if (!prop_('UGC_REPORT_TTL_DAYS'))
    PropertiesService.getScriptProperties().setProperty('UGC_REPORT_TTL_DAYS', '90'); const triggers = ScriptApp.getProjectTriggers(); triggers.filter(t => t.getHandlerFunction() === 'handleUGCEdit').forEach(t => ScriptApp.deleteTrigger(t)); ScriptApp.newTrigger('handleUGCEdit').forSpreadsheet(db_()).onEdit().create(); return previewUGCUpgrade(); }); }
function handleUGCEdit(e) { if (!e?.range)
    return; const s = e.range.getSheet(), name = s.getName(); if (!UGC.idFields[name] || name === 'Activity Log')
    return; withLock_(() => { for (let row = Math.max(2, e.range.getRow()); row <= e.range.getLastRow(); row++) {
    if (!get_(s, row, UGC.requiredFields[name]))
        continue;
    if (!get_(s, row, UGC.idFields[name]))
        set_(s, row, UGC.idFields[name], nextId_(name));
    const h = headers_(s);
    if (h.includes('Created At') && !get_(s, row, 'Created At'))
        set_(s, row, 'Created At', new Date());
    if (h.includes('Updated At'))
        set_(s, row, 'Updated At', new Date());
    if (name === 'Eligibility Assessments') {
        if (!get_(s, row, 'Assessment Date'))
            set_(s, row, 'Assessment Date', new Date());
        if (!get_(s, row, 'Reviewer'))
            set_(s, row, 'Reviewer', actor_());
    }
    if (name === 'Creators' && headers_(s).slice(e.range.getColumn() - 1, e.range.getLastColumn()).some(k => /Followers|Subscribers|Primary Platform/.test(k)))
        syncCreator_(s, row);
} }); }
// Compatibility names for installation menus; neither resets IDs nor counters.
function setupUGCv3() { return setupUGCv4(); }
function testUGCv3() { return previewUGCUpgrade(); }
function repairMissingUGCIds() { if (Session.getActiveUser().getEmail().toLowerCase() !== UGC.owner)
    throw Error('Run ID repair as Bass.'); return withLock_(() => { const result = {}; ['Creators', 'Collaborations', 'Deliverables', 'Eligibility Assessments'].forEach(name => { const s = sheet_(name), h = headers_(s), values = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, h.length).getValues() : []; let count = 0; values.forEach((v, i) => { if (v[h.indexOf(UGC.requiredFields[name])] && !v[h.indexOf(UGC.idFields[name])]) {
    set_(s, i + 2, UGC.idFields[name], nextId_(name));
    count++;
} }); result[name] = count; }); return result; }); }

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
    throw Error('This legacy primitive is disabled. Use the coordinated Marketing writer.');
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

/** Add only after reviewing the matching Marketing writer and shared secret. */
function createRelationshipTicket_(r,user){
 marketing_(user);
 var d=requireRecord_('Deliverables','Deliverable ID',r.deliverableId).data;
 collaboration_(d['Collaboration ID'],user);
 if(Number(d.Quantity||1)!==1)throw Error('Review a quantity split first.');
 var secret=prop_('UGC_RELATIONSHIP_SECRET');if(secret.length<32)throw Error('Relationship signing is not configured.');
 var request={requestId:text_(r.requestId,100),actor:user,intent:r.intent,contentId:text_(r.contentId,100),deliverableId:text_(r.deliverableId,100),creatorId:String(d['Creator ID']),collaborationId:String(d['Collaboration ID']),expectedContentDeliverable:String(r.expectedContentDeliverable||''),expectedDeliverableContent:String(r.expectedDeliverableContent||''),expectedCreatorIds:String(r.expectedCreatorIds||'')};
 if(!/^[A-Za-z0-9_-]{16,100}$/.test(request.requestId)||!['link','unlink'].includes(request.intent)||!request.contentId)throw Error('Invalid relationship request.');
 var payload={request:request,expires:Date.now()+120000};
 return {payload:payload,signature:Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(stable_(payload),secret))};
}

// Authentication is established by the website route; preserve original staff/approval checks.
authenticateAPI_=request=>authorize_(request.userEmail,false);
book.recompute();
const result=doPost({postData:{contents:JSON.stringify(body)}});
if(!result.success)throw Error(result.error||'UGC database did not confirm the request');
book.recompute();
return result.data;
}
