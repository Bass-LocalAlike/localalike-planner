var SALES_SPREADSHEET_ID = '1o5JHu8n7PhCX0CFVvmFqIi69RlQ8cKtAlI2QS9pMx84';

var RECORD_TAB_CONFIG = {
  'Pipeline Tour': {
    sourceSheet: 'Pipeline Tour',
    headerMarkers: ['Client', 'Status'],
    identityHeaders: ['Project / Inquiry', 'Client'],
    editableHeaders: [
      'Project / Inquiry', 'Client', "Customer's Type", 'Segment',
      'Status', 'Prioritize', 'Requirement', 'Travel Date',
      'Follow up date', 'No. of Travellers', 'Project Value',
      'Itin: Brief', 'Project Owner', 'Itin: Proceed by', 'Itin: Status',
      'Itin: Deadline', "Itin: OP's Link", 'Itin: Final Link', 'Price Brief'
    ],
    formulaHeaders: ['Project Value (excl VAT)', 'VAT']
  },
  'Winning Tour': {
    sourceSheet: 'Winning Tour',
    headerMarkers: ['No.', 'Project', 'Client'],
    identityHeaders: ['Project', 'Client'],
    editableHeaders: [
      'Project', 'Client', "Customer's Type", 'Segment',
      'Funding', 'Contract Status', 'Booking Ref', 'Tour Folder Link',
      'Booking Date', 'Travel Date', 'Year', 'No. of Travellers',
      'Payment 1', 'Payment 2', 'Payment 3', 'Payment 4',
      'Project Value', 'Deposit 5% (Incld VAT)',
      'Cost', 'Working Period',
      'Working Length'
    ],
    formulaHeaders: [
      'No.', 'Quarter (by Booking)', 'Quarter', 'Project Value (excl VAT)',
      'VAT', '1% or 3% WHT', 'AMT after WHT 3%',
      'Project Value (excld VAT/WHT)', 'Profit', 'Profit Margin %'
    ]
  },
  'Itinerary': {
    sourceSheet: 'Pipeline Tour',
    headerMarkers: ['Client', 'Status', 'Itin: Status'],
    identityHeaders: ['Project / Inquiry', 'Client'],
    requiredHeader: 'Itin: Status',
    editableHeaders: [
      'Itin: Brief', 'Project Owner', 'Itin: Proceed by', 'Itin: Status', 'Itin: Deadline',
      "Itin: OP's Link", 'Itin: Final Link', 'Price Brief'
    ]
  }
};

var MONTHLY_TARGET_SHEET = 'M: Target';
var YEARLY_TARGET_SHEET = 'Y: Target';
var MONTHLY_HEADER_ROW = 3;
var MONTHLY_DATA_START_ROW = 4;

var MONTHLY_FIELDS = {
  year: 1,
  month: 2,
  'weeklyMinimumTarget.week1': 3,
  'weeklyMinimumTarget.week2': 4,
  'weeklyMinimumTarget.week3': 5,
  'weeklyMinimumTarget.week4': 6,
  'pipelineTour.week1': 8,
  'pipelineTour.week2': 9,
  'pipelineTour.week3': 10,
  'pipelineTour.week4': 11,
  'winningByInvoiceDate.week1': 13,
  'winningByInvoiceDate.week2': 14,
  'winningByInvoiceDate.week3': 15,
  'winningByInvoiceDate.week4': 16,
  'winningByConfirmation.week1': 18,
  'winningByConfirmation.week2': 19,
  'winningByConfirmation.week3': 20,
  'winningByConfirmation.week4': 21
};

/** Run once only if SALES_API_SECRET has not already been created. */
function setupSalesApi() {
  var properties = PropertiesService.getScriptProperties();
  if (properties.getProperty('SALES_API_SECRET')) {
    throw new Error('SALES_API_SECRET already exists. It was not replaced.');
  }
  var secret = Utilities.getUuid() + Utilities.getUuid();
  properties.setProperty('SALES_API_SECRET', secret);
  console.log('SALES_API_SECRET=' + secret);
}

