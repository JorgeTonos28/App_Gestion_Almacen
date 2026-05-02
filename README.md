# Sistema de Almacén INFOTEP

Aplicación web en Google Apps Script para gestionar inventario institucional: artículos, entradas, salidas, existencias, usuarios operativos, departamentos, direcciones, auditoría y reportes.

Versión actual: `0.1.10`

## Estado

Base inicial de arquitectura Apps Script creada para reemplazar el MVP legacy ubicado en `Legacy/Old_version/almacen.infotep.info`. La carpeta `Legacy/` es solo referencia y está excluida del repositorio Git y del flujo de `clasp`.

## Documentación corporativa

El documento local para revisión técnica y auditoría está disponible en `docs/Documentacion_Tecnica_Auditoria_Sistema_Almacen_INFOTEP_corregido.docx`. Resume el ecosistema Apps Script + Google Sheets, alojamiento, seguridad, restricción por dominio, módulos funcionales, integridad de datos, trazabilidad y controles de auditoría. La carpeta `docs/` no se sube a GitHub ni a Apps Script.

## Características

- Acceso sin pantalla de login; el acceso se controla por cuenta Google del dominio institucional.
- Roles operativos alineados al sistema legacy: `administrador`, `encargado`, `auxiliar`, `colaborador`.
- Dashboard con KPIs, inventario resumido, estado de stock y gráficos simples.
- Módulos de artículos, entradas, salidas, usuarios, departamentos, direcciones regionales, direcciones funcionales, auditoría y reportes.
- Registro de entradas y salidas con validación crítica en servidor.
- Las salidas incluyen `Observación` para documentar entregas retiradas por una persona distinta al responsable registrado.
- Validación de stock para impedir salidas mayores a la existencia.
- Hoja `inventory_balances` con balances precomputados para evitar recalcular miles de movimientos en cada vista.
- Auditoría de operaciones críticas.
- Secuencias de IDs alineadas automáticamente con la última fila de cada hoja después de migraciones o cargas manuales.
- Spinners globales para operaciones bloqueantes y modales consistentes para mensajes.
- Los modales de guardado se cierran antes de procesos bloqueantes para dejar visible el spinner global.
- Los filtros de texto principales aplican búsqueda automática mientras el usuario escribe.
- Los filtros de texto de artículos, entradas, salidas, auditoría y catálogos trabajan en cliente sobre datos cargados para evitar roundtrips por cada tecla.
- Logo y firma desde Drive usando data URLs configuradas en la hoja `Config`, con fallback por URL pública de Drive; el manifest declara el servicio avanzado de Drive.
- Formulario de receptor rápido en salidas oculto por defecto y disponible mediante botón.
- Scrollbars personalizados con la línea gráfica institucional.
- Diseño responsive basado en la línea visual generada en Stitch.

## Arquitectura

El proyecto usa HtmlService como SPA ligera y Google Sheets como base de datos. La app hace un bootstrap inicial y luego refrescos parciales por módulo mediante `google.script.run`.

| Archivo | Propósito |
| --- | --- |
| `appsscript.json` | Manifest con zona horaria, runtime V8, scopes y despliegue de dominio. |
| `Config.gs` | Constantes, versión, roles, nombres de hojas, esquemas y menú. |
| `Code.gs` | `doGet`, datos de plantilla y wrappers públicos de API. |
| `SheetStore.gs` | Acceso a Google Sheets, creación de hojas, lectura/escritura en bloque y secuencias de IDs. |
| `SetupService.gs` | Setup inicial, configuración, helper de imágenes desde Drive. |
| `AuthService.gs` | Usuario actual, control por dominio, estado y rol. |
| `InventoryService.gs` | Dashboard, artículos, entradas, salidas, detalle y balances. |
| `CatalogService.gs` | Usuarios, departamentos y direcciones. |
| `AuditService.gs` | Registro y consulta de auditoría. |
| `ReportService.gs` | Generación de reportes y exportación PDF a Drive. |
| `Index.html` | Shell principal de la app. |
| `Client.html` | SPA cliente, navegación, spinners, modales y formularios. |
| `Css.html` | Estilos responsive institucionales. |
| `Denied.html` | Pantalla de acceso no autorizado. |
| `ReportPdf.html` | Plantilla HTML para PDF. |

