var SALES_SPREADSHEET_ID = '1o5JHu8n7PhCX0CFVvmFqIi69RlQ8cKtAlI2QS9pMx84';

var SALES_TAB_CONFIG = {
  'Pipeline Tour': {
    headerMarkers: ['Client', 'Status'],
    identityHeaders: ['Project / Inquiry', 'Client'],
    editableHeaders: [
      'Project / Inquiry', 'Client', "Customer's Type", 'Segment',
      'Status', 'Prioritize', 'Requirement', 'Travel Date',
      'Follow up date', 'No. of Travellers', 'Project Value'
    ]
  },
  'Winning Tour': {
    headerMarkers: ['No.', 'Project', 'Client'],
    identityHeaders: ['Project', 'Client'],
    editableHeaders: [
      'No.', 'Project', 'Client', "Customer's Type", 'Segment',
      'Funding', 'Contract Status', 'Booking Ref', 'Tour Folder Link',
      'Travel Date', 'Quarter', 'Year', 'No. of Travellers',
      'Payment Seperation', 'Payment 1', 'Payment 2', 'Payment 3',
      'Payment 4', 'Project Value', 'Project Value (excl VAT)',
      'VAT', '1% or 3% WHT', 'AMT after WHT 3%',
      'Project Value (excld VAT/WHT)', 'Deposit 5% (Incld VAT)',
      'Cost', 'Profit', 'Profit Margin %', 'Working Period',
      'Working Length'
    ]
  }
};

/** Run only when SALES_API_SECRET does not exist yet. */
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
    var sheetName = requestedSalesSheet_(
      e && e.parameter ? e.parameter.sheet : ''
    );
    var response = readSalesSheet_(sheetName);
    response.ok = true;
    return salesJson_(response);
  } catch (error) {
    return salesJson_({ ok: false, error: error.message });
  }
}

function doPost(e) {
  try {
    authorizeSalesRequest_(e);
    var body = JSON.parse(
      e && e.postData && e.postData.contents
        ? e.postData.contents
        : '{}'
    );
    var sheetName = requestedSalesSheet_(
      body.sheet || (e && e.parameter ? e.parameter.sheet : '')
    );
    var config = SALES_TAB_CONFIG[sheetName];
    var sheet = SpreadsheetApp
      .openById(SALES_SPREADSHEET_ID)
      .getSheetByName(sheetName);
    if (!sheet) throw new Error(sheetName + ' tab not found');

    var headerRow = findSalesHeaderRow_(sheet, config);
    var rowNumber = Number(body.row);
    if (!Number.isInteger(rowNumber) || rowNumber <= headerRow) {
      throw new Error('Invalid editable row');
    }

    var headers = normalizedHeaders_(sheet, headerRow);
    var changes = body.changes || {};
    var changedHeaders = Object.keys(changes);
    if (!changedHeaders.length) throw new Error('No changes supplied');

    changedHeaders.forEach(function(header) {
      if (config.editableHeaders.indexOf(header) === -1) {
        throw new Error('Field is not editable: ' + header);
      }
      var columnNumber = headers.indexOf(header) + 1;
      if (!columnNumber) {
        throw new Error('Column not found in ' + sheetName + ': ' + header);
      }
      sheet.getRange(rowNumber, columnNumber).setValue(
        changes[header] == null ? '' : changes[header]
      );
    });

    SpreadsheetApp.flush();
    return salesJson_({
      ok: true,
      sheet: sheetName,
      headerRow: headerRow,
      row: rowNumber,
      item: salesRowObject_(sheet, headerRow, rowNumber)
    });
  } catch (error) {
    return salesJson_({ ok: false, error: error.message });
  }
}

function readSalesSheet_(sheetName) {
  var config = SALES_TAB_CONFIG[sheetName];
  var sheet = SpreadsheetApp
    .openById(SALES_SPREADSHEET_ID)
    .getSheetByName(sheetName);
  if (!sheet) throw new Error(sheetName + ' tab not found');

  var headerRow = findSalesHeaderRow_(sheet, config);
  var lastRow = sheet.getLastRow();
  var lastColumn = sheet.getLastColumn();
  var headers = normalizedHeaders_(sheet, headerRow);
  var rows = [];

  if (lastRow > headerRow) {
    rows = sheet
      .getRange(headerRow + 1, 1, lastRow - headerRow, lastColumn)
      .getDisplayValues()
      .map(function(values, index) {
        return {
          row: headerRow + index + 1,
          values: salesObject_(headers, values)
        };
      })
      .filter(function(item) {
        return isRealSalesRecord_(item.values, config);
      });
  }

  return {
    sheet: sheetName,
    headerRow: headerRow,
    headers: headers.filter(function(header) { return header !== ''; }),
    editableHeaders: config.editableHeaders,
    rows: rows
  };
}

function requestedSalesSheet_(value) {
  var name = String(value || 'Pipeline Tour').trim();
  if (!Object.prototype.hasOwnProperty.call(SALES_TAB_CONFIG, name)) {
    throw new Error('Unsupported sales tab: ' + name);
  }
  return name;
}

function findSalesHeaderRow_(sheet, config) {
  var rowsToScan = Math.min(Math.max(sheet.getLastRow(), 1), 50);
  var values = sheet
    .getRange(1, 1, rowsToScan, sheet.getLastColumn())
    .getDisplayValues();

  for (var rowIndex = 0; rowIndex < values.length; rowIndex++) {
    var headers = values[rowIndex].map(function(value) {
      return String(value || '').trim();
    });
    var matched = config.headerMarkers.every(function(marker) {
      return headers.indexOf(marker) !== -1;
    });
    if (matched) return rowIndex + 1;
  }

  throw new Error(
    'Could not find the table header row in ' + sheet.getName()
  );
}

function normalizedHeaders_(sheet, headerRow) {
  return sheet
    .getRange(headerRow, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0]
    .map(function(header) { return String(header || '').trim(); });
}

function isRealSalesRecord_(values, config) {
  return config.identityHeaders.some(function(header) {
    return String(values[header] || '').trim() !== '';
  });
}

function salesRowObject_(sheet, headerRow, rowNumber) {
  var headers = normalizedHeaders_(sheet, headerRow);
  var values = sheet
    .getRange(rowNumber, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  return { row: rowNumber, values: salesObject_(headers, values) };
}

function salesObject_(headers, values) {
  var result = {};
  headers.forEach(function(header, index) {
    var name = String(header || '').trim();
    // Empty and duplicate header cells are ignored safely.
    if (name && !Object.prototype.hasOwnProperty.call(result, name)) {
      result[name] = values[index] || '';
    }
  });
  return result;
}

function authorizeSalesRequest_(e) {
  var expectedSecret = PropertiesService
    .getScriptProperties()
    .getProperty('SALES_API_SECRET');
  var receivedSecret = String(
    e && e.parameter ? e.parameter.secret || '' : ''
  );
  if (!expectedSecret || receivedSecret !== expectedSecret) {
    throw new Error('Unauthorized');
  }
}

function salesJson_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