function doGet(e) {
  try {
    authorizeSalesRequest_(e);
    var action = String(e && e.parameter ? e.parameter.action || '' : '');
    if (action === 'getMoveToWinningPreview') {
      return salesJson_(getMoveToWinningPreview_({ pipelineRow: e.parameter.pipelineRow }));
    }
    var sheetName = requestedSheet_(e && e.parameter ? e.parameter.sheet : '');
    var response;
    if (Object.prototype.hasOwnProperty.call(RECORD_TAB_CONFIG, sheetName)) {
      response = readRecordSheet_(sheetName);
    } else if (sheetName === MONTHLY_TARGET_SHEET) {
      response = readMonthlyTarget_();
    } else if (sheetName === YEARLY_TARGET_SHEET) {
      response = readYearlyTarget_();
    } else {
      throw new Error('Unsupported sales tab: ' + sheetName);
    }
    response.ok = true;
    return salesJson_(response);
  } catch (error) {
    return salesJson_({ ok: false, error: error.message });
  }
}

function doPost(e) {
  try {
    authorizeSalesRequest_(e);
    var body = JSON.parse(e && e.postData && e.postData.contents ? e.postData.contents : '{}');
    var sheetName = requestedSheet_(body.sheet || (e && e.parameter ? e.parameter.sheet : ''));
    if (body.action === 'getMoveToWinningPreview') return salesJson_(getMoveToWinningPreview_(body));
    if (body.action === 'moveToWinning') return salesJson_(moveToWinning_(body));
    if (Object.prototype.hasOwnProperty.call(RECORD_TAB_CONFIG, sheetName)) {
      return salesJson_(updateRecordSheet_(sheetName, body));
    }
    if (sheetName === MONTHLY_TARGET_SHEET) return salesJson_(updateMonthlyTarget_(body));
    if (sheetName === YEARLY_TARGET_SHEET) return salesJson_(updateYearlyTarget_(body));
    throw new Error('Unsupported sales tab: ' + sheetName);
  } catch (error) {
    return salesJson_({ ok: false, error: error.message });
  }
}

function requestedSheet_(value) {
  var name = String(value || 'Pipeline Tour').trim();
  var supported = Object.prototype.hasOwnProperty.call(RECORD_TAB_CONFIG, name) ||
    name === MONTHLY_TARGET_SHEET || name === YEARLY_TARGET_SHEET;
  if (!supported) throw new Error('Unsupported sales tab: ' + name);
  return name;
}

function readRecordSheet_(sheetName) {
  var config = RECORD_TAB_CONFIG[sheetName];
  var sheet = getSheet_(config.sourceSheet || sheetName);
  var headerRow = findHeaderRow_(sheet, config.headerMarkers);
  var lastRow = sheet.getLastRow();
  var lastColumn = sheet.getLastColumn();
  var headers = normalizedHeaders_(sheet, headerRow);
  var rows = [];
  if (lastRow > headerRow) {
    rows = sheet.getRange(headerRow + 1, 1, lastRow - headerRow, lastColumn)
      .getDisplayValues()
      .map(function(values, index) {
        return { row: headerRow + index + 1, values: rowObject_(headers, values) };
      })
      .filter(function(item) {
        var hasIdentity = config.identityHeaders.some(function(header) {
          return String(item.values[header] || '').trim() !== '';
        });
        var hasRequiredValue = !config.requiredHeader ||
          String(item.values[config.requiredHeader] || '').trim() !== '';
        return hasIdentity && hasRequiredValue;
      });
  }
  return {
    sheet: sheetName,
    kind: 'records',
    headerRow: headerRow,
    headers: headers.filter(Boolean),
    editableHeaders: config.editableHeaders,
    options: recordOptions_(sheet, headerRow, headers, config.editableHeaders),
    emails: recordEmails_(sheet, headerRow),
    rows: rows
  };
}

function updateRecordSheet_(sheetName, body) {
  var config = RECORD_TAB_CONFIG[sheetName];
  var sheet = getSheet_(config.sourceSheet || sheetName);
  var headerRow = findHeaderRow_(sheet, config.headerMarkers);
  var rowNumber = validRow_(body.row, headerRow + 1, Math.max(sheet.getMaxRows(), sheet.getLastRow() + 1));
  var headers = normalizedHeaders_(sheet, headerRow);
  var changes = body.changes || {};
  var changedHeaders = Object.keys(changes);
  if (!changedHeaders.length) throw new Error('No changes supplied');
  var isNewRow = rowNumber > sheet.getLastRow();
  if (isNewRow && rowNumber !== sheet.getLastRow() + 1) throw new Error('New records must use the next row');
  if (isNewRow) copyRecordTemplate_(sheet, headerRow, rowNumber, headers, config.formulaHeaders || []);
  changedHeaders.forEach(function(header) {
    if (config.editableHeaders.indexOf(header) === -1) {
      throw new Error('Field is not editable: ' + header);
    }
    var columnNumber = headers.indexOf(header) + 1;
    if (!columnNumber) throw new Error('Column not found in ' + sheetName + ': ' + header);
    sheet.getRange(rowNumber, columnNumber).setValue(cleanInput_(changes[header]));
  });
  SpreadsheetApp.flush();
  return {
    ok: true,
    sheet: sheetName,
    kind: 'records',
    headerRow: headerRow,
    row: rowNumber,
    item: recordRow_(sheet, headerRow, rowNumber)
  };
}

