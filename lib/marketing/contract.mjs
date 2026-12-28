// Generated from the verified Marketing business contract; transaction-local only.
// Regenerate with scripts/marketing-migration/generate-contract.mjs.
export function executeContract(book,body,services){
 const {Utilities,PropertiesService,CacheService,SpreadsheetApp,Sheets,Date}=services;
 const Session={getScriptTimeZone:()=> 'Asia/Bangkok'};
 const LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
 const Logger={log(){}};
 const console={log(){},warn(){}};
 const ScriptApp={getProjectTriggers:()=>[],getOAuthToken(){throw Error('Spreadsheet OAuth is unavailable in the database runtime');}};
 const UrlFetchApp={fetch(){throw Error('External spreadsheet access is disabled');}};
 const ContentService={MimeType:{JSON:'json'},createTextOutput:v=>({setMimeType:()=>JSON.parse(v)})};
/************************************************************
 * LOCAL ALIKE PLANNER + ASSET API
 *
 * Spreadsheet:
 * 1. Planner tab
 * 2. Asset tab
 *
 * Existing Planner actions:
 *   read
 *   write
 *
 * Asset actions:
 *   readAsset
 *   writeAsset
 *   createAsset
 *
 ************************************************************/


/* =========================================================
 * SPREADSHEET CONFIG
 * ========================================================= */

var PLANNER_SPREADSHEET_ID =
  '1iKA8pPrWGJGWvCdAGvtRuj8myyYHkhJI05n4sbSZbpE';


/* =========================================================
 * PLANNER CONFIG
 * ========================================================= */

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
  callToAction: 'Call to Action',
  finalUrl: 'Final URL',
  noAds: 'No Ads',
  facebookPostLink: 'FB Post',
  instagramPostLink: 'IG Post',
  assignedBy: 'Assigned by',
  note: 'Note'
};


/* =========================================================
 * ASSET CONFIG
 * ========================================================= */

var ASSET_SHEET_NAME = 'Asset';
var ASSET_HEADER_ROW = 1;

/*
 * Asset Sheet expected columns:
 *
 * Check
 * Date Created
 * Asset ID
 * Region
 * Province
 * Village
 * Asset Type
 * Asset Style
 * Activity / Subject
 * Asset Name
 * Asset Link
 * Preview / Thumbnail
 * Tags
 * Credit
 * Remark
 * About
 */

var ASSET_FIELD_HEADERS = {
  check: 'Check',
  dateCreated: 'Date Created',
  assetId: 'Asset ID',
  region: 'Region',
  province: 'Province',
  village: 'Village',
  assetType: 'Asset Type',
  assetStyle: 'Asset Style + Activity / Subject',
  activitySubject: 'Asset Style + Activity / Subject',
  assetName: 'Asset Name',
  assetLink: 'Asset Link',
  previewThumbnail: 'Preview / Thumbnail',
  tags: 'Tags',
  credit: 'Credit',
  remark: 'Remark',
  about: 'About'
};


/* =========================================================
 * API SETUP
 * ========================================================= */

/**
 * Run ONCE only if PLANNER_WRITE_SECRET does not exist.
 */
function setupPlannerApi() {
  var properties = PropertiesService.getScriptProperties();

  if (properties.getProperty('PLANNER_WRITE_SECRET')) {
    throw new Error(
      'PLANNER_WRITE_SECRET already exists. It was not replaced.'
    );
  }

  var secret =
    Utilities.getUuid() +
    Utilities.getUuid();

  properties.setProperty(
    'PLANNER_WRITE_SECRET',
    secret
  );

  console.log(
    'PLANNER_WRITE_SECRET=' + secret
  );
}


/**
 * Run manually after installing/updating this script.
 * It requests the required spreadsheet/URL Fetch permissions and confirms
 * that native Google Sheets Table-column dropdowns can be read.
 */
function testPlannerDropdowns() {
  var sheet = plannerSheet_();
  var headers = getHeaders_(sheet, PLANNER_HEADER_ROW);
  var dropdowns = getPlannerDropdowns_(sheet, headers);
  var required = ['Prior/Status', 'Project', 'Platform', 'Content Type'];
  var missing = required.filter(function(header) {
    return !dropdowns[header] || !dropdowns[header].options.length;
  });

  console.log(JSON.stringify({
    apiVersion: 'planner-dropdowns-v4',
    found: Object.keys(dropdowns),
    missing: missing,
    dropdowns: dropdowns
  }, null, 2));

  if (missing.length) {
    throw new Error(
      'Dropdown metadata is still missing for: ' + missing.join(', ')
    );
  }

  return dropdowns;
}


/* =========================================================
 * WEB APP
 * ========================================================= */

function doGet() {
  return apiJson_({
    ok: true,
    service: 'planner-asset',
    apiVersion: 'planner-dropdowns-v4',
    message:
      'Use POST with action read, dropdownDiagnostics, write, readAsset, writeAsset, createAsset, readTable or writeTable.'
  });
}


function doPost(e) {
  try {

    var body = JSON.parse(
      e &&
      e.postData &&
      e.postData.contents
        ? e.postData.contents
        : '{}'
    );

    authorizeRequest_(body.secret);

    // Dedicated KPI service; the original API remains below.
    var kpi = laKpiDispatch_(body);
    if (kpi !== null) return apiJson_(kpi);
    laKpiGuardGeneric_(body);

    // Ideas dispatch runs before existing generic v3 services.
    var ideas = laIdeasDispatch_(body);
    if (ideas !== null) return apiJson_(ideas);

    // Keep other .gs files: their v3 services are preserved when present.
    var v3 = typeof laV3Dispatch_ === 'function' ? laV3Dispatch_(body) : null;
    if (v3 !== null) return apiJson_(laCRAfterApiWrite_(body, v3));

    /* -------------------------
     * PLANNER
     * ------------------------- */

    if (body.action === 'dropdownDiagnostics') {
      var data = readPlanner_();
      return apiJson_({ ok: true, apiVersion: data.apiVersion, sheet: data.sheet, dropdowns: data.dropdowns, missing: ['Prior/Status', 'Project', 'Platform', 'Content Type'].filter(function(h) { return !data.dropdowns[h]; }) });
    }

    if (body.action === 'read') {
      return apiJson_(
        readPlanner_()
      );
    }

    if (body.action === 'write') {
      return apiJson_(laCRAfterApiWrite_(body, writePlanner_(body)));
    }


    /* -------------------------
     * ASSET
     * ------------------------- */

    if (body.action === 'readAsset') {
      return apiJson_(
        readAssets_(body)
      );
    }

    if (body.action === 'writeAsset') {
      return apiJson_(
        writeAsset_(body)
      );
    }

    if (body.action === 'createAsset') {
      return apiJson_(
        createAsset_(body)
      );
    }


    if (body.action === 'getSheetSchema') {
      return apiJson_(laGetSheetSchema_(body));
    }
    if (body.action === 'readCalendar') {
      return apiJson_(laReadCalendar_(body));
    }
    if (body.action === 'apiDiagnostics') {
      return apiJson_(laApiDiagnostics_());
    }
    if (body.action === 'readTable') {
      return apiJson_(laReadTable_(body));
    }

    if (body.action === 'writeTable') {
      return apiJson_(laCRAfterApiWrite_(body, laWriteTable_(body)));
    }

    throw new Error(
      'Unsupported API action: ' +
      String(body.action || '')
    );

  } catch (error) {

    return apiJson_({
      ok: false,
      error: error.message
    });

  }
}


/* =========================================================
 * PLANNER — READ
 * ========================================================= */

function readPlanner_() {

  var sheet = plannerSheet_();

  var headers =
    getHeaders_(
      sheet,
      PLANNER_HEADER_ROW
    );

  validateHeaders_(
    headers,
    PLANNER_FIELD_HEADERS,
    'Planner'
  );

  var lastRow =
    sheet.getLastRow();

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

        return {
          row:
            PLANNER_HEADER_ROW +
            index +
            1,

          values: values
        };

      })
      .filter(function(item) {

        return item.values.some(
          function(value) {

            return String(
              value || ''
            ).trim() !== '';

          }
        );

      });

  }

  return {
    ok: true,
    sheet: PLANNER_SHEET_NAME,
    headerRow: PLANNER_HEADER_ROW,
    headers: headers,
    rows: rows,
    dropdowns: getPlannerDropdowns_(sheet, headers),
    apiVersion: 'planner-dropdowns-v4'
  };
}


/* =========================================================
 * PLANNER — WRITE
 * ========================================================= */

function writePlanner_(body) {

  var lock =
    LockService.getScriptLock();

  lock.waitLock(15000);

  try {

    var sheet =
      plannerSheet_();

    var headers =
      getHeaders_(
        sheet,
        PLANNER_HEADER_ROW
      );

    validateHeaders_(
      headers,
      PLANNER_FIELD_HEADERS,
      'Planner'
    );

    var rowNumber =
      Number(body.row);

    var lastRow =
      sheet.getLastRow();

    var nextRow =
      lastRow + 1;

    var isExistingRow =
      Number.isInteger(rowNumber) &&
      rowNumber > PLANNER_HEADER_ROW &&
      rowNumber <= lastRow;

    var isNewRow =
      Number.isInteger(rowNumber) &&
      rowNumber === nextRow;


    if (
      (!isExistingRow && !isNewRow) ||
      rowNumber > sheet.getMaxRows()
    ) {

      throw new Error(
        'Invalid planner row: ' +
        rowNumber +
        '. Existing rows end at ' +
        lastRow +
        '; the only new row allowed is ' +
        nextRow +
        '.'
      );

    }


    var changes =
      body.changes || {};

    var fields =
      Object.keys(changes);

    if (!fields.length) {

      throw new Error(
        'No editable planner fields were supplied'
      );

    }


    var headerColumns =
      buildHeaderColumns_(headers);


    fields.forEach(function(field) {

      var expectedHeader =
        PLANNER_FIELD_HEADERS[field];

      if (!expectedHeader) {

        throw new Error(
          'Planner field is not editable: ' +
          field
        );

      }


      var columnNumber =
        headerColumns[
          normalizeHeader_(
            expectedHeader
          )
        ];


      if (!columnNumber) {

        throw new Error(
          'Planner column not found: ' +
          expectedHeader
        );

      }


      var value =
        changes[field];


      if (field === 'date') {

        value =
          sheetDate_(value);

      } else if (
        value === null ||
        value === undefined
      ) {

        value = '';

      } else if (field === 'platform') {

        value = normalizePlannerMultiSelect_(value, sheet, columnNumber, rowNumber);

      } else {

        value = String(value);

      }


      sheet
        .getRange(
          rowNumber,
          columnNumber
        )
        .setValue(value);

    });


    // The existing writePlanner_ holds the script lock.
    // Generate ID while the same lock is held, before returning data.
    laAssignIdsUnlocked_(sheet, rowNumber, 1);

    SpreadsheetApp.flush();


    var values =
      sheet
        .getRange(
          rowNumber,
          1,
          1,
          headers.length
        )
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


/* =========================================================
 * PLANNER — DROPDOWNS / MULTI-SELECT
 * ========================================================= */

/**
 * Read the actual data-validation options, not existing cell values.
 * Supports both manual dropdown lists and dropdowns from ranges.
 * The first validation rule found in each column is used. If different
 * rows use different rules, standardize the column in Google Sheets.
 * Colors of dropdown chips are not exposed by this Apps Script API.
 */
function getPlannerDropdowns_(sheet, headers) {
  sheet = sheet || plannerSheet_();
  headers = headers || getHeaders_(sheet, PLANNER_HEADER_ROW);

  // Google Sheets Tables keep dropdown rules on the table column rather than
  // on individual cells. Read those definitions first through Sheets API v4.
  var result = getPlannerTableDropdowns_(sheet, headers);
  var numRows = Math.max(
    sheet.getLastRow() - PLANNER_HEADER_ROW,
    Math.min(100, sheet.getMaxRows() - PLANNER_HEADER_ROW)
  );

  if (numRows < 1) return result;

  // One batched read is considerably faster than one full-column request
  // per header, and it still finds rules on blank template rows.
  var validations = sheet.getRange(
    PLANNER_HEADER_ROW + 1,
    1,
    numRows,
    headers.length
  ).getDataValidations();

  headers.forEach(function(header, columnIndex) {
    if (result[header]) return;

    var rule = null;

    for (var rowIndex = 0; rowIndex < validations.length; rowIndex++) {
      if (validations[rowIndex][columnIndex]) {
        rule = validations[rowIndex][columnIndex];
        break;
      }
    }

    if (!rule) return;

    var options = plannerOptionsFromRule_(rule);
    if (options === null) return;

    result[header] = {
      options: options,
      multiple:
        normalizeHeader_(header) ===
        normalizeHeader_(PLANNER_FIELD_HEADERS.platform),
      allowInvalid: rule.getAllowInvalid()
    };
  });

  return result;
}

/**
 * Reads dropdown definitions attached to native Google Sheets Table columns.
 * Range.getDataValidations() does not expose these rules as cell validation.
 * This uses the script owner's OAuth token; no API key or hardcoded option
 * list is required. If there is no table metadata, the normal cell-validation
 * reader below remains the fallback.
 */
function getPlannerTableDropdowns_(sheet, headers) {
  var result = {};
  var spreadsheetId = sheet.getParent().getId();
  var url =
    'https://sheets.googleapis.com/v4/spreadsheets/' +
    encodeURIComponent(spreadsheetId) +
    '?includeGridData=false&fields=' +
    encodeURIComponent(
      'sheets(properties(sheetId,title),tables(range,columnProperties(' +
      'columnIndex,columnName,columnType,dataValidationRule(condition(' +
      'type,values(userEnteredValue))))))'
    );

  try {
    var response = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: {
        Authorization: 'Bearer ' + ScriptApp.getOAuthToken()
      },
      muteHttpExceptions: true
    });

    if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
      console.warn(
        'Unable to read Planner table dropdowns: HTTP ' +
        response.getResponseCode()
      );
      return result;
    }

    var payload = JSON.parse(response.getContentText() || '{}');
    var targetSheetId = sheet.getSheetId();
    var apiSheet = (payload.sheets || []).filter(function(item) {
      return item.properties && item.properties.sheetId === targetSheetId;
    })[0];

    if (!apiSheet) return result;

    var headerLookup = {};
    headers.forEach(function(header) {
      headerLookup[normalizeHeader_(header)] = header;
    });

    (apiSheet.tables || []).forEach(function(table) {
      (table.columnProperties || []).forEach(function(column) {
        var condition =
          column.dataValidationRule &&
          column.dataValidationRule.condition;

        if (!condition || String(condition.type) !== 'ONE_OF_LIST') return;

        var header = headerLookup[normalizeHeader_(column.columnName)];
        if (!header) return;

        var options = (condition.values || []).map(function(value) {
          return String(value.userEnteredValue || '').trim();
        }).filter(function(value, index, all) {
          return value && all.indexOf(value) === index;
        });

        result[header] = {
          options: options,
          multiple:
            normalizeHeader_(header) ===
            normalizeHeader_(PLANNER_FIELD_HEADERS.platform),
          allowInvalid: false,
          source: 'table-column'
        };
      });
    });
  } catch (error) {
    console.warn(
      'Unable to read Planner table dropdowns: ' +
      String(error && error.message ? error.message : error)
    );
  }

  return result;
}

function plannerOptionsFromRule_(rule) {
  if (!rule) return null;

  var type = rule.getCriteriaType();
  var args = rule.getCriteriaValues();
  var options;

  if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) {
    options = Array.isArray(args[0]) ? args[0] : [];
  } else if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) {
    options = [];
    args[0].getDisplayValues().forEach(function(row) {
      row.forEach(function(value) {
        options.push(value);
      });
    });
  } else {
    return null;
  }

  var seen = {};
  return options.map(function(v) { return String(v == null ? '' : v).trim(); })
    .filter(function(v) {
      if (!v || seen[v]) return false;
      seen[v] = true;
      return true;
    });
}

/**
 * Accept either an array of platform names or a comma-separated string.
 * Use arrays in the frontend to avoid ambiguous multi-select parsing.
 * Validate against the target cell's rule, if configured.
 */
function normalizePlannerMultiSelect_(input, sheet, columnNumber, rowNumber) {
  var selections = Array.isArray(input) ? input : String(input == null ? '' : input).split(',');
  var seen = {};
  selections = selections.map(function(v) { return String(v == null ? '' : v).trim(); })
    .filter(function(v) {
      if (!v || seen[v]) return false;
      seen[v] = true;
      return true;
    });

  // Prefer the edited row's validation, then fall back to the first rule
  // found in the Platform column for new or unconfigured rows.
  var rule = null;

  if (rowNumber > PLANNER_HEADER_ROW && rowNumber <= sheet.getMaxRows()) {
    rule = sheet.getRange(rowNumber, columnNumber).getDataValidation();
  }

  if (!rule) {
    var numRows = Math.max(
      sheet.getLastRow() - PLANNER_HEADER_ROW,
      Math.min(100, sheet.getMaxRows() - PLANNER_HEADER_ROW)
    );

    if (numRows > 0) {
      var rules = sheet.getRange(
        PLANNER_HEADER_ROW + 1,
        columnNumber,
        numRows,
        1
      ).getDataValidations();

      for (var i = 0; i < rules.length; i++) {
        if (rules[i][0]) {
          rule = rules[i][0];
          break;
        }
      }
    }
  }

  var allowed = rule ? plannerOptionsFromRule_(rule) : null;

  if (allowed === null) {
    var tableDropdowns = getPlannerTableDropdowns_(
      sheet,
      getHeaders_(sheet, PLANNER_HEADER_ROW)
    );
    var platformConfig = tableDropdowns[PLANNER_FIELD_HEADERS.platform];
    if (platformConfig) allowed = platformConfig.options;
  }

  if (allowed !== null) {
    var invalid = selections.filter(function(v) {
      return allowed.indexOf(v) === -1;
    });

    if (invalid.length) {
      throw new Error(
        'Invalid Platform option(s): ' + invalid.join(', ')
      );
    }
  }

  return selections.join(', ');
}

/* =========================================================
 * ASSET — READ
 * ========================================================= */

/**
 * Reads Asset Sheet.
 *
 * The frontend can use this data to dynamically build:
 *
 * Region
 *   → Province
 *   → Village
 *   → Asset Type
 *   → Asset Style
 *   → Activity / Subject
 *   → Assets
 *
 * Optional body.search can also be supplied.
 */
