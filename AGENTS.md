# Instrucciones para agentes

Este proyecto debe trabajarse con criterio de ingeniería, foco en mantenibilidad, integridad de datos, seguridad, rendimiento y consistencia visual.

## Regla obligatoria de versión

En cada interacción que implique cambios en código, estructura, configuración, documentación técnica, UI o comportamiento funcional, el agente debe incrementar primero la versión de la app.

- La versión vive en `APP_VERSION` dentro de `Config.gs`.
- La versión visible en la UI y el README deben quedar sincronizados.
- Si el cambio no se concretó, no incremente versión innecesariamente.
- En el resumen final mencione la nueva versión cuando haya cambios.

## README obligatorio

El agente debe actualizar `README.md` cuando el cambio afecte:

- arquitectura;
- setup o despliegue;
- modelo de datos;
- servicios, APIs o endpoints;
- permisos, roles o seguridad;
- reglas de negocio;
- rendimiento o cache;
- integración con Sheets, Drive o Apps Script;
- UI relevante;
- configuración nueva;
- migraciones o seeds.

No se debe dejar documentación desalineada con el estado real del proyecto.

## Legacy

La carpeta `Legacy/` es solo referencia. No debe modificarse salvo instrucción explícita del usuario.

- No subir `Legacy/` a GitHub.
- No permitir que `clasp` empuje archivos de `Legacy/`.
- Para replicar comportamiento, leer primero el MVP y luego implementar en la arquitectura Apps Script.

## Arquitectura Apps Script

- Mantener un solo bootstrap inicial y refrescos parciales por módulo.
- Evitar recargar toda la app después de guardar, editar o anular.
- Usar endpoints específicos y livianos.
- Leer y escribir en Google Sheets en bloque.
- Evitar llamadas a `SpreadsheetApp`, `DriveApp` o APIs dentro de loops si puede resolverse en memoria.
- Usar `CacheService` o cache cliente cuando no comprometa integridad.
- Usar `LockService` solo en tramos críticos de escritura.
- No usar `SpreadsheetApp.flush()` salvo necesidad real comprobada.
- No consultar Drive repetidamente para recursos estáticos; cachear logo, sello y firma.

## Inventario e integridad

- `inventory_balances` es la fuente rápida de existencia para UI y reportes comunes.
- Entradas y salidas siguen siendo el historial fuente para auditoría y reconstrucción.
- Toda entrada/salida debe actualizar balance dentro de lock.
- Toda salida debe validar stock disponible en servidor.
- No eliminar físicamente movimientos críticos; usar anulación lógica con razón.
- Después de migraciones masivas, ejecutar `rebuildInventoryBalances()`.
- Pensar siempre en duplicados, movimientos huérfanos, stock negativo, edición concurrente y datos incompletos.

## Seguridad

- No existe login interno; el acceso depende del dominio y de la hoja `users`.
- Validar siempre permisos en servidor, aunque la UI oculte opciones.
- No confiar en validaciones cliente.
- No exponer errores técnicos sensibles al usuario final.
- Mantener auditoría en operaciones críticas.
- Confirmar operaciones destructivas o irreversibles.

## UI y responsividad

- Todo cambio visual debe ser responsive en desktop grande, desktop mediano y móvil.
- Cuidar tablas con `overflow-x`, modales con scroll y formularios de una columna en móvil.
- Mantener la línea visual institucional: azul profundo, superficies blancas, bordes suaves, espaciado sobrio.
- No introducir estilos improvisados que contradigan `Css.html` o el diseño de Stitch.
- Toda operación asincrónica visible debe usar spinner o feedback claro.
- Usar modales consistentes en vez de `alert()`.
- Revisar estados vacíos, loading, error y éxito.

## Rendimiento

- Evaluar si cada cambio agrega roundtrips innecesarios.
- Preferir refresh parcial sobre bootstrap global.
- Reutilizar datos ya cargados.
- Cachear catálogos y recursos cuando sea seguro.
- No reconstruir datasets grandes para cambios menores.
- Priorizar respuesta rápida y sincronización secundaria cuando aplique.

## Validación antes de entregar

Antes de cerrar una tarea con cambios, verificar:

- versión incrementada;
- README actualizado si aplica;
- sintaxis de `.gs`, `.html` y `appsscript.json`;
- navegación afectada;
- permisos y roles;
- integridad de datos y concurrencia;
- responsive;
- spinners y errores;
- pasos manuales pendientes.

Si algo importante no pudo validarse, decirlo explícitamente.

## Comunicación final

El cierre debe indicar:

- qué cambió;
- archivos principales modificados;
- impacto funcional;
- validaciones realizadas;
- pasos manuales restantes para setup, push o deploy.
