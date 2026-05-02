var SheetStore = (function() {
  function getSpreadsheet_() {
    var props = PropertiesService.getScriptProperties();
    var spreadsheetId = props.getProperty('SPREADSHEET_ID');
    if (spreadsheetId) return SpreadsheetApp.openById(spreadsheetId);

    try {
      var active = SpreadsheetApp.getActiveSpreadsheet();
      if (active) {
        props.setProperty('SPREADSHEET_ID', active.getId());
        return active;
      }
    } catch (error) {
      console.warn('No active spreadsheet available: ' + error.message);
    }

    var created = SpreadsheetApp.create(APP_NAME + ' - Base de Datos');
    props.setProperty('SPREADSHEET_ID', created.getId());
    return created;
  }

  function getSheet_(name) {
    return getSpreadsheet_().getSheetByName(name);
  }

  function ensureSheet_(name, headers) {
    var ss = getSpreadsheet_();
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    var currentLastColumn = Math.max(sheet.getLastColumn(), 1);
    var existing = sheet.getRange(1, 1, 1, currentLastColumn).getValues()[0].filter(String);

    if (!existing.length) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      var missing = headers.filter(function(header) {
        return existing.indexOf(header) === -1;
      });
      if (missing.length) {
        sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
      }
    }

    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .setFontWeight('bold')
      .setBackground('#EFF4FF')
      .setFontColor('#001E40');
    return sheet;
  }

  function ensureSchema_() {
    Object.keys(SHEET_SCHEMAS).forEach(function(name) {
      ensureSheet_(name, SHEET_SCHEMAS[name]);
    });
  }

  function getHeaders_(sheet) {
    if (!sheet || sheet.getLastColumn() === 0) return [];
    return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  }

  function serializeCell_(value) {
    if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
      return Utilities.formatDate(value, APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
    }
    return value === null || value === undefined ? '' : value;
  }

  function rowToObject_(headers, row) {
    var object = {};
    headers.forEach(function(header, index) {
      object[header] = serializeCell_(row[index]);
    });
    return object;
  }

  function readRows_(name) {
    var sheet = getSheet_(name);
    if (!sheet) return [];
    var headers = getHeaders_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    return values
      .filter(function(row) {
        return row.some(function(value) { return value !== '' && value !== null; });
      })
      .map(function(row) {
        return rowToObject_(headers, row);
      });
  }

  function readRowsByDateDesc_(name, dateField, start, end) {
    var sheet = getSheet_(name);
    if (!sheet) return [];
    var headers = getHeaders_(sheet);
    var dateIndex = headers.indexOf(dateField);
    var lastRow = sheet.getLastRow();
    if (dateIndex === -1 || lastRow < 2) return readRows_(name);

    var rows = [];
    var chunkSize = 500;
    var startDate = start ? coerceDate_(String(start).slice(0, 10) + 'T00:00:00') : null;

    for (var endRow = lastRow; endRow >= 2; endRow -= chunkSize) {
      var startRow = Math.max(2, endRow - chunkSize + 1);
      var values = sheet.getRange(startRow, 1, endRow - startRow + 1, headers.length).getValues();
      for (var i = values.length - 1; i >= 0; i--) {
        var row = rowToObject_(headers, values[i]);
        var rowDateText = row[dateField] || row.created_at;
        var rowDate = coerceDate_(rowDateText);
        if (startDate && rowDate && rowDate < startDate) {
          endRow = 1;
          break;
        }
        if (dateInRange_(rowDateText, start, end)) rows.push(row);
      }
    }
    return rows;
  }

  function objectToRow_(headers, object) {
    return headers.map(function(header) {
      return object[header] === undefined || object[header] === null ? '' : object[header];
    });
  }

  function appendObject_(name, object) {
    var sheet = ensureSheet_(name, SHEET_SCHEMAS[name]);
    var headers = getHeaders_(sheet);
    var nextRow = sheet.getLastRow() + 1;
    if (nextRow > sheet.getMaxRows()) {
      sheet.insertRowsAfter(sheet.getMaxRows(), nextRow - sheet.getMaxRows());
    }
    sheet.getRange(nextRow, 1, 1, headers.length).setValues([objectToRow_(headers, object)]);
    return object;
  }

  function writeObjects_(name, rows) {
    var sheet = ensureSheet_(name, SHEET_SCHEMAS[name]);
    var headers = getHeaders_(sheet);
    var maxRows = Math.max(sheet.getLastRow() - 1, 0);
    if (maxRows) sheet.getRange(2, 1, maxRows, headers.length).clearContent();
    if (rows.length) {
      sheet.getRange(2, 1, rows.length, headers.length).setValues(rows.map(function(row) {
        return objectToRow_(headers, row);
      }));
    }
  }

  function findRowNumberByKey_(sheet, headers, key, value) {
    var keyIndex = headers.indexOf(key);
    if (keyIndex === -1) throw new Error('Missing key column: ' + key);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return null;
    var values = sheet.getRange(2, keyIndex + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][0]) === String(value)) return i + 2;
    }
    return null;
  }

  function findByKey_(name, key, value) {
    var sheet = ensureSheet_(name, SHEET_SCHEMAS[name]);
    var headers = getHeaders_(sheet);
    var rowNumber = findRowNumberByKey_(sheet, headers, key, value);
    if (!rowNumber) return null;
    return rowToObject_(headers, sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0]);
  }

  function findByNormalizedKey_(name, key, value) {
    var sheet = ensureSheet_(name, SHEET_SCHEMAS[name]);
    var headers = getHeaders_(sheet);
    var keyIndex = headers.indexOf(key);
    var lastRow = sheet.getLastRow();
    if (keyIndex === -1 || lastRow < 2) return null;
    var target = normalizeText_(value);
    var values = sheet.getRange(2, keyIndex + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      if (normalizeText_(values[i][0]) === target) {
        return rowToObject_(headers, sheet.getRange(i + 2, 1, 1, headers.length).getValues()[0]);
      }
    }
    return null;
  }

  function updateByKey_(name, key, value, patch) {
    var sheet = ensureSheet_(name, SHEET_SCHEMAS[name]);
    var headers = getHeaders_(sheet);
    var rowNumber = findRowNumberByKey_(sheet, headers, key, value);
    if (!rowNumber) return null;
    var object = rowToObject_(headers, sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0]);
    Object.keys(patch).forEach(function(field) {
      object[field] = patch[field];
    });
    sheet.getRange(rowNumber, 1, 1, headers.length).setValues([objectToRow_(headers, object)]);
    return object;
  }

  function upsertByKey_(name, key, value, object) {
    var updated = updateByKey_(name, key, value, object);
    if (updated) return updated;
    return appendObject_(name, object);
  }

  function getLastNumericId_(name) {
    var sheet = ensureSheet_(name, SHEET_SCHEMAS[name]);
    var headers = getHeaders_(sheet);
    var idIndex = headers.indexOf('id');
    var lastRow = sheet.getLastRow();
    if (idIndex === -1 || lastRow < 2) return 0;

    var chunkSize = 200;
    for (var endRow = lastRow; endRow >= 2; endRow -= chunkSize) {
      var startRow = Math.max(2, endRow - chunkSize + 1);
      var values = sheet.getRange(startRow, idIndex + 1, endRow - startRow + 1, 1).getValues();
      for (var i = values.length - 1; i >= 0; i--) {
        var id = Number(values[i][0]);
        if (id && !isNaN(id)) return id;
      }
    }
    return 0;
  }

  function getNextId_(name) {
    var props = PropertiesService.getScriptProperties();
    var key = 'NEXT_ID_' + name;
    var next = getLastNumericId_(name) + 1;
    props.setProperty(key, String(next + 1));
    return next;
  }

  function syncSequences_() {
    var props = PropertiesService.getScriptProperties();
    [
      SHEET_NAMES.USERS,
      SHEET_NAMES.DEPARTMENTS,
      SHEET_NAMES.FUNCTIONAL_DIRECTIONS,
      SHEET_NAMES.REGIONAL_DIRECTIONS,
      SHEET_NAMES.ITEMS,
      SHEET_NAMES.INVENTORY_ENTRIES,
      SHEET_NAMES.INVENTORY_EXITS,
      SHEET_NAMES.AUDIT_LOGS
    ].forEach(function(name) {
      props.setProperty('NEXT_ID_' + name, String(getLastNumericId_(name) + 1));
    });
  }

  function indexBy_(rows, field) {
    return rows.reduce(function(index, row) {
      if (row[field] !== '' && row[field] !== undefined) index[String(row[field])] = row;
      return index;
    }, {});
  }

  return {
    getSpreadsheet_: getSpreadsheet_,
    getSheet_: getSheet_,
    ensureSheet_: ensureSheet_,
    ensureSchema_: ensureSchema_,
    readRows_: readRows_,
    readRowsByDateDesc_: readRowsByDateDesc_,
    appendObject_: appendObject_,
    writeObjects_: writeObjects_,
    findByKey_: findByKey_,
    findByNormalizedKey_: findByNormalizedKey_,
    updateByKey_: updateByKey_,
    upsertByKey_: upsertByKey_,
    getNextId_: getNextId_,
    syncSequences_: syncSequences_,
    indexBy_: indexBy_
  };
})();
