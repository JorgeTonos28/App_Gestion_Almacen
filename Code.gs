function doGet(e) {
  var user = AuthService.getCurrentUser_();
  var templateName = user.allowed ? 'Index' : 'Denied';
  var tpl = HtmlService.createTemplateFromFile(templateName);
  tpl.app = getTemplateAppData_(user);

  return tpl.evaluate()
    .setTitle(APP_NAME)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getTemplateAppData_(user) {
  var logoDataUrl = getImageDataUrlFromConfig_('logo_file_id');
  var logoPublicUrl = getDriveImageUrlFromConfig_('logo_file_id');
  var signatureDataUrl = getImageDataUrlFromConfig_('signature_file_id') ||
    getImageDataUrlFromConfig_('firma') ||
    getImageDataUrlFromConfig_('seal_file_id') ||
    getImageDataUrlFromConfig_('sello');
  var signaturePublicUrl = getDriveImageUrlFromConfig_('signature_file_id') ||
    getDriveImageUrlFromConfig_('firma') ||
    getDriveImageUrlFromConfig_('seal_file_id') ||
    getDriveImageUrlFromConfig_('sello');
  var signatureSize = Math.max(24, Math.min(240, Number(getConfigValue_('footer_signature_size_px', 96)) || 96));
  return {
    name: getConfigValue_('app_name', APP_NAME),
    version: APP_VERSION,
    timezone: APP_TIMEZONE,
    user: user,
    logoDataUrl: logoDataUrl || logoPublicUrl,
    logoPublicUrl: logoPublicUrl,
    signatureDataUrl: signatureDataUrl,
    signaturePublicUrl: signaturePublicUrl,
    signatureSizePx: signatureSize,
    currentYear: new Date().getFullYear(),
    primaryColor: getConfigValue_('primary_color', '#003366'),
    accentColor: getConfigValue_('accent_color', '#F37021')
  };
}

function clearAppCache() {
  return safeApi_(function() {
    AuthService.requireRole_([ROLES.ADMIN]);
    clearRuntimeCache_();
    return { cleared: true, at: nowIso_() };
  });
}

function setupProject() {
  return safeApi_(function() {
    return SetupService.setupProject_();
  });
}

function rebuildInventoryBalances() {
  return safeApi_(function() {
    AuthService.requireRole_([ROLES.ADMIN]);
    SheetStore.syncSequences_();
    return InventoryService.rebuildBalances_();
  });
}

function syncImportedData() {
  return safeApi_(function() {
    AuthService.requireRole_([ROLES.ADMIN]);
    SheetStore.syncSequences_();
    var balances = InventoryService.rebuildBalances_();
    return {
      sequencesSynced: true,
      balances: balances
    };
  });
}

function apiBootstrap() {
  return safeApi_(function() {
    var user = AuthService.getCurrentUser_();
    if (!user.allowed) throwUserError_(user.deniedReason || 'No tiene acceso.', 'FORBIDDEN');
    return {
      version: APP_VERSION,
      appName: getConfigValue_('app_name', APP_NAME),
      user: user,
      menu: AuthService.getMenuForUser_(user),
      catalogs: InventoryService.getCatalogs_()
    };
  });
}

function apiGetCatalogs() {
  return safeApi_(function() {
    var user = AuthService.getCurrentUser_();
    if (!user.allowed) throwUserError_(user.deniedReason || 'No tiene acceso.', 'FORBIDDEN');
    return InventoryService.getCatalogs_();
  });
}

function apiGetDashboard(filters) {
  return safeApi_(function() {
    return InventoryService.getDashboard_(filters || {});
  });
}

function apiListItems(filters) {
  return safeApi_(function() {
    return InventoryService.listItems_(filters || {});
  });
}

function apiSaveItem(payload) {
  return safeApi_(function() {
    return InventoryService.saveItem_(payload || {});
  });
}

function apiListEntries(filters) {
  return safeApi_(function() {
    return InventoryService.listEntries_(filters || {});
  });
}

function apiCreateEntry(payload) {
  return safeApi_(function() {
    return InventoryService.createEntry_(payload || {});
  });
}

function apiListExits(filters) {
  return safeApi_(function() {
    return InventoryService.listExits_(filters || {});
  });
}

function apiCreateExit(payload) {
  return safeApi_(function() {
    return InventoryService.createExit_(payload || {});
  });
}

function apiVoidMovement(payload) {
  return safeApi_(function() {
    return InventoryService.voidMovement_(payload || {});
  });
}

function apiGetItemDetails(payload) {
  return safeApi_(function() {
    return InventoryService.getItemDetails_(payload || {});
  });
}

function apiListUsers(filters) {
  return safeApi_(function() {
    return CatalogService.listUsers_(filters || {});
  });
}

function apiSaveUser(payload) {
  return safeApi_(function() {
    return CatalogService.saveUser_(payload || {});
  });
}

function apiQuickCreateReceiver(payload) {
  return safeApi_(function() {
    return CatalogService.quickCreateReceiver_(payload || {});
  });
}

function apiListDepartments(filters) {
  return safeApi_(function() {
    return CatalogService.listDepartments_(filters || {});
  });
}

function apiSaveDepartment(payload) {
  return safeApi_(function() {
    return CatalogService.saveDepartment_(payload || {});
  });
}

function apiListRegionalDirections(filters) {
  return safeApi_(function() {
    return CatalogService.listRegionalDirections_(filters || {});
  });
}

function apiSaveRegionalDirection(payload) {
  return safeApi_(function() {
    return CatalogService.saveRegionalDirection_(payload || {});
  });
}

function apiListFunctionalDirections(filters) {
  return safeApi_(function() {
    return CatalogService.listFunctionalDirections_(filters || {});
  });
}

function apiSaveFunctionalDirection(payload) {
  return safeApi_(function() {
    return CatalogService.saveFunctionalDirection_(payload || {});
  });
}

function apiListAudit(filters) {
  return safeApi_(function() {
    return AuditService.list_(filters || {});
  });
}

function apiGenerateReport(payload) {
  return safeApi_(function() {
    return ReportService.generate_(payload || {});
  });
}

function apiExportReportPdf(payload) {
  return safeApi_(function() {
    return ReportService.exportPdf_(payload || {});
  });
}
