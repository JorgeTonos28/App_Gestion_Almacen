function getConfigMap_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('config_map_v1');
  if (cached) return JSON.parse(cached);

  var rows = SheetStore.readRows_(SHEET_NAMES.CONFIG);
  var map = {};
  rows.forEach(function(row) {
    if (row.key) map[String(row.key).trim()] = row.value;
  });
  cache.put('config_map_v1', JSON.stringify(map), 300);
  return map;
}

function getConfigValue_(key, fallback) {
  var value = getConfigMap_()[key];
  return value === undefined || value === '' ? fallback : value;
}

function clearRuntimeCache_() {
  var cache = CacheService.getScriptCache();
  cache.remove('config_map_v1');
}

function setConfigValue_(key, value, description) {
  SheetStore.upsertByKey_(SHEET_NAMES.CONFIG, 'key', key, {
    key: key,
    value: value,
    description: description || '',
    updated_at: nowIso_()
  });
  clearRuntimeCache_();
}

function extractDriveFileId_(value) {
  var text = String(value || '').trim();
  if (!text) return '';
  var fileMatch = text.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return fileMatch[1];
  var idMatch = text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return idMatch[1];
  return text;
}

function getImageDataUrlFromConfig_(key) {
  var fileId = extractDriveFileId_(getConfigValue_(key, ''));
  if (!fileId) return '';

  var cacheKey = 'img_' + key + '_' + fileId;
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) return cached;

  try {
    var file = DriveApp.getFileById(fileId);
    var blob = file.getBlob();
    var contentType = blob.getContentType() || 'image/png';
    var dataUrl = 'data:' + contentType + ';base64,' + Utilities.base64Encode(blob.getBytes());
    cache.put(cacheKey, dataUrl, 21600);
    return dataUrl;
  } catch (error) {
    console.warn('Image not available for config key ' + key + ': ' + error.message);
    return '';
  }
}

function getDriveImageUrlFromConfig_(key) {
  var fileId = extractDriveFileId_(getConfigValue_(key, ''));
  return fileId ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fileId) + '&sz=w1000' : '';
}

var SetupService = (function() {
  function setupProject_() {
    SheetStore.ensureSchema_();
    seedConfig_();
    seedFirstAdmin_();
    SheetStore.syncSequences_();
    var balanceResult = InventoryService.rebuildBalances_();

    return {
      version: APP_VERSION,
      spreadsheetId: SheetStore.getSpreadsheet_().getId(),
      spreadsheetUrl: SheetStore.getSpreadsheet_().getUrl(),
      sheets: Object.keys(SHEET_SCHEMAS),
      balances: balanceResult
    };
  }

  function seedConfig_() {
    var existing = getConfigMap_();
    DEFAULT_CONFIG_ROWS.forEach(function(row) {
      var key = row[0];
      if (existing[key] === undefined) {
        SheetStore.appendObject_(SHEET_NAMES.CONFIG, {
          key: key,
          value: row[1],
          description: row[2],
          updated_at: nowIso_()
        });
      }
    });
    CacheService.getScriptCache().remove('config_map_v1');
  }

  function seedFirstAdmin_() {
    var users = SheetStore.readRows_(SHEET_NAMES.USERS);
    if (users.length) return;

    var email = normalizeEmail_(Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail());
    if (!email) return;

    var name = email.split('@')[0].replace(/[._-]+/g, ' ');
    SheetStore.appendObject_(SHEET_NAMES.USERS, {
      id: 1,
      name: name,
      email: email,
      role: ROLES.ADMIN,
      department_id: '',
      created_at: nowIso_(),
      updated_at: nowIso_(),
      status: 'ACTIVO'
    });
  }

  return {
    setupProject_: setupProject_
  };
})();