function readAssets_(body) {

  body = body || {};

  var sheet =
    assetSheet_();

  var headers =
    getHeaders_(
      sheet,
      ASSET_HEADER_ROW
    );

  validateHeaders_(
    headers,
    ASSET_FIELD_HEADERS,
    'Asset'
  );


  var lastRow =
    sheet.getLastRow();

  var assets = [];


  if (lastRow > ASSET_HEADER_ROW) {

    var rawRows =
      sheet
        .getRange(
          ASSET_HEADER_ROW + 1,
          1,
          lastRow - ASSET_HEADER_ROW,
          headers.length
        )
        .getDisplayValues();


    rawRows.forEach(
      function(values, index) {

        var hasData =
          values.some(
            function(value) {

              return String(
                value || ''
              ).trim() !== '';

            }
          );


        if (!hasData) {
          return;
        }


        var rowNumber =
          ASSET_HEADER_ROW +
          index +
          1;


        var asset =
          assetObjectFromRow_(
            headers,
            values,
            rowNumber
          );


        assets.push(asset);

      }
    );

  }


  /* -----------------------------------------
   * Optional server-side search
   * ----------------------------------------- */

  var search =
    String(
      body.search || ''
    )
      .trim()
      .toLowerCase();


  if (search) {

    assets =
      assets.filter(
        function(asset) {

          var searchable =
            [
              asset.assetName,
              asset.assetId,
              asset.region,
              asset.province,
              asset.village,
              asset.assetType,
              asset.assetStyle,
              asset.activitySubject,
              asset.tags,
              asset.credit,
              asset.remark,
              asset.about
            ]
              .join(' ')
              .toLowerCase();


          return (
            searchable.indexOf(
              search
            ) !== -1
          );

        }
      );

  }


  return {
    ok: true,

    sheet:
      ASSET_SHEET_NAME,

    headerRow:
      ASSET_HEADER_ROW,

    headers:
      headers,

    total:
      assets.length,

    assets:
      assets,

    hierarchy:
      buildAssetHierarchy_(assets),

    filters:
      buildAssetFilters_(assets),

    summary:
      buildAssetSummary_(assets)
  };

}


/* =========================================================
 * ASSET — CREATE
 * ========================================================= */

/**
 * Creates a new Asset record.
 *
 * body.changes example:
 *
 * {
 *   region: "Northern",
 *   province: "Chiang Mai",
 *   village: "Khun Chang Kian",
 *   assetType: "Image",
 *   assetStyle: "Documentary",
 *   activitySubject: "Coffee Processing",
 *   assetName: "...",
 *   assetLink: "...",
 *   previewThumbnail: "...",
 *   tags: "...",
 *   credit: "...",
 *   remark: "...",
 *   about: "..."
 * }
 *
 * Asset ID is generated automatically if omitted.
 * Date Created is generated automatically if omitted.
 */
function createAsset_(body) {

  var lock =
    LockService.getScriptLock();

  lock.waitLock(15000);

  try {

    var sheet =
      assetSheet_();

    var headers =
      getHeaders_(
        sheet,
        ASSET_HEADER_ROW
      );

    validateHeaders_(
      headers,
      ASSET_FIELD_HEADERS,
      'Asset'
    );


    var changes =
      body.changes || {};


    var rowNumber =
      sheet.getLastRow() + 1;


    if (
      rowNumber >
      sheet.getMaxRows()
    ) {

      sheet.insertRowsAfter(
        sheet.getMaxRows(),
        Math.max(
          1,
          rowNumber -
          sheet.getMaxRows()
        )
      );

    }


    if (
      !String(
        changes.assetId || ''
      ).trim()
    ) {

      changes.assetId =
        generateAssetId_(
          sheet,
          headers
        );

    }


    if (
      !changes.dateCreated
    ) {

      changes.dateCreated =
        new Date();

    }


    writeAssetFields_(
      sheet,
      headers,
      rowNumber,
      changes
    );


    SpreadsheetApp.flush();


    var values =
      sheet
        .getRange(
          rowNumber,
          1,
          1,
          headers.length
        )
        .getDisplayValues()[0];


    return {
      ok: true,
      created: true,
      sheet: ASSET_SHEET_NAME,
      row: rowNumber,

      asset:
        assetObjectFromRow_(
          headers,
          values,
          rowNumber
        )
    };


  } finally {

    lock.releaseLock();

  }

}


/* =========================================================
 * ASSET — UPDATE
 * ========================================================= */

function writeAsset_(body) {

  var lock =
    LockService.getScriptLock();

  lock.waitLock(15000);

  try {

    var sheet =
      assetSheet_();

    var headers =
      getHeaders_(
        sheet,
        ASSET_HEADER_ROW
      );

    validateHeaders_(
      headers,
      ASSET_FIELD_HEADERS,
      'Asset'
    );


    var rowNumber =
      Number(body.row);


    if (
      !Number.isInteger(rowNumber) ||
      rowNumber <= ASSET_HEADER_ROW ||
      rowNumber >
        sheet.getLastRow()
    ) {

      throw new Error(
        'Invalid Asset row: ' +
        rowNumber
      );

    }


    var changes =
      body.changes || {};


    if (
      !Object.keys(changes).length
    ) {

      throw new Error(
        'No Asset changes were supplied'
      );

    }


    /*
     * Asset ID should remain permanent.
     * Prevent accidental ID replacement.
     */
    if (
      Object.prototype
        .hasOwnProperty
        .call(
          changes,
          'assetId'
        )
    ) {

      delete changes.assetId;

    }


    writeAssetFields_(
      sheet,
      headers,
      rowNumber,
      changes
    );


    SpreadsheetApp.flush();


    var values =
      sheet
        .getRange(
          rowNumber,
          1,
          1,
          headers.length
        )
        .getDisplayValues()[0];


    return {
      ok: true,
      created: false,
      sheet: ASSET_SHEET_NAME,
      row: rowNumber,

      asset:
        assetObjectFromRow_(
          headers,
          values,
          rowNumber
        )
    };


  } finally {

    lock.releaseLock();

  }

}


/* =========================================================
 * ASSET — WRITE FIELDS
 * ========================================================= */

function writeAssetFields_(
  sheet,
  headers,
  rowNumber,
  changes
) {

  var headerColumns =
    buildHeaderColumns_(headers);


  Object
    .keys(changes)
    .forEach(
      function(field) {

        var expectedHeader =
          ASSET_FIELD_HEADERS[field];


        if (!expectedHeader) {

          throw new Error(
            'Asset field is not editable: ' +
            field
          );

        }


        var columnNumber =
          headerColumns[
            normalizeHeader_(
              expectedHeader
            )
          ];


        if (!columnNumber) {

          throw new Error(
            'Asset column not found: ' +
            expectedHeader
          );

        }


        var value =
          changes[field];


        if (
          field ===
          'dateCreated'
        ) {

          if (
            !(value instanceof Date)
          ) {

            value =
              sheetDate_(value);

          }

        } else if (
          value === null ||
          value === undefined
        ) {

          value = '';

        } else {

          value =
            String(value);

        }


        sheet
          .getRange(
            rowNumber,
            columnNumber
          )
          .setValue(value);

      }
    );

}


/* =========================================================
 * ASSET — ROW → OBJECT
 * ========================================================= */

function assetObjectFromRow_(
  headers,
  values,
  rowNumber
) {

  var map = {};

  headers.forEach(
    function(header, index) {

      map[
        normalizeHeader_(header)
      ] =
        values[index];

    }
  );


  function valueFor(field) {

    var header =
      ASSET_FIELD_HEADERS[field];

    return (
      map[
        normalizeHeader_(header)
      ] || ''
    );

  }


  return {

    row:
      rowNumber,

    check:
      valueFor('check'),

    dateCreated:
      valueFor('dateCreated'),

    assetId:
      valueFor('assetId'),

    region:
      valueFor('region'),

    province:
      valueFor('province'),

    village:
      valueFor('village'),

    assetType:
      valueFor('assetType'),

    assetStyle:
      valueFor('assetStyle'),

    activitySubject:
      valueFor(
        'activitySubject'
      ),

    assetName:
      valueFor('assetName'),

    assetLink:
      valueFor('assetLink'),

    previewThumbnail:
      valueFor(
        'previewThumbnail'
      ),

    tags:
      valueFor('tags'),

    credit:
      valueFor('credit'),

    remark:
      valueFor('remark'),

    about:
      valueFor('about')

  };

}


/* =========================================================
 * ASSET — HIERARCHY
 * ========================================================= */

/**
 * Builds the folder structure required by
 * the layered Asset UI.
 *
 * Region
 * → Province
 * → Village
 * → Asset Type
 * → Asset Style
 * → Activity / Subject
 */
function buildAssetHierarchy_(assets) {

  var hierarchy = {};


  assets.forEach(
    function(asset) {

      var region =
        cleanHierarchyValue_(
          asset.region,
          'Unspecified Region'
        );

      var province =
        cleanHierarchyValue_(
          asset.province,
          'Unspecified Province'
        );

      var village =
        cleanHierarchyValue_(
          asset.village,
          'Unspecified Village'
        );

      var type =
        cleanHierarchyValue_(
          asset.assetType,
          'Other'
        );

      var style =
        cleanHierarchyValue_(
          asset.assetStyle,
          'Other'
        );

      var activity =
        cleanHierarchyValue_(
          asset.activitySubject,
          'Other'
        );


      if (!hierarchy[region]) {
        hierarchy[region] = {};
      }

      if (
        !hierarchy[region][province]
      ) {
        hierarchy[region][province] = {};
      }

      if (
        !hierarchy[region]
          [province]
          [village]
      ) {
        hierarchy[region]
          [province]
          [village] = {};
      }

      if (
        !hierarchy[region]
          [province]
          [village]
          [type]
      ) {
        hierarchy[region]
          [province]
          [village]
          [type] = {};
      }

      if (
        !hierarchy[region]
          [province]
          [village]
          [type]
          [style]
      ) {
        hierarchy[region]
          [province]
          [village]
          [type]
          [style] = {};
      }

      if (
        !hierarchy[region]
          [province]
          [village]
          [type]
          [style]
          [activity]
      ) {

        hierarchy[region]
          [province]
          [village]
          [type]
          [style]
          [activity] = [];

      }


      hierarchy[region]
        [province]
        [village]
        [type]
        [style]
        [activity]
        .push({
          row:
            asset.row,

          assetId:
            asset.assetId,

          assetName:
            asset.assetName,

          assetLink:
            asset.assetLink,

          previewThumbnail:
            asset.previewThumbnail,

          tags:
            asset.tags,

          credit:
            asset.credit,

          about:
            asset.about
        });

    }
  );


  return hierarchy;

}


/* =========================================================
 * ASSET — FILTER OPTIONS
 * ========================================================= */

function buildAssetFilters_(assets) {

  return {

    regions:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.region;
          }
        )
      ),

    provinces:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.province;
          }
        )
      ),

    villages:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.village;
          }
        )
      ),

    assetTypes:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.assetType;
          }
        )
      ),

    assetStyles:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.assetStyle;
          }
        )
      ),

    activities:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.activitySubject;
          }
        )
      ),

    tags:
      extractAssetTags_(assets)

  };

}


/* =========================================================
 * ASSET — SUMMARY
 * ========================================================= */

function buildAssetSummary_(assets) {

  return {

    assets:
      assets.length,

    regions:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.region;
          }
        )
      ).length,

    provinces:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.province;
          }
        )
      ).length,

    villages:
      uniqueSorted_(
        assets.map(
          function(asset) {
            return asset.village;
          }
        )
      ).length

  };

}


/* =========================================================
 * ASSET — TAGS
 * ========================================================= */

function extractAssetTags_(assets) {

  var tags = [];


  assets.forEach(
    function(asset) {

      String(
        asset.tags || ''
      )
        .split(/[,;\n]+/)
        .forEach(
          function(tag) {

            tag =
              String(tag)
                .trim();

            if (tag) {
              tags.push(tag);
            }

          }
        );

    }
  );


  return uniqueSorted_(tags);

}


/* =========================================================
 * ASSET ID GENERATOR
 * ========================================================= */

/**
 * Generates:
 *
 * AST-00001
 * AST-00002
 * ...
 *
 * It scans existing Asset IDs and chooses
 * the next available numeric ID.
 */
function generateAssetId_(
  sheet,
  headers
) {

  var headerColumns =
    buildHeaderColumns_(headers);

  var assetIdColumn =
    headerColumns[
      normalizeHeader_(
        ASSET_FIELD_HEADERS.assetId
      )
    ];


  if (!assetIdColumn) {

    throw new Error(
      'Asset ID column not found'
    );

  }


  var lastRow =
    sheet.getLastRow();


  if (
    lastRow <=
    ASSET_HEADER_ROW
  ) {

    return 'AST-00001';

  }


  var values =
    sheet
      .getRange(
        ASSET_HEADER_ROW + 1,
        assetIdColumn,
        lastRow -
          ASSET_HEADER_ROW,
        1
      )
      .getDisplayValues();


  var highest = 0;


  values.forEach(
    function(row) {

      var value =
        String(
          row[0] || ''
        ).trim();

      var match =
        value.match(
          /^AST-(\d+)$/i
        );


      if (match) {

        highest =
          Math.max(
            highest,
            Number(match[1])
          );

      }

    }
  );


  return (
    'AST-' +
    String(highest + 1)
      .padStart(5, '0')
  );

}


/* =========================================================
 * SHARED — SHEETS
 * ========================================================= */

function plannerSheet_() {

  var sheet =
    SpreadsheetApp
      .openById(
        PLANNER_SPREADSHEET_ID
      )
      .getSheetByName(
        PLANNER_SHEET_NAME
      );


  if (!sheet) {

    throw new Error(
      'Planner tab not found'
    );

  }


  return sheet;

}


function assetSheet_() {

  var sheet =
    SpreadsheetApp
      .openById(
        PLANNER_SPREADSHEET_ID
      )
      .getSheetByName(
        ASSET_SHEET_NAME
      );


  if (!sheet) {

    throw new Error(
      'Asset tab not found'
    );

  }


  return sheet;

}


/* =========================================================
 * SHARED — HEADERS
 * ========================================================= */

function getHeaders_(
  sheet,
  headerRow
) {

  return sheet
    .getRange(
      headerRow,
      1,
      1,
      sheet.getLastColumn()
    )
    .getDisplayValues()[0]
    .map(
      function(header) {

        return String(
          header || ''
        ).trim();

      }
    );

}


function buildHeaderColumns_(headers) {

  var columns = {};


  headers.forEach(
    function(header, index) {

      columns[
        normalizeHeader_(header)
      ] =
        index + 1;

    }
  );


  return columns;

}


function validateHeaders_(
  headers,
  fieldHeaders,
  label
) {

  Object
    .keys(fieldHeaders)
    .forEach(
      function(field) {

        var required =
          normalizeHeader_(
            fieldHeaders[field]
          );


        var found =
          headers.some(
            function(header) {

              return (
                normalizeHeader_(
                  header
                ) === required
              );

            }
          );


        if (!found) {

          throw new Error(
            'Required ' +
            label +
            ' column is missing: ' +
            fieldHeaders[field]
          );

        }

      }
    );

}


/* =========================================================
 * SHARED — DATE
 * ========================================================= */

function sheetDate_(value) {

  if (
    value instanceof Date
  ) {

    return value;

  }


  var text =
    String(
      value || ''
    ).trim();


  if (!text) {
    return '';
  }


  var match =
    text.match(
      /^(\d{4})-(\d{2})-(\d{2})$/
    );


  if (!match) {

    return text;

  }


  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    12,
    0,
    0
  );

}


/* =========================================================
 * SHARED — UTILITIES
 * ========================================================= */

function normalizeHeader_(value) {

  return String(
    value || ''
  )
    .trim()
    .toLowerCase()
    .replace(
      /[^a-z0-9]+/g,
      ''
    );

}


function cleanHierarchyValue_(
  value,
  fallback
) {

  var text =
    String(
      value || ''
    ).trim();

  return text || fallback;

}


function uniqueSorted_(values) {

  var seen = {};

  var result = [];


  values.forEach(
    function(value) {

      var text =
        String(
          value || ''
        ).trim();


      if (!text) {
        return;
      }


      var key =
        text.toLowerCase();


      if (seen[key]) {
        return;
      }


      seen[key] = true;

      result.push(text);

    }
  );


  result.sort(
    function(a, b) {

      return a.localeCompare(
        b,
        undefined,
        {
          sensitivity: 'base'
        }
      );

    }
  );


  return result;

}


/* =========================================================
 * AUTHORIZATION
 * ========================================================= */

function authorizeRequest_(
  receivedSecret
) {

  var expectedSecret =
    PropertiesService
      .getScriptProperties()
      .getProperty(
        'PLANNER_WRITE_SECRET'
      );


  if (
    !expectedSecret ||
    String(
      receivedSecret || ''
    ) !== expectedSecret
  ) {

    throw new Error(
      'Unauthorized'
    );

  }

}


/* =========================================================
 * JSON RESPONSE
 * ========================================================= */

function apiJson_(value) {

  return ContentService
    .createTextOutput(
      JSON.stringify(value)
    )
    .setMimeType(
      ContentService.MimeType.JSON
    );

}
function testSheetsApiPermission() {
  var url =
    'https://sheets.googleapis.com/v4/spreadsheets/' +
    encodeURIComponent(PLANNER_SPREADSHEET_ID) +
    '?includeGridData=false';

  var response = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: {
      Authorization: 'Bearer ' + ScriptApp.getOAuthToken()
    },
    muteHttpExceptions: true
  });

  var status = response.getResponseCode();
  var text = response.getContentText();

  if (status < 200 || status >= 300) {
    throw new Error(
      'Google Sheets API returned HTTP ' + status + ': ' + text
    );
  }

  var data = JSON.parse(text);
  var plannerSheet = (data.sheets || []).find(function (sheet) {
    return (
      sheet.properties &&
      sheet.properties.title === PLANNER_SHEET_NAME
    );
  });

  console.log(JSON.stringify({
    status: status,
    sheetFound: Boolean(plannerSheet),
    tableCount:
      plannerSheet && plannerSheet.tables
        ? plannerSheet.tables.length
        : 0,
    tables:
      plannerSheet && plannerSheet.tables
        ? plannerSheet.tables
        : []
  }, null, 2));
}




/* =========================================================
 * PERMANENT IDs + GENERIC DATABASE API (2026-10)
 * =========================================================
 * Replace the OLD PermanentIDs.gs file and delete its old
 * permanentIdOnEdit trigger before installing this system.
 * Do not install two competing ID systems.
 */
