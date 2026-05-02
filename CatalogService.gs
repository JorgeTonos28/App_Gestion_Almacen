var CatalogService = (function() {
  function listUsers_(filters) {
    AuthService.requireRole_([ROLES.ADMIN]);
    filters = filters || {};
    var departments = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.DEPARTMENTS), 'id');
    var rows = SheetStore.readRows_(SHEET_NAMES.USERS).map(function(user) {
      user.role = normalizeRole_(user.role);
      user.roleLabel = ROLE_LABELS[user.role] || user.role;
      user.status = normalizeStatus_(user.status);
      user.department_name = departments[String(user.department_id)] ? departments[String(user.department_id)].name : 'N/D';
      return user;
    }).filter(function(user) {
      if (filters.role && normalizeRole_(filters.role) !== user.role) return false;
      if (filters.status && normalizeStatus_(filters.status) !== user.status) return false;
      return includesText_(user, filters.query, ['name', 'email', 'department_name', 'role']);
    }).sort(function(a, b) {
      return String(a.name).localeCompare(String(b.name));
    });
    if (filters.client_cache) return clientCacheResult_(rows, filters);
    return paginate_(rows, filters);
  }

  function saveUser_(payload) {
    return saveUserWithRoles_(payload, [ROLES.ADMIN]);
  }

  function saveUserWithRoles_(payload, allowedRoles) {
    AuthService.requireRole_(allowedRoles);
    payload = payload || {};
    var name = String(payload.name || '').trim();
    var email = normalizeEmail_(payload.email);
    if (!name) throwUserError_('El nombre del usuario es obligatorio.', 'VALIDATION');
    if (!email || email.indexOf('@') === -1) throwUserError_('Debe indicar un correo válido.', 'VALIDATION');

    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var users = SheetStore.readRows_(SHEET_NAMES.USERS);
      var existing = payload.id ? users.filter(function(user) { return String(user.id) === String(payload.id); })[0] : null;
      var duplicate = users.some(function(user) {
        return normalizeEmail_(user.email) === email && String(user.id) !== String(payload.id || '');
      });
      if (duplicate) throwUserError_('Ya existe un usuario con ese correo.', 'VALIDATION');

      var role = normalizeRole_(payload.role || ROLES.COLLABORATOR);
      var row = {
        id: existing ? existing.id : SheetStore.getNextId_(SHEET_NAMES.USERS),
        name: name,
        email: email,
        role: role,
        department_id: payload.department_id || '',
        created_at: existing ? existing.created_at : nowIso_(),
        updated_at: nowIso_(),
        status: normalizeStatus_(payload.status || 'ACTIVO')
      };

      SheetStore.upsertByKey_(SHEET_NAMES.USERS, 'id', row.id, row);
      AuditService.log_(existing ? 'update' : 'create', SHEET_NAMES.USERS, row.id, (existing ? 'Actualizó' : 'Creó') + ' usuario: ' + row.name);
      return row;
    } finally {
      lock.releaseLock();
    }
  }

  function quickCreateReceiver_(payload) {
    var actor = AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
    payload = payload || {};
    var name = String(payload.name || '').trim();
    var lastname = String(payload.lastname || '').trim();
    var departmentId = payload.department_id || actor.department_id || '';
    if (!name || !lastname) throwUserError_('Debe indicar nombre y apellido.', 'VALIDATION');
    if (!departmentId) throwUserError_('Debe indicar el departamento del colaborador.', 'VALIDATION');
    var email = normalizeEmail_(payload.email || (name.charAt(0) + lastname.replace(/\s+/g, '') + '@' + getConfigValue_('institution_domain', INSTITUTION_DOMAIN)));
    return saveUserWithRoles_({
      name: name + ' ' + lastname,
      email: email,
      role: ROLES.COLLABORATOR,
      department_id: departmentId,
      status: 'ACTIVO'
    }, [ROLES.ADMIN, ROLES.MANAGER, ROLES.AUXILIARY]);
  }

  function listDepartments_(filters) {
    AuthService.requireRole_([ROLES.ADMIN]);
    filters = filters || {};
    var regionals = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.REGIONAL_DIRECTIONS), 'id');
    var functionals = SheetStore.indexBy_(SheetStore.readRows_(SHEET_NAMES.FUNCTIONAL_DIRECTIONS), 'id');
    var departments = SheetStore.readRows_(SHEET_NAMES.DEPARTMENTS);
    var parents = SheetStore.indexBy_(departments, 'id');
    var users = SheetStore.readRows_(SHEET_NAMES.USERS);
    var userCount = users.reduce(function(index, user) {
      var key = String(user.department_id || '');
      index[key] = (index[key] || 0) + 1;
      return index;
    }, {});

    var rows = departments.map(function(row) {
      row.status = normalizeStatus_(row.status);
      row.regional_direction_name = regionals[String(row.regional_direction_id)] ? regionals[String(row.regional_direction_id)].name : 'N/D';
      row.functional_direction_name = functionals[String(row.functional_direction_id)] ? functionals[String(row.functional_direction_id)].name : 'N/D';
      row.parent_department_name = parents[String(row.parent_department_id)] ? parents[String(row.parent_department_id)].name : '';
      row.user_count = userCount[String(row.id)] || 0;
      return row;
    }).filter(function(row) {
      return includesText_(row, filters.query, ['name', 'regional_direction_name', 'functional_direction_name', 'parent_department_name']);
    }).sort(function(a, b) {
      return String(a.name).localeCompare(String(b.name));
    });
    if (filters.client_cache) return clientCacheResult_(rows, filters);
    return paginate_(rows, filters);
  }

  function saveDepartment_(payload) {
    AuthService.requireRole_([ROLES.ADMIN]);
    payload = payload || {};
    var name = String(payload.name || '').trim();
    if (!name) throwUserError_('El nombre del departamento es obligatorio.', 'VALIDATION');
    if (!payload.regional_direction_id) throwUserError_('Debe seleccionar una dirección regional.', 'VALIDATION');
    if (!payload.functional_direction_id) throwUserError_('Debe seleccionar una dirección funcional.', 'VALIDATION');

    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var rows = SheetStore.readRows_(SHEET_NAMES.DEPARTMENTS);
      var existing = payload.id ? rows.filter(function(row) { return String(row.id) === String(payload.id); })[0] : null;
      var row = {
        id: existing ? existing.id : SheetStore.getNextId_(SHEET_NAMES.DEPARTMENTS),
        name: name,
        created_at: existing ? existing.created_at : nowIso_(),
        updated_at: nowIso_(),
        regional_direction_id: payload.regional_direction_id,
        functional_direction_id: payload.functional_direction_id,
        parent_department_id: payload.parent_department_id || '',
        status: normalizeStatus_(payload.status || 'ACTIVO'),
        sort_order: payload.sort_order || ''
      };
      SheetStore.upsertByKey_(SHEET_NAMES.DEPARTMENTS, 'id', row.id, row);
      AuditService.log_(existing ? 'update' : 'create', SHEET_NAMES.DEPARTMENTS, row.id, (existing ? 'Actualizó' : 'Creó') + ' departamento: ' + row.name);
      return row;
    } finally {
      lock.releaseLock();
    }
  }

  function listSimple_(sheetName, filters) {
    AuthService.requireRole_([ROLES.ADMIN]);
    filters = filters || {};
    var rows = SheetStore.readRows_(sheetName).map(function(row) {
      row.status = normalizeStatus_(row.status);
      return row;
    }).filter(function(row) {
      return includesText_(row, filters.query, ['name', 'code']);
    }).sort(function(a, b) {
      return String(a.name || a.code).localeCompare(String(b.name || b.code));
    });
    if (filters.client_cache) return clientCacheResult_(rows, filters);
    return paginate_(rows, filters);
  }

  function saveRegionalDirection_(payload) {
    AuthService.requireRole_([ROLES.ADMIN]);
    payload = payload || {};
    var code = String(payload.code || '').trim().toUpperCase();
    var name = String(payload.name || '').trim();
    if (!code || !name) throwUserError_('Debe indicar código y nombre.', 'VALIDATION');
    return saveSimple_(SHEET_NAMES.REGIONAL_DIRECTIONS, payload.id, {
      code: code,
      name: name,
      status: normalizeStatus_(payload.status || 'ACTIVO')
    });
  }

  function saveFunctionalDirection_(payload) {
    AuthService.requireRole_([ROLES.ADMIN]);
    payload = payload || {};
    var name = String(payload.name || '').trim();
    if (!name) throwUserError_('Debe indicar el nombre.', 'VALIDATION');
    return saveSimple_(SHEET_NAMES.FUNCTIONAL_DIRECTIONS, payload.id, {
      name: name,
      status: normalizeStatus_(payload.status || 'ACTIVO')
    });
  }

  function saveSimple_(sheetName, id, patch) {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var rows = SheetStore.readRows_(sheetName);
      var existing = id ? rows.filter(function(row) { return String(row.id) === String(id); })[0] : null;
      var row = Object.assign({}, existing || {}, patch, {
        id: existing ? existing.id : SheetStore.getNextId_(sheetName),
        created_at: existing ? existing.created_at : nowIso_(),
        updated_at: nowIso_()
      });
      SheetStore.upsertByKey_(sheetName, 'id', row.id, row);
      AuditService.log_(existing ? 'update' : 'create', sheetName, row.id, (existing ? 'Actualizó ' : 'Creó ') + (row.name || row.code));
      return row;
    } finally {
      lock.releaseLock();
    }
  }

  return {
    listUsers_: listUsers_,
    saveUser_: saveUser_,
    quickCreateReceiver_: quickCreateReceiver_,
    listDepartments_: listDepartments_,
    saveDepartment_: saveDepartment_,
    listRegionalDirections_: function(filters) { return listSimple_(SHEET_NAMES.REGIONAL_DIRECTIONS, filters); },
    saveRegionalDirection_: saveRegionalDirection_,
    listFunctionalDirections_: function(filters) { return listSimple_(SHEET_NAMES.FUNCTIONAL_DIRECTIONS, filters); },
    saveFunctionalDirection_: saveFunctionalDirection_
  };
})();