function recordOptions_(sheet, headerRow, headers, fields) {
  var result = {};
  fields.forEach(function(header) {
    var column = headers.indexOf(header) + 1;
    if (!column) return;
    var values = [];
    var rule = sheet.getRange(headerRow + 1, column).getDataValidation();
    if (rule) {
      var type = String(rule.getCriteriaType());
      var args = rule.getCriteriaValues();
      if (type.indexOf('VALUE_IN_LIST') !== -1 && Array.isArray(args[0])) values = args[0];
      if (type.indexOf('VALUE_IN_RANGE') !== -1 && args[0] && args[0].getDisplayValues) {
        values = args[0].getDisplayValues().reduce(function(all, row) { return all.concat(row); }, []);
      }
    }
    if (!values.length && sheet.getLastRow() > headerRow) {
      values = sheet.getRange(headerRow + 1, column, sheet.getLastRow() - headerRow, 1).getDisplayValues().map(function(row) { return row[0]; });
    }
    result[header] = uniqueStrings_(values);
  });
  return result;
}

function recordEmails_(sheet, headerRow) {
  if (sheet.getLastRow() <= headerRow) return [];
  var values = sheet.getRange(headerRow + 1, 1, sheet.getLastRow() - headerRow, sheet.getLastColumn()).getDisplayValues();
  var emails = [];
  values.forEach(function(row) { row.forEach(function(value) {
    String(value || '').split(/[\s,;]+/).forEach(function(part) { if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part)) emails.push(part.toLowerCase()); });
  }); });
  return uniqueStrings_(emails);
}

function uniqueStrings_(values) {
  var seen = {};
  return values.map(function(value) { return String(value || '').trim(); }).filter(function(value) {
    var key = value.toLowerCase();
    if (!value || seen[key]) return false;
    seen[key] = true;
    return true;
  });
}

function copyRecordTemplate_(sheet, headerRow, rowNumber, headers, formulaHeaders) {
  var sourceRow = Math.max(headerRow + 1, rowNumber - 1);
  if (rowNumber > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), rowNumber - sheet.getMaxRows());
  sheet.getRange(sourceRow, 1, 1, sheet.getLastColumn()).copyTo(
    sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()),
    SpreadsheetApp.CopyPasteType.PASTE_FORMAT,
    false
  );
  sheet.getRange(sourceRow, 1, 1, sheet.getLastColumn()).copyTo(
    sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()),
    SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION,
    false
  );
  formulaHeaders.forEach(function(header) {
    var column = headers.indexOf(header) + 1;
    if (!column) return;
    var source = sheet.getRange(sourceRow, column);
    var target = sheet.getRange(rowNumber, column);
    if (source.getFormula()) source.copyTo(target, SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
  });
}

function getMoveToWinningPreview_(body) {
  var pipeline = getSheet_('Pipeline Tour');
  var headerRow = findHeaderRow_(pipeline, RECORD_TAB_CONFIG['Pipeline Tour'].headerMarkers);
  var rowNumber = validRow_(body.pipelineRow || body.row, headerRow + 1, pipeline.getLastRow());
  var item = recordRow_(pipeline, headerRow, rowNumber);
  var values = item.values;
  return { ok: true, row: rowNumber, values: moveValues_(values, body), options: moveOptions_() };
}