var LA_ID_CONFIG = {
  'KPI Track': {prefix:'KPI',idCol:1,fields:[2,4],digits:4},
  'KPI Updates': {prefix:'KPU',idCol:1,fields:[2,3,4],digits:4},
  'Planner':             {prefix:'M',    idCol:2, fields:[1,6,7,8,9]},
  'Tracker':             {prefix:'T', idCol:1, fields:[2,4,5,6,7]},
  'Operation Log':       {prefix:'LOG',  idCol:1, fields:[3,4,5,11]},
  'Leads':               {prefix:'LEAD', idCol:1, fields:[3,4,5,6]},
  'Ideas':               {prefix:'IDEA', idCol:1, fields:[3,4]},
  'Competitors':         {prefix:'COMP', idCol:1, fields:[2,4,5,6]},
  'Competitor Activity': {prefix:'ACT',  idCol:1, fields:[2,3,5,6,7]},
  'Team Directory':      {prefix:'MKT',  idCol:1, fields:[2,3]},
  'Project':             {prefix:'PRJ',  idCol:1, fields:[2]},
  'Exhibition':          {prefix:'EXH',  idCol:1, fields:[2,3,10,11]}
};

function laSpreadsheet_() {
  return SpreadsheetApp.openById(PLANNER_SPREADSHEET_ID);
}
function laLock_() {
  // Always use the same lock for edits and web API writes.
  return LockService.getScriptLock();
}
function laCounterKey_(name) {return 'LA_PERMANENT_ID_V3_'+name;}
function laCursorKey_(name) {return 'LA_BACKFILL_V3_'+name;}
function laNonempty_(v) {return v !== '' && v !== null && v !== undefined;}
function laRegex_(prefix) {
  return new RegExp('^'+prefix.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(\\d+)$','i');
}
function laMaxId_(sheet, config) {
  var last=sheet.getLastRow(), max=0;
  if(last<2) return 0;
  var re=laRegex_(config.prefix);
  var values=sheet.getRange(2,config.idCol,last-1,1).getDisplayValues();
  values.forEach(function(r){var m=String(r[0]).trim().match(re);if(m)max=Math.max(max,Number(m[1]));});
  return max;
}
function laNextId_(sheet,config) {
  var props=PropertiesService.getScriptProperties(), key=laCounterKey_(sheet.getName());
  var stored=props.getProperty(key);
  var n=Math.max(stored===null ? 0 : Number(stored),laMaxId_(sheet,config));
  if(!Number.isFinite(n))throw new Error('Invalid ID counter for '+sheet.getName());
  n++;
  props.setProperty(key,String(n));
  return config.prefix+String(n).padStart(config.digits||3,'0');
}
function laAssignIdsUnlocked_(sheet,startRow,count) {
  var config=LA_ID_CONFIG[sheet.getName()];
  if(!config||count<=0)return 0;
  var first=Math.max(2,startRow),last=Math.min(sheet.getMaxRows(),startRow+count-1);
  if(last<first)return 0;
  var len=last-first+1;
  var width=Math.max.apply(null,[config.idCol].concat(config.fields));
  var rows=sheet.getRange(first,1,len,width).getValues();
  var ids=sheet.getRange(first,config.idCol,len,1);
  var formulas=ids.getFormulas();
  var created=0;
  for(var i=0;i<len;i++) {
    if(laNonempty_(rows[i][config.idCol-1])||formulas[i][0])continue;
    if(!config.fields.some(function(c){return laNonempty_(rows[i][c-1]);}))continue;
    ids.getCell(i+1,1).setValue(laNextId_(sheet,config));
    created++;
  }
  return created;
}
function laAssignPermanentIds(sheet,startRow,count) {
  var lock=laLock_();lock.waitLock(30000);
  try{return laAssignIdsUnlocked_(sheet,startRow,count);}finally{lock.releaseLock();}
}
function laPermanentIdOnEdit(e) {
  if(!e||!e.range)return;
  var sheet=e.range.getSheet();
  if(!LA_ID_CONFIG[sheet.getName()])return;
  laAssignPermanentIds(sheet,e.range.getRow(),e.range.getNumRows());
  if(sheet.getName()==='Ideas')laIdeasOnEdit(e);
}
function laInstallPermanentIdTrigger() {
  var ss=laSpreadsheet_();
  ScriptApp.getProjectTriggers().forEach(function(t){
    if(['laPermanentIdOnEdit','permanentIdOnEdit'].indexOf(t.getHandlerFunction())!==-1)
      ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('laPermanentIdOnEdit').forSpreadsheet(ss).onEdit().create();
  Logger.log('Installed laPermanentIdOnEdit; old trigger removed.');
}
function laInitializeIdCounters() {
  var lock=laLock_();lock.waitLock(30000);
  try {
    var props=PropertiesService.getScriptProperties(),ss=laSpreadsheet_();
    Object.keys(LA_ID_CONFIG).forEach(function(name){
      var sheet=ss.getSheetByName(name);if(!sheet)return;
      var key=laCounterKey_(name);
      var current=Number(props.getProperty(key)||0);
      var max=laMaxId_(sheet,LA_ID_CONFIG[name]);
      props.setProperty(key,String(Math.max(current,max)));
      Logger.log(name+': '+Math.max(current,max));
    });
  }finally{lock.releaseLock();}
}
function laBackfillIdsBatch() {
  var lock=laLock_();lock.waitLock(30000);
  try {
    var ss=laSpreadsheet_(),props=PropertiesService.getScriptProperties();
    Object.keys(LA_ID_CONFIG).forEach(function(name){
      var sheet=ss.getSheetByName(name);if(!sheet)return;
      var last=sheet.getLastRow(),key=laCursorKey_(name);
      var start=Number(props.getProperty(key)||2);
      if(start>last)return;
      var count=Math.min(200,last-start+1);
      var created=laAssignIdsUnlocked_(sheet,start,count);
      props.setProperty(key,String(start+count));
      Logger.log(name+': scanned '+start+'-'+(start+count-1)+'; created '+created);
    });
  }finally{lock.releaseLock();}
}
function laBackfillProgress() {
  var ss=laSpreadsheet_(),props=PropertiesService.getScriptProperties();
  Object.keys(LA_ID_CONFIG).forEach(function(name){
    var s=ss.getSheetByName(name);if(!s)return;
    var cursor=Number(props.getProperty(laCursorKey_(name))||2);
    Logger.log(name+': next row '+cursor+' / last row '+s.getLastRow()+
      (cursor>s.getLastRow()?' COMPLETE':' PENDING'));
  });
}
function laResetBackfillCursors() {
  var props=PropertiesService.getScriptProperties();
  Object.keys(LA_ID_CONFIG).forEach(function(name){props.deleteProperty(laCursorKey_(name));});
  Logger.log('Backfill cursors reset; IDs and counters unchanged.');
}

/* Generic sheet API, with explicit allowlist and immutable ID columns.
 * POST {secret,action:'readTable',sheet:'Project',limit:100,offset:0}
 * POST {secret,action:'writeTable',sheet:'Project',row:2,changes:{'Project Name':'Example'}}
 * For new records omit row; this appends a row.
 */
function laAllowedSheet_(name) {
  if(!Object.prototype.hasOwnProperty.call(LA_ID_CONFIG,name))
    throw new Error('Unsupported database sheet: '+name);
  var s=laSpreadsheet_().getSheetByName(name);
  if(!s)throw new Error('Missing database sheet: '+name);
  return s;
}
/* ============================================================
 * MARKETING OPERATIONS API v2 — SHARED DATABASE SERVICES
 * - Actual Google Sheets dropdowns, including native Table columns
 * - Formula/derived column protection
 * - Validation, optimistic concurrency, relationship checks
 * - Calendar projection (read-only, no duplicated data)
 * ============================================================ */
var LA_V2 = {
  multi: {'Planner':['Platform'], 'Project':['Platforms']},
  derived: {
    'Planner':['Preference ID'],
    'Tracker':['Assigned Email','Days Remaining','Deadline Status','Final URL','Topic / Campaign','Platform','Publish Date'],
    'Operation Log':['Assigned To','Delay (Days)'],
    'Team Directory':['Display Name'],
    'Project':['[Help] Active Project']
  },
  dates: /(^|\s)(Date|Deadline|Follow-up|Follow Up)(\s|$)|^Publish Date$/i,
  cacheSeconds: 90
};
function laV2HeaderIndex_(headers, name) {
  var needle=normalizeHeader_(name);
  return headers.findIndex(function(h){return normalizeHeader_(h)===needle;});
}
function laV2RuleOptions_(rule) {
  if(!rule)return null;
  return plannerOptionsFromRule_(rule);
}
function laV2TableRules_(sheet, headers) {
  var result={};
  var url='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(sheet.getParent().getId())+
    '?includeGridData=false&fields='+encodeURIComponent('sheets(properties(sheetId),tables(range,columnProperties(columnIndex,columnName,columnType,dataValidationRule(condition(type,values(userEnteredValue))))))');
  try {
    var response=UrlFetchApp.fetch(url,{method:'get',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true});
    if(response.getResponseCode()<200||response.getResponseCode()>=300) {
      console.warn('Table metadata unavailable: '+response.getResponseCode());return result;
    }
    var payload=JSON.parse(response.getContentText()||'{}');
    var apiSheet=(payload.sheets||[]).filter(function(x){return x.properties&&x.properties.sheetId===sheet.getSheetId();})[0];
    (apiSheet&&apiSheet.tables||[]).forEach(function(table){
      (table.columnProperties||[]).forEach(function(column){
        var condition=column.dataValidationRule&&column.dataValidationRule.condition;
        if(!condition||['ONE_OF_LIST','ONE_OF_RANGE'].indexOf(condition.type)<0)return;
        var idx=laV2HeaderIndex_(headers,column.columnName);
        if(idx<0)return;
        if(condition.type==='ONE_OF_LIST') {
          result[idx]={options:(condition.values||[]).map(function(v){return String(v.userEnteredValue||'').trim();}).filter(Boolean),source:'table-column'};
        }
        // ONE_OF_RANGE: native table rule range references may be expressed as
        // formula strings; resolve only when a valid A1 reference is available.
        if(condition.type==='ONE_OF_RANGE'&&condition.values&&condition.values[0]) {
          var ref=String(condition.values[0].userEnteredValue||'').replace(/^=/,'');
          try {
            var r=sheet.getParent().getRange(ref);
            result[idx]={options:uniqueSorted_(r.getDisplayValues().reduce(function(a,b){return a.concat(b);},[])),source:'table-range'};
          }catch(ignore){console.warn('Unresolved native table dropdown range: '+ref);}
        }
      });
    });
  }catch(error){console.warn('Table metadata read failed: '+error.message);}
  return result;
}
function laV2SchemaUnlocked_(sheet) {
  var headers=getHeaders_(sheet,1);
  var first=2;
  var scan=Math.max(0,Math.min(80,sheet.getMaxRows()-1));
  var validations=scan?sheet.getRange(first,1,scan,headers.length).getDataValidations():[];
  var tableRules=laV2TableRules_(sheet,headers);
  var config=LA_ID_CONFIG[sheet.getName()];
  var derived=(LA_V2.derived[sheet.getName()]||[]).map(normalizeHeader_);
  var multis=(LA_V2.multi[sheet.getName()]||[]).map(normalizeHeader_);
  var fields=headers.map(function(name,index){
    if(!name)return {column:index+1,name:'',editable:false,hidden:true};
    var rule=null;
    for(var i=0;i<validations.length;i++)if(validations[i][index]){rule=validations[i][index];break;}
    var dropdown=tableRules[index]||null;
    if(!dropdown&&rule){var options=laV2RuleOptions_(rule);if(options!==null)dropdown={options:options,source:'cell-validation',allowInvalid:rule.getAllowInvalid()};}
    var isId=config&&index+1===config.idCol;
    var isDerived=derived.indexOf(normalizeHeader_(name))!==-1;
    return {column:index+1,name:name,editable:!isId&&!isDerived,id:!!isId,derived:isDerived,
      type:dropdown?'dropdown':LA_V2.dates.test(name)?'date':'text',
      multiple:multis.indexOf(normalizeHeader_(name))!==-1,
      options:dropdown?dropdown.options:undefined,
      dropdownSource:dropdown?dropdown.source:undefined,
      allowInvalid:dropdown?!!dropdown.allowInvalid:undefined};
  });
  return {ok:true,sheet:sheet.getName(),headers:headers,fields:fields,apiVersion:'marketing-operations-v2'};
}
function laGetSheetSchema_(body) {
  if(String(body.sheet||'')==='Ideas')return laIdeasSchema_();
  var sheet=laAllowedSheet_(String(body.sheet||''));
  var cache=CacheService.getScriptCache(),key='LA_SCHEMA_V2_'+sheet.getSheetId();
  // Rebuild the schema immediately when columns are added, removed or renamed.
  // This includes Tracker's optional Task Brief text column.
  if(!body.refresh){
    var cached=cache.get(key);
    if(cached){
      try {
        var cachedSchema=JSON.parse(cached);
        var currentHeaders=getHeaders_(sheet,1);
        if(JSON.stringify(cachedSchema.headers)===JSON.stringify(currentHeaders))return cachedSchema;
      } catch(ignore) { /* Invalid cache is rebuilt below. */ }
    }
  }
  var schema=laV2SchemaUnlocked_(sheet);
  var json=JSON.stringify(schema);
  if(json.length<95000)cache.put(key,json,LA_V2.cacheSeconds);
  return schema;
}
function laReadTable_(body) {
  if(String(body.sheet||'')==='Ideas')return laIdeasRead_(body);
  var sheet=laAllowedSheet_(String(body.sheet||''));
  var headers=getHeaders_(sheet,1);
  var offset=Math.max(0,Math.floor(Number(body.offset)||0));
  var limit=Math.min(500,Math.max(1,Math.floor(Number(body.limit)||100)));
  var last=sheet.getLastRow(),start=2+offset;
  var count=Math.max(0,Math.min(limit,last-start+1));
  var rows=count?sheet.getRange(start,1,count,headers.length).getDisplayValues().map(function(values,i){
    return {row:start+i,id:values[(LA_ID_CONFIG[sheet.getName()]||{idCol:1}).idCol-1],values:values};
  }).filter(function(r){return r.values.some(function(v){return String(v).trim()!=='';});}):[];
  var result={ok:true,sheet:sheet.getName(),headers:headers,rows:rows,offset:offset,limit:limit,lastRow:last,apiVersion:'marketing-operations-v2'};
  if(body.includeSchema)result.schema=laGetSheetSchema_({sheet:sheet.getName(),refresh:body.refreshSchema});
  return result;
}
function laV2Date_(value) {
  if(value===''||value===null||value===undefined)return '';
  if(value instanceof Date)return value;
  var m=String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m)return value;
  var d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]),12,0,0);
  if(d.getFullYear()!==Number(m[1])||d.getMonth()!==Number(m[2])-1||d.getDate()!==Number(m[3]))throw new Error('Invalid date: '+value);
  return d;
}
function laV2ValidateRef_(sheetName,header,value) {
  if(!value||typeof value!=='string')return;
  var target=null;
  if(sheetName==='Exhibition'&&normalizeHeader_(header)===normalizeHeader_('Campaign / Project ID'))target='Project';
  if(!target)return;
  var targetSheet=laAllowedSheet_(target),cfg=LA_ID_CONFIG[target],last=targetSheet.getLastRow();
  if(last<2)throw new Error('Referenced '+target+' ID does not exist: '+value);
  var ids=targetSheet.getRange(2,cfg.idCol,last-1,1).getDisplayValues();
  if(!ids.some(function(r){return String(r[0]).trim()===value.trim();}))throw new Error('Unknown '+target+' ID: '+value);
}
function laWriteTable_(body) {
  // Legacy table writers cannot modify coordinator-owned relationships.
  if(String(body.sheet||'')==='Planner'&&Object.keys(body.changes||{}).some(function(k){return ['creatorids','ugcdeliverableid'].indexOf(String(k).toLowerCase().replace(/[^a-z0-9]/g,''))>=0;}))throw Error('Use the relationship-safe Studio actions for creator and deliverable links.');
  if(String(body.sheet||'')==='Ideas')return laIdeasWrite_(body,'write');
  var sheet=laAllowedSheet_(String(body.sheet||''));
  var config=LA_ID_CONFIG[sheet.getName()];
  var changes=body.changes||{};
  var keys=Object.keys(changes);
  if(!keys.length)throw new Error('No changes supplied');
  var lock=laLock_();lock.waitLock(30000);
  try {
    var schema=laV2SchemaUnlocked_(sheet),headers=schema.headers;
    var last=sheet.getLastRow();
    var create=body.row===undefined||body.row===null||body.row==='';
    var row=create?last+1:Number(body.row);
    if(!Number.isInteger(row)||row<2||(!create&&row>last))throw new Error('Invalid row');
    if(row>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),row-sheet.getMaxRows());
    var existing= !create?sheet.getRange(row,1,1,headers.length).getDisplayValues()[0]:null;
    if(!create&&body.expectedId!==undefined&&String(existing[config.idCol-1])!==String(body.expectedId))throw new Error('Record changed or moved: ID mismatch; refresh before saving');
    if(!create&&body.expectedValues){
      Object.keys(body.expectedValues).forEach(function(key){
        var index=laV2HeaderIndex_(headers,key);
        if(index<0||String(existing[index])!==String(body.expectedValues[key]))throw new Error('Concurrent edit detected for '+key+'; refresh before saving');
      });
    }
    var prepared=keys.map(function(key){
      var idx=laV2HeaderIndex_(headers,key);
      if(idx<0)throw new Error('Unknown column: '+key);
      var field=schema.fields[idx];
      if(!field.editable)throw new Error('Protected column cannot be edited: '+key);
      if(!create&&sheet.getRange(row,idx+1).getFormula())throw new Error('Cannot overwrite formula: '+key);
      var value=changes[key];
      if(value===null||value===undefined)value='';
      if(Array.isArray(value)){
        if(!field.multiple)throw new Error('Multiple selection not allowed for '+key);
        value=uniqueSorted_(value);
      }
      if(field.options){
        var values=Array.isArray(value)?value:(field.multiple?String(value).split(',').map(function(v){return v.trim();}).filter(Boolean):[String(value)]);
        values.forEach(function(v){if(v&&!field.options.some(function(x){return String(x)===String(v);}))throw new Error('Invalid dropdown value for '+key+': '+v);});
        value=Array.isArray(value)?value.join(', '):value;
      }
      if(LA_V2.dates.test(key)&&value!=='')value=laV2Date_(value);
      if(typeof value==='string'&&/^[=+@\t\r]/.test(value))value="'"+value;
      laV2ValidateRef_(sheet.getName(),key,value);
      return {column:idx+1,value:value};
    });
    prepared.forEach(function(p){sheet.getRange(row,p.column).setValue(p.value);});
    laAssignIdsUnlocked_(sheet,row,1);
    if(sheet.getName()==='Tracker'){
      if(typeof olProcessApiTrackerWriteUnlocked_!=='function')throw new Error('OperationLog.gs missing processor');
      olProcessApiTrackerWriteUnlocked_(sheet,row);
    }
    SpreadsheetApp.flush();
    var values=sheet.getRange(row,1,1,headers.length).getDisplayValues()[0];
    return {ok:true,sheet:sheet.getName(),row:row,id:values[config.idCol-1],created:create,values:values,apiVersion:'marketing-operations-v2'};
  }finally{lock.releaseLock();}
}
function laReadCalendar_(body){
  var sources=[
    {sheet:'Planner',date:'Publish Date',title:'Topic / Campaign',id:'ID',kind:'publish'},
    {sheet:'Tracker',date:'Deadline',title:'Task Description',id:'Task ID',kind:'task-deadline'},
    {sheet:'Exhibition',date:'Start Date',title:'Event / Exhibition Name',id:'Exhibition ID',kind:'exhibition'},
    {sheet:'Project',date:'End Date',title:'Project Name',id:'Project ID',kind:'project-deadline'}
  ];
  var start=String(body.start||''),end=String(body.end||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||end<start)throw new Error('readCalendar requires start/end in YYYY-MM-DD');
  var days=Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000);
  if(days>93)throw new Error('Calendar range maximum is 93 days');
  var items=[],tz=Session.getScriptTimeZone();
  sources.forEach(function(src){
    var sh=laSpreadsheet_().getSheetByName(src.sheet);if(!sh||sh.getLastRow()<2)return;
    var headers=getHeaders_(sh,1),di=laV2HeaderIndex_(headers,src.date),ti=laV2HeaderIndex_(headers,src.title),ii=laV2HeaderIndex_(headers,src.id);
    if(di<0||ti<0||ii<0)return;
    var last=sh.getLastRow(),cols=[di,ti,ii];
    // Read only the three relevant columns rather than the entire wide sheet.
    var data=cols.map(function(c){return sh.getRange(2,c+1,last-1,1).getValues();});
    for(var i=0;i<last-1;i++){
      var d=data[0][i][0];if(!d)continue;
      var ds=d instanceof Date?Utilities.formatDate(d,tz,'yyyy-MM-dd'):String(d).trim();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(ds)||ds<start||ds>end)continue;
      if(!data[1][i][0])continue;
      items.push({date:ds,title:String(data[1][i][0]),id:String(data[2][i][0]||''),sheet:src.sheet,row:i+2,type:src.kind});
    }
  });
  items.sort(function(a,b){return a.date.localeCompare(b.date)||a.title.localeCompare(b.title);});
  return {ok:true,start:start,end:end,items:items,total:items.length};
}
function laApiDiagnostics_(){
  var ss=laSpreadsheet_(),checks=[];
  Object.keys(LA_ID_CONFIG).forEach(function(name){
    var s=ss.getSheetByName(name);
    checks.push({sheet:name,exists:!!s,idColumn:s?getHeaders_(s,1)[LA_ID_CONFIG[name].idCol-1]:null,lastRow:s?s.getLastRow():null});
  });
  var handlers=ScriptApp.getProjectTriggers().map(function(t){return t.getHandlerFunction();});
  return {ok:true,version:'marketing-operations-v2',sheets:checks,triggers:handlers,
    warnings:[handlers.indexOf('permanentIdOnEdit')!==-1?'Old duplicate permanentIdOnEdit trigger still installed':null,
      handlers.indexOf('laPermanentIdOnEdit')===-1?'laPermanentIdOnEdit trigger missing':null,
      handlers.indexOf('olTrackerOnEdit')===-1?'olTrackerOnEdit trigger missing':null].filter(Boolean)};
}

