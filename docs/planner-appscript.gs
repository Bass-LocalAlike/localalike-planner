var PLANNER_SPREADSHEET_ID = '1iKA8pPrWGJGWvCdAGvtRuj8myyYHkhJI05n4sbSZbpE';
var PLANNER_SHEET_NAME = 'Planner';
var PLANNER_HEADER_ROW = 1;

var PLANNER_FIELD_HEADERS = {
  date: 'Publish Date',
  mark: 'Mark',
  status: 'Prior/Status',
  project: 'Project',
  platform: 'Platform',
  type: 'Content Type',
  topic: 'Topic / Campaign',
  words: 'Words on Images/Videos',
  briefLink: 'Brief or Raw Assets Link',
  caption: 'Caption',
  norteStatus: 'Norté Status',
  bilingualReview: 'Bilingual Review',
  callToAction: 'Call to Action',
  finalUrl: 'Final URL',
  noAds: 'No Ads',
  facebookPostLink: 'FB Post',
  instagramPostLink: 'IG Post',
  assignedBy: 'Assigned by',
  note: 'Note'
};

/** Run once only if PLANNER_WRITE_SECRET does not already exist. */
function setupPlannerApi() {
  var properties = PropertiesService.getScriptProperties();
  if (properties.getProperty('PLANNER_WRITE_SECRET')) {
    throw new Error('PLANNER_WRITE_SECRET already exists. It was not replaced.');
  }
  var secret = Utilities.getUuid() + Utilities.getUuid();
  properties.setProperty('PLANNER_WRITE_SECRET', secret);
  console.log('PLANNER_WRITE_SECRET=' + secret);
}

function doGet() {
  return plannerJson_({
    ok: true,
    service: 'planner',
    message: 'Use POST with action read or write.'
  });
}

function doPost(e) {
  try {
    var body = JSON.parse(
      e && e.postData && e.postData.contents ? e.postData.contents : '{}'
    );
    authorizePlannerRequest_(body.secret);

    if (body.action === 'read') return plannerJson_(readPlanner_());
    if (body.action === 'write') return plannerJson_(writePlanner_(body));
    throw new Error('Unsupported planner action');
  } catch (error) {
    return plannerJson_({ ok: false, error: error.message });
  }
}

function readPlanner_() {
  var sheet = plannerSheet_();
  var headers = plannerHeaders_(sheet);
  validatePlannerHeaders_(headers);
  var lastRow = sheet.getLastRow();
  var rows = [];

  if (lastRow > PLANNER_HEADER_ROW) {
    rows = sheet
      .getRange(
        PLANNER_HEADER_ROW + 1,
        1,
        lastRow - PLANNER_HEADER_ROW,
        headers.length
      )
      .getDisplayValues()
      .map(function(values, index) {
        return { row: PLANNER_HEADER_ROW + index + 1, values: values };
      })
      .filter(function(item) {
        return item.values.some(function(value) {
          return String(value || '').trim() !== '';
        });
      });
  }

  return {
    ok: true,
    sheet: PLANNER_SHEET_NAME,
    headerRow: PLANNER_HEADER_ROW,
    headers: headers,
    rows: rows
  };
}

function writePlanner_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var sheet = plannerSheet_();
    var headers = plannerHeaders_(sheet);
    validatePlannerHeaders_(headers);

    var rowNumber = Number(body.row);
    var lastRow = sheet.getLastRow();
    var nextRow = lastRow + 1;
    var isExistingRow = Number.isInteger(rowNumber) &&
      rowNumber > PLANNER_HEADER_ROW && rowNumber <= lastRow;
    var isNewRow = Number.isInteger(rowNumber) && rowNumber === nextRow;

    if ((!isExistingRow && !isNewRow) || rowNumber > sheet.getMaxRows()) {
      throw new Error(
        'Invalid planner row: ' + rowNumber +
        '. Existing rows end at ' + lastRow +
        '; the only new row allowed is ' + nextRow + '.'
      );
    }

    var changes = body.changes || {};
    var fields = Object.keys(changes);
    if (!fields.length) throw new Error('No editable planner fields were supplied');

    var headerColumns = {};
    headers.forEach(function(header, index) {
      headerColumns[normalizeHeader_(header)] = index + 1;
    });

    fields.forEach(function(field) {
      var expectedHeader = PLANNER_FIELD_HEADERS[field];
      if (!expectedHeader) throw new Error('Planner field is not editable: ' + field);
      var columnNumber = headerColumns[normalizeHeader_(expectedHeader)];
      if (!columnNumber) throw new Error('Planner column not found: ' + expectedHeader);

      var value = changes[field];
      if (field === 'date') value = plannerDate_(value);
      else if (value === null || value === undefined) value = '';
      else value = String(value);

      sheet.getRange(rowNumber, columnNumber).setValue(value);
    });

    SpreadsheetApp.flush();
    var values = sheet
      .getRange(rowNumber, 1, 1, headers.length)
      .getDisplayValues()[0];

    return {
      ok: true,
      sheet: PLANNER_SHEET_NAME,
      headerRow: PLANNER_HEADER_ROW,
      headers: headers,
      row: rowNumber,
      updated: fields.length,
      created: isNewRow,
      values: values
    };
  } finally {
    lock.releaseLock();
  }
}

function plannerDate_(value) {
  var text = String(value || '').trim();
  if (!text) return '';
  var match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return text;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
}

function plannerSheet_() {
  var sheet = SpreadsheetApp
    .openById(PLANNER_SPREADSHEET_ID)
    .getSheetByName(PLANNER_SHEET_NAME);
  if (!sheet) throw new Error('Planner tab not found');
  return sheet;
}

function plannerHeaders_(sheet) {
  return sheet
    .getRange(PLANNER_HEADER_ROW, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0]
    .map(function(header) { return String(header || '').trim(); });
}

function validatePlannerHeaders_(headers) {
  Object.keys(PLANNER_FIELD_HEADERS).forEach(function(field) {
    var required = normalizeHeader_(PLANNER_FIELD_HEADERS[field]);
    var found = headers.some(function(header) {
      return normalizeHeader_(header) === required;
    });
    if (!found) throw new Error('Required Planner column is missing: ' + PLANNER_FIELD_HEADERS[field]);
  });
}

function normalizeHeader_(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function authorizePlannerRequest_(receivedSecret) {
  var expectedSecret = PropertiesService
    .getScriptProperties()
    .getProperty('PLANNER_WRITE_SECRET');
  if (!expectedSecret || String(receivedSecret || '') !== expectedSecret) {
    throw new Error('Unauthorized');
  }
}

function plannerJson_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
