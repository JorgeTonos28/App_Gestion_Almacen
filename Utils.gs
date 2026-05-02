function nowIso_() {
  return Utilities.formatDate(new Date(), APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
}

function dateOnlyIso_(value) {
  var date = coerceDate_(value);
  return date ? Utilities.formatDate(date, APP_TIMEZONE, 'yyyy-MM-dd') : '';
}

function displayDateTime_(value) {
  var date = coerceDate_(value);
  return date ? Utilities.formatDate(date, APP_TIMEZONE, 'yyyy-MM-dd HH:mm:ss') : '';
}

function coerceDate_(value) {
  if (!value) return null;
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return value;
  }
  var text = String(value).trim();
  if (!text) return null;
  text = text.replace(' ', 'T');
  var date = new Date(text);
  if (!isNaN(date.getTime())) return date;
  return null;
}

function dateInRange_(value, start, end) {
  var date = coerceDate_(value);
  if (!date) return false;
  var startDate = start ? coerceDate_(String(start).slice(0, 10) + 'T00:00:00') : null;
  var endDate = end ? coerceDate_(String(end).slice(0, 10) + 'T23:59:59') : null;
  if (startDate && date < startDate) return false;
  if (endDate && date > endDate) return false;
  return true;
}

function normalizeText_(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeEmail_(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeRole_(role) {
  var value = normalizeText_(role);
  if (['admin', 'administrador', 'administrator'].indexOf(value) >= 0) return ROLES.ADMIN;
  if (['encargado', 'manager', 'supervisor'].indexOf(value) >= 0) return ROLES.MANAGER;
  if (['auxiliar', 'operador'].indexOf(value) >= 0) return ROLES.AUXILIARY;
  if (['colaborador', 'usuario', 'user'].indexOf(value) >= 0) return ROLES.COLLABORATOR;
  return ROLES.COLLABORATOR;
}

function normalizeStatus_(status) {
  var value = normalizeText_(status);
  if (!value) return 'ACTIVO';
  if (['activo', 'active', 'habilitado'].indexOf(value) >= 0) return 'ACTIVO';
  if (['pendiente', 'pending'].indexOf(value) >= 0) return 'PENDIENTE';
  if (['inactivo', 'inactive', 'bloqueado', 'disabled'].indexOf(value) >= 0) return 'INACTIVO';
  if (['anulado', 'void', 'voided', 'cancelado'].indexOf(value) >= 0) return 'ANULADO';
  return String(status).toUpperCase();
}

function toNumber_(value) {
  if (value === null || value === undefined || value === '') return 0;
  var number = Number(String(value).replace(',', '.'));
  return isNaN(number) ? 0 : number;
}

function toPositiveNumber_(value, label) {
  var number = toNumber_(value);
  if (!(number > 0)) throwUserError_((label || 'La cantidad') + ' debe ser mayor que cero.', 'VALIDATION');
  return number;
}

function toId_(value, label) {
  var id = Number(value);
  if (!id || isNaN(id)) throwUserError_((label || 'ID') + ' inválido.', 'VALIDATION');
  return id;
}

function isActiveRow_(row) {
  return normalizeStatus_(row.status) !== 'ANULADO' && normalizeStatus_(row.status) !== 'INACTIVO';
}

function stockStatus_(stock, minStock) {
  var safeStock = toNumber_(stock);
  var safeMin = toNumber_(minStock);
  if (safeStock <= 0) return 'agotado';
  if (safeMin > 0 && safeStock <= safeMin) return 'bajo_stock';
  return 'disponible';
}

function statusLabel_(status) {
  var value = normalizeText_(status);
  if (value === 'agotado') return 'Agotado';
  if (value === 'bajo_stock') return 'Bajo stock';
  if (value === 'disponible') return 'Disponible';
  return status || 'N/D';
}

function paginate_(rows, options) {
  var page = Math.max(1, Number(options && options.page) || 1);
  var pageSize = Math.max(1, Math.min(200, Number(options && options.pageSize) || Number(getConfigValue_('page_size', 25)) || 25));
  var total = rows.length;
  var pages = Math.max(1, Math.ceil(total / pageSize));
  var start = (page - 1) * pageSize;
  return {
    data: rows.slice(start, start + pageSize),
    page: page,
    pageSize: pageSize,
    total: total,
    pages: pages
  };
}

function clientCacheResult_(rows, options) {
  var limit = Math.max(1, Math.min(3000, Number(options && options.limit) || Number(getConfigValue_('client_cache_limit', 1000)) || 1000));
  return {
    data: rows.slice(0, limit),
    page: 1,
    pageSize: limit,
    total: rows.length,
    pages: 1,
    clientCache: true,
    capped: rows.length > limit,
    limit: limit
  };
}

function throwUserError_(message, code) {
  var error = new Error(message);
  error.userMessage = message;
  error.code = code || 'ERROR';
  throw error;
}

function safeApi_(fn) {
  try {
    return { ok: true, data: fn() };
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return {
      ok: false,
      code: error && error.code ? error.code : 'ERROR',
      message: error && error.userMessage
        ? error.userMessage
        : 'No se pudo completar la operación. Intente nuevamente o contacte al administrador.'
    };
  }
}

function makeRequestId_() {
  return Utilities.getUuid();
}

function includesText_(row, query, fields) {
  var q = normalizeText_(query);
  if (!q) return true;
  return fields.some(function(field) {
    return normalizeText_(row[field]).indexOf(q) >= 0;
  });
}

function sortByDateDesc_(rows, field) {
  return rows.sort(function(a, b) {
    return (coerceDate_(b[field]) || new Date(0)) - (coerceDate_(a[field]) || new Date(0));
  });
}