function runApiDiagnostics() {
  const result = laApiDiagnostics_();
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

/** CONTENT READINESS v1 — included at the end of the replacement Code.gs.
 * Keep MarketingOperationsV3.gs and OperationLog.gs in the existing project.
 * Run previewContentReadiness(), inspect its log, then setupContentReadiness().
 * Posted is ALWAYS manual. No title-based linking or task creation occurs.
 */
var LA_CR = {
 enabledKey:'LA_CONTENT_READINESS_ENABLED_V1',
 backupSheet:'Content Readiness Backup',
 statuses:['Please Assign','In Progress','Ready to Post','Posted'],
 done:['completed','done'],
 // Exact Workflow Stage values only. A combined Review & Publishing task
 // remains a prerequisite, because its approval work still matters.
 publishingStages:['publish','publishing','post','posting','publish content','post content','publish promotion'],
 handlers:['laCROnEdit','laCROnChange','reconcileContentReadiness']
};
function laCRNorm_(value){return String(value===null||value===undefined?'':value).trim().toLowerCase().replace(/\s+/g,' ');}
function laCRColumn_(headers,names){
 var hits=[];headers.forEach(function(h,i){if(names.map(laCRNorm_).indexOf(laCRNorm_(h))>=0)hits.push(i);});
 if(hits.length!==1)throw new Error('Readiness needs one unique column: '+names.join(' / '));
 return hits[0];
}
function laCRData_(){
 var ss=laSpreadsheet_(),planner=ss.getSheetByName('Planner'),tracker=ss.getSheetByName('Tracker');
 if(!planner||!tracker)throw new Error('Readiness needs Planner and Tracker tabs.');
 function read(sheet){var columns=sheet.getLastColumn(),count=Math.max(0,sheet.getLastRow()-1);return {sheet:sheet,headers:sheet.getRange(1,1,1,columns).getDisplayValues()[0],rows:count?sheet.getRange(2,1,count,columns).getDisplayValues():[]};}
 var p=read(planner),t=read(tracker);
 p.id=laCRColumn_(p.headers,['ID','Content ID']);p.status=laCRColumn_(p.headers,['Prior/Status']);
 t.id=laCRColumn_(t.headers,['Task ID']);t.ref=laCRColumn_(t.headers,['Content Reference / Planner Row']);t.type=laCRColumn_(t.headers,['Related Record Type']);t.status=laCRColumn_(t.headers,['Status']);t.stage=laCRColumn_(t.headers,['Workflow Stage']);
 p.formulas=p.rows.length?planner.getRange(2,p.status+1,p.rows.length,1).getFormulas():[];
 return {spreadsheet:ss,planner:p,tracker:t};
}
/** Pure calculation: testable without touching a spreadsheet. */
function laCRPlan_(data){
 var p=data.planner,t=data.tracker,parentCount={},taskCount={},groups={},issues=[];
 p.rows.forEach(function(row){var id=String(row[p.id]||'').trim();if(id)parentCount[id]=(parentCount[id]||0)+1;});
 t.rows.forEach(function(row){var id=String(row[t.id]||'').trim();if(id)taskCount[id]=(taskCount[id]||0)+1;});
 t.rows.forEach(function(row,index){
  var type=laCRNorm_(row[t.type]),ref=String(row[t.ref]||'').trim(),taskId=String(row[t.id]||'').trim();
  if(!taskId&&!ref&&!type)return;
  if(type!=='content')return; // Project and Exhibition tasks must never count.
  if(!ref||!parentCount[ref]){issues.push({taskId:taskId,row:index+2,reason:'Missing or unknown Content reference',reference:ref});return;}
  var group=groups[ref]||(groups[ref]={eligible:0,completed:0,linked:0,publishing:0,blocked:false});group.linked++;
  if(!taskId||taskCount[taskId]!==1){group.blocked=true;issues.push({taskId:taskId,row:index+2,reason:'Missing or duplicate Task ID',reference:ref});}
  if(LA_CR.publishingStages.indexOf(laCRNorm_(row[t.stage]))>=0){group.publishing++;return;}
  group.eligible++;if(LA_CR.done.indexOf(laCRNorm_(row[t.status]))>=0)group.completed++;
 });
 var changes=[],summary=[],blocked=[];
 p.rows.forEach(function(row,index){
  var id=String(row[p.id]||'').trim();if(!id)return;
  var current=String(row[p.status]||''),group=groups[id]||{eligible:0,completed:0,linked:0,publishing:0,blocked:false};
  var reason=parentCount[id]!==1?'Duplicate Content ID':p.formulas[index]&&p.formulas[index][0]?'Status contains a formula':'';
  if(reason){blocked.push({id:id,row:index+2,reason:reason});return;}
  var posted=laCRNorm_(current)==='posted';
  var next=posted?'Posted':group.blocked?'In Progress':!group.eligible?'Please Assign':group.completed===group.eligible?'Ready to Post':'In Progress';
  var item={id:id,row:index+2,oldStatus:current,newStatus:next,completed:group.completed,total:group.eligible,linkedTasks:group.linked,excludedPublishing:group.publishing,percent:group.eligible?Math.round(100*group.completed/group.eligible):0};
  summary.push(item);if(current!==next)changes.push(item);
 });
 return {changes:changes,summary:summary,issues:issues,blocked:blocked};
}
function previewContentReadiness(){var report=laCRPlan_(laCRData_());Logger.log(JSON.stringify(report,null,2));return report;}
function laCRApplyUnlocked_(data){
 var report=laCRPlan_(data),sheet=data.planner.sheet,column=data.planner.status+1;
 // Write only changed cells; retain Posted, formulas and all other columns.
 report.changes.forEach(function(change){sheet.getRange(change.row,column).setValue(change.newStatus);});
 SpreadsheetApp.flush();
 return {updated:report.changes.length,issues:report.issues,blocked:report.blocked,summary:report.summary};
}
function laCREnabled_(){return PropertiesService.getScriptProperties().getProperty(LA_CR.enabledKey)==='true';}
function reconcileContentReadiness(){
 if(!laCREnabled_())return {enabled:false,updated:0};
 var lock=laLock_();lock.waitLock(30000);
 try{return laCRApplyUnlocked_(laCRData_());}finally{lock.releaseLock();}
}
function laCRBackupUnlocked_(data){
 var ss=data.spreadsheet,p=data.planner;
 // Preserve the first pre-migration snapshot; never replace it on reruns.
 if(ss.getSheetByName(LA_CR.backupSheet))return;
 var backup=ss.insertSheet(LA_CR.backupSheet),values=[['Saved at','Planner row','Content ID','Original Prior/Status','Original formula']];
 function literal(value){var text=String(value||'');return /^[=+@\t\r]/.test(text)?"'"+text:text;}
 var stamp=new Date().toISOString();
 p.rows.forEach(function(row,i){if(String(row[p.id]||'').trim())values.push([stamp,i+2,literal(row[p.id]),literal(row[p.status]),literal(p.formulas[i]&&p.formulas[i][0])]);});
 backup.getRange(1,1,values.length,values[0].length).setValues(values);backup.setFrozenRows(1);
}
/** Run once after reviewing previewContentReadiness(). Safe to rerun. */
function setupContentReadiness(){
 var lock=laLock_();lock.waitLock(30000);var report;
 try{
  var data=laCRData_(),preview=laCRPlan_(data);
  if(preview.blocked.length)throw new Error('Resolve duplicate Content IDs / status formulas first. Run previewContentReadiness() for details.');
  laCRBackupUnlocked_(data);
  var rule=SpreadsheetApp.newDataValidation().requireValueInList(LA_CR.statuses,true).setAllowInvalid(false).build();
  var count=data.planner.sheet.getMaxRows()-1;
  if(count>0)data.planner.sheet.getRange(2,data.planner.status+1,count,1).setDataValidation(rule);
  report=laCRApplyUnlocked_(data);
  PropertiesService.getScriptProperties().setProperty(LA_CR.enabledKey,'true');
 }finally{lock.releaseLock();}
 // Remove only this feature's own triggers; keep ID and Operation Log triggers.
 ScriptApp.getProjectTriggers().forEach(function(trigger){if(LA_CR.handlers.indexOf(trigger.getHandlerFunction())>=0)ScriptApp.deleteTrigger(trigger);});
 var ss=laSpreadsheet_();
 ScriptApp.newTrigger('laCROnEdit').forSpreadsheet(ss).onEdit().create();
 ScriptApp.newTrigger('laCROnChange').forSpreadsheet(ss).onChange().create();
 ScriptApp.newTrigger('reconcileContentReadiness').timeBased().everyMinutes(5).create();
 Logger.log(JSON.stringify({ok:true,backup:LA_CR.backupSheet,updated:report.updated,issues:report.issues},null,2));return report;
}
function disableContentReadiness(){
 PropertiesService.getScriptProperties().setProperty(LA_CR.enabledKey,'false');
 ScriptApp.getProjectTriggers().forEach(function(trigger){if(LA_CR.handlers.indexOf(trigger.getHandlerFunction())>=0)ScriptApp.deleteTrigger(trigger);});
 Logger.log('Readiness disabled. Existing values, backup and other triggers are unchanged.');
}
function laCROnEdit(event){
 if(!laCREnabled_()||!event||!event.range)return;
 var sheet=event.range.getSheet(),name=sheet.getName();if(name!=='Planner'&&name!=='Tracker')return;
 var lock=laLock_();lock.waitLock(30000);
 try{
  // Direct edits may run before the existing permanent-ID trigger.
  var first=Math.max(2,event.range.getRow()),last=Math.min(sheet.getLastRow(),event.range.getLastRow());
  if(last>=first)laAssignIdsUnlocked_(sheet,first,last-first+1);
  return laCRApplyUnlocked_(laCRData_());
 }finally{lock.releaseLock();}
}
function laCROnChange(event){
 if(!event||['REMOVE_ROW','INSERT_ROW','REMOVE_COLUMN','INSERT_COLUMN','OTHER'].indexOf(event.changeType)<0)return;
 return reconcileContentReadiness();
}
/** Called only AFTER the original API write releases its own lock.
 * Google does not run onEdit for script/API writes, so this hook is required.
 * A reconciliation failure never disguises a successful original write.
 */
function laCRAfterApiWrite_(body,result){
 if(!laCREnabled_()||!result||result.ok===false)return result;
 var action=String(body.action||''),writeActions=['write','writeTable','v3.writeRecord','v4.writeRecord','v3.createTrackerTask','v3.convertIdeaToPlanner'];
 if(writeActions.indexOf(action)<0)return result;
 var source=/TrackerTask/.test(action)?'Tracker':action==='write'||/convertIdeaToPlanner/.test(action)?'Planner':body.sheet||'';
 if(source!=='Planner'&&source!=='Tracker')return result;
 try{
  var update=reconcileContentReadiness();result.contentReadiness={updated:update.updated,issues:update.issues,blocked:update.blocked};
  if(source==='Planner'&&result.values&&result.row){var sheet=laSpreadsheet_().getSheetByName('Planner');result.values=sheet.getRange(result.row,1,1,sheet.getLastColumn()).getDisplayValues()[0];}
 }catch(error){result.contentReadiness={pending:true,error:String(error.message||error)};Logger.log('Readiness reconciliation pending: '+String(error.message||error));}
 return result;
}


/* ============================================================
 * IDEATION API — additive upgrade, 2026-10-28
 * No new spreadsheet or board sheets. Layouts stay in Planner.
 * All actions use the existing authorized doPost entry point.
 * ============================================================ */
var LA_IDEAS = {
 version:'ideation-v1',
 headers:['Idea ID','Created Date','Idea Title','Description','Suggested By','Campaign ID','Content Type','Platform','Priority','Evaluation Status','Assigned To','Planned Publish Date','Content ID','Reference Link','Remarks','Board ID','Idea Group','Updated At','Archived At'],
 system:['Idea ID','Created Date','Updated At','Archived At'],
 requestPrefix:'LA_IDEAS_REQUEST_', requestLimit:100
};
function laIdeasSchema_(){
 var sheet=laAllowedSheet_('Ideas'),schema=laV2SchemaUnlocked_(sheet);
 LA_IDEAS.headers.forEach(function(name){if(schema.headers.indexOf(name)<0)throw new Error('Ideas is missing column: '+name);});
 schema.fields=schema.fields.map(function(field){
  if(LA_IDEAS.system.indexOf(field.name)>=0){field.editable=false;field.system=true;}
  return field;
 });
 schema.apiVersion=LA_IDEAS.version;
 return schema;
}
function laIdeasDispatch_(body){
 var action=String(body.action||''),sheet=String(body.sheet||'');
 if(action==='ideas.capabilities')return {ok:true,apiVersion:LA_IDEAS.version,actions:['ideas.read','ideas.write','ideas.archive','ideas.restore'],automaticTimestamps:true,boardsStoredIn:'Planner database',requireRequestId:true};
 if(action==='ideas.read'||sheet==='Ideas'&&['readTable','v3.readRecords','v4.readRecords'].indexOf(action)>=0)return laIdeasRead_(body);
 if(action==='getSheetSchema'&&sheet==='Ideas')return laIdeasSchema_();
 if(action==='ideas.write'||sheet==='Ideas'&&['writeTable','v3.writeRecord','v4.writeRecord'].indexOf(action)>=0)return laIdeasWrite_(body,'write');
 if(action==='ideas.archive')return laIdeasWrite_(body,'archive');
 if(action==='ideas.restore')return laIdeasWrite_(body,'restore');
 return null;
}
function laIdeasRows_(){
 var sheet=laAllowedSheet_('Ideas'),headers=getHeaders_(sheet,1),last=sheet.getLastRow();
 if(last<2)return [];
 var range=sheet.getRange(2,1,last-1,headers.length),raw=range.getValues(),display=range.getDisplayValues();
 return raw.map(function(values,i){return {row:i+2,id:String(values[0]||'').trim(),values:display[i],raw:values};}).filter(function(row){return row.values.some(function(value){return String(value).trim()!=='';});});
}
function laIdeasISO_(value){return value instanceof Date?value.toISOString():String(value||'');}
function laIdeasPublicRow_(row,headers){
 var rawDates={};headers.forEach(function(header,index){if(row.raw[index] instanceof Date)rawDates[header]=row.raw[index].toISOString();});
 return {row:row.row,id:row.id,values:row.values,rawDates:rawDates,updatedAt:laIdeasISO_(row.raw[headers.indexOf('Updated At')])};
}
function laIdeasRead_(body){
 var schema=laIdeasSchema_(),headers=schema.headers,rows=laIdeasRows_(),filters=body.filters||{},search=String(body.search||body.q||'').trim().toLowerCase();
 var archive=headers.indexOf('Archived At'),mode=String(body.archiveMode||((body.includeArchived===true||body.includeArchived==='true')?'all':'active'));
 if(['active','archived','all'].indexOf(mode)<0)throw new Error('archiveMode must be active, archived or all.');
 var allowed=['Board ID','Idea Group','Evaluation Status','Campaign ID','Assigned To','Priority','Content Type','Platform'];
 Object.keys(filters).forEach(function(key){if(allowed.indexOf(key)<0)throw new Error('Unsupported idea filter: '+key);});
 if(body.boardId!==undefined)filters['Board ID']=body.boardId;
 if(body.ideaGroup!==undefined)filters['Idea Group']=body.ideaGroup;
 rows=rows.filter(function(row){
  var archived=String(row.raw[archive]||'').trim()!=='';
  if(mode==='active'&&archived||mode==='archived'&&!archived)return false;
  if(search&&!row.values.join(' ').toLowerCase().includes(search))return false;
  return Object.keys(filters).every(function(key){
   var wanted=Array.isArray(filters[key])?filters[key]:[filters[key]];
   if(!wanted.length)return true;
   var current=String(row.values[headers.indexOf(key)]||'');
   return wanted.some(function(value){return key==='Platform'?current.split(',').map(function(v){return v.trim();}).indexOf(String(value))>=0:current===String(value);});
  });
 });
 var sort=body.sort||{},sortIndex=headers.indexOf(String(sort.field||''));
 if(sortIndex>=0)rows.sort(function(a,b){var x=a.raw[sortIndex],y=b.raw[sortIndex],direction=sort.direction==='desc'?-1:1;return direction*(x instanceof Date&&y instanceof Date?x.getTime()-y.getTime():String(x||'').localeCompare(String(y||'')))||a.row-b.row;});
 var offset=Math.max(0,Math.floor(Number(body.offset)||0)),limit=Math.min(200,Math.max(1,Math.floor(Number(body.limit)||50))),total=rows.length;
 return {ok:true,sheet:'Ideas',apiVersion:LA_IDEAS.version,headers:headers,schema:schema,rows:rows.slice(offset,offset+limit).map(function(row){return laIdeasPublicRow_(row,headers);}),total:total,offset:offset,limit:limit,lastRow:laAllowedSheet_('Ideas').getLastRow(),nextOffset:offset+limit<total?offset+limit:null};
}
function laIdeasStable_(value){
 if(Array.isArray(value))return '['+value.map(laIdeasStable_).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(function(key){return JSON.stringify(key)+':'+laIdeasStable_(value[key]);}).join(',')+'}';
 return JSON.stringify(value);
}
function laIdeasHash_(value){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value).map(function(byte){return ('0'+(byte&255).toString(16)).slice(-2);}).join('');}
function laIdeasRequest_(body,mode){
 var id=String(body.requestId||'');if(!/^[A-Za-z0-9_-]{16,128}$/.test(id))throw new Error('Supply a unique requestId of 16–128 letters, numbers, hyphens or underscores. Reuse it when retrying the same request.');
 var clean={};Object.keys(body).forEach(function(key){if(['secret','apiKey','requestId'].indexOf(key)<0)clean[key]=body[key];});
 return {key:LA_IDEAS.requestPrefix+laIdeasHash_(id),fingerprint:laIdeasHash_(laIdeasStable_({mode:mode,body:clean}))};
}
function laIdeasReplay_(saved,request,headers){
 if(saved.fingerprint!==request.fingerprint)throw new Error('This requestId belongs to a different operation.');
 if(saved.state!=='succeeded')throw new Error('The previous attempt needs inspection. Do not retry with a new requestId until its sheet row has been checked.');
 var row=laIdeasRows_().find(function(row){return row.id===saved.id;});if(!row)throw new Error('The saved idea no longer exists.');
 return {ok:true,sheet:'Ideas',apiVersion:LA_IDEAS.version,replayed:true,created:saved.created,...laIdeasPublicRow_(row,headers)};
}
function laIdeasPruneRequests_(props){
 var all=props.getProperties(),keys=Object.keys(all).filter(function(key){return key.indexOf(LA_IDEAS.requestPrefix)===0;});
 // Pending requests are retained for inspection; never silently permit re-execution.
 var complete=keys.map(function(key){try{return {key:key,data:JSON.parse(all[key])};}catch(_){return null;}}).filter(function(item){return item&&item.data.state==='succeeded';}).sort(function(a,b){return a.data.time-b.data.time;});
 var excess=keys.length-LA_IDEAS.requestLimit;
 for(var i=0;i<excess&&i<complete.length;i++)props.deleteProperty(complete[i].key);
}
function laIdeasWrite_(body,mode){
 var lock=laLock_();lock.waitLock(30000);
 try{
  var sheet=laAllowedSheet_('Ideas'),schema=laIdeasSchema_(),headers=schema.headers,request=laIdeasRequest_(body,mode),props=PropertiesService.getScriptProperties(),saved=props.getProperty(request.key);
  if(saved)return laIdeasReplay_(JSON.parse(saved),request,headers);
  var id=String(body.id||body.expectedId||'').trim(),rows=laIdeasRows_(),row=id?rows.find(function(item){return item.id===id;}):null;
  if(id&&!row)throw new Error('Idea ID not found. Refresh the board.');
  if(id&&rows.filter(function(item){return item.id===id;}).length!==1)throw new Error('Duplicate Idea IDs need repair before editing.');
  if(row&&body.row!==undefined&&Number(body.row)!==row.row)throw new Error('Idea moved to a different row. Refresh before saving.');
  if(!id&&body.row!==undefined){row=rows.find(function(item){return item.row===Number(body.row);});if(!row)throw new Error('Idea row not found.');id=row.id;if(!id)throw new Error('This row needs a permanent Idea ID before editing.');}
  var create=!row;
  if(mode!=='write'&&create)throw new Error('Archive and restore require an existing Idea ID.');
  if(row&&body.expectedUpdatedAt!==undefined&&String(body.expectedUpdatedAt)!==laIdeasISO_(row.raw[headers.indexOf('Updated At')]))throw new Error('Another user changed this idea. Refresh before saving.');
  if(row&&body.expectedValues)Object.keys(body.expectedValues).forEach(function(key){var index=headers.indexOf(key);if(index<0||String(row.values[index])!==String(body.expectedValues[key]))throw new Error('Another user changed '+key+'. Refresh before saving.');});
  if(row&&mode==='write'&&row.raw[headers.indexOf('Archived At')])throw new Error('Restore this archived idea before editing.');
  var changes=body.changes||{},keys=Object.keys(changes),prepared=[];
  if(mode==='write'&&!keys.length)throw new Error('No idea changes supplied.');
  if(mode!=='write'&&keys.length)throw new Error('Archive and restore do not accept content changes.');
  keys.forEach(function(key){
   var index=headers.indexOf(key);if(index<0)throw new Error('Unknown Ideas column: '+key);
   var field=schema.fields[index];if(!field.editable||LA_IDEAS.system.indexOf(key)>=0)throw new Error('System field cannot be edited: '+key);
   var value=changes[key];if(value===null||value===undefined)value='';
   if(Array.isArray(value)){if(!field.multiple)throw new Error('Multiple selection is not enabled for '+key);value=uniqueSorted_(value).join(', ');}
   if(typeof value!=='string'&&typeof value!=='number')throw new Error('Invalid value for '+key);
   if(String(value).length>8000)throw new Error(key+' is too long.');
   if(field.options&&value!==''){var selected=field.multiple?String(value).split(',').map(function(v){return v.trim();}):[String(value)];selected.forEach(function(v){if(field.options.indexOf(v)<0)throw new Error('Invalid dropdown value for '+key+': '+v);});}
   if(key==='Planned Publish Date'&&value!==''){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value)))throw new Error('Use YYYY-MM-DD for Planned Publish Date.');value=laV2Date_(value);}
   if(key==='Board ID'&&value!==''&&!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(String(value)))throw new Error('Use a permanent Board ID, for example BRD001.');
   if(key==='Idea Group'&&String(value).length>120)throw new Error('Idea Group must be 120 characters or fewer.');
   if(typeof value==='string'&&/^\s*[=+@\t\r]/.test(value))value="'"+value;
   prepared.push({index:index,value:value});
  });
  function resulting(key){var change=prepared.find(function(item){return item.index===headers.indexOf(key);});return change?change.value:row?row.raw[headers.indexOf(key)]:'';}
  if(mode==='write'&&!String(resulting('Idea Title')||'').trim())throw new Error('Idea Title is required.');
  if(mode==='write'&&resulting('Idea Group')&&!resulting('Board ID'))throw new Error('Select a board before assigning an Idea Group.');
  var target=create?sheet.getLastRow()+1:row.row,now=new Date();
  prepared.push({index:headers.indexOf('Updated At'),value:now});
  if(create)prepared.push({index:headers.indexOf('Created Date'),value:now});
  if(mode==='archive')prepared.push({index:headers.indexOf('Archived At'),value:now});
  if(mode==='restore')prepared.push({index:headers.indexOf('Archived At'),value:''});
  prepared.forEach(function(item){if(target<=sheet.getMaxRows()&&sheet.getRange(target,item.index+1).getFormula())throw new Error('Cannot overwrite a formula in '+headers[item.index]);});
  if(target>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),target-sheet.getMaxRows());
  props.setProperty(request.key,JSON.stringify({state:'pending',fingerprint:request.fingerprint,time:now.getTime(),row:target,mode:mode}));
  try{
   prepared.forEach(function(item){sheet.getRange(target,item.index+1).setValue(item.value);});
   laAssignIdsUnlocked_(sheet,target,1);SpreadsheetApp.flush();
   var current=laIdeasRows_().find(function(item){return item.row===target;});if(!current||!current.id)throw new Error('Permanent Idea ID was not confirmed.');
   props.setProperty(request.key,JSON.stringify({state:'succeeded',fingerprint:request.fingerprint,time:now.getTime(),id:current.id,created:create}));
   laIdeasPruneRequests_(props);
   return {ok:true,sheet:'Ideas',apiVersion:LA_IDEAS.version,created:create,...laIdeasPublicRow_(current,headers)};
  }catch(error){throw new Error('Idea save needs inspection before retrying. '+String(error.message||error));}
 }finally{lock.releaseLock();}
}
function previewIdeationUpgrade(){var schema=laIdeasSchema_();var output={ok:true,sheet:'Ideas',headers:schema.headers,systemFields:LA_IDEAS.system,changes:'Set timestamp formats and remove inherited dropdown validation from automatic timestamp columns only. Install an Ideas edit handler only if no compatible handler exists. No idea values or statuses are changed.'};Logger.log(JSON.stringify(output,null,2));return output;}
function setupIdeationUpgrade(){
 var lock=laLock_();lock.waitLock(30000);
 try{
  var sheet=laAllowedSheet_('Ideas'),schema=laIdeasSchema_(),count=sheet.getMaxRows()-1;
  if(count>0){
   ['Updated At','Archived At'].forEach(function(header){sheet.getRange(2,schema.headers.indexOf(header)+1,count,1).clearDataValidations();});
   ['Updated At','Archived At'].forEach(function(header){sheet.getRange(2,schema.headers.indexOf(header)+1,count,1).setNumberFormat('yyyy-mm-dd hh:mm:ss');});
  }
  CacheService.getScriptCache().remove('LA_SCHEMA_V2_'+sheet.getSheetId());
 }finally{lock.releaseLock();}
 var handlers=ScriptApp.getProjectTriggers().map(function(trigger){return trigger.getHandlerFunction();});
 if(handlers.indexOf('laPermanentIdOnEdit')<0&&handlers.indexOf('laIdeasOnEdit')<0)ScriptApp.newTrigger('laIdeasOnEdit').forSpreadsheet(laSpreadsheet_()).onEdit().create();
 Logger.log('Ideation upgrade ready. Existing triggers, idea records, IDs and other sheets retained.');
}
function laIdeasOnEdit(event){
 if(!event||!event.range||event.range.getSheet().getName()!=='Ideas')return;
 var sheet=event.range.getSheet(),headers=getHeaders_(sheet,1),first=Math.max(2,event.range.getRow()),last=Math.min(sheet.getLastRow(),event.range.getLastRow());
 if(last<first)return;
 var edited=headers.slice(event.range.getColumn()-1,event.range.getLastColumn());
 if(!edited.some(function(header){return LA_IDEAS.system.indexOf(header)<0;}))return;
 var lock=laLock_();lock.waitLock(30000);
 try{
  laAssignIdsUnlocked_(sheet,first,last-first+1);var now=new Date();
  for(var row=first;row<=last;row++){
   if(!String(sheet.getRange(row,headers.indexOf('Idea Title')+1).getValue()||'').trim())continue;
   ['Created Date','Updated At'].forEach(function(header){var cell=sheet.getRange(row,headers.indexOf(header)+1);if(cell.getFormula())return;if(header==='Updated At'||!cell.getValue())cell.setValue(now);});
  }
 }finally{lock.releaseLock();}
}
function setKpiAccess() {
  PropertiesService.getScriptProperties().setProperty(
    'KPI_ACCESS_JSON',
    JSON.stringify({
      'bass@localalike.com': 'admin'
    })
  );
}
function readPlannerSecret() {
  console.log(
    PropertiesService.getScriptProperties()
      .getProperty('PLANNER_WRITE_SECRET')
  );
}
/** LOCAL ALIKE — Tracker → Operation Log automation
 * Add as a NEW file named OperationLog.gs in the same Apps Script project.
 * Requires Code.gs functions: laSpreadsheet_, laLock_, laAssignIdsUnlocked_.
 * The script does not overwrite formula columns F or J in Operation Log.
 * No incidents are invented for historical changes.
 */
