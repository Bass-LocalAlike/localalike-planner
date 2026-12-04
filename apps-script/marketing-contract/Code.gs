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