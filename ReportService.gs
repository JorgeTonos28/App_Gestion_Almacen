var ReportService = (function() {
  function generate_(payload) {
    AuthService.requireRole_([ROLES.ADMIN, ROLES.MANAGER]);
    payload = payload || {};
    var type = payload.type || 'currentStock';
    var rows;
    var title;
    var columns;

    if (type === 'entriesByDate') {
      title = 'Entradas por fecha';
      var entries = InventoryService.listEntries_({
        start_date: payload.start_date,
        end_date: payload.end_date,
        query: payload.query,
        page: 1,
        pageSize: 500
      }).data;
      columns = ['Artículo', 'Cantidad', 'Unidad', 'Orden de compra', 'Fecha', 'Registrado por'];
      rows = entries.map(function(row) {
        return [row.item_name, row.quantity, row.unit, row.purchase_order_number, displayDateTime_(row.entry_date), row.user_name];
      });
    } else if (type === 'exitsByDate') {
      title = 'Salidas por fecha';
      var exits = InventoryService.listExits_({
        start_date: payload.start_date,
        end_date: payload.end_date,
        department_id: payload.department_id,
        query: payload.query,
        page: 1,
        pageSize: 500
      }).data;
      columns = ['Artículo', 'Cantidad', 'Unidad', 'Recibido por', 'Departamento', 'Fecha', 'Despachado por', 'Observación'];
      rows = exits.map(function(row) {
        return [row.item_name, row.quantity, row.unit, row.receiver_name, row.department_name, displayDateTime_(row.exit_date), row.creator_name, row.observation || ''];
      });
    } else if (type === 'byDepartment') {
      title = 'Consumo por departamento';
      var exitsDept = InventoryService.listExits_({
        start_date: payload.start_date,
        end_date: payload.end_date,
        department_id: payload.department_id,
        page: 1,
        pageSize: 5000
      }).data;
      var grouped = {};
      exitsDept.forEach(function(row) {
        grouped[row.department_name] = (grouped[row.department_name] || 0) + toNumber_(row.quantity);
      });
      columns = ['Departamento', 'Cantidad total despachada'];
      rows = Object.keys(grouped).sort().map(function(name) { return [name, grouped[name]]; });
    } else if (type === 'byReceiver') {
      title = 'Asignaciones por usuario receptor';
      var exitsReceiver = InventoryService.listExits_({
        start_date: payload.start_date,
        end_date: payload.end_date,
        query: payload.query,
        page: 1,
        pageSize: 5000
      }).data;
      var groupedUsers = {};
      exitsReceiver.forEach(function(row) {
        groupedUsers[row.receiver_name] = (groupedUsers[row.receiver_name] || 0) + toNumber_(row.quantity);
      });
      columns = ['Usuario receptor', 'Cantidad total recibida'];
      rows = Object.keys(groupedUsers).sort().map(function(name) { return [name, groupedUsers[name]]; });
    } else if (type === 'byItem') {
      title = 'Trazabilidad por artículo';
      var detail = InventoryService.getItemDetails_({
        item_id: payload.item_id,
        start_date: payload.start_date,
        end_date: payload.end_date
      });
      columns = ['Tipo', 'Fecha', 'Cantidad', 'Persona', 'Departamento / Orden', 'Observación'];
      rows = detail.entries.map(function(row) {
        return ['Entrada', displayDateTime_(row.entry_date), row.quantity, row.user_name, row.purchase_order_number || '', ''];
      }).concat(detail.exits.map(function(row) {
        return ['Salida', displayDateTime_(row.exit_date), row.quantity, row.receiver_name, row.department_name || '', row.observation || ''];
      }));
    } else {
      title = 'Existencia actual';
      columns = ['Artículo', 'Unidad', 'Existencia', 'Estado', 'Entradas', 'Salidas', 'Último movimiento'];
      rows = InventoryService.getInventoryRows_().map(function(row) {
        return [row.name, row.unit, row.stock, row.statusLabel, row.total_entries, row.total_exits, displayDateTime_(row.last_movement_at)];
      });
    }

    return {
      title: title,
      generatedAt: nowIso_(),
      columns: columns,
      rows: rows
    };
  }

  function exportPdf_(payload) {
    var report = generate_(payload);
    var tpl = HtmlService.createTemplateFromFile('ReportPdf');
    tpl.app = getTemplateAppData_(AuthService.getCurrentUser_());
    tpl.report = report;
    var html = tpl.evaluate().getContent();
    var blob = Utilities.newBlob(html, 'text/html', report.title + '.html').getAs(MimeType.PDF);
    var file = DriveApp.createFile(blob).setName(report.title + ' - ' + Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyyMMdd-HHmm') + '.pdf');
    return {
      name: file.getName(),
      url: file.getUrl()
    };
  }

  return {
    generate_: generate_,
    exportPdf_: exportPdf_
  };
})();