var OL = {
  tracker:'Tracker', log:'Operation Log',
  snapshotPrefix:'LA_OL_TRACKER_',
  statusDone:['completed','done'],
  revision:['revision required','revision','needs revision'],
  returned:['returned','reopened','re-opened','rebound','returned task'],
  maxEditRows:100
};
function olKey_(taskId){return OL.snapshotPrefix+String(taskId);}
function olDate_(v){
  if(!v)return '';
  var d=v instanceof Date?v:new Date(v);
  return isNaN(d.getTime())?'':Utilities.formatDate(d,Session.getScriptTimeZone(),'yyyy-MM-dd');
}
function olSnap_(row){
  var headers=getHeaders_(laSpreadsheet_().getSheetByName(OL.tracker),1);
  function value(name){var i=laV2HeaderIndex_(headers,name);return i<0?'':row[i];}
  return {id:String(value('Task ID')||'').trim(),content:String(value('Content Reference / Planner Row')||'').trim(),
    relatedType:String(value('Related Record Type')||'').trim(),assigned:String(value('Assigned To')||'').trim(),
    deadline:olDate_(value('Deadline')),status:String(value('Status')||'').trim(),completed:olDate_(value('Completed Date'))};
}
function olReadSnapshot_(id){
  var value=PropertiesService.getScriptProperties().getProperty(olKey_(id));
  if(!value)return null;
  try{return JSON.parse(value);}catch(e){return null;}
}
function olSaveSnapshot_(snapshot){
  PropertiesService.getScriptProperties().setProperty(olKey_(snapshot.id),JSON.stringify(snapshot));
}
function olStatus_(s){return String(s||'').trim().toLowerCase();}
function olContains_(values,s){return values.indexOf(olStatus_(s))>=0;}
function olDays_(a,b){
  if(!a||!b)return 0;
  return Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
}
/** Find a free incident row by actual incident fields, not getLastRow().
 * Formula-driven columns F and J may extend through 1000+ rows.
 * A:E are enough to detect existing incident data; we also check G:I and K:Q
 * to avoid writing over partially populated rows.
 */
function olNextAvailableLogRow_(sheet) {
  var last = Math.max(2, sheet.getLastRow());
  var chunk = 300;
  for (var start = 2; start <= last; start += chunk) {
    var count = Math.min(chunk, last - start + 1);
    var data = sheet.getRange(start, 1, count, 17).getValues();
    for (var i = 0; i < data.length; i++) {
      var v = data[i];
      var occupied = false;
      for (var c = 0; c < 17; c++) {
        if (c === 5 || c === 9) continue; // F and J: formula outputs
        if (v[c] !== '' && v[c] !== null) { occupied = true; break; }
      }
      if (!occupied) return start + i;
    }
  }
  return last + 1;
}