## Modelo de datos

Las hojas replican las columnas iniciales del MVP para facilitar migración pegando/exportando datos legacy. Las columnas nuevas se agregan al final.

| Hoja | Base MVP preservada | Columnas nuevas clave |
| --- | --- | --- |
| `users` | `id`, `name`, `email`, `role`, `department_id`, `created_at`, `updated_at` | `status` |
| `departments` | `id`, `name`, `created_at`, `updated_at`, `regional_direction_id`, `functional_direction_id`, `parent_department_id` | `status`, `sort_order` |
| `functional_directions` | `id`, `name`, `created_at`, `updated_at` | `status` |
| `regional_directions` | `id`, `code`, `name`, `created_at`, `updated_at` | `status` |
| `items` | `id`, `name`, `unit`, `created_at`, `updated_at` | `stock_min`, `code`, `category`, `status`, `notes` |
| `inventory_entries` | `id`, `item_id`, `purchase_order_number`, `quantity`, `user_id`, `entry_date`, `created_at`, `updated_at` | `status`, `voided_at`, `voided_by`, `void_reason`, `request_id` |
| `inventory_exits` | `id`, `item_id`, `quantity`, `receiver_id`, `department_id`, `exit_date`, `created_at`, `updated_at`, `user_id` | `status`, `voided_at`, `voided_by`, `void_reason`, `request_id`, `observation` |
| `audit_logs` | `id`, `user_id`, `action`, `model`, `model_id`, `description`, `created_at`, `updated_at` | `actor_email`, `request_id` |
| `inventory_balances` | Nueva hoja técnica | Existencia precomputada por artículo |
| `Config` | Nueva hoja técnica | Configuración general |

## Reglas de negocio

- No existe login interno. La identidad se toma desde `Session.getActiveUser()`.
- El despliegue debe restringirse al dominio institucional.
- Un usuario debe existir en `users`, estar `ACTIVO` y pertenecer al dominio configurado.
- Roles válidos: `administrador`, `encargado`, `auxiliar`, `colaborador`.
- Solo `administrador` gestiona usuarios, departamentos, direcciones y auditoría.
- `administrador` y `encargado` gestionan artículos y reportes.
- `administrador`, `encargado` y `auxiliar` gestionan entradas y salidas.
- `colaborador` tiene acceso limitado al dashboard.
- Una salida nunca puede superar el stock disponible.
- Los movimientos se anulan lógicamente; no se recomienda eliminación física porque afecta auditoría e integridad histórica.
- La existencia oficial se lee de `inventory_balances`, no recalculando todas las entradas y salidas en cada pantalla.

## Setup inicial

1. Abra el proyecto en Apps Script o vincúlelo con `clasp`.
2. Configure `.clasp.json` localmente usando `.clasp.example.json` como referencia.
3. Ejecute `setupProject()` desde el editor de Apps Script.
4. La función creará las hojas necesarias, sembrará `Config`, creará como primer administrador al usuario activo si `users` está vacía y recalculará balances.
5. En la hoja `Config`, complete:
   - `admin_emails`
   - `institution_domain`
   - `logo_file_id`
   - `signature_file_id`
   - `footer_signature_size_px`
6. Publique como Web App restringida al dominio.

## Migración desde MVP