function moveToWinning_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var pipeline = getSheet_('Pipeline Tour');
    var winning = getSheet_('Winning Tour');
    var pipelineHeaderRow = findHeaderRow_(pipeline, RECORD_TAB_CONFIG['Pipeline Tour'].headerMarkers);
    var winningHeaderRow = findHeaderRow_(winning, RECORD_TAB_CONFIG['Winning Tour'].headerMarkers);
    var sourceRow = validRow_(body.pipelineRow || body.row, pipelineHeaderRow + 1, pipeline.getLastRow());
    var source = recordRow_(pipeline, pipelineHeaderRow, sourceRow).values;
    var values = moveValues_(source, body);
    ['Booking Date', 'Travel Date', "Customer's Type", 'Segment', 'Contract Status'].forEach(function(field) {
      if (!String(values[field] || '').trim()) throw new Error(field + ' is required before moving to Winning');
    });
    var winningHeaders = normalizedHeaders_(winning, winningHeaderRow);
    var duplicate = findRecordRow_(winning, winningHeaderRow, winningHeaders, values.Project, values.Client);
    if (duplicate) return { ok: true, duplicate: true, alreadyInWinning: true, row: duplicate };
    var targetRow = winning.getLastRow() + 1;
    copyRecordTemplate_(winning, winningHeaderRow, targetRow, winningHeaders, RECORD_TAB_CONFIG['Winning Tour'].formulaHeaders);
    Object.keys(values).forEach(function(header) {
      var column = winningHeaders.indexOf(header) + 1;
      if (column && RECORD_TAB_CONFIG['Winning Tour'].formulaHeaders.indexOf(header) === -1) winning.getRange(targetRow, column).setValue(cleanInput_(values[header]));
    });
    SpreadsheetApp.flush();
    var created = recordRow_(winning, winningHeaderRow, targetRow);
    if (!created.values.Project && !created.values.Client) throw new Error('Winning row could not be verified');
    pipeline.deleteRow(sourceRow);
    SpreadsheetApp.flush();
    return { ok: true, moved: true, sourceDeleted: true, row: targetRow, item: created };
  } finally {
    lock.releaseLock();
  }
}

function moveValues_(source, body) {
  return {
    Project: source['Project / Inquiry'] || source.Project || '', Client: source.Client || '',
    "Customer's Type": body.customerType || source["Customer's Type"] || '', Segment: body.segment || source.Segment || '',
    'Contract Status': body.contractStatus || source['Contract Status'] || '', 'Booking Date': body.bookingDate || source['Booking Date'] || '',
    'Booking Ref': body.bookingRef || source['Booking Ref'] || '', 'Tour Folder Link': body.tourFolderLink || source['Tour Folder Link'] || '',
    'Travel Date': body.travelDate || source['Travel Date'] || '', 'No. of Travellers': source['No. of Travellers'] || '',
    'Project Value': body.projectValue || source['Project Value'] || '', 'Deposit 5% (Incld VAT)': source['Deposit 5% (Incld VAT)'] || '',
    Cost: body.cost || source.Cost || '', 'Working Period': body.workingPeriod || source['Working Period'] || '',
    'Working Length': body.workingLength || source['Working Length'] || '', 'Payment 1': body.payment1 || '', 'Payment 2': body.payment2 || '',
    'Payment 3': body.payment3 || '', 'Payment 4': body.payment4 || '', 'Final Itinerary Link': source['Itin: Final Link'] || '',
    'Itin Proceed by': source['Itin: Proceed by'] || '', 'Project Owner': source['Project Owner'] || ''
  };
}

function moveOptions_() {
  var winning = getSheet_('Winning Tour');
  var headerRow = findHeaderRow_(winning, RECORD_TAB_CONFIG['Winning Tour'].headerMarkers);
  var headers = normalizedHeaders_(winning, headerRow);
  return recordOptions_(winning, headerRow, headers, ["Customer's Type", 'Segment', 'Contract Status']);
}

function findRecordRow_(sheet, headerRow, headers, project, client) {
  if (sheet.getLastRow() <= headerRow) return 0;
  var rows = sheet.getRange(headerRow + 1, 1, sheet.getLastRow() - headerRow, sheet.getLastColumn()).getDisplayValues();
  var projectColumn = headers.indexOf('Project'), clientColumn = headers.indexOf('Client');
  for (var index = 0; index < rows.length; index++) {
    if (String(rows[index][projectColumn] || '').trim() === String(project || '').trim() && String(rows[index][clientColumn] || '').trim() === String(client || '').trim()) return headerRow + index + 1;
  }
  return 0;
}