function olAppendIssue_(tracker, current, type, original, revised, description){
  var log=laSpreadsheet_().getSheetByName(OL.log);
  if(!log)throw new Error('Operation Log tab missing');
  var row=olNextAvailableLogRow_(log);
  if(row>log.getMaxRows())log.insertRowsAfter(log.getMaxRows(),1);
  // A:Q: A LOG ID, B Date, C Content ID, D Task ID, E Type,
  // F Assigned To [ARRAYFORMULA], G Reported By, H Original Deadline,
  // I Revised Deadline, J Delay [ARRAYFORMULA], K Description,
  // L Reason, M Action, N Resolution Status, O Resolved Date,
  // P Impact, Q Remarks.
  log.getRange(row,2,1,4).setValues([[new Date(),current.content,current.id,type]]);
  log.getRange(row,7,1,3).setValues([['',original?new Date(original+'T12:00:00'): '',revised?new Date(revised+'T12:00:00'):'']]);
  log.getRange(row,11,1,7).setValues([[description,'','Review and resolve','Open','','','Automatically created from Tracker']]);
  laAssignIdsUnlocked_(log,row,1);
  return row;
}
function olProcessTrackerRowUnlocked_(sheet,row){
  if(row<2||row>sheet.getLastRow())return {created:0,reason:'out-of-range'};
  var values=sheet.getRange(row,1,1,sheet.getLastColumn()).getValues()[0];
  var now=olSnap_(values);
  if(!now.id)return {created:0,reason:'missing-task-id'};
  var before=olReadSnapshot_(now.id);
  if(!before||before.relatedType===undefined){olSaveSnapshot_(now);return {created:0,reason:'baseline-initialized'};}
  var created=0;
  if(before.deadline&&now.deadline&&olDays_(before.deadline,now.deadline)>0){
    olAppendIssue_(sheet,now,'Deadline Delay',before.deadline,now.deadline,'Task deadline extended (deadline-change incident)');created++;
  }
  if(olStatus_(before.status)!==olStatus_(now.status)){
    if(olContains_(OL.revision,now.status)){
      olAppendIssue_(sheet,now,'Revision Required',before.deadline,now.deadline,'Task moved to revision status');created++;
    }else if(olContains_(OL.returned,now.status)||
      (olContains_(OL.statusDone,before.status)&&!olContains_(OL.statusDone,now.status))){
      olAppendIssue_(sheet,now,'Rebound / Returned Task',before.deadline,now.deadline,'Completed task reopened or returned');created++;
    }
  }
  if(!before.completed&&now.completed&&now.deadline&&olDays_(now.deadline,now.completed)>0){
    olAppendIssue_(sheet,now,'Deadline Delay',now.deadline,now.completed,'Task completed after revised/current deadline (late-completion incident)');created++;
  }
  olSaveSnapshot_(now);
  return {created:created,taskId:now.id};
}
/** Install this additional on-edit trigger once. It coexists with laPermanentIdOnEdit. */
function olInstallTrigger(){
  var ss=laSpreadsheet_();
  ScriptApp.getProjectTriggers().forEach(function(t){
    if(t.getHandlerFunction()==='olTrackerOnEdit')ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('olTrackerOnEdit').forSpreadsheet(ss).onEdit().create();
  Logger.log('Operation Log trigger installed');
}
function olTrackerOnEdit(e){
  if(!e||!e.range||e.range.getSheet().getName()!==OL.tracker)return;
  var sheet=e.range.getSheet(),first=Math.max(2,e.range.getRow());
  var last=Math.min(sheet.getLastRow(),e.range.getLastRow());
  if(last<first)return;
  if(last-first+1>OL.maxEditRows)throw new Error('Too many Tracker rows edited at once; process in smaller batches.');
  var lock=laLock_();lock.waitLock(30000);
  try{
    // Trigger ordering is not guaranteed: ensure Tracker ID exists first.
    laAssignIdsUnlocked_(sheet,first,last-first+1);
    for(var row=first;row<=last;row++)olProcessTrackerRowUnlocked_(sheet,row);
  }finally{lock.releaseLock();}
}
/** Call this from laWriteTable_ AFTER the Tracker row has been written,
 * while the API's script lock is still held. Do NOT call olTrackerOnEdit manually.
 * Usage: if(sheet.getName()==='Tracker')olProcessTrackerRowUnlocked_(sheet,row);
 */
function olProcessApiTrackerWriteUnlocked_(sheet,row){
  if(sheet.getName()!=='Tracker')return {created:0};
  return olProcessTrackerRowUnlocked_(sheet,row);
}
/** Establish baseline for EXISTING Tracker records. Safe: creates no incidents.
 * Run once before relying on incident detection; repeat if needed.
 */
function olInitializeTrackerBaseline(){
  var sheet=laSpreadsheet_().getSheetByName(OL.tracker);
  if(!sheet)throw new Error('Tracker tab missing');
  var last=sheet.getLastRow(),props=PropertiesService.getScriptProperties();
  var cursor=Number(props.getProperty('LA_OL_BASELINE_CURSOR')||2);
  var end=Math.min(last,cursor+199);
  if(cursor>last){Logger.log('Baseline completed');return;}
  var lock=laLock_();lock.waitLock(30000);
  try{
    laAssignIdsUnlocked_(sheet,cursor,end-cursor+1);
    var data=sheet.getRange(cursor,1,end-cursor+1,sheet.getLastColumn()).getValues();
    var created=0;
    data.forEach(function(values){
      var snap=olSnap_(values);
      if(snap.id&&!olReadSnapshot_(snap.id)){olSaveSnapshot_(snap);created++;}
    });
    props.setProperty('LA_OL_BASELINE_CURSOR',String(end+1));
    Logger.log('Baseline rows '+cursor+'–'+end+'; saved '+created+' snapshots.');
  }finally{lock.releaseLock();}
}
/** Update an incident resolution, without touching formula columns F or J.
 * Can be called from API when issue is resolved.
 */
function olResolveIssue(logId,remarks){
  var lock=laLock_();lock.waitLock(30000);
  try{
    var sheet=laSpreadsheet_().getSheetByName(OL.log);
    var last=sheet.getLastRow();if(last<2)throw new Error('No incidents');
    var ids=sheet.getRange(2,1,last-1,1).getDisplayValues();
    var index=ids.findIndex(function(r){return r[0]===String(logId);});
    if(index<0)throw new Error('Log ID not found: '+logId);
    var row=index+2;
    sheet.getRange(row,14).setValue('Resolved');
    sheet.getRange(row,15).setValue(new Date());
    if(remarks!==undefined)sheet.getRange(row,17).setValue(String(remarks));
    return {ok:true,row:row,id:logId};
  }finally{lock.releaseLock();}
}

/** One-time migration: move existing incidents from distant rows (e.g. 1001+)
 * to the earliest free visible rows. PRESERVES Log IDs and formulas in F/J.
 * Back up the spreadsheet first. Run once after replacing this file.
 * Never moves rows 2–999; only moves incidents at or after row 1000.
 */
function olMoveExistingLogsToTop() {
  var lock = laLock_(); lock.waitLock(30000);
  try {
    var log = laSpreadsheet_().getSheetByName(OL.log);
    if (!log) throw new Error('Operation Log tab missing');
    var last = log.getLastRow();
    if (last < 1000) { Logger.log('No distant records to move.'); return; }
    var source = log.getRange(1000, 1, last - 999, 17).getValues();
    var moved = 0;
    for (var i = 0; i < source.length; i++) {
      var v = source[i];
      if (!String(v[0] || '').trim()) continue; // only identified incidents
      var sourceRow = i + 1000;
      var destination = olNextAvailableLogRow_(log);
      if (destination >= sourceRow) continue;
      // Copy only non-formula-managed columns.
      log.getRange(destination, 1, 1, 5).setValues([v.slice(0, 5)]);
      log.getRange(destination, 7, 1, 3).setValues([v.slice(6, 9)]);
      log.getRange(destination, 11, 1, 7).setValues([v.slice(10, 17)]);
      SpreadsheetApp.flush();
      // Clear source only after successful copy, never touch F/J formulas.
      log.getRange(sourceRow, 1, 1, 5).clearContent();
      log.getRange(sourceRow, 7, 1, 3).clearContent();
      log.getRange(sourceRow, 11, 1, 7).clearContent();
      moved++;
      Logger.log('Moved ' + v[0] + ': row ' + sourceRow + ' → ' + destination);
    }
    Logger.log('Migration completed. Incidents moved: ' + moved);
  } finally { lock.releaseLock(); }
}

/** Diagnostic wrapper visible in Apps Script Run dropdown. */
function checkOperationLogConnection() {
  var ss = laSpreadsheet_();
  var log = ss.getSheetByName(OL.log);
  Logger.log('Spreadsheet ID: ' + ss.getId());
  Logger.log('Operation Log last row: ' + (log ? log.getLastRow() : 'missing'));
  Logger.log('Next available incident row: ' + (log ? olNextAvailableLogRow_(log) : 'missing'));
}

/** Creates one intentional TEST incident for T003, restores Tracker deadline.
 * Run only when you explicitly want another test incident.
 */
function runOperationLogTest() {
  var lock = laLock_(); lock.waitLock(30000);
  var tracker = laSpreadsheet_().getSheetByName(OL.tracker);
  var row = 4, cell = tracker.getRange(row, laV2HeaderIndex_(getHeaders_(tracker,1),'Deadline')+1);
  var oldDeadline = cell.getValue();
  var originalSnapshot = null;
  try {
    if (tracker.getRange(row, 1).getDisplayValue() !== 'T003')
      throw new Error('Expected test task T003 in Tracker row 4');
    originalSnapshot = olSnap_(tracker.getRange(row, 1, 1, tracker.getLastColumn()).getValues()[0]);
    if (!originalSnapshot.deadline) throw new Error('T003 has no deadline');
    olSaveSnapshot_(originalSnapshot);
    var updated = new Date(oldDeadline);
    updated.setDate(updated.getDate() + 2);
    cell.setValue(updated); SpreadsheetApp.flush();
    var result = olProcessApiTrackerWriteUnlocked_(tracker, row);
    Logger.log('Test result: ' + JSON.stringify(result));
    if (result.created < 1) throw new Error('No incident created');
    Logger.log('SUCCESS: Incident written at the next available visible row.');
  } finally {
    cell.setValue(oldDeadline); SpreadsheetApp.flush();
    if (originalSnapshot) olSaveSnapshot_(originalSnapshot);
    lock.releaseLock();
  }
}

/**
 * LOCAL ALIKE — Marketing Operations API v3 extension
 *
 * Add this as a new file in the SAME Apps Script project as Code.gs and
 * OperationLog.gs. It extends the existing v2 services; it does not replace
 * Planner, Asset, permanent-ID, or Operation Log functions.
 *
 * In the existing doPost(e), immediately after authorizeRequest_(body.secret),
 * add:
 *
 *   var v3 = laV3Dispatch_(body);
 *   if (v3 !== null) return apiJson_(v3);
 */

var LA_V3_VERSION = 'marketing-operations-v3';

var LA_V3_MODULES = {
  projects: {sheets:['Project'], page:'Projects & Campaigns'},
  exhibitions: {sheets:['Exhibition'], page:'Exhibitions & Booths'},
  content: {sheets:['Planner'], page:'Content Studio'},
  assets: {sheets:['Asset'], page:'Assets', dedicated:true},
  ideas: {sheets:['Ideas'], page:'Ideation'},
  tasks: {sheets:['Tracker'], page:'Task Management'},
  team: {sheets:['Team Directory','Team Performance'], page:'Team Management'},
  operationLog: {sheets:['Operation Log'], page:'Operation Log'},
  leads: {sheets:['Leads'], page:'Leads'},
  competition: {sheets:['Competitors','Competitor Activity'], page:'Competition'},
  joinTours: {sheets:['Project'], page:'Join Tours'},
  comments: {sheets:['Comments'], page:'Comments'},
  calendar: {sheets:['Planner','Tracker','Project','Exhibition','Operation Log'], page:'Calendar'},
  overview: {sheets:['Project','Planner','Tracker','Exhibition','Operation Log','Leads'], page:'Overview'}
};

function laV3Dispatch_(body) {
  var action = String(body.action || '');
  if(action==='v4.relationship')return laRelationshipWrite_(body);
  if(action==='v4.teamDirectory')return laTeamDirectory_();
  if(action==='v4.ensureTeamMember')return laEnsureTeamMember_(body);
  if(action==='v4.studio')return laV4Studio_(body);
  if(action==='v4.writeRecord')return laV4WriteRecord_(body);
  if(action==='v4.validateRecord')return laV4ValidateOnly_(body);
  if (action === 'v3.capabilities') return laV3Capabilities_(body);
  if (action === 'v3.schema') return laV3SchemaAction_(body);
  if (action === 'v3.readRecords') return laV3ReadRecords_(body);
  if (action === 'v3.writeRecord') return laV3WriteRecord_(body);
  if (action === 'v3.overview') return laV3Overview_(body);
  if (action === 'v3.resolveOperationLog') return laV3ResolveOperationLog_(body);
  if (action === 'v3.createTrackerTask') return laV3CreateTrackerTask_(body);
  if (action === 'v3.convertIdeaToPlanner') return laV3ConvertIdeaToPlanner_(body);
  if (action.indexOf('v3.') === 0) throw new Error('Unsupported API v3 action: ' + action);
  return null;
}

function laV3Sheet_(name) {
  var sheet = laSpreadsheet_().getSheetByName(String(name || ''));
  if (!sheet) throw new Error('Missing database sheet: ' + name);
  if (!Object.prototype.hasOwnProperty.call(LA_ID_CONFIG, sheet.getName()) && sheet.getName() !== ASSET_SHEET_NAME) {
    throw new Error('Sheet is not configured for safe API writes: ' + sheet.getName());
  }
  return sheet;
}

function laV3Capabilities_() {
  var ss = laSpreadsheet_();
  var modules = {};
  Object.keys(LA_V3_MODULES).forEach(function(key) {
    var definition = LA_V3_MODULES[key];
    var sheets = definition.sheets.map(function(name) {
      var sheet = ss.getSheetByName(name);
      var configured = !!sheet && (name === ASSET_SHEET_NAME || Object.prototype.hasOwnProperty.call(LA_ID_CONFIG, name));
      return {name:name, exists:!!sheet, configured:configured, lastRow:sheet ? sheet.getLastRow() : null};
    });
    modules[key] = {
      page:definition.page,
      ready:sheets.every(function(item){return item.exists && (item.configured || key === 'calendar' || key === 'overview');}),
      partial:sheets.some(function(item){return item.exists;}),
      sheets:sheets
    };
  });
  var triggers = ScriptApp.getProjectTriggers().map(function(trigger){return trigger.getHandlerFunction();});
  return {
    ok:true,
    apiVersion:LA_V3_VERSION,
    modules:modules,
    triggers:triggers,
    triggerHealth:{
      permanentIds:triggers.indexOf('laPermanentIdOnEdit') !== -1,
      operationLog:triggers.indexOf('olTrackerOnEdit') !== -1,
      duplicateLegacyIdTrigger:triggers.indexOf('permanentIdOnEdit') !== -1
    }
  };
}

function laV3FormulaColumns_(sheet, headers) {
  var result = {};
  var count = Math.max(0, Math.min(250, sheet.getMaxRows() - 1));
  if (!count) return result;
  var formulas = sheet.getRange(2, 1, count, headers.length).getFormulas();
  for (var column = 0; column < headers.length; column++) {
    for (var row = 0; row < formulas.length; row++) {
      if (formulas[row][column]) {
        result[normalizeHeader_(headers[column])] = true;
        break;
      }
    }
  }
  return result;
}

function laV3SchemaUnlocked_(sheet) {
  if (sheet.getName() === ASSET_SHEET_NAME) {
    var assetHeaders = getHeaders_(sheet, ASSET_HEADER_ROW);
    var formulaColumns = laV3FormulaColumns_(sheet, assetHeaders);
    var assetIdHeader = normalizeHeader_(ASSET_FIELD_HEADERS.assetId);
    return {
      ok:true,
      sheet:sheet.getName(),
      headers:assetHeaders,
      fields:assetHeaders.map(function(name,index){
        var normalized=normalizeHeader_(name), formula=!!formulaColumns[normalized], id=normalized===assetIdHeader;
        return {column:index+1,name:name,editable:!formula&&!id,id:id,derived:formula,formulaControlled:formula,type:LA_V2.dates.test(name)?'date':'text'};
      }),
      apiVersion:LA_V3_VERSION
    };
  }
  var schema = laV2SchemaUnlocked_(sheet);
  var formulas = laV3FormulaColumns_(sheet, schema.headers);
  schema.fields = schema.fields.map(function(field) {
    var formula = !!formulas[normalizeHeader_(field.name)];
    return Object.assign({}, field, {
      editable:field.editable && !formula,
      derived:field.derived || formula,
      formulaControlled:formula
    });
  });
  laTeamAssignmentSchema_(sheet,schema);
  schema.apiVersion = LA_V3_VERSION;
  return schema;
}

function laV3SchemaAction_(body) {
  var sheet = laV3Sheet_(body.sheet);
  var cache = CacheService.getScriptCache();
  var key = 'LA_SCHEMA_V3_' + sheet.getSheetId();
  if (!body.refresh) {
    var cached = cache.get(key);
    if (cached) {var cachedSchema=JSON.parse(cached);laTeamAssignmentSchema_(sheet,cachedSchema);return cachedSchema;}
  }
  var schema = laV3SchemaUnlocked_(sheet);
  var json = JSON.stringify(schema);
  if (json.length < 95000) cache.put(key, json, 90);
  return schema;
}

function laV3Compare_(left, right, direction) {
  var a=String(left==null?'':left).trim(), b=String(right==null?'':right).trim();
  var an=Number(a.replace(/,/g,'')), bn=Number(b.replace(/,/g,''));
  var result;
  if(a!==''&&b!==''&&Number.isFinite(an)&&Number.isFinite(bn))result=an-bn;
  else result=a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
  return direction==='desc'?-result:result;
}

function laV3ReadRecords_(body) {
  var sheet = laV3Sheet_(body.sheet);
  if (sheet.getName() === ASSET_SHEET_NAME) {
    var assetResult = readAssets_({search:body.search});
    return Object.assign({}, assetResult, {apiVersion:LA_V3_VERSION});
  }
  var schema = laV3SchemaUnlocked_(sheet), headers=schema.headers, cfg=LA_ID_CONFIG[sheet.getName()];
  var last=sheet.getLastRow(), rows=[];
  if(last>=2)rows=sheet.getRange(2,1,last-1,headers.length).getDisplayValues().map(function(values,index){
    return {row:index+2,id:String(values[cfg.idCol-1]||''),values:values};
  }).filter(function(record){return record.values.some(function(value){return String(value).trim()!=='';});});

  var requestedId=String(body.id||'').trim();
  if(requestedId)rows=rows.filter(function(record){return record.id===requestedId;});
  var search=String(body.search||'').trim().toLowerCase();
  if(search)rows=rows.filter(function(record){return record.values.join(' ').toLowerCase().indexOf(search)!==-1;});
  var filters=body.filters&&typeof body.filters==='object'&&!Array.isArray(body.filters)?body.filters:{};
  Object.keys(filters).forEach(function(header){
    var index=laV2HeaderIndex_(headers,header);if(index<0)throw new Error('Unknown filter column: '+header);
    var accepted=Array.isArray(filters[header])?filters[header]:[filters[header]];
    accepted=accepted.map(function(value){return String(value).trim().toLowerCase();}).filter(Boolean);
    if(accepted.length)rows=rows.filter(function(record){return accepted.indexOf(String(record.values[index]).trim().toLowerCase())!==-1;});
  });
  if(body.sort&&body.sort.field){
    var sortIndex=laV2HeaderIndex_(headers,body.sort.field);if(sortIndex<0)throw new Error('Unknown sort column: '+body.sort.field);
    var direction=String(body.sort.direction||'asc').toLowerCase()==='desc'?'desc':'asc';
    rows.sort(function(a,b){return laV3Compare_(a.values[sortIndex],b.values[sortIndex],direction)||a.row-b.row;});
  }
  var total=rows.length,offset=Math.max(0,Math.floor(Number(body.offset)||0));
  var limit=Math.min(500,Math.max(1,Math.floor(Number(body.limit)||100)));
  return {ok:true,sheet:sheet.getName(),headers:headers,rows:rows.slice(offset,offset+limit),total:total,offset:offset,limit:limit,
    hasMore:offset+limit<total,schema:body.includeSchema===false?undefined:schema,apiVersion:LA_V3_VERSION};
}

function laV3FindRowById_(sheet, id) {
  var cfg=LA_ID_CONFIG[sheet.getName()];
  if(!cfg)throw new Error('Permanent ID is not configured for '+sheet.getName());
  var value=String(id||'').trim(),last=sheet.getLastRow();
  if(!value||last<2)return null;
  var ids=sheet.getRange(2,cfg.idCol,last-1,1).getDisplayValues();
  for(var i=0;i<ids.length;i++)if(String(ids[i][0]).trim()===value)return i+2;
  return null;
}

function laV3RequestId_(body) {
  var value=String(body.requestId||'').trim();
  if(!value)return '';
  if(!/^[A-Za-z0-9._:-]{8,100}$/.test(value))throw new Error('Invalid requestId');
  return value;
}

function laV3WriteRecord_(body) {
  if(body.sheet==='Planner'&&Object.keys(body.changes||{}).some(function(k){return ['Creator IDs','UGC Deliverable ID'].indexOf(k)>=0;}))throw Error('Use Studio v4 relationship-safe writes.');
  var requestId=laV3RequestId_(body),cache=CacheService.getScriptCache(),cacheKey=requestId?'LA_V3_REQ_'+requestId:'';
  if(cacheKey){
    var idempotencyLock=LockService.getScriptLock();idempotencyLock.waitLock(30000);
    try{
      var previous=cache.get(cacheKey);
      if(previous){
        var decoded=JSON.parse(previous);
        if(decoded.pending)throw new Error('This request is already being processed');
        return decoded;
      }
      cache.put(cacheKey,JSON.stringify({pending:true}),120);
    }finally{idempotencyLock.releaseLock();}
  }
  try{
    var sheet=laV3Sheet_(body.sheet);
    if(sheet.getName()===ASSET_SHEET_NAME) {
      var assetResult=body.row||body.id?writeAsset_(body):createAsset_(body);
      assetResult.apiVersion=LA_V3_VERSION;
      if(cacheKey)cache.put(cacheKey,JSON.stringify(assetResult),21600);
      return assetResult;
    }
    var row=body.row;
    if((row===undefined||row===null||row==='')&&body.id){
      row=laV3FindRowById_(sheet,body.id);
      if(!row)throw new Error('Record ID not found: '+body.id);
    }
    var input={sheet:sheet.getName(),row:row,changes:body.changes||{},expectedId:body.expectedId||body.id,expectedValues:body.expectedValues};
    var result=laWriteTable_(input);result.apiVersion=LA_V3_VERSION;
    if(cacheKey)cache.put(cacheKey,JSON.stringify(result),21600);
    return result;
  }catch(error){
    if(cacheKey)cache.remove(cacheKey);
    throw error;
  }
}

function laV3Count_(sheetName, predicate) {
  var sheet=laSpreadsheet_().getSheetByName(sheetName);if(!sheet||sheet.getLastRow()<2)return 0;
  var headers=getHeaders_(sheet,1),rows=sheet.getRange(2,1,sheet.getLastRow()-1,headers.length).getDisplayValues();
  return rows.filter(function(values){return values.some(function(value){return String(value).trim()!=='';})&&(!predicate||predicate(headers,values));}).length;
}

function laV3StatusOpen_(headers,values) {
  var index=headers.findIndex(function(header){return /status/i.test(header);});
  if(index<0)return true;
  return ['completed','complete','done','resolved','cancelled','canceled','archived'].indexOf(String(values[index]).trim().toLowerCase())===-1;
}

function laV3Overview_() {
  return {ok:true,apiVersion:LA_V3_VERSION,summary:{
    activeProjects:laV3Count_('Project',laV3StatusOpen_),
    content:laV3Count_('Planner'),
    openTasks:laV3Count_('Tracker',laV3StatusOpen_),
    openIssues:laV3Count_('Operation Log',laV3StatusOpen_),
    exhibitions:laV3Count_('Exhibition',laV3StatusOpen_),
    joinTours:laV3Count_('Project',function(h,v){return String(v[laV2HeaderIndex_(h,'Project Type')]||'').trim()==='Join Tour';}),
    leads:laV3Count_('Leads',laV3StatusOpen_)
  },capabilities:laV3Capabilities_().modules};
}

function laV3ResolveOperationLog_(body) {
  var id=String(body.id||body.logId||'').trim();if(!id)throw new Error('Operation Log ID is required');
  if(typeof olResolveIssue!=='function')throw new Error('OperationLog.gs resolution function is missing');
  var result=olResolveIssue(id,body.remarks);result.apiVersion=LA_V3_VERSION;return result;
}

function laV3CreateTrackerTask_(body) {
  var changes=body.changes||{};
  if(!Object.keys(changes).length)throw new Error('Tracker task changes are required');
  return laV3WriteRecord_({action:'v3.writeRecord',sheet:'Tracker',changes:changes,requestId:body.requestId});
}

function laV3ConvertIdeaToPlanner_(body) {
  var ideaId=String(body.ideaId||'').trim();if(!ideaId)throw new Error('Idea ID is required');
  var ideas=laV3Sheet_('Ideas'),ideaRow=laV3FindRowById_(ideas,ideaId);if(!ideaRow)throw new Error('Idea not found: '+ideaId);
  var planner=laV3Sheet_('Planner'),plannerHeaders=getHeaders_(planner,1);
  var referenceHeaders=['Idea ID','Source Idea ID','Related Idea ID'];
  var reference=referenceHeaders.filter(function(name){return laV2HeaderIndex_(plannerHeaders,name)>=0;})[0];
  if(!reference)throw new Error('Planner needs an Idea ID reference column before conversion can be enabled');
  var existing=laV3ReadRecords_({sheet:'Planner',filters:(function(){var x={};x[reference]=ideaId;return x;})(),limit:1,includeSchema:false});
  if(existing.total)throw new Error('This idea is already linked to Planner record '+existing.rows[0].id);
  var changes=Object.assign({},body.changes||{});changes[reference]=ideaId;
  return laV3WriteRecord_({sheet:'Planner',changes:changes,requestId:body.requestId});
}

function runMarketingOperationsV3Diagnostics() {
  var result=laV3Capabilities_();
  Logger.log(JSON.stringify(result,null,2));
  return result;
}

/* Studio v4: projections and header-based, formula-safe writes. */
var LA_V4_SHEETS=['Planner','Tracker','Project','Exhibition'];
var LA_V4_PARENT_SHEETS={Content:'Planner',Project:'Project',Exhibition:'Exhibition'};
function laV4Studio_(body){
 var requested=Array.isArray(body.sheets)?body.sheets:LA_V4_SHEETS;
 var tables={};
 requested.forEach(function(name){
  if(LA_V4_SHEETS.indexOf(name)<0)throw new Error('Unsupported Studio source');
  var sheet=laV3Sheet_(name),schema=laV3SchemaUnlocked_(sheet),headers=schema.headers,cfg=LA_ID_CONFIG[name];
  var ids=sheet.getLastRow()>1?sheet.getRange(2,cfg.idCol,sheet.getLastRow()-1,1).getDisplayValues():[],count=0;ids.forEach(function(row,index){if(String(row[0]).trim())count=index+1;});
  var raw=count?sheet.getRange(2,1,count,headers.length).getValues():[];
  var rows=count?sheet.getRange(2,1,count,headers.length).getDisplayValues().map(function(values,index){var rawDates={};headers.forEach(function(header,col){if(raw[index][col] instanceof Date)rawDates[header]=Utilities.formatDate(raw[index][col],Session.getScriptTimeZone(),/date.*time/i.test(header)?"yyyy-MM-dd'T'HH:mm":'yyyy-MM-dd');});return {row:index+2,id:String(values[cfg.idCol-1]||''),values:values,rawDates:rawDates};}).filter(function(row){return !!row.id;}):[];
  tables[name]={sheet:name,schema:schema,rows:rows};
 });
 var assigneeNames=[],email=String(body.currentUserEmail||'').trim().toLowerCase();
 if(email){
  if(tables.Tracker)tables.Tracker.rows.forEach(function(row){var h=tables.Tracker.schema.headers;if(String(row.values[h.indexOf('Assigned Email')]||'').trim().toLowerCase()===email){var name=row.values[h.indexOf('Assigned To')];if(name&&assigneeNames.indexOf(name)<0)assigneeNames.push(name);}});
  var team=laSpreadsheet_().getSheetByName('Team Directory');if(team&&team.getLastRow()>1){var h=team.getRange(1,1,1,team.getLastColumn()).getDisplayValues()[0],emailCol=h.findIndex(function(v){return /^(email|email address|assigned email)$/i.test(v);}),nameCol=h.indexOf('Display Name');if(emailCol>=0&&nameCol>=0)team.getRange(2,1,team.getLastRow()-1,h.length).getDisplayValues().forEach(function(row){if(String(row[emailCol]).trim().toLowerCase()===email&&row[nameCol]&&assigneeNames.indexOf(row[nameCol])<0)assigneeNames.push(row[nameCol]);});}
 }
 return {ok:true,apiVersion:'studio-v4',tables:tables,assigneeNames:assigneeNames,completedStatuses:OL.statusDone,syncedAt:new Date().toISOString()};
}
function laV4Prepare_(body){
 var sheet=laV3Sheet_(body.sheet),schema=laV3SchemaUnlocked_(sheet),headers=schema.headers,cfg=LA_ID_CONFIG[body.sheet];
 var row=body.id?laV3FindRowById_(sheet,body.id):null;
 if(body.id)laV4UniqueId_(sheet,body.id);
 if(body.id&&!row)throw new Error('Record not found; refresh before saving');
 var existing=row?sheet.getRange(row,1,1,headers.length).getDisplayValues()[0]:headers.map(function(){return '';});
 var changes=body.changes||{},keys=Object.keys(changes);
 if(!keys.length)throw new Error('No changes supplied');
 if(body.expectedValues)Object.keys(body.expectedValues).forEach(function(name){var i=laV2HeaderIndex_(headers,name);if(i<0||String(existing[i])!==String(body.expectedValues[name]))throw new Error('Concurrent edit detected for '+name);});
 var prepared=keys.map(function(name){
  var index=laV2HeaderIndex_(headers,name),field=schema.fields[index];
  if(index<0||!field||!field.editable||field.formulaControlled||field.id)throw new Error('Protected or unknown column: '+name);
  if(body.sheet==='Planner'&&normalizeHeader_(name)===normalizeHeader_('Prior/Status')){var nextStatus=String(changes[name]),oldStatus=String(existing[index]||'').trim();var cancelling=!!row&&nextStatus==='Cancelled'&&body.intent!=='markPosted'&&!/^(posted|published)$/i.test(oldStatus);if(!cancelling&&!(body.intent==='markPosted'&&nextStatus==='Posted'))throw new Error('Use Mark Posted to update Content status');}
  var value=changes[name];if(value===null||value===undefined)value='';
  if(Array.isArray(value)){if(!field.multiple)throw new Error('Multiple selection not permitted: '+name);value=value.join(', ');}
  // Studio supplies the authenticated actor on the server. Keep legacy name choices valid.
  var selfAssignedBy=body.sheet==='Planner'&&name==='Assigned by'&&typeof value==='string'&&value.includes('@')&&value.toLowerCase()===String(body.actorEmail||'').toLowerCase();
  if(field.options&&!selfAssignedBy){var selections=field.multiple?String(value).split(',').map(function(v){return v.trim();}).filter(Boolean):[String(value)];selections.forEach(function(v){if(v&&field.options.indexOf(v)<0)throw new Error('Invalid dropdown value: '+name);});}
  // Only fully specified dates are converted. Provisional annotations remain text.
  if(field.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(String(value)))value=laV2Date_(value);
  else if(field.type==='date'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value)))value=Utilities.parseDate(String(value),Session.getScriptTimeZone(),"yyyy-MM-dd'T'HH:mm");
  if(typeof value==='string'&&/^[=+@\t\r]/.test(value))value="'"+value;
  laV2ValidateRef_(body.sheet,name,value);
  return {index:index,value:value};
 });
 function merged(name){var i=laV2HeaderIndex_(headers,name);return Object.prototype.hasOwnProperty.call(changes,name)?String(changes[name]||'').trim():String(existing[i]||'').trim();}
 if(body.sheet==='Tracker'){
  var type=merged('Related Record Type'),id=merged('Content Reference / Planner Row');
  // A task may stand alone. Removing an existing link requires an explicit,
  // version-checked choice; a missing/broken reference never becomes standalone implicitly.
  var existingRef=String(existing[laV2HeaderIndex_(headers,'Content Reference / Planner Row')]||'').trim();
  var explicitStandalone=!!row&&body.intent==='standaloneTask'&&body.expectedValues&&body.expectedValues['Related Record Type']!==undefined&&body.expectedValues['Content Reference / Planner Row']!==undefined&&keys.indexOf('Related Record Type')>=0&&keys.indexOf('Content Reference / Planner Row')>=0;
  var standalone=!id&&(!row||!existingRef||explicitStandalone);
  var unlink=!!row&&body.intent==='unlinkTask'&&!type&&!id&&keys.length===2&&keys.indexOf('Related Record Type')>=0&&keys.indexOf('Content Reference / Planner Row')>=0&&body.expectedValues&&body.expectedValues['Related Record Type']!==undefined&&body.expectedValues['Content Reference / Planner Row']!==undefined;
  // Unrelated task edits preserve historical links, even when the parent is absent.
  var unchangedLink=!!row&&keys.indexOf('Related Record Type')<0&&keys.indexOf('Content Reference / Planner Row')<0;
  if(!standalone&&!unlink&&!unchangedLink){
  var parentSheet=LA_V4_PARENT_SHEETS[type];
  if(parentSheet&&id)laV4UniqueId_(laV3Sheet_(parentSheet),id);
  if(!parentSheet||!id||!laV3FindRowById_(laV3Sheet_(parentSheet),id))throw new Error('Select a valid related record for '+(type||'this task'));
  if(Object.prototype.hasOwnProperty.call(changes,'Related Record Type')&&String(existing[laV2HeaderIndex_(headers,'Related Record Type')])!==type&&!Object.prototype.hasOwnProperty.call(changes,'Content Reference / Planner Row'))throw new Error('Select a new related record when changing its type');
  }
 }
 return {sheet:sheet,schema:schema,headers:headers,row:row,existing:existing,prepared:prepared,cfg:cfg};
}
function laV4ValidateOnly_(body){var p=laV4Prepare_(body);return {ok:true,sheet:body.sheet,editableColumns:p.prepared.map(function(x){return p.headers[x.index];}),relatedRecordValidated:body.sheet==='Tracker'};}
function laV4WriteRecord_(body){
 var requestId=laV3RequestId_(body);if(!requestId)throw new Error('requestId is required');
 var lock=laLock_();lock.waitLock(30000);
 try{
  var cache=CacheService.getScriptCache(),key='LA_STUDIO_REQ_'+requestId,previous=cache.get(key);
  if(previous)return JSON.parse(previous);
  laRelationshipGuardUnlocked_(body.sheet,String(body.id||body.expectedId||''),body.changes||{});
  var p=laV4Prepare_(body),row=p.row;
  if(!row){
   // Formula spill ranges do not determine the next record row.
   var ids=p.sheet.getRange(2,p.cfg.idCol,Math.max(1,p.sheet.getLastRow()-1),1).getDisplayValues();
   row=2;for(var i=0;i<ids.length;i++)if(String(ids[i][0]).trim())row=i+3;
   if(row>p.sheet.getMaxRows())p.sheet.insertRowsAfter(p.sheet.getMaxRows(),row-p.sheet.getMaxRows());
   var candidate=p.sheet.getRange(row,1,1,p.headers.length).getDisplayValues()[0];
   if(p.schema.fields.some(function(f){return f.editable&&candidate[f.column-1];}))throw new Error('The next record row contains unfinished data; review the source sheet');
  }
  p.prepared.forEach(function(item){p.sheet.getRange(row,item.index+1).setValue(item.value);});
  laAssignIdsUnlocked_(p.sheet,row,1);
  if(body.sheet==='Tracker')olProcessApiTrackerWriteUnlocked_(p.sheet,row);
  SpreadsheetApp.flush();
  var values=p.sheet.getRange(row,1,1,p.headers.length).getDisplayValues()[0];
  var result={ok:true,sheet:body.sheet,row:row,id:String(values[p.cfg.idCol-1]),values:values,created:!p.row,apiVersion:'studio-v4'};
  cache.put(key,JSON.stringify(result),21600);return result;
 }finally{lock.releaseLock();}
}