1. Ejecute `setupProject()` para crear estructura.
2. Convierta los archivos SQL legacy a CSV usando `Legacy/Old_version/Database/sql_to_csv.py`.
3. No importe las columnas legacy de autenticación `email_verified_at`, `password` ni `remember_token`; la nueva app no usa login interno. El script `sql_to_csv.py` ya las excluye del `users.csv` nuevo.
4. Revise usuarios administradores y cambie su rol a `administrador`.
5. Ejecute `syncImportedData()` después de importar los datos. Esta función sincroniza secuencias de IDs y reconstruye `inventory_balances`.
6. Revise las advertencias devueltas por `syncImportedData()` para detectar movimientos huérfanos.

Comando local recomendado:

```powershell
python Legacy\Old_version\Database\sql_to_csv.py
```

El script genera `Legacy/Old_version/Database/migration_csv/` con un CSV por tabla. Importe cada CSV en la hoja Apps Script correspondiente respetando el orden: `regional_directions`, `functional_directions`, `departments`, `users`, `items`, `inventory_entries`, `inventory_exits` y, opcionalmente, `audit_logs`. Si ya tiene una hoja `users` creada con `normalized_email`, `legacy_role`, `last_seen_at`, `email_verified_at`, `password` o `remember_token`, puede borrar esas columnas.

## Configuración de imágenes

El patrón estándar usa IDs de Drive en `Config`:

- `logo_file_id`
- `signature_file_id`
- `footer_signature_size_px`

El servidor convierte cada archivo en data URL con `getImageDataUrlFromConfig_()`. Si DriveApp no puede leer el archivo, la UI intenta renderizarlo mediante `https://drive.google.com/thumbnail?id=...`, por lo que el archivo debe estar accesible para los usuarios de la app o público. `seal_file_id`, `firma` y `sello` se conservan como compatibilidad legacy: si `signature_file_id` está vacío, el footer intenta usar esas claves como respaldo.

El manifest incluye el servicio avanzado de Drive:

```json
"enabledAdvancedServices": [
  {
    "userSymbol": "Drive",
    "serviceId": "drive",
    "version": "v3"
  }
]
```

## Rendimiento

- La app evita recalcular stock desde movimientos en vistas normales.
- `inventory_balances` se actualiza incrementalmente en cada entrada/salida.
- Entradas y salidas leen por bloques desde el final de la hoja cuando hay rango de fechas, evitando recorrer todo el historial para vistas recientes.
- Las escrituras de entradas/salidas actualizan el balance y la tabla visible sin refrescar todos los catálogos.
- La configuración `client_cache_limit` controla cuántos registros se cargan por rango para filtros locales.
- `rebuildInventoryBalances()` existe para migraciones, auditorías o reparaciones.
- `syncImportedData()` debe ejecutarse después de pegar/importar data legacy para evitar colisiones de IDs.
- Las lecturas se hacen en bloque y los filtros de UI se resuelven en cliente cuando el dataset ya está cargado.
- No se debe rehacer `apiBootstrap()` después de cada operación salvo para refrescar catálogos pequeños.

## Seguridad e integridad

- La UI no es fuente de verdad: las validaciones críticas se repiten en servidor.
- Las escrituras críticas usan `LockService`.
- El sistema valida rol, estado de usuario, dominio, IDs, cantidades y stock.
- Las operaciones críticas registran auditoría.
- La anulación de movimientos ajusta balances y conserva trazabilidad.
- Los errores de usuario se muestran sin exponer detalles técnicos sensibles.

## Despliegue

El manifest define:

- `timeZone`: `America/Santo_Domingo`
- `runtimeVersion`: `V8`
- `webapp.access`: `DOMAIN`
- servicio avanzado `Drive` v3
- scopes para Sheets, Drive y correo del usuario activo

Para desplegar una nueva versión, use el editor de Apps Script o `clasp`, cree una nueva versión/deployment y documente cualquier paso manual relevante.

## Notas

- `Legacy/` no debe subirse al repositorio principal.
- `.clasp.json` se ignora para no publicar el ID real del proyecto.
- Si se cambia el esquema, actualice `SHEET_SCHEMAS`, `setupProject()`, este README y cualquier flujo afectado.
