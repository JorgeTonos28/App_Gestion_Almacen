var APP_VERSION = '0.1.10';
var APP_NAME = 'Sistema de Almacén INFOTEP';
var APP_TIMEZONE = 'America/Santo_Domingo';
var INSTITUTION_DOMAIN = 'infotep.gob.do';

var ROLES = {
  ADMIN: 'administrador',
  MANAGER: 'encargado',
  AUXILIARY: 'auxiliar',
  COLLABORATOR: 'colaborador'
};

var ROLE_LABELS = {
  administrador: 'Administrador',
  encargado: 'Encargado',
  auxiliar: 'Auxiliar',
  colaborador: 'Colaborador'
};

var SHEET_NAMES = {
  CONFIG: 'Config',
  USERS: 'users',
  DEPARTMENTS: 'departments',
  FUNCTIONAL_DIRECTIONS: 'functional_directions',
  REGIONAL_DIRECTIONS: 'regional_directions',
  ITEMS: 'items',
  INVENTORY_ENTRIES: 'inventory_entries',
  INVENTORY_EXITS: 'inventory_exits',
  INVENTORY_BALANCES: 'inventory_balances',
  AUDIT_LOGS: 'audit_logs'
};

var SHEET_SCHEMAS = {};

SHEET_SCHEMAS[SHEET_NAMES.CONFIG] = [
  'key', 'value', 'description', 'updated_at'
];

SHEET_SCHEMAS[SHEET_NAMES.USERS] = [
  'id', 'name', 'email', 'role', 'department_id', 'created_at', 'updated_at',
  'status'
];

SHEET_SCHEMAS[SHEET_NAMES.DEPARTMENTS] = [
  'id', 'name', 'created_at', 'updated_at', 'regional_direction_id',
  'functional_direction_id', 'parent_department_id',
  'status', 'sort_order'
];

SHEET_SCHEMAS[SHEET_NAMES.FUNCTIONAL_DIRECTIONS] = [
  'id', 'name', 'created_at', 'updated_at', 'status'
];

SHEET_SCHEMAS[SHEET_NAMES.REGIONAL_DIRECTIONS] = [
  'id', 'code', 'name', 'created_at', 'updated_at', 'status'
];

SHEET_SCHEMAS[SHEET_NAMES.ITEMS] = [
  'id', 'name', 'unit', 'created_at', 'updated_at',
  'stock_min', 'code', 'category', 'status', 'notes'
];

SHEET_SCHEMAS[SHEET_NAMES.INVENTORY_ENTRIES] = [
  'id', 'item_id', 'purchase_order_number', 'quantity', 'user_id', 'entry_date',
  'created_at', 'updated_at',
  'status', 'voided_at', 'voided_by', 'void_reason', 'request_id'
];

SHEET_SCHEMAS[SHEET_NAMES.INVENTORY_EXITS] = [
  'id', 'item_id', 'quantity', 'receiver_id', 'department_id', 'exit_date',
  'created_at', 'updated_at', 'user_id',
  'status', 'voided_at', 'voided_by', 'void_reason', 'request_id', 'observation'
];

SHEET_SCHEMAS[SHEET_NAMES.INVENTORY_BALANCES] = [
  'item_id', 'item_name', 'unit', 'stock_min', 'total_entries', 'total_exits',
  'stock', 'status', 'last_entry_at', 'last_exit_at', 'last_movement_at',
  'last_recalculated_at', 'updated_at'
];

SHEET_SCHEMAS[SHEET_NAMES.AUDIT_LOGS] = [
  'id', 'user_id', 'action', 'model', 'model_id', 'description', 'created_at',
  'updated_at', 'actor_email', 'request_id'
];

var DEFAULT_CONFIG_ROWS = [
  ['app_name', APP_NAME, 'Nombre visible de la aplicación.'],
  ['institution_domain', INSTITUTION_DOMAIN, 'Dominio institucional autorizado.'],
  ['admin_emails', '', 'Correos administradores separados por coma.'],
  ['client_cache_limit', '1000', 'Cantidad máxima de registros por rango para filtros locales sin recargar.'],
  ['primary_color', '#003366', 'Color institucional primario.'],
  ['accent_color', '#F37021', 'Color de acento.'],
  ['low_stock_default', '5', 'Stock mínimo usado cuando el artículo no define uno.'],
  ['page_size', '25', 'Cantidad estándar de filas por página.'],
  ['logo_file_id', '', 'ID de Drive del logo principal.'],
  ['seal_file_id', '', 'ID legacy de la firma/sello del footer. Se mantiene por compatibilidad.'],
  ['signature_file_id', '', 'ID de Drive de la firma del desarrollador para el footer.'],
  ['footer_signature_size_px', '96', 'Ancho en píxeles de la firma del footer.']
];

var APP_MODULES = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', roles: ['administrador', 'encargado', 'auxiliar', 'colaborador'] },
  { id: 'items', label: 'Artículos', icon: 'category', roles: ['administrador', 'encargado'] },
  { id: 'entries', label: 'Entradas', icon: 'input', roles: ['administrador', 'encargado', 'auxiliar'] },
  { id: 'exits', label: 'Salidas', icon: 'output', roles: ['administrador', 'encargado', 'auxiliar'] },
  { id: 'users', label: 'Usuarios', icon: 'group', roles: ['administrador'] },
  { id: 'departments', label: 'Departamentos', icon: 'domain', roles: ['administrador'] },
  { id: 'regionalDirections', label: 'Direcciones regionales', icon: 'map', roles: ['administrador'] },
  { id: 'functionalDirections', label: 'Direcciones funcionales', icon: 'account_tree', roles: ['administrador'] },
  { id: 'audit', label: 'Auditoría', icon: 'security', roles: ['administrador'] },
  { id: 'reports', label: 'Reportes', icon: 'assessment', roles: ['administrador', 'encargado'] }
];
