var AuthService = (function() {
  function getCurrentEmail_() {
    return normalizeEmail_(Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail());
  }

  function getAdminEmails_() {
    return String(getConfigValue_('admin_emails', '') || '')
      .split(',')
      .map(normalizeEmail_)
      .filter(Boolean);
  }

  function isDomainAllowed_(email) {
    var domain = normalizeEmail_(getConfigValue_('institution_domain', INSTITUTION_DOMAIN));
    if (!domain) return true;
    return normalizeEmail_(email).slice(-domain.length - 1) === '@' + domain;
  }

  function getCurrentUser_() {
    var email = getCurrentEmail_();
    var base = {
      id: '',
      name: email || 'Usuario no identificado',
      email: email,
      role: ROLES.COLLABORATOR,
      roleLabel: ROLE_LABELS[ROLES.COLLABORATOR],
      status: 'SIN_CORREO',
      allowed: false,
      firstRun: false
    };

    if (!email) {
      base.deniedReason = 'No se pudo identificar la cuenta de Google activa.';
      return base;
    }

    if (!isDomainAllowed_(email)) {
      base.status = 'FUERA_DOMINIO';
      base.deniedReason = 'Debe acceder con una cuenta del dominio institucional.';
      return base;
    }

    var usersSheet = SheetStore.getSheet_(SHEET_NAMES.USERS);
    if (!usersSheet || usersSheet.getLastRow() < 2) {
      base.role = ROLES.ADMIN;
      base.roleLabel = ROLE_LABELS[ROLES.ADMIN];
      base.status = 'ACTIVO';
      base.allowed = true;
      base.firstRun = true;
      return base;
    }

    var user = SheetStore.findByNormalizedKey_(SHEET_NAMES.USERS, 'email', email);
    var adminEmails = getAdminEmails_();
    if (!user && adminEmails.indexOf(email) >= 0) {
      user = {
        id: '',
        name: email,
        email: email,
        role: ROLES.ADMIN,
        status: 'ACTIVO',
        department_id: ''
      };
    }

    if (!user) {
      base.status = 'NO_REGISTRADO';
      base.deniedReason = 'Su cuenta no está registrada en el sistema.';
      return base;
    }

    var status = normalizeStatus_(user.status);
    var role = normalizeRole_(user.role);
    return {
      id: user.id || '',
      name: user.name || email,
      email: email,
      role: role,
      roleLabel: ROLE_LABELS[role] || role,
      department_id: user.department_id || '',
      status: status,
      allowed: status === 'ACTIVO',
      deniedReason: status === 'ACTIVO' ? '' : 'Su usuario está en estado ' + status + '.',
      firstRun: false
    };
  }

  function canAccessModule_(user, moduleId) {
    if (!user || !user.allowed) return false;
    var module = APP_MODULES.filter(function(item) { return item.id === moduleId; })[0];
    if (!module) return false;
    return module.roles.indexOf(user.role) >= 0;
  }

  function requireRole_(allowedRoles) {
    var user = getCurrentUser_();
    if (!user.allowed) throwUserError_(user.deniedReason || 'No tiene acceso al sistema.', 'FORBIDDEN');
    if (allowedRoles.indexOf(user.role) === -1) {
      throwUserError_('No tiene permisos para realizar esta acción.', 'FORBIDDEN');
    }
    return user;
  }

  function getMenuForUser_(user) {
    return APP_MODULES.filter(function(module) {
      return module.roles.indexOf(user.role) >= 0;
    });
  }

  return {
    getCurrentEmail_: getCurrentEmail_,
    getCurrentUser_: getCurrentUser_,
    requireRole_: requireRole_,
    canAccessModule_: canAccessModule_,
    getMenuForUser_: getMenuForUser_
  };
})();