function readMonthlyTarget_() {
  var sheet = getSheet_(MONTHLY_TARGET_SHEET);
  assertMonthlyHeaders_(sheet);
  var lastRow = sheet.getLastRow();
  var rows = [];
  if (lastRow >= MONTHLY_DATA_START_ROW) {
    rows = sheet.getRange(MONTHLY_DATA_START_ROW, 1, lastRow - MONTHLY_DATA_START_ROW + 1, 22)
      .getValues()
      .map(function(values, index) {
        return monthlyRowObject_(MONTHLY_DATA_START_ROW + index, values);
      })
      .filter(function(item) { return item.year !== '' || item.month !== ''; });
  }
  return {
    sheet: MONTHLY_TARGET_SHEET,
    kind: 'monthly-target',
    headerRow: MONTHLY_HEADER_ROW,
    editableFields: Object.keys(MONTHLY_FIELDS),
    rows: rows
  };
}

function updateMonthlyTarget_(body) {
  var sheet = getSheet_(MONTHLY_TARGET_SHEET);
  assertMonthlyHeaders_(sheet);
  var rowNumber = validRow_(body.row, MONTHLY_DATA_START_ROW, sheet.getMaxRows());
  var changes = body.changes || {};
  var fields = Object.keys(changes);
  if (!fields.length) throw new Error('No changes supplied');
  fields.forEach(function(field) {
    var columnNumber = MONTHLY_FIELDS[field];
    if (!columnNumber) throw new Error('Monthly target field is not editable: ' + field);
    sheet.getRange(rowNumber, columnNumber).setValue(cleanInput_(changes[field]));
  });
  ensureMonthlyTotalFormulas_(sheet, rowNumber);
  SpreadsheetApp.flush();
  return {
    ok: true,
    sheet: MONTHLY_TARGET_SHEET,
    kind: 'monthly-target',
    row: rowNumber,
    item: monthlyRowObject_(rowNumber, sheet.getRange(rowNumber, 1, 1, 22).getValues()[0])
  };
}

function monthlyRowObject_(rowNumber, values) {
  return {
    row: rowNumber,
    year: scalar_(values[0]),
    month: scalar_(values[1]),
    weeklyMinimumTarget: weeklyGroup_(values, 2, 6),
    pipelineTour: weeklyGroup_(values, 7, 11),
    winningByInvoiceDate: weeklyGroup_(values, 12, 16),
    winningByConfirmation: weeklyGroup_(values, 17, 21)
  };
}

function weeklyGroup_(values, firstWeekIndex, totalIndex) {
  return {
    week1: number_(values[firstWeekIndex]),
    week2: number_(values[firstWeekIndex + 1]),
    week3: number_(values[firstWeekIndex + 2]),
    week4: number_(values[firstWeekIndex + 3]),
    total: number_(values[totalIndex])
  };
}

function ensureMonthlyTotalFormulas_(sheet, rowNumber) {
  var formulas = {
    7: '=SUM(C' + rowNumber + ':F' + rowNumber + ')',
    12: '=SUM(H' + rowNumber + ':K' + rowNumber + ')',
    17: '=SUM(M' + rowNumber + ':P' + rowNumber + ')',
    22: '=SUM(R' + rowNumber + ':U' + rowNumber + ')'
  };
  Object.keys(formulas).forEach(function(column) {
    var cell = sheet.getRange(rowNumber, Number(column));
    if (!cell.getFormula()) cell.setFormula(formulas[column]);
  });
}

function assertMonthlyHeaders_(sheet) {
  var headers = sheet.getRange(MONTHLY_HEADER_ROW, 1, 1, 22).getDisplayValues()[0];
  if (String(headers[0]).trim() !== 'Year' || String(headers[1]).trim() !== 'Month') {
    throw new Error('M: Target header row was not found at row 3');
  }
}

