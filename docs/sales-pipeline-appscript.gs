var SALES_SPREADSHEET_ID = '1o5JHu8n7PhCX0CFVvmFqIi69RlQ8cKtAlI2QS9pMx84';
var SALES_PIPELINE_CONFIG = { sheetName: 'Pipeline Tour', headerRow: 13 };

function setupSalesApi() {
  var secret = Utilities.getUuid() + Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('SALES_API_SECRET', secret);
  console.log('SALES_API_SECRET=' + secret);
}

function doGet(e) {
  try {
    authorizeSalesRequest_(e);
    var response = readSalesPipeline_();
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
    var rowNumber = Number(body.row);
    if (!Number.isInteger(rowNumber) || rowNumber <= SALES_PIPELINE_CONFIG.headerRow) {
      throw new Error('Invalid editable row');
    }

    var targetSheet = SpreadsheetApp.openById(SALES_SPREADSHEET_ID)
      .getSheetByName(SALES_PIPELINE_CONFIG.sheetName);
    if (!targetSheet) throw new Error('Pipeline Tour tab not found');

    var headers = targetSheet
      .getRange(SALES_PIPELINE_CONFIG.headerRow, 1, 1, targetSheet.getLastColumn())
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
      item: salesRowObject_(targetSheet, SALES_PIPELINE_CONFIG.headerRow, rowNumber)
    });
  } catch (error) {
    return salesJson_({ ok: false, error: error.message });
  }
}

function readSalesPipeline_() {
  var pipelineSheet = SpreadsheetApp.openById(SALES_SPREADSHEET_ID)
    .getSheetByName(SALES_PIPELINE_CONFIG.sheetName);
  if (!pipelineSheet) throw new Error('Pipeline Tour tab not found');

  var lastRow = pipelineSheet.getLastRow();
  var lastColumn = pipelineSheet.getLastColumn();
  var headers = pipelineSheet.getRange(SALES_PIPELINE_CONFIG.headerRow, 1, 1, lastColumn).getDisplayValues()[0];
  var rowValues = lastRow > SALES_PIPELINE_CONFIG.headerRow
    ? pipelineSheet.getRange(SALES_PIPELINE_CONFIG.headerRow + 1, 1, lastRow - SALES_PIPELINE_CONFIG.headerRow, lastColumn).getDisplayValues()
    : [];

  var rows = rowValues.map(function(values, index) {
    return {
      row: SALES_PIPELINE_CONFIG.headerRow + index + 1,
      values: salesObject_(headers, values)
    };
  }).filter(function(item) {
    return Object.keys(item.values).some(function(key) {
      return String(item.values[key]).trim() !== '';
    });
  });

  return {
    sheet: SALES_PIPELINE_CONFIG.sheetName,
    headerRow: SALES_PIPELINE_CONFIG.headerRow,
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
  return ['Project / Inquiry', 'Client', "Customer's Type", 'Segment', 'Status', 'Requirement', 'Travel Date', 'Follow up date', 'No. of Travellers', 'Project Value'];
}

function authorizeSalesRequest_(e) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty('SALES_API_SECRET');
  var receivedSecret = String((e.parameter && e.parameter.secret) || '');
  if (!expectedSecret || receivedSecret !== expectedSecret) throw new Error('Unauthorized');
}

function salesJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