/** Controlled acceptance checks. Only records created by this invocation are cleared. */
function runStudioAcceptanceTests(){
 var created=[],checks=[],stamp=Utilities.getUuid();
 function create(sheet,changes){var result=laV4WriteRecord_({sheet:sheet,changes:changes,requestId:'test-'+Utilities.getUuid()});created.push(result);return result;}
 function check(name,condition){if(!condition)throw new Error('Acceptance failed: '+name);checks.push(name);}
 try{
  var formulaBefore=laV3Sheet_('Tracker').getRange(2,1,1,20).getFormulas()[0];
  var source=laV4Studio_({});check('Tracker has B + F headers',source.tables.Tracker.schema.headers[1]==='Content Reference / Planner Row'&&source.tables.Tracker.schema.headers[5]==='Related Record Type');
  var content=create('Planner',{'Topic / Campaign':'TEST ONLY — Studio verification '+stamp});
  var project=create('Project',{'Project Name':'TEST ONLY — Studio verification '+stamp});
  var exhibition=create('Exhibition',{'Event / Exhibition Name':'TEST ONLY — Studio verification '+stamp,'Start Date':'2026-11-06','End Date':'2026-11-15'});
  var tour=create('Project',{'Project Name':'TEST ONLY — Studio Join Tour '+stamp,'Project Type':'Join Tour'});
  var taskSchema=source.tables.Tracker.schema;
  var completed=OL.statusDone.map(function(s){return taskSchema.fields.filter(function(f){return f.name==='Status';})[0];})[0];
  var completedValue=completed&&completed.options?completed.options.filter(function(s){return OL.statusDone.indexOf(String(s).toLowerCase())>=0;})[0]:null;
  var contexts=[['Content',content],['Project',project],['Exhibition',exhibition],['Project',tour]];
  contexts.forEach(function(pair,index){
   var changes={'Task Description':'TEST ONLY — linked task '+stamp,'Related Record Type':pair[0],'Content Reference / Planner Row':pair[1].id};
   var task=create('Tracker',changes);
   var row=laV3ReadRecords_({sheet:'Tracker',id:task.id,limit:1}).rows[0];
   check('Create linked task '+index,row.values[1]===pair[1].id&&row.values[5]===pair[0]);
   var update=laV4WriteRecord_({sheet:'Tracker',id:task.id,changes:{Remarks:'TEST ONLY — update same record'},requestId:'test-'+Utilities.getUuid()});
   check('Update same task '+index,update.id===task.id&&update.row===task.row);
   if(completedValue){var result=laV4WriteRecord_({sheet:'Tracker',id:task.id,changes:{Status:completedValue},requestId:'test-'+Utilities.getUuid()});check('Complete same task '+index,result.id===task.id);}
  });
  var posted=laV4WriteRecord_({sheet:'Planner',id:content.id,changes:{'Prior/Status':'Posted'},intent:'markPosted',requestId:'test-'+Utilities.getUuid()});check('Mark Posted updates same permanent content ID',posted.id===content.id);
  [content,project,exhibition].forEach(function(record){var name=record.sheet==='Planner'?'Note':'Remarks';var result=laV4WriteRecord_({sheet:record.sheet,id:record.id,changes:(function(){var x={};x[name]='TEST ONLY — verified update';return x;})(),requestId:'test-'+Utilities.getUuid()});check('Edit '+record.sheet,result.id===record.id);});
  var updated=laV4Studio_({});check('All temporary linked tasks refresh',updated.tables.Tracker.rows.filter(function(row){return contexts.some(function(pair){return row.values[1]===pair[1].id&&row.values[5]===pair[0];});}).length===4);
  var blocked=false;try{laV4ValidateOnly_({sheet:'Tracker',id:created.filter(function(r){return r.sheet==='Tracker';})[0].id,changes:{'Assigned Email':''}});}catch(e){blocked=true;}check('Formula write blocked',blocked);
  check('Formulas unchanged',JSON.stringify(formulaBefore)===JSON.stringify(laV3Sheet_('Tracker').getRange(2,1,1,20).getFormulas()[0]));
  Logger.log(JSON.stringify({ok:true,checks:checks}));return {ok:true,checks:checks};
 }finally{
  var cleanupLock=laLock_();cleanupLock.waitLock(30000);
  try{created.reverse().forEach(function(record){var sheet=laV3Sheet_(record.sheet),row=laV3FindRowById_(sheet,record.id);if(!row)return;var schema=laV3SchemaUnlocked_(sheet);schema.fields.forEach(function(field){if((field.editable||field.id)&&!field.formulaControlled)sheet.getRange(row,field.column).clearContent();});if(record.sheet==='Tracker')PropertiesService.getScriptProperties().deleteProperty(olKey_(record.id));});SpreadsheetApp.flush();Logger.log('Temporary verification records removed; formulas retained.');}finally{cleanupLock.releaseLock();}
 }
}