function readYearlyTarget_() {
  var sheet = getSheet_(YEARLY_TARGET_SHEET);
  var values = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 6), 10).getValues();
  if (String(values[0][0] || '').indexOf('Yearly Target') === -1) {
    throw new Error('Y: Target title was not found in A1');
  }
  var rows = values.slice(2).map(function(row, index) {
    return {
      row: index + 3,
      category: scalar_(row[0]),
      target: number_(row[1]),
      winning: number_(row[2]),
      pipeline: number_(row[3]),
      sheetPercentage: number_(row[4]),
      targetWinningVariance: number_(row[5]),
      targetCombinedVariance: number_(row[6]),
      achievementRate: rate_(row[2], row[1]),
      pipelineConversionRate: rate_(row[2], row[3]),
      remarkCategory: scalar_(row[8]),
      remark2025: number_(row[9])
    };
  }).filter(function(item) {
    return item.category !== '' || item.target !== 0 || item.winning !== 0 || item.pipeline !== 0;
  });
  return {
    sheet: YEARLY_TARGET_SHEET,
    kind: 'yearly-target',
    headerRow: 2,
    editableFields: ['target'],
    rows: rows
  };
}

function updateYearlyTarget_(body) {
  var sheet = getSheet_(YEARLY_TARGET_SHEET);
  var rowNumber = validRow_(body.row, 3, sheet.getMaxRows());
  var changes = body.changes || {};
  var fields = Object.keys(changes);
  if (!fields.length) throw new Error('No changes supplied');
  if (fields.some(function(field) { return field !== 'target'; })) {
    throw new Error('Only the yearly target value is editable');
  }
  sheet.getRange(rowNumber, 2).setValue(cleanInput_(changes.target));
  SpreadsheetApp.flush();
  var result = readYearlyTarget_();
  var item = result.rows.filter(function(row) { return row.row === rowNumber; })[0];
  if (!item) throw new Error('Updated yearly target row could not be read');
  return { ok: true, sheet: YEARLY_TARGET_SHEET, kind: 'yearly-target', row: rowNumber, item: item };
}

function findHeaderRow_(sheet, markers) {
  var rowsToScan = Math.min(Math.max(sheet.getLastRow(), 1), 50);
  var values = sheet.getRange(1, 1, rowsToScan, sheet.getLastColumn()).getDisplayValues();
  for (var rowIndex = 0; rowIndex < values.length; rowIndex++) {
    var headers = values[rowIndex].map(function(value) { return String(value || '').trim(); });
    if (markers.every(function(marker) { return headers.indexOf(marker) !== -1; })) return rowIndex + 1;
  }
  throw new Error('Could not find the table header row in ' + sheet.getName());
}

function normalizedHeaders_(sheet, headerRow) {
  return sheet.getRange(headerRow, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0]
    .map(function(header) { return String(header || '').trim(); });
}

function recordRow_(sheet, headerRow, rowNumber) {
  var headers = normalizedHeaders_(sheet, headerRow);
  var values = sheet.getRange(rowNumber, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  return { row: rowNumber, values: rowObject_(headers, values) };
}

function rowObject_(headers, values) {
  var result = {};
  headers.forEach(function(header, index) {
    var name = String(header || '').trim();
    if (name && !Object.prototype.hasOwnProperty.call(result, name)) result[name] = values[index] || '';
  });
  return result;
}

function getSheet_(sheetName) {
  var sheet = SpreadsheetApp.openById(SALES_SPREADSHEET_ID).getSheetByName(sheetName);
  if (!sheet) throw new Error(sheetName + ' tab not found');
  return sheet;
}

function validRow_(value, minimum, maximum) {
  var rowNumber = Number(value);
  if (!Number.isInteger(rowNumber) || rowNumber < minimum || rowNumber > maximum) {
    throw new Error('Invalid editable row');
  }
  return rowNumber;
}

function cleanInput_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return value;
  var text = String(value).trim();
  if (text !== '' && /^-?[0-9]+(?:\.[0-9]+)?$/.test(text.replace(/,/g, ''))) {
    return Number(text.replace(/,/g, ''));
  }
  return text;
}

function scalar_(value) {
  return value === null || value === undefined ? '' : value;
}

function number_(value) {
  if (typeof value === 'number' && isFinite(value)) return value;
  var parsed = Number(String(value || '').replace(/[^0-9.-]/g, ''));
  return isFinite(parsed) ? parsed : 0;
}

function rate_(numerator, denominator) {
  var top = number_(numerator);
  var bottom = number_(denominator);
  return bottom ? top / bottom : 0;
}

function authorizeSalesRequest_(e) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty('SALES_API_SECRET');
  var receivedSecret = String(e && e.parameter ? e.parameter.secret || '' : '');
  if (!expectedSecret || receivedSecret !== expectedSecret) throw new Error('Unauthorized');
}

function salesJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
