var SALES_SPREADSHEET_ID = '1o5JHu8n7PhCX0CFVvmFqIi69RlQ8cKtAlI2QS9pMx84';
var SALES_TABS = ['Pipeline Tour', 'Winning Tour'];

function setupSalesApi() {
  var secret = Utilities.getUuid() + Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('SALES_API_SECRET', secret);
  console.log('SALES_API_SECRET=' + secret);
}

function doGet(e) {
  try {
    authorizeSalesRequest_(e);
    var sheetName = salesSheetName_((e.parameter && e.parameter.sheet) || 'Pipeline Tour');
    var response = readSalesPipeline_(sheetName);
    response.ok = true;
    return salesJson_(response);
  } catch (error) {
    return salesJson_({ ok: false, error: error.message });
  }
}

function doPost(e) {
  try {
    authorizeSalesRequest_(e);
    var body = JSON.parse(e.postData.contents || '{}');
    var sheetName = salesSheetName_(body.sheet || (e.parameter && e.parameter.sheet) || 'Pipeline Tour');
    var targetSheet = SpreadsheetApp.openById(SALES_SPREADSHEET_ID).getSheetByName(sheetName);
    if (!targetSheet) throw new Error(sheetName + ' tab not found');
    var headerRow = salesHeaderRow_(targetSheet);
    var rowNumber = Number(body.row);
    if (!Number.isInteger(rowNumber) || rowNumber <= headerRow) {
      throw new Error('Invalid editable row');
    }

    var headers = targetSheet
      .getRange(headerRow, 1, 1, targetSheet.getLastColumn())
      .getDisplayValues()[0];
    var allowedHeaders = salesEditableHeaders_();
    var changes = body.changes || {};

    Object.keys(changes).forEach(function(header) {
      if (allowedHeaders.indexOf(header) === -1) throw new Error('Field is not editable: ' + header);
      var columnNumber = headers.findIndex(function(sheetHeader) {
        return String(sheetHeader || '').trim() === header;
      }) + 1;
      if (!columnNumber) throw new Error('Column not found: ' + header);
      targetSheet.getRange(rowNumber, columnNumber).setValue(changes[header] == null ? '' : changes[header]);
    });

    SpreadsheetApp.flush();
    return salesJson_({
      ok: true,
      row: rowNumber,
      sheet: sheetName,
      item: salesRowObject_(targetSheet, headerRow, rowNumber)
    });
  } catch (error) {
    return salesJson_({ ok: false, error: error.message });
  }
}

function readSalesPipeline_(sheetName) {
  var pipelineSheet = SpreadsheetApp.openById(SALES_SPREADSHEET_ID)
    .getSheetByName(sheetName);
  if (!pipelineSheet) throw new Error(sheetName + ' tab not found');

  var headerRow = salesHeaderRow_(pipelineSheet);
  var lastRow = pipelineSheet.getLastRow();
  var lastColumn = pipelineSheet.getLastColumn();
  var headers = pipelineSheet.getRange(headerRow, 1, 1, lastColumn).getDisplayValues()[0];
  var rowValues = lastRow > headerRow
    ? pipelineSheet.getRange(headerRow + 1, 1, lastRow - headerRow, lastColumn).getDisplayValues()
    : [];

  var rows = rowValues.map(function(values, index) {
    return {
      row: headerRow + index + 1,
      values: salesObject_(headers, values)
    };
  }).filter(function(item) {
    return Object.keys(item.values).some(function(key) {
      return String(item.values[key]).trim() !== '';
    });
  });

  return {
    sheet: sheetName,
    headerRow: headerRow,
    headers: headers,
    editableHeaders: salesEditableHeaders_(),
    rows: rows
  };
}

function salesRowObject_(targetSheet, headerRow, rowNumber) {
  var headers = targetSheet.getRange(headerRow, 1, 1, targetSheet.getLastColumn()).getDisplayValues()[0];
  var values = targetSheet.getRange(rowNumber, 1, 1, targetSheet.getLastColumn()).getDisplayValues()[0];
  return { row: rowNumber, values: salesObject_(headers, values) };
}

function salesObject_(headers, values) {
  var result = {};
  headers.forEach(function(header, index) {
    var name = String(header || '').trim();
    if (name && !Object.prototype.hasOwnProperty.call(result, name)) result[name] = values[index] || '';
  });
  return result;
}

function salesEditableHeaders_() {
  return ['Project / Inquiry', 'Client', "Customer's Type", 'Segment', 'Status', 'Prioritize', 'Requirement', 'Travel Date', 'Follow up date', 'No. of Travellers', 'Project Value'];
}

function salesSheetName_(value) {
  var name = String(value || '').trim();
  if (SALES_TABS.indexOf(name) === -1) throw new Error('Unsupported sales tab');
  return name;
}

function salesHeaderRow_(sheet) {
  var scanRows = Math.min(Math.max(sheet.getLastRow(), 1), 30);
  var values = sheet.getRange(1, 1, scanRows, sheet.getLastColumn()).getDisplayValues();
  for (var index = 0; index < values.length; index++) {
    var headers = values[index].map(function(value) { return String(value || '').trim(); });
    if (headers.indexOf('Client') !== -1 && headers.indexOf('Status') !== -1 &&
        (headers.indexOf('Project / Inquiry') !== -1 || headers.indexOf('Project Value') !== -1)) {
      return index + 1;
    }
  }
  throw new Error('Could not find the sales table header row in ' + sheet.getName());
}

function authorizeSalesRequest_(e) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty('SALES_API_SECRET');
  var receivedSecret = String((e.parameter && e.parameter.secret) || '');
  if (!expectedSecret || receivedSecret !== expectedSecret) throw new Error('Unauthorized');
}

function salesJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