function runStudioPreviewSnapshot(){
 var snapshot=JSON.stringify(laV4Studio_({}));
 for(var i=0;i<snapshot.length;i+=5000)Logger.log('STUDIO_SNAPSHOT '+String(i/5000)+' '+snapshot.slice(i,i+5000));
}

function laV4UniqueId_(sheet,id){
 var cfg=LA_ID_CONFIG[sheet.getName()],count=0;
 if(sheet.getLastRow()>1)sheet.getRange(2,cfg.idCol,sheet.getLastRow()-1,1).getDisplayValues().forEach(function(row){if(String(row[0]).trim()===String(id).trim())count++;});
 if(count>1)throw new Error('Duplicate permanent ID '+id+' in '+sheet.getName()+'. Resolve the source conflict before editing or linking tasks.');
}

/** Canonical roster names come from editable identity, never a stale formula spill. */
function laTeamDirectory_(){
 var sheet=laV3Sheet_('Team Directory'),h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0],name=h.indexOf('Active Members');if(name<0)name=h.indexOf('Display Name');
 var email=h.findIndex(function(n){return /^(email|email address)$/i.test(n);}),status=h.indexOf('Status'),cfg=LA_ID_CONFIG['Team Directory'];
 if(name<0||email<0||!cfg)throw new Error('Team identity columns are unavailable');
 var rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,h.length).getDisplayValues():[];
 return {ok:true,people:rows.map(function(v,i){return {id:String(v[cfg.idCol-1]||''),row:i+2,name:String(v[name]||'').trim(),email:String(v[email]||'').trim().toLowerCase(),status:String(v[status]||'').trim()};}).filter(function(p){return p.id&&p.name;})};
}
function laTeamAssignmentSchema_(sheet,schema){
 var fields=schema.fields.filter(function(f){return f.editable&&['Assigned To','Owner','Assigned by'].indexOf(f.name)>=0;});if(!fields.length||sheet.getName()==='Team Directory')return;
 var people=laTeamDirectory_().people.filter(function(p){return p.status.toLowerCase()==='active';});
 var names=people.filter(function(p){return people.filter(function(q){return q.name.toLowerCase()===p.name.toLowerCase();}).length===1;}).map(function(p){return p.name;});
 fields.forEach(function(f){f.options=names;f.type='dropdown';});
}
/** Email-keyed create is idempotent even if a response is lost. Never changes access or existing profile fields. */
function laEnsureTeamMember_(body){
 var email=String(body.email||'').trim().toLowerCase(),name=String(body.name||email).trim();if(!/^\S+@\S+\.\S+$/.test(email)||!name||name.length>160)throw new Error('Valid member name and email required');
 var lock=laLock_();lock.waitLock(30000);try{
 var sheet=laV3Sheet_('Team Directory'),schema=laV3SchemaUnlocked_(sheet),h=schema.headers,people=laTeamDirectory_().people,matches=people.filter(function(p){return p.email===email;});
 if(matches.length>1)throw new Error('Duplicate team email; resolve the directory before changing access');
 var row=matches.length?matches[0].row:null;
 if(!row){var cfg=LA_ID_CONFIG['Team Directory'],ids=sheet.getRange(2,cfg.idCol,Math.max(1,sheet.getLastRow()-1),1).getDisplayValues();row=2;ids.forEach(function(v,i){if(v[0])row=i+3;});if(row>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),row-sheet.getMaxRows());
 var existing=sheet.getRange(row,1,1,h.length).getDisplayValues()[0];if(schema.fields.some(function(f){return f.editable&&existing[f.column-1];}))throw new Error('Next team row contains unfinished data');
 var changes={'Active Members':name,'Email':email,'Status':'Active'};
 Object.keys(changes).forEach(function(n){var f=schema.fields.find(function(f){return f.name===n;});if(!f||!f.editable||f.formulaControlled)throw new Error('Team identity field unavailable: '+n);});
 Object.keys(changes).forEach(function(n){var v=changes[n];sheet.getRange(row,h.indexOf(n)+1).setValue(/^[=+@\t\r]/.test(v)?"'"+v:v);});laAssignIdsUnlocked_(sheet,row,1);
 }
 // Extend an existing single-row display formula only into a genuinely empty cell.
 var col=h.indexOf('Display Name')+1;if(col>0){var cell=sheet.getRange(row,col);if(!cell.getFormula()&&!cell.getDisplayValue()){for(var r=2;r<row;r++){var formula=sheet.getRange(r,col).getFormulaR1C1();if(formula&&!/ARRAYFORMULA|FILTER|QUERY|SEQUENCE/i.test(formula)){cell.setFormulaR1C1(formula);break;}}}}
 SpreadsheetApp.flush();return {ok:true,person:laTeamDirectory_().people.filter(function(p){return p.email===email;})[0]};
 }finally{lock.releaseLock();}
}

/** Manual-install candidate. Must use the SAME lock as every Planner writer. */
function laRelationshipStable_(v) {
  if(Array.isArray(v))return '['+v.map(laRelationshipStable_).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+laRelationshipStable_(v[k])).join(',')+'}';
  return JSON.stringify(v);
}
function laRelationshipHash_(v){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,v));}
function laRelationshipSignature_(payload){
 var secret=PropertiesService.getScriptProperties().getProperty('UGC_RELATIONSHIP_SECRET');
 if(!secret||secret.length<32)throw Error('Relationship signing is not configured.');
 return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(laRelationshipStable_(payload),secret));
}
function laRelationshipRow_(sheet,idHeader,id){
 var h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0],col=h.indexOf(idHeader);
 if(col<0||h.indexOf(idHeader,col+1)>=0)throw Error('Missing or duplicate ID header.');
 var ids=sheet.getLastRow()>1?sheet.getRange(2,col+1,sheet.getLastRow()-1,1).getDisplayValues():[],matches=[];
 ids.forEach((r,i)=>{if(String(r[0])===id)matches.push(i+2);});
 if(matches.length!==1)throw Error('Record ID missing or duplicated: '+id);
 var row=matches[0],values=sheet.getRange(row,1,1,h.length).getDisplayValues()[0];
 return {sheet:sheet,row:row,h:h,values:values,get:function(k){var i=h.indexOf(k);if(i<0||h.indexOf(k,i+1)>=0)throw Error('Missing or duplicate header: '+k);return String(values[i]||'');}};
}
function laRelationshipSet_(record,key,value){
 var col=record.h.indexOf(key)+1,cell=record.sheet.getRange(record.row,col);
 if(cell.getFormula())throw Error('Relationship field is formula controlled.');
 cell.setValue(value);SpreadsheetApp.flush();
 if(String(cell.getDisplayValue())!==value)throw Error('Relationship read-back failed.');
}
function laRelationshipClaims_(sheet,field,target,idField,ownId){
 var h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0],col=h.indexOf(field),id=h.indexOf(idField);
 if(col<0||id<0)throw Error('Relationship headers unavailable.');
 return sheet.getLastRow()>1&&sheet.getRange(2,1,sheet.getLastRow()-1,h.length).getDisplayValues().some(r=>String(r[col])===target&&String(r[id])!==ownId);
}
function laRelationshipGuardUnlocked_(sheet,id,changes){
 if(sheet!=='Planner')return;
 var fields=Object.keys(changes||{}).map(function(k){var n=String(k).toLowerCase().replace(/[^a-z0-9]/g,'');return n==='creatorids'?'Creator IDs':n==='ugcdeliverableid'?'UGC Deliverable ID':k;});
 if(fields.includes('UGC Deliverable ID'))throw Error('Use the coordinated deliverable relationship action.');
 if(!fields.includes('Creator IDs'))return;
 var props=PropertiesService.getScriptProperties().getProperties();
 Object.keys(props).filter(k=>k.indexOf('LA_RELATIONSHIP_')===0).forEach(k=>{
  var receipt=JSON.parse(props[k]);if(receipt.request.contentId===id&&receipt.state!=='complete')throw Error('A relationship request needs recovery before editing creators.');
 });
}
function laRelationshipWrite_(body){
 var ticket=body.ticket,p=ticket&&ticket.payload;
 if(!p||ticket.signature!==laRelationshipSignature_(p)||!Number.isFinite(p.expires)||p.expires<Date.now())throw Error('Relationship authorization expired or invalid.');
 var r=p.request;
 if(!r||!r.actor||!r.contentId||!r.deliverableId||!r.creatorId||!r.collaborationId||!['link','unlink'].includes(r.intent)||!/^[A-Za-z0-9_-]{16,100}$/.test(r.requestId))throw Error('Invalid relationship request.');
 var lock=laLock_();lock.waitLock(30000);
 try{
  var props=PropertiesService.getScriptProperties(),key='LA_RELATIONSHIP_'+laRelationshipHash_(r.requestId),fingerprint=laRelationshipStable_(r),raw=props.getProperty(key),receipt=raw?JSON.parse(raw):null;
  if(receipt&&laRelationshipStable_(receipt.request)!==fingerprint)throw Error('Request ID collision.');
  var all=props.getProperties();Object.keys(all).filter(k=>k.indexOf('LA_RELATIONSHIP_')===0&&k!==key).forEach(k=>{var other=JSON.parse(all[k]);if(other.state!=='complete'&&(other.request.contentId===r.contentId||other.request.deliverableId===r.deliverableId))throw Error('Another relationship request must finish first.');});
  if(receipt&&receipt.state==='complete')return {ok:true,requestId:r.requestId,state:'complete'};
  // One permanent writer owns BOTH relationship fields; UGC may not write Content ID.
  var planner=laSpreadsheet_().getSheetByName('Planner'),deliverables=SpreadsheetApp.openById('194BLVzJrrr9m0SHIHxxtxcGjzcl6xIdLlXLRveLC7EM').getSheetByName('Deliverables');
  if(!planner||!deliverables)throw Error('Relationship sheets unavailable.');
  var c=laRelationshipRow_(planner,'ID',r.contentId),d=laRelationshipRow_(deliverables,'Deliverable ID',r.deliverableId);
  if(d.get('Creator ID')!==r.creatorId||d.get('Collaboration ID')!==r.collaborationId||Number(d.get('Quantity')||1)!==1)throw Error('Deliverable identity or quantity changed.');
  if(laRelationshipClaims_(planner,'UGC Deliverable ID',r.deliverableId,'ID',r.contentId)||laRelationshipClaims_(deliverables,'Content ID',r.contentId,'Deliverable ID',r.deliverableId))throw Error('Another record claims this relationship.');
  var ct=r.intent==='link'?r.deliverableId:'',dt=r.intent==='link'?r.contentId:'';
  if(!receipt){
   if(c.get('UGC Deliverable ID')!==String(r.expectedContentDeliverable||'')||d.get('Content ID')!==String(r.expectedDeliverableContent||'')||c.get('Creator IDs')!==String(r.expectedCreatorIds||''))throw Error('Relationship changed; refresh before starting.');
   if((c.get('UGC Deliverable ID')&&c.get('UGC Deliverable ID')!==r.deliverableId)||(d.get('Content ID')&&d.get('Content ID')!==r.contentId))throw Error('Unlink the existing relationship first.');
   var creators=c.get('Creator IDs').split(/[,;\s]+/).filter(Boolean);
   if(r.intent==='link'&&!creators.includes(r.creatorId))creators.push(r.creatorId);
   receipt={request:r,state:'pending',before:{content:c.get('UGC Deliverable ID'),deliverable:d.get('Content ID'),creators:c.get('Creator IDs')},creators:r.intent==='link'?Array.from(new Set(creators)).join(', '):c.get('Creator IDs')};
   props.setProperty(key,JSON.stringify(receipt));
  }
  // Each value must be original or our intended value. Never overwrite third-party edits.
  if(![receipt.before.content,ct].includes(c.get('UGC Deliverable ID'))||![receipt.before.deliverable,dt].includes(d.get('Content ID'))||![receipt.before.creators,receipt.creators].includes(c.get('Creator IDs')))throw Error('Recovery conflict: inspect both records; do not use a new request ID.');
  if(c.get('Creator IDs')!==receipt.creators)laRelationshipSet_(c,'Creator IDs',receipt.creators);
  if(c.get('UGC Deliverable ID')!==ct)laRelationshipSet_(c,'UGC Deliverable ID',ct);
  if(d.get('Content ID')!==dt)laRelationshipSet_(d,'Content ID',dt);
  c=laRelationshipRow_(planner,'ID',r.contentId);d=laRelationshipRow_(deliverables,'Deliverable ID',r.deliverableId);
  if(c.get('UGC Deliverable ID')!==ct||d.get('Content ID')!==dt||c.get('Creator IDs')!==receipt.creators)throw Error('Final relationship verification failed.');
  receipt.state='complete';props.setProperty(key,JSON.stringify(receipt));
  return {ok:true,requestId:r.requestId,state:'complete'};
 }finally{lock.releaseLock();}
}

/** Read-only. Logs no secret, token or record contents. */
function previewRelationshipInstallation(){
 var errors=[],ss=laSpreadsheet_(),ugc=SpreadsheetApp.openById('194BLVzJrrr9m0SHIHxxtxcGjzcl6xIdLlXLRveLC7EM');
 [['Planner',ss,['ID','Creator IDs','UGC Deliverable ID']],['Deliverables',ugc,['Deliverable ID','Creator ID','Collaboration ID','Quantity','Content ID']]].forEach(function(spec){
  var sheet=spec[1].getSheetByName(spec[0]);if(!sheet){errors.push('Missing '+spec[0]);return;}
  var h=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  spec[2].forEach(function(k){if(h.filter(function(x){return x===k;}).length!==1)errors.push('Missing or duplicate '+spec[0]+' header: '+k);});
 });
 var secret=PropertiesService.getScriptProperties().getProperty('UGC_RELATIONSHIP_SECRET')||'';
 var result={readOnly:true,headersValid:errors.length===0,signingConfigured:secret.length>=32,coordinatorPresent:typeof laRelationshipWrite_==='function',guardPresent:typeof laRelationshipGuardUnlocked_==='function',errors:errors,websiteSyncEnabled:false};
 Logger.log(JSON.stringify(result));return result;
}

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

 // Preserve existing column protections while resolving dropdowns locally.
 laV2TableRules_=function(sheet,headers){return services.tableRules(sheet,headers);};
 getPlannerTableDropdowns_=function(sheet,headers){var rules=services.tableRules(sheet,headers),out={};Object.keys(rules).forEach(function(c){out[headers[c]]=rules[c];});return out;};
 authorizeRequest_=function(){};
 book.measureKpis=function(){var ctx=laKpiContext_();return {kpis:ctx.kpis.map(function(k){return laKpiView_(ctx,k);}),records:laKpiRecordsTable_(ctx).rows.map(function(r){return laKpiRecordView_(ctx,r);})};};
 book.recompute();
 var result=doPost({postData:{contents:JSON.stringify(body)}});
 if(!result.ok)throw Error(result.error||'Marketing database did not confirm this request');
 if(body.sheet==='Tracker'&&result.id&&body.actorEmail&&(result.created||Object.prototype.hasOwnProperty.call(body.changes||{},'Assigned To')))PropertiesService.getScriptProperties().setProperty('LA_TASK_ASSIGNER_'+result.id,JSON.stringify({name:String(body.actorName||body.actorEmail),email:body.actorEmail}));
 book.recompute();
 return result;
}
