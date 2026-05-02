var InventoryService = (function() {
  function getCatalogs_() {
    var users = SheetStore.readRows_(SHEET_NAMES.USERS).map(function(user) {
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: normalizeRole_(user.role),
        roleLabel: ROLE_LABELS[normalizeRole_(user.role)] || user.role,
        department_id: user.department_id,
        status: normalizeStatus_(user.status)
      };
    });

    return {
      items: getInventoryRows_().filter(function(item) { return normalizeStatus_(item.item_status) !== 'INACTIVO'; }),
      users: users.filter(function(user) { return user.status === 'ACTIVO'; }),
      departments: SheetStore.readRows_(SHEET_NAMES.DEPARTMENTS).filter(isActiveRow_),
      regionalDirections: SheetStore.readRows_(SHEET_NAMES.REGIONAL_DIRECTIONS).filter(isActiveRow_),
      functionalDirections: SheetStore.readRows_(SHEET_NAMES.FUNCTIONAL_DIRECTIONS).filter(isActiveRow_)
    };
  }

  function getInventoryRows_() {
    var items = SheetStore.readRows_(SHEET_NAMES.ITEMS);
    var balances = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.INVENTORY_BALANCES), 'item_id');
    var defaultMin = Number(getConfigValue_('low_stock_default', 5)) || 0;

    return items.map(function(item) {
      var balance = balances[String(item.id)] || {};
      var minStock = item.stock_min !== '' && item.stock_min !== undefined ? toNumber_(item.stock_min) : defaultMin;
      var stock = toNumber_(balance.stock);
      var status = balance.status || stockStatus_(stock, minStock);
      return {
        id: item.id,
        name: item.name,
        unit: item.unit,
        code: item.code || '',
        category: item.category || '',
        notes: item.notes || '',
        stock_min: minStock,
        stock: stock,
        total_entries: toNumber_(balance.total_entries),
        total_exits: toNumber_(balance.total_exits),
        status: status,
        statusLabel: statusLabel_(status),
        item_status: normalizeStatus_(item.status),
        last_movement_at: balance.last_movement_at || '',
        created_at: item.created_at || '',
        updated_at: item.updated_at || ''
      };
    }).sort(function(a, b) {
      return String(a.name).localeCompare(String(b.name));
    });
  }

  function rebuildBalances_() {
    var items = SheetStore.readRows_(SHEET_NAMES.ITEMS);
    var entries = SheetStore.readRows_(SHEET_NAMES.INVENTORY_ENTRIES).filter(isActiveRow_);
    var exits = SheetStore.readRows_(SHEET_NAMES.INVENTORY_EXITS).filter(isActiveRow_);
    var defaultMin = Number(getConfigValue_('low_stock_default', 5)) || 0;
    var index = {};
    var warnings = [];

    items.forEach(function(item) {
      var minStock = item.stock_min !== '' && item.stock_min !== undefined ? toNumber_(item.stock_min) : defaultMin;
      index[String(item.id)] = {
        item_id: item.id,
        item_name: item.name,
        unit: item.unit,
        stock_min: minStock,
        total_entries: 0,
        total_exits: 0,
        stock: 0,
        status: 'agotado',
        last_entry_at: '',
        last_exit_at: '',
        last_movement_at: '',
        last_recalculated_at: nowIso_(),
        updated_at: nowIso_()
      };
    });

    entries.forEach(function(entry) {
      var balance = index[String(entry.item_id)];
      if (!balance) {
        warnings.push('Entrada huérfana ID ' + entry.id + ' apunta al artículo ' + entry.item_id);
        return;
      }
      balance.total_entries += toNumber_(entry.quantity);
      if (!balance.last_entry_at || (coerceDate_(entry.entry_date) || new Date(0)) > (coerceDate_(balance.last_entry_at) || new Date(0))) {
        balance.last_entry_at = entry.entry_date || entry.created_at || '';
      }
    });

    exits.forEach(function(exit) {
      var balance = index[String(exit.item_id)];
      if (!balance) {
        warnings.push('Salida huérfana ID ' + exit.id + ' apunta al artículo ' + exit.item_id);
        return;
      }
      balance.total_exits += toNumber_(exit.quantity);
      if (!balance.last_exit_at || (coerceDate_(exit.exit_date) || new Date(0)) > (coerceDate_(balance.last_exit_at) || new Date(0))) {
        balance.last_exit_at = exit.exit_date || exit.created_at || '';
      }
    });

    var rows = Object.keys(index).map(function(key) {
      var balance = index[key];
      balance.stock = balance.total_entries - balance.total_exits;
      balance.status = stockStatus_(balance.stock, balance.stock_min);
      balance.last_movement_at = latestDateText_(balance.last_entry_at, balance.last_exit_at);
      return balance;
    });

    SheetStore.writeObjects_(SHEET_NAMES.INVENTORY_BALANCES, rows);
    return {
      itemCount: items.length,
      entryCount: entries.length,
      exitCount: exits.length,
      warningCount: warnings.length,
      warnings: warnings.slice(0, 25),
      recalculatedAt: nowIso_()
    };
  }

  function latestDateText_(a, b) {
    var da = coerceDate_(a);
    var db = coerceDate_(b);
    if (!da) return b || '';
    if (!db) return a || '';
    return da >= db ? a : b;
  }

  function getBalanceForItem_(itemId) {
    return SheetStore.findByKey_(SHEET_NAMES.INVENTORY_BALANCES, 'item_id', itemId);
  }

  function updateBalanceDelta_(item, entryDelta, exitDelta, movementDate) {
    var current = getBalanceForItem_(item.id) || {
      item_id: item.id,
      item_name: item.name,
      unit: item.unit,
      stock_min: item.stock_min || getConfigValue_('low_stock_default', 5),
      total_entries: 0,
      total_exits: 0,
      stock: 0,
      status: 'agotado',
      last_entry_at: '',
      last_exit_at: '',
      last_movement_at: '',
      last_recalculated_at: nowIso_(),
      updated_at: nowIso_()
    };

    current.item_name = item.name;
    current.unit = item.unit;
    current.stock_min = item.stock_min || current.stock_min || getConfigValue_('low_stock_default', 5);
    current.total_entries = toNumber_(current.total_entries) + toNumber_(entryDelta);
    current.total_exits = toNumber_(current.total_exits) + toNumber_(exitDelta);
    current.stock = current.total_entries - current.total_exits;
    current.status = stockStatus_(current.stock, current.stock_min);
    if (entryDelta) current.last_entry_at = movementDate || nowIso_();
    if (exitDelta) current.last_exit_at = movementDate || nowIso_();
    current.last_movement_at = latestDateText_(current.last_entry_at, current.last_exit_at);
    current.updated_at = nowIso_();

    SheetStore.upsertByKey_(SHEET_NAMES.INVENTORY_BALANCES, 'item_id', item.id, current);
    return current;
  }

  function getDashboard_(filters) {
    AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY, ROLES.COLLABORATOR]);
    filters = filters || {};
    var inventory = getInventoryRows_();
    var entries = SheetStore.readRows_(SHEET_NAMES.INVENTORY_ENTRIES).filter(isActiveRow_);
    var exits = SheetStore.readRows_(SHEET_NAMES.INVENTORY_EXITS).filter(isActiveRow_);
    var monthStart = Utilities.formatDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1), APP_TIMEZONE, 'yyyy-MM-dd');
    var today = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');

    var entriesMonth = entries.filter(function(row) { return dateInRange_(row.entry_date || row.created_at, monthStart, today); });
    var exitsMonth = exits.filter(function(row) { return dateInRange_(row.exit_date || row.created_at, monthStart, today); });

    return {
      kpis: {
        totalItems: inventory.length,
        inStock: inventory.filter(function(row) { return row.stock > 0; }).length,
        outOfStock: inventory.filter(function(row) { return row.stock <= 0; }).length,
        lowStock: inventory.filter(function(row) { return row.status === 'bajo_stock'; }).length,
        entriesMonth: entriesMonth.length,
        exitsMonth: exitsMonth.length,
        totalDispatchedMonth: exitsMonth.reduce(function(sum, row) { return sum + toNumber_(row.quantity); }, 0)
      },
      inventory: inventory,
      movementSeries: getMovementSeries_(entries, exits),
      exitsByDepartment: getExitsByDepartment_(exitsMonth)
    };
  }

  function getMovementSeries_(entries, exits) {
    var months = {};
    function bucket(row, field, type) {
      var date = coerceDate_(row[field]);
      if (!date) return;
      var key = Utilities.formatDate(date, APP_TIMEZONE, 'yyyy-MM');
      if (!months[key]) months[key] = { month: key, entries: 0, exits: 0 };
      months[key][type] += toNumber_(row.quantity);
    }
    entries.forEach(function(row) { bucket(row, 'entry_date', 'entries'); });
    exits.forEach(function(row) { bucket(row, 'exit_date', 'exits'); });
    return Object.keys(months).sort().slice(-6).map(function(key) { return months[key]; });
  }

  function getExitsByDepartment_(exits) {
    var departments = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.DEPARTMENTS), 'id');
    var totals = {};
    exits.forEach(function(row) {
      var name = departments[String(row.department_id)] ? departments[String(row.department_id)].name : 'N/D';
      totals[name] = (totals[name] || 0) + toNumber_(row.quantity);
    });
    return Object.keys(totals).map(function(name) {
      return { department: name, quantity: totals[name] };
    }).sort(function(a, b) {
      return b.quantity - a.quantity;
    }).slice(0, 8);
  }

  function listItems_(filters) {
    AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER]);
    filters = filters || {};
    var rows = getInventoryRows_().filter(function(row) {
      if (filters.status && filters.status !== 'todos' && row.status !== filters.status) return false;
      return includesText_(row, filters.query, ['name', 'unit', 'code', 'category']);
    });
    return paginate_(rows, filters);
  }

  function saveItem_(payload) {
    var user = AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER]);
    payload = payload || {};
    var name = String(payload.name || '').trim();
    var unit = String(payload.unit || '').trim();
    if (!name) throwUserError_('El nombre del artículo es obligatorio.', 'VALIDATION');
    if (!unit) throwUserError_('La unidad del artículo es obligatoria.', 'VALIDATION');

    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var items = SheetStore.readRows_(SHEET_NAMES.ITEMS);
      var existing = payload.id ? items.filter(function(item) { return String(item.id) === String(payload.id); })[0] : null;
      var duplicate = items.some(function(item) {
        return normalizeText_(item.name) === normalizeText_(name) && String(item.id) !== String(payload.id || '');
      });
      if (duplicate) throwUserError_('Ya existe un artículo con ese nombre.', 'VALIDATION');

      var item = {
        id: existing ? existing.id : SheetStore.getNextId_(SHEET_NAMES.ITEMS),
        name: name,
        unit: unit,
        created_at: existing ? existing.created_at : nowIso_(),
        updated_at: nowIso_(),
        stock_min: payload.stock_min === '' || payload.stock_min === undefined ? getConfigValue_('low_stock_default', 5) : toNumber_(payload.stock_min),
        code: payload.code || (existing ? existing.code : ''),
        category: payload.category || (existing ? existing.category : ''),
        status: normalizeStatus_(payload.status || (existing ? existing.status : 'ACTIVO')),
        notes: payload.notes || ''
      };

      SheetStore.upsertByKey_(SHEET_NAMES.ITEMS, 'id', item.id, item);
      updateBalanceDelta_(item, 0, 0, '');
      AuditService.log_(existing ? 'update' : 'create', SHEET_NAMES.ITEMS, item.id, (existing ? 'Actualizó' : 'Creó') + ' artículo: ' + item.name);
      return item;
    } finally {
      lock.releaseLock();
    }
  }

  function listEntries_(filters) {
    AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
    filters = filters || {};
    var items = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.ITEMS), 'id');
    var users = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.USERS), 'id');
    var sourceRows = (filters.start_date || filters.end_date)
      ? SheetStore.readRowsByDateDesc_(SHEET_NAMES.INVENTORY_ENTRIES, 'entry_date', filters.start_date, filters.end_date)
      : SheetStore.readRows_(SHEET_NAMES.INVENTORY_ENTRIES);
    var rows = sourceRows.filter(isActiveRow_).map(function(row) {
      row.item_name = items[String(row.item_id)] ? items[String(row.item_id)].name : 'N/D';
      row.unit = items[String(row.item_id)] ? items[String(row.item_id)].unit : '';
      row.user_name = users[String(row.user_id)] ? users[String(row.user_id)].name : 'N/D';
      return row;
    }).filter(function(row) {
      return includesText_(row, filters.query, ['item_name', 'purchase_order_number', 'user_name']);
    });
    sortByDateDesc_(rows, 'entry_date');
    if (filters.client_cache) return clientCacheResult_(rows, filters);
    return paginate_(rows, filters);
  }

  function createEntry_(payload) {
    var user = AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
    payload = payload || {};
    var itemId = toId_(payload.item_id, 'Artículo');
    var quantity = toPositiveNumber_(payload.quantity, 'La cantidad de entrada');
    var requestId = makeRequestId_();

    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var item = SheetStore.findByKey_(SHEET_NAMES.ITEMS, 'id', itemId);
      if (!item || normalizeStatus_(item.status) === 'INACTIVO') throwUserError_('El artículo seleccionado no existe o está inactivo.', 'VALIDATION');

      var row = {
        id: SheetStore.getNextId_(SHEET_NAMES.INVENTORY_ENTRIES),
        item_id: itemId,
        purchase_order_number: String(payload.purchase_order_number || '').trim(),
        quantity: quantity,
        user_id: user.id || '',
        entry_date: payload.entry_date || nowIso_(),
        created_at: nowIso_(),
        updated_at: nowIso_(),
        status: 'ACTIVO',
        voided_at: '',
        voided_by: '',
        void_reason: '',
        request_id: requestId
      };

      SheetStore.appendObject_(SHEET_NAMES.INVENTORY_ENTRIES, row);
      var balance = updateBalanceDelta_(item, quantity, 0, row.entry_date);
      AuditService.log_('create', SHEET_NAMES.INVENTORY_ENTRIES, row.id, 'Registró entrada de ' + quantity + ' ' + item.unit + ' de ' + item.name, requestId);
      row.item_name = item.name;
      row.unit = item.unit;
      row.user_name = user.name || user.email || 'N/D';
      return { entry: row, balance: balance };
    } finally {
      lock.releaseLock();
    }
  }

  function listExits_(filters) {
    AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
    filters = filters || {};
    var items = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.ITEMS), 'id');
    var users = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.USERS), 'id');
    var departments = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.DEPARTMENTS), 'id');
    var sourceRows = (filters.start_date || filters.end_date)
      ? SheetStore.readRowsByDateDesc_(SHEET_NAMES.INVENTORY_EXITS, 'exit_date', filters.start_date, filters.end_date)
      : SheetStore.readRows_(SHEET_NAMES.INVENTORY_EXITS);
    var rows = sourceRows.filter(isActiveRow_).map(function(row) {
      row.item_name = items[String(row.item_id)] ? items[String(row.item_id)].name : 'N/D';
      row.unit = items[String(row.item_id)] ? items[String(row.item_id)].unit : '';
      row.receiver_name = users[String(row.receiver_id)] ? users[String(row.receiver_id)].name : 'N/D';
      row.creator_name = users[String(row.user_id)] ? users[String(row.user_id)].name : 'N/D';
      row.department_name = departments[String(row.department_id)] ? departments[String(row.department_id)].name : 'N/D';
      return row;
    }).filter(function(row) {
      if (filters.department_id && String(row.department_id) !== String(filters.department_id)) return false;
      return includesText_(row, filters.query, ['item_name', 'receiver_name', 'creator_name', 'department_name']);
    });
    sortByDateDesc_(rows, 'exit_date');
    if (filters.client_cache) return clientCacheResult_(rows, filters);
    return paginate_(rows, filters);
  }

  function createExit_(payload) {
    var user = AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
    payload = payload || {};
    var itemId = toId_(payload.item_id, 'Artículo');
    var quantity = toPositiveNumber_(payload.quantity, 'La cantidad de salida');
    var receiverId = toId_(payload.receiver_id, 'Receptor');
    var requestId = makeRequestId_();

    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var item = SheetStore.findByKey_(SHEET_NAMES.ITEMS, 'id', itemId);
      var receiver = SheetStore.findByKey_(SHEET_NAMES.USERS, 'id', receiverId);
      if (!item || normalizeStatus_(item.status) === 'INACTIVO') throwUserError_('El artículo seleccionado no existe o está inactivo.', 'VALIDATION');
      if (!receiver || normalizeStatus_(receiver.status) !== 'ACTIVO') throwUserError_('El receptor seleccionado no existe o está inactivo.', 'VALIDATION');

      var balance = getBalanceForItem_(itemId);
      var stock = balance ? toNumber_(balance.stock) : 0;
      if (quantity > stock) {
        throwUserError_('La cantidad solicitada excede el stock disponible (' + stock + ').', 'VALIDATION');
      }

      var departmentId = receiver.department_id || payload.department_id || '';
      if (!departmentId) throwUserError_('El receptor no tiene departamento asociado.', 'VALIDATION');

      var row = {
        id: SheetStore.getNextId_(SHEET_NAMES.INVENTORY_EXITS),
        item_id: itemId,
        quantity: quantity,
        receiver_id: receiverId,
        department_id: departmentId,
        exit_date: payload.exit_date || nowIso_(),
        created_at: nowIso_(),
        updated_at: nowIso_(),
        user_id: user.id || '',
        status: 'ACTIVO',
        voided_at: '',
        voided_by: '',
        void_reason: '',
        request_id: requestId,
        observation: String(payload.observation || '').trim()
      };

      SheetStore.appendObject_(SHEET_NAMES.INVENTORY_EXITS, row);
      var updatedBalance = updateBalanceDelta_(item, 0, quantity, row.exit_date);
      AuditService.log_('create', SHEET_NAMES.INVENTORY_EXITS, row.id, 'Registró salida de ' + quantity + ' ' + item.unit + ' de ' + item.name + ' para ' + receiver.name, requestId);
      row.item_name = item.name;
      row.unit = item.unit;
      row.receiver_name = receiver.name;
      row.creator_name = user.name || user.email || 'N/D';
      var department = departmentId ? SheetStore.findByKey_(SHEET_NAMES.DEPARTMENTS, 'id', departmentId) : null;
      row.department_name = department ? department.name : 'N/D';
      return { exit: row, balance: updatedBalance };
    } finally {
      lock.releaseLock();
    }
  }

  function voidMovement_(payload) {
    var user = AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
    payload = payload || {};
    var type = payload.type === 'entry' ? 'entry' : 'exit';
    var sheetName = type === 'entry' ? SHEET_NAMES.INVENTORY_ENTRIES : SHEET_NAMES.INVENTORY_EXITS;
    var id = toId_(payload.id, 'Movimiento');
    var reason = String(payload.reason || '').trim();
    if (!reason) throwUserError_('Debe indicar una razón para anular.', 'VALIDATION');

    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var movement = SheetStore.findByKey_(sheetName, 'id', id);
      if (!movement || normalizeStatus_(movement.status) === 'ANULADO') throwUserError_('El movimiento no existe o ya fue anulado.', 'VALIDATION');
      var item = SheetStore.findByKey_(SHEET_NAMES.ITEMS, 'id', movement.item_id);
      if (!item) throwUserError_('El movimiento apunta a un artículo inexistente.', 'VALIDATION');

      if (type === 'entry') {
        var balance = getBalanceForItem_(item.id);
        var stock = balance ? toNumber_(balance.stock) : 0;
        if (toNumber_(movement.quantity) > stock) {
          throwUserError_('No se puede anular esta entrada porque dejaría el stock en negativo.', 'VALIDATION');
        }
        var updatedBalance = updateBalanceDelta_(item, -toNumber_(movement.quantity), 0, nowIso_());
      } else {
        var updatedBalance = updateBalanceDelta_(item, 0, -toNumber_(movement.quantity), nowIso_());
      }

      SheetStore.updateByKey_(sheetName, 'id', id, {
        status: 'ANULADO',
        voided_at: nowIso_(),
        voided_by: user.id || '',
        void_reason: reason,
        updated_at: nowIso_()
      });
      AuditService.log_('void', sheetName, id, 'Anuló ' + (type === 'entry' ? 'entrada' : 'salida') + ' ID ' + id + ': ' + reason);
      return { id: id, type: type, balance: updatedBalance };
    } finally {
      lock.releaseLock();
    }
  }

  function getItemDetails_(payload) {
    AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
    payload = payload || {};
    var itemId = toId_(payload.item_id, 'Artículo');
    var items = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.ITEMS), 'id');
    var item = items[String(itemId)];
    if (!item) throwUserError_('Artículo no encontrado.', 'NOT_FOUND');

    var users = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.USERS), 'id');
    var departments = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.DEPARTMENTS), 'id');
    var balance = getBalanceForItem_(itemId) || {};

    var entries = SheetStore.readRows_(SHEET_NAMES.INVENTORY_ENTRIES).filter(isActiveRow_).filter(function(row) {
      return String(row.item_id) === String(itemId) && dateInRange_(row.entry_date || row.created_at, payload.start_date, payload.end_date);
    }).map(function(row) {
      row.user_name = users[String(row.user_id)] ? users[String(row.user_id)].name : 'N/D';
      return row;
    });

    var exits = SheetStore.readRows_(SHEET_NAMES.INVENTORY_EXITS).filter(isActiveRow_).filter(function(row) {
      return String(row.item_id) === String(itemId) && dateInRange_(row.exit_date || row.created_at, payload.start_date, payload.end_date);
    }).map(function(row) {
      row.receiver_name = users[String(row.receiver_id)] ? users[String(row.receiver_id)].name : 'N/D';
      row.creator_name = users[String(row.user_id)] ? users[String(row.user_id)].name : 'N/D';
      row.department_name = departments[String(row.department_id)] ? departments[String(row.department_id)].name : 'N/D';
      return row;
    });

    sortByDateDesc_(entries, 'entry_date');
    sortByDateDesc_(exits, 'exit_date');

    return {
      item: item,
      balance: balance,
      entries: entries.slice(0, 200),
      exits: exits.slice(0, 200),
      totals: {
        entries: entries.reduce(function(sum, row) { return sum + toNumber_(row.quantity); }, 0),
        exits: exits.reduce(function(sum, row) { return sum + toNumber_(row.quantity); }, 0)
      }
    };
  }

  return {
    getCatalogs_: getCatalogs_,
    getInventoryRows_: getInventoryRows_,
    rebuildBalances_: rebuildBalances_,
    getDashboard_: getDashboard_,
    listItems_: listItems_,
    saveItem_: saveItem_,
    listEntries_: listEntries_,
    createEntry_: createEntry_,
    listExits_: listExits_,
    createExit_: createExit_,
    voidMovement_: voidMovement_,
    getItemDetails_: getItemDetails_
  };
})();
