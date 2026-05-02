var AuditService = (function() {
  function log_(action, model, modelId, description, requestId) {
    var user = AuthService.getCurrentUser_();
    SheetStore.appendObject_(SHEET_NAMES.AUDIT_LOGS, {
      id: SheetStore.getNextId_(SHEET_NAMES.AUDIT_LOGS),
      user_id: user.id || '',
      action: action,
      model: model,
      model_id: modelId || '',
      description: description || '',
      created_at: nowIso_(),
      updated_at: nowIso_(),
      actor_email: user.email || '',
      request_id: requestId || ''
    });
  }

  function list_(filters) {
    AuthService.requireRole_([ROLES.ADMIN]);
    filters = filters || {};
    filters.start_date = filters.start_date || dateOnlyIso_(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
    filters.end_date = filters.end_date || dateOnlyIso_(new Date());
    return listPaged_(filters);
  }

  function listPaged_(filters) {
    var sheet = SheetStore.getSheet_(SHEET_NAMES.AUDIT_LOGS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { data: [], page: 1, pageSize: Number(filters.pageSize) || 25, total: 0, pages: 1 };
    }

    var page = Math.max(1, Number(filters.page) || 1);
    var maxPageSize = filters.client_cache ? 3000 : 200;
    var pageSize = Math.max(1, Math.min(maxPageSize, Number(filters.pageSize) || Number(filters.limit) || Number(getConfigValue_('page_size', 25)) || 25));
    var offset = (page - 1) * pageSize;
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    var lastRow = sheet.getLastRow();
    var chunkSize = 500;
    var matched = 0;
    var data = [];
    var startDate = filters.start_date ? coerceDate_(String(filters.start_date).slice(0, 10) + 'T00:00:00') : null;

    for (var endRow = lastRow; endRow >= 2; endRow -= chunkSize) {
      var startRow = Math.max(2, endRow - chunkSize + 1);
      var values = sheet.getRange(startRow, 1, endRow - startRow + 1, headers.length).getValues();
      for (var i = values.length - 1; i >= 0; i--) {
        var row = rowToObject_(headers, values[i]);
        var createdAt = coerceDate_(row.created_at);

        if (startDate && createdAt && createdAt < startDate) {
          endRow = 1;
          break;
        }

        if (!matchesFilters_(row, filters)) continue;

        if (matched >= offset && data.length < pageSize) data.push(row);
        matched += 1;
      }
    }

    return {
      data: data,
      page: page,
      pageSize: pageSize,
      total: matched,
      pages: Math.max(1, Math.ceil(matched / pageSize)),
      clientCache: !!filters.client_cache,
      capped: !!filters.client_cache && matched > pageSize,
      limit: pageSize
    };
  }

  function rowToObject_(headers, row) {
    var object = {};
    headers.forEach(function(header, index) {
      var value = row[index];
      if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
        value = Utilities.formatDate(value, APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
      }
      object[header] = value === null || value === undefined ? '' : value;
    });
    return object;
  }

  function matchesFilters_(row, filters) {
    if ((filters.start_date || filters.end_date) && !dateInRange_(row.created_at, filters.start_date, filters.end_date)) return false;
    if (filters.user_id && String(row.user_id) !== String(filters.user_id)) return false;
    if (filters.model && normalizeText_(row.model) !== normalizeText_(filters.model)) return false;
    if (filters.action && normalizeText_(row.action).indexOf(normalizeText_(filters.action)) === -1) return false;
    return includesText_(row, filters.query, ['description', 'actor_email', 'model', 'action']);
  }

  return {
    log_: log_,
    list_: list_
  };
})();
